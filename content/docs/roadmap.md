---
title: 路线图与限制
description: Jadeer 当前能做什么、还不能做什么，以及接下来的开发方向。
section: 工程与参考
order: 6
updated: 2026-12-25
---

本页是 Jadeer 当前能力的完整清单。如果你想知道某个功能现在能不能用，在这里能找到答案。

> 2026-12-22（批次 1）：自举编译器新增 **nullable 流敏感收窄**、**`super` 调用**、**类 `static var` / `static func` / 类内 `const`**、**MissingReturn 与局部/参数确定赋值**、**`print(float/容器)`**、**`int/float/bool/String` 转换**、**`abs/min/max`** 与 **`assert`**。
>
> 2026-12-22：新增 **异常处理**（`try` / `except` / `else` / `finally` / `raise`，19 个内置异常类与用户异常类）、**`super` 调用**、**静态成员与类常量**、**可空类型的流敏感收窄**、**类型转换与数学函数**，以及**统一 `jadeer` 命令**。详见[异常处理](/docs/exceptions/)。下面是更新后的清单。
>
> 2026-12-22（泛型与抽象类型批次）：自举编译器新增 **用户泛型** 与 **`abstract` / `trait` / `interface` / `implements` / `uses`** 的 v1 子集（显式类型实参、不推断；类型擦除；trait 成员复制混入；接口分派与显式实现）。详见[泛型与抽象类型](/docs/generics-abstractions/)。
>
> 2026-12-23（调用语法增强批次）：自举编译器新增 **默认参数**、**关键字实参**、**可变参数（`*args` / `**kwargs`）**、**`out` 参数** 与 **`*` / `**` 实参展开** 的 v1 子集。详见[调用语法增强](/docs/call-syntax/)。
>
> 2026-12-23（模式匹配批次）：自举编译器新增 **`match` / `case`** 的 v1 子集（语句形式、守卫、穷尽性/不可达检查、字面量/枚举/容器/类/接口模式）。详见[模式匹配 match / case](/docs/match-case/)。
>
> 2026-12-23（with 上下文管理批次）：自举编译器新增 **`with` 语句与资源清理** 的 v1 子集（`_enter` / `_exit` 协议、多管理器逆序退出、异常抑制/替换/进入失败清理、`return`/`break`/`continue` 清理；唯一追加 opcode `JO_GET_PENDING=0x4A` 已实现但本批 emitter 不发射）。详见[上下文管理 with](/docs/with/)。
>
> 2026-12-25（signal 系统批次）：自举编译器与 native VM 新增**同步 signal v1**——class/abstract/trait/interface 内 `signal name(params)`（显式类型、无默认/out/varargs；signal 非类型/非值）；四操作 `sig.emit(args)->void`、`sig.connect(h: Callable)->void`、`sig.disconnect(h)->void`、`sig.is_connected(h)->bool`；同步发射（连接快照、重入/递归、handler 异常中止剩余并传播、重复 connect、首匹配 disconnect、is_connected 任一匹配）；handler = 顶层/静态函数、绑定方法、闭包/lambda、不透明 Callable（静态签名不符 `SignalHandlerMismatch`；不透明仅运行期查个数，不符抛可捕获 `TypeError`；值位置 `InvalidSignalUse`）；继承、trait 复制、interface 要求、泛型替换、跨模块；对象附属连接表 + GC 精确追踪（无全局根、环可回收）；host 表 append 97..100（`signal.connect/disconnect/is_connected/snapshot`，`J_HOST_CAP_SIGNAL=1u<<8`，计数 100/9/109，`J_HOST_ABI_VERSION=1`；无新 opcode/JTag/JObjKind/`.jbc` tag）；固定点 **1,378,183 B / `225E678E81FE6BA4A57AAD63A0A34AAB6ABDE37E8CEB16062CB2A0E8C215E301`**（previous seed 1,310,181 B / `510117…44ec3`）；t5 独立验证 PASS、t6 GLM 5.4 审核 PASS。**仅同步**：`await sig`/协程 handler/事件循环仍为后续路线。详见 [signal 信号（同步 v1）](/docs/signal/)。
>
> 2026-12-24（闭包 / lambda / 函数值 / Callable 批次）：自举编译器新增 **`Callable` 函数值**、**lambda 字面量**、**闭包捕获**（按引用共享 cell / 晚绑定 / for 每轮新 cell / 逃逸 / 嵌套 / 递归）与**动态调用**；`is Callable` / `as Callable`、`Callable ==`、`print` 新格式；append opcode `JO_IS_CALLABLE=0x4B`、`JO_MAKE_CLOSURE=0x4C`、`JO_CALLABLE_ARITY=0x4D`、`JO_BIND_METHOD=0x4E` + `OBJ_CLOSURE=16`。详见[函数值、lambda 与闭包](/docs/closures/)。
>
> 2026-12-24（自动垃圾回收批次）：原生运行时**默认自动回收**不可达对象——按分配计数 / 记账字节双阈值（默认下限 53,000 对象 / 256 MiB（t8 性能修复前 65,536））触发完整、精确、非移动的 mark-sweep，程序输出与编译器字节不变；长循环分配的工作集不再线性增长（自举编译峰值内存 11.3 GB → 653 MiB，墙钟 ×1.06–1.10；最长暂停 0.7 s）。配置经环境变量 `JADEER_GC_DISABLE` / `JADEER_GC_THRESHOLD` / `JADEER_GC_BYTES` / `JADEER_GC_DEBUG`。详见[原生运行时](/docs/native-runtime/#垃圾回收)。

## 支持的语言特性

| 领域 | 支持的内容 |
|---|---|
| 类型 | `int`、`float`、`bool`、`String`、`void`、`T?` |
| 容器 | `Array[T]`、`Dictionary[K, V]`、`Set[T]`、`Tuple[...]` |
| 运算符 | 算术、比较、逻辑、位运算、成员测试、条件表达式 |
| 控制流 | `if` / `elif` / `else`、`while`、`for`、`break`、`continue`、`pass`；缺失返回值与确定赋值检查；`match` / `case`（见下行） |
| 模式匹配 | `match <subject>:` + 缩进 `case <pattern> [if guard]:` 臂（**语句，非表达式**）；字面量/通配 `_`/capture/枚举成员/OR `|`/`as`/数组 `*rest`/固定 Tuple/映射 `**rest`/类字段/空括号类型测试/接口零字段 `I()`；守卫、穷尽性、两条不可达规则、绑定作用域与只读；详见[模式匹配](/docs/match-case/) |
| 上下文管理 | `with <expr> [as name] (, ...)*:` + 缩进 suite（语句）；`_enter`/`_exit` 协议（继承链/虚分派/trait copies/抽象类/泛型/有界类型参数）；别名类型=`_enter` 返回类型、作用域限 suite、只读；多管理器左进右出、异常抑制/替换/进入失败清理、return/break/continue(null 实参)；与 try/finally、match、nullable、调用语法、static/const/super、跨模块交互；详见[上下文管理 with](/docs/with/) |
| 异常处理 | `try` / `except` / `else` / `finally`（多 except、`except Type:` / `except Type as e:`、嵌套；**没有裸 `except:`**，catch-all 用 `except BaseException:`）；`raise expr`、`raise expr from expr`、handler 内裸 `raise`；19 个内置异常类及继承匹配；用户异常类 v1（`extends` 异常类 + 可选 `_init(message)` 调 `super._init(message)`）；异常跨函数/方法/构造器/模块；未捕获输出与退出码 1 |
| 函数 | 顶层函数、递归、显式的参数与返回类型 |
| 函数值 / 闭包 | `Callable` / `Callable?`；函数/静态/绑定方法引用（静态解析 + 绑定接收者）；动态调用（v1：纯位置实参、普通必填位置形参目标、只查个数）；`is Callable`/`as Callable`/`as Callable?`；`==`/print；lambda 字面量；闭包捕获（共享 cell、晚绑定、for 每轮新 cell、with/match 绑定只读、逃逸/嵌套/递归）；详见[函数值、lambda 与闭包](/docs/closures/) |
| signal（同步 v1） | class/abstract/trait/interface 内 `signal name(params)`（显式类型、无默认/out/varargs；signal 非类型/非值）；四操作 `sig.emit(args)->void`、`sig.connect(h: Callable)->void`、`sig.disconnect(h)->void`、`sig.is_connected(h)->bool`；同步发射（连接快照、重入/递归、handler 异常中止剩余并传播、重复 connect、首匹配 disconnect、is_connected 任一匹配）；handler = 顶层/静态函数、绑定方法、闭包/lambda、不透明 Callable（静态可解析签名不符 `SignalHandlerMismatch`；不透明仅运行期查个数，不符抛可捕获 `TypeError`；值位置 `InvalidSignalUse`）；继承、trait 复制、interface 要求、泛型替换、跨模块；对象附属连接表 + GC 精确追踪（无全局根、环可回收）；**仅同步**（无 `await sig`/协程 handler/事件循环）；详见 [signal 信号（同步 v1）](/docs/signal/) |
| 调用语法 | 默认参数（默认常量表达式、每次调用新鲜）、关键字实参、`*args`/`**kwargs`、`out` 参数、`*`/`**` 实参展开；详见[调用语法增强](/docs/call-syntax/) |
| 可空安全 | 局部/参数的流敏感收窄；`null` 字面量、可空类型与 `T?` |
| 类 | 字段、方法、`_init` 构造器、单继承、方法覆写、动态分派、`super.method(...)`、`super._init(...)`、子类 `_init` |
| 泛型 | 泛型类/函数/方法、类型参数与上界、类型应用/嵌套/可空、显式类型实参（不推断）、上界视图、泛型继承/重写、泛型抽象类/泛型接口、类型擦除；详见[泛型与抽象类型](/docs/generics-abstractions/) |
| 抽象类型 | `abstract class` 与抽象方法（不可实例化）、块式 `trait` + `uses` 成员复制、`interface`/`extends`/`implements`/显式实现/属性要求、`is TraitName`、接口动态分派与 `is`/`as` |
| 静态成员与类常量 | 类内 `static var`、`static func`、`const`（类常量） |
| 枚举 | 顶层 `enum`，支持显式整数值 |
| 类型测试 | `is`、`is not`、`as`，目标为类或枚举 |
| 模块 | `from ... import ...`、别名、相对导入、多文件项目 |
| 字符串 | UTF-8 字面量与转义、按字符索引、拼接、`starts_with`、`ends_with`、`in` |
| 浮点数 | 十进制与科学记数法，正确舍入到 64 位；`print` 按最短往返格式输出 |
| 输出 | `print(...)` 支持 `int`/`float`/`bool`/`String`/`null`（含可空）与 `Array`/`Tuple`/`Dictionary`/`Set`（可嵌套） |
| 转换与数学 | `int(x)`、`float(x)`、`bool(x)`、`String(x)`；`abs(x)`、`min(a, b, ...)`、`max(a, b, ...)`；`assert(cond, msg?)` |
| 标准库 | 文件读写、命令行参数、UTF-8 编码、浮点位模式、字节拼接与校验和 |

各项的详细用法见左侧的[语言指南](/docs/language-overview/)。

## 尚未支持的语言特性

以下功能目前**无法使用**。写出这些语法会产生诊断，程序不会编译。

| 特性 | 说明 |
|---|---|
| 异步 | 没有 `async`、`await`、`Task`、事件循环（**同步 signal v1 已支持**，见 [signal 信号（同步 v1）](/docs/signal/)；`await sig`/协程 handler 仍属异步面，未支持） |
| 函数签名类型 | 没有 `func(...) -> ...` 类型语法；`Callable` 不携带签名、不可参数化；lambda 不能有默认/`*args`/`**kwargs`/`out`/类型参数/async |

## 使用上的限制

这些功能可以使用，但有一些需要留意的边界。

:::note 关键字实参只对用户函数有效
调用自己定义的函数时可以写参数名，顺序可以任意；调用 `assert` 这类内建函数时不能写参数名。详见[基础语法](/docs/syntax-basics/#调用函数时使用参数名)。
:::

### 容器

| 限制 | 说明 |
|---|---|
| `Tuple` 不可修改 | 不能给元组元素赋值 |
| `Tuple` 下标必须是常量 | 不能用变量作下标 |
| `Tuple` 不能遍历 | `for` 不能用于元组 |
| `Tuple` 不能作键或元素 | 不能放进 `Dictionary` 的键或 `Set` |
| `Set` 没有下标 | 只能遍历或做成员测试 |
| `for` 的范围 | 只能遍历 `Array`、`Dictionary` 与 `Set`，不能遍历 `String` 与 `Tuple` |
| `const` 不能是容器 | `Array`、`Dictionary`、`Set` 只能声明为 `var`（元组内也不能含容器） |

### 可空类型

| 情况 | 说明 |
|---|---|
| 局部变量与参数 | `if v != null:`、`if v == null: return`、`elif`、`else`、`and`/`or`/`not (...)`、`while v != null:` 条件内，`v` 被收窄为非空类型，可用于运算、下标、成员访问与方法调用 |
| 何时失效 | 对 `v` 赋值或复合赋值后收窄复位；分支汇合时任一分支没有的事实会丢弃；循环退出后按声明类型 |
| 不能收窄的对象 | 字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部、模块级变量 |
| 不支持的写法 | `is null` / `is not null` 不是合法语法；三元表达式 `a if cond else b` 不产生收窄。`is T` 为真分支的**类型收窄**自 2026-12-23 起支持（`if a is Dog: a.speak()`） |
| 仍会报错 | 未收窄的可空值不能参与算术、取下标或调用方法；`== null`/`!= null` 以外的直接使用会被拒绝 |

### 模式匹配（v1 边界）

| 情况 | 说明 |
|---|---|
| 语句形态 | `match` 是语句（无值/非表达式）；suite 必须换行缩进（没有单行 `case 1: ...`）；至少一个 `case` 臂；`case` 多模式用 `|`（没有逗号列表） |
| 名字陷阱 | 单标识符/类型名/枚举名/常量名永远是 capture；类型测试写 `P()`；没有常量模式（用守卫 `n == LIMIT`）与负数字面量模式 |
| 穷尽性 | 无守卫的 `_`/capture/`_ as name`（或含这些分支的 OR）兜底；否则只有枚举主体能靠枚举成员覆盖（nullable 枚举还要无守卫的 `null`）；`bool` 的 true/false 不算穷尽，需要 `_`；守卫臂不参与 |
| 不可达 | 只两条：无守卫不可反驳臂之后全部臂；枚举成员被此前无守卫臂的顶层枚举成员覆盖。重复字面量臂**不**报 |
| 绑定 | 仅在该臂守卫/臂体可见，可遮蔽外层；同名重复报错；OR 分支须同名同型；绑定只读（赋值报错）；`_` 不能作 `as`/rest 名 |
| nullable | 字面量/枚举模式解包一层 `T?`；类模式允许 `T?` 主体（`null` 不命中）；数组/映射不接受可空主体 |
| 枚举/泛型/类/接口 | 别名值枚举的成员模式目前被拒绝；有界类型参数按上界 view 匹配类模式；泛型类不能作类模式头；抽象类可作头；trait 只能在守卫 `is T`；接口只有零字段 `I()`；内建异常类不能作类模式头（用户异常类可以） |
| 已知差异 | `Interface() as n` 在具体类/`any` 主体上绑定接口类型；`print(any)` 持枚举值显示 `<Kind>` |
| 非目标 | `match` 表达式、位置类模式、常量/范围/类型测试模式、非字符串字典键、泛型枚举、单行臂体（`with`×match 已由 with 批次支持） |

### 上下文管理 `with`（v1 边界）

| 情况 | 说明 |
|---|---|
| 语法 | `with <expr> [as name] (, <expr> [as name])*:` + 换行缩进 suite；`with` 是语句（没有值）；不能单行 suite、尾逗号、逗号后换行、别名类型标注、`with ... else`；`with (a, b):` 是 Tuple 表达式不是管理器列表 |
| 协议 | 实例方法 `_enter() -> T`（零显式参数，返回类型任意）与 `_exit(error: BaseException?) -> bool`（恰一个普通 `BaseException?` 参数、返回 bool）；只认 `_enter`/`_exit`（`__enter__`/`enter` 不算；显式接口实现 `func I._enter` 不算）；沿继承链查找、虚分派、trait `uses` 成员可用、抽象类/泛型类实例/有界类型参数可用、nullable/`any` 经流收窄后可用 |
| 静态类型不是用户类 | 接口类型、未收窄 nullable、无界类型参数、标量、容器、枚举、内建异常类、`void` → `InvalidContextManager`；用户异常类是无钩子的用户类 → `InvalidEnterHook`/`InvalidExitHook` |
| 别名 | 类型 = `_enter` 返回类型；作用域限 suite；可遮蔽外层；只读（赋值/`+=`/`out` 实参报 `AssignToConst`）；`as _` → `ReservedName`；同语句重名 → `DuplicateDeclaration`；后续条目表达式看不到前面别名 |
| 异常与控制流 | 异常路径 `_exit(error)` 返回 true 抑制（任一 true 即抑制，其余 exit 仍执行并收到同一异常）；`_exit` 抛异常替换当前异常并复位抑制；进入失败：失败条目自身不 exit、已进入前缀逆序 exit(该异常)；正常/`return`/`break`/`continue` 的 `_exit(null)` 返回值无效；`return` 表达式先求值 |
| 流 | 正常出口 = 代码块正常出口；块内给外层局部的赋值 DA 流出；块内新收窄不流出；可落空的非 void 函数 → `MissingReturn` |
| 已知差异 / 非目标 | `any` 动态管理器在语义分析阶段被拒绝；别名赋值/`+=`/`out` 实参被拒绝；非目标：async/await 上下文管理器、生成器/协程 with、任意动态协议 |
| 运行期 | 唯一追加 append-only opcode `JO_GET_PENDING=0x4A`（读当前帧最内层挂起异常或 `JV_NULL`，1 步、无分配、只读；已实现并有 ctest，本批 emitter 不发射）；每层 with 2 个表项 `[通配 EXCEPT(JV_NULL), FINALLY]`（内层先）；同一条 with 各层共享 `exc/sup/ret` 临时槽；with 程序新增恰 1 个 `JV_NULL` 池常量；`.jbc` 格式/版本不变，旧正例 `.jbc` 逐字节不变 |

### 类

| 限制 | 说明 |
|---|---|
| 单继承 | 一个类只能有一个父类 |
| 字段必须有初始值 | 不能只声明、稍后再赋值 |
| 不能遮蔽父类字段 | 子类字段不能与父类字段同名 |
| 子类 `_init` 与 `super._init` | 子类可以定义 `_init`；若祖先链有 `_init`，**必须**至少调用一次 `super._init(...)`（按语法出现次数，不按路径）；重复调用报 `DuplicateSuperInit` |
| `super` 的形态 | 只能是 `super.method(...)` / `super._init(...)` 调用；不能取属性、不能作为值、不能访问静态成员、不能在静态上下文使用 |
| 静态成员的边界 | 静态存储属于声明类（继承共享，不复制）；不能经实例/`self` 访问；静态方法不参与虚分派，签名兼容的同名静态方法覆写会被拒绝 |
| 类常量 | 初始化器须为编译期常量并只可引用此前声明的 const/字面量/枚举/不可变 Tuple；不能写；前向引用/环在语义分析被拒 |

### 泛型与抽象类型（v1 边界）

| 情况 | 说明 |
|---|---|
| 类型实参 | **必须显式写出，不做推断**；`id(5)`、`Box.new()`、省略或多余的实参报 `TypeArgumentCount`；泛型类/接口名必须写足实参 |
| 上界 | 每个类型参数至多一个上界（类/接口/抽象类/容器/标量/枚举/异常类）；无多上界、变型、默认类型实参、高阶泛型、`Object` 根类型 |
| 不允许的用法 | 类型参数不能作 `is`/`as` 目标或值（`T.new()` 报 `InvalidTypeParamUse`）；`main`/`_init`/接口方法不能有自有类型参数；静态成员不能使用类级类型参数 |
| 泛型异常类 | 当前的异常类仍是 message-only 规范形状；泛型/抽象/`uses`/`implements` 的异常类组合报 `UnsupportedExceptionClass` |
| trait 形态 | 仅块式 `trait Name:`；trait 不可有类型参数、`extends`、`_init`、抽象方法、`enum` 成员；`uses` 每条一个 trait |
| trait 冲突 | 自身兼容成员优先；两个 trait 同名/与自身不兼容/与基类不兼容报 `TraitMemberConflict`；trait 字段被基类同型字段遮蔽是 warning（`TraitMemberShadowedByBase`）；同名 `const` 异值按契约报 `TraitMemberConflict`；trait 所在模块未被 import 时该异值检查有已知低风险退化 |
| trait 视图 | trait 方法体里的 `self` 只暴露 trait 成员；访问使用类特有成员被拒；trait 内不能用 `super`；`is TraitName` 只看实际类/基类链直接 `uses`（不传递） |
| interface 边界 | 无默认方法体、无 `static`/`const`/`enum`/`async`/注解成员；**`signal` 要求自 2026-12-25 signal 批次起支持**（实现类需同名 + 参数逐位相同；缺失 `InterfaceNotSatisfied`、不符 `InterfaceImplementationMismatch`；同一 interface 体内重复 `signal` → `DuplicateMember`）；接口方法不能有自有类型参数；属性要求名不能以 `_` 开头；接口不可 `.new`；接口值相等不设门禁 |
| 擦除与字节码 | `Box[int]`/`Box[String]` 同一运行期类；`is`/`as` 只查原始类（目标带实参时源须为 `any`，否则 `InvalidTypeTest`）；泛型/抽象批次无新 opcode、Host builtin 或 `.jbc` 格式（闭包批次（2026-12-24）把最大 opcode 推到 `JO_BIND_METHOD=0x4E`（0x4B..0x4E 四个 append-only opcode + `OBJ_CLOSURE=16` + `JO_IS_TAG` selector 扩展 0..6）；更早是 `JO_GET_PENDING=0x4A`、`JO_IS_TAG=0x49`、`JO_TUPLE_FROM_ARRAY=0x48`） |
| 非目标 | `async`/`await`/`Task`/事件循环、注解/AI、包管理/LSP（**同步 signal v1 已由 [signal 信号（同步 v1）](/docs/signal/) 批次支持**；闭包 / lambda / 函数值 / Callable 已由[函数值、lambda 与闭包](/docs/closures/)批次支持；默认参数、关键字实参、varargs、`out` 与实参展开已由[调用语法增强](/docs/call-syntax/)批次支持；`match`/`case` 已由[模式匹配](/docs/match-case/)批次支持；`with` 已由[上下文管理 with](/docs/with/)批次支持） |


### 调用语法（v1 边界）

| 情况 | 说明 |
|---|---|
| 默认表达式 | 仅限默认常量表达式：字面量、模块/导入 `const`、枚举成员、常量一元/二元运算、Tuple/Array/Dictionary/Set 字面量；不能调用函数、引用变量/前序参数/`self`，不能写条件表达式 |
| 默认存在性与重写 | 具体覆写须参数名/默认存在性一致；抽象覆写可不同；接口满足忽略名字/默认存在性；trait 兼容要求一致；接口调用用接口声明的名字/默认；具体虚调用取运行时目标的默认 |
| `any` 动态调用 | 只支持纯位置调用：关键字/spread/out 在编译期拒绝；默认省略/varargs 形态不支持 |
| 不支持 | `import lib` 模块别名常量作默认；类 `const` 作默认与枚举成员作 `int` 默认在 Sema 拒绝；接口属性作 `out` 目标；`*`/`**` 仅限调用实参位置 |
| `out` | 实参必须可写左值且类型精确相同；被调每条正常返回路径须赋值；按参数声明顺序写回、callee 异常不写回；写回越界等故障走 native 运行期错误通道；builtin/动态调用不支持 |
| spread 运行期错误 | 未知键/重复键/多值/缺参/多余位置实参抛可捕获 `TypeError`；`*args` 动态长度物化使用新 opcode `JO_TUPLE_FROM_ARRAY=0x48`；旧正例 `.jbc` 字节不变 |
| 其他 | `for` 遍历 Tuple 仍不支持；`await`×`out`、`any` 动态调用扩展等仍为非目标；`Callable` 动态调用只接受纯位置实参、目标仅普通必填位置形参、不做运行期实参类型复查 |

### 输出、转换与内建

| 限制 | 说明 |
|---|---|
| `print` 不支持的实参 | enum、类实例、`Range`、`Task`（这些仍会被拒绝）；`Array`/`Tuple`/`Dictionary`/`Set`、`float`、`any`、异常值与 `Callable` 已支持（`Callable` 自 2026-12-24 闭包批次起：`<function f>` / `<static method C.m>` / `<bound method C.m>` / `<closure main$lambda$N>`） |
| 转换的参数 | `int`/`float`/`bool`/`String` 各接受一个位置实参，见[标准库](/docs/stdlib/#转换函数) |
| `min` / `max` | 至少 2 个参数，且必须同为 `int` 或同为 `float`；不混合类型，也不接受容器 |
| 运行期失败 | 转换失败（`HostBadArg`）等内建函数的失败**不可**被 `except` 接住（退出码 1）；`assert(false)` 抛出的 `AssertionError` 可以被 `except AssertionError` 捕获；除零、越界、缺键等虚拟机错误不可捕获，也不执行 `finally`（退出码 5） |

### 异常处理（v1 边界）

| 限制 | 说明 |
|---|---|
| 没有裸 `except:` | 写 `except BaseException:` 捕获全部（`except Exception:` 只捕获 `Exception` 后代） |
| 用户异常类形状 | 只支持只带消息的规范形状：类体中只能有一个可选的 `_init(message: String) -> void`，且函数体恰好是 `super._init(message)` 一条语句。额外字段、其他方法、static/const、泛型等会产生 `UnsupportedExceptionClass` |
| 运行期故障不可捕获 | 除零、越界、缺键、空数组 `pop` 等虚拟机错误不进入 handler、不执行 `finally`，退出码 5；内建函数抛出的异常同样接不住，但会执行 `finally`，退出码 1。详见[异常处理](/docs/exceptions/#两种运行期失败) |
| 异常值操作 | 不能 `print` 异常，也不能对异常值做 `==`、`is`、`as`；异常值只有只读的 `.message` |
| cause / at 行 | `raise X from C` 会产生新的异常值；不带 `from` 的 `raise e` 保留 `e` 原有的 cause。裸重抛时 `at` 行指向裸 `raise` 语句 |
| 无 traceback | 没有 traceback 对象、`__cause__`/`__context__` 属性或堆栈快照；cause 只能从未捕获显示块观察 |
| 异步相关的异常 | 语言尚不支持 `async` / `await`，因此没有对应的预定义异常 |

### 编译器

| 限制 | 说明 |
|---|---|
| 统一 `jadeer` 已提供退出码 | `jadeer build/check/run` 成功 0、编译失败 4、用法 2、环境/工具链/输入 3、运行期 1/5；不再需要靠 `JBC: wrote` 判断 |
| 直接经 `jadeer-vm` 运行 stage1 时编译失败仍退出 0 | 这是 VM 的既有行为；请使用统一 `jadeer`，或读取 `--diagnostics-json` 文档的 `ok` 字段 |
| 直接 `jadeer-vm ... stage1.jbc -- ...` | 自 2026-12-23 起**不必在仓库根目录运行**：真实 `compiler/src/lexer/unicode_scalars.txt` 不存在时 VM 按算法合成 Unicode 标量表（4,382,592 字节，SHA-256 `e0a7693f…6847e`），真实文件存在时优先；详见[项目命令](/docs/project-commands/) |
| 源码根 | `jadeer` 不再要求源码根（找不到时编译器用调用方 cwd）；旧源码根/`JADEER_SOURCE_ROOT` 仍受支持并优先（旧布局兼容） |
| 缺失返回值 | 已检查：非 `void` 函数所有可达路径必须 `return`，否则报 `MissingReturn`；`while true` 等不视为必然返回 |
| 未初始化局部 | 局部变量可以省略初始化器，但读取前必须确定赋值，否则报 `UnassignedLocal` |

### 统一 `jadeer` 命令与结构化诊断（native，schemaVersion 1）

| 限制 | 说明 |
|---|---|
| 子命令 | `new` / `init` / `build` / `run` / `check` 与 `--help` / `--version`；`jadeer new` / `jadeer init` 自 2026-12-23 起已提供（见[项目命令](/docs/project-commands/)）；仍没有 `jadeer test`、包管理、watch、LSP |
| 项目命令边界 | `new`/`init` 仅生成固定的 90 字节 `main.jde`，只接受 `-h`/`--help`；不覆盖、不生成 `.git`/README/清单、不联网、不调用编译器或 VM；`init` 对已有 `main.jde` 仅在字节完全等于模板时幂等成功，否则 exit 3 |
| I/O 错误不是诊断 | 缺失入口/被导入模块、无效 UTF-8、写盘失败等按退出码 3 报告，不产生 schema 诊断文档 |
| 诊断 v1 边界 | v1 不产生 warning/note；`link` 与 `lower` 是保留 phase，没有已知的源码级合法触发点；emitter/link 字符串型错误不伪造文件位置 |
| 长路径 | Windows 上不支持超过 260 字符的路径（未启用长路径前缀） |
| 路径别名 | `entry` 与 `--sema-root` 应按同一拼写前缀给出；经符号链接或大小写不同的别名可能得到 `EntryOutsideSemaRoot`（合法诊断、退出 4） |
| 中断清理 | 正常退出路径保证清理临时文件；Ctrl+C/强制终止时的清理为 best-effort |
| 环境变量 | `JADEER_STAGE1` / `JADEER_VM` 可覆盖工具链定位；`JADEER_SOURCE_ROOT` 是可选旧布局源码根，显式设置且无效仍退出 3，不回退默认；未设置且找不到源码根不再失败 |
| Unicode 资源回退范围 | 仅 `std.fs.read_text` 且仅当路径精确为 `compiler/src/lexer/unicode_scalars.txt`、真实读取为 not-found 时回退；真实文件优先；真实路径为目录/非法 UTF-8/无权限等原错误传播。`std.fs.read_bytes`/`write_*` 无回退（`std.fs` 不向用户导出 `exists`/`is_dir`/`list_dir`）；其它缺失路径仍 `HostNotFound` |

### 运行时

| 限制 | 说明 |
|---|---|
| 单线程 | 没有并发与真正的并行 |
| 没有网络 | 没有 socket、HTTP 等功能 |
| 异常捕获边界 | 语言异常与 `assert` 的 `AssertionError` 可被 `try/except` 捕获；虚拟机运行期错误与内建函数的失败不走异常表（见上文“异常处理”） |
| 垃圾回收 v1 | 自动 GC 默认开启（2026-12-24），但是完整的 stop-the-world mark-sweep：暂停与存活集成正比（自举编译 ≈250 万存活对象最长 ≈0.7 s；小存活集程序 ≤ 几 ms）；不做分代 / 增量 / 并发 / 压缩；| `range` 惰性化 | ✅ 部分交付（2026-12-24）：新 `Range(...)` 值类型的 `for` 懒迭代 O(1) 额外内存；为兼容旧程序，旧 `range(stop)`/`range(start, stop)` 仍物化 `Array[int]` |；没有弱引用 / 终结器 / 堆上限 |
| 主要支持 Windows | 其他平台未经系统验证 |

## 接下来的方向

下面是按优先级排列的开发计划（2026-12-24 更新：已交付的批次 1、异常处理、泛型与抽象类型、调用语法增强、模式匹配、with 上下文管理、闭包 / Callable、自动垃圾回收项已移出）。

### 近期：让语言更好用

| 方向 | 内容 |
|---|---|
| 标准库 | 目录操作、时间、环境变量 |
| 异常处理后续 | 异常处理已交付；后续可补：支持带额外字段与方法的用户异常类、让运行期故障可以被捕获 |
| 编译器反馈 | 统一退出码与结构化诊断 v1 已交付；后续补充 warning/note 生产、更丰富的修复提示 |
| 可空类型 | 更细粒度的字段分析；`is T?` 的既有缺口（如 `x is Callable?` 不支持）后续补齐（可空 `Callable?` 局部收窄与 `as Callable?` 已支持） |
| 性能 | 自举编译已由 419 s 降到约 19 s（旧源码规模；当前源码 ≈72–78 s）；自动 GC 已把峰值内存从 11.3 GB 降到 653 MiB，下一步是增量标记压暂停（自举最长 0.7 s）、模块级 lex/parse 并行、增量缓存 |


### 中期：让项目更容易组织

| 方向 | 内容 |
|---|---|
| 命令行工具 | 统一 `build` / `run` / `check` 已交付（native `jadeer 1.0.0`）；`new` / `test` 不在 v1 范围 |
| 自动化测试 | 持续集成（本地 ctest、CLI 脚本与固定点脚本已就绪），自动运行全部回归用例 |
| 更多平台 | Linux 与 macOS |
| 编辑器体验 | 语法高亮、LSP、debugger（目前没有随仓库发布的编辑器工具） |

### 远期：更强大的抽象能力

| 方向 | 内容 |
|---|---|
| 函数签名类型 | 参数化 `Callable` / 函数类型 / 变型；lambda 的默认、varargs、`out`、async；动态调用完整签名绑定（v1 已收窄：纯位置实参、普通必填位置形参目标、只查个数） |
| 异步 | `async`、`await`、`Task`、事件循环（`await sig`/协程 handler；同步 signal v1 已交付） |

## 如何参与

如果你发现了问题，或者想帮忙实现上面某项功能：

1. **报告问题**：在仓库中提交 issue，附上能复现问题的最小代码。
2. **修改编译器**：编译器的源码在 `compiler/src`，结构见[编译器内部](/docs/runtime/)。
3. **添加回归用例**：新的语言特性应该附带 `compiler/fixtures/` 中的正例与反例。
4. **验证固定点**：修改编译器后，确认它仍能编译自己，见[自举编译器](/docs/selfhost-compiler/#亲自验证固定点)。
