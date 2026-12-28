---
title: 函数与可空安全
description: 声明与调用函数，用可空类型 T? 表示“可能没有值”，以及流敏感收窄与类型测试。
section: 语言指南
order: 3
updated: 2026-12-27
---

本页介绍如何声明与调用函数，如何用可空类型表示一个可能不存在的值，以及怎样安全地收窄和测试类型。

## 声明与调用函数

用 `func` 声明函数。参数应当写明类型，返回类型写在 `->` 之后：

```jadeer title="functions.jde"
func add(a: int, b: int) -> int:
    return a + b

func shout(message: String) -> void:
    print(message + "!")

func main() -> void:
    var sum: int = add(3, 4)
    shout("你好")
    print(sum)
```

```text
你好!
7
```

| 写法 | 含义 |
|---|---|
| `-> int` | 返回一个 `int` |
| `-> void`（或省略 `->`） | 不返回值，可以省略 `return` |
| `-> int?` | 返回 `int` 或 `null` |

`-> int` 这类非 `void` 函数在每条能到达的路径上都必须 `return`，否则报 `MissingReturn`。实参的个数与类型必须与声明一致：个数不符会产生 `CallArgumentCount` 诊断，类型不符会产生 `CallArgumentType` 诊断。默认参数、关键字实参、可变参数、`out` 参数与实参展开见[调用语法](/docs/call-syntax/)。

:::note 写全参数类型
本页的函数都写明了参数类型。当前编译器不会稳定地拒绝省略类型的形参：它会把该形参当作未知类型，个别简单用法可能通过检查，但稍一使用就可能编译失败（例如 `func show(x): print(x)` 得到 `EmitError: print argument type '' is not supported by dynamic print`）。请不要依赖这种省略。返回类型省略时按 `-> void` 处理；有返回值的函数漏写返回类型会报 `ReturnTypeMismatch`。
:::

## 递归

函数可以调用自身：

```jadeer title="fib.jde"
func fib(n: int) -> int:
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)

func main() -> void:
    print(fib(10))
```

```text
55
```

## 可空类型

在类型后加 `?`，表示这个位置的值也可以是 `null`。`null` 表示“没有值”。

```jadeer title="nullable.jde"
func main() -> void:
    var hit: int? = 5
    var miss: int? = null
    print(hit, miss, miss == null)
```

```text
5 null true
```

非可空的类型**不能**接受 `null`。下面这个文件无法通过编译：

```jadeer title="null-error.jde"
func main() -> void:
    var n: int = null
    print(n)
```

`jadeer check .\null-error.jde` 退出 4，`diagnostics[].code` 为 `TypeMismatch`，消息是 `cannot assign null to int`。

## 何时使用可空类型

可空类型最常用于“查找可能失败”的场景：

```jadeer title="find.jde"
func find(xs: Array[int], target: int) -> int?:
    for x in xs:
        if x == target:
            return x
    return null

func main() -> void:
    var hit: int? = find([3, 8, 12], 8)
    var miss: int? = find([3, 8, 12], 5)
    print(hit, miss)
    print(hit == null, miss == null)
```

```text
8 null
false true
```

想把这些规则放进完整项目里练习，见[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/#t2-8-可空类型流敏感收窄与条件表达式)的“可空类型、流敏感收窄与条件表达式”一节。

## 判断是否为 null

用 `==` 和 `!=` 判断一个可空值是不是 `null`：

```jadeer title="null-check.jde"
func main() -> void:
    var value: int? = null
    if value == null:
        print("没有找到")
    else:
        print("找到了")
```

```text
没有找到
```

## 流敏感收窄：判空之后自动变非空

判空之后，编译器会**在能确定非空的分支里**把可空变量的类型收窄为非空类型：

```jadeer title="narrow.jde"
func main() -> void:
    var v: int? = 5
    if v != null:
        var n: int = v + 1      # 这里 v 的类型是 int
        print(n)                # 6
    else:
        print("null")
```

```text
6
```

支持这些条件形式（`v` 必须是**局部 `var` 或参数**）：

- `v != null`、`v == null`（`null != v`、`null == v` 同样可以）；
- `not (v == null)`、`not (v != null)`（`not` 后需要括号）；
- 用 `and` / `or` 组合，或在 `while` 条件里使用，例如 `if v != null and v > 0:`、`while v != null:`；
- `if` / `elif` / `else` 的分支，以及早退守卫：

```jadeer title="guard.jde"
func get_or_zero(v: int?) -> int:
    if v == null:
        return 0                # 早退之后，v 在本函数后续是 int
    return v + 1

func main() -> void:
    print(get_or_zero(null), get_or_zero(5))
```

```text
0 6
```

- 收窄之后，`v` 可以参与算术、比较、取下标、访问字段或调用方法、赋给非空变量、传给非空参数、作为非空值返回。
- 对 `v` **重新赋值**后，之前的收窄事实失效（例如 `v = 6` 之后直接写 `v + 1` 会报 `InvalidOperator`）。需要继续使用时重新判空，或先保存到非空局部变量并在赋值后重新确认。
- 分支汇合时，只有在**每条路径**都持有的事实才保留；循环结束后按声明类型 `T?` 处理。

:::warning 可空变量不能直接复合赋值
即使写在 `if v != null:` 的分支里，`v += 1` 仍会被拒绝，产生 `InvalidOperator: invalid operand types for compound assignment`。原因是复合赋值的左值按**声明类型** `int?` 处理，而 `int?` 不支持算术。需要更新时先取出一个非空局部变量，再用普通赋值：

```jadeer
if v != null:
    var n: int = v + 1        # 可以：右侧的 v 已收窄
    v = n                     # 可以：普通赋值
```

这里只是片段：`v` 是外层已声明并已判空的 `int?` 局部变量。注意 `v = n` 之后，之前的收窄事实同样会失效。
:::

收窄只发生在下面这些地方，其它位置仍按可空类型检查：

| 可以收窄 | 不会收窄 |
|---|---|
| 局部 `var` 与函数参数 | 字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部、模块级变量 |

:::note is null 不是语法，is Type 可以收窄
`is null` / `is not null` 不是 Jadeer 的语法（`null` 不是类型名）。对引用类型写 `is Type` 时，为真的分支会收窄：例如 `if a is Dog: a.speak()`；`match` 守卫中的 `is` 也会把收窄带进臂体（见[模式匹配 match / case](/docs/match-case/)）。条件表达式 `a if cond else b` 不会触发收窄。
:::

## 没有收窄时的规则

| 操作 | 示例 | 是否可用 |
|---|---|---|
| 与 `null` 比较 | `v == null`、`v != null` | 可以 |
| 与同类型的值比较 | `v == 5`、`v != other` | 可以 |
| 输出 | `print(v)` | 可以（`null` 输出 `null`） |
| 赋值与传递 | `var w: int? = v`、`f(v)` | 可以 |
| 放进容器 | `[1, null, 3]`（配合 `Array[int?]`） | 可以 |
| 算术运算 | 未收窄的 `v + 1` | 不可以（`InvalidOperator`；收窄后可以） |
| 下标与方法调用 | 未收窄的 `d["k"]`、`s.trim()` | 不可以（`NullableAccess`；收窄后可以） |
| 赋给非可空变量 | 未收窄的 `var n: int = v` | 不可以（`TypeMismatch`；收窄后可以） |

:::note 可空容器也要先收窄
可空的数组、字典等不能直接下标或调用方法，会产生 `NullableAccess` 诊断。用 `if d != null:`（局部变量或参数）收窄后即可使用：

```jadeer title="nullable-container.jde"
func main() -> void:
    var d: Dictionary[String, int]? = {"a": 1}
    if d != null:
        var v: int = d["a"]         # 可以
        print(v)
```

```text
1
```
:::

## 可空字段

类的字段也可以是可空的，并用 `= null` 作为初始值：

```jadeer title="node.jde"
class Node:
    var value: int? = null

func main() -> void:
    var node: Node = Node.new()
    print(node.value == null)      # true
    node.value = 7
    print(node.value, node.value == null)
```

```text
true
7 false
```

字段可以正常读写，但**不参与流敏感收窄**。即使写出了 `if node.value != null:`，编译器也不会因此把后续的 `node.value` 当成非空。需要参与收窄时，先把字段值取出到局部变量：

```jadeer title="node-local.jde"
class Node:
    var value: int? = null

func main() -> void:
    var node: Node = Node.new()
    node.value = 7
    var v: int? = node.value
    if v != null:
        print(v + 1)
```

```text
8
```

:::warning 字段不自动收窄
在 `if node.value != null:` 的分支里直接写 `node.value + 1`，会得到 `InvalidOperator: operator cannot be applied to nullable operands`。先赋给局部变量再判空（如上）即可。
:::

## 条件表达式

`a if 条件 else b` 根据条件选择两个值中的一个。`null` 可以作为其中一支，此时结果的类型是可空的：

```jadeer title="conditional.jde"
func main() -> void:
    var flag: bool = true
    var v: int? = 5 if flag else null
    var w: int? = null if flag else 5
    print(v, w)
```

```text
5 null
```

条件必须是 `bool`；这种表达式不会触发可空收窄。

## 类型测试

`is` 判断一个值是否属于某个类型，`is not` 是它的否定；`as` 在运行期类型匹配时取出目标类型的值。它们不是通用的转换函数。

```jadeer title="type-test.jde"
class Animal:
    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    func speak() -> String:
        return "汪"

func describe(a: Animal) -> String:
    if a is Dog:
        var d: Dog = a as Dog
        return "狗: " + d.speak()
    return "动物: " + a.speak()

func main() -> void:
    print(describe(Dog.new()))
    print(describe(Animal.new()))
```

```text
狗: 汪
动物: ...
```

- `is` 的目标可以是类、枚举、接口与 `Callable` 等引用类型（异常类按普通类处理）。标量类型 `int`、`float`、`bool`、`String` 不能作为 `is` 的目标；带 `?` 的目标（例如 `x is Callable?`、`x is int?`）同样不支持。两种情况都报 `InvalidTypeTest`。
- `as` 的目标可以是类、枚举、接口、`Callable`、`Callable?`，以及标量 `int`、`float`、`bool`、`String`。
- `as` 只接受运行期类型匹配的值，不解析字符串，也不在 `int` 与 `float` 之间转换：`var x: any = 5; print(x as int)` 输出 `5`，但同一个 `x` 写 `x as float` 会抛 `TypeError`；`var s: any = "42"; s as int` 也会抛 `TypeError`。需要转换时请用 `float(5)`、`int("42")` 这样的转换函数。

下面是一个标量 `as` 的完整程序：

```jadeer title="as-scalar.jde"
func main() -> void:
    var x: any = 5
    print(x as int)
```

```text
5
```

:::warning as 的失败行为并不完全相同
- 标量 `as` 类型不匹配时抛 `TypeError`，放在 `try` 中可以被 `except TypeError` 捕获。
- `as Callable?` 失败时得到 `null`；`as Callable` 失败时抛可捕获的 `TypeError`。
- 把 `any` 里的对象 `as` 成不相关的类失败时，当前不会进入 `except TypeError`，而是抛出宿主异常 `HostRange`（例如 `any` 实际持有 `Cat` 却写 `as Dog`，得到 `Uncaught HostRange`，退出码 1）。要捕获它需写 `except HostError`（或 `except HostRange`）；未捕获时退出码 1。

因此不要把 `as` 当作可恢复的类型判断：**先用 `is` 确认，再 `as`**。上面的 `describe` 就是这种写法。
:::

`is` 为真时，引用类型会在该分支内收窄：`if a is Dog:` 之后可以把 `a` 当作 `Dog` 使用；`match` 守卫中的 `is` 也有同样效果。条件表达式不会触发收窄。接口与泛型的完整规则见[泛型与抽象类型](/docs/generics-abstractions/)，类型测试的完整教程见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/#t4-5-类型测试as-与类型收窄)。

### Callable 与可空

`Callable` 是函数值的不透明类型，也可以写成可空 `Callable?`。`is Callable` 对任意值合法（非 `Callable` 得到 `false`）；`as Callable` 用于从 `any`、`Callable` 或 `Callable?` 取出 `Callable`，失败时抛可捕获的 `TypeError`；`as Callable?` 失败时得到 `null`；`x is Callable?` 不支持（`InvalidTypeTest`）。

`Callable?` 的局部变量与函数参数同样按 `!= null` 收窄；字段、下标等不参与收窄，未收窄就调用会得到 `NullableAccess`。完整规则见[函数值、lambda 与闭包](/docs/closures/#相等打印is-as)与[教程 3 的 T3-10](/docs/tutorial-functions-and-calls/#t3-10-callable-的相等打印is-与-as)。

## 协程的返回类型

函数体里出现 `await` 时，函数成为协程：声明的返回类型仍然是结果的类型（例如 `-> String`），但调用它得到的是 `Task[String]`，要用 `await` 取回 `String`；返回 `void` 的协程对应 `Task[void]`。可空的任务写成 `Task[T]?`，同样要先判空再 `await`。完整规则见[异步：Task、await 与事件循环](/docs/async/)。

## 下一步

- [类型与容器](/docs/types-collections/)：数组、字典、集合、元组与 `Range`。
- [类与继承](/docs/classes/)：类、字段与继承。
- [教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)：可空类型与流敏感收窄的完整练习。
- [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)：类型测试、收窄、类与异常的综合练习。
