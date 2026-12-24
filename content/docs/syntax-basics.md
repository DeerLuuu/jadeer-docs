---
title: 基础语法
description: Jadeer 的缩进规则、注释、变量、运算符、控制流与函数。
section: 语言指南
order: 2
updated: 2026-12-21
---

Jadeer 是一门静态类型语言。它的语法接近 Python：用缩进划分代码块，每条语句占一行，没有分号，也没有花括号。

## 文件与缩进

源文件的扩展名是 `.jde`。代码块由冒号 `:` 引入，之后的每一行都要缩进：

```jadeer
func add(a: int, b: int) -> int:
    return a + b
```

- 使用 **4 个空格**缩进，不要混用制表符与空格。
- 一行写一条语句，行尾不加分号。
- 条件与循环的代码块同样用缩进表示。

## 注释

以 `#` 开头的内容是注释，直到行尾：

```jadeer
# 计算两点之间的距离
func distance(x: int, y: int) -> int:
    return x * x + y * y    # 行尾注释
```

## 变量与常量

用 `var` 声明变量，用 `const` 声明常量。**类型必须写明**：

```jadeer
var total: int = 0
var name: String = "Jadeer"
const LIMIT: int = 100
```

| 关键字 | 用途 | 能否重新赋值 |
|---|---|---|
| `var` | 变量 | 能 |
| `const` | 编译期常量 | 不能 |

变量可以先声明、之后再赋值。但读取之前必须已经赋过值：

```jadeer
var pending: int

if LIMIT > 0:
    pending = LIMIT

print(pending)
```

:::note 常量的类型
`const` 不能是 `Array`、`Dictionary` 或 `Set`，因为这些容器可以在运行时被修改。只包含标量的 `Tuple` 可以作为常量。
:::

## 类型

| 类型 | 说明 | 示例 |
|---|---|---|
| `int` | 整数，大小不受限制 | `42`、`-7` |
| `float` | 64 位浮点数 | `3.14`、`1.0e3` |
| `bool` | 布尔值 | `true`、`false` |
| `String` | Unicode 字符串 | `"你好"` |
| `Array[T]` | 数组 | `[1, 2, 3]` |
| `Dictionary[K, V]` | 字典 | `{"a": 1}` |
| `Set[T]` | 集合 | `{1, 2}` |
| `Tuple[...]` | 元组 | `(1, "a")` |
| `T?` | 可以为 `null` 的类型 | `int?` |
| `void` | 函数不返回值 | — |

容器类型详见[类型与容器](/docs/types-collections/)。

## 运算符

```jadeer
func main() -> void:
    print(7 + 3, 7 - 3, 7 * 3, 7 // 2, 7 % 2, 2 ** 8)
    print(1 < 2, 2 <= 2, 3 > 4, 3 != 4, 5 == 5)
    print(true and false, true or false, not true)
```

输出：

```text
10 4 21 3 1 256
true true false true true
false true false
```

| 类别 | 运算符 |
|---|---|
| 算术 | `+` `-` `*` `/` `//` `%` `**` |
| 比较 | `==` `!=` `<` `<=` `>` `>=` |
| 逻辑 | `and` `or` `not` |
| 位运算 | `&` `\|` `^` `~` `<<` `>>` |
| 成员测试 | `in` `not in` |

- `/` 是真除法，结果为 `float`；`//` 是整数除法。
- `and` 与 `or` 会短路求值。
- `+` 也可以用来拼接字符串。
- `in` 用于判断数组、字典、集合、元组或字符串是否包含某个值。

## 赋值

除 `=` 外，还可以使用复合赋值：

```jadeer
var n: int = 1
n += 5      # n 为 6
n *= 2      # n 为 12
n -= 2      # n 为 10
```

复合赋值可以作用于变量、字段，以及数组和字典的元素：

```jadeer
var xs: Array[int] = [1, 2]
xs[0] += 10         # xs 为 [11, 2]

var d: Dictionary[String, int] = {"a": 1}
d["a"] *= 3         # d["a"] 为 3
```

## 条件

```jadeer
func grade(score: int) -> String:
    if score >= 90:
        return "A"
    elif score >= 60:
        return "B"
    else:
        return "C"
```

条件必须是 `bool` 类型，其他值不会被当作真假。

## 循环

### while

```jadeer
func main() -> void:
    var i: int = 0
    while i < 3:
        print(i)
        i += 1
```

```text
0
1
2
```

### for

`for` 用来遍历数组、字典与集合：

```jadeer
func main() -> void:
    var xs: Array[int] = [10, 20, 30]
    for x in xs:
        print(x)

    var d: Dictionary[String, int] = {"a": 1, "b": 2}
    for key in d:
        print(key, d[key])
```

```text
10
20
30
a 1
b 2
```

| 遍历对象 | 得到 |
|---|---|
| `Array[T]` | 每个元素 |
| `Dictionary[K, V]` | 每个键 |
| `Set[T]` | 每个元素 |

配合 `range` 可以按次数循环：

```jadeer
for i in range(3):
    print(i)        # 依次输出 0、1、2
```

### break 与 continue

- `break` 立即结束当前循环。
- `continue` 跳过本次迭代的剩余部分。

### pass

`pass` 是空语句，用于暂时留空一个代码块：

```jadeer
func todo() -> void:
    pass
```

## 模式匹配 `match`

`match` 是语句：按模式给一个值分类，只执行第一个命中的 `case` 臂。

```jadeer
func describe(x: int) -> String:
    match x:
        case 0:
            return "zero"
        case 1 | 2:
            return "small"
        case n if n < 0:
            return "negative"
        case _:
            return "other"

func main() -> void:
    print(describe(2))
```

- `match <subject>:` 后必须换行并缩进写至少一个 `case <pattern> [if <guard>]:` 臂；没有单行臂体。
- `match` 不是表达式（没有值）；subject 只求值一次；命中一个臂后不贯穿。
- 模式有字面量、通配 `_`、capture（单个名字）、枚举成员 `Color.Red`、OR `|`、`as`、数组 `[...]`（含 `*rest`）、固定 Tuple、映射 `{"k": p}`（含 `**rest`）、类字段 `P(x = 1)` 与空括号类型测试 `P()`/`I()`。
- 守卫必须是 `bool`；守卫为假继续下一臂。
- `match` 必须**穷尽**（`_`/capture 兜底，或枚举成员全部覆盖）；否则报 `MatchNotExhaustive`。不可达臂报 `UnreachableMatchArm`。

完整规则（穷尽性算法、不可达的两条规则、绑定作用域/只读、与 nullable/泛型/异常的交互、诊断码与 v1 边界）见[模式匹配 match / case](/docs/match-case/)。

## 上下文管理 `with`

`with` 让一个对象在代码块开始时进入、结束时自动清理。管理器类提供 `_enter` / `_exit` 方法：

```jadeer
class Scope:
    func _enter() -> int:
        print("enter")
        return 7
    func _exit(error: BaseException?) -> bool:
        print("exit")
        return false

func main() -> void:
    with Scope.new() as v:
        print("body", v)
```

- `with <expr> [as name]:` 后必须换行并缩进写代码块；`with` 是语句，不是表达式。
- 多个管理器用逗号：`with a as x, b as y:`——进入从左到右，退出从右到左。
- `as` 绑定的类型是 `_enter` 的返回类型，只在 `with` 块内可见且只读。
- `_exit(error: BaseException?) -> bool` 在异常离开时收到异常对象；返回 `true` 抑制异常，`false` 继续传播。`_exit` 自己抛异常会替换当前异常。
- `return` / `break` / `continue` 离开 `with` 时也会调用 `_exit(null)`。

完整规则（协议签名、异常抑制/替换/进入失败清理、与 try/return/break/continue 的交互、诊断码与 v1 边界）见[上下文管理 with](/docs/with/)。

## 函数

用 `func` 声明函数。参数与返回值都要写明类型：

```jadeer
func greet(name: String) -> String:
    return "你好, " + name

func main() -> void:
    print(greet("Jadeer"))
```

- 不返回值的函数写作 `-> void`，可以省略 `return`。
- 函数可以递归调用。
- 程序的入口是 `main` 函数。

```text
你好, Jadeer
```

## 调用函数时使用参数名

调用函数时可以写上参数名，此时参数的顺序可以任意：

```jadeer
func sub(a: int, b: int) -> int:
    return a - b

func main() -> void:
    print(sub(a=10, b=3))
    print(sub(b=3, a=10))
```

```text
7
7
```

参数名写错会产生 `UnknownKeywordArgument` 诊断，缺少参数会产生 `CallArgumentCount` 诊断。默认参数、`*args`/`**kwargs`、`out` 参数与实参展开见[调用语法增强](/docs/call-syntax/)。

:::note 只有自己定义的函数可以这样调用
`assert`、`print`、`len` 这类内建函数与标准库函数不接受参数名，写了会产生 `UnknownKeywordArgument` 诊断。调用它们时只能按位置传参。
:::

## 下一步

- [函数与可空安全](/docs/functions-null-safety/)：可空类型与 `null` 的处理。
- [类型与容器](/docs/types-collections/)：数组、字典、集合与元组。

## 函数值、lambda 与闭包（2026-12-24）

函数也可以作为值传递：`var f: Callable = double`，或用 lambda 表达式 `func(x: int) -> int: x + 1` 定义匿名函数。详见[函数值、lambda 与闭包](/docs/closures/)。
