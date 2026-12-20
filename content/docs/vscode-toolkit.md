---
title: VS Code 工具包（不在仓库范围）
description: 当前公开 Jadeer 仓库不包含 VS Code 扩展工具包；没有 extension.js、src/vscode、package.json 或 pre-LSP 功能随仓库发布。
section: 工程与参考
order: 5
updated: 2026-12-21
---

**不在公开仓库范围。** 当前公开的 `DeerLuuu/jadeer` 仓库只包含 Jadeer 自举编译器源码、C11 原生运行时与工具、自举固定点种子和 fixtures；没有 `extension.js`、`src/vscode/`、`package.json`，也没有随仓库发布的 VS Code 工具包 0.9.0。

## 当前实际拥有什么

- 原生工具 `jadeer-vm` 与 `jadeer-jbc`，以及 Jadeer 自举编译器/flags（`--parse`、`--sema`、`--hir`、`--dump`、`--dump-view`、`--emit-jbc`、`--sema-root`）。
- 原生运行时的 ctest 与独立测试套件、自举 fixtures 与三级固定点。
- 该独立文档站本身的搜索、明暗主题与移动端导航；它不提供 VS Code 集成。

如果需要编辑器支持，可以调用原生命令行工具查看诊断/AST，并自行配置语法高亮；仓库目前不承诺补全、跳转、Hover、格式化或诊断服务器。

更多边界见[工具与诊断](/docs/cli-diagnostics/)、[项目结构](/docs/project-structure/)与[路线图与限制](/docs/roadmap/)。
