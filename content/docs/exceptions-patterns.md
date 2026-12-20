---
title: 异常与模式匹配（未实现）
description: 当前公开 Jadeer 子集没有 try/except/finally、raise、match 或 with；本页说明边界以及 native 运行期错误的处理方式。
section: 语言指南
order: 8
updated: 2026-12-21
---

**未实现。** 公开仓库的自举编译器当前不支持语言级 `try/except/finally`、`raise`、`match` / `case`、`with` 或异常类型层次。公开仓库没有 Rust 参考实现；早期页面中依赖这些特性的示例不可在当前版本运行。

## 现在遇到失败时

- 编译错误由自举编译器的词法/语法/Sema/HIR/emitter 诊断为文本输出；失败时通常不写 `.jbc`，但退出码可能仍为 0，需要检查 `JBC: wrote`。
- 运行期错误（数组越界、除零、栈溢出、步数耗尽、`pop` 空数组、I/O 失败、非法 Host Builtin 参数等）通过 `jadeer-vm` 的异常/错误通道报告，对应退出码 1 或 5。
- native Host Builtins 异常族包括 `HostError`、`HostNotFound`、`HostIO`、`HostBadArg`、`HostRange`、`HostInvalidUtf8`、`HostBadState` 与 `HostUnserializable`；它们不是当前自举子集里可 `catch` 的语言对象。
- 日常防御可用 `if` 检查参数/边界后提前 `return` 或 `print`；没有 `assert` 内建可用。

## 后续方向

语言级错误处理（`try/except/finally`、`raise`）与更好的编译反馈（带文件名、行列号、模块名与期望/实际类型，编译失败非零退出）列在下一阶段路线中；`match`/`with` 等模式特性排在其后。详见[路线图与限制](/docs/roadmap/)与[工具与诊断](/docs/cli-diagnostics/)。
