---
title: 文档总览
navTitle: 文档总览
description: 从哪里开始阅读 Jadeer 文档。
section: 入门
order: 0
updated: 2026-12-25
---

这里是 Jadeer 的官方文档。Jadeer 是一门静态类型编程语言：源码编译为字节码，再由原生虚拟机执行。

## 从哪里开始

| 你想要…… | 从这里开始 |
|---|---|
| 尽快跑起第一个程序 | [快速开始](/docs/getting-started/) |
| 只拿三个文件开始、用 `jadeer new` / `init` 创建项目 | [项目命令 new / init](/docs/project-commands/) |
| 学习语言的语法 | [基础语法](/docs/syntax-basics/) |
| 了解有哪些类型与容器 | [类型与容器](/docs/types-collections/) |
| 学泛型、抽象类、trait 与接口 | [泛型与抽象类型](/docs/generics-abstractions/) |
| 学默认参数、关键字实参、varargs、out 与实参展开 | [调用语法增强](/docs/call-syntax/) |
| 用模式给值分类：match / case、守卫、穷尽性 | [模式匹配 match / case](/docs/match-case/) |
| 学 `with` 语句与资源清理 | [上下文管理 with](/docs/with/) |
| 学函数值、lambda 与闭包 | [函数值、lambda 与闭包](/docs/closures/) |
| 学 signal 声明、连接与同步发射 | [signal 信号（同步 v1）](/docs/signal/) |
| 知道某个功能能不能用 | [路线图与限制](/docs/roadmap/) |
| 理解编译器是怎么工作的 | [编译器内部](/docs/runtime/) |
| 查命令行选项 | [工具与诊断](/docs/cli-diagnostics/) |

## 第一个程序

```jadeer title="hello.jde"
func main() -> void:
    print("你好, Jadeer")
```

Jadeer 用缩进划分代码块，每条语句占一行。程序从 `main` 函数开始执行。完整的编译与运行步骤见[快速开始](/docs/getting-started/)。

## 文档的结构

### 入门

从头开始把 Jadeer 用起来。

- [快速开始](/docs/getting-started/)——只拿三个文件或用源码构建工具链，编译并运行第一个程序
- [项目结构](/docs/project-structure/)——仓库的布局、最小运行集合，以及多文件项目
- [完整示例：词频统计](/docs/tutorial-wordcount/)——一个可以运行的小工具

### 语言指南

按主题讲解语言的每个部分。每一页都有可以运行的示例。

- [语言概览](/docs/language-overview/)——Jadeer 的设计思路与整体样貌
- [基础语法](/docs/syntax-basics/)——缩进、变量、运算符、控制流、函数
- [函数与可空安全](/docs/functions-null-safety/)——函数声明，以及用 `T?` 表示"可能没有值"
- [类型与容器](/docs/types-collections/)——`Array`、`Dictionary`、`Set`、`Tuple`
- [异常处理](/docs/exceptions/)——`try` / `except` / `else` / `finally`、`raise`、内置与用户异常类
- [类与继承](/docs/classes/)——字段、构造器、继承与方法覆写
- [泛型与抽象类型](/docs/generics-abstractions/)——类型参数、abstract、trait 与 interface
- [调用语法增强](/docs/call-syntax/)——默认参数、关键字实参、varargs、`out` 与实参展开
- [模式匹配 match / case](/docs/match-case/)——`match`/`case` 语句、模式、守卫、穷尽性与绑定
- [上下文管理 with](/docs/with/)——`_enter` / `_exit` 协议、多管理器、异常抑制与替换、控制流清理
- [函数值、lambda 与闭包](/docs/closures/)——`Callable`、方法引用、动态调用、lambda 与捕获
- [signal 信号（同步 v1）](/docs/signal/)——`signal` 声明、`emit`/`connect`/`disconnect`/`is_connected`、快照与重入、trait/interface/继承/泛型、GC 与非目标
- [标准库](/docs/stdlib/)——文件、参数、字符串与字节工具

### 工程与参考

适合想深入了解或参与开发的人。

- [项目命令 new / init](/docs/project-commands/)——项目创建契约、三个文件的最小运行集合、内置 Unicode 标量资源（C′）与退出码
- [工具与诊断](/docs/cli-diagnostics/)——统一 `jadeer` 命令、结构化诊断 JSON、`jadeer-vm`/`jadeer-jbc` 参考，以及常见错误
- [编译器内部](/docs/runtime/)——跟随一个程序走完编译的六个阶段
- [原生运行时](/docs/native-runtime/)——垃圾回收、虚拟机与字节码格式
- [自举编译器](/docs/selfhost-compiler/)——编译器如何编译它自己
- [路线图与限制](/docs/roadmap/)——完整的能力清单与开发计划

## 文档约定

- 代码块标注 `jadeer` 的是源码，标注 `text` 的是输出。
- 示例中的输出都是实际运行的结果。
- 命令以 PowerShell 给出，并在仓库根目录执行。
- 位置靠后的页面会假设你读过前面的内容。

:::tip 使用搜索
按 `Ctrl + K` 可以搜索全部文档。
:::
