---
title: 文档总览
navTitle: 文档总览
description: 从第一个纯 native 编译运行到自举固定点、原生工具链与能力边界，按你的目标选择阅读路径。
section: 入门
order: 0
updated: 2026-12-21
---

Jadeer 的公开仓库 `DeerLuuu/jadeer` 是一套**纯 native VM + 自举固定点**发布：Jadeer 自己编写的编译器源码（`compiler/src`）运行在 C11 原生 VM 上，生成 `.jbc` v2 镜像；`jadeer-vm` 执行镜像，`jadeer-jbc` 只读校验。**仓库没有 Rust 实现、Rust CLI 或 Cargo 构建步骤。**

:::status 当前快照 · 2026-12-21
- **纯 native 自举固定点**：`stage1.jbc == stage2.jbc == stage3.jbc`，均为 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixed_point: TRUE`。
- **无需 Rust**：用随仓库附带的 `stage1.jbc` 种子 + `jadeer-vm` 编译/运行程序与重新生成自举镜像；公开仓库不含 Rust 参考实现。
- **C11 原生运行时**：GC、VM、`.jbc` v1/v2、26 项 Host Builtins / 34 slots（含 `bytes.concat`、`bytes.fnv1a64`）、`jadeer-vm 0.2.0` 与 `jadeer-jbc 0.2.0`。
- **当前子集边界**：类/单继承/枚举、String/Array 基础操作、跨模块项目链接、UTF-8/float、`std.fs`/`std.env.args`/`std.text`/`std.num`/`std.bytes` 可用；泛型、interface/trait、异常、`match`/`with`、async、Dictionary/Set/Tuple 等尚未实现。

:::

## 从这里开始

<div class="doc-entry-grid">
<a class="doc-entry" href="/docs/getting-started/"><span class="doc-entry__meta">入门 · 约 5 分钟</span><span class="doc-entry__title">快速开始</span><span class="doc-entry__desc">只用 native VM 与 stage1 种子构建、编译并运行第一个程序。</span></a>
<a class="doc-entry" href="/docs/language-overview/"><span class="doc-entry__meta">语言指南 · 总览</span><span class="doc-entry__title">认识纯 native 的 Jadeer</span><span class="doc-entry__desc">纯 native VM + 自举固定点架构、当前子集与尚未实现的能力。</span></a>
<a class="doc-entry" href="/docs/selfhost-compiler/"><span class="doc-entry__meta">工程与参考 · 最新进展</span><span class="doc-entry__title">自举编译器</span><span class="doc-entry__desc">固定点链路、跨模块链接、纯 native 使用方式与当前限制。</span></a>
<a class="doc-entry" href="/docs/native-runtime/"><span class="doc-entry__meta">工程与参考 · 原生工具链</span><span class="doc-entry__title">原生运行时与 VM</span><span class="doc-entry__desc">GC、VM、Host Builtins、.jbc v2、jadeer-vm 与 jadeer-jbc。</span></a>
<a class="doc-entry" href="/docs/tutorial-checksum/"><span class="doc-entry__meta">入门 · 完整示例</span><span class="doc-entry__title">UTF-8 校验和</span><span class="doc-entry__desc">用当前子集把 String 编为 UTF-8、复制字节并计算 FNV-1a 64。</span></a>
<a class="doc-entry" href="/docs/stdlib/"><span class="doc-entry__meta">语言指南 · 标准库</span><span class="doc-entry__title">标准库与 Host Builtins</span><span class="doc-entry__desc">std.fs、std.env.args、std.text、std.num、std.bytes 的实际 API。</span></a>
<a class="doc-entry" href="/docs/syntax-basics/"><span class="doc-entry__meta">语言指南 · 基础</span><span class="doc-entry__title">基础语法与类型</span><span class="doc-entry__desc">缩进、变量、运算符、控制流、函数与模块导入。</span></a>
<a class="doc-entry" href="/docs/roadmap/"><span class="doc-entry__meta">工程与参考 · 状态</span><span class="doc-entry__title">路线图与限制</span><span class="doc-entry__desc">纯 native 验证基线、下一阶段优先级与明确未实现的能力。</span></a>
</div>

## 选择你的阅读路径

### 第一次接触 Jadeer

先读[快速开始](/docs/getting-started/)，用 `jadeer-vm` 与仓库自带的 `stage1.jbc` 编译并运行 `Hello, Jadeer`；然后完成[UTF-8 校验和示例](/docs/tutorial-checksum/)。如果对语法陌生，把[基础语法](/docs/syntax-basics/)当作速查表。

### 评估它是否适合你的项目

先看[语言概览](/docs/language-overview/)和[路线图与限制](/docs/roadmap/)。三个关键判断：

- 公开仓库**没有 Rust 实现**；不需要也不支持 `cargo`、`rustc` 或 `jadeer check/run`。
- 当前自举编译器固定点已达成，但只覆盖固定语言子集；泛型、异常、async、容器等页面已标记为**未实现**，不是可用功能。
- 原生运行时提供 GC、VM、Host Builtins 与 `.jbc` 工具链，但还没有完整语言前端的所有特性，也主要只在 Windows x64 验证。

### 阅读或维护项目源码

从[项目结构](/docs/project-structure/)了解公开仓库实际包含的 `compiler/`、`runtime-native/`、`build/selfhost/`；再读[编译器内部](/docs/runtime/)、[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)。工具命令与退出码见[工具与诊断](/docs/cli-diagnostics/)。

## 一个最小的程序

```jadeer title="hello.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

在公开仓库根目录用 `stage1.jbc` 编译为 `.jbc`，再由 `jadeer-vm` 执行，输出：

```text
Hello, Jadeer!
```

程序入口是模块级 `func main() -> void:`。每条语句以换行结束，使用缩进表示代码块，没有分号或 C 风格 `{}`。

## 文档约定

- 代码块 `jadeer` 表示 Jadeer 源码（后缀 `.jde`）；`text` 表示输出或普通文本。
- 语言指南只描述**当前自举编译器可编译并在 native VM 上运行**的子集；未实现的能力会在页面标题或正文明确标记“未实现 / 不在仓库范围”。
- 命令示例默认在公开 Jadeer 仓库根目录的 PowerShell 中执行，使用 `.\build\Release\jadeer-vm.exe` 与 `.\build\Release\jadeer-jbc.exe`。
- 本站是独立文档仓库 `DeerLuuu/jadeer-docs`；不随 Jadeer 主仓库分发。
- 不再引用 Rust 参考实现、Rust test 数量或 Rust CLI 作为当前版本基线。

:::warning 固定点不等于语言完整

Jadeer 目前是“已达成自举固定点的最小语言原型”，尚未生产就绪。`stage1 == stage2 == stage3` 证明当前子集能稳定编译自身；不意味着泛型、异常、async、Dictionary/Set/Tuple 等已经存在。请以[语言概览](/docs/language-overview/)与[路线图](/docs/roadmap/)标注的边界为准。

:::

## 更进一步

- 理解函数与可空边界：[函数与可空安全](/docs/functions-null-safety/)。
- 类、继承、构造器与动态分派：[类与继承](/docs/classes/)。
- 类型与 Array/String：[类型与容器](/docs/types-collections/)。
- 后续路线与尚未实现特性：[路线图与限制](/docs/roadmap/)。
- 了解历史设计页面的边界：[泛型与抽象（未实现）](/docs/generics-traits-interfaces/)、[异步与信号（未实现）](/docs/async-signals/)、[VS Code 工具包（不在仓库范围）](/docs/vscode-toolkit/)。
