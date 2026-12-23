---
title: 原生运行时
description: runtime-native 的内部结构：垃圾回收、字节码虚拟机、内建函数、.jbc 文件格式，以及如何构建和测试。
section: 工程与参考
order: 3
updated: 2026-12-22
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

运行时使用**保守式标记-清除**回收内存。所有对象都由运行时持有，不需要手动释放。

```jadeer
func main() -> void:
    var i: int = 0
    while i < 100000:
        var temp: Array[int] = [i]      # 每次循环创建新数组
        i += 1
    print(i)                            # 100000
```

上面这段程序会创建十万个数组，它们在不再被使用后被回收，内存不会持续增长。

- 回收是单线程的，会暂停程序直到完成。
- 循环引用的对象也能被正确回收。
- 内存不足或违反 API 前置条件会直接终止程序，而不是可恢复的错误。

## 虚拟机

虚拟机执行 `.jbc` 镜像中的函数。它维护一个操作数栈和一组调用帧，并通过模块来解析函数与全局变量。

### 指令集

虚拟机共有 72 条指令（opcode 0x00–0x47），覆盖以下几类操作：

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
| 异常与任务 | `THROW`、`END_FINALLY`、`CLEAR_PENDING`、`AWAIT`、`YIELD` |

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

共 **38 项** builtin，id 0–38 固定不变；另有 9 个 Host 异常类（`HostError` 及 7 个子类 + `AssertionError`），共 47 个 Host 槽位。其中一部分通过[标准库](/docs/stdlib/)暴露给 Jadeer 程序，其余供编译器与运行时内部使用。`exception.new` / `exception.message` / `exception.with_cause` 供编译器发射异常构造与 `.message` 读取，不是语言表面可直接调用的普通函数。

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

`ctest` 运行 20 个测试程序，全部通过：

| 测试 | 验证内容 |
|---|---|
| `test_gc` | 垃圾回收 |
| `test_values` | 值与类型 |
| `test_bigint` | 大整数 |
| `test_bigint_arithmetic` | 大整数运算 |
| `test_collections` | 数组、元组、字典、集合 |
| `test_objects` | 类与对象 |
| `test_callable` | 可调用值 |
| `test_vm` | 虚拟机 |
| `test_exceptions` | 异常 |
| `test_exceptions_v1` | 语言级 `try` / `except` / `else` / `finally` / `raise` |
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

## 泛型、trait 与接口的运行期表示（2026-12-22）

泛型/抽象类型批次**没有修改 `runtime-native/src`**，也没有新增 opcode、Host builtin 或 `.jbc` 格式字段（该批最大 opcode 仍 `JO_CLEAR_PENDING=0x47`；其后调用语法增强批次追加了 `JO_TUPLE_FROM_ARRAY=0x48`，见下节）。运行期直接复用既有能力：

- **类记录字段**：`flags` bit0 `is_abstract`、bit1 `is_interface`；`traits` 存本类直接 `uses` 的 trait 名；`interfaces` 存本类直接 `implements` 的接口记录（接口记录的 `interfaces` 存它的父接口）；`methods` 除公开方法外还包含 emitter 合成的**接口方法槽**（mangled 名）与接口属性 getter/setter 访问器条目；`statics` 含 trait 复制的每类独立静态槽。
- **指令复用**：`JO_NEW_OBJECT` 已拒绝 abstract/interface 类记录；`JO_IS_KIND` 对接口目标沿 base 链与接口父闭包查实现（`j_class_implements`）；`JO_HAS_TRAIT` 沿类/基类链匹配直接 trait 名；`JO_LOAD_METHOD` 按名在实际类→基类链查找（含接口槽与显式实现）；`JO_GET_FIELD`/`JO_SET_FIELD` 按「基类字段 → trait 字段 → 自身字段」layout。
- **类型擦除**：泛型实例不携带类型实参；`Box[int]` 与 `Box[String]` 共用一个类记录和同一份方法/静态存储；`is`/`as` 只检查原始类。
- **旧镜像**：旧类记录字段值/方法表/static 表与字节码不变；旧镜像在 VM 上照常运行（旧回归 124/124、72 正例 `.jbc` 逐字节相同）。

详见仓库 `docs/JADEER_GENERICS_ABSTRACT_CONTRACT.md` §6 与 `docs/RUNTIME_NATIVE_VM_LANGUAGE_CONTRACT.md` 的批次后记。

## 调用语法增强的运行期表示（2026-12-23）

调用语法增强批次只追加一个 opcode **`JO_TUPLE_FROM_ARRAY = 0x48`**（append-only：弹 Array、压入同序 Tuple，仅用于 `*args` 的动态长度物化），不新增 Host builtin、不改 `.jbc` 格式版本/记录布局：

- **默认参数**：callee-side 默认由入口哨兵 prologue 补值（运行时目标的默认）；接口调用与非 spread 抽象声明调用在调用点注入声明默认值（详见契约 §3.7/§9.4）。
- **varargs**：`*args` 槽位持有 Tuple、`**kwargs` 槽位持有 Dictionary，均由前端显式物化，不使用 VM variadic 标志。
- **`out`**：单元素 Array 盒；被调读写经 `JO_ARRAY_GET`/`JO_ARRAY_SET` 走盒，调用方按形参声明顺序写回；callee 异常不写回。
- **spread**：含 spread 的调用由 emitter 生成专用运行期绑定代码（扁平化位置/关键字 → 绑定/默认 → argv → `JO_CALL_TUPLE`），绑定失败抛可捕获的内置 `TypeError`。
- **兼容性**：旧镜像 validate 0 且运行一致；旧正例 `.jbc` 逐字节不变。

详见 `docs/JADEER_CALL_SYNTAX_CONTRACT.md` §9 与 `docs/JADEER_CALL_SYNTAX_INTEGRATION_REPORT_2026-12-23.md`。

## 当前边界

| 领域 | 现状 |
|---|---|
| 并发 | 单线程；没有抢占、线程或真正的并行 |
| 网络 | 没有 socket、HTTP 或其他网络功能 |
| 任务 | 底层已有，但未对语言开放，`jadeer-vm` 不驱动 |
| 系统接口 | 没有标准输入、FFI、环境变量写入或目录修改 |
| 镜像 | 单模块；没有惰性加载、压缩或加密 |
| 平台 | 主要在 Windows x64 上验证 |

## 延伸阅读

- [自举编译器](/docs/selfhost-compiler/)：编译器如何把自己编译成 `.jbc`。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的完整参考。

## 模式匹配批次（2026-12-23）

模式匹配 v1 只追加一个 opcode **`JO_IS_TAG = 0x49`**（append-only）：`[v] → [bool]`，operand `0 = Array`、`1 = Tuple`、`2 = Dictionary`（用于 `any` 主体的容器种类测试；对任何值都不报错，`operand > 2` 被 validate 拒绝）。其余匹配全部复用既有 opcode：`JO_EQ`（tag 严格；**不用**会做数值跨类型相等的 `JO_VALUE_EQ`）、`JO_IS_KIND`、`JO_LEN`、`JO_ARRAY_GET`/`JO_TUPLE_GET`、`JO_DICT_CONTAINS`/`JO_DICT_GET`/`JO_DICT_KEYS`、`JO_GET_FIELD`、`JO_NEW_ARRAY`/`JO_NEW_DICT` 等。`.jbc` 格式/版本/记录布局不变，旧镜像 validate 0、旧正例 `.jbc` 字节不变。`JO_IS_KIND` 对 throwable 只在目标是异常类时命中；`print.render` 扩展了异常值（`Class: message` / `Class`）与实例（`<ClassName>`）的渲染，`print` 静态门禁允许 `any` 与异常类。详见 [JADEER_MATCH_CASE_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_MATCH_CASE_CONTRACT.md) §6。

## with 上下文管理批次（2026-12-23）

with 批次追加唯一 opcode **`JO_GET_PENDING = 0x4A`**（append-only、无操作数、operand 必须 0）：`[] → [v]`，`v` 是当前帧最内层挂起异常对象（激活 `kind == EXCEPTION`）否则 `JV_NULL`；只读（不清挂起）、不分配、不抛语言异常、恰 1 步。`vm.c` 校验/执行、`bc_format.c`、`jbc_tool.c` 名称与助记符、ctest `test_get_pending` 已同步；0x4B 成为第一个保留 opcode。`.jbc` 格式/版本/记录布局不变，旧镜像 validate 0、旧正例 `.jbc` 逐字节不变。

**本批 emitter 不发射 `JO_GET_PENDING`**（该 opcode 仍完整实现并有原生测试；含 0x4A 的补丁镜像经验证可被 validate/dump/info/VM 接受）。实际 with 发射：按条目嵌套展开，同一条 with 的所有层共享 `exc/sup/ret` 临时槽；每层恰 2 个异常表项 `[通配 EXCEPT(JV_NULL), FINALLY]`（同区段、内层先 append、`handler == region end`）；主体异常由通配 EXCEPT 捕获并把异常对象压栈交给 `_exit(error)`；`_exit` 抛异常由外层 with 的通配 EXCEPT 再捕获（替换当前异常并复位抑制）；`return` 由 FINALLY 表项续扫；`break`/`continue` 复用既有 finally 帧/action dispatch；with 路径不使用 `JO_CLEAR_PENDING`。with 程序新增恰 1 个 `JV_NULL` 池常量（tag 0x00，仅含 with 程序创建、程序级去重）作通配 EXCEPT 的 `cls_const`。

固定点：**1,235,294 B / `52d22269189ed492eb3971635353ed4a2598ebd9a71f10fe1e682661f52ed1d9`**（旧种子 1,206,895 B / `4fdd979a…ca8a`）；oracle 探针 229/229；native 对拍 with 214/214 + reject_ok 4/4；`ctest` 23/23。详见 [JADEER_WITH_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_WITH_CONTRACT.md) 与 [JADEER_WITH_INTEGRATION_REPORT_2026-12-23.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_WITH_INTEGRATION_REPORT_2026-12-23.md)。
