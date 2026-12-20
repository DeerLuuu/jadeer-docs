---
title: 项目结构
description: 看懂仓库目录、Rust oracle、Jadeer 自写前端、C11 原生运行时与开发工具之间的关系。
section: 入门
order: 2
updated: 2026-12-21
---

Jadeer 仓库已经不只是“语言实现目录”：它包含 Rust 参考实现、用 Jadeer 自己编写的自举前端、C11 原生运行时、原生 VM 工具链、VS Code 工具包、阶段契约，以及这个文档站。阅读源码之前，先把这些部分的关系分清楚。
## 顶层目录
| 路径 | 内容 | 当前角色 |
|---|---|---|
| `runtime/` | 9 个 Rust crate | 完整语言前端、语义 oracle、树遍历解释器与 `jadeer` CLI |
| `compiler/` | 用 Jadeer 编写的编译器前端 `compiler/src/` 与 fixtures | 自举编译器；跨模块链接、整图发射与固定点已完成 |
| `runtime-native/` | C11 原生运行时 `jadeer_rt`、`tools/`、Host Builtins | GC、VM、协程、`.jbc` v1/v2、`jadeer-vm`、`jadeer-jbc` |
| `docs/` | 阶段契约、语言指南、状态报告与对比文档 | 规则与实现承诺的细节依据 |
| `src/vscode/`、`extension.js`、`package.json` | VS Code 扩展 0.9.0 | pre-LSP 工具包：补全、跳转、大纲、格式化与参考诊断 |
| `syntaxes/`、`snippets/`、`language-configuration.json` | TextMate 语法、14 条 Snippets、语言配置 | 高亮与编辑辅助，将在 LSP 到位后长期保留 |
| `tests/vscode-toolkit/`、`tests/vscode-toolkit-independent/` | 109 + 153 项工具包测试 | 覆盖工具包契约矩阵与降级路径 |
| `examples/` | `hello.jde`、`python_bridge.jde` | **长期设想**示例，包含尚未实现的能力，当前不可运行 |
| `scripts/` | `selfhost-bootstrap.ps1/.cmd` 与 README | 驱动 stage0→stage1→stage2→stage3 固定点与比较 |
| `build/selfhost/` | stage1/2/3 `.jbc` 与 `fixpoint.txt` | 自举种子与本地验证产物；公开 release 仓库附带种子 |
| `docs-site/` | 本站点源码、22 个可运行示例与部署脚本 | 独立静态站点；GitHub Pages 由 Actions 构建部署 |

## 三条实现路径
### 1. Rust 参考实现：语义 oracle（`runtime/`）
```text
.jde 源码
  → Rust Lexer → Parser/AST → Sema → HIR → lower_ast → validate_hir
  → Rust 树遍历解释器 → CLI / 宿主输出
```
这是当前功能最完整、直接面向用户的路线：`jadeer check` 完成静态分析，`jadeer run` 执行 `main()`。它支持完整语言语义，并作为自举前端的**语义 oracle**。新增 `std.fs.read_bytes/write_bytes`、`std.text.utf8_bytes` 与 `std.num.float_bits`。其堆对象目前只追加不回收，也没有把 `.jbc` 作为执行后端。

### 2. Jadeer 自写前端：自举路线（`compiler/`）
```text
compiler/src (Jadeer 源码)
  → 冷启动由 Rust `jadeer run compiler/src -- ...` 驱动；也可用已有 seed 交给 native VM 执行
  → Lexer / Parser / Sema / HIR（含跨模块项目）/ 链接 / bytecode emitter（全部为 .jde 源码）
  → .jbc v2 镜像（单文件或项目整图链接）
```
**自举阶段 3 与固定点已于 2026-12-21 完成**：跨模块 HIR lowering、`ProjectLinker`、项目级 `--emit-jbc --sema-root` 均可用；`stage1 == stage2 == stage3`，均为 585,048 字节且 SHA-256 相同。当前自举编译器覆盖固定语言子集，映射 26 项原生 Host Builtins 中的已使用部分（含 `std.bytes`）；泛型、interface/trait、异常、async 等仍待后续。

### 3. C11 原生运行时与工具链（`runtime-native/`）
`jadeer_rt` 是无第三方依赖的 C11 运行时库，提供保守式 mark-and-sweep GC、值/容器、对象/类/接口元数据、异常、JTask/await/yield、BigInt、语言级 VM opcode、平台层与 `.jbc` v1/v2。**RN-J Host Builtins** 让 `.jbc` 按名称调用由宿主注入的 26 项能力（文件、stdout/stderr、参数、环境、时钟、`bc.save_file`、字节读写、String/格式化 helpers、UTF-8 字节、float 位模式、`bytes.concat`、`bytes.fnv1a64`）；注册表 34 slots。

它自带两个可执行工具：`jadeer-vm` 加载 `.jbc` 并执行；`jadeer-jbc` 只做 info / validate / dump/反汇编，不执行字节码。它还不是 `jadeer` CLI 的默认后端，也没有内建完整的 `.jde` 前端；完整面向用户的链路是“**自举前端（或宿主构造器）→ `.jbc` v2 → 原生 VM**”。

| 维度 | Rust 参考实现 | 自举前端 `compiler/src` | C11 原生运行时 |
|---|---|---|---|
| 源码语言 | Rust | Jadeer | C11 |
| 当前成熟度 | 完整语言语义与诊断 oracle | 固定点已达成；覆盖固定语言子集 | GC/VM/工具链/宿主层已交付 |
| 怎么使用 | `jadeer check/run <source-root>` | Rust CLI 冷启动，或已有 stage1 种子交给 native VM；支持 `--sema-root` 项目整图发射 | `jadeer-vm <module.jbc>` / `jadeer-jbc` |
| 执行方式 | 树遍历解释器 | 编译为 `.jbc` v2 | 字节码 VM + GC + JTask |
| 内存回收 | 无 GC，堆只追加 | 后端依赖原生 GC | 保守式 stop-the-world mark-and-sweep |
| 距完整目标 | 不打算自举，长期作为 oracle、冷启动与回归对照 | 固定点已达成；缺泛型、interface/trait、异常、async/signal 等语言特性 | 需与完整前端汇合，并补齐 async/signal 等 |

## 契约与文档
Jadeer 采用“先写契约、再实现、再独立验证”的阶段流程。`docs/` 下的契约规定到诊断码、边界行为与错误码，是细节的最终依据。

- **最新状态**：`docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`（固定点、阶段 1–4、验证与限制）；`docs/JADEER_RUST_INDEPENDENCE_2026-12-21.md`；`docs/JADEER_NEXT_STEPS_2026-12-21.md`。
- **语言规范与指南**：`docs/SPEC.md`、`docs/JADEER_LANGUAGE_GUIDE.md`、`docs/JADEER_CURRENT_CAPABILITIES.md`（文末追加了最新条目）。
- **自举编译器**：`compiler/TODO.md`、`scripts/README.md`，以及 `docs/JADEER_CURRENT_CAPABILITIES.md` 中自举各阶段的说明。
- **原生运行时**：`runtime-native/README.md` 与 `docs/RUNTIME_NATIVE_*_CONTRACT.md`；工具与宿主层见 `docs/JADEER_VM_RUNNER_CONTRACT.md`、`docs/JADEER_JBC_TOOL_CONTRACT.md`、`docs/JADEER_HOST_BUILTINS_CONTRACT.md`。
- **新标准库**：`docs/JADEER_STD_TEXT_NUM.md`、`docs/JADEER_STD_BYTES.md`。
- **编辑器工具包**：`docs/JADEER_VSCODE_TOOLKIT_README.md`、`docs/JADEER_VSCODE_TOOLKIT_CONTRACT.md`、`docs/JADEER_VSCODE_TOOLKIT_SUMMARY.md`。
- **长期对比/规划**：`docs/JADEER_SELFHOST_VS_RUST_COMPARISON.md` 讨论的是固定点之后的长期架构取舍，不是已完成功能的承诺。

:::note 文档快照怎样读
仓库里有些文档的标题或开头仍保留历史阶段名与旧测试数字（例如 `JADEER_STATUS_AND_ROADMAP.md` 更新于 12 月 17 日，`JADEER_CURRENT_CAPABILITIES.md` 标题仍写“截至 Stage 7B”），但后文可能已经追加最新内容。判断“今天”的状态时，优先看 `JADEER_PROJECT_SUMMARY_2026-12-21.md`、`runtime-native/README.md`、`docs/JADEER_NEXT_STEPS_2026-12-21.md` 与最新契约。
:::

## 阅读源码的入口
1. **想查语言语义**：从 `runtime/crates/jadeer-sema`、`jadeer-hir`、`jadeer-interpreter` 与对应契约开始；Rust 参考实现是 oracle。
2. **想理解自举编译器**：打开 `compiler/src/main.jde`，先看 `lexer/` → `parser/` → `sema/` → `hir/`（含 `project.jde`、`link.jde`）→ `bytecode/emitter.jde`，再看 `compiler/TODO.md`、`scripts/README.md` 与固定点报告。
3. **想改原生运行时**：从 `runtime-native/include/jadeer_rt.h`、`runtime-native/README.md` 和 `src/host_builtins.c`、`tools/vm_runner.c`、`tools/jbc_tool.c` 开始；测试目录包括 `tests/independent/`、`tests/host-builtins-independent/` 与两个工具独立套件。
4. **想改编辑器体验或文档**：工具包看根目录 `extension.js` 与 `src/vscode/`；文档站内容在 `docs-site/content/docs/`，构建在 `docs-site/build.mjs`，样式与交互在 `docs-site/src/`。

## 关于 examples/hello.jde
`examples/hello.jde` 是“如果语言成熟后应该长什么样”的综合设想：它导入了 `std.scene.Node` 与 `std.ai.Agent`，使用了 `Vector2`、`@model`、`Input.get_vector` 等能力。这些内容在路线图中明确后置或尚未实现，当前 `jadeer check` 无法通过。`examples/python_bridge.jde` 同样不是当前可用示例。

阅读项目时请把它们当作**设计愿景**；要运行当前版本，请使用本站[快速开始](/docs/getting-started/)与[完整示例](/docs/tutorial-wordcount/)中的程序。这是理解项目现状时最容易踩到的误区之一。

## 接下来
- 看最新里程碑：[自举编译器](/docs/selfhost-compiler/)。
- 看原生 GC、VM、Host Builtins 与 `.jbc` v2：[原生运行时](/docs/native-runtime/)。
- 看编辑器能力与限制：[VS Code 工具包](/docs/vscode-toolkit/)。
- 看整体路线与当前缺口：[路线图与限制](/docs/roadmap/)。
