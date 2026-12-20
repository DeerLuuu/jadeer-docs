---
title: 编译器内部
description: 了解 Jadeer 自举编译器从 .jde 到 .jbc v2 的内部阶段：Lexer、Parser/AST、Sema、HIR/项目链接、bytecode emitter 与 native VM 执行。
section: 工程与参考
order: 2
updated: 2026-12-21
---

`runtime/` 不是本公开仓库的组成部分——Jadeer 公开仓库没有 Rust 参考实现。这里的“运行时”指两件事：用 Jadeer 自己编写的**自举编译器**（`compiler/src/`）把 `.jde` 变为 `.jbc` v2，以及 C11 原生运行时（`runtime-native/`）加载并执行这些镜像。本页跟随一次编译，从源码走到 native VM。

## 总览

```text
.jde 源码
  → Lexer（token 流，按 Unicode 标量处理 UTF-8 与转义）
  → Parser / AST
  → Sema（名称、类型、模块、调用与部分可空规则）
  → HIR（lower）→ 项目加载 / 跨模块链接（ProjectLinker）
  → bytecode emitter（.jbc v2，带 FNV-1a 64 校验和）
  → jadeer-jbc validate
  → jadeer-vm + C11 runtime-native（GC、VM、26 项 Host Builtins）
```

这条链路完全由发布物自身构成：`.jde` 编译器前端编译为 `.jbc` v2 后，由 `jadeer-vm` 执行；同一套自举编译器也能编译 `compiler/src` 自身，连续两代输出一致即固定点。

## Lexer：UTF-8 与 token

- 输入源码为 UTF-8；字符串字面量支持 CJK、emoji、四字节标量与嵌入 NUL，以及 `\u` / `\U` 转义。
- Unicode 标量表以相对路径 `compiler/src/lexer/unicode_scalars.txt` 读取；因此**必须在仓库根目录运行编译器**（尤其是源码包含转义或编译 `compiler/src` 自身时）。
- 产出 token 流、注释与位置信息，供 Parser 形成 AST 与诊断。

## Parser 与 AST

- 支持当前子集：顶层 `func` / `var` / `const`、类与 `extends`、`_init`、顶层 `enum`、`if/elif/else`、`while`、`for x in Array`、`break/continue/pass`、`return`、导入、条件表达式、位运算、短路逻辑与字符串成员测试等。
- AST 节点同时支撑 `--parse` 摘要、`--dump` 文本、`--dump-view <html>` 交互式视图与后续 Sema/HIR。
- 语法错误会形成诊断并阻止 `.jbc` 写出。

## Sema：名称、类型与调用检查

- 名称与作用域解析：局部变量、参数、全局变量、函数、类、枚举与类型名，处理局部/字段对类型名的遮蔽。
- 类型检查覆盖当前支持的值类型、`Array[T]`、`String`、类继承关系、顶层 enum、`is`/`is not`/`as` 的类与枚举目标、函数调用参数个数与类型。
- nullable 检查有部分支持：`T?` / `null`、可空值相等比较、可空数值比较与部分类成员访问 lowering；完整的流敏感收窄与确定赋值尚未完成。
- 内置函数与标准模块映射：`print`、`len`、`range`、`std.fs`、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.*`。
- Sema 会拒绝尚未实现的语法（泛型、trait/interface、异常、`match`/`with`、async 等），不会静默误发射。需要特别注意：**编译失败时退出码仍可能为 0**，需检查 `SEMA: diagnostics` 与 `JBC: wrote`。

## HIR lowering 与项目链接

- AST 先 lower 到高层中间表示 HIR；`hir/project.jde` 表示 `HirProject` / `HirModuleUnit` / `HirImportBinding`，`hir/link.jde` 实现 `ProjectLinker` / `link_project`。
- 项目模式（`--sema-root`）按入口文件相对根的路径推导模块名，递归加载 import 图：支持 `from a.b import name as alias`、相对导入与用户模块通配符导入。
- 链接器重定位跨模块 globals、functions/calls/constructors、classes/base classes 与 enums，并保持模块初始化顺序与入口 `main`。最终输出**单个** `.jbc` 镜像，把多模块项目合并为可执行单元。
- 循环导入仅诊断，不参与正常链接；模块别名成员访问尚未支持。

## Bytecode emitter 与 `.jbc` v2

- 发射器把 HIR 转为 `.jbc` v2（`JADEERBC v2`）：常量池、函数、类、全局、代码与元数据记录；`.jbc` 加载器兼容 v1/v2。
- 镜像带 FNV-1a 64 校验和；`jadeer-jbc validate` 会校验格式与完整性。
- 性能优化后，emitter 用 `parts` 列表与一次 `std.bytes.concat` 批量拼接镜像，并用一次 `std.bytes.fnv1a64` 计算校验和，移除逐字节 append 与手写 FNV 循环；同时保留字符串/常量桶式哈希缓存。
- 当前标准模块 `std.bytes` 的两个新函数也参与自举编译器发射自身的过程；镜像布局与固定点是自举闭环的一部分。

## native VM 执行

- `jadeer-vm` 加载并校验 `.jbc`；`.jbc` v2 中按**名称**绑定 Host Builtin 记录，默认注入 26 项核心表（34 slots），缺失时报加载错误；`--no-builtins` 可关闭注入。
- 运行时提供保守式 mark-and-sweep GC、值/容器、类/对象元数据、异常表、JTask、BigInt、平台层与语言级 VM 指令；完整能力、工具用法和验证数字见[原生运行时](/docs/native-runtime/)。
- VM 默认限制 `max_steps = 10,000,000`、`max_depth = 256`、`max_stack_slots = 1,048,576`；运行自举编译器时需显式设为 `unlimited`。
- `jadeer-vm` 退出码：0 成功、1 未捕获异常、2 用法错误、3 加载失败、4 入口缺失或参数不对、5 运行时错误。

## 与自举的关系

`compiler/src` 的源码是 `.jde`；仓库自带的 `stage1.jbc` 由 `jadeer-vm` 执行，输入 `compiler/src/main.jde --emit-jbc ... --sema-root compiler/src` 后生成 `stage2.jbc`；对 `stage2.jbc` 重复同样的命令生成 `stage3.jbc`。两级镜像均为 585,048 字节、SHA-256 相同。完整流水线与限制见[自举编译器](/docs/selfhost-compiler/)。

公开仓库没有 Rust 源码、Rust 前端或 Rust 解释器；文中所有编译、链接、执行与校验步骤都发生在 Jadeer 自写前端 + C11 native VM 上。
