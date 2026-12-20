---
title: 路线图与限制
description: 公开 Jadeer 仓库的纯 native VM + 自举固定点现状、2026-12-21 验证基线、下一阶段语言可用性优先级与明确未实现的能力。
section: 工程与参考
order: 6
updated: 2026-12-21
---

这一页回答三个问题：**纯 native 的 Jadeer 公开版本今天做到哪一步？哪些能力可用？下一步往哪里走？**

## 一句话位置

**Jadeer 公开仓库是一套纯 native VM + 自举固定点发布，没有 Rust 实现。** 仓库只包含：用 Jadeer 自己编写的编译器源码（`compiler/src`）、C11 原生运行时与工具（`runtime-native`：`jadeer-vm` / `jadeer-jbc`）、三级自举镜像（`build/selfhost`）与 fixtures。2026-12-21 已验证：

- `stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`，`fixed_point: TRUE`。
- 编译、重新生成 stage2/stage3 与运行程序全程只用 `jadeer-vm` + `stage1.jbc` 种子，不需要 Rust / Cargo、Rust CLI 或 Rust 参考实现。
- 当前语言覆盖固定子集：类/单继承/枚举、String/Array 基础操作、模块项目链接、UTF-8/float、`std.fs` / `std.env.args` / `std.text` / `std.num` / `std.bytes`。

## 最新交付（2026-12-21）

| 方向 | 已交付（公开仓库实际内容） |
|---|---|
| 跨模块 HIR | `HirProject` / `HirModuleUnit` / `HirImportBinding`、`hir/project.jde`；跨模块符号解析与规范名 |
| 模块链接 | `hir/link.jde` 的 `ProjectLinker` / `link_project`；重定位 globals、functions/calls/constructors、classes/base classes、enums；保持初始化顺序与入口 `main` |
| 项目级编译 | `--emit-jbc <out> --sema-root <project-root>`，按 import 图一次编译整个项目并写出单个合并 `.jbc` |
| 自举固定点 | stage1 → stage2 → stage3 全部 585,048 B、SHA-256 相同；`build/selfhost/` 随仓库附带三级种子与 `fixpoint.txt` |
| 标准库 `std.bytes` | 自举前端与 native Host Builtins 同步实现 `concat(Array[Array[int]]) -> Array[int]`、`fnv1a64(Array[int]) -> int`（Host id 25/26） |
| 性能优化 | emitter 使用 `parts` + 一次 `bytes.concat` + 一次 `bytes.fnv1a64`；保留字符串/常量桶式哈希缓存 |
| nullable lowering 修复 | `owner: Symbol?` 在 `owner != null` 之后访问 `owner.type`，统一读路径、赋值目标与方法 receiver |
| 阶段 2 增量 | 字符串 `in` / `not in`、`range(stop)` / `range(start, stop)`、数组下标赋值；`std.fs` 字节 API 与 `std.bytes` 映射 |
| 无 Rust 依赖 | 不需要 Cargo/rustc；公开仓库没有 `runtime/` Rust 实现、Rust 测试或 Rust CLI |

## 公开仓库实际包含

```text
.
├── LICENSE                      MIT 许可证
├── README.md                    构建、运行、语言子集与限制
├── build/selfhost/              stage1.jbc / stage2.jbc / stage3.jbc / fixpoint.txt
├── compiler/
│   ├── src/                     Jadeer 自写编译器：lexer/ast/parser/sema/hir/bytecode
│   └── fixtures/                jbc_*.jde、sample.jde、neg_*.jde
└── runtime-native/              C11 运行时、VM、Host Builtins、jadeer-vm、jadeer-jbc、tests
```

没有 `docs/`、`docs-site/`、`scripts/`、`.github/`、`src/vscode/`、Rust `runtime/` 或 VS Code 工具包。这个文档站位于独立仓库 `DeerLuuu/jadeer-docs`。

## 当前语言能力边界

### 已支持（自举编译器可编译并由 native VM 运行）

- 值类型：`int`、`float`（IEEE 754 binary64）、`bool`、`String`、`void`；`T?` / `null`（可空值仅部分语义）。
- 运算符：算术、位运算、比较、短路逻辑、字符串 `in`/`not in`、条件表达式、复合赋值（局部/全局/字段）。
- 控制流与函数：`if/elif/else`、`while`、`for x in Array`、`break/continue/pass`、顶层函数、递归、顶层 `var/const`。
- 类与枚举：普通非泛型类、带初始值字段、实例方法、`self`、`_init`/`C.new(args)`、单继承、覆写动态分派；顶层 enum（显式/负值/别名）；类/枚举目标 `is`/`as`。
- 模块：点分导入、别名、相对导入、用户模块 `from mod import *`、`--sema-root` 整图链接。
- 内建与字符串：动态 `print`（String/int/bool/null，不接受 float）、`len(Array/String)`、`range(n)` / `range(a,b)`、UTF-8 标量 `len` 与索引、`+`、`starts_with`/`ends_with`。
- 标准库：`std.fs`（text/bytes 读写）、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat/fnv1a64`。

### 尚未实现 / 明确不在公开版本

- **泛型与抽象**：泛型（类与函数/方法）、`interface` / `implements` / `trait` / `abstract`、`static` 成员、类内 `const`、完整 `super`（含 `super._init`）。
- **错误处理与模式**：语言级 `try/except/finally`、`raise`、`match`、`with`。
- **函数高级形态**：默认参数、varargs、`out`、关键字实参、关键字/展开实参、闭包/自由变量捕获、`Callable`。
- **异步与并发**：`Task`、`await`/async、`signal`；底层有 JTask/await/yield，但 `jadeer-vm` 不驱动任务。
- **容器**：Dictionary、Set、Tuple 尚未纳入自举前端；`for` 只遍历 Array；`range` 只支持 1–2 个参数。
- **类与可空性**：字段必须声明时初始化；不能 `_init` 覆写继承构造器/`super._init`；派生字段不能遮蔽继承字段；`is`/`as` 只支持类与枚举；nullable 流敏感收窄/确定赋值未完成。
- **内建与标准库**：`print(float)`、`int()`/`float()`/`bool()`/`String()` 转换、`abs/min/max`、`assert` 尚不可用；没有 std.io/std.math/std.time/std.random/std.net/std.http/std.json/std.async/std.scene/std.ai。
- **工具与平台**：当前主要验证 Windows x64；没有 Rust CLI、包管理、正式 LSP、REPL、debugger、profiler 或随仓库发布的 VS Code 工具包。
- **编译器行为**：编译失败时退出码仍可能为 0，要检查 `JBC: wrote`；词法分析器需在仓库根目录加载 Unicode 标量表；自举前端会拒绝未实现的语法，不会误发射。

站内标题带“未实现”或“不在仓库范围”的页面只是规划/边界说明，不是可用功能。

## 质量基线（2026-12-21，纯 native / 自举）

| 类别 | 结果 |
|---|---|
| 自举固定点 | stage1/2/3 均 **585,048 B**；SHA-256 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixed_point: TRUE` |
| 自举 fixtures | 正例 **18 / 18** 通过（另含 `sample.jde`）；负例 **8 / 8** 拒绝且不写 `.jbc`；已有正例哈希保持 |
| 原生主 ctest | **17 / 17**（GC、值、BigInt、容器、对象、可调用、VM、异常、任务、挂起、平台层、语言语义、字节码格式、runner、jbc 工具、Host Builtins） |
| 原生独立套件 | `tests/independent` **65 / 65**；host-builtins **4 / 4**；vm-runner **5 / 5**；jbc-tool **5 / 5** |
| Host Builtins / GC 检查 | `test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks** |
| 原生工具与格式 | `jadeer-vm 0.2.0` / `jadeer-jbc 0.2.0`；`.jbc` v1/v2；核心 Host Builtins 26 项 / 34 slots |
| 纯 native 验证 | 以上验证全部来自 C11 构建/测试与自举固定点/fixtures；**公开仓库没有 Rust 测试项** |

这些数字来自 2026-12-21 项目总结与 native 阶段验证记录，不代表语言已经生产就绪。

## 下一阶段：语言可用性收口

优先级来自 2026-12-21 的下阶段建议，目标是把 Jadeer 从“能自举”推进到“能写真实的小项目”：

1. **容器类型**：Dictionary、Set、Tuple 的字面量、下标/成员访问、`len`、迭代、比较与打印、Sema 类型检查、HIR lowering 与 emitter 发射。
2. **基础标准库与转换**：`std.fs` 的 exists/is_dir/list_dir/mkdir/remove、`std.time`、`std.env` 环境变量、`std.io`；`int()`/`float()`/`bool()`/`String()`、`abs/min/max`、`print(float)`。
3. **错误处理与编译器反馈**：`try/except/finally`、`raise`；编译失败返回非 0；诊断带文件名、行列号、模块名与期望/实际类型。
4. **Sema 收窄与安全网**：nullable 流敏感收窄、确定赋值、`MissingReturn`、泛型基本检查与更完整类型诊断。
5. **工程化与开发体验**：统一的 `jadeer new/build/run/test` 入口（底层继续用 `jadeer-vm` 与 stage1 种子）；fixtures、ctest 与固定点回归的自动 CI；跨平台验证。
6. **之后再做的大特性**：泛型、interface/trait、static/const、默认参数/varargs/`out`、闭包、`match`、async/await/signal 等；它们会增加复杂度，排在上面的基础能力之后。

## 长期后置

- **AI 与场景**：没有 `@model`、`std.ai`、`LLM`、`Agent`、工具执行循环、模型 provider、`std.scene`、Node、帧循环、渲染、物理或输入系统。
- **网络与包生态**：没有 HTTP/TLS/socket/网络、JSON、数据库客户端、包管理或第三方库注册表。
- **原生运行时底层**：完整 signal/事件循环尚未与语言子集接通；`jadeer-vm` 当前不驱动任务，含 `await`/`yield` 的镜像会以 `bad-state` 失败；没有线程/真并行、抢占、定时器、超时、任务组或用户取消 API。
- **平台**：POSIX、Linux、macOS、WASM、Android/Termux 与移动端本地运行尚未系统性验证。

## 适合现在尝试

- 在没有 Rust 工具链的 Windows x64 环境，用公开仓库自带的 `stage1.jbc` + native `jadeer-vm` 编译/运行当前子集内的本地 CLI、文本与字节处理程序。
- 研究自举编译器、跨模块 HIR/链接器、`.jbc` v2、GC 与 Host Builtins。
- 参与容器、基础标准库、错误反馈、Sema 和 CLI/CI 的下一阶段建设。

不适合生产级长期服务、联网后端、完整游戏/UI、真实 AI Agent 或性能敏感系统。详见[快速开始](/docs/getting-started/)、[语言概览](/docs/language-overview/)、[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)。
