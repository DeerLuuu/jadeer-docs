---
title: 函数与可空安全
description: 声明与调用函数，以及用可空类型 T? 表示"可能没有值"。
section: 语言指南
order: 3
updated: 2026-12-24
---

本页介绍如何声明函数，以及如何用可空类型表示一个可能不存在的值。

## 声明函数

用 `func` 声明函数。每个参数都要写类型，返回值写在 `->` 之后：

```jadeer
func add(a: int, b: int) -> int:
    return a + b

func shout(message: String) -> void:
    print(message + "!")
```

| 写法 | 含义 |
|---|---|
| `-> int` | 返回一个 `int` |
| `-> void` | 不返回值，可以省略 `return` |
| `-> int?` | 返回 `int` 或 `null` |

## 调用函数

```jadeer
func main() -> void:
    var sum: int = add(3, 4)
    shout("你好")
    print(sum)
```

```text
你好!
7
```

实参的个数与类型必须与声明一致。个数不符会产生 `CallArgumentCount` 诊断，类型不符会产生 `CallArgumentType` 诊断。还可以用默认参数、关键字实参、可变参数、`out` 参数与实参展开调用函数，见[调用语法增强](/docs/call-syntax/)。

## 递归

函数可以调用自身：

```jadeer
func fib(n: int) -> int:
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)

func main() -> void:
    print(fib(10))        # 55
```

## 可空类型

在类型后加 `?`，表示这个位置的值也可以是 `null`。`null` 表示"没有值"。

```jadeer
var hit: int? = 5
var miss: int? = null
```

非可空的类型**不能**接受 `null`，下面这行无法通过编译：

```jadeer
var n: int = null        # 诊断：cannot assign null to int
```

## 何时使用可空类型

可空类型最常用于"查找可能失败"的场景：

```jadeer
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

## 判断是否为 null

用 `==` 和 `!=` 判断一个可空值是不是 `null`：

```jadeer
func main() -> void:
    var value: int? = find([3, 8], 5)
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

```jadeer
func main() -> void:
    var v: int? = 5
    if v != null:
        var n: int = v + 1      # 这里 v 的类型是 int
        print(n)                # 6
    else:
        print("null")
```

支持这些条件形式（`v` 必须是**局部 `var` 或参数**）：

- `v != null`、`v == null`（`null != v`、`null == v` 同样可以）；
- `not (v == null)`、`not (v != null)`（`not` 后需要括号）；
- 用 `and` / `or` 组合，例如 `if v != null and v > 0:`、`while v != null:`；
- `if` / `elif` / `else` 的分支，以及早退守卫：

```jadeer
func get_or_zero(v: int?):
    if v == null:
        return 0                # 早退之后，v 在本函数后续是 int
    return v + 1
```

- 收窄之后，`v` 可以参与算术、比较、取下标、访问字段或调用方法、赋给非空变量、传给非空参数、作为非空值返回。
- 对 `v` **赋值或复合赋值**后，收窄事实复位（重新变成 `T?`）。
- 分支汇合时，只有在**每条路径**都持有的事实才保留；循环结束后按声明类型 `T?` 处理。

:::warning 复合赋值本身不能用在可空变量上
`v += 1` 在收窄分支里也会被拒绝，产生 `InvalidOperator: invalid operand types for compound assignment`。原因是复合赋值的左值按**声明类型** `int?` 处理，而 `int?` 不支持算术。需要自增时，先取出一个非空值，或者用普通赋值：

```jadeer
if v != null:
    var n: int = v + 1        # 可以：右侧的 v 已收窄
    v = n                     # 可以：普通赋值
```
:::

收窄只发生在下面这些地方，其它位置仍按可空类型检查：

| 可以收窄 | 不会收窄 |
|---|---|
| 局部 `var` 与函数参数 | 字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部、模块级变量 |

:::note 不支持的写法
`is null` / `is not null` 不是 Jadeer 的语法（`null` 不是类型名）。`is T` 为真分支的**类型收窄**自 2026-12-23 模式匹配批次起支持：`if a is Dog: a.speak()`（以及 `match` 守卫 `case n if n is Dog:`）的臂体里 `a`/`n` 收窄为 `Dog`，见[模式匹配](/docs/match-case/)。三元表达式 `a if cond else b` 不会触发收窄。
:::

## 没有收窄时的规则

| 操作 | 示例 | 是否可用 |
|---|---|---|
| 与 `null` 比较 | `v == null`、`v != null` | 可以 |
| 与同类型的值比较 | `v == 5`、`v != other` | 可以 |
| 输出 | `print(v)` | 可以（`null` 输出 `null`） |
| 赋值与传递 | `var w: int? = v`、`f(v)` | 可以 |
| 放进容器 | `[1, null, 3]` | 可以 |
| 算术运算 | 未收窄的 `v + 1` | 不可以（收窄后可以） |
| 下标与方法调用 | 未收窄的 `d["k"]`、`s.len()` | 不可以（收窄后可以） |
| 赋给非可空变量 | 未收窄的 `var n: int = v` | 不可以（收窄后可以） |

:::note 可空容器也要先收窄
可空的数组、字典等不能直接下标或调用方法，会产生 `NullableAccess` 诊断。用 `if d != null:`（局部/参数）收窄后即可使用：

```jadeer
var d: Dictionary[String, int]? = {"a": 1}
if d != null:
    var v: int = d["a"]         # 可以
```
:::

## 可空字段

类的字段也可以是可空的，并用 `= null` 作为初始值：

```jadeer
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

## 条件表达式

`a if 条件 else b` 根据条件选择两个值中的一个。`null` 可以作为其中一支，此时结果的类型是可空的：

```jadeer
var flag: bool = true
var v: int? = 5 if flag else null
var w: int? = null if flag else 5
print(v, w)             # 5 null
```

## 类型测试

`is` 判断一个值是否属于某个类型，`as` 把它转换为那个类型。目标类型可以是类或枚举。

```jadeer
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

`is not` 是 `is` 的否定形式。

:::note 目标类型只能是类或枚举
`as` 不能用于 `int`、`String` 等基本类型，也不能用于可空类型。
:::

## 下一步

- [类型与容器](/docs/types-collections/)：数组、字典、集合与元组。
- [类与继承](/docs/classes/)：类、字段与继承。

## 与闭包 / Callable 的关系（2026-12-24）

函数值用不透明类型 `Callable` 表示，可空写作 `Callable?`（局部/参数流收窄、`as Callable?` 失败得 `null`）。详情见[函数值、lambda 与闭包](/docs/closures/)。
