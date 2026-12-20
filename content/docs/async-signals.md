---
title: 异步与信号（未实现）
description: 当前公开 Jadeer 仓库未实现 Task/await/async、signal 或事件循环；native VM 底层虽有 JTask 代码，但 jadeer-vm 当前不驱动任务。
section: 语言指南
order: 10
updated: 2026-12-21
---

**未实现。** 当前公开的 Jadeer 自举编译器不接受 `async`、`await`、`Task[T]`、`signal`、`connect/emit` 等语法；没有 Rust 解释器、Rust `std.async` 或事件循环可以作为替代运行环境。早期页面中的异步/信号示例不在当前公开子集内。

## 当前的真实情况

- 语言层面没有 `Task`、`async`、`await`、`signal` 或协作式事件循环。
- `runtime-native` 底层包含 JTask、`await`/`yield`、任务快照与等待图死锁检测等代码；但 **`jadeer-vm` 当前不驱动任务**，含 `await`/`yield` 的镜像会被视为 `bad-state` 运行期错误。
- 完整 signal/事件循环尚未与当前语言子集和 native VM 接通；当前也没有线程、真并行、抢占、定时器、超时、任务组或用户取消 API。
- 没有 `Callable` 函数值、闭包或 `std.async` 模块。

## 后续方向

异步/信号与泛型、trait/interface 等大特性排在容器、基础标准库、错误处理、Sema 收窄与工具链之后。路线见[路线图与限制](/docs/roadmap/)，原生底层能力见[原生运行时](/docs/native-runtime/)。
