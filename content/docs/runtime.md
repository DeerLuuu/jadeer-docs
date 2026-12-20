---
title: 运行时架构
description: 理解 Rust 参考实现的前端、HIR、树遍历解释器、兼容新增的字节/位标准库，以及它作为语义 oracle 的角色。
section: 工程与参考
order: 2
updated: 2026-12-21
---

`jadeer check` 与 `jadeer run` 背后的实现位于 `runtime/`。它是以 Rust 编写的**完整语言参考实现**：从源码开始，经过静态分析、HIR 与树遍历解释器，运行到宿主输出与诊断；同时，它也是自举前端的语义 oracle。
## 九个 Rust crate
| Crate | 职责 |
|---|---|
| `jadeer-lexer` | 词法分析，把源码转换为 token 与源码 span |
| `jadeer-ast` | Arena AST 数据结构 |
| `jadeer-parser` | 语法分析，构造 AST |
| `jadeer-span` | 源码位置与 span |
| `jadeer-diagnostics` | 前端共享诊断结构 |
| `jadeer-sema` | 名称、类型、可空收窄、确定赋值、泛型、trait/interface、Callable、协程/signal 等语义分析 |
| `jadeer-hir` | 显式 HIR、`lower_ast`、`validate_hir` |
| `jadeer-interpreter` | 树遍历解释器、协作式事件循环、prompt 求值、输出 sink |
| `jadeer-cli` | `jadeer` 二进制：`check` / `run` 与诊断渲染 |
这些 crate 由 `runtime/Cargo.toml` workspace 统一管理；各阶段契约在 `docs/` 下。
## 一次运行的完整路径
```text
Source
  → Lexer
  → Parser / AST
  → Sema + AnalysisResult
  → HIR（lower_ast）
  → validate_hir
  → Interpreter
  → print sink / 异常 / 退出码
```
1. **词法与语法**：`jadeer-lexer` 与 `jadeer-parser` 把源文件转换为带 span 的 AST；缩进块、字面量、注解与 `prompt` 模板在这一层进入语法树。
2. **语义分析**：`jadeer-sema` 产出带类型与解析信息的 `AnalysisResult`。`check` 在这里停止；名称解析、类型检查、泛型实参匹配、接口满足性、可空收窄、确定赋值、协程/信号规则与注解检查都在这里完成。
3. **HIR**：分析结果经 `lower_ast` 降低为显式 HIR，再由 `validate_hir` 校验内部一致性；节点覆盖容器、类/接口分派、异常、`with` 清理、`Callable`、`await`/signal、prompt 与新增的字节/位标准节点。
4. **解释器**：`jadeer-interpreter` 求值并维护堆、调用环境、输出 sink、异常与控制流状态、任务表与事件循环。
5. **宿主输出**：CLI 用 stdout sink 输出 `print`，把未捕获异常与运行时错误写到 stderr，并映射为退出码。
## 解释器的运行模型
### 堆与内存
解释器使用只追加的堆保存对象、容器、字符串、任务等值；它**没有垃圾回收器**，局部变量离开作用域或对象不再被引用时仍不会回收。长时运行、大对象或大量创建对象的程序内存会持续增长。原生 VM 路径有 GC，但 `jadeer run` 尚未切换到那条路径。
### 值、输出与宿主 API
- `print` 的输出目标由宿主 sink 决定：CLI 使用 stdout；库调用可以使用 `StdoutSink`、`CaptureSink` 等，便于测试。
- 宿主可调用 `analyze_source_root`、`lower_ast`、`run_main_with_sink`、`call_function_with_sink` 等入口嵌入解释器。
- 旧的无 sink API 保留兼容，但默认丢弃 `print`；需要捕获输出时应使用带 sink 的入口。
- 解释器支持执行步数等限制；死锁或无限等待会通过步数上限暴露为 `StepLimitExceeded`，不是普通可捕获异常。
### 协作式事件循环
- 协程由解释器状态机实现；任务表记录生命周期，就绪队列按 FIFO 推进。
- `await` 遇到未完成目标时保存控制流并登记等待；signal 等待者按登记顺序保存。协程调用采用同步启动：先执行到第一个真正挂起的位置，因此等待会在后续 `emit` 之前登记；`spawn` 把任务交给就绪队列。
- 单线程执行，没有抢占或真正并行；阻塞 I/O 会阻塞全部任务；无定时器、超时、任务组或用户取消 API。
- 挂起跨越 `try`/`finally`/`with` 时，保存并恢复 pending 异常、返回值与清理路径。
### 异常与值语义
- 容器内容按值比较；Array/Dictionary/Set 与对象具有引用语义，赋值和传参会共享底层对象。
- `Callable` 是一等值，但动态调用不做静态实参检查，失败抛可捕获 `TypeError`。
- `Task[T]` 是身份值；signal 不是一等值。
- 异常处理、`with` 上下文协议与 `match` 由解释器控制流状态机实现，保证 `finally`、`break`/`continue` 与挂起恢复的交互。
## 为自举新增的标准库能力
2026-12-20 至 12-21，Rust 参考实现新增了合成标准模块（无需磁盘上的 `std/text.jde`、`std/num.jde` 或 `std/bytes.jde`）以及原始字节读写：
| 模块/API | 签名 | 实现要点 |
|---|---|---|
| `std.text.utf8_bytes` | `(text: String) -> Array[int]` | 取 `as_bytes()`，返回 `0..=255` 的新数组；逐字节对照 Rust UTF-8 |
| `std.num.float_bits` | `(value: float) -> Array[int]` | `to_bits().to_le_bytes()`，8 个小端字节；保留 ±0、±Inf、NaN 载荷与次正规数 |
| `std.fs.read_bytes` | `(path: String) -> Array[int]` | 读原始字节，含 NUL/非法 UTF-8；受 `max_array_len` 等 limits 约束 |
| `std.fs.write_bytes` | `(path: String, data: Array[int]) -> void` | 先整体校验元素 `0..=255` 再写；失败不改旧文件 |
| `std.bytes.concat` | `(parts: Array[Array[int]]) -> Array[int]` | 新建扁平字节数组；空片段跳过；分配前校验元素范围与 limits |
| `std.bytes.fnv1a64` | `(data: Array[int]) -> int` | 标准 FNV-1a 64-bit 无符号结果（非负 BigInt）；不分配数组、确定性 |
在 HIR 中，`utf8_bytes` 与 `float_bits` 使用专用节点 `Utf8Bytes` / `FloatBits`，`concat` / `fnv1a64` 使用对应的 `BytesConcat` / `BytesFnv1a64` 专用节点，不生成伪模块或伪函数；`validate_hir` 校验子表达式类型、结果类型、引用完整性，解释器在分配前检查 `max_array_len`、`max_heap_arrays`、`max_int_bits` 等限制。`std.fs` 与 `std.bytes` 是自举编译器发射与拼接 `.jbc` 的通道。
新增集成测试：`runtime/crates/jadeer-interpreter/tests/std_text_num.rs` **9 / 9**、`tests/std_bytes.rs` **14 / 14**、`tests/fs_bytes.rs` **3 / 3**；覆盖导入/别名/错误签名、结果类型、UTF-8、binary64 位模式、FNV 标准向量、limits 边界与篡改 HIR 拒绝。文档见 `docs/JADEER_STD_TEXT_NUM.md` 与 `docs/JADEER_STD_BYTES.md`。
## 质量基线（2026-12-21）
| 项目 | 结果 |
|---|---|
| `cargo check --workspace --all-targets` | exit 0 |
| `cargo test --workspace` | **2,987 passed / 0 failed**，183 个 test binaries |
| 新标准库测试 | `std_bytes` 14 / 14；`std_text_num` 9 / 9；`fs_bytes` 3 / 3 |
| Stage 8 收尾记录中的格式/lint 门 | `fmt --check` 与 `clippy --all-targets -- -D warnings` 通过（后续改动以最新状态报告为准） |
| 自举与固定点 | 18 正例 / 8 负例 fixtures 通过；stage1 == stage2 == stage3（585,048 B，SHA-256 一致） |
项目采用契约驱动流程：架构契约 → 实现 → 独立验证 → 评审 → 集成回归，测试迁移不得弱化既有断言。完整测试数字与已知观察项见 `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`。
## 与自举前端、原生运行时的关系
| 问题 | Rust 参考实现 | 自举前端 `compiler/src` | C11 原生运行时 |
|---|---|---|---|
| 语言前端是否完整 | 是，Stage 1–8C-min + 新 std API | 只覆盖固定语言子集 | 自身不提供 `.jde` 前端 |
| 执行器 | HIR 树遍历解释器 | 由 Rust CLI 冷启动或用 `jadeer-vm` 运行已有种子；可 emit `.jbc` v2 | `jadeer-vm` 字节码 VM |
| 内存回收 | 无 GC，只追加 | 无独立执行后端 | 保守式 mark-and-sweep GC |
| 异常/协程 | 解释器状态机，无死锁检测 | 尚未覆盖语言级异常/协程 | 异常表 + JTask；`jadeer-vm` 不驱动任务 |
| 当前角色 | 完整语言语义 oracle、主力 CLI、冷启动与回归对照 | 固定点已达成；控制自身并可在有种子时脱离 Rust | 原生执行与工具链，不是 `jadeer` 默认后端 |
三者共享语言语义目标，但实现与测试体系不同。Rust 参考实现短期内不会消失：它提供最完整的语义、诊断、冷启动与回归对照。自举编译器已达到 stage1 == stage2 == stage3；有可信 `stage1.jbc` 种子时，编译与自举均不再需要 Rust。要了解自举流水线请看[自举编译器](/docs/selfhost-compiler/)；原生 VM、Host Builtins 与 `.jbc` v2 见[原生运行时](/docs/native-runtime/)。
## 延伸阅读
- `docs/SPEC.md`、`docs/JADEER_LANGUAGE_GUIDE.md`
- `docs/SEMA_CONTRACT.md`、`docs/HIR_CONTRACT.md`、`docs/INTERPRETER_CONTRACT.md` 与各 Stage 契约
- `docs/JADEER_STD_TEXT_NUM.md`、`docs/JADEER_STD_BYTES.md`、`docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`
