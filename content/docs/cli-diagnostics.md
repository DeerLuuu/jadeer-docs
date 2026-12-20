---
title: CLI 与诊断
description: 查阅 jadeer check/run、自举前端与原生 VM 工具的命令、退出码、诊断格式与最新质量门。
section: 工程与参考
order: 1
updated: 2026-12-21
---

`jadeer` 是 Rust 参考实现提供的命令行入口，面向语言使用者做两件事：静态检查一个源根，或检查后运行其中的 `main()`。自举前端与原生工具链另外通过 `jadeer run compiler/src -- ...`、`jadeer-vm` 与 `jadeer-jbc` 使用，下面也会给出入口。

## 命令与退出码

```text
jadeer check <source-root>
jadeer run <source-root> [-- ARG...]
```

| 命令 | 行为 | 标准输出 |
|---|---|---|
| `jadeer check <source-root>` | 只分析源码，不执行 | 成功时无输出；错误诊断写到 stderr |
| `jadeer run <source-root> [-- ARG...]` | 分析、lower、validate，再执行 `main()` | 程序的 `print` 输出；诊断写到 stderr |

`<source-root>` 通常是一个包含 `.jde` 源文件的目录。`--` 之后的所有参数都属于被执行的程序，由 `std.env.args()` 读取；它们不再参与 CLI 解析。

| 退出码 | 含义 |
|---|---|
| `0` | 检查或运行成功 |
| `1` | 静态分析或运行期失败 |
| `2` | CLI 用法错误（例如缺少源根、未知子命令） |

## 构建与调用

从仓库根目录构建：

```powershell
cargo build --manifest-path runtime/Cargo.toml -p jadeer-cli
```

生成的调试可执行文件位于 `runtime\target\debug\jadeer.exe`。也可以不显式提到可执行文件，用 Cargo 运行：

```powershell
cargo run --manifest-path runtime/Cargo.toml -p jadeer-cli -- check .\hello-jadeer
cargo run --manifest-path runtime/Cargo.toml -p jadeer-cli -- run .\hello-jadeer -- alpha beta
```

由于 Cargo 会把 `--` 之前的参数交给自己、之后的参数交给 `jadeer`，所以要传入程序参数时需要**两个 `--`**。

## 自举编译器与原生工具入口

自举编译器源码位于 `compiler/src/`，冷启动时可由 Rust CLI 驱动；已有可信 `stage1.jbc` 时可直接用 `jadeer-vm` 驱动，无需 Rust。最简单的端到端尝试：

```powershell
.\runtime\target\debug\jadeer.exe check .\compiler\src
.\runtime\target\debug\jadeer.exe run .\compiler\src -- .\compiler\fixtures\jbc_smoke.jde --emit-jbc C:\temp\jadeer_smoke.jbc
.\runtime-native\out\build\x64-Debug\jadeer-jbc.exe validate C:\temp\jadeer_smoke.jbc
.\runtime-native\out\build\x64-Debug\jadeer-vm.exe C:\temp\jadeer_smoke.jbc
```

最后一条应输出 `add ok`；`jadeer-jbc validate` 输出 `valid <path>`。自举编译器驱动的选项：

```text
jadeer run compiler/src -- <file.jde> [--sema|--hir|--emit-jbc <out.jbc>] [--sema-root <project-root>]
```

`--sema` / `--hir` 用于查看自举编译器的语义与 HIR dump；`--emit-jbc` 发射 `.jbc` v2；`--sema-root` 让编译器按项目根及 import 图 lower + link 并发射合并镜像。项目模式编译自身：

```powershell
.\runtime\target\debug\jadeer.exe run .\compiler\src -- .\compiler\src\main.jde --emit-jbc C:\temp\jadeer_stage1.jbc --sema-root .\compiler\src
```

自举编译器已达成 `stage1 == stage2 == stage3` 固定点（585,048 字节，SHA-256 均为 `d8222570…f1c3`），但只覆盖固定语言子集，不能编译所有 Stage 8 语言特性。**它编译失败时可能仍保持退出码 0**，仅在 stdout 输出 `JBC: errors` / `JBC: skipped`；自动化必须检查 `JBC: wrote` 与输出文件是否存在且非空。输出诊断的细节与 Rust oracle 仍在逐步对齐，遇到差异时以 `compiler/src` 实际行为、`scripts/README.md` 与最新报告为准。

自举驱动脚本（仓库根目录）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -Jadeer runtime\target\release\jadeer.exe
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -Stage1Jbc build\selfhost\stage1.jbc
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -StopAfter Compare
```

第一条完整运行 stage1→stage2→stage3 并比较；第二条复用已有 stage1，不再调用 Rust；第三条只比较 `build\selfhost\stage2.jbc` 与 `stage3.jbc`。更多参数（`-StopAfter Stage1/Stage2`、`-Stage0Jbc`、`-OutDir`、`-VmMaxSteps` 等）见 `scripts/README.md`。

原生工具独立使用（需要先构建 `runtime-native`，工具位于 `runtime-native\out\build\x64-Debug\`）：

```text
jadeer-vm <module.jbc> [--entry <name>] [--max-steps <n|unlimited>] [--max-depth <n|unlimited>] [--max-stack-slots <n|unlimited>] [--no-builtins] [-- <args>...]
jadeer-jbc <info|validate|dump> <module.jbc> [options]
```

- `jadeer-vm` 退出码：0 成功、1 未捕获异常、2 用法错误、3 加载失败（含缺失 builtin）、4 入口缺失/arity 非 0、5 运行时错误；默认注入 26 项核心 Host Builtins。
- `jadeer-jbc` 绝不执行字节码；`validate` 合法 exit 0、镜像非法 exit 4、版本/加载错误 exit 3。完整选项与 `dump` 限制见[原生运行时](/docs/native-runtime/)。

本站 `npm run verify:toolchain` 已实际验证：`jadeer check compiler/src` exit 0，`jbc_smoke`、`jbc_class_inherit` 与 `jbc_phase2_float_rounding` 经“自举发射 → `jadeer-jbc validate` → `jadeer-vm`”后分别输出 `add ok`、`inherit ok`、`float rounding ok`。

## 诊断格式

静态诊断的基本形状：

```text
path:line:col: CATEGORY[CODE]: message
    source line
    ^^^^^
```

分类共四种：

- `parse`：词法/语法层问题；
- `semantic`：名称、类型、可空性、确定赋值、泛型、trait/interface、协程/信号、注解等静态规则；
- `lower`：AST → HIR 降低阶段的问题（正常情况下前层应已拦截）；
- `runtime`：运行期错误或未捕获异常。

一个错误可能伴随多条诊断。先处理最靠前、最根本的一条，通常比逐条消除表面错误更有效。

## 常见静态诊断速查

| 诊断码（示例） | 常见原因 | 处理建议 |
|---|---|---|
| `UnknownName` / `UndefinedName` | 名称未声明或未导入 | 检查拼写与 `from ... import ...`；注意名称在模块间不会自动可见 |
| `UnknownType` | 类型名不存在，或把 trait 当作类型、使用尚未实现的 `Object`/`LLM` | 检查类型名与[当前能力边界](/docs/roadmap/) |
| `TypeMismatch` | 赋值、传参或返回类型不兼容 | 查看两边静态类型；不要把 `int` 与 `float` 隐式混用 |
| `NullableAccess` | 在未收窄的可空值上访问成员、调用或运算 | 用 `if x != null:`、早退或 `is` 收窄；字段/下标不会持续收窄 |
| DA 类诊断（如读取未赋值变量） | 某条路径上局部变量尚未确定赋值 | 在声明处初始化，或保证所有到达路径都已赋值 |
| `AnyNotAllowed` | 公开 API 签名或字段使用了 `any` | 改用具体类型/泛型/interface；`any` 限于局部或 `_` 私有边界 |
| `TypeArgumentCount` | 泛型调用省略或给错类型实参数量 | 显式写出全部类型实参，例如 `identity[int](5)` |
| `OverrideSignatureMismatch` 等 | 覆写/实现的方法参数或返回类型不兼容 | 对齐参数名、种类、默认值存在性与返回协变规则 |
| `UnimplementedAbstractMethod` | 具体类未实现继承链上的抽象方法 | 在具体类中补全实现，或把类也声明为 `abstract` |
| `InterfaceNotSatisfied` / `InterfaceImplementationMismatch` | 类缺少接口要求的方法/字段，或签名不匹配 | 补全公开实例方法/字段，或使用显式实现 `func I.f()` |
| `TraitMemberConflict` | 两个 trait 提供同名冲突成员 | 在使用类中声明自己的兼容成员，或调整 trait 组合 |
| `TaskDiscarded` | 协程调用得到的 `Task[T]` 被当作普通语句丢弃 | `await`、存入变量，或用 `std.async.spawn[T](...)` 显式后台执行 |
| `InvalidAwaitPlacement` / `InvalidAwaitTarget` | `await` 出现在 `_init`/字段初始化器等位置，或目标不是 Task/signal | 把 `await` 移入普通函数/方法体，并等待正确类型的值 |
| `OverrideCoroutineMismatch` | 覆写方法/接口实现的协程性与契约不一致 | 调整抽象/接口声明或实现，使两者同为同步或同为协程 |
| `CoroutineOutParameter` | 带 `await` 的协程声明了 `out` 参数 | 去掉 `out`，或把协程拆成同步部分 |
| `SignalHandlerMismatch` | signal handler 的参数/返回类型不符 | handler 参数类型完全一致、无 `out`、返回 `void` |
| `InvalidSignalUse` | 把 signal 当普通值使用 | 只在接收者上做 `emit/connect/disconnect/is_connected/await` |
| `InvalidCallableTarget` | 对抽象方法、`_init`、`new`、显式实现或内建函数取 `Callable` | 改用可引用的模块函数、实例/静态方法 |
| `InvalidOutArgument` | 对动态 `Callable` 或 `any` 调用传入 `out` | 改成静态可解析的调用，或改用返回值 |
| `InvalidPromptTemplate` / `InvalidPromptExpression` | `prompt` 不是单个字符串字面量，或插值非法/为 `void`、`Task` | 使用静态字面量，插值只引用当前作用域可格式化的表达式 |
| `DocParamMismatch` | 文档注释的 `@param` 名称与签名不一致 | 修正 `@param` 名称或函数参数名 |
| `InvalidToolSignature` | `@tool` 签名含禁用形式或不可映射类型 | 去掉 varargs/kwargs/`any`/`out`/类型参数；使用基础标量、枚举、可空与容器 |
| `InvalidAnnotationTarget` / `AnnotationConflict` | 注解用错目标或互相冲突 | `@export` 只用于有初始化器的实例字段；同一字段不要叠加冲突注解 |

## 常见运行期错误

静态分析通过不代表运行一定成功。以下问题会在运行期抛出可捕获异常：

| 异常 | 典型场景 |
|---|---|
| `IndexError` | 数组越界或负索引 |
| `KeyError` | 读取 Dictionary 中不存在的键 |
| `ZeroDivisionError` | 整数除零/模零 |
| `TypeError` | 动态 `Callable`/`any` 调用的参数不匹配、`as T` 转换失败、运行期协议不满足等 |
| `ValueError` | 值相关的可恢复错误 |
| `AssertionError` | `assert` 条件失败 |
| `OSError` 家族 | 文件 I/O 失败、编码/路径问题等 |

未被捕获的异常会让 CLI 以退出码 `1` 报告，并显示为 `UncaughtException` 形式；宿主/解释器限制（如 `StepLimitExceeded`）不属于普通用户异常，不能靠 `except` 继续执行。

## 调试流程建议

1. 先单独运行 `jadeer check <root>`，修完所有静态诊断。
2. 若运行期失败，用 `try / except` 捕获可恢复错误，或在关键路径使用 `assert`。
3. 对可空值使用早退收窄，对 `any` 使用 `is` 收窄后再访问成员；不要依赖运行期猜测。
4. 协程死锁或被丢弃的 Task 会表现为静态诊断或步数上限；确认每个 `await sig` 都在 `emit` 之前登记。
5. 不要用 `examples/hello.jde` 排查当前语言能力；它包含后置语法。

## 提交前的质量门

项目阶段收尾要求以下三条命令均以 `exit 0` 结束：

```powershell
cargo test --manifest-path runtime/Cargo.toml
cargo fmt --all --manifest-path runtime/Cargo.toml -- --check
cargo clippy --manifest-path runtime/Cargo.toml --all-targets -- -D warnings
```

2026-12-21 项目总结记录：Rust 参考实现 **2,987 passed**（183 个 test binaries；`std_bytes` 14/14、`std_text_num` 9/9、`fs_bytes` 3/3）；原生主 ctest **17 / 17**，独立套件 **65 / 65**，工具与宿主套件 5/5 + 5/5 + 4/4；自举编译器 **18/18 正例、8/8 负例**，固定点 **TRUE**（stage1/2/3 均 585,048 B）。各套件命令分别见[原生运行时](/docs/native-runtime/)、[自举编译器](/docs/selfhost-compiler/)与 [VS Code 工具包](/docs/vscode-toolkit/)。

## 下一步

- 想理解 Rust 参考实现的执行器与数据流：[运行时架构](/docs/runtime/)。
- 想了解自举固定点、fixtures 与后续优先级：[自举编译器](/docs/selfhost-compiler/)。
- 想查看 `jadeer-vm` / `jadeer-jbc` 与 Host Builtins：[原生运行时](/docs/native-runtime/)。
