---
title: 语言概览
description: 理解 Jadeer 的设计取向、三条实现路径的能力矩阵，以及 2026-12-21 自举固定点与最新版本基线。
section: 语言指南
order: 1
updated: 2026-12-21
---

Jadeer 的目标不是把尽可能多的特性塞进语法，而是让本地软件的常见需求——建模、处理缺失、恢复错误、组织异步事件——都有一套清晰且可检查的表达方式。到 2026-12-21，这套语言已经拥有**完整的 Rust 参考实现**、**达成自举固定点的自写编译器**，以及**带 GC、VM、工具链与 26 项 Host Builtins 的 C11 原生运行时**。
## 设计取向
### 显式优先
`var`、`const` 与函数返回类型都必须写明；泛型调用必须显式给出类型实参。语言不靠推断隐藏类型，阅读代码时不需要在脑中重建复杂推导。
### 缺失与失败都应可见
类型默认非空，只有 `T?` 才允许 `null`。流程分析在判空之后收窄；错误通过可捕获异常传播，或通过 `out` 参数显式带出。
### 抽象是组合，而不是继承树的堆叠
Jadeer 提供单继承、抽象类、成员复制式 `trait` 与真正的类型契约 `interface`：共享状态用继承，复用成员用 trait，多态契约用 interface。
### 执行应当可预测
异步采用单线程协作式模型：函数体中出现 `await` 就自动成为协程，事件循环按就绪 FIFO 推进。代价是当前没有真并行，但换来确定性的调度语义。
## 三条实现路径
### Rust 参考实现：完整语言与语义 oracle（`runtime/`）
```text
Source
  → Lexer → Parser / AST
  → Sema → HIR → lower_ast → validate_hir
  → Rust 树遍历解释器 → CLI / 宿主输出
```
`jadeer check` 与 `jadeer run` 使用这条路线。它支持本指南描述的完整 Stage 1–8C-min 语言特性，并作为自举编译器的语义 oracle 与冷启动工具。标准库新增 `std.fs.read_bytes/write_bytes`、`std.text.utf8_bytes`、`std.num.float_bits` 与 `std.bytes.concat/fnv1a64`。限制是堆只追加不回收，没有 GC，也没有字节码后端。
### Jadeer 自写前端：自举路线（`compiler/`）
`compiler/src/` 是用 Jadeer 编写的编译器前端与 `.jbc` v2 发射器。**2026-12-21 已达成自举固定点**：

- 跨模块 HIR lowering、项目级链接与整图 `--emit-jbc --sema-root` 完成；`stage1 == stage2 == stage3`，三级镜像均为 585,048 字节，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`。
- 覆盖普通类/继承/`_init`/顶层 enum、String/Array 基础操作、`range(a,b)`、动态 `print`、UTF-8/float、模块整图链接，以及 26 项 Host Builtins 中的已映射部分。
- 仍是最小子集：泛型、interface/trait/abstract、static、异常/`match`/`with`/`out`、async/signal、默认参数/varargs 等尚未纳入；固定点不等于语言功能已完整。
- 已有可信 `stage1.jbc` 种子时，用 native VM 即可继续编译项目和更新编译器，无需 Rust；从纯源码、无可信种子冷启动时默认仍用 Rust stage0。

详见[自举编译器](/docs/selfhost-compiler/)。
### C11 原生运行时与工具链（`runtime-native/`）
原生运行时拥有 GC、值/容器、对象/类元数据、异常、JTask、BigInt、语言级 VM 指令与平台层。当前新增：

- **RN-J Host Builtins**：26 项按名绑定的宿主能力（新增 `bytes.concat`、`bytes.fnv1a64`），供 `.jbc` v2 调用；注册表 34 slots；
- **A1/A2 工具链**：`jadeer-vm` 加载运行 `.jbc`，`jadeer-jbc` 做 info / validate / dump；
- **`.jbc` v1/v2**：加载器接受两个版本，v2 增加 Host Builtin / Host 类记录。

`jadeer` CLI 仍由 Rust 路线实现；原生 VM 当前通过 `jadeer-vm` 使用，完整 signal/事件循环与工具侧能力仍未与 Rust oracle 对齐。但自举编译器生成的 `.jbc` v2 已经可直接交给 `jadeer-vm` 执行，固定点即由它跑通。详见[原生运行时](/docs/native-runtime/)。
## 能力矩阵：哪个功能在哪里可用
| 能力 | Rust 参考实现（`jadeer`） | Jadeer 自举编译器（`compiler/src`） | 原生 VM / 工具（`jadeer-vm`） |
|---|---|---|---|
| 基础语法、控制流、函数、容器 | 完整支持 | 子集：Array/String 基础操作、`range(a,b)`、数组下标；Dictionary/Set/Tuple 尚未纳入 | 由 `.jbc` 决定，VM 已具备容器等 opcode |
| 普通类、单继承、`_init`、顶层 enum | 完整支持 | 已支持（非泛型、无 `super` 的普通类；字段必须有初始化器） | 类/继承/方法表/枚举常量池已有运行期支持 |
| 泛型、abstract、trait、interface、static 成员 | 完整支持 | **尚未覆盖** | 运行时已有类/方法/trait/interface 元数据；前端发射未补齐 |
| 可空类型与 `is`/`as` | 完整支持（流敏感收窄 + DA） | 部分：类/枚举目标 `is`/`as`、nullable 数值比较与类成员访问 lowering；流敏感收窄/DA 尚未完整 | `JO_IS_KIND` 等已实现；诊断依赖前端 |
| 异常、`match`、`with`、`out`、默认/varargs/kwargs | 完整支持 | **尚未覆盖**；遇到时会拒绝而非误发射 | 异常表、异常对象、call 约定等底层已有；前端发射尚未补齐 |
| `Callable`、async/await、`signal` | `Callable`/async/signal 已实现（解释器事件循环） | **尚未覆盖** | JTask、await/yield、等待图死锁已实现；完整 signal/事件循环未对齐，`jadeer-vm` 不驱动任务 |
| `std.fs` 文本/字节、`std.env.args` | 完整支持 | 已支持 `read_text/write_text/read_bytes/write_bytes/args` | Host Builtins RN-J id 1–16 |
| `std.text.utf8_bytes`、`std.num.float_bits` | 已支持（Stage 0 合成模块） | 已支持 | Host Builtins id 23 / 24 |
| `std.bytes.concat`、`std.bytes.fnv1a64` | 已支持（Stage 0 合成模块） | 已支持 | Host Builtins id 25 / 26；`J_HOST_CAP_BYTES` |
| `.jbc` 生成 / 校验 / 原生执行 | 不生成 `.jbc` | 生成当前子集的 `.jbc` v2；项目模式整图链接 | `jadeer-jbc` 校验、`jadeer-vm` 执行 |
| 自举固定点 | 不适用 | stage1 == stage2 == stage3（585,048 B，SHA-256 一致） | 已实际运行 stage1/stage2 生成下一代镜像 |
| 完整 AI、`std.scene`、网络、包管理、LSP | 未实现 | 未实现 | 未实现 |
## 语言特性速览
Rust 参考实现已经具备的核心语言能力包括：

- **基本类型**：任意精度 `int`、`float`、`bool`、`String`、`void`、`null` 与 `any`。
- **复合类型**：`Array[T]`、`Tuple[...]`、`Dictionary[K, V]`、`Set[T]`、`Range`、`Callable`、`Task[T]`。
- **面向对象**：类、字段、实例/静态方法、`_init`、单继承、覆写、虚分派、枚举、类级 `const`/`enum`。
- **可空安全**：`T?`、流敏感收窄、确定赋值，以及 `is`/`as` 的动态类型边界。
- **泛型与抽象**：泛型函数/类/方法、显式类型实参、每参数至多一个上界、abstract class、trait、interface。
- **控制流与数据提取**：`if/elif/else`、`while`、`for`、`match`、`with`、异常处理。
- **函数能力**：默认参数、关键字实参、`*args`、`**kwargs`、调用展开、`out` copy-out、`Callable` 函数引用。
- **协作式异步**：`Task[T]`、`await`、`std.async.spawn`、`signal`、`connect`/`emit`/`disconnect`/`is_connected`。
- **标准库**：`std.fs` 文本与原始字节读写、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`，以及 11 个容器/String 方法。
- **工具元数据**：`##` 文档注释、`@export`、`@tool` 签名映射、`prompt` 模板插值。
- **原生底层能力**：GC、`.jbc` v1/v2、71 个 VM opcode、26 项 Host Builtins、`jadeer-vm` 与 `jadeer-jbc`、VS Code 工具包 0.9.0。
## 当前版本基线（2026-12-21）
| 路线 | 指标 | 结果 |
|---|---|---|
| Rust 参考实现 | 全 workspace 测试 | **2,987 passed / 0 failed**，183 个 test binaries |
| Rust 参考实现 | 新标准库测试 | `std_bytes` 14/14；`std_text_num` 9/9；`fs_bytes` 3/3 |
| 自举编译器 | 固定点 | stage1 / stage2 / stage3 均 **585,048 B**；SHA-256 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixed_point: TRUE` |
| 自举编译器 | `jadeer check compiler/src` 与 fixtures | exit 0；正例 **18/18**、负例 **8/8** 拒绝且不写 `.jbc`；已有正例哈希全部保持 |
| 原生运行时 | 主 ctest | **17 / 17** |
| 原生运行时 | `tests/independent` | **65 / 65** |
| 原生工具 | `vm-runner-independent` / `jbc-tool-independent` | **5 / 5**、**5 / 5** |
| 宿主层 | `host-builtins-independent` | **4 / 4**；`test_host_builtins` 1,054,249 checks、`test_hbi_gc` 26,574 checks |
| 原生 VM | 指令集 / 格式 | 71 个 opcode（`0x00`–`0x46`）；`.jbc` v1/v2；核心 Host Builtins 26 项 / 34 slots |
| 编辑器工具 | VS Code 工具包 0.9.0 | 主仓 109 / 109；独立 153 / 153 |
| 补充验证 | GLM 5.4 复核期间记录 | Unicode 全部 1,112,064 标量与 RFC 3629 一致；200,000 个随机 float 位模式、20,000 个算术 double 逐位比对 |
:::note 测试数字代表什么
这些数字反映的是 2026-12-21 项目总结与阶段验证结果，不代表语言已经生产就绪。Rust 参考实现、自举编译器与原生运行时使用不同测试体系，不能互相替代；原生 ctest 与工具/宿主独立套件的数字也应分开看。
:::
## 当前能力边界
| 领域 | 现状 |
|---|---|
| Rust 解释器执行 | 可用且语义完整；树遍历实现，**没有 GC**，长时运行/大量对象会持续占内存 |
| 自举编译器 | 自举固定点已达成，已有可用种子与整图编译；只覆盖固定子集，泛型、interface/trait、异常/`match`/`with`/`out`、async 等未纳入；编译失败退出码仍可能为 0 |
| 原生运行时 | GC、VM、Host Builtins、`.jbc` v1/v2 与原生工具链已交付；完整 signal/事件循环未对齐，默认 CLI 尚未切换过去 |
| 并发 | Rust 路线为单线程协作式；无抢占、真并行线程、真实定时器、超时、任务组或用户取消 API |
| 场景与游戏 | 没有 `std.scene`、场景树、帧循环、渲染、物理或输入系统 |
| AI 运行时 | 没有 `@model`、`std.ai`、`LLM`、`Agent`、工具执行循环或模型 provider；只有 `prompt`、`@export`、`@tool` 的编译期/最小求值能力 |
| 系统接口 | 有文本/原始字节文件 I/O 与参数读取；没有网络、HTTP、JSON、数据库、时间、随机数、stdin 或 FFI |
| 工具链 | 有 Rust CLI、固定点自举编译器、原生 VM/jbc 工具与 VS Code 工具包；没有包管理、正式 LSP、REPL、formatter/debugger；下一阶段计划统一简化 CLI |
:::warning 不要把愿景当能力
`examples/hello.jde` 与 `examples/python_bridge.jde` 展示的是更远期的语言设想，包含尚未实现的 `std.scene`、`std.ai`、`@model` 等。当前能运行的范围以本站验证过的示例与最新契约为准。
:::
## 适合用它写什么
- 单进程、纯本地的 CLI 与文本/字节处理工具。
- 带泛型、抽象类、trait 与 interface 的领域模型原型（Rust oracle）。
- 需要可空安全、确定赋值与异常恢复的业务逻辑（Rust oracle）。
- 用 `match` 驱动的解析器/状态机，或用 `Callable`、`Task`、`signal` 组织的事件逻辑（Rust oracle）。
- 研究或共建自举编译器、字节码格式与原生 VM 的工具链实验；使用已发布的自举种子可以脱离 Rust 编译和运行项目。
暂时不适合生产级长期服务、联网后端、完整游戏/UI、真实 AI Agent、大数据/性能敏感系统；自举编译器也还不是完整语言实现。详细路线见[路线图与限制](/docs/roadmap/)。
## 开始阅读
从[基础语法](/docs/syntax-basics/)开始，或直接跳到[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)了解最新工程进展。
