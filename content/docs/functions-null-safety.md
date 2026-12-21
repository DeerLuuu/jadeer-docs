---
title: 函数与可空安全
description: 声明与调用函数，以及用可空类型 T? 表示"可能没有值"。
section: 语言指南
order: 3
updated: 2026-12-21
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

实参的个数与类型必须与声明一致。个数不符会产生 `CallArity` 诊断，类型不符会产生 `CallArgType` 诊断。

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

## 可空值可以做什么

| 操作 | 示例 | 是否可用 |
|---|---|---|
| 与 `null` 比较 | `v == null`、`v != null` | 可以 |
| 与同类型的值比较 | `v == 5`、`v != other` | 可以 |
| 输出 | `print(v)` | 可以 |
| 赋值与传递 | `var w: int? = v`、`f(v)` | 可以 |
| 放进容器 | `[1, null, 3]` | 可以 |
| 算术运算 | `v + 1` | 不可以 |
| 下标与方法调用 | `d["k"]`、`s.len()` | 不可以 |
| 赋给非可空变量 | `var n: int = v` | 不可以 |

:::warning 判空之后不会自动收窄
即使写过了 `if v == null: … else: …`，在 `else` 分支里 `v` 的类型**依然是** `int?`。把它赋给 `int` 变量会产生 `TypeMismatch`：

```jadeer
var v: int? = 5
if v == null:
    pass
else:
    var n: int = v        # 诊断：cannot assign int? to int
```

当前版本还没有提供把可空值"取出"为非空值的通用方法。可空值主要用于表示"有或没有"，并参与比较与传递。
:::

:::note 可空容器不能直接使用
可空的数组、字典等不能直接下标或调用方法，会产生 `NullableAccess` 诊断：

```jadeer
var d: Dictionary[String, int]? = {"a": 1}
var v: int = d["a"]       # 诊断：nullable value must be narrowed before indexing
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
