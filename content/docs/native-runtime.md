---
title: 原生运行时
description: runtime-native 的内部结构：垃圾回收、字节码虚拟机、内建函数、.jbc 文件格式，以及如何构建和测试。
section: 工程与参考
order: 3
updated: 2026-12-24
---

`runtime-native/` 是 Jadeer 的执行引擎。它是一个用 C11 编写的库 `jadeer_rt`，没有第三方依赖，提供垃圾回收、容器、对象模型、字节码虚拟机与 `.jbc` 文件的加载和保存。

## 组成

| 目录 | 内容 |
|---|---|
| `include/jadeer_rt.h` | 公开的 C API |
| `src/` | 运行时、虚拟机、内建函数与平台层 |
| `tools/` | 统一 `jadeer` CLI、`jadeer-vm` 与 `jadeer-jbc` 的源码 |
| `tests/` | 单元测试与独立验证套件 |

## 垃圾回收

运行时使用**精确、非移动的标记-清除**回收内存，并且**自 2026-12-24 起默认自动触发**：不需要在程序里调用任何函数，也不需要打开 stress 模式。所有对象都由运行时持有，不需要手动释放。

```jadeer
func main() -> void:
    var i: int = 0
    while i < 100000:
        var temp: Array[int] = [i]      # 每次循环创建新数组
        i += 1
    print(i)                            # 100000
```

上面这段程序会创建十万个数组，它们在不再被使用后被自动回收，内存不会持续增长。

### 触发策略

- 唯一的触发点是**分配安全点**：每当运行时要分配一个新的 GC 对象（数组、字符串、BigInt、字典、对象、闭包……），先检查自上次回收以来累计的**对象数**或**记账字节数**是否达到阈值，达到就先做一次完整回收再分配。这是唯一被全部 19 个分配点验证过根完整的安全点。
- **双阈值 OR 触发**：默认下限 **53,000 个对象** / **256 MiB**（t8 性能修复；原 65,536）；每次回收后阈值 = max(下限, **2 × 存活集**)——存活集大的程序回收费用高、次数就少，存活集小的程序内存峰值低。
- **完整、精确、非移动的 stop-the-world mark-sweep**：从根集合（根栈、VM 栈/帧/挂起激活、任务队列、Host 注册表、任务快照与 waiter 列表这类条件根）出发标记，未被标记的对象被释放；对象地址不变；循环引用（闭包 ↔ cell ↔ 容器、任务等待图）能被正确回收。
- 回收是单线程的，会暂停程序直到完成；**暂停时长与存活集成正比**：小存活集的循环程序每次几毫秒；自举编译器（约 250 万存活对象）最长约 0.7 秒。
- 标记用显式工作栈（一百万层深的链表也能回收）；被清扫的节点会在一个有界的全局预算内被复用，使"分配 + 自动回收"比"只分配不回收"还便宜（全垃圾微基准 27.5 ns/对象 vs 78 ns）。
- 内存不足或违反 API 前置条件会直接终止程序，而不是可恢复的错误。

### 配置与观测

| 环境变量 | 取值 | 作用 |
|---|---|---|
| `JADEER_GC_DISABLE` | `1` / `true` / `on` / `yes` | 关闭自动策略（回到旧行为：正常运行时不回收；`j_gc_collect` 与 stress 仍可用） |
| `JADEER_GC_THRESHOLD` | 十进制整数，可带 `K` / `M` / `G` 后缀 | 对象数下限（默认 53,000；`1` 等价于每次分配都回收，用于测试；t8 性能修复前为 65,536） |
| `JADEER_GC_BYTES` | 同上 | 记账字节下限（默认 256 MiB） |
| `JADEER_GC_DEBUG` | `1` 或 `stats` | 运行时销毁时向 stderr 打印一行统计（收集次数、存活集、最长/累计暂停…），仅用于诊断 |

无效取值静默回退默认，程序输出不受影响。随仓库发布的脚本与 CI 不会设置这些变量。C 层 API：`j_gc_set_auto`、`j_gc_set_threshold`、`j_gc_set_byte_threshold`、`j_gc_stats`（`JGcStats` 结构）；既有的 `j_gc_collect` / `j_gc_set_stress` / `j_gc_object_count` 语义不变（stress 优先于自动策略）。

### 已知限制（v1）

- 暂停与存活集成正比，没有增量 / 并发 / 分代 / 压缩；没有弱引用与终结器；没有堆上限。
- `for i in range(n)`（旧 range）仍会被编译为 n 个元素的数组，运行期存活集约 n 个对象；2026-12-24 起懒遍历用 `Range(...)`（O(1) 额外内存，不物化数组），大范围循环也可用 `while`。
- `JGcStats.max_pause_ms` 以系统节拍（约 15.6 ms）计量，读数 16 表示真实值小于约 31 ms。

## 虚拟机

虚拟机执行 `.jbc` 镜像中的函数。它维护一个操作数栈和一组调用帧，并通过模块来解析函数与全局变量。

### 指令集

虚拟机共有 79 条指令（opcode `0x00`–`0x4E`；0x4F 起保留；闭包批次 2026-12-24 追加 0x4B–0x4E），覆盖以下几类操作：

| 类别 | 示例指令 |
|---|---|
| 常量与变量 | `LOAD_CONST`、`LOAD_LOCAL`、`STORE_LOCAL` |
| 控制流 | `JUMP`、`JUMP_IF_FALSE`、`JUMP_IF_TRUE` |
| 算术与比较 | `ADD`、`SUB`、`MUL`、`DIV`、`EQ`、`CMP_LT` |
| 位运算 | `BIT_AND`、`BIT_OR`、`SHL`、`SHR` |
| 数组 | `NEW_ARRAY`、`ARRAY_PUSH`、`ARRAY_POP`、`ARRAY_GET`、`ARRAY_SET` |
| 元组 | `NEW_TUPLE`、`TUPLE_GET` |
| 字典 | `NEW_DICT`、`DICT_PUT`、`DICT_GET`、`DICT_TRY_GET`、`DICT_KEYS`、`DICT_VALUES` |
| 集合 | `NEW_SET`、`SET_ADD`、`SET_REMOVE`、`SET_CONTAINS`、`SET_ITEMS` |
| 通用容器 | `LEN`、`SEQ_CONTAINS`、`VALUE_EQ` |
| 对象与类 | `NEW_OBJECT`、`GET_FIELD`、`SET_FIELD`、`IS_KIND`、`LOAD_METHOD` |
| 全局变量 | `GET_GLOBAL`、`SET_GLOBAL` |
| 异常与任务 | `THROW`、`END_FINALLY`、`CLEAR_PENDING`、`GET_PENDING`、`AWAIT`、`YIELD` |
| 调用与匹配 | `CALL_TUPLE`、`TUPLE_FROM_ARRAY`、`IS_TAG` |

可以用 `jadeer-jbc dump` 查看某个函数实际使用的指令。

### 运行限制

为防止程序失控，虚拟机默认设有三道上限：

| 限制 | 默认值 | 超出后的错误 |
|---|------|
| 步数 | 10,000,000 | `step-limit` |
| 调用深度 | 256 | `vm-stack-overflow` |
| 栈槽 | 1,048,576 | `vm-stack-overflow` |

在 `jadeer-vm` 上用 `--max-steps`、`--max-depth`、`--max-stack-slots` 调整，设为 `unlimited` 则不限制。

:::note 为什么编译器需要解除限制
编译器本身是一个很大的程序，它的运行需要的步数与栈空间远超默认值。所以运行 `stage1.jbc` 时要加上三个 `unlimited`。你自己编译出的小程序通常不需要。
:::

### 异常

指令 `THROW` 可以抛出异常。每个函数可以带一张异常表（`ex_table`），表项为 `(start, end, handler, kind, cls_const)`：`kind=JVX_EXCEPT` 按 class 匹配消费异常，`kind=JVX_FINALLY` 无条件进入 finally 处理块；表序权威（内层表项先于外层）。异常会沿调用栈向上查找处理块，跨帧逐帧执行 finally。

编译器从语言级的 `try` / `except` / `else` / `finally` / `raise` 发射这些表项与 `THROW`，并使用一个专门的 opcode **`JO_CLEAR_PENDING = 0x47`** 清除当前帧挂起的 finally 激活（`finally` 体内的 `return` / `break` / `continue` 需要覆盖挂起的完成状态）。`JO_END_FINALLY` 的操作数携带该 finally 的入口标签。虚拟机用一个 **finally 激活栈** 支持 `finally` 体内嵌套 `try`。异常对象统一为 `JThrowable`（class / message / cause）。语言层的使用方式见[异常处理](/docs/exceptions/)。

两个边界：由 `raise` 抛出的语言异常走异常表；虚拟机内部错误（类型错误、栈溢出、超出限制、除零、越界等）整次 unwind、**不查阅异常表**。

### 任务

虚拟机内置了协作式任务：`AWAIT` 等待另一个任务完成，`YIELD` 让出执行权。

:::note 任务尚未在语言中开放
`jadeer-vm` 目前不驱动任务，语言也还没有 `async` / `await` 语法。执行到这两条指令的程序会以 `bad-state` 终止。
:::

## 内建函数

内建函数是运行时提供给程序的能力，例如读写文件、输出文字。`jadeer-vm` 启动时会把它们注册到运行时，程序通过名称来调用。

| 分组 | 名称 |
|---|---|
| 文件 | `fs.read_text`、`fs.write_text`、`fs.read_bytes`、`fs.write_bytes`、`fs.list_dir`、`fs.exists`、`fs.is_dir` |
| 输出 | `stdout.write`、`stdout.flush`、`stderr.write`、`stderr.flush` |
| 进程 | `proc.args`、`proc.env` |
| 时间 | `time.monotonic_ms`、`time.unix_ms` |
| 镜像 | `bc.save_file` |
| 字符串 | `str.len`、`str.at`、`str.starts_with`、`str.ends_with`、`str.from_int`、`str.from_bool`、`str.utf8_bytes` |
| 数值 | `num.float_bits` |
| 字节 | `bytes.concat`、`bytes.fnv1a64` |
| 转换与数学（批次 1） | `conv.int`、`conv.float`、`conv.bool`、`conv.string`、`num.abs`、`num.min`、`num.max` |
| 输出与断言（批次 1） | `print.render`、`assert.fail` |
| 异常（异常处理批次） | `exception.new`、`exception.message`、`exception.with_cause` |
| 文件与目录 | `fs.is_file`、`fs.mkdir`、`fs.remove`、`fs.rename` |
| 环境变量 | `proc.env_has`、`proc.env_or` |
| 字符串方法 | `str.split`、`str.trim`、`str.find`、`str.replace`、`str.to_upper`、`str.substr`、`str.join` 等 |
| 范围 | `range.new`、`range.has`、`range.start`、`range.stop`、`range.step` |
| 集合方法 | `arr.*`（`size`/`insert`/`erase`/`slice`/`sort`/`duplicate` 等）、`dict.*`（`size`/`has`/`erase`/`merge`/`duplicate` 等） |
| 标准流 | `io.read_line`、`io.read_all`、`io.write`、`io.write_line`、`io.write_err`、`io.flush` |

共 **100 项** builtin，id 0–99 固定（0–95 为既有；**2026-12-25 signal 批次 append 97..100**：`signal.connect`(3)、`signal.disconnect`(3)、`signal.is_connected`(3)、`signal.snapshot`(2)，新 `J_HOST_CAP_SIGNAL=1u<<8`）；另有 9 个 Host 异常类（`HostError` 及 7 个子类 + `AssertionError`），共 **109** 个 Host 槽位。其中一部分通过[标准库](/docs/stdlib/)暴露给 Jadeer 程序，其余供编译器与运行时内部使用。`exception.new` / `exception.message` / `exception.with_cause` 供编译器发射异常构造与 `.message` 读取，不是语言表面可直接调用的普通函数。`signal.*` 4 个名字没有用户语法，只由 emitter 对 `sig.emit/connect/disconnect/is_connected` 的内联展开调用。

用 `--no-builtins` 可以关闭内建函数。依赖它们的镜像在加载时会失败（退出码 3）。

## .jbc 文件格式

`.jbc` 是 Jadeer 的字节码镜像格式。

### 结构

| 部分 | 内容 |
|---|---|
| 文件头 | 32 字节：魔数 `JADEERBC`、版本、标志、常量池大小、根索引 |
| 常量池 | 程序用到的全部常量、函数、类与模块记录 |
| 校验和 | 可选的 FNV-1a 64 位校验和 |

所有数据按小端序保存。

### 版本

| 版本 | 说明 |
|---|---|
| v1 | 基础格式 |
| v2 | 增加按名称引用内建函数的记录 |

加载器可以读取两个版本。编译器生成的镜像是 v2。

### 特点

- **确定性**：同样的程序总是生成逐字节相同的镜像。这正是自举固定点能够成立的基础。
- **只保存代码**：镜像保存的是代码与元数据。全局变量在加载后的初始值为 `null`，由程序的初始化代码重新赋值。
- **先校验后构建**：加载分两步，第一步完整校验，任何错误都不会产生副作用；第二步才构建对象。
- **大小上限**：单个镜像最大 64 MiB。

```powershell
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
```

```text
image: .\build\selfhost\stage1.jbc
size: 1235294 bytes
format: JADEERBC v2
flags: checksum
checksum: present
pool: 19392 records
root: #19391 module "main"
module: "main" functions=892 globals=5
```

## 构建

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer jadeer-vm jadeer-jbc
```

只构建这三个工具时不需要编译测试程序，速度较快。要运行测试，需要构建全部目标：

```powershell
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
```

## 测试

### 主测试集

`ctest` 运行 37 个测试程序，全部通过：

| 测试 | 验证内容 |
|---|---|
| `test_gc` | 垃圾回收（显式/stress） |
| `test_gc_auto` | 自动 GC 策略：触发/间隔/字节阈值/epoch 回绕/深链/复用/统计/环境变量 |
| `test_gc_vm_integration` | 分配路径字节记账、VM 栈增长、挂起 finally 跨收集、深链默认策略 |
| `test_values` | 值与类型 |
| `test_bigint` | 大整数 |
| `test_bigint_arithmetic` | 大整数运算 |
| `test_collections` | 数组、元组、字典、集合 |
| `test_objects` | 类与对象 |
| `test_callable` | 可调用值 |
| `test_vm` | 虚拟机 |
| `test_exceptions` | 异常 |
| `test_exceptions_v1` | 语言级 `try` / `except` / `else` / `finally` / `raise` |
| `test_tuple_from_array` | `*args` 的动态元组物化（`JO_TUPLE_FROM_ARRAY`） |
| `test_is_tag` | `any` 主体的容器种类测试（`JO_IS_TAG`） |
| `test_get_pending` | 读取当前帧挂起的异常（`JO_GET_PENDING`） |
| `test_is_callable` | 判断值是否为函数值（`JO_IS_CALLABLE`） |
| `test_make_closure` | 从函数与捕获的 cell 创建闭包（`JO_MAKE_CLOSURE`） |
| `test_callable_arity` | 读取函数值的参数个数（`JO_CALLABLE_ARITY`） |
| `test_bind_method` | 把实例方法与接收者绑定（`JO_BIND_METHOD`） |
| `test_closure_call` | 闭包调用、捕获与动态调用 |
| `test_small_int` | 小整数 unboxed i64 表示与提升 |
| `test_small_int_ops` | 小整数的算术、比较与位运算 |
| `test_tasks` | 任务 |
| `test_suspend` | 挂起与恢复 |
| `test_platform` | 平台层（文件、输出、时钟） |
| `test_vm_language` | 语言级指令 |
| `test_bytecode_format` | `.jbc` 格式 |
| `test_vm_runner` | `jadeer-vm` |
| `test_jbc_tool` | `jadeer-jbc` |
| `test_host_builtins` | 内建函数 |
| `test_jadeer_cli` | 统一 `jadeer` 的参数解析、诊断渲染、JSON 校验与退出码映射（白盒） |
| `test_jadeer_cli_integration` | 统一 `jadeer` 的子进程协议、原子发布、工具链发现与退出码（用 fake VM） |
| `test_jadeer_project_commands` | `jadeer new` / `jadeer init` 的目录状态、模板与退出码（白盒） |
| `test_range` | `Range` 的构造、索引、步长与迭代 |
| `test_string_methods` | String 的 19 个方法 |
| `test_std_fs_io` | `std.fs` 目录操作与 `std.io` 标准流 |
| `test_collection_methods` | Array 与 Dictionary 的新增方法 |

### 独立测试集

`tests/` 下还有四个 `*-independent` 目录。它们是独立的 CMake 工程，不依赖主构建，用来从外部验证同一套行为：

| 目录 | 用例数 | 验证内容 |
|---|---|---|
| `tests/independent` | 65 | 运行时核心 |
| `tests/vm-runner-independent` | 5 | `jadeer-vm` |
| `tests/jbc-tool-independent` | 5 | `jadeer-jbc` |
| `tests/host-builtins-independent` | 4 | 内建函数层 |

```powershell
cmake -S runtime-native/tests/independent -B build-independent -G "Visual Studio 17 2022" -A x64
cmake --build build-independent --config Debug
ctest --test-dir build-independent -C Debug --output-on-failure
```

其他三个目录的用法相同，只需替换路径。

## 泛型、trait 与接口的运行期表示

泛型/抽象类型批次**没有修改 `runtime-native/src`**，也没有新增 opcode、Host builtin 或 `.jbc` 格式字段（该批最大 opcode 仍 `JO_CLEAR_PENDING=0x47`；其后调用语法增强批次追加了 `JO_TUPLE_FROM_ARRAY=0x48`，见下节）。运行期直接复用既有能力：

- **类记录字段**：`flags` bit0 `is_abstract`、bit1 `is_interface`；`traits` 存本类直接 `uses` 的 trait 名；`interfaces` 存本类直接 `implements` 的接口记录（接口记录的 `interfaces` 存它的父接口）；`methods` 除公开方法外还包含 emitter 合成的**接口方法槽**（mangled 名）与接口属性 getter/setter 访问器条目；`statics` 含 trait 复制的每类独立静态槽。
- **指令复用**：`JO_NEW_OBJECT` 已拒绝 abstract/interface 类记录；`JO_IS_KIND` 对接口目标沿 base 链与接口父闭包查实现（`j_class_implements`）；`JO_HAS_TRAIT` 沿类/基类链匹配直接 trait 名；`JO_LOAD_METHOD` 按名在实际类→基类链查找（含接口槽与显式实现）；`JO_GET_FIELD`/`JO_SET_FIELD` 按「基类字段 → trait 字段 → 自身字段」layout。
- **类型擦除**：泛型实例不携带类型实参；`Box[int]` 与 `Box[String]` 共用一个类记录和同一份方法/静态存储；`is`/`as` 只检查原始类。
- **旧镜像**：旧类记录字段值/方法表/static 表与字节码不变；旧镜像在 VM 上照常运行（旧回归 124/124、72 正例 `.jbc` 逐字节相同）。



## 调用语法增强的运行期表示

调用语法增强批次只追加一个 opcode **`JO_TUPLE_FROM_ARRAY = 0x48`**（append-only：弹 Array、压入同序 Tuple，仅用于 `*args` 的动态长度物化），不新增 Host builtin、不改 `.jbc` 格式版本/记录布局：

- **默认参数**：callee-side 默认由入口哨兵 prologue 补值（运行时目标的默认）；接口调用与非 spread 抽象声明调用在调用点注入声明默认值（详见契约 §3.7/§9.4）。
- **varargs**：`*args` 槽位持有 Tuple、`**kwargs` 槽位持有 Dictionary，均由前端显式物化，不使用 VM variadic 标志。
- **`out`**：单元素 Array 盒；被调读写经 `JO_ARRAY_GET`/`JO_ARRAY_SET` 走盒，调用方按形参声明顺序写回；callee 异常不写回。
- **spread**：含 spread 的调用由 emitter 生成专用运行期绑定代码（扁平化位置/关键字 → 绑定/默认 → argv → `JO_CALL_TUPLE`），绑定失败抛可捕获的内置 `TypeError`。
- **兼容性**：旧镜像 validate 0 且运行一致；旧正例 `.jbc` 逐字节不变。



## 当前边界

| 领域 | 现状 |
|---|---|
| 并发 | 单线程；没有抢占、线程或真正的并行 |
| 网络 | 没有 socket、HTTP 或其他网络功能 |
| 任务 | 底层已有，但未对语言开放，`jadeer-vm` 不驱动 |
| 系统接口 | 没有标准输入、FFI、环境变量写入或目录修改 |
| 镜像 | 单模块；没有惰性加载、压缩或加密 |
| 平台 | 主要在 Windows x64 上验证 |

## 近期新增的指令

指令集只追加、不修改已有的编号，因此旧镜像仍然有效。`0x47` 之后新增的四条：

| opcode | 编号 | 栈效果 | 用途 |
|---|---|---|---|
| `JO_CLEAR_PENDING` | `0x47` | — | 清除当前帧挂起的 finally 激活 |
| `JO_TUPLE_FROM_ARRAY` | `0x48` | `[Array] → [Tuple]` | 把数组转成同序元组，用于 `*args` 的动态长度物化 |
| `JO_IS_TAG` | `0x49` | `[v] → [bool]` | 判断 `any` 值是不是某种容器：operand `0` = Array、`1` = Tuple、`2` = Dictionary |
| `JO_GET_PENDING` | `0x4A` | `[] → [v]` | 取出当前帧最内层挂起的异常；没有则为 `null` |

几点说明：

- `JO_IS_TAG` 对任何值都不会报错；operand 大于 2 的镜像会在校验阶段被拒绝。
- `JO_GET_PENDING` 已经完整实现并有测试覆盖，但编译器目前**不发射**它。`with` 语句用通配的 `EXCEPT` + `FINALLY` 表项实现：每个管理器两层，主体异常被捕获后交给 `_exit(error)`；`_exit` 抛出的新异常由更外层再捕获，从而替换当前异常。
- `match` 大量复用已有指令，例如 `JO_LEN`、`JO_ARRAY_GET`、`JO_DICT_CONTAINS`、`JO_GET_FIELD`。字面量比较用的是 `JO_EQ` 而不是 `JO_VALUE_EQ`，因为前者按值的标签严格比较（`1` 不匹配 `1.0`）。

:::note 固定点随之增长
每加入一批语言特性，编译器镜像都会变大。当前固定点为 **1,378,183 字节**，SHA-256 `225e678e81fe6ba4a57aad63a0a34aab6abde37e8ceb16062cb2a0e8c215e301`（2026-12-25 signal 系统批次 t7；previous seed = 上一固定点 1,310,181 B / `510117eb…44ec3`，2026-12-24 性能/标准库批次 t10；更早：1,279,731 B / `596a433d…7073c` 闭包/自动 GC 批次、1,235,294 B / `52d22269…ed1d9` with 批次）。历史数值见[自举编译器](/docs/selfhost-compiler/)。
:::

## 延伸阅读

- [自举编译器](/docs/selfhost-compiler/)：编译器如何把自己编译成 `.jbc`。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的完整参考。


## 闭包 / lambda / 函数值 / Callable 的运行时表示（2026-12-24 批次）

- **Callable 的三种运行期表示**：顶层/静态函数引用 = `JV_BYTECODE_FN`（该函数的常量，不新分配）；绑定实例方法 = 既有 `OBJ_METHOD{fn, receiver}`（新 opcode `JO_BIND_METHOD` 用**静态解析出的函数**创建，不查类表）；闭包 = 新 GC 对象 **`OBJ_CLOSURE=16`**（`JClosure{header, fn, captures}`，每个 lambda 字面量每次求值新建一个）。不新增 JTag/JResult，闭包走 `JV_OBJECT` 句柄族。
- **捕获 cell**：复用单元素 `Array` 盒（与 out 形参盒同构）；lambda 帧布局 = `[参数 0..arity)][捕获槽 arity..arity+capture_count)][其余局部][临时]`；调用闭包时把 captures 数组的 cell 复制到参数槽之后的捕获槽（`JO_CALL` dispatch 的 `OBJ_CLOSURE` 分支；先 root 闭包跨建帧）。捕获的 cell 共享同一对象 → 按引用、晚绑定；`for` 每轮/每次绑定事件新建 cell。
- **新 opcode**（append-only，operand 必须 0）：

| opcode | 值 | 栈效应 | 说明 |
|---|---|---|---|
| `JO_IS_CALLABLE` | `0x4B` | `[v] → [bool]` | `JV_BYTECODE_FN` / `OBJ_METHOD` / `OBJ_CLOSURE` → true，其它 false（不分配） |
| `JO_MAKE_CLOSURE` | `0x4C` | `[fn][captures_array] → [JClosure]` | fn=JV_BYTECODE_FN、caps=JV_ARRAY（cell 盒） |
| `JO_CALLABLE_ARITY` | `0x4D` | `[v] → [int]` | 期望实参个数：bytecode fn `arity`；绑定方法 `fn.arity-1`；闭包 `fn.arity` |
| `JO_BIND_METHOD` | `0x4E` | `[receiver][fn] → [OBJ_METHOD]` | 静态目标 + receiver，不查类表（区别于 `JO_LOAD_METHOD` 的动态虚分派） |

- 既有 `JO_IS_TAG=0x49` 的 selector 从 0..2 扩到 0..6（3=int/4=float/5=bool/6=String；标量 `as` 的运行期严格 tag 复查，失败可捕获 `TypeError` / 可空目标 null）。
- 相等：`j_lang_value_eq` 对两个 `OBJ_METHOD` 比较 `(fn, receiver 身份)`；闭包/函数按指针身份。`==`/`!=` 对 Callable 操作数发 `JO_VALUE_EQ`。容器 `==`/`in` 递归使用。
- `print.render`（host builtin，仍是 38 builtin + 9 Host 异常类 = 47 slots）新增 `JV_BYTECODE_FN` → `<function NAME>` / `<static method NAME>`、`OBJ_METHOD` → `<bound method NAME>`、`OBJ_CLOSURE` → `<closure NAME>`；项目模式名 `module::Name` 去 `::` 前缀。
- GC：`gc_mark_object` 标记 `OBJ_CLOSURE` 的 `fn` 与 `captures`（cell 是 Array → 既有标记路径）。闭包↔cell↔容器环由 mark-sweep 回收（ctest），并自 2026-12-24 自动 GC 批次起**默认自动回收**（见上文"垃圾回收"）：闭包 churn 的峰值内存不再随分配线性增长。
- `OBJ_CLOSURE` 不进 `.jbc`：`j_bc_save` 遇之 → `JR_ERR_UNSERIALIZABLE`。旧镜像/旧正例 `.jbc` 字节不变；ctest 29/29（含 `test_is_callable`、`test_make_closure`、`test_callable_arity`、`test_bind_method`、`test_closure_call`）。

## signal（同步 v1）的运行时表示（2026-12-25 批次）

- **不新增 opcode / JTag / JObjKind / `.jbc` 记录 tag**（合法 opcode 仍 `0x00..0x4E`，`J_GC_KIND_MAX=18`，最大 `JObjKind=17`）；`emit` 由 emitter 用既有 opcode 内联展开（`signal.snapshot` → `JO_LEN` → 循环 `JO_IS_CALLABLE` 守卫 → `JO_CALLABLE_ARITY` 编号检查 → `JO_CALL n` → `JO_POP`），全部临时值为帧局部 GC 根。
- **连接表**：`JObject` 尾部追加内部字段 `signals`（`NULL` 表示无连接，惰性创建）；每条目 `(signal_name: JString, handler: JValue)`，按 connect 顺序。信号身份 =（对象身份, 信号名内容）；trait 复制/interface 要求/继承/泛型按对象+名字自动一致，无需运行期 signal id。
- **host builtin（append 4 行，id 97..100）**：`signal.connect`(3)→void、`signal.disconnect`(3)→void（移最先相等条目，无匹配 no-op）、`signal.is_connected`(3)→bool、`signal.snapshot`(2)→新 Array（连接顺序副本，emitter 内部原语）。`J_HOST_BUILTIN_COUNT` 96→**100**、`J_HOST_CLASS_COUNT=9`、`J_HOST_REGISTRY_SLOTS` 105→**109**、`J_HOST_ABI_VERSION=1` 不变；既有 96 行不变。
- **GC**：`gc.c` 的 `OBJ_OBJECT` 精确追踪表内 name 与 handler（`JV_BYTECODE_FN`/`OBJ_METHOD`/`OBJ_CLOSURE` → `fn`、`receiver`、`captures`/cells 随之保活）；sweep/`j_rt_free` 恰一次销毁表、free-list 复用清零；**无全局根**——对象不可达时表/回调/环一并回收（表不保活 owner）。stress GC 安全；`emit` 每次分配 1 个 snapshot Array（实现观察）。
- **错误**：无新增异常类/错误类别；不透明 handler 个数不符由 emitter 抛可捕获 `TypeError`；host builtin 对非对象/非字符串/非语言 Callable 返回 `JR_ERR_BAD_ARG`/`JR_ERR_BAD_TAG`（既有 host bridge 防御通道，干净程序不可达）。旧 runtime/`--no-builtins` 加载 signal 镜像 → 既有 `JR_ERR_MISSING_BUILTIN`（exit 3）。
- 旧 `.jbc`/旧 fixtures 字节不变；899 个旧 fixtures 用旧固定点与新固定点编译 0 差异；ctest **38/38**（含新 `test_signal`）；固定点 1,378,183 B / `225E678E81FE6BA4A57AAD63A0A34AAB6ABDE37E8CEB16062CB2A0E8C215E301`。详见 [signal 信号（同步 v1）](/docs/signal/) 与仓库 `docs/JADEER_SIGNAL_CONTRACT.md` §6/§8。
