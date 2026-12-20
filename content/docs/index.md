---
title: 文档总览
navTitle: 文档总览
description: 从第一次运行到自举编译器、原生工具链与项目路线，按你的目标选择阅读路径。
section: 入门
order: 0
updated: 2026-12-21
---

Jadeer 是一门面向本地软件的现代编程语言：它把**静态类型、可空安全、模式匹配与协作式异步**放进了一套清晰、克制的语法里。本网站是它的官方中文文档，内容依据仓库中的语言指南、阶段契约、状态报告与测试记录整理。

:::status 当前快照 · 2026-12-21
- **完整的语义参考**：Rust 前端 + 树遍历解释器，通过 `jadeer check` / `jadeer run` 使用；新增 `std.fs.read_bytes/write_bytes`、`std.text.utf8_bytes` 与 `std.num.float_bits`。
- **自举固定点已达成**：`compiler/src` 是 Jadeer 自己编写的前端；跨模块 HIR lowering、项目级链接与整图发射完成。`stage1 == stage2 == stage3`，均为 585,048 字节且 SHA-256 相同。
- **原生 VM 与工具链已就绪**：C11 运行时已有 GC、VM、26 项 Host Builtins（RN-J，含 `bytes.concat`/`bytes.fnv1a64`）、`.jbc` v1/v2 与 `jadeer-vm` / `jadeer-jbc`。
- **编辑器工具**：VS Code 工具包 0.9.0 提供高亮、补全、Hover、同文件跳转、大纲、折叠、安全格式化与参考诊断。
- **仍未完成**：自举编译器只覆盖固定语言子集（泛型、interface/trait、异常、async 等尚未纳入）；完整 AI 运行时、`std.scene`、网络与包管理仍后置。
:::

## 从这里开始

<div class="doc-entry-grid">
<a class="doc-entry" href="/docs/getting-started/"><span class="doc-entry__meta">入门 · 约 5 分钟</span><span class="doc-entry__title">快速开始</span><span class="doc-entry__desc">构建 jadeer CLI，运行第一段代码，并了解如何调用原生工具链。</span></a>
<a class="doc-entry" href="/docs/language-overview/"><span class="doc-entry__meta">语言指南 · 总览</span><span class="doc-entry__title">认识 Jadeer 与三条实现路径</span><span class="doc-entry__desc">语言设计、Rust oracle、自举前端、原生 VM 的能力地图与基线。</span></a>
<a class="doc-entry" href="/docs/selfhost-compiler/"><span class="doc-entry__meta">工程与参考 · 最新进展</span><span class="doc-entry__title">自举编译器</span><span class="doc-entry__desc">自举固定点、跨模块链接、当前子集、fixtures 与后续优先级。</span></a>
<a class="doc-entry" href="/docs/native-runtime/"><span class="doc-entry__meta">工程与参考 · 原生工具链</span><span class="doc-entry__title">原生运行时与 VM</span><span class="doc-entry__desc">GC、VM、Host Builtins、.jbc v2、jadeer-vm 与 jadeer-jbc。</span></a>
<a class="doc-entry" href="/docs/tutorial-wordcount/"><span class="doc-entry__meta">入门 · 完整示例</span><span class="doc-entry__title">词频统计 CLI</span><span class="doc-entry__desc">从文件读取、容器到命令行参数，串起一个可运行的小工具。</span></a>
<a class="doc-entry" href="/docs/vscode-toolkit/"><span class="doc-entry__meta">工程与参考 · 开发工具</span><span class="doc-entry__title">VS Code 工具包 0.9.0</span><span class="doc-entry__desc">pre-LSP 阶段的补全、跳转、格式化与真实编译器诊断。</span></a>
<a class="doc-entry" href="/docs/syntax-basics/"><span class="doc-entry__meta">语言指南 · 基础</span><span class="doc-entry__title">基础语法与类型</span><span class="doc-entry__desc">缩进、变量、运算符、控制流与函数声明。</span></a>
<a class="doc-entry" href="/docs/roadmap/"><span class="doc-entry__meta">工程与参考 · 状态</span><span class="doc-entry__title">路线图与限制</span><span class="doc-entry__desc">自举固定点、最新质量基线、下一阶段优先级与当前禁区。</span></a>
</div>

## 选择你的阅读路径

### 第一次接触 Jadeer

先读[快速开始](/docs/getting-started/)，跟着命令构建 CLI 并运行 `Hello, Jadeer`；然后花十分钟完成[词频统计 CLI](/docs/tutorial-wordcount/)。如果对语法感到陌生，把[基础语法](/docs/syntax-basics/)当作速查表随时翻阅。

### 评估它是否适合你的项目

先看[语言概览](/docs/language-overview/)和[路线图与限制](/docs/roadmap/)。最重要的判断是：

- **Rust 解释器路线**语义最完整、使用最直接，但堆只追加不回收（没有 GC）。
- **自举编译器路线**（`compiler/src`）已经跨模块链接并编译自身，达到 `stage1 == stage2 == stage3` 固定点；但它仍只覆盖固定语言子集，不等于完整语言实现。
- **原生 VM 路线**具备 GC、Host Builtins 与工具链，但当前主要通过 `jadeer-vm` 运行前端发射的 `.jbc`，尚未成为 `jadeer` CLI 的默认后端。
- 完整 AI、场景/渲染、网络与包管理仍明确后置。

### 阅读或维护项目源码

从[项目结构](/docs/project-structure/)了解 Rust 参考实现、自举编译器、原生运行时与开发工具的位置；再读[运行时架构](/docs/runtime/)、[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)。提交前质量门与诊断格式见 [CLI 与诊断](/docs/cli-diagnostics/)。

## 一个最小的程序

```jadeer title="hello.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

运行输出：

```text
Hello, Jadeer!
```

程序入口是模块级的 `func main() -> void:`。每条语句以换行结束，使用缩进表示代码块，没有分号，也没有 C 风格的 `{}` 代码块。

## 文档约定

- 代码块中的 `jadeer` 表示 Jadeer 源码，默认文件后缀为 `.jde`；`text` 表示程序输出或普通文本。
- 语言指南讲述的是 **Rust 参考实现（oracle）** 已实现的完整语义；某特性是否已被**自举前端**或**原生 VM**覆盖，请看[语言概览中的实现矩阵](/docs/language-overview/)与[自举编译器](/docs/selfhost-compiler/)。
- 命令示例默认在仓库根目录的 PowerShell 中执行，Linux/macOS 请相应调整路径分隔符与可执行文件后缀。
- **本站示例**：`docs-site/examples/` 下的 22 个独立程序均已用当前 `jadeer-cli` 实际检查并运行；4 条自举发射 → `jadeer-jbc` → `jadeer-vm` 链路由 `npm run verify:toolchain` 验证。
- 当本站与更细的阶段契约不一致时，以 `docs/` 下最新契约、项目总结与测试记录为准；当前总状态见 `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`。

:::warning 仍在演进中的语言
Jadeer 目前是**正在自举的完整语言原型**，尚未生产就绪。`examples/hello.jde` 与 `examples/python_bridge.jde` 是展示长期设想的综合示例，包含 `std.scene`、`std.ai`、`@model` 等尚未实现的能力，不能作为当前可运行示例使用。请以本站和最新契约标注的已交付能力为准。
:::

## 更进一步

- 想理解类型系统如何兜底：阅读[函数与可空安全](/docs/functions-null-safety/)。
- 想掌握泛型、抽象类、trait 与 interface：阅读[泛型、trait 与 interface](/docs/generics-traits-interfaces/)。
- 想写事件驱动逻辑：阅读[异步与信号](/docs/async-signals/)。
- 想追踪最新里程碑：阅读[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)。
