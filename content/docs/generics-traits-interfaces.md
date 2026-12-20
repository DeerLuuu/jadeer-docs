---
title: 泛型与抽象（未实现）
description: 当前公开 Jadeer 仓库没有泛型、abstract、trait 或 interface 的自举实现；本页仅说明能力边界与后续方向。
section: 语言指南
order: 7
updated: 2026-12-21
---

**未实现。** 公开 Jadeer 仓库的自举编译器当前不支持用户泛型类/函数/方法、`abstract class`、`trait`、`interface`、`implements` 或类型上界。这些语法会被 Sema/emitter 拒绝或无法编译；公开仓库也没有 Rust 参考实现可以运行它们。

- 当前可用的是普通非泛型类、单继承 `extends`、实例方法与动态分派，见[类与继承](/docs/classes/)。
- 不存在 `List[T]`、泛型函数、trait 对象或 interface 动态派发。
- 泛型与 trait/interface 被安排在容器、基础标准库、错误处理与 Sema 收窄等可用性工作之后，见[路线图与限制](/docs/roadmap/)。
- 本站早期版本中关于泛型/trait/interface 的示例、语义和“Rust 参考实现”说明均不再代表当前公开版本。

返回[语言概览](/docs/language-overview/)查看当前实际能力矩阵。
