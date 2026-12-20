---
title: 原生运行时
description: 深入 C11 runtime-native：GC、VM、Host Builtins RN-J、jadeer-vm / jadeer-jbc 工具链与 .jbc v1/v2。
section: 工程与参考
order: 3
updated: 2026-12-21
---

`runtime-native/` 是 Jadeer 的原生执行基座：用 C11 编写、无第三方依赖的库 `jadeer_rt`。它提供 GC、容器、对象模型、字节码 VM、异常、协作式任务、平台层、`.jbc` 序列化，并已扩展出**原生 VM 工具链**与**宿主 builtin 层**。
:::status 当前定位：原生 VM 已可独立跑 `.jbc`，但不是默认 `jadeer` 后端
截至 2026-12-21，`jadeer-vm` 可以加载 `.jbc` 并执行，`jadeer-jbc` 可以做 info / validate / dump；自举编译器已完成跨模块链接与固定点（stage1 == stage2 == stage3），其三级 585,048 字节镜像就是由 `jadeer-vm` 实际运行/生成的。公开仓库只有这条 native 执行路径，由 C11 runtime-native 承担全部执行与工具能力。当前语言级 signal/事件循环与 async 仍未纳入自举子集。详见[自举编译器](/docs/selfhost-compiler/)与[路线图](/docs/roadmap/)。
:::
## 版本基线（2026-12-21）
| 项目 | 当前结果 |
|---|---|
| 实现语言与约束 | C11，无第三方依赖；单线程契约；主验证平台 Windows MSVC x64 |
| 主 ctest | **17 / 17 通过**（新增 `test_vm_runner`、`test_jbc_tool`、`test_host_builtins`） |
| `tests/independent` | **65 / 65 通过**（含 RN-J 单元层 `test_rnj_registry/call/format/error/gc`） |
| 工具独立套件 | `vm-runner-independent` **5 / 5**；`jbc-tool-independent` **5 / 5** |
| 宿主层独立套件 | `host-builtins-independent` **4 / 4** |
| Host Builtins | **26 项**核心表；`J_HOST_ABI_VERSION = 1`；`J_HOST_BUILTIN_COUNT = 26`；注册表 34 slots |
| VM 指令集 | **71 个 opcode**，`0x00`–`0x46`（含 `0x00 NOP`） |
| 字节码格式 | `.jbc` **v1 / v2** 双形态加载；v2 增加 Host Builtin / Host 类记录，魔数仍为 `JADEERBC` |
| 原生工具版本 | `jadeer-vm 0.2.0`、`jadeer-jbc 0.2.0` |
| 补充验证 | `test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks**；GLM 5.4 复核全部 PASS |
## 交付地图：从值到工具链
| 阶段 | 主要交付 |
|---|---|
| **RN-A** | `JValue` 与安全访问；`JBigInt`；UTF-8 `JString`；`JArray`、`JTuple`；根栈与保守式 GC 基础 |
| **RN-B** | `JDict`、`JSet`、哈希与 GC 扩展 |
| **RN-C** | `JClass`、`JObject`、`JFunction`、`JCallable`；继承/字段布局、方法元数据、绑定方法与 GC 追踪 |
| **VM-0** | `JBytecodeFunction`、`JModule`、`JVm`；操作数栈/调用帧、限制与结构校验 |
| **RN-D** | `JThrowable`；`JO_THROW`/`JO_END_FINALLY`、异常表、跨帧 unwind 与 `finally` 语义 |
| **RN-E / RN-F** | `JTask`、就绪 FIFO、`JO_AWAIT`/`JO_YIELD`、等待状态、逐任务快照与死锁错误码 |
| **RN-G** | 平台层：UTF-8 文件、目录、stdout/stderr、argv/env、时钟；后续追加原始字节读 |
| **RN-H** | BigInt 完整数值运算：floor 除法、取模、乘方、位运算、移位与 i64 转换 |
| **RN-I-A** | 46 个语言级 opcode；类元数据扩展；深度值相等；调用约定由前端脱糖 |
| **RN-I-B** | `.jbc` 格式基础：确定性保存、两阶段原子加载、校验和与文件 API |
| **A1 / A2** | `jadeer-vm` 运行器与 `jadeer-jbc` 检查工具；独立构建/验证套件 |
| **RN-J（含 §17–§20 追加）** | Host Builtin 层：每 `JState` 注册表、26 项核心 builtin、`.jbc` v2；追加字节读写、String helpers、`str.utf8_bytes`、`num.float_bits`、`bytes.concat` 与 `bytes.fnv1a64` |
## GC 与值模型
### 保守式 mark-and-sweep
所有堆对象由 `JState` 的 GC 拥有；回收是保守式 stop-the-world mark-and-sweep。宿主持有 `JValue` 句柄，不手动 `free`，但跨越可能分配内存的调用时必须用 `j_root_push` 保护根；VM 栈、局部槽、临时值、就绪任务队列与挂起快照由运行时自己的 buffer-root 机制保护。
- 测试包含 stress collection，验证在频繁 GC 下根管理与对象图追踪仍正确；对象循环引用可被回收。
- OOM 与违反 API 前置条件的非法操作走 `j_rt_oom`/`abort`，不是可捕获的语言异常；可恢复的校验失败通过 `JResult` 返回。
- GC 是保守的、单线程的，由 `runtime-native` 实现；自举编译器生成的 `.jbc` 在 native VM 上运行时使用它。
### 哈希、身份与对象
- 可哈希类型：`null`、`bool`、`float`（±0 归一，NaN 拒绝）、`JBigInt`、`JString`，哈希为冻结的 FNV-1a 64 位。
- `JObject`、`JFunction`、`JCallable`、`JBytecodeFunction`、`JTask` 等按身份相等且不可哈希。
- `JClass` 保存名称、单继承基类、字段布局、方法表、静态槽与 trait/interface 元数据；接口运行期分派与方法/类元数据由 RN-I-A 支撑。
## 字节码 VM
`JVm` 内嵌一个 `JState`，执行 `JBytecodeFunction`，并按 `JModule` 解析函数与全局槽。模块注册、`j_vm_run` 入口与首次派发都会触发结构校验。
### 指令与限制
当前冻结 **71 个 opcode**（`0x00`–`0x46`）覆盖常量/局部/跳转/算术基础、容器访问、深值相等、数值/位运算、对象与字段、`is`/`has_trait`、静态槽、方法绑定、`super`、全局访问、元组调用，以及异常与协程的 `await`/`yield`。
VM 默认限制为 `max_steps = 10,000,000`、`max_depth = 256`、`max_stack_slots = 1 << 20`；调用方可通过 API 或 `jadeer-vm` 参数调整。运行期错误是可恢复 `JResult` 或未捕获 throwable；`j_vm_last_error` 提供 fn/ip/line。
### 异常表与 finally
- 异常由 `JO_THROW` 抛出，或经原生回调的 `JR_ERR_THROWN` 桥接进入 VM。
- 每函数可安装异常表：窗口 `[start, end)`、handler、常量池中的异常类或 `JV_NULL` 通配；按表顺序匹配，跨帧 unwind。
- `finally` 通过 `JO_END_FINALLY` 与挂起的异常/返回值状态实现五类控制流语义；VM 内部错误不查异常表。
### 协作式任务与挂起
- 状态包括 `PENDING`、`READY`、`RUNNING`、`WAITING`、`COMPLETED`、`FAILED`、`CANCELLED`；`j_task_drive` 每切片有步数预算。
- `JO_AWAIT` 在目标未完成时保存完整任务快照；目标终结后按 FIFO 唤醒并在 `await` 点交付结果或重新抛出异常。`JO_YIELD` 让任务重入队尾。
- 自等待/等待链成环返回 `JR_ERR_DEADLOCK`（14）；就绪队列空而目标未终结时 `j_task_await` 同样报错。
:::warning 原生任务基础设施 ≠ 完整 signal/事件循环
RN-F 的 JTask 与 await/yield 是底层能力；但 `jadeer-vm` 当前**不驱动任务**，含 `await`/`yield` 的程序会被视为 `bad-state` 运行期错误。完整 async/signal 语义尚未纳入当前自举语言子集，`jadeer-vm` 也尚不驱动任务。
:::
## Host Builtins RN-J 与 `.jbc` v2
RN-J 把“语言运行时需要、但应由宿主注入”的能力抽象为每 `JState` 的 builtin 注册表。`.jbc` v2 的常量池可以包含 `HOST_BUILTIN (0x0C)` 与 `HOST_CLASS (0x0D)` 记录；加载时按**名称**绑定到已注入的核心表，缺失时报 `JR_ERR_MISSING_BUILTIN = 22`。未调用 `j_host_builtins_set` 时是零能力的安全默认；`J_HOST_SET_CORE` 注入 26 项核心 builtin。
| ID | 名称 | 说明 |
|---|---|---|
| 1–5 | `fs.read_text`、`fs.write_text`、`fs.list_dir`、`fs.exists`、`fs.is_dir` | 文本读写与目录/存在查询 |
| 6–9 | `stdout.write`、`stdout.flush`、`stderr.write`、`stderr.flush` | 原始字节输出与刷新 |
| 10–11 | `proc.args`、`proc.env` | 命令行参数与环境变量读取 |
| 12–13 | `time.monotonic_ms`、`time.unix_ms` | 单调/墙钟毫秒 |
| 14 | `bc.save_file` | 保存调用方所在模块的 `.jbc` 镜像 |
| 15–16 | `fs.write_bytes`、`fs.read_bytes` | 原始字节文件读写（`Array[int]`，每项 `0..=255`；读含 NUL/非 UTF-8） |
| 17–22 | `str.len`、`str.at`、`str.starts_with`、`str.ends_with`、`str.from_int`、`str.from_bool` | 只读 String/格式化 helpers（`str.len` 是 Unicode 标量数） |
| 23–24 | `str.utf8_bytes`、`num.float_bits` | UTF-8 字节展开；binary64 8 字节小端位模式 |
| 25–26 | `bytes.concat`、`bytes.fnv1a64` | 批量拼接 `Array[Array[int]]`；FNV-1a 64 校验和（`J_HOST_CAP_BYTES`） |
能力位分别覆盖 FS、IO、PROC、TIME、BC、STR、NUM、BYTES；34 个槽中 `slots[0..25]` 保存 builtin 句柄、`slots[26..33]` 为 Host 异常类。宿主异常族包括 `HostError`、`HostNotFound`、`HostIO`、`HostBadArg`、`HostRange`、`HostInvalidUtf8`、`HostBadState` 与 `HostUnserializable`。标签或 arity 违规仍走 VM 内部错误通道，不是可捕获异常。
`.jbc` v2 的 `.jbc` 文件格式仍以 `JADEERBC` 为魔数，加载器接受 v1 与 v2；v2 新增名称绑定记录，因此需要对应 builtin 已注入。`--no-builtins` 仍可运行不依赖 builtin 的 v1 程序，但引用 builtin 的 v2 镜像会在加载时报缺失（`jadeer-vm` 退出码 3）。`jadeer-jbc` 的 `info` 会显示 `builtin=<n> hostclass=<n>` 与 `format: JADEERBC v2`。
## 原生工具（A1 / A2）
### jadeer-vm：`.jbc` 运行器
```text
jadeer-vm <module.jbc> [options] [-- <args>...]
  --entry <name>                     入口函数名（默认 main；首个同名匹配；arity 必须为 0）
  --max-steps <n|unlimited>          步数预算（0 = 默认 10,000,000）
  --max-depth <n|unlimited>          调用深度上限（0 = 默认 256）
  --max-stack-slots <n|unlimited>    栈槽上限（0 = 默认 1,048,576）
  --no-builtins                      不注入宿主 builtin
  --help / --version
```
- 默认注入 26 项核心 Host Builtins；`--` 之后的参数经 `j_process_set_args` 供程序读取。
- 退出码：`0` 成功；`1` 未捕获异常（stderr 显示 `Uncaught <Class>`、位置与原因链）；`2` 用法错误；`3` 加载失败（含缺失 builtin）；`4` 入口缺失或 arity 非 0；`5` 运行时错误（类型/arity/栈/步数等）。
- 入口返回值被丢弃，不映射退出码；当前不驱动任务，因此没有完整 async 程序运行能力。
### jadeer-jbc：检查、校验与反汇编（绝不执行字节码）
```text
jadeer-jbc <info|validate|dump> <module.jbc> [options]
```
- `info`：header、flags、checksum、pool 统计，v2 追加 `builtin`/`hostclass` 计数，以及模块、函数、类、全局枚举。
- `validate`：`j_bc_load` 权威验证；合法时 stdout 输出 `valid <path>` 并 exit 0；非法 exit 4；版本/魔数等加载错误 exit 3。
- `dump`：全池清单、builtin/hostclass 名称视图、函数反汇编、行表/异常表、类与 trait/interface 元数据；支持 `--max-depth` / `--max-items` / `--max-string` 限制输出。
- 退出码：`0` 成功；`2` 用法错误；`3` 文件/加载错误；`4` 镜像非法；`5` 内部错误。
示例：
```powershell
jadeer-jbc info app.jbc
jadeer-jbc validate app.jbc
jadeer-jbc dump app.jbc --max-depth 6 --max-items 12 --max-string 128
jadeer-vm app.jbc -- alpha beta
jadeer-vm app.jbc --no-builtins
```
## `.jbc` 文件格式
- 固定 32 字节头：魔数 `JADEERBC`、版本、flags、值池计数、根索引；随后是值池记录，可带 FNV-1a 64 校验和；全部小端。
- v1 值池记录覆盖标量、字符串、容器、类、函数、模块等；v2 追加 `HOST_BUILTIN`/`HOST_CLASS` 名称记录，加载时绑定到当前 `JState` 注册表。
- 序列化面是**代码与元数据**，不是运行时状态转储；全局槽与静态槽只保存名字，加载后值为 `JV_NULL`，由前端初始化函数重新初始化。
- 保存是确定性的：固定后序 DFS 按指针身份去重，`save(load(save(M)))` 与原始保存逐字节一致；加载保持共享对象身份（例如枚举单例）。
- 加载分两阶段：阶段 1 纯解析全量校验，失败零副作用；阶段 2 拓扑构建，加载后等价于通过完整 validate。
- 原生函数、绑定方法、任务等不可序列化值返回 `JR_ERR_UNSERIALIZABLE`；未知版本/魔数/flag 显式失败。镜像上限 64 MiB；v1 仍为单模块镜像，v2 不是完整的跨模块链接格式。
C API 入口包括 `j_bc_save`、`j_bc_load`、`j_bc_save_file`、`j_bc_load_file`、`j_bc_free`，以及 RN-J 的 `j_host_builtins_set`、`j_host_builtin` 等。二进制文件必须经 `j_bc_load_file` 读取，不能当 UTF-8 文本读取。
## 构建与测试
在 **Visual Studio 2022 开发者命令行**（`VsDevCmd -arch=x64`）中，从仓库根目录执行：
```powershell
cmake -S runtime-native -B runtime-native/out/build/x64-Debug
cmake --build runtime-native/out/build/x64-Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug --output-on-failure
```
独立验证套件（主运行时、VM 运行器、jbc 工具、Host Builtins）分别在以下目录中构建/测试；其中 VS 多配置生成器的 ctest 需要带 `-C Debug`：
```powershell
# 主运行时独立套件（65/65）
cmake -S runtime-native/tests/independent -B runtime-native/out/build/x64-Debug-independent -G "Visual Studio 17 2022" -A x64
cmake --build runtime-native/out/build/x64-Debug-independent --config Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug-independent -C Debug --output-on-failure

# 工具：VM 运行器（5/5）与 jbc 工具（5/5）
cmake -S runtime-native/tests/vm-runner-independent -B runtime-native/out/build/x64-Debug-vm-runner-independent -G "Visual Studio 17 2022" -A x64
cmake --build runtime-native/out/build/x64-Debug-vm-runner-independent --config Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug-vm-runner-independent -C Debug --output-on-failure

cmake -S runtime-native/tests/jbc-tool-independent -B runtime-native/out/build/x64-Debug-jbc-tool-independent -G "Visual Studio 17 2022" -A x64
cmake --build runtime-native/out/build/x64-Debug-jbc-tool-independent --config Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug-jbc-tool-independent -C Debug --output-on-failure

# 宿主 builtin 层（4/4）
cmake -S runtime-native/tests/host-builtins-independent -B runtime-native/out/build/x64-Debug-host-builtins-independent -G "Visual Studio 17 2022" -A x64
cmake --build runtime-native/out/build/x64-Debug-host-builtins-independent --config Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug-host-builtins-independent -C Debug --output-on-failure
```
主树 ctest 当前 **17 / 17**，工具与宿主套件为 **5 / 5 + 5 / 5 + 4 / 4**。`host-builtins-independent` 中记录了一个 bootstrap-like 自复制 smoke：程序经 `bc.save_file` 产出与原镜像逐字节相同的副本（镜像层固定点演示）；它是运行时层的演示，独立于自举编译器的 stage1 == stage2 == stage3 固定点（后者也已于 2026-12-21 达成）。
## 尚未实现与边界
- **完整 signal/事件循环**：底层 JTask/await/yield 已有，但 `jadeer-vm` 不驱动任务，语言级 async/signal 也尚未纳入自举子集。
- **线程与真并行**：没有抢占式调度、线程、真正并行、定时器、超时、任务组或优先级。
- **网络与系统扩展**：没有 socket/TLS/HTTP、FFI、stdin、流式/随机 I/O、目录修改、环境变量写入、异步 I/O 或 GUI。
- **`.jbc` 高级形态**：没有多模块导入表/链接（v2 仍是单模块镜像）、惰性加载、压缩/加密、快照序列化；第三方自定义 builtin 表不在核心范围。
- **完整前端与子集边界**：`runtime-native` 自身不包含 `.jde` 编译器前端；自举编译器在 `compiler/src` 已达成固定点，公开版本就是由 `jadeer-vm` 直接运行自举镜像，没有另一个默认后端需要切换；自举编译器仍只覆盖固定子集。
- **更丰富标准库**：只有本页与[标准库](/docs/stdlib/)列出的接口；没有完整浮点格式化、数学库或字符串解码。
要了解原生运行时如何被自举前端使用，请阅读[自举编译器](/docs/selfhost-compiler/)；整体进度见[路线图与限制](/docs/roadmap/)。
