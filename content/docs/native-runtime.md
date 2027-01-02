---
title: 原生运行时
description: runtime-native 的内部结构：垃圾回收、字节码虚拟机、内建函数、.jbc 文件格式，以及如何构建和测试。
section: 工程与参考
order: 4
updated: 2026-12-27
---

`runtime-native/` 是 Jadeer 的执行引擎。它是一个用 C11 编写的库 `jadeer_rt`，没有第三方依赖，提供垃圾回收、容器、对象模型、字节码虚拟机与 `.jbc` 文件的加载和保存。

## 组成

| 目录 | 内容 |
|---|---|
| `include/jadeer_rt.h` | 公开的 C API、指令编号与格式常量 |
| `src/` | 运行时、虚拟机、内建函数与平台层 |
| `tools/` | 统一 `jadeer` CLI、`jadeer-vm` 与 `jadeer-jbc` 的源码 |
| `tests/` | 单元测试与独立测试工程 |

## 垃圾回收

运行时使用**精确、非移动的标记-清除**回收内存，并且默认自动触发：不需要在程序里调用任何函数，也不需要打开 stress 模式。所有由运行时分配的对象都由 GC 持有，不需要手动释放。

```jadeer
func main() -> void:
    var i: int = 0
    while i < 100000:
        var temp: Array[int] = [i]      # 每次循环创建新数组
        i += 1
    print(i)                            # 100000
```

上面这段程序会创建十万个数组，它们在不再被使用后被自动回收，内存不会随循环次数线性增长。

### 触发策略

- 自动策略只在**分配安全点**检查：每当运行时要分配一个新的 GC 对象（数组、字符串、大整数、字典、对象、闭包等），先看自上次回收以来累计的对象数或记账字节数是否达到阈值；达到就先做一次完整回收，再分配。
- **双阈值 OR 触发**：默认下限是 **53,000 个对象**或 **256 MiB** 记账字节。每完成一次回收，两个阈值分别重算为 `max(下限, 2 × 上次存活量)`；存活集越大，两次回收之间允许的分配越多。
- **完整、精确、非移动的 stop-the-world 标记-清除**：从根集合出发标记可达对象，未标记的对象被释放；对象地址不变，因此循环引用不会阻止回收。根包括根栈、虚拟机栈与活动帧、挂起激活、任务队列、宿主注册表，以及只在拥有者可达时才标记的任务快照与等待者。
- 回收是单线程的，会暂停程序直到完成；**暂停时长与存活集成正比**。本实现没有增量标记、分代、并发回收或压缩。
- 标记使用显式工作栈，深链不会耗尽 C 调用栈。部分固定大小的已清扫节点会在有界预算内缓存复用，超出预算的节点直接归还分配器。
- 内存不足或违反 C API 前置条件会终止进程，而不是产生可捕获的语言异常。

### 配置与观测

| 环境变量 | 取值 | 作用 |
|---|---|---|
| `JADEER_GC_DISABLE` | `1` / `true` / `on` / `yes`（大小写不敏感） | 关闭自动策略；显式 `j_gc_collect` 与 stress 模式仍可用 |
| `JADEER_GC_THRESHOLD` | 十进制整数，可带 `K` / `M` / `G` 后缀（按 1024 进制） | 对象数下限；默认 53,000 |
| `JADEER_GC_BYTES` | 同上 | 记账字节下限；默认 256 MiB |
| `JADEER_GC_DEBUG` | `1` 或 `stats` | 运行时销毁时向 stderr 打印一行 GC 统计 |

这些环境变量在每个运行时实例（`JState`）创建时读取一次。无效取值、空值或 `0` 会静默回退到默认值；`JADEER_GC_DISABLE` 取其它值时自动策略保持开启。`JADEER_GC_DEBUG` 打印的统计包括分配/回收次数、存活对象与字节、当前阈值、最长与累计暂停毫秒。

更细的控制通过 C API 提供：`j_gc_set_auto`、`j_gc_set_threshold`、`j_gc_set_byte_threshold`、`j_gc_stats`（`JGcStats`），以及既有的 `j_gc_collect`、`j_gc_set_stress`、`j_gc_object_count`。stress 模式的优先级高于自动策略；关闭自动策略后已经累计的计数仍然保留。

:::warning 暂停读数的精度
暂停时间来自 `j_time_monotonic_ms`。在 Windows 上它基于 `GetTickCount64`，是系统节拍级的整数毫秒读数，短暂的回收可能显示为 `0` 或取整到节拍。不要把 `max_pause_ms` 当作高精度性能计数器；需要精确定位暂停时请用外部性能分析工具。
:::

### 已知限制

- 没有弱引用、终结器或堆上限；回收只由分配安全点、stress 模式或显式 C API 调用触发。
- 回收没有增量、并发、分代或压缩阶段，因此暂停时长随存活对象数增长。
- `JGcStats.max_pause_ms` 的精度受上面说明的时钟粒度限制。
- `for i in range(n)` 仍会把小写 `range(...)` 编译成有 n 个元素的数组；需要惰性遍历时使用值类型 `Range(...)`（额外内存为 O(1)），或者改写为 `while` 循环。

## 虚拟机

虚拟机执行 `.jbc` 镜像中的函数。它维护一个操作数栈和一组调用帧，通过模块记录解析函数与全局变量。`jadeer-vm` 每次启动只加载一个镜像；项目模式经编译器链接后，多个源模块已经在同一个镜像里。

### 指令集

当前指令集共有 **81 条指令**，编号连续覆盖 `0x00`–`0x50`；`0x51` 及以上保留。每条指令是一个 32 位指令单元：高 8 位是 opcode，低 24 位是操作数。下表按类别列出全部指令：

| 类别 | 指令 |
|---|---|
| 常量、栈与局部变量 | `NOP`、`LOAD_NULL`、`LOAD_TRUE`、`LOAD_FALSE`、`LOAD_CONST`、`POP`、`DUP`、`LOAD_LOCAL`、`STORE_LOCAL` |
| 控制流与调用 | `JUMP`、`JUMP_IF_FALSE`、`JUMP_IF_TRUE`、`CALL`、`CALL_TUPLE`、`RET`、`THROW`、`END_FINALLY` |
| 算术与比较 | `ADD`、`SUB`、`MUL`、`DIV`、`FLOORDIV`、`MOD`、`POW`、`EQ`、`CMP_LT`、`CMP_GT`、`NOT`、`VALUE_EQ` |
| 位运算 | `BIT_AND`、`BIT_OR`、`BIT_XOR`、`BIT_INV`、`SHL`、`SHR` |
| 数组与元组 | `NEW_ARRAY`、`ARRAY_PUSH`、`ARRAY_POP`、`ARRAY_GET`、`ARRAY_SET`、`NEW_TUPLE`、`TUPLE_GET`、`TUPLE_FROM_ARRAY` |
| 字典、集合与通用序列 | `NEW_DICT`、`DICT_PUT`、`DICT_GET`、`DICT_TRY_GET`、`DICT_REMOVE`、`DICT_CONTAINS`、`DICT_KEYS`、`DICT_VALUES`、`NEW_SET`、`SET_ADD`、`SET_REMOVE`、`SET_CONTAINS`、`SET_ITEMS`、`LEN`、`SEQ_CONTAINS`、`STR_CONCAT` |
| 类与对象 | `NEW_OBJECT`、`GET_FIELD`、`SET_FIELD`、`IS_KIND`、`HAS_TRAIT`、`GET_STATIC`、`SET_STATIC`、`LOAD_METHOD`、`LOAD_SUPER`、`CALL_METHOD`、`CALL_SUPER` |
| 全局变量 | `GET_GLOBAL`、`SET_GLOBAL` |
| 异常、任务与调用辅助 | `AWAIT`、`YIELD`、`CLEAR_PENDING`、`GET_PENDING`、`IS_CALLABLE`、`MAKE_CLOSURE`、`CALLABLE_ARITY`、`BIND_METHOD`、`IS_TAG` |

完整的编号与栈效果定义以 `runtime-native/include/jadeer_rt.h` 的 `JOp` 枚举及其注释为准。用 `jadeer-jbc dump` 可以查看某个函数实际使用的指令。`CALL_METHOD`（`0x4F`）与 `CALL_SUPER`（`0x50`）是方法调用指令：操作数的高位是实参个数、低位是方法名在常量池里的下标，它们在接收者的运行期类上按名字解析方法并直接进入被调函数，不再先构造绑定方法。

### 运行限制

虚拟机默认设有三道上限：

| 限制 | 默认值 | `jadeer-vm` 选项 | 超出后的错误名 |
|---|---|---|---|
| 步数 | 10,000,000 | `--max-steps <n\|unlimited>` | `step-limit` |
| 调用深度 | 256 | `--max-depth <n\|unlimited>` | `vm-stack-overflow` |
| 栈槽总数 | 1,048,576 | `--max-stack-slots <n\|unlimited>` | `vm-stack-overflow` |

选项值为 `0` 时恢复默认值，`unlimited` 表示不限制。超出限制属于虚拟机运行错误，退出码 5，且不会进入语言层的 `except` 或 `finally`。步数预算按**整个程序**计算：使用事件循环时，所有任务与定时器执行的指令都计入同一个 `--max-steps`。

`--profile`（或环境变量 `JADEER_VM_PROFILE=1`）会在退出时向标准错误打印一行 `VM-PROFILE ...`，包含执行的指令数、各类调用的次数、帧的压入弹出、方法查找的命中与未命中、异常派发、任务挂起等计数。它不改变标准输出，适合对比同一段程序在不同版本上的工作量。

:::note 为什么编译器要解除限制
编译器是一个很大的 Jadeer 程序，运行它所需的步数与栈槽远超默认值。所以 `jadeer-vm ... stage1.jbc` 需要 `--max-steps unlimited --max-depth unlimited --max-stack-slots unlimited`。统一 `jadeer` 的 `build`、`run`、`check` 在调用编译器时会自动传入这些选项；普通小程序通常不需要放宽。
:::

### 异常

指令 `THROW` 抛出异常。每个函数可以带一张异常表（`ex_table`），表项为 `(start, end, handler, kind, cls_const)`：`kind=JVX_EXCEPT` 按异常类匹配并进入 `except`，`kind=JVX_FINALLY` 无条件进入 `finally`。表的顺序是权威的：内层表项先于外层。异常会沿调用栈向上查找处理块，跨帧时逐帧执行 `finally`。

编译器从语言层的 `try` / `except` / `else` / `finally` / `raise` 发射这些表项与 `THROW`。`JO_CLEAR_PENDING` 清除当前帧挂起的 `finally` 激活，供 `finally` 体内的 `return` / `break` / `continue` 覆盖挂起的完成状态；`JO_END_FINALLY` 的操作数携带对应的入口标签。虚拟机用**挂起激活栈**支持 `finally` 体内嵌套 `try`。异常对象在内核中是 `JThrowable`，包含异常类、消息与 cause。

三类失败的处理路径不同：

- 由 `raise` 抛出的语言异常走异常表，可以由 `except` 捕获。在协程体里未捕获的异常向外传播时，错误位置里的函数名是协程体的合成名（如 `main$async`）。
- 宿主内建函数失败（例如 `int("abc")`、空数组上的 `pop()`、字符串下标越界）抛出宿主异常 `Host*`（基类 `HostError`）：可被 `except Host*` / `except HostError` 捕获，`finally` 仍会执行；未捕获时退出码 1，stderr 以 `Uncaught Host<类别>` 开头（例如 `Uncaught HostRange`、`Uncaught HostBadArg`）。
- 虚拟机运行错误（类型错误、栈溢出、超出限制、整数除以零、数组下标越界、字典缺键等）整次 unwind，不查阅异常表，也不执行 `finally`，退出码 5。区分这两种情况的关键是错误由哪一层检测：字符串下标与空数组 `pop()` 走宿主内建，数组下标与字典查找由虚拟机指令完成。

语言层的使用方式见[异常处理](/docs/exceptions/)。

### 任务与事件循环

运行时内置单线程的协作式任务调度：`AWAIT` 等待栈顶的任务完成并挂起当前任务，`YIELD` 让出执行权。`jadeer-vm` 与 `jadeer run` 总是通过 `j_async_run_main` 把入口函数当作一个任务启动，然后驱动事件循环：

- **就绪队列**是严格先进先出的。每个任务运行到 `AWAIT` / `YIELD` 或结束为止，不会被别的任务打断。
- **定时器队列**按（到期时间、创建顺序）排序。队列里有定时器而就绪队列为空时，虚拟时钟直接跳到最早的到期时间，所以 `await sleep(ms)` 不占用真实时间。
- 入口是协程时，包装函数返回的任务被等待到结束；入口是普通函数时，它返回后事件循环继续运行后台任务与定时器，直到两个队列都为空。
- 等待关系成环、没有任何任务能推进时，循环以 `deadlock` 结束；整个程序（所有任务合计）执行的指令数超过 `--max-steps` 时以 `step-limit` 结束。两者都是退出码 5 的运行错误，不查阅异常表。

挂起的任务以快照形式保存整帧：局部变量、操作数栈、挂起的异常与返回值、`finally` 激活状态都会保留，所以 `try` / `finally` / `with` 可以跨越 `await`。标记 GC 根时，任务队列、每个挂起任务的帧快照与等待关系都属于根集合；只有拥有者可达时才标记的任务快照按拥有者处理。

语言层面的用法见[异步：Task、await 与事件循环](/docs/async/)。C API `j_async_run_main`、`j_task_await` 与 `j_task_drive` 可以从宿主程序驱动同一套循环（`j_task_drive` 本身不推进虚拟时钟）。

## 内建函数

内建函数是运行时提供给程序的能力，例如读写文件、输出文字。`jadeer-vm` 启动时会把它们注册到运行时，程序通过名称来调用。源码把这张表写成 1-based 的行号，共 **152 个 builtin**（id 1–152，对应 0-based 槽位 0–151）；下面的分组与表中顺序一致，最后的 signal（97–100）、JSON（101–112）、进程执行（113–114）、路径（115–123）、文件系统扩展（124–129）、日志（130–139）、随机数（140–148）与异步（149–152）依次排在表尾。

| 分组 | builtin 名称 |
|---|---|
| 文件系统 | `fs.read_text`、`fs.write_text`、`fs.read_bytes`、`fs.write_bytes`、`fs.list_dir`、`fs.exists`、`fs.is_dir`、`fs.is_file`、`fs.mkdir`、`fs.remove`、`fs.rename`、`fs.temp_dir`、`fs.temp_file`、`fs.temp_directory`、`fs.walk`、`fs.copy_file`、`fs.copy_tree` |
| 标准流 | `stdout.write`、`stdout.flush`、`stderr.write`、`stderr.flush` |
| 进程与参数 | `proc.args`、`proc.env`、`proc.env_has`、`proc.env_or`、`proc.run`、`proc.run_bytes` |
| 时间 | `time.monotonic_ms`、`time.unix_ms` |
| 镜像保存 | `bc.save_file` |
| 字符串 | `str.len`、`str.at`、`str.starts_with`、`str.ends_with`、`str.from_int`、`str.from_bool`、`str.utf8_bytes`、`str.split`、`str.trim`、`str.trim_start`、`str.trim_end`、`str.trim_chars`、`str.trim_start_chars`、`str.trim_end_chars`、`str.strip_edges`、`str.contains`、`str.find`、`str.rfind`、`str.replace`、`str.to_upper`、`str.to_lower`、`str.substr`、`str.left`、`str.right`、`str.repeat`、`str.join` |
| 数值 | `num.float_bits`、`num.abs`、`num.min`、`num.max` |
| 字节 | `bytes.concat`、`bytes.fnv1a64` |
| 转换 | `conv.int`、`conv.float`、`conv.bool`、`conv.string` |
| 输出与断言 | `print.render`、`assert.fail` |
| 异常支持 | `exception.new`、`exception.message`、`exception.with_cause` |
| 范围 | `range.new`、`range.start`、`range.stop`、`range.step`、`range.size`、`range.is_empty`、`range.has` |
| 数组方法 | `arr.size`、`arr.is_empty`、`arr.insert`、`arr.erase`、`arr.pop_at`、`arr.clear`、`arr.has`、`arr.find`、`arr.slice`、`arr.reverse`、`arr.sort`、`arr.duplicate` |
| 字典方法 | `dict.size`、`dict.is_empty`、`dict.has`、`dict.erase`、`dict.clear`、`dict.merge`、`dict.duplicate` |
| 标准 I/O | `io.write_line`、`io.write_err_line`、`io.write_bytes`、`io.write_err_bytes`、`io.read_line`、`io.read_all`、`io.read_all_bytes` |
| signal | `signal.connect`、`signal.disconnect`、`signal.is_connected`、`signal.snapshot` |
| JSON | `json.parse`、`json.is_valid`、`json.stringify`、`json.stringify_pretty`、`json.kind`、`json.is_null`、`json.as_bool`、`json.as_int`、`json.as_float`、`json.as_string`、`json.as_array`、`json.as_object` |
| 路径 | `path.join`、`path.normalize`、`path.basename`、`path.dirname`、`path.extname`、`path.stem`、`path.is_absolute`、`path.relative`、`path.separator` |
| 日志 | `log.default_logger`、`log.create`、`log.set_level`、`log.log`、`log.trace`、`log.debug`、`log.info`、`log.warn`、`log.error`、`log.close` |
| 随机 | `random.seed`、`random.randomize`、`random.next_u64`、`random.next_int`、`random.next_range`、`random.next_float`、`random.next_bool`、`random.choice`、`random.shuffle` |
| 异步 | `async.new_task`、`async.try_start`、`async.sleep`、`async.yield_now` |

另有 **9 个 Host 异常类**：`HostError` 及其 7 个子类（`HostNotFound`、`HostIO`、`HostBadArg`、`HostRange`、`HostInvalidUtf8`、`HostBadState`、`HostUnserializable`），以及 `AssertionError`。builtin 与 Host 类合计 **161 个注册槽位**（152 builtins + 9 Host classes）。

这些名字不都是面向用户的普通函数：有的通过[标准库](/docs/stdlib/)导出，有的由编译器按方法调用语法分发（例如 `arr.*`、`str.*`）；`exception.*`、`print.render` 与 `signal.*` 主要由编译器或运行时内部调用。`signal.*` 没有对应的用户函数语法，它们由编译器对 `emit` / `connect` / `disconnect` / `is_connected` 的展开代码调用。`json.*`/`proc.run*`/`path.*`/`fs.temp_*`/`fs.walk`/`fs.copy_*`/`log.*`/`random.*` 通过 `std.json`/`std.process`/`std.path`/`std.fs`/`std.log`/`std.random` 的合成签名导出。`async.new_task` 由每个协程的包装函数调用，用来创建任务；`async.sleep` 与 `async.yield_now` 就是 `std.async` 的 `sleep` 与 `yield_now`；`async.try_start` 由 `spawn` 的展开代码调用，启动一个待处理的任务。

用 `--no-builtins` 启动 `jadeer-vm` 可以不注册任何宿主内建与 Host 异常类。镜像如果引用了这些名字，加载会失败，退出码 3，stderr 以 `jadeer-vm: cannot load module '…': missing builtin` 开头；不引用宿主的镜像仍可运行。使用了 `await` 或 `spawn` 的程序一定引用 `async.*`，因此不能用 `--no-builtins` 运行。

宿主内建之外，运行时还会在启动时读取**原生扩展**的清单，把扩展声明的函数登记到各自的 `std.<模块>` 名下；镜像引用了未安装的扩展函数时，加载同样以退出码 3 失败，消息是 `cannot load module …: missing extension`。扩展的发现规则与清单格式见[扩展与可选库](/docs/extensions/)。

## .jbc 文件格式

`.jbc` 是 Jadeer 的字节码镜像格式。`jadeer-jbc info` 与 `dump` 的完整示例见[编译器内部](/docs/runtime/#镜像里有什么)。

### 结构

| 部分 | 内容 |
|---|---|
| 文件头 | 32 字节：8 字节魔数 `JADEERBC`，随后是小端 `u32` 版本、标志、常量池条目数、根记录下标，以及 8 字节保留区（必须为 0） |
| 常量池记录 | 每条记录为 1 字节 tag、小端 `u32` 体长与记录体；记录包括函数、类、字符串、大整数、模块、宿主 builtin 与宿主类等 |
| 校验和 | 可选的 FNV-1a 64 位校验和，覆盖校验和字段之前的全部镜像字节 |

所有数据按小端序保存。标志目前只使用 bit0（存在校验和）；未知标志位或非零保留区会被加载器拒绝。

### 版本

| 版本 | 说明 |
|---|---|
| v1 | 最早的格式；只含基础记录 tag |
| v2 | 增加按名称引用宿主 builtin 与宿主类的记录 |
| v3 | 当前格式：记录布局与 v2 相同，加载期把类名、字段名、方法名、模块名等字符串驻留（intern）成表下标，并支持 `CALL_METHOD` / `CALL_SUPER` 按名字直接调用方法 |

加载器**只接受 v3**：v1 与 v2 镜像在版本检查处就以 `unsupported .jbc version` 被拒绝（`jadeer-jbc` 退出码 3，`jadeer-vm` 退出码 3）。自举编译器与运行时的 `j_bc_save` 都写出 v3。用旧版本编译器生成的镜像需要用当前的编译器重新编译。

### 特点

- **确定性**：同一份源码在相同编译器下生成逐字节相同的镜像。常量池顺序、函数/类编号与模块顺序都来自源码与确定的导入图顺序，不依赖内存地址或哈希遍历顺序。这正是自举固定点能够成立的基础。
- **只保存代码与元数据**：加载后的全局变量初始值为 `null`，由程序的全局初始化代码重新赋值。
- **先校验后构建**：加载分两步：第一步完整校验文件头、记录、引用、异常表与指令操作数；任何错误都不会留下部分构建的对象。第二步才创建类和函数等运行时对象。
- **上限**：单个镜像最大 64 MiB，常量池最多 2²⁴ 条记录，单条字符串记录最大 16 MiB。

## 语言特性的运行期表示

### 泛型、trait 与接口的运行期表示

泛型实例不携带类型实参：`Box[int]` 与 `Box[String]` 共用同一个运行期类记录；`is` / `as` 只检查原始类，运行期不会比较类型实参。

- **类记录**：`JClass` 有 `is_abstract` 与 `is_interface` 标志。`.jbc` 的类记录用 flags 的 bit0 表示抽象类、bit1 表示接口。`traits` 保存该类直接 `uses` 的 trait 名；`interfaces` 保存直接 `implements` 的接口类，接口记录自己的 `interfaces` 保存父接口。
- **创建**：`JO_NEW_OBJECT` 拒绝抽象类与接口类的记录，因此不能实例化它们。
- **类型判断**：`JO_IS_KIND` 对普通类沿继承链检查；目标为接口时，还沿已实现接口的父接口闭包检查。对 trait 使用 `JO_HAS_TRAIT`：它沿实际类与基类链匹配直接 `uses` 的 trait 名，不沿 trait 自己的 `uses` 传递。
- **方法表**：接口方法槽与接口属性的 getter/setter 访问器由编译器写进类记录的方法表；`JO_LOAD_METHOD` / `JO_LOAD_SUPER` 在运行期按记录中的方法解析，`JO_GET_FIELD` 使用统一的字段槽布局。
- **GC**：类记录与其中的 trait/接口引用是 GC 对象图的一部分，由标记阶段精确追踪。

### 函数值与闭包的运行时表示

`Callable` 在运行期有三种表示：

| 值的来源 | 运行期表示 |
|---|---|
| 顶层函数或静态函数引用 | `JV_BYTECODE_FN`，直接指向函数常量，不新分配对象 |
| 绑定实例方法 | `OBJ_METHOD`，保存函数与接收者；由 `JO_BIND_METHOD` 使用编译期解析出的目标函数创建 |
| lambda 闭包 | `OBJ_CLOSURE`（`JClosure` 对象，`kind=16`），保存函数与捕获单元数组；每次求值 lambda 都新建一个闭包 |

闭包与捕获的关键事实：

- 捕获单元是单元素 `Array` 盒，与 `out` 参数使用的盒同构。被捕获变量按引用共享，晚绑定的读取看到盒中的当前值；`for` 每轮、`with` 绑定与 `except` 绑定等绑定事件会创建新的盒。
- 调用闭包时，虚拟机把闭包捕获数组中的每个单元复制到被调函数的捕获槽。lambda 帧布局是参数槽、捕获槽、其余局部槽与临时槽依次排列。
- `JO_IS_CALLABLE` 对 `JV_BYTECODE_FN`、`OBJ_METHOD` 与 `OBJ_CLOSURE` 返回 `true`，对其它值返回 `false`，不分配对象。
- 闭包与绑定方法的 `==` 使用语言值相等语义：绑定方法比较函数与接收者身份，闭包与函数引用比较身份。
- GC 精确追踪 `OBJ_CLOSURE` 的函数与捕获数组、`OBJ_METHOD` 的函数与接收者，因此闭包↔捕获单元↔容器之间的环可以被回收。

与函数值相关的 opcode 如下（`JO_IS_TAG` 的 selector 也从 0–2 扩展到 0–6，其中 3–6 分别表示 int、float、bool、String）：

| opcode | 编号 | 栈效果（自栈顶算起） | 用途 |
|---|---|---|---|
| `JO_IS_CALLABLE` | `0x4B` | `[v] → [bool]` | 判断值是否为语言层 Callable，不分配 |
| `JO_MAKE_CLOSURE` | `0x4C` | `[fn][captures] → [closure]` | 用函数与捕获单元数组创建闭包 |
| `JO_CALLABLE_ARITY` | `0x4D` | `[v] → [int]` | 动态调用期望的位置实参个数：函数为 arity，绑定方法为 arity−1，闭包为函数 arity |
| `JO_BIND_METHOD` | `0x4E` | `[receiver][fn] → [bound method]` | 把静态解析出的函数绑定到接收者，不在运行期查类表 |
| `JO_CALL_METHOD` | `0x4F` | `[receiver][arg…] → [result]` | 按方法名在接收者的运行期类上解析并调用；操作数高位是实参个数、低位是名字的常量池下标 |
| `JO_CALL_SUPER` | `0x50` | `[receiver][arg…] → [result]` | 与 `CALL_METHOD` 相同，但从当前函数的父类目标开始查找（`super.m(...)`） |

`print.render` 对函数值显示 `<function NAME>` 或 `<static method NAME>`，对绑定方法显示 `<bound method NAME>`，对闭包显示 `<closure NAME>`；项目模式名字中的模块前缀会被去掉。运行期闭包对象不进 `.jbc`：保存镜像时遇到不能序列化的运行时值会返回 `JR_ERR_UNSERIALIZABLE`。

### signal 的运行时表示

同步 signal 没有新增 opcode、值标签、对象种类或 `.jbc` 记录 tag；它复用 `LOAD_METHOD` / `CALL` 与既有内建。

- **连接表**：每个 `JObject` 有一个可空的 `signals` 字段，第一次成功 `connect` 时才创建表。表项是 `(signal_name: JString, handler: JValue)`，按连接顺序保存。信号身份由“对象身份 + 信号名内容”决定；trait 复制、接口要求、继承与泛型替换不需要运行期 signal ID。
- **handler**：只接受语言层 Callable，即 `JV_BYTECODE_FN`、`OBJ_METHOD` 或 `OBJ_CLOSURE`。静态签名不符在编译期报 `SignalHandlerMismatch`；不透明的 `Callable` handler 在运行期只检查实参个数，数量不符会抛出可捕获的 `TypeError`。
- **内建**：`signal.connect`、`signal.disconnect`、`signal.is_connected`、`signal.snapshot` 占 builtin id 97–100。`disconnect` 移除最先匹配的条目，没有匹配时是 no-op；`is_connected` 在任一匹配条目存在时返回 `true`；`emit` 通过 `signal.snapshot` 取得连接顺序的副本，因此发射期间发生的连接/断开不会改变本轮已经取得的快照。
- **GC**：从 `OBJ_OBJECT` 的标记分支可以精确追踪连接表中的信号名与 handler，handler 又追踪绑定接收者或闭包捕获。连接表不是全局根：对象不可达时，表、handler 与相关的环会一起被回收。
- **错误**：没有新增异常类。传入不合法的对象/名字/handler 时，宿主内建返回既有的 `JR_ERR_BAD_TAG` 或 `JR_ERR_BAD_ARG`；正常语言程序不会走到这些防御分支。

语言规则与完整 v1 边界见 [signal 信号](/docs/signal/)。

### JSON、进程、路径、日志与随机数的宿主表示

这些能力只增加了宿主内建表的新行（id 101–148），没有新的指令、值标签、对象种类、`.jbc` 记录或异常类。加上异步的 149–152，头文件中对应的常量是 `J_HOST_BUILTIN_COUNT` 152、`J_HOST_CLASS_COUNT` 9、`J_HOST_REGISTRY_SLOTS` 161、`J_HOST_ABI_VERSION` 1，以及能力位 `J_HOST_CAP_JSON`、`J_HOST_CAP_PATH`、`J_HOST_CAP_RANDOM`、`J_HOST_CAP_LOG`、`J_HOST_CAP_ASYNC`。

- **JSON**：`json.parse` 把对象建成 `Dictionary[String, any]`、数组建成 `Array[any]`、整数建成 `int`（超出 64 位范围时是大整数）、带小数或指数的数建成 `float`。`json.as_array` / `json.as_object` 返回同一个容器；`json.stringify` 只接受可表示为 JSON 的值。上限由 `J_JSON_MAX_INPUT_BYTES`（16 MiB）、`J_JSON_MAX_OUTPUT_BYTES`（64 MiB）与 `J_JSON_MAX_DEPTH`（128）给出。
- **进程**：`proc.run` / `proc.run_bytes` 同步等待子进程，返回 `Tuple[int, bool, String, String]` 或 `Tuple[int, bool, Array[int], Array[int]]`。Windows 用 `CreateProcessW`（只继承三个管道端、不弹出控制台窗口）；POSIX 用 `pipe` / `fork` / `execve` 与 `waitpid`。参数与限制见 `J_PROC_MAX_*` 与 `J_PROC_TIMEOUT_MAX_MS`。
- **路径**：九个 `path.*` 行只做字符串处理，不访问文件系统；Windows 上按盘符、UNC 与根相对路径的规则识别，POSIX 只认 `/`。
- **文件系统扩展**：`temp_*` 以独占方式创建新条目，随机后缀来自操作系统的随机源；`walk` 用显式栈遍历并在每个目录内按名字排序；`copy_file` 先写暂存文件再原子替换；`copy_tree` 跳过链接与特殊文件。上限由 `J_FS_WALK_MAX_DEPTH`（256）与 `J_FS_WALK_MAX_ENTRIES`（200000）给出。
- **日志**：运行时状态里有一张日志器句柄表，默认日志器是 1，新句柄单调递增且不复用，同时存活的上限是 `J_LOG_MAX_LOGGERS`（64）。stdout / stderr 日志器复用程序的标准流；文件日志器在运行时状态释放时关闭。
- **随机数**：运行时状态里保存 32 字节的 xoshiro256** 状态，由 SplitMix64 播种；`next_u64` 返回无符号的 64 位整数（超过有符号 64 位范围时是大整数），参数错误不会改变状态。

这些内建的失败与其它宿主内建一样，以 `Host*` 异常报告（可用 `except Host*` / `except HostError` 捕获；未捕获时退出码 1）。语言层面的用法见[标准库](/docs/stdlib/)。

## 当前边界


| 领域 | 现状 |
|---|---|
| 并发 | 单线程协作式：任务只在 `await` / `yield_now` 处让出，没有抢占、线程或真正的并行 |
| 网络 | 没有 socket、HTTP 或其他网络功能 |
| 任务 | 语言有 `await`、`Task[T]` 与 `std.async` 的 `spawn` / `sleep` / `yield_now`；`sleep` 只推进虚拟时钟，没有真实的定时器、异步 I/O、取消或任务组，阻塞调用会卡住整个事件循环 |
| 系统接口 | 有标准输入读取（`std.io.read_line` / `read_all` / `read_all_bytes`）、文件与目录操作（读、写、枚举、创建、删除、重命名、临时文件、遍历、复制）、环境变量读取（`std.env.get` / `has` / `get_or`）、同步子进程（`std.process.run` / `run_bytes`：参数数组、无 shell、超时由结果里的 `timed_out` 表示）、JSON（`std.json`：`any` 树加类型化访问器）、纯词法路径（`std.path`）、同步日志（`std.log`）与可复现的伪随机数（`std.random`，不是密码学安全的随机源）；没有 FFI、环境变量写入、socket/HTTP、终端仿真或后台进程 |
| 镜像 | 每次启动只加载一个镜像；项目模式的多个源模块会被编译进同一个镜像；没有惰性加载、压缩或加密 |
| 平台 | 当前主要在 Windows x64 上验证；源码包含 POSIX 分支，但其它平台不是主要验证目标 |
| 扩展 | 原生扩展通过清单把函数登记到 `std.<模块>`；扩展自身的 ABI 见 `runtime-native/include/jadeer_ext.h`，发现规则见[扩展与可选库](/docs/extensions/) |

## 构建

以下命令以 Windows x64 与 Visual Studio 17 2022 生成器为例：

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer jadeer-vm jadeer-jbc
```

只构建这三个工具时不需要编译测试程序。要运行测试，需要构建全部目标：

```powershell
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
```

## 测试

`ctest` 运行运行时的主测试集，覆盖以下方面：GC 的显式收集、stress 与自动策略（触发、字节阈值、深链、环境变量与统计）、GC 与虚拟机的集成、值与类型、大整数、容器与集合、类与对象、Callable 与闭包、虚拟机指令、语言层异常、协作式任务、平台层、`.jbc` 格式、`jadeer-vm` 与 `jadeer-jbc` 工具、宿主内建函数、统一 `jadeer` 命令、Range、String 方法、`std.fs` / `std.io` 以及同步 signal。

`runtime-native/tests/` 下还提供若干与主构建分离的独立 CMake 测试工程，可以从外部链接同一个运行时，验证公开 C API 与工具行为。以 `tests/independent` 为例：

```powershell
cmake -S runtime-native/tests/independent -B build-independent -G "Visual Studio 17 2022" -A x64
cmake --build build-independent --config Debug
ctest --test-dir build-independent -C Debug --output-on-failure
```

其它独立测试工程使用相同的 configure / build / test 步骤，只需替换 `-S` 的目录名。

## 延伸阅读

- [编译器内部](/docs/runtime/)：看 `.jbc` 镜像由哪些阶段生成。
- [自举编译器](/docs/selfhost-compiler/)：编译器如何把自己编译成 `.jbc`，以及怎样验证固定点。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的完整参考。
- [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)：在项目里实际使用这些工具。
