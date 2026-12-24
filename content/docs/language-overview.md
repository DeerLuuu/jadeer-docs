---
title: 语言概览
description: Jadeer 是一门什么样的语言，它有哪些特点，以及它如何把源码变成可运行的程序。
section: 语言指南
order: 1
updated: 2026-12-24
---

Jadeer 是一门面向本地软件的静态类型编程语言。它的源码编译为字节码，再由原生虚拟机执行。

## 特点

### 静态类型，默认非空

每个变量都要写明类型，编译器会在编译时检查类型是否匹配。

```jadeer
var count: int = 0
var name: String = "Jadeer"
```

类型默认不能为 `null`。需要表示"可能没有值"时，在类型后面加 `?`：

```jadeer
var maybe: int? = null
```

这样，空值问题会在编译时暴露，而不是留到运行时。判空之后（如 `if maybe != null:`），局部变量与参数会被自动收窄为非空类型（流敏感收窄）；字段、下标等不会自动收窄。

### 用缩进组织代码

Jadeer 没有花括号，也没有分号。代码的层次完全由缩进表达：

```jadeer
func grade(score: int) -> String:
    if score >= 90:
        return "A"
    elif score >= 60:
        return "B"
    else:
        return "C"
```

### 四种内置容器

数组、字典、集合与元组都是语言的一部分，都带有类型检查：

```jadeer
var xs: Array[int] = [1, 2, 3]
var scores: Dictionary[String, int] = {"a": 90, "b": 80}
var seen: Set[int] = {1, 2, 3}
var point: Tuple[int, int] = (3, 4)
```

### 类与单继承

用类把数据与方法组织在一起：

```jadeer
class Animal:
    var legs: int = 4

    func speak() -> String:
        return "..."

class Dog:
    extends Animal

    func speak() -> String:
        return "汪"
```

子类可以覆写父类的方法，调用时总是执行对象实际所属的类的方法。类还支持 `static var` / `static func`、类内 `const` 常量，以及用 `super.method(...)` 调用父类实现。

### 泛型与抽象类型

类、函数和方法可以带类型参数（显式实参、不做推断），还可使用 `abstract class`、`trait` 的 `uses` 成员复制混入与 `interface`/`implements` 契约：

```jadeer
class Box[T]:
    var items: Array[T] = []
func identity[T](x: T) -> T:
    return x

interface Named:
    func label() -> String

class Person:
    implements Named
    var name: String = "p"
    func label() -> String:
        return "P:" + self.name

func main() -> void:
    var b: Box[int] = Box[int].new()      # 类型实参必须显式
    print(identity[String]("hi"))         # hi
    var n: Named = Person.new()
    print(n.label())                      # P:p
```

泛型采用类型擦除（`Box[int]` 与 `Box[String]` 运行期同一类）；抽象类不可实例化，具体子类必须实现抽象方法；trait 成员被复制进使用类，静态字段每使用类独立；接口可 `extends`，支持属性要求、显式实现与动态分派。v1 边界见[泛型与抽象类型](/docs/generics-abstractions/)。

### 模式匹配

用 `match` 把一个值按模式分类：字面量、通配 `_`、捕获变量、枚举成员、OR `|`、`as`、数组/Tuple 结构、映射键、类字段与空括号类型测试；`case p if guard:` 写守卫，编译器检查穷尽性与不可达臂：

```jadeer
func fib_like(n: int) -> String:
    match n:
        case 0:
            return "nothing"
        case 1 | 2:
            return "small"
        case x if x < 0:
            return "negative"
        case _:
            return "other"

func main() -> void:
    print(fib_like(2))
```

`match` 是语句（不是表达式）；subject 只求值一次；绑定只在所属臂的守卫与臂体可见且只读；最后一个分支必须兜底，或对枚举覆盖全部成员。完整规则、诊断与 v1 边界见[模式匹配 match / case](/docs/match-case/)。

### 上下文管理 with

`with` 语句在代码块开始时调用管理器的 `_enter()`，在离开时调用 `_exit(error)`——正常离开传 `null`，异常离开传异常对象；`_exit` 返回 `true` 抑制异常；`as` 绑定 `_enter` 的返回值：

```jadeer
class Scope:
    func _enter() -> int:
        print("enter")
        return 7
    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit")
        else:
            print("exit with error:", error.message)
        return false

func main() -> void:
    with Scope.new() as v:
        print("body", v)
    with Scope.new(), Scope.new():
        print("two managers")
```

- 管理器是一个提供 `_enter()`（零参数）与 `_exit(error: BaseException?) -> bool` 的类；协议只认这两个名字，沿继承链查找、按实际类虚分派，trait `uses` 复制来的成员也可用。
- 多个管理器用逗号分隔：进入从左到右（求值与 `_enter` 逐条目交错），退出从右到左。
- 异常路径上任一 `_exit` 返回 `true` 即抑制当前异常（其余外层 `_exit` 仍执行并收到同一异常）；`_exit` 自身抛出异常会替换当前异常并复位抑制。
- `return` / `break` / `continue` 穿过 `with` 时同样执行 `_exit(null)`，返回值无效。
- 进入后续管理器失败时，失败条目自身不调用 `_exit`，已进入的条目逆序以该异常退出。
- 当前限制：`any` 类型的管理器被拒绝（先用 `is` 收窄到具体类）；`with` 的别名只读（赋值、`+=`、作为 `out` 实参都会被拒绝）；接口、未收窄的可空值、无界类型参数等静态类型不是用户类时报告 `InvalidContextManager`。

完整规则、诊断与 v1 边界见[上下文管理 with](/docs/with/)。

### 函数值、lambda 与闭包

`Callable`、lambda 字面量与闭包捕获已进入编译器和原生运行时：

- **函数值**：顶层/导入函数、静态方法、绑定实例方法（**静态解析 + 绑定接收者，不做虚分派**）、trait 复制方法、泛型函数/方法；`is Callable` / `as Callable` / `as Callable?`；`Callable == Callable`（函数身份 / 绑定 (fn, receiver 身份) / 闭包身份）；`print` 格式 `<function f>` / `<static method C.m>` / `<bound method C.m>` / `<closure main$lambda$N>`。
- **动态调用** `f(args...)`（`f: Callable`）：结果静态 `any`；实参按源码序先求值，再检查个数；个数不符抛可捕获 `TypeError`（不进入目标体）。v1 收窄：只接受纯位置实参；目标只能是普通必填位置形参签名（`UnsupportedCallableSignature`）；运行期只查个数、不做实参类型复查。
- **lambda**：`func(x: T) -> R: expr`（表达式体，单行）或换行缩进 block 体；返回/参数类型必填；仅普通必填位置参数；静态类型恒 `Callable`。
- **闭包捕获**：按引用共享 cell、晚绑定；不可捕获 `out` 形参（`CaptureOutParameter`）、捕获点须确定赋值（`CaptureNotInitialized`）；`for` 变量每轮新 cell；with 别名/match 绑定只读捕获；逃逸/嵌套/递归/GC 环。
- **新诊断码**：`CaptureNotInitialized`、`CaptureOutParameter`、`UnsupportedCallableSignature`（phase=sema）；其余诊断复用既有码。
- **字节码/运行期**：不改 `.jbc` 版本/头/记录；append 4 opcode `JO_IS_CALLABLE=0x4B`、`JO_MAKE_CLOSURE=0x4C`、`JO_CALLABLE_ARITY=0x4D`、`JO_BIND_METHOD=0x4E`（首位保留 0x4F）；新 GC 对象 kind `OBJ_CLOSURE=16`（不可序列化）；`JO_IS_TAG` selector 扩到 0..6；`j_lang_value_eq` 的 `OBJ_METHOD` 相等；`print.render` 渲染扩展 + 项目名 `::` 去前缀。
- **固定点**：stage1=stage2=stage3=**1,378,183 B**，SHA-256 `225e678e81fe6ba4a57aad63a0a34aab6abde37e8ceb16062cb2a0e8c215e301`（2026-12-25 signal 系统批次 t7）；previous seed = 上一固定点 1,310,181 B / `510117eb…44ec3`（2026-12-24 性能/标准库批次 t10）；更早：1,279,731 B / `596a433d…7073c`（闭包/自动 GC 批次）、1,235,294 B / `52d22269…ed1d9`（with 批次）；fresh Release 重建 47.1 / 47.07 / 47.20 s。
- **已知限制**：括号内换行表达式体 lambda 拒绝；`x is Callable?` 不支持（既有 `is T?` 缺口）；`import lib` 的模块限定 Callable 变量直接作 callee 走 emit 兜底（先赋局部或 `from lib import ...`）；arity TypeError 文案对调（可捕获性与时机正确）；**GC**：native VM 自 2026-12-24 自动垃圾回收批次起**默认自动回收**（闭包/cell 环与长循环分配的工作集不再线性增长，见[原生运行时](/docs/native-runtime/#垃圾回收)）。
- 完整页面：[函数值、lambda 与闭包](/docs/closures/)。

### signal 信号（同步 v1，2026-12-25）

`signal` 让对象声明事件，并在 `emit` 时**同步**调用连接的 `Callable` 处理器：

- **声明**：class / abstract class / trait / interface 内 `signal name(params)`；参数显式类型、无默认/`out`/varargs；signal 不是类型、不是值。
- **四操作**：`sig.emit(args) -> void`、`sig.connect(h: Callable) -> void`、`sig.disconnect(h) -> void`、`sig.is_connected(h) -> bool`；`self.sig`、裸 `sig`、类/抽象类/接口类型接收者。
- **同步发射**：receiver → args 左到右 → 取连接快照 → 按 connect 顺序调用；emit 中 connect 不进本次快照、disconnect 不阻止已快照条目；重复 connect 允许；disconnect 移最先相等条目；handler 异常立即中止剩余并传播（可 `try/except`）；递归 emit 合法。
- **handler**：顶层/静态函数、绑定实例方法、闭包/lambda、不透明 `Callable`；静态可解析签名不符 → `SignalHandlerMismatch`；不透明 handler 运行期只查 Callable 表示+个数，不符抛可捕获 `TypeError`（不做类型复查）；值位置用 signal → `InvalidSignalUse`。
- **组合**：继承、trait 复制（每使用类/每实例独立）、interface 要求（同名+参数逐位相同）、泛型替换、跨模块；每对象惰性连接表 + GC 精确追踪（无全局根、环可回收）。
- **ABI**：host 表 append 97..100（`signal.connect/disconnect/is_connected/snapshot`、`J_HOST_CAP_SIGNAL=1u<<8`、计数 100/9/109、`J_HOST_ABI_VERSION=1`）；**无新 opcode/JTag/JObjKind/`.jbc` tag**；旧 `.jbc`/旧 fixtures 字节不变。固定点 **1,378,183 B / `225E678E81FE6BA4A57AAD63A0A34AAB6ABDE37E8CEB16062CB2A0E8C215E301`**（previous seed 1,310,181 B / `510117…44ec3`）。
- **仅同步**：无 `await sig`、协程 handler、`Task`、事件循环；不透明 handler 只查个数（closures D-03 收窄）；`Signal[T]`/反射/序列化/一次性连接/跨线程非目标。
- 完整页面：[signal 信号（同步 v1）](/docs/signal/)；契约与集成报告见仓库 `docs/JADEER_SIGNAL_CONTRACT.md`、`docs/JADEER_SIGNAL_INTEGRATION_REPORT_2026-12-25.md`。

### 调用语法增强

函数可以声明带默认值的参数，调用时可以写关键字实参、用 `*args`/`**kwargs` 接收可变数量的实参、用 `out` 参数写回结果，或用 `*`/`**` 展开 Array/Tuple/Dictionary：

```jadeer
func greet(name: String, greeting: String = "你好") -> String:
    return greeting + "，" + name

func add(a: int, b: int = 10) -> int:
    return a + b

func main() -> void:
    print(greet("Jadeer"))
    print(add(4, b = 5))
    var xs: Array[int] = [1, 2]
    print(add(*xs))
```

```text
你好，Jadeer
9
3
```

默认表达式限于默认常量表达式并且每次调用新鲜；`out` 按参数声明顺序写回、被调抛异常时不写回；含 spread 调用的绑定错误抛可捕获的 `TypeError`；`any` 动态调用只保留纯位置调用。完整规则、v1 边界与诊断见[调用语法增强](/docs/call-syntax/)。

### 异常处理

用 `try` / `except` / `else` / `finally` 接住错误，用 `raise` 抛出异常；内置 19 个异常类（`ValueError`、`TypeError`、`OSError` 等，按继承链匹配），也可以声明继承异常类的用户异常类：

```jadeer
func parse(s: String) -> int:
    try:
        return int(s)
    except ValueError as e:
        raise ValueError.new("bad input: " + s) from e

func main() -> void:
    try:
        print(parse("42"))
        print(parse("x"))
    except ValueError as e:
        print("caught: " + e.message)
```

没有裸 `except:`（catch-all 写 `except BaseException:`）；未捕获的异常以 `Uncaught <类>: <message>` + `at <函数>:<行>` 终止程序，退出码 1。
运行期故障（除零、越界等）与 `assert` 的 `AssertionError` 边界见[异常处理](/docs/exceptions/)。

### 编译器由语言自己写成

Jadeer 的编译器是用 Jadeer 编写的。它能编译自己，而且已经达到了**固定点**：编译器编译自己得到的结果，与再编译一次得到的结果逐字节相同。

```text
stage1 ──编译──► stage2 ──编译──► stage3
                 └──── 两者完全相同 ────┘
```

这意味着这门语言不依赖任何其他语言就能持续发展。详见[自举编译器](/docs/selfhost-compiler/)。

## 从源码到运行

写好的程序经过两个步骤变成可以运行的东西：

```text
hello.jde  ──编译──►  hello.jbc  ──运行──►  输出
（源码）              （字节码）             （原生虚拟机）
```

1. **编译**：编译器检查程序，把它翻译成字节码镜像 `.jbc`。
2. **运行**：原生虚拟机加载镜像并执行。

虚拟机用 C 语言编写，带有垃圾回收，因此不需要手动管理内存。

## 一个完整的程序

下面的程序用到了本页提到的多个特性：

```jadeer title="guests.jde"
class Guest:
    var name: String = ""
    var visits: int = 0

    func _init(name0: String) -> void:
        self.name = name0

func main() -> void:
    var guests: Dictionary[String, int] = {}

    var names: Array[String] = ["小明", "小红", "小明"]
    for name in names:
        if name in guests:
            guests[name] += 1
        else:
            guests[name] = 1

    for name in guests:
        print(name, guests[name])
```

```text
小明 2
小红 1
```

## 接下来

- 想马上动手：[快速开始](/docs/getting-started/)
- 想系统学习语法：[基础语法](/docs/syntax-basics/)
- 想知道什么能用、什么不能用：[路线图与限制](/docs/roadmap/)
- 想看类型与抽象能力：[泛型与抽象类型](/docs/generics-abstractions/)
