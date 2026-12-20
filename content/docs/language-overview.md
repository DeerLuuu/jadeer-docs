---
title: 语言概览
description: 了解 Jadeer 公开仓库的纯 native VM + 自举固定点架构、当前可编译语言子集、原生验证基线，以及尚未实现的能力。
section: 语言指南
order: 1
updated: 2026-12-21
---

Jadeer 是一门面向本地软件的静态类型编程语言：源码（`.jde`）先由**用 Jadeer 自己编写的编译器**处理为 `.jbc` v2 字节码镜像，再由 **C11 编写并带有 GC 的原生 VM** 执行。公开的 `DeerLuuu/jadeer` 仓库是一套**纯 native VM + 自举固定点**发布：

- **没有 Rust 实现**：仓库中不存在 Rust 参考实现、Rust CLI、`runtime/` 目录或 `cargo` 构建步骤。
- **编译器由 Jadeer 自己编写**：`compiler/src/` 的 Lexer、Parser、AST、Sema、HIR、链接器与 emitter 全部是 `.jde` 源码。
- **执行与工具为原生 C11**：`runtime-native/` 提供运行时库、GC、VM、`.jbc` 加载校验与 Host Builtins，以及 `jadeer-vm`、`jadeer-jbc` 两个工具。
- **已经自举到固定点**：仓库附带的 `stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均为 **585,048 字节**且 SHA-256 相同；`jadeer-vm` 运行上一代镜像即可生成下一代，全程不需要 Rust 或其他宿主语言实现。

```text
.jde 源码 / compiler/src
        │
        ▼  jadeer-vm 执行 stage1.jbc（自举编译器）
Lexer → Parser/AST → Sema → HIR/lower → ProjectLinker → .jbc v2 emitter
        │
        ▼  jadeer-jbc validate（只读校验）
   .jbc v2 镜像
        │
        ▼  jadeer-vm + C11 runtime-native（GC、VM、26 项 Host Builtins）
      原生执行结果 / 下一代 stage.jbc
```

自举固定点：`stage1.jbc` 编译 `compiler/src` 得到 `stage2.jbc`，`stage2.jbc` 再编译自身得到 `stage3.jbc`；`stage2 == stage3` 逐字节一致，`fixed_point: TRUE`。详细的链路、种子与限制见[自举编译器](/docs/selfhost-compiler/)。

## 当前支持的语言子集

以下是**公开仓库中的自举编译器当前能编译并通过 `jadeer-vm` 运行**的能力（以 `compiler/fixtures/` 为回归依据）：

| 领域 | 支持内容 |
|---|---|
| 值与类型 | `int`、`float`（IEEE 754 binary64）、`bool`、`String`、`void`；默认非空，可空类型 `T?` 与 `null`（可空值目前只支持相等比较；nullable 类成员访问有部分 lowering 支持） |
| 运算符 | `+ - * / // % **`（`/` 为真除法）、位运算 `& \| ^ ~ << >>`、比较 `== != < <= > >=`、短路 `and` / `or` / `not`、字符串 `in` / `not in`、条件表达式 `a if cond else b`、复合赋值（局部变量、全局变量与字段；数组元素不支持复合赋值） |
| 控制流 | `if / elif / else`、`while`、`for x in <Array>`、`break`、`continue`、`pass` |
| 函数 | 顶层函数、递归、带类型标注的参数与返回值、`return`、顶层 `var` / `const` 全局变量 |
| 类 | `class`、带初始值的实例字段、实例方法与 `self`、构造器 `_init`、`Type.new(args)`、`extends` 单继承、继承字段与方法、方法覆写与基类引用上的动态分派 |
| 枚举与类型测试 | 顶层 enum（显式值、负值、别名）；`Color.Red` 访问与 `==` / `!=` 比较；类与枚举目标上的 `is` / `is not` / `as` |
| 模块 | `from a.b import name as alias`、相对导入 `from ..sibling.mod import x`、用户模块 `from mod import *`、项目模式整图链接；模块别名成员访问未支持 |
| 内建 | 动态 `print(...)`（`String` / `int` / `bool` / `null` 及可空形式；多参数空格分隔；无参数输出空行）、`len`、`range(n)` / `range(a, b)`（物化为 `Array[int]`） |
| 字符串 | UTF-8 字面量（含 `\u` / `\U`）、按 Unicode 标量的 `len` 与 `s[i]`、`+` 拼接、`starts_with` / `ends_with`、`in` / `not in` 子串测试 |
| 浮点 | 十进制与科学记数法字面量，正确舍入（round-to-nearest-even）到 binary64；算术与比较 |
| 标准库 | `std.fs`：`read_text` / `write_text` / `read_bytes` / `write_bytes`；`std.env`：`args`；`std.text.utf8_bytes`；`std.num.float_bits`；`std.bytes.concat` / `std.bytes.fnv1a64` |

`jadeer-vm` 默认注入 Host Builtins（fs / stdout / stderr / proc / time / bc / str / num / bytes），自举编译器生成的 v2 镜像依赖其中一部分；`--no-builtins` 可关闭注入，但引用 builtin 的镜像会加载失败。

## 当前未实现或不在发布范围

| 领域 | 现状 |
|---|---|
| 泛型与抽象 | 用户泛型类/函数/方法、`interface` / `implements` / `trait` / `abstract`、`static` 成员、类内 `const`、`super` 均未纳入自举编译器 |
| 错误处理与模式匹配 | 无语言级 `try/except/finally`、`raise`、`match`、`with`；运行期错误由 VM/Host 通道报告 |
| 高阶函数与异步 | 无默认参数、varargs、`out`、关键字实参、调用展开、闭包、`Callable`、`Task`/`await`/async、signal；`jadeer-vm` 当前不驱动任务 |
| 容器 | 无 Dictionary、Set、Tuple；`for` 只遍历 `Array`；`range` 只支持 1–2 个参数 |
| 类与可空性 | 字段必须在声明处初始化；不能用 `_init` 覆写继承构造器、不支持 `super._init`；派生字段不能遮蔽继承字段；`is`/`as` 只支持类与枚举；nullable 流敏感收窄与确定赋值不完整 |
| 内建与标准库 | `print` 不接受 `float`；`int()` / `float()` / `bool()` / `String()` 转换、`abs` / `min` / `max`、`assert` 尚不可用；标准模块只支持上表所列函数，只接受位置参数 |
| 编译器行为 | 编译失败时退出码仍可能为 0，需要检查 `JBC: wrote`；需要从仓库根目录运行以加载 `compiler/src/lexer/unicode_scalars.txt` |
| 工具与平台 | 当前主要验证 Windows x64；没有 Rust CLI、包管理、正式 LSP、REPL、formatter/debugger，也没有 VS Code 工具包随仓库发布；没有 std.scene、网络、完整 AI 运行时 |

站内关于泛型、异常、异步等页面的条目属于**尚未实现的设计参考**，不是当前公开版本的可运行功能。

## 当前验证基线（纯 native / 自举）

| 项目 | 结果 |
|---|---|
| 自举固定点 | stage1 / stage2 / stage3 均 **585,048 B**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixed_point: TRUE` |
| 自举 fixtures | 正例 **18 / 18** 通过；负例 **8 / 8** 拒绝且不写 `.jbc`；已有正例哈希保持 |
| 原生主 ctest | **17 / 17**（GC、值、BigInt、容器、对象、可调用、VM、异常、任务、挂起、平台层、语言语义、字节码格式、runner、jbc 工具、Host Builtins） |
| 原生独立套件 | `tests/independent` **65 / 65**；vm-runner **5 / 5**；jbc-tool **5 / 5**；host-builtins **4 / 4** |
| Host Builtins / GC 检查 | `test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks**；核心 Host Builtins **26 项 / 34 slots** |
| 字节码格式 | `.jbc` v1/v2；工具版本 `jadeer-vm 0.2.0`、`jadeer-jbc 0.2.0`；核心表 26 项 |
| 构建 | 公开仓库只需 C11/MSVC/CMake；**不需要 Rust / cargo** |

这些数字来自 2026-12-21 项目总结与 native 阶段验证记录，不代表语言已经生产就绪。站点不再引用 Rust 测试数量，因为公开仓库不含 Rust 实现。

## 适合现在用它做什么

- 用随仓库附带的 `stage1.jbc` 种子 + `jadeer-vm`，在没有 Rust 工具链的环境里编译和运行当前子集内的本地 CLI、文本与字节处理程序。
- 研究自举编译器、跨模块 HIR、项目链接器、`.jbc` v2 格式、GC 与 26 项 Host Builtins。
- 参与下一阶段语言可用性收口（容器、基础标准库/转换、错误反馈、Sema 收窄、CLI 与 CI）。

暂时不适合生产级长期服务、联网后端、完整游戏/UI、真实 AI Agent、大数据/性能敏感系统；公开版本的自举编译器仍是最小子集。

继续阅读[自举编译器](/docs/selfhost-compiler/)、[原生运行时](/docs/native-runtime/)、[标准库](/docs/stdlib/)与[路线图与限制](/docs/roadmap/)。
