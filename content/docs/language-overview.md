---
title: 语言概览
description: Jadeer 是一门什么样的语言：类型、容器、类与抽象、模式匹配、with、signal、函数值、调用语法与异常，以及源码如何变成可运行的程序。
section: 语言指南
order: 1
updated: 2026-12-27
---

Jadeer 是一门面向本地软件的静态类型编程语言。它的源码编译为字节码，再由原生虚拟机执行。

本页用简短的示例带你走一遍语言的主要能力，详细规则由各专题页面说明；想按项目动手练习，可以从[教程 1：词频统计](/docs/tutorial-wordcount/)开始。

## 特点

### 静态类型，默认非空

Jadeer 是静态类型语言，编译器会在编译时检查类型是否匹配。带初值的 `var` 与 `const` 可以省略类型标注，由初始值推断类型：

```jadeer
var count = 0                  # 推断为 int
const LIMIT = 3                # 推断为 int
var name: String = "Jadeer"    # 也可以显式写出类型
```

类型一旦确定便不再改变：`count` 是 `int`，之后写 `count = 2.0` 会报 `TypeMismatch`，不会隐式转换。没有初值时必须写明类型（`var x` 报 `MissingType`）；空数组与空字典字面量推断不出元素或值类型（`var xs = []` 报 `ArrayElementTypeUnresolved`，`var d = {}` 报 `EmptyContainerTypeUnresolved`），要写成 `var xs: Array[int] = []`、`var d: Dictionary[String, int] = {}`。`var x = null` 会推断为 `null` 类型，之后不能赋 `int`；需要可空整数时请写 `var x: int? = null`。

函数的返回类型可以省略，省略时相当于 `void`（在省略返回类型的函数里返回具体值会报 `ReturnTypeMismatch`）；lambda 与 signal 的参数类型必须显式写出。

类型默认不能为 `null`。需要表示“可能没有值”时，在类型后面加 `?`：

```jadeer
var maybe: int? = null
```

这样，空值问题会在编译时暴露，而不是留到运行时。判空之后（如 `if maybe != null:`），局部变量与参数会被自动收窄为非空类型（流敏感收窄）；字段、下标等不会自动收窄。详见[函数与可空安全](/docs/functions-null-safety/)；实践见[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)。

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

函数、类、`if` / `elif` / `else`、`while` / `for` 以及 `match` 的代码块都使用同样的缩进规则。详见[基础语法](/docs/syntax-basics/)；入门练习见[教程 1：词频统计](/docs/tutorial-wordcount/)。

### 内置容器与 Range

数组、字典、集合与元组都是语言的一部分，都带有类型检查：

```jadeer
var xs: Array[int] = [1, 2, 3]
var scores: Dictionary[String, int] = {"a": 90, "b": 80}
var seen: Set[int] = {1, 2, 3}
var point: Tuple[int, int] = (3, 4)
```

除了这四种容器，还有惰性的整数范围 `Range`：`Range(0, 3)` 在迭代时才依次产生 `0`、`1`、`2`，不会像 `range(3)` 那样立刻生成一个 `Array[int]`。`for` 可以直接遍历 `Range`。详见[类型与容器](/docs/types-collections/)；实践见[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)。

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

子类可以覆写父类的方法，调用时总是执行对象实际所属的类的方法。类还支持 `static var` / `static func`、类内 `const` 常量，以及用 `super.method(...)` 调用父类实现。详见[类与继承](/docs/classes/)；实践见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)。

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

```text
hi
P:p
```

泛型采用类型擦除（`Box[int]` 与 `Box[String]` 运行期同一类）；抽象类不可实例化，具体子类必须实现抽象方法；trait 成员被复制进使用类，每个使用类各自拥有静态字段与常量；接口可以 `extends` 与 `implements`，支持属性要求、显式实现与动态分派。完整规则与边界见[泛型与抽象类型](/docs/generics-abstractions/)；实践见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)。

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

```text
small
```

`match` 是语句（不是表达式）；subject 只求值一次；每个 `case` 臂结束后不会贯穿到下一臂；绑定只在所属臂的守卫与臂体可见且只读。编译器检查穷尽性与不可达臂。完整规则、诊断与边界见[模式匹配 match / case](/docs/match-case/)；实践见[教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)。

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

```text
enter
body 7
exit
enter
enter
two managers
exit
exit
```

- 管理器是一个提供 `_enter()`（零参数）与 `_exit(error: BaseException?) -> bool` 的类；协议只认这两个名字，沿继承链查找、按实际类虚分派，trait `uses` 复制来的成员也可用。
- 多个管理器用逗号分隔：进入从左到右（求值与 `_enter` 逐条目交错），退出从右到左。
- 异常路径上任一 `_exit` 返回 `true` 即抑制当前异常（其余已进入条目的 `_exit` 仍执行并收到同一异常）；`_exit` 自身抛出异常会替换当前异常并复位抑制。
- `return` / `break` / `continue` 穿过 `with` 时同样执行 `_exit(null)`，返回值无效。
- 进入后续管理器失败时，失败条目自身不调用 `_exit`，已进入的条目逆序以该异常退出。
- 当前限制：`any` 类型的管理器被拒绝（先用 `is` 收窄到具体类）；`with` 的别名只读（赋值、`+=`、作为 `out` 实参都会被拒绝）；接口、未收窄的可空值、无界类型参数等静态类型不是用户类时报 `InvalidContextManager`。

完整规则、诊断与边界见[上下文管理 with](/docs/with/)；实践见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)。

### 函数值、lambda 与闭包

`Callable` 是可以当作值存放和传递的函数句柄：顶层/导入函数、静态方法、绑定实例方法与 lambda 都可以赋给它。绑定方法引用会静态解析目标并绑定接收者，不做虚分派。调用一个静态类型为 `Callable` 的值称为**动态调用**：

- **动态调用**：结果静态类型是 `any`；实参按源码顺序求值后检查个数，个数不符抛可捕获的 `TypeError`（不进入目标体）。只接受纯位置实参，目标只能是普通必填位置形参；运行期只查个数，不复查实参类型。
- **lambda**：写作 `func(x: T) -> R: 表达式` 或换行的缩进块体；参数与返回类型必须显式写出，只接受普通必填位置参数。
- **闭包捕获**：按引用共享，可以捕获外层局部变量与 `self`；`for` 循环变量每轮是新绑定。捕获 `out` 形参或捕获点尚未赋值的变量会被编译器拒绝。
- **类型测试与转换**：`is Callable`、`as Callable` 与 `as Callable?` 可用；`x is Callable?` 当前不支持。
- **相等与打印**：`Callable` 之间可以比较相等，可以 `print`（如 `<function f>`）；它不可哈希，也不能直接用于条件判断、`raise` 或 `const`。

完整规则、捕获语义与边界见[函数值、lambda 与闭包](/docs/closures/)；实践见[教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)。

### signal 信号

`signal` 让对象声明事件，并在 `emit` 时**同步**调用连接的 `Callable` 处理器：

- **声明**：在 class / abstract class / trait / interface 内写 `signal name(params)`；参数必须显式写出类型，只接受普通、必填的位置参数，不能用默认值、`out`、`*args` 或 `**kwargs`。signal 名不是类型，也不能当作值使用。
- **四个操作**：`sig.emit(args) -> void`、`sig.connect(h: Callable) -> void`、`sig.disconnect(h) -> void`、`sig.is_connected(h) -> bool`；接收者可以是实例、`self`、裸 signal 名，或类/抽象类/接口类型的值。
- **同步发射**：先求值接收者与实参，再取连接快照，按连接顺序调用。本次 `emit` 中新增的连接不会加入当前调用，断开也不影响已取的快照；重复连接允许；`disconnect` 移除最先匹配的处理器；处理器抛出的异常会中止剩余调用并向外传播；递归 `emit` 是合法的。`is_connected` 读取当前连接表。
- **处理器**：顶层/导入函数、静态方法、绑定实例方法、lambda/闭包或不透明 `Callable`。静态可解析的签名不符报 `SignalHandlerMismatch`；不透明 `Callable` 处理器在运行期只检查参数个数，不符抛可捕获的 `TypeError`。
- **组合**：signal 可以随继承共享，可随 trait 的 `uses` 复制、作为 interface 的要求，也可出现在泛型类/接口中按类型实参替换；跨模块的类同样可以使用。每个对象各自维护连接表。
- **仅同步**：signal 不接入事件循环——不能 `await sig`，处理器也不能是协程，也没有跨线程投递；`Signal[T]`、反射、序列化、一次性连接与优先级等不在当前范围内。

完整语义、诊断与示例见[signal 信号](/docs/signal/)；实践见[教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)。

### 异步：Task、await 与事件循环

函数体里出现 `await` 就成为协程，调用它得到 `Task[T]`，`await` 等待并取出结果。任务是惰性的（调用不执行函数体），`spawn[T]` 把任务放到后台，`sleep` 与 `yield_now` 让出执行权；整个程序是单线程协作式的，`sleep` 只推进虚拟时钟。

```jadeer title="async_demo.jde"
from std.async import spawn, sleep, yield_now

func worker(name: String, ms: int) -> void:
    print(name, "start")
    await sleep(ms)
    print(name, "end")

func main() -> void:
    spawn[void](worker("A", 30))
    spawn[void](worker("B", 10))
    await yield_now()
    print("main")
```

```text
A start
B start
main
B end
A end
```

完整规则（`await` 的限制、异常传播、退出码与诊断）见[异步：Task、await 与事件循环](/docs/async/)；实践见[教程 7：异步任务与事件循环](/docs/tutorial-async/)。

### 调用语法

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

默认表达式必须是默认常量表达式，并且每次调用重新构造；关键字实参必须写在位置实参之后；`*args` 在函数体内是 `Tuple[T, ...]`，`**kwargs` 是 `Dictionary[String, T]`；`out` 实参必须是类型精确匹配的可写左值，正常返回时写回、被调抛异常时不写回；含 spread 调用的绑定错误抛可捕获的 `TypeError`。完整规则、诊断与当前边界见[调用语法](/docs/call-syntax/)；实践见[教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)。

### 异常处理

用 `try` / `except` / `else` / `finally` 接住错误，用 `raise` 抛出异常；内置 19 个异常类（`ValueError`、`TypeError`、`OSError` 等，按继承链匹配），也可以声明继承异常类的用户异常类：

```jadeer
func parse(s: String) -> int:
    if len(s) == 0:
        raise ValueError.new("bad input: " + s)
    for c in s:
        if c < "0" or c > "9":
            raise ValueError.new("bad input: " + s)
    return int(s)

func main() -> void:
    try:
        print(parse("42"))
        print(parse("x"))
    except ValueError as e:
        print("caught: " + e.message)
```

```text
42
caught: bad input: x
```

没有裸 `except:`（catch-all 写 `except BaseException:`）；未捕获的异常以 `Uncaught <类>: <message>` + `at <函数>:<行>` 终止程序，退出码 1。

:::warning 转换失败不是 ValueError
`int("abc")` 这类转换失败抛出宿主异常 `HostBadArg`：若未捕获，程序以 `Uncaught HostBadArg: conv.int: bad-arg` 失败（退出码 1），`except ValueError` 接不住它，但 `except HostBadArg` / `except HostError` 可以接住，`finally` 仍会执行。先校验输入，再调用转换函数；或者把校验失败写成自己的 `raise ValueError`，就像上面的 `parse` 那样。
:::

运行期故障（除零、越界等）、`assert` 的 `AssertionError` 与宿主异常的边界见[异常处理](/docs/exceptions/)；实践见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)。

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
- 想跟着做项目：[教程 1：词频统计](/docs/tutorial-wordcount/)起步，全部教程见[文档总览](/docs/)
- 想系统学习语法：[基础语法](/docs/syntax-basics/)
- 想知道什么能用、什么不能用：[路线图与限制](/docs/roadmap/)
- 想看类型与抽象能力：[泛型与抽象类型](/docs/generics-abstractions/)
