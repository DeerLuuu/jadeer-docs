---
title: 路线图与限制
description: 自举固定点已达成；了解 2026-12-21 最新交付、质量基线、语言可用性收口优先级与当前边界。
section: 工程与参考
order: 6
updated: 2026-12-21
---

这一页回答三个问题：**Jadeer 今天做到哪一步了？哪些能力可用？下一步往哪里走？** 内容以 `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`、`docs/JADEER_NEXT_STEPS_2026-12-21.md` 与最新契约为准。
## 一句话位置
**Jadeer 已完成自举固定点。** 2026-12-21，`stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均为 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`，`fixed_point: TRUE`。这标志着“自写前端 → 跨模块 HIR/链接 → `.jbc` v2 → native VM → 编译自身”的闭环已经跑通。
同时要准确理解它的边界：

- **Rust 参考实现（`runtime/`）** 仍是最完整的语言语义 oracle、主力 `jadeer` CLI 与冷启动工具；没有 GC。
- **Jadeer 自举编译器（`compiler/src/`）** 已完成跨模块 lowering、项目级链接、整图发射与固定点，但只覆盖固定的语言子集；泛型、interface/trait、异常、`match`/`with`、async/signal 等尚未纳入。
- **C11 原生运行时（`runtime-native/`）** 拥有 GC、VM、26 项 Host Builtins、`.jbc` v1/v2、`jadeer-vm` 与 `jadeer-jbc`；完整 signal/事件循环尚未与 Rust oracle 对齐。
- **下一阶段重点** 不再是继续堆大语法，而是语言可用性收口：容器、基础标准库、错误处理、类型转换/格式化与更简单的 CLI。
## 最新交付（2026-12-21）
| 方向 | 已交付 |
|---|---|
| 跨模块 HIR | `HirProject` / `HirModuleUnit` / `HirImportBinding`、跨模块符号解析与规范名、`hir/project.jde` |
| 模块链接 | `hir/link.jde` 的 `ProjectLinker` / `link_project`；重定位 globals、functions/calls/constructors、classes/base classes、enums；保持初始化顺序与 `main` 入口 |
| 项目级编译 | `--emit-jbc <out> --sema-root <project-root>`，按 import 图一次编译整个项目并产出合并 `.jbc` |
| 自举固定点 | stage1 → stage2 → stage3 全部 585,048 B，SHA-256 相同；公开仓库附带三级种子 `build/selfhost/stage*.jbc` |
| 标准库 `std.bytes` | Rust oracle、自举前端与 native Host Builtins 同步实现 `concat(Array[Array[int]]) -> Array[int]`、`fnv1a64(Array[int]) -> int` |
| 性能优化 | emitter 使用 `parts` + 一次 `bytes.concat` + 一次 `bytes.fnv1a64`；保留字符串/常量桶式哈希缓存 |
| 自举阻塞修复 | nullable 类成员 HIR lowering：`owner: Symbol?` 在 `owner != null` 之后访问 `owner.type`，统一读路径、赋值目标与方法 receiver |
| 阶段 2 增量 | 字符串 `in` / `not in`、`range(stop)` / `range(start, stop)`、数组下标赋值；`std.fs` 字节 API 与 `std.bytes` 映射 |
| 驱动脚本 | `scripts/selfhost-bootstrap.ps1` / `.cmd`、`scripts/README.md`，支持完整流水线、仅 Stage1、复用 Stage1、仅比较与自定义输出目录 |
## 阶段交付总览
| 阶段 | 主题 | 状态 |
|---|---|---|
| Stage 1–4 | 基础语言、对象与枚举、容器与字符串（Rust 参考实现） | 已交付；自举编译器覆盖其中固定子集 |
| Stage 4.5–5 | `print`/`assert`、CLI、跨模块 class/enum、11 个容器/String 方法、`std.fs`/`std.env` | 已交付（Rust）；自举编译器同步部分能力 |
| Stage 6A–6C | 可空收窄/DA、异常、`any`/`is`/`as`、默认/关键字/varargs/kwargs/`out`、`match`、`with` | Rust 参考实现已交付；自举编译器大多尚未覆盖 |
| Stage 7A–7B | 泛型、上界、abstract class、trait、interface | Rust 参考实现已交付；自举编译器尚未覆盖 |
| Stage 8A–8C-min | `Callable`、`Task[T]`/`await`/`spawn`、signal、文档注释、`@export`、`@tool`、`prompt` | Rust 参考实现已交付；自举编译器尚未覆盖 |
| RN-A 至 RN-J | GC、VM、异常/协程、平台层、BigInt、71 opcode、`.jbc` v1/v2、Host Builtins | 已交付；核心 Host Builtins 26 项 / 34 slots |
| A1/A2 工具链 | `jadeer-vm 0.2.0`、`jadeer-jbc 0.2.0` | 已交付 |
| 自举阶段 1 | 类继承/构造/顶层 enum、`.jbc` v2、字节 API、String helpers | 已完成 |
| 自举阶段 2 | 短路、`is`/`as`、String/Array 内建、动态 print、UTF-8/float、std 文本/环境/字节映射 | 已完成并通过 F1–F6 修复复验 |
| 自举阶段 3 | 跨模块 HIR、项目级链接、整图发射、驱动脚本 | **已完成** |
| 自举阶段 4 / 固定点 | 性能优化、nullable 修复、stage1 == stage2 == stage3 | **已完成，fixed_point TRUE** |
## 质量基线（2026-12-21）
| 路线 | 指标 | 结果 |
|---|---|---|
| 自举 | 三级镜像固定点 | **585,048 B × 3**；SHA-256 全为 `d8222570…f1c3`；`fixed_point: TRUE` |
| 自举 | 源码检查 | `jadeer check compiler/src` exit 0 |
| 自举 | fixtures | 正例 **18 / 18** 通过；负例 **8 / 8** 拒绝且不写 `.jbc`；已有正例哈希保持 |
| 自举 | GLM 5.4 审核 | native `bytes.*`、Rust `std.bytes`、前端 bytes 映射/序列化、nullable 类成员 lowering 均 PASS；无 blocker/high/medium |
| Rust 参考实现 | 全 workspace 测试 | **2,987 passed**，183 个 test binaries；`std_bytes` 14/14、`std_text_num` 9/9、`fs_bytes` 3/3 |
| 原生运行时 | 主 ctest / 独立套件 | **17 / 17**、**65 / 65** |
| 原生运行时 | Host Builtins / GC 检查 | `test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks** |
| 原生工具 | 工具与宿主独立套件 | vm-runner **5/5**、jbc-tool **5/5**、host-builtins **4/4** |
| 编辑器工具 | VS Code 工具包 0.9.0 | 主仓 109 / 109；独立 153 / 153（2026-12-18 交付基线） |
这些数字来自项目总结与阶段验证记录；自举完整流水线在 Windows x64 上完成，原生 VM 的其它平台尚未系统性验证。
## 下一阶段：语言可用性收口
根据 `JADEER_NEXT_STEPS_2026-12-21.md`，下一步优先把 Jadeer 从“能自举”推进到“能写真实的小项目”：
### 第一优先级：日常开发最缺的基础能力
1. **容器类型**：Dictionary、Set、Tuple 的字面量、下标/成员访问、`len`、迭代、比较与打印、Sema 类型检查、HIR lowering 与 emitter 发射。native 运行时已有部分容器底层，主要缺口在前端。
2. **基础标准库与转换**：补充 `std.fs` 的 exists/is_dir/list_dir/mkdir/remove，`std.time`、`std.env` 环境变量、`std.io` 封装；常用内建/转换 `int()`、`float()`、`bool()`、`String()`、`abs/min/max`，以及 `print(float)`。
3. **错误处理与编译器反馈**：语言级 `try/except/finally`、`raise`；自举编译器编译失败返回非 0；诊断带文件名、行列号、模块名与期望/实际类型。
### 第二优先级：Sema 与语言一致性
4. **nullable 流敏感收窄**：让 `if owner != null:` 之后的成员访问正确收窄，并让未收窄的 nullable 成员访问得到与 Rust oracle 一致的错误；完善 nullable 比较、传参、返回值、字段访问与方法调用。
5. **Sema 安全网**：确定赋值、`MissingReturn`、泛型调用的基本检查、更完整的类型错误与 oracle 对齐诊断。
### 第三优先级：工程化与开发体验
6. **更简单的 CLI**：当前驱动自举编译器需要传递 stage、VM 限制与 `--sema-root` 等参数；计划提供 `jadeer new <project>`、`jadeer build`、`jadeer run`、`jadeer test` 统一入口，底层继续调用 `stage1.jbc` 与 native `jadeer-vm`。
7. **CI 与回归**：自动运行 fixtures、`jadeer check`、native ctest 与自举 stage1→stage2→stage3 固定点回归，建议在 GitHub Actions 中做 Windows x64 检查。
### 之后再做的较大特性
泛型类/函数、interface/trait/implements、static/const 成员、默认参数、varargs、`out`、闭包、`match`、`await`/异步、完整 `super` 语义等有价值，但会显著增加复杂度，应排在上面的基础能力与工具链稳定之后。跨平台（Linux/macOS/WASM/Android/Termux）与移动端本地运行也仍属后续事项。
## 仍明确后置或当前不存在
### AI 与场景
- 没有 `@model`、`std.ai`、`LLM`、`Agent`、`ModelError`、工具执行循环、模型 provider；只有 `prompt` 模板、`@export`、`@tool` 的编译期/最小行为（Rust 参考实现）。
- 没有 `std.scene`、`Node`、帧循环、场景树、渲染、物理、输入、编辑器导出或 LibGodot 集成；`examples/hello.jde` 仍是远期设计示例。
### 自举编译器
- 泛型、interface/trait/abstract、static 成员、类内 const、完整 `super`、异常/`match`/`with`、默认/varargs/kwargs/`out`、`Callable`、async/await/signal 尚未纳入。
- 模块别名成员访问（`import a.b as ns`）未支持；循环导入只诊断不参与正常链接；`range` 只支持 1–2 个参数（步长 +1）；`for` 只遍历 Array。
- 字段必须在声明处初始化；派生类不能用 `_init` 覆写继承构造器（不支持 `super._init`）；派生字段不能遮蔽继承字段；`is`/`as` 只支持类与枚举目标；不支持数组元素复合赋值。
- `print(float)`、`int()`/`float()`/`bool()`/`String()` 转换、`abs/min/max`、`assert` 的发射器支持尚未完成。
- 编译失败时退出码仍可能为 0，需要检查 `JBC: wrote`；诊断细节与 oracle 尚有差距；词法分析器按相对路径读取 Unicode 标量表，需在仓库根目录运行。
### 原生运行时与工具
- 原生 VM 主要在 Windows x64 验证；POSIX/其它平台未系统性验证；没有线程/真并行、抢占、定时器、超时、任务组、wait-any、闭包/upvalue、完整反射、网络/socket/TLS/HTTP、FFI、stdin、流式/随机 I/O、目录修改、环境变量写入、异步 I/O 或 GUI。
- `jadeer-vm` 当前不驱动任务，含 `await`/`yield` 的程序会报 `bad-state`；完整 signal/事件循环尚未对齐。
- `.jbc` 仍是单模块镜像（v1/v2）；没有多模块导入表、惰性加载、压缩/加密或快照序列化；第三方自定义 builtin 表不在核心范围。
- 没有包管理/正式 LSP/REPL/debugger/profiler；VS Code 工具包 0.9.0 是临时 pre-LSP 方案。
## 适合现在尝试
- 用公开仓库的 `stage1.jbc` 种子 + native VM 编译/运行当前固定子集内的本地 CLI、文本与字节处理程序，不需要 Rust 工具链。
- 研究自举编译器、`.jbc` v2、链接器、Host Builtins 与原生 VM 的工具链实验。
- 用 Rust 参考实现（`jadeer`）探索泛型、trait/interface、异常、模式匹配与协作式异步等完整语言语义。
- 参与容器类型、基础标准库、错误反馈与 CLI/CI 的下一阶段建设。
暂时不适合生产级长期服务、联网后端、完整游戏/UI、真实 AI Agent、大数据/性能敏感系统；自举编译器也还不能替代完整的 Rust oracle。
## 阅读项目状态时的提醒
1. **固定点 ≠ 语言完整**：自举固定点证明编译器能稳定编译自身，但当前子集仍缺大量 Stage 6–8 语言特性。
2. **区分 Rust oracle、自举编译器与原生 VM**：三者的能力、测试数字与限制不同；GC 只在原生运行时路线存在。
3. **优先看最新文档**：以 `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`、`docs/JADEER_RUST_INDEPENDENCE_2026-12-21.md`、`docs/JADEER_NEXT_STEPS_2026-12-21.md` 与最新契约为准；旧日期文档可能保留历史阶段描述。
## 继续阅读
- [自举编译器](/docs/selfhost-compiler/)：固定点流水线、驱动脚本、当前子集与限制。
- [原生运行时](/docs/native-runtime/)：GC、VM、26 项 Host Builtins 与 `.jbc` v1/v2。
- [语言概览](/docs/language-overview/)：三条路径能力矩阵与最新基线。
- [标准库](/docs/stdlib/)：`std.bytes` 等最新 API。
- [项目结构](/docs/project-structure/)：目录关系与文档权威性。
