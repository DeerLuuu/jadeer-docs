---
title: 路线图与限制
description: Jadeer 当前能做什么、还不能做什么，以及接下来的开发方向。
section: 工程与参考
order: 7
updated: 2027-01-02
---

本页是 Jadeer 当前能力、已知限制与后续方向的索引。每个领域的具体用法与完整边界见对应页面；这里给出一张可以逐项查阅的总表。

## 当前支持

| 领域 | 当前支持 | 详见 |
|---|---|---|
| 基础类型与可空安全 | `int`、`float`、`bool`、`String`、`void`、`any`、可空类型 `T?`；`null` 字面量；局部变量与参数的流敏感空值收窄；`if v is T:` 的类型收窄 | [函数与可空安全](/docs/functions-null-safety/) |
| 容器与 Range | `Array[T]`、`Dictionary[K, V]`、`Set[T]`、`Tuple[...]`、`Range`（不可变整数区间）；容器与字符串的常用方法；`for` 可遍历 `Array`、`Dictionary`（键）、`Set`、`String`（Unicode 标量）与 `Range` | [类型与容器](/docs/types-collections/) |
| 运算符与控制流 | 算术、比较、逻辑、位运算、成员测试、条件表达式；`if`/`elif`/`else`、`while`、`for`、`break`、`continue`、`pass`；缺失返回值与局部确定赋值检查 | [基础语法](/docs/syntax-basics/) |
| 函数 | 顶层函数、递归、显式参数与返回类型；默认参数、关键字实参、`*args`/`**kwargs`、`out` 参数、`*`/`**` 实参展开 | [函数与可空安全](/docs/functions-null-safety/)、[调用语法](/docs/call-syntax/) |
| 函数值、lambda 与闭包 | `Callable`/`Callable?`；顶层函数、静态方法与绑定方法引用；lambda；闭包捕获（共享 cell、晚绑定、`for` 每轮新建 cell）；`Callable` 动态调用；`is Callable`、`as Callable`、`Callable ==` 与打印 | [函数值、lambda 与闭包](/docs/closures/) |
| 类与抽象类型 | 类、`_init` 构造器、单继承、方法覆写与动态分派、`super`；静态成员与类常量；枚举；`abstract class`、块式 `trait` 与多条 `uses` 组合/成员复制、`interface`/`extends`/`implements`、显式实现、属性要求 | [类与继承](/docs/classes/)、[泛型与抽象类型](/docs/generics-abstractions/) |
| 泛型 | 泛型类、泛型函数、泛型方法、类型参数与上界；显式类型实参；泛型继承与重写；类型擦除 | [泛型与抽象类型](/docs/generics-abstractions/) |
| 异常处理 | `try`/`except`/`else`/`finally`、`raise`、`raise ... from ...`、裸重抛；19 个内置异常类；消息-only 的用户异常类；异常可打印、赋值、`==`、`is`、`as` 并带只读 `.message` | [异常处理](/docs/exceptions/) |
| 模式匹配 | 语句形式的 `match`/`case`；字面量、通配 `_`、捕获、枚举成员、OR、`as`、数组 `*rest`、固定 Tuple、映射 `**rest`、类字段、接口零字段 `I()` 等模式；守卫、穷尽性与不可达检查 | [模式匹配](/docs/match-case/) |
| 上下文管理 | 语句形式的 `with` 与 `_enter`/`_exit` 协议；多管理器按逆序退出；异常抑制、替换与进入失败清理；`return`/`break`/`continue` 清理；别名只读 | [上下文管理 with](/docs/with/) |
| signal（同步） | 类、抽象类、trait、interface 内的 `signal` 声明；`emit`、`connect`、`disconnect`、`is_connected`；顶层/静态函数、绑定方法、lambda 与不透明 `Callable` handler；继承、trait 复制、接口要求、泛型替换与跨模块；同步发射、连接快照与重入 | [signal 信号](/docs/signal/) |
| 模块与项目 | `from ... import ...`、别名导入、通配符导入、相对导入；`--sema-root` 项目模式或自动发现的 `jadeer.json` 清单；多文件链接为一个 `.jbc` 镜像 | [项目结构](/docs/project-structure/) |
| 内建函数与标准库 | `print`、`len`、`range`、`assert` 与转换/数学内建；`std.fs`、`std.env`、`std.io`、`std.time`、`std.text`、`std.num`、`std.bytes`、`std.json`、`std.path`、`std.process`（同步 `run`/`run_bytes`）、`std.log`、`std.random`、`std.async`（见下） | [标准库](/docs/stdlib/) |
| 工具链 | `jadeer new`/`init`/`build`/`run`/`check`；`jadeer-vm`、`jadeer-jbc`；结构化诊断（`schemaVersion` 1）；退出码与 `--diagnostics-json` | [工具与诊断](/docs/cli-diagnostics/)、[项目命令](/docs/project-commands/) |
| 编辑器支持 | 仓库根的 `jadeer-language` VS Code 扩展（**0.11.0**）：TextMate 高亮、snippets、本地安全格式化；**默认启用的最小 LSP**（内置零依赖 Node.js 服务器 + 客户端，不用 `vscode-languageclient`）：补全、hover、单文件跳转定义、文档符号、折叠、来自 native `jadeer check --json` 的诊断（精准 UTF-16 range、脏缓冲影子工作区、不写用户树） | [VS Code 工具包与最小 LSP](/docs/vscode-lsp/) |
| 异步 | 单线程协作式事件循环：协程（函数体含 `await`）、`Task[T]`、`await`、`spawn[T]`、`sleep`（虚拟时钟）、`yield_now`；抽象方法与接口方法可用 `async` 声明协程契约 | [异步：Task、await 与事件循环](/docs/async/) |
| 扩展与可选库 | 原生扩展机制：`jadeer-extension.json` 清单把一个 DLL 的函数登记为 `std.<模块>`；CLI 命令扩展把 `jadeer <name>` 注册进统一命令；可选库 `jadeer.godot`（接入 Godot）、`jadeer-collections`、`jadeer-ecs`、`jadeer-pathfinding`、`jadeer-navigation`、`jadeer-state-manager`、`jadeer-blackboard`，以及本地检索应用 `jadeer-rag` | [扩展与可选库](/docs/extensions/)、[CLI 命令扩展](/docs/cli-extensions/)、[jadeer-rag](/docs/jadeer-rag/) |

标准库的当前导出：

| 模块 | 可导入的函数 |
|---|---|
| `std.fs` | `read_text`、`write_text`、`read_bytes`、`write_bytes`、`list_dir`、`exists`、`is_dir`、`is_file`、`mkdir`、`remove`、`rename`、`temp_dir`、`temp_file`、`temp_directory`、`walk`、`copy_file`、`copy_tree` |
| `std.env` | `args`、`get`、`has`、`get_or` |
| `std.io` | `read_line`、`read_all`、`read_all_bytes`、`write`、`write_line`、`write_err`、`write_err_line`、`write_bytes`、`write_err_bytes`、`flush`、`flush_err` |
| `std.time` | `unix_ms`、`monotonic_ms` |
| `std.text` | `utf8_bytes` |
| `std.num` | `float_bits` |
| `std.bytes` | `concat`、`fnv1a64` |
| `std.json` | `parse`、`is_valid`、`stringify`、`stringify_pretty`、`kind`、`is_null`、`as_bool`、`as_int`、`as_float`、`as_string`、`as_array`、`as_object` |
| `std.path` | `join`、`normalize`、`basename`、`dirname`、`extname`、`stem`、`is_absolute`、`relative`、`separator` |
| `std.process` | `run`、`run_bytes`（仅同步；无 shell） |
| `std.log` | `default_logger`、`create`、`set_level`、`log`、`trace`、`debug`、`info`、`warn`、`error`、`close` |
| `std.random` | `seed`、`randomize`、`next_u64`、`next_int`、`next_range`、`next_float`、`next_bool`、`choice`、`shuffle` |
| `std.async` | `spawn`、`sleep`、`yield_now` |

各项的详细用法见左侧的[语言指南](/docs/language-overview/)与[教程系列](/docs/tutorial-wordcount/)。

## 尚未支持的语言特性

以下能力目前无法使用；写出相应语法通常会在解析、语义分析或发射阶段得到诊断，程序不会生成镜像。

| 特性 | 当前边界 |
|---|---|
| 异步的扩展能力 | 没有真实的定时器与异步 I/O、任务取消、超时、任务组（`gather` / `join`）、`await sig`、协程 signal handler、变参协程或 lambda 内的 `await`；`sleep` 只推进虚拟时钟，阻塞调用会卡住整个事件循环 |
| 函数签名类型 | 没有 `func(...) -> ...` 这样的函数签名类型；`Callable` 不携带签名、不能参数化。lambda 不能带默认参数、`*args`/`**kwargs`、`out`、自有类型参数或 `async`，体内也不能有 `await` |
| 更丰富的用户异常类 | 用户异常类只支持消息-only 的规范形状，不能添加字段、其它方法、静态成员、常量或泛型组合 |
| 泛型与抽象类型的扩展 | 不支持类型实参推断、默认类型实参、多上界、变型、高阶泛型、类型别名或 `Object` 根类型；trait 不能带类型参数、`extends`、`_init` 或抽象方法；interface 不能带默认方法体、静态/常量成员或自有类型参数的接口方法 |
| 模式匹配的扩展 | `match` 不能作表达式；没有位置类模式、常量模式、范围模式、负数字面量模式、非字符串字典键模式或单行臂体；别名值枚举的成员模式、泛型类的类模式头也不支持 |
| 异步相关的异常与资源管理 | 没有 `CancelledError` 之类的异步异常；没有异步/协程 `with` 上下文管理器或生成器协议 |
| 网络与系统互操作 | 没有 socket/HTTP、FFI、环境变量写入、线程或真正的并行执行；`std.process` 只能同步地启动一个子进程并等它结束（没有后台进程或进程间管道）；异步是单线程协作式的，不提供并行 |

## 尚未支持的工程能力

| 能力 | 当前情况 |
|---|---|
| `jadeer test` | 没有内置测试子命令；可以用 `jadeer run` 运行测试程序，或用 `check` 检查静态诊断 |
| 包管理 | 有离线的 vendored 包管理：`jadeer deps` 解析 `vendor/<name>/` 下的本地包，校验版本并生成 `jadeer.lock.json` 与 `.jadeer/modules.json`；没有远程仓库、git 或 registry 形式的依赖源，也不联网。见[包管理](/docs/package-management/) |
| 完整 LSP 与调试器 | **最小 LSP** 已随 VS Code 扩展 0.11.0 交付（默认启用：补全/hover/单文件跳转/符号/折叠/诊断；见 [VS Code 工具包与最小 LSP](/docs/vscode-lsp/)）；跨文件/工作区符号、references、rename、codeAction、semanticTokens、LSP formatting、pull diagnostics 与调试器尚未提供 |
| REPL、watch、独立格式化命令 | 统一 `jadeer` 没有这些子命令；VS Code 扩展内有轻量格式化功能 |
| 其它平台 | 当前主要在 Windows x64 上验证；Linux 与 macOS 尚未作为正式支持平台 |
| 持续集成 | 文档站有自动构建与发布流程；编译器的回归套件仍以本地 `ctest`、fixtures 与固定点验证脚本为主 |

## 使用上的限制

### 容器、Range 与遍历

| 限制 | 说明 |
|---|---|
| `Tuple` 不可修改 | 不能给元组元素赋值 |
| `Tuple` 下标必须是常量 | 不能用运行期变量作下标 |
| `Tuple` 不能遍历 | `for` 不能用于元组；`for x in t` 会得到包含 `TupleIteration` 的诊断码 `UnsupportedSemanticFeature(TupleIteration)` |
| `Tuple` 不能作键或集合元素 | `Tuple` 作 `Dictionary` 的键或放进 `Set` 时会在发射阶段报 `EmitError` |
| 可哈希的键与元素 | 字典键与集合元素当前应只使用 `int`、`float`（不能是 `NaN`）、`bool` 与 `String`；`Array`、`Dictionary`、`Set`、`Range`、可空类型、`Callable` 等会被静态检查拒绝（`UnhashableDictionaryKey` / `UnhashableSetElement`）。类、接口、枚举值作键或集合元素时静态检查会通过，但运行期以 `unhashable` 失败（退出码 5） |
| `Set` 没有下标 | 只能遍历或做成员测试 |
| `for` 的遍历对象 | 可以遍历 `Array`、`Dictionary`（迭代键）、`Set`、`String`（按 Unicode 标量）与 `Range`；不能遍历 `Tuple` |
| `const` 不能是容器 | `Array`、`Dictionary`、`Set` 只能声明为 `var`（元组内也不能含容器） |
| `range(...)` 与 `Range(...)` | 小写 `range(...)` 仍物化为 `Array[int]`；需要惰性区间和 O(1) 额外内存时使用 `Range(...)`；`Range` 的步长不能为 0 |

### 可空类型与类型测试

| 情况 | 说明 |
|---|---|
| 流敏感收窄 | `if v != null:`、`if v == null: return`、`elif`/`else`、`and`/`or`/`not (...)`、`while v != null:` 条件内，局部变量或参数 `v` 收窄为非空类型；`if x is T:` 为真时也有类型收窄 |
| 收窄何时失效 | 对 `v` 赋值或复合赋值后收窄复位；分支汇合时任一分支没有的事实会丢弃；循环退出后按声明类型。条件表达式不触发收窄 |
| 不能收窄的对象 | 字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部、模块级变量 |
| 不存在的写法 | `is null` / `is not null` 不是合法语法；`if v != null:` 是空值判断的正确写法 |
| 类型测试的目标 | `is` 支持类、枚举、接口、`Callable` 与异常类；`as` 支持标量 `int`/`float`/`bool`/`String`、类、枚举、接口与 `Callable`/`Callable?`。带 `?` 的 `is` 目标（如 `x is Callable?`）仍会报 `InvalidTypeTest` |
| 仍会报错 | 未收窄的可空值不能参与算术、取下标或调用方法；`== null`/`!= null` 以外的直接使用会被拒绝 |

:::note 关键字实参只对用户函数有效
调用自己定义的函数时可以写参数名，顺序可以任意；`std.*` 标准库函数与内建函数只接受位置实参。给标准库函数写参数名会得到 `UnknownKeywordArgument`。详见[调用语法增强](/docs/call-syntax/)。
:::

### 调用语法

- 默认参数的值必须是默认常量表达式：字面量、模块/导入常量、枚举成员、常量一元/二元运算或上述值构成的容器字面量；不能调用函数、引用变量、前序参数或 `self`，也不能写条件表达式。
- 关键字实参只用于用户函数；`out` 实参必须是可写左值且类型精确相同，被调函数的每条正常返回路径都要给它赋值；`out` 写回按形参声明顺序进行，被调函数异常时不写回。`out` 不用于内建函数或动态 Callable 调用；接口属性也不能作 `out` 目标。
- 当前可用的动态调用是 `Callable` 动态调用：只接受纯位置实参，目标仅限普通必填位置形参，运行期只检查参数个数。`Callable` 不携带签名。
- **`any` 上不能动态调用函数或方法**：把函数存进 `any` 后写 `f(3)`，或把实例存进 `any` 后写 `a.m(5)`，即使只传位置实参也会在发射阶段报 `EmitError`、无法生成镜像。需要动态调用时请使用 `Callable`，否则直接调用具名函数或方法。
- `Callable` 不可哈希（不能作字典键或 `Set` 元素），不能直接用于条件或 `const` 初始化，不能 `raise`，也不能作类模式头；`x is Callable?` 报 `InvalidTypeTest`。
- 含 spread 的调用在运行期绑定失败（未知键、重复键、缺参、多余位置实参等）时抛出可捕获的 `TypeError`。`*args` 的动态长度物化使用 `JO_TUPLE_FROM_ARRAY` 指令。

### 类与继承

| 限制 | 说明 |
|---|---|
| 单继承 | 一个类只能有一个父类 |
| 字段必须有初始值 | 字段声明不能只写类型、稍后再赋值 |
| 不能遮蔽父类字段 | 子类字段不能与基类字段同名 |
| 子类 `_init` 与 `super._init` | 子类可以定义 `_init`；若祖先链有 `_init`，子类 `_init` 必须至少调用一次 `super._init(...)`；重复调用报 `DuplicateSuperInit` |
| `super` 的形态 | 只能是 `super.method(...)` / `super._init(...)` 调用；不能取属性、不能作为值、不能访问静态成员、不能在静态上下文使用 |
| 静态成员与类常量 | 静态存储属于声明类；不能经实例或 `self` 访问；静态方法不参与虚分派。类常量要求编译期常量初始化器，不能写，前向引用与环在语义分析被拒绝 |

### 泛型与抽象类型

- **类型实参必须显式写出**，不做推断；`id(5)`、`Box.new()`、省略或多余的实参报 `TypeArgumentCount`。每个类型参数至多一个上界；不支持多上界、默认类型实参、变型、高阶泛型或 `Object` 根类型。
- 类型参数不能作 `is`/`as` 的目标（`is T` 报 `InvalidTypeTest`）或值（`T.new()` 报 `InvalidTypeParamUse`）；`main`、`_init` 与接口方法不能有自有类型参数；静态成员不能使用类级类型参数。
- trait 只有块式 `trait Name:`；不能有类型参数、`extends`、`_init`、抽象方法或 `enum` 成员。两个 trait 的同名成员冲突报 `TraitMemberConflict`；trait 字段与基类字段同名同型时，继承字段胜出、trait 字段被跳过，当前版本不为此产生诊断。`is TraitName` 只看实际类或任一基类**直接 `uses`** 的 trait，**不沿 trait 自己的 `uses` 传递**。
- interface 没有默认方法体，不能有 `static`/`const`/`enum` 成员；接口方法不能有自有类型参数；属性要求名不能以 `_` 开头；接口不能 `.new()`。无体的接口方法可以写 `async`，表示实现它的方法必须是协程（实现不是协程报 `OverrideCoroutineMismatch`）。接口的 `signal` 要求是允许的，实现类必须同名且参数逐位相同。
- 泛型被擦除：`Box[int]` 与 `Box[String]` 共用同一个运行期类记录；`is`/`as` 只检查原始类。类型测试目标带实参时，源值必须是 `any`，否则报 `InvalidTypeTest`。

### 模式匹配（v1 边界）

- `match` 是语句，不是表达式；每个 `case` 臂必须换行缩进，`case` 之间至少有一个臂。单标识符、类型名、枚举名与常量名在模式位置都是捕获名；类型测试要写 `P()`。没有常量模式、范围模式、负数字面量模式或位置类模式。
- 穷尽性：无守卫的 `_`、capture、`_ as name`（或包含这些分支的 OR）可以兜底；枚举主体可以靠覆盖全部枚举成员达到穷尽（可空枚举还要无守卫的 `null`）；`bool` 的两个值不自动构成穷尽，仍需 `_`；守卫臂不参与穷尽性。对 `Dictionary[String, V]`，`case {}:` 可以独立使 `match` 穷尽；对 `Array[int]`，`case [*rest]:` 不能（报 `MatchNotExhaustive`）。
- 不可达检查只覆盖两类：无守卫不可反驳臂之后的所有臂，以及被此前无守卫臂的顶层枚举成员覆盖的枚举成员臂；重复字面量臂不会报不可达。绑定仅在该臂的守卫与臂体可见，可遮蔽外层，同名重复报错；绑定只读，`_` 不能作 `as` 或 rest 名。
- 类模式头可以是抽象类与用户异常类，不能是内置异常类或泛型类；trait 只能在守卫里用 `is T` 测试；接口只有零字段 `I()` 模式；nullable 枚举、类与字面量模式按当前规则解包一层 `T?`。完整表见[模式匹配](/docs/match-case/)。

### 上下文管理 `with`（v1 边界）

- `with` 是语句；语法是 `with <expr> [as name] (, <expr> [as name])*:` 加换行缩进的代码块。没有单行代码块、尾逗号、别名类型标注、`with ... else`；`with (a, b):` 是元组表达式，不是两个管理器。
- 协议只认实例方法 `_enter() -> T`（零显式参数，返回类型任意；若使用 `as`，返回类型不能是 `void`）与 `_exit(error: BaseException?) -> bool`（恰好一个普通 `BaseException?` 参数，返回 `bool`）；`__enter__`/`__exit__` 不算。查找沿继承链，支持虚分派、trait 复制成员、抽象类与泛型实例、有界类型参数，以及经流收窄的非空 nullable/`any`。
- 静态类型不是用户类时（接口、未收窄 nullable、无界类型参数、标量、容器、枚举、内建异常类、`void`）报 `InvalidContextManager`；用户异常类没有钩子时会报 `InvalidEnterHook` 或 `InvalidExitHook`。`any` 类型的动态管理器在语义分析阶段会被拒绝。
- 多个管理器按从左到右进入、从右到左退出。异常路径中 `_exit(error)` 返回 `true` 表示抑制；`_exit` 抛出异常会替换当前异常并复位抑制；进入失败时，失败条目自己不调用 `_exit`，已经进入的前缀按逆序收到该异常。正常退出、`return`、`break`、`continue` 的 `_exit(null)` 返回值无效。
- 别名类型等于 `_enter` 的返回类型，作用域限于该 `with` 的代码块，可遮蔽外层且只读（赋值、复合赋值或用它作 `out` 实参报 `AssignToConst`）；`as _` 报 `ReservedName`。块内新收窄不流出；可落空的非 `void` 函数仍会报 `MissingReturn`。

### 异常处理

| 限制 | 说明 |
|---|---|
| 没有裸 `except:` | 必须写 `except BaseException:` 或具体异常类型；`except Exception:` 只捕获 `Exception` 的后代 |
| 用户异常类的形状 | 只支持只带消息的规范形状：类体中恰好一个可选 `_init(message: String) -> void`，函数体恰好一条 `super._init(message)`；额外字段、其它方法、静态成员、常量或泛型/抽象组合会产生 `UnsupportedExceptionClass` |
| `raise` 的操作数 | 只能抛出异常类的实例；`raise BaseException.new(...)`、可空异常或 `any` 报 `InvalidRaiseOperand`；直接把类型名当值用（如 `raise BaseException`）报 `TypeNameValue` |
| 异常值可以做什么 | 可以打印（`ValueError: boom`）、赋值、比较 `==`/`!=`、作 `is`/`as` 操作数与作为 `match` 的异常类模式；常用只读属性是 `.message` |
| 可捕获与不可捕获 | `assert(false, msg)` 的 `AssertionError`、`Range(..., 0)` 的 `ValueError` 以及宿主函数/扩展失败抛出的 `Host*` 异常（`HostBadArg`、`HostRange`、`HostBadState` 等，基类 `HostError`）都可被 `except` 捕获，且 `finally` 会执行。数组下标越界、字典缺键、整数除以零等**虚拟机错误**不可捕获且不执行 `finally`（退出码 5）。未捕获的宿主异常退出码为 1，stderr 以 `Uncaught Host<类别>` 开头 |
| cause 与位置 | `raise X from C` 生成带 cause 的新异常；不带 `from` 的 `raise e` 保留 `e` 原有的 cause；裸重抛时位置指向裸 `raise` 语句。没有 traceback 对象、`__cause__`/`__context__` 属性或堆栈快照；cause 只能从未捕获错误显示中观察 |
| 异步任务中的异常 | 被 `await` 的任务失败时在 `await` 处重新抛出，可以捕获；用 `spawn` 放到后台、从未被等待的任务失败是静默的；`deadlock` / `step-limit` 是退出码 5 的运行错误，不能捕获、不执行 `finally` |

### 输出、转换与内建

| 限制 | 说明 |
|---|---|
| `print` 支持的实参 | `int`、`float`、`bool`、`String`、`null`、可空形式、`Array`/`Tuple`/`Dictionary`/`Set`（可嵌套）、`any`、`Range`、异常值与 `Callable`。`Callable` 显示为 `<function f>`、`<static method C.m>`、`<bound method C.m>` 或 `<closure main$lambda$N>`；`Range` 显示为 `range(start, stop)` 或 `range(start, stop, step)` |
| `print` 不支持的实参 | 枚举值与普通类实例仍会被发射器以 `EmitError` 拒绝；任务可以打印，显示为 `<task>` |
| 转换与数学 | `int(x)`、`float(x)`、`bool(x)`、`String(x)`；`abs(x)`、`min(a, b, ...)`、`max(a, b, ...)`；`min`/`max` 至少接受两个参数，且必须同为 `int` 或同为 `float`，不混合类型，也不接受容器 |
| 运行期失败 | 转换失败等宿主内建错误（含空数组 `pop()` 与字符串下标越界）抛出 `Host*` 异常，可用 `except Host*` / `except HostError` 捕获，未捕获时退出码 1；数组下标越界、字典缺键、整数除以零等虚拟机错误不可被 `except` 接住且不执行 `finally`（退出码 5） |

### 命令行与诊断

- 统一命令只有 `new`、`init`、`build`、`run`、`check`，以及 `--help` / `-h` / `--version`；没有 `jadeer compile` 或 `jadeer test`。`jadeer run` 的退出码 1 表示程序以未捕获异常结束（语言异常或宿主异常），5 表示虚拟机运行错误；`build`/`check` 编译失败返回 4，用法错误返回 2，环境、工具链或输入问题返回 3。
- 直接经 `jadeer-vm ... stage1.jbc -- <源码> --emit-jbc ...` 编译时，编译器是普通的 Jadeer 程序：即使编译失败，虚拟机本身也可能以 0 退出。此时必须检查 `--diagnostics-json` 的 `ok` 字段或是否真的输出了 `JBC: wrote`；日常使用统一 `jadeer check` / `jadeer build` 即可得到正确的退出码。
- `--diagnostics-json` 只适用于 `build`、`check`、`run`，在 `new`/`init` 上是用法错误；检查结构化诊断请用 `check --json` 或 `check --diagnostics-json`。直接驱动编译器时，入口路径与 `--sema-root` 按字符串前缀比较，两者应使用同一拼写前缀（例如都用绝对路径，或在根下写 `.\app\main.jde`），否则会得到 `EntryOutsideSemaRoot`；统一 `jadeer` 会先把两者规范化成绝对路径。
- 统一 `jadeer` 在项目模式下会把 `--sema-root` 目录下**所有** `.jde` 文件登记为项目模块，与入口没有导入关系的错误文件也会导致失败；草稿、坏例和其它程序请放在项目根之外。直接驱动编译器时只沿入口的 import 图加载模块。
- 源码根不是必需的：真实 `compiler/src/lexer/unicode_scalars.txt` 不存在时，`jadeer-vm` 会为这条精确路径合成 Unicode 标量表；真实文件存在时优先。统一 `jadeer` 也不要求源码树；`JADEER_STAGE1` 与 `JADEER_VM` 可以覆盖工具链定位。
- `MissingReturn` 与 `UnassignedLocal` 都是编译期会检查的规则；`while true` 不被视为必然返回。非 `void` 函数的所有可达路径都必须返回值。

### 运行时与平台

| 限制 | 说明 |
|---|---|
| 单线程 | 没有抢占、线程或真正的并行；运行时内部的协作式任务没有语言语法 |
| 没有网络与 FFI | 没有 socket、HTTP、FFI 或环境变量写入；`std.env` 只读 |
| 系统能力 | 有标准输入读取、文件与目录读写、目录枚举/创建/删除/重命名、临时文件、目录遍历与复制、环境变量读取、时钟、同步子进程、JSON、词法路径、日志与伪随机数；这些接口只在 Windows x64 上作为主要目标验证 |
| 异步 | 有协作式事件循环、`await` / `spawn` / 虚拟时钟的 `sleep`；没有真实定时器、异步 I/O、取消或并行；协程不能有 `out` 形参与 `*args`/`**kwargs`，`await` 不能出现在 `_init`、初始化器、参数默认值或 lambda 体里 |
| 垃圾回收 | 默认开启完整的 stop-the-world 标记-清除；暂停与存活集成正比，没有增量、分代、并发、压缩、弱引用、终结器或堆上限。配置见[原生运行时](/docs/native-runtime/#垃圾回收) |
| 平台 | 当前主要在 Windows x64 上验证；Linux/macOS 尚未作为正式支持平台 |


### 标准库各模块的边界

| 模块 | 边界 |
|---|---|
| `std.json` | JSON 值是 `any` 树加类型化访问器，没有 `JsonValue` 类；没有 `try_parse`、JSON Pointer/Patch、注释、键排序、流式解析或任意精度小数；输入 16 MiB、输出 64 MiB、嵌套 128 层 |
| `std.process` | 只能同步 `run` / `run_bytes`：没有后台进程、流式读写、取消、交互式终端或进程组清理；Windows 上不运行 `.bat` / `.cmd` / `.ps1`；输出必须按 UTF-8 或字节读取 |
| `std.path` | 纯词法：不访问文件系统；Windows 的设备命名空间与畸形 UNC 路径不受支持（报 `HostBadArg`） |
| `std.fs` | `walk` 不跟随符号链接；`copy_tree` 跳过链接与特殊文件，失败时不回滚；`remove` 只能删空目录，没有递归删除 |
| `std.log` | 固定的记录格式；没有 `Logger` 类、异步写入、轮转或自定义布局；同时存活的日志器最多 64 个 |
| `std.random` | 不是密码学安全的随机源，不能用于密钥、令牌等安全用途 |

这些模块的失败与其它内建一样走宿主异常（`HostBadArg`、`HostRange`、`HostNotFound`、`HostIO`、`HostInvalidUtf8`、`HostUnserializable`），可以用 `except Host*` / `except HostError` 捕获。用法与完整限制见[标准库](/docs/stdlib/)。

## 接下来的方向

下面按主题列出当前尚未交付、正在考虑的方向；它们不是对发布时间的承诺，也不改变本页上面的“尚未支持”清单。

### 近期：语言与工具更好用

| 方向 | 内容 |
|---|---|
| 标准库与 I/O | 继续补齐文件系统、标准流与文本处理的常用能力；完善各平台一致的错误行为 |
| 异常处理后续 | 支持带额外字段与方法的用户异常类，并评估让更多运行期/宿主失败进入语言级异常体系 |
| 可空类型与类型检查 | 更细粒度的字段分析；补齐带 `?` 的类型测试目标（如 `is Callable?`）等已知缺口 |
| 编译器反馈 | 增加 warning/note 诊断与更具体的修复提示；继续打磨错误消息与诊断位置 |
| 性能 | 降低自举编译时间与 GC 暂停；在保持固定点逐字节可复现的前提下评估增量标记、并行解析与编译缓存 |

### 中期：项目组织与平台

| 方向 | 内容 |
|---|---|
| 自动化测试 | 扩大持续集成对编译器回归用例、负例诊断与固定点自举的覆盖 |
| 更多平台 | 把 Linux 与 macOS 纳入正式验证与发布范围 |
| 编辑器体验 | 在已交付的最小 LSP / VS Code 工具包（0.11.0）基础上，继续完善跨文件导航、引用/重命名、代码动作与更多语法支持 |
| 语言服务器与调试 | 扩展最小 LSP（跨文件/项目符号索引、workspaceSymbol、semanticTokens、pull diagnostics 等）与调试器；补齐 REPL 等交互式工具 |
| 项目与包管理 | 在已有的离线 vendored 依赖之上，评估远程或 git 形式的包源与版本解析；保持 `new`/`init` 模板与统一命令的兼容 |

### 远期：更强的语言能力

| 方向 | 内容 |
|---|---|
| 函数签名类型 | 参数化 `Callable`、函数类型与变型；lambda 的默认参数、varargs、`out`、类型参数与完整签名绑定 |
| 异步的后续 | 真实的定时器与异步 I/O、任务取消与超时、任务组、`await sig` 与协程 signal handler、异步上下文管理器 |
| 更丰富的类型系统 | 类型别名、默认类型实参与多上界、接口的默认方法/静态成员、trait 的组合与抽象方法，以及更完整的泛型枚举/异常等组合 |
| 模式匹配与资源管理扩展 | `match` 表达式、位置类模式、常量/范围/负数字面量模式，以及更多与异常、with 的配合方式 |

## 如何参与

如果你发现了问题，或者想帮忙实现上面某项功能：

1. **报告问题**：在仓库中提交 issue，附上能复现问题的最小代码。
2. **修改编译器**：编译器的源码在 `compiler/src`，结构见[编译器内部](/docs/runtime/)。
3. **添加回归用例**：新的语言特性应该附带 `compiler/fixtures/` 中的正例与反例。
4. **验证固定点**：修改编译器后，确认它仍能编译自己，见[自举编译器](/docs/selfhost-compiler/)。
