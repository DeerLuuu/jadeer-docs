---
title: 注解与工具元数据（未实现）
description: 当前公开 Jadeer 子集没有 @export、@tool、prompt 模板、std.ai 或注解执行语义；本页仅说明不在发布范围的设计。
section: 语言指南
order: 11
updated: 2026-12-21
---

**未实现 / 不在公开仓库范围。** 当前公开 Jadeer 仓库只发布自举编译器（Jadeer 源码）、C11 原生运行时/工具与固定点种子。没有 `@export`、`@tool`、`prompt` 模板插值、模型 provider、工具执行循环或 `std.ai` 运行时；也没有可供这些特性运行的 Rust 参考实现。

- 没有 `#` 行注释之外的注解语义；`##` 文档注释与 `@export`/`@tool` 等工具元数据不属于当前可用子集。
- 没有 `prompt` 语法、`@model`、`LLM`、`Agent`、`std.ai`、`ModelError`。
- 公开仓库不含 VS Code 工具包；不存在与之配套的 `@export`/`@tool` 补全或 Hover 支持。
- 这些内容属于更远期的语言/工具设计，不在当前固定点发布的能力承诺内。

实际能力见[语言概览](/docs/language-overview/)、[标准库](/docs/stdlib/)与[路线图与限制](/docs/roadmap/)。
