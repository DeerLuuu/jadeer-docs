---
title: 项目结构
description: 看懂公开 Jadeer 仓库的目录：Jadeer 自写编译器、C11 原生运行时、固定点种子与 fixtures；仓库不包含 Rust 实现。
section: 入门
order: 2
updated: 2026-12-21
---

Jadeer 公开仓库 `DeerLuuu/jadeer` 是一套**纯 native VM + 自举固定点**发布：用 Jadeer 自己编写的编译器源码、C11 原生运行时与工具、三级自举种子和 fixtures。**仓库不包含 Rust 实现、`runtime/` Rust crate、Rust CLI、Cargo 测试或 VS Code 工具包**；这些不在公开发布范围内。这个文档站是独立的 `DeerLuuu/jadeer-docs` 仓库，也不在 Jadeer 主仓库中。

## 顶层目录

公开仓库实际包含的顶层条目：

| 路径 | 内容 | 当前角色 |
|---|---|---|
| `LICENSE` | MIT 许可证 | Copyright (c) 2026 DeerLuuu |
| `README.md` | 用户导向的公开 README | 构建、运行、固定点、语言子集与限制的权威入口 |
| `build/selfhost/` | `stage1.jbc`、`stage2.jbc`、`stage3.jbc`、`fixpoint.txt` | 三级自举镜像（各 585,048 B，SHA-256 相同）与固定点记录 |
| `compiler/` | `src/`（Jadeer 自写编译器）与 `fixtures/` 回归用例 | 自举前端：Lexer / AST / Parser / Sema / HIR / 链接器 / `.jbc` v2 emitter |
| `runtime-native/` | C11 运行时库 `jadeer_rt`、两个工具、Host Builtins 与原生测试 | GC、VM、`.jbc` 加载/校验、Host Builtins、`jadeer-vm`、`jadeer-jbc` |

公开 README 的目录树还列出 `runtime-native/` 下的 `CMakeLists.txt`、`include/jadeer_rt.h`、`src/`、`tools/` 与 `tests/`。`compiler/` 下有 `src/` 与 `fixtures/`；仓库没有 `docs/`、`docs-site/`、`scripts/`、`.github/` 或 `src/vscode/`。

## 一条完整链路：从 `.jde` 到原生执行

```text
.jde 源码或 compiler/src（Jadeer 源码）
        │
        ▼  jadeer-vm <stageN>.jbc --entry main --max-steps unlimited ...
        │  在 native VM 上运行自举编译器
Lexer → Parser/AST → Sema → HIR/lower → ProjectLinker → bytecode emitter
        │
        ▼  .jbc v2 镜像（带 FNV-1a 64 校验和）
        │
        ▼  jadeer-jbc validate（只读，不执行）
        │
        ▼  jadeer-vm + runtime-native
原生 GC / VM / 容器 / 对象 / Host Builtins → 程序输出
```

仓库附带的 `stage1.jbc` 是可直接执行的编译器种子。`jadeer-vm` 运行它编译 `compiler/src/main.jde`（带 `--sema-root compiler/src`）得到下一代镜像；连续两代逐字节相同即固定点。**不存在 Rust stage0 或 Rust 语义 oracle 步骤**。详见[自举编译器](/docs/selfhost-compiler/)。

## 三块核心

### 1. 自举编译器（`compiler/src/`）

- 全部是 `.jde` 源码：`lexer/`、`ast/`、`parser/`、`sema/`、`hir/`、`bytecode/`。
- 支持单文件模式与 `--sema-root` 项目模式；项目模式按 import 图加载、lower、link，写出单个 `.jbc` 镜像。
- 编译器源码自身由 `stage1.jbc` 编译；源码中的词法表 `compiler/src/lexer/unicode_scalars.txt` 需相对仓库根目录加载。
- 当前只覆盖固定语言子集，详情与限制见[自举编译器](/docs/selfhost-compiler/)与[语言概览](/docs/language-overview/)。

### 2. C11 原生运行时与工具（`runtime-native/`）

- `include/jadeer_rt.h` 是公开 C API；`src/` 包含 GC、值/容器、类与对象、BigInt、异常表、JTask、VM、`.jbc` 格式与平台层。
- `tools/` 包含 `vm_runner.c`（构建 `jadeer-vm`）与 `jbc_tool.c`（构建 `jadeer-jbc`）。
- 默认注入 **26 项核心 Host Builtins / 34 slots**：文件、标准输出/错误、参数、环境、时钟、`bc.save_file`、String/格式化、UTF-8、float 位模式、`bytes.concat`、`bytes.fnv1a64` 等。
- `tests/` 是 ctest 与独立验证套件；主 ctest 17/17，另见[原生运行时](/docs/native-runtime/)。

### 3. 自举种子与回归（`build/selfhost/`、`compiler/fixtures/`）

- `stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均 **585,048 B**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixpoint.txt` 记录 `fixed_point: TRUE`。
- `compiler/fixtures/` 含 18 个正例 `jbc_*.jde`、`sample.jde` 与 8 个 `neg_*.jde` 反例。
- 正例覆盖类/继承/枚举、阶段 2 运算符/内建/UTF-8/float、`std.fs` 字节、`std.bytes`、跨模块项目等；负例覆盖 arity/type/保留名/字段初始化/构造器覆写等拒绝路径。

## 构建与运行（纯 native）

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer-vm jadeer-jbc
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
.\build\Release\jadeer-vm.exe .\hello.jbc
```

不需要 Rust / Cargo。完整命令、参数与固定点复现见[快速开始](/docs/getting-started/)与[自举编译器](/docs/selfhost-compiler/)。

## 文档与事实来源

- **公开 README**：公开仓库根目录 `README.md` 是构建命令、使用方式、当前子集与限制的第一手依据。
- **项目阶段记录**：2026-12-21 的固定点、native 验证与下一阶段优先级总结；正文已同步到本站在线页面。
- **本站内容**：位于独立仓库 `DeerLuuu/jadeer-docs`，不随 Jadeer 主仓库分发。
- 本站关于泛型、异常、异步、注解、VS Code 工具包等页面明确标记为**未实现或不在仓库范围**，不是公开版本的可运行功能说明。

## 开始阅读

1. **想运行程序**：从[快速开始](/docs/getting-started/)开始，使用 `stage1.jbc` 与 `jadeer-vm`。
2. **想理解编译器**：看[自举编译器](/docs/selfhost-compiler/)与[编译器内部](/docs/runtime/)。
3. **想改原生运行时**：从 `runtime-native/include/jadeer_rt.h`、`src/`、`tools/` 与[原生运行时](/docs/native-runtime/)开始。
4. **想看能力边界与后续**：[语言概览](/docs/language-overview/)与[路线图与限制](/docs/roadmap/)。
