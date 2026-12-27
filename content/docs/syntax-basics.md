---
title: 基础语法
description: Jadeer 的缩进规则、注释、变量、运算符、控制流与函数。
section: 语言指南
order: 2
updated: 2026-12-27
---

Jadeer 是一门静态类型语言。它的语法接近 Python：用缩进划分代码块，每条语句占一行，没有分号，代码块也不用花括号。

## 文件与缩进

源文件的扩展名是 `.jde`。代码块由冒号 `:` 引入，之后的每一行都要缩进。下面是一个完整程序：

```jadeer title="add.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(2, 3))
```

```text
5
```

- 本仓库与文档统一使用 **4 个空格**缩进。语言按缩进层级解析：实测 2 个空格或每组缩进用一个 Tab 也能通过 `jadeer check`，但同一文件混用 Tab 与空格会产生 `MixedIndentation` 等词法错误。选一种并保持一致。
- 一行写一条语句，行尾不加分号；`;` 会产生 `UnexpectedCharacter` 词法错误。
- 条件、循环、函数与模式匹配的代码块都用缩进表示。

## 注释

以 `#` 开头的内容是注释，直到行尾：

```jadeer title="distance.jde"
# 计算两点之间的距离
func distance(x: int, y: int) -> int:
    return x * x + y * y    # 行尾注释

func main() -> void:
    print(distance(3, 4))
```

```text
25
```

## 变量与常量

用 `var` 声明变量，用 `const` 声明常量。类型标注可以写，也可以省略让编译器从初始值推断：

```jadeer title="vars.jde"
const LIMIT: int = 100

func main() -> void:
    var total: int = 0
    var name = "Jadeer"        # 推断为 String
    var pending: int
    pending = LIMIT
    print(total, name, pending)
```

```text
0 Jadeer 100
```

| 关键字 | 用途 | 能否重新赋值 |
|---|---|---|
| `var` | 变量 | 能 |
| `const` | 编译期常量 | 不能 |

- `var total: int = 0` 与 `var total = 0` 都可以；`const LIMIT: int = 100` 与 `const LIMIT = 100` 也都可以。没有类型标注又没有初始值的 `var x` 会报 `MissingType`；`var xs = []` 报 `ArrayElementTypeUnresolved`，`var d = {}` 报 `EmptyContainerTypeUnresolved`，这些情况请写出类型或给出元素初值。
- 类型一旦确定，后续赋值必须相容：`var n = 1` 之后写 `n = 2.0` 会报 `TypeMismatch`。`var x = null` 推断出的类型是 `null` 本身，之后不能赋 `int`；需要可空值请写 `var x: int? = null`。
- `const` 不能是 `Array`、`Dictionary` 或 `Set`（`ConstTypeNotAllowed`），因为这些容器可以在运行时被修改。只包含标量的 `Tuple` 可以作为常量。

变量可以先声明、之后再赋值，但读取之前必须已经赋过值：

```jadeer title="pending.jde"
func main() -> void:
    var pending: int
    pending = 7
    print(pending)
```

```text
7
```

:::warning 读取前必须确定赋值
在赋值之前读取变量会报 `UnassignedLocal`。即使某个分支的条件看起来恒真，编译器也不会把它当作必经路径：`var pending: int` 之后只在 `if LIMIT > 0:` 的分支里赋值，再在 `if` 外读取 `pending`，同样会报 `UnassignedLocal`。请在每条能到达读取点的路径上赋值，或在声明时初始化。
:::

## 类型

| 类型 | 说明 | 示例 |
|---|---|---|
| `int` | 任意精度整数 | `42`、`-7` |
| `float` | 64 位双精度浮点数 | `3.14`、`1.0e3` |
| `bool` | 布尔值 | `true`、`false` |
| `String` | Unicode 字符串 | `"你好"` |
| `Array[T]` | 数组 | `[1, 2, 3]` |
| `Dictionary[K, V]` | 字典 | `{"a": 1}` |
| `Set[T]` | 集合 | `{1, 2}` |
| `Tuple[...]` | 元组 | `(1, "a")` |
| `T?` | 可以为 `null` 的类型 | `int?` |
| `void` | 函数不返回值 | — |

此外还有动态类型 `any`、惰性整数范围 `Range` 与函数值类型 `Callable`。容器与 `Range` 详见[类型与容器](/docs/types-collections/)；`Callable` 见[函数值、lambda 与闭包](/docs/closures/)。

## 运算符

```jadeer title="operators.jde"
func main() -> void:
    print(7 + 3, 7 - 3, 7 * 3, 7 / 2, 7 // 2, 7 % 2, 2 ** 8)
    print(1 < 2, 2 <= 2, 3 > 4, 3 >= 3, 5 == 5, 3 != 4)
    print(true and false, true or false, not true)
    print(6 & 3, 6 | 1, 6 ^ 3, ~1, 1 << 4, 32 >> 3)
    print(2 in [1, 2, 3], 9 not in [1, 2, 3], "ad" in "Jadeer")
```

输出：

```text
10 4 21 3.5 3 1 256
true true false true true true
false true false
2 7 5 -2 16 4
true true true
```

| 类别 | 运算符 |
|---|---|
| 算术 | `+` `-` `*` `/` `//` `%` `**` |
| 比较 | `==` `!=` `<` `<=` `>` `>=` |
| 逻辑 | `and` `or` `not` |
| 位运算 | `&` `\|` `^` `~` `<<` `>>` |
| 成员测试 | `in` `not in` |
| 类型测试 | `is` `is not` `as`（见[类型测试](/docs/functions-null-safety/#类型测试)） |

- `/` 是真除法，结果为 `float`；`//` 是向下取整的除法，两侧都是 `int` 时得到 `int`，有 `float` 参与时得到 `float`。
- `and` 与 `or` 会短路求值；`not` 取反。逻辑运算符要求 `bool` 操作数。
- `+` 也可以用来拼接两个 `String`；位运算只用于整数。
- `in` 判断是否包含：数组与元组看元素，集合看元素，字典看键，字符串看子串；`not in` 是它的否定。
- 赋值时不隐式转换数值类型：`var f: float = 1` 报 `TypeMismatch`，应写 `1.0` 或 `float(1)`。但算术与比较会做数值提升：`1 + 2.0` 得到 `3.0`，`7 // 2.0` 得到 `3.0`，`1 == 1.0` 为 `true`。
- `is` 判断运行期类型，`as` 在类型匹配时取出目标类型的值；适用的目标和失败行为见[类型测试](/docs/functions-null-safety/#类型测试)。
- 条件表达式写成 `a if 条件 else b`，按条件选择两个值之一；条件必须是 `bool`。

## 赋值

除 `=` 外，还可以使用复合赋值：

```jadeer title="assign.jde"
class Counter:
    var n: int = 0

func main() -> void:
    var n: int = 1
    n += 5
    n *= 2
    n -= 2
    var xs: Array[int] = [1, 2]
    xs[0] += 10
    var d: Dictionary[String, int] = {"a": 1}
    d["a"] *= 3
    var c: Counter = Counter.new()
    c.n += 4
    print(n, xs, d["a"], c.n)
```

```text
10 [11, 2] 3 4
```

复合赋值可以作用于变量、字段，以及数组和字典的元素。`n` 从 1 出发，依次 `+= 5`、`*= 2`、`-= 2` 后得到 10；`xs[0]` 变成 11，`d["a"]` 变成 3，字段 `c.n` 变成 4。

## 条件

```jadeer title="grade.jde"
func grade(score: int) -> String:
    if score >= 90:
        return "A"
    elif score >= 60:
        return "B"
    else:
        return "C"

func main() -> void:
    print(grade(95), grade(70), grade(30))
    var score: int = 75
    var label: String = "及格" if score >= 60 else "不及格"
    print(label)
```

```text
A B C
及格
```

条件必须是 `bool` 类型，其他值不会被当作真假：`if 1:` 会报 `InvalidCondition`。条件表达式 `a if 条件 else b` 的条件同样必须是 `bool`，且它不会触发可空收窄。

## 循环

### while

```jadeer title="while.jde"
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

`for` 可以遍历数组、字典、集合、字符串与 `Range`：

```jadeer title="loops.jde"
func main() -> void:
    var xs: Array[int] = [10, 20, 30]
    for x in xs:
        print("array", x)

    var d: Dictionary[String, int] = {"a": 1, "b": 2}
    for key in d:
        print("dict", key, d[key])

    var s: Set[int] = {1, 2, 2}
    for v in s:
        print("set", v)

    for c in "hé":
        print("str", c)

    for i in Range(1, 5, 2):
        print("range", i)
```

```text
array 10
array 20
array 30
dict a 1
dict b 2
set 1
set 2
str h
str é
range 1
range 3
```

| 遍历对象 | 得到 |
|---|---|
| `Array[T]` | 每个元素 |
| `Dictionary[K, V]` | 每个键，按插入顺序 |
| `Set[T]` | 每个元素，按首次加入顺序 |
| `String` | 每个 Unicode 标量（单字符 `String`） |
| `Range` | 区间里的每个 `int`（惰性） |

:::warning Tuple 不能遍历
`for x in tuple:` 不能通过编译，`jadeer check --json` 的 `diagnostics[].code` 会是 `UnsupportedSemanticFeature(TupleIteration)`。`Tuple` 请用下标访问，例如 `t[0]`。
:::

`range(stop)` 与 `range(start, stop)` 是内建函数，会**立刻**生成一个 `Array[int]`；`Range(start, stop, step)` 是惰性的整数区间，可以带步长。下面比较两者：

```jadeer title="range.jde"
func main() -> void:
    print(range(3))
    print(Range(0, 5, 2))
    try:
        var r: Range = Range(0, 5, 0)
        print(r)
    except ValueError as e:
        print("caught:", e.message)
```

```text
[0, 1, 2]
range(0, 5, 2)
caught: range step must not be zero
```

`range` 只接受 1 个或 2 个实参；`range(1, 5, 2)` 会在字节码发射阶段失败，报 `EmitError`。需要步长时写 `Range(1, 5, 2)`，它的步长为 0 时会在运行时抛出可被 `except ValueError` 捕获的错误（见上例）。`for i in range(3):` 会先造出 `[0, 1, 2]`；范围很大时改用 `for i in Range(0, 1000000, 2):`。

### break 与 continue

- `break` 立即结束当前（最内层）循环。
- `continue` 跳过本次迭代的剩余部分，进入下一轮。

```jadeer title="loop-control.jde"
func main() -> void:
    var total: int = 0
    var i: int = 0
    while i < 6:
        i += 1
        if i == 2:
            continue
        if i == 5:
            break
        total += i
    print("sum", total)

    var xs: Array[int] = [1, 2, 3, 4]
    for x in xs:
        if x == 2:
            continue
        if x == 4:
            break
        print(x)

    print("done")
```

```text
sum 8
1
3
done
```

第一段在 `i == 2` 时跳过累加，在 `i == 5` 时结束循环，所以累加的是 1、3、4，和为 8；第二段只打印 1 和 3，遇到 4 时跳出。

### pass

`pass` 是空语句，用于暂时留空一个代码块，不改变控制流。下面把它放进一个条件块里，程序仍可按原逻辑结束：

```jadeer title="pass.jde"
func main() -> void:
    var total: int = 8
    if total > 0:
        pass
    print("done")
```

```text
done
```

## 模式匹配 `match`

`match` 是语句：按模式给一个值分类，只执行第一个命中的 `case` 臂。

```jadeer title="match.jde"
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

```text
small
```

- `match <subject>:` 后必须换行并缩进写至少一个 `case <pattern> [if <guard>]:` 臂；没有单行臂体。
- `match` 不是表达式（没有值）；subject 只求值一次；命中一个臂后不贯穿。绑定只在所属臂的守卫与臂体内可见，并且只读。
- 模式包括字面量、通配 `_`、捕获名、枚举成员（`Color.Red`）、OR（`1 | 2`）、`as`、数组（含 `*rest`）、固定 Tuple、映射（`{"k": p}`、`**rest`）、类字段（`P(x = 1)`）与空括号的类型测试（`P()`、`I()`）。裸名字与常量名会被当作捕获，不是类型测试或常量模式。
- 守卫必须是 `bool`；守卫为假时继续检查下一臂，而且带守卫的臂不参与穷尽性判断。
- `match` 必须穷尽，否则报 `MatchNotExhaustive`。常用的兜底是 `_` 或捕获；枚举主体可以只覆盖所有成员，`Dictionary[String, V]` 的 `{}` 也是可以单独穷尽的情况。编译器还会检查不可达臂并报 `UnreachableMatchArm`，例如无守卫的 `_` 之后仍有 `case`。

完整规则（穷尽性、不可达臂、绑定作用域、与 nullable/泛型/异常的交互、诊断码与当前边界）见[模式匹配 match / case](/docs/match-case/)。

## 上下文管理 `with`

`with` 让一个对象在代码块开始时进入、结束时自动清理。管理器类提供 `_enter` / `_exit` 方法：

```jadeer title="with.jde"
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

```text
enter
body 7
exit
```

- `with <expr> [as name]:` 后必须换行并缩进写代码块；`with` 是语句，不是表达式。
- 多个管理器用逗号：`with a as x, b as y:`——进入从左到右，退出从右到左。
- `as` 绑定的类型是 `_enter` 的返回类型，只在 `with` 块内可见且只读。
- `_exit(error: BaseException?) -> bool` 在异常离开时收到异常对象；返回 `true` 抑制异常，`false` 继续传播。`_exit` 自己抛异常会替换当前异常。
- `return` / `break` / `continue` 离开 `with` 时也会调用 `_exit(null)`。

完整规则（协议签名、异常抑制/替换/进入失败清理、与 try/return/break/continue 的交互、诊断码与当前边界）见[上下文管理 with](/docs/with/)。

## 函数

用 `func` 声明函数。参数应当写明类型；返回类型写在 `->` 之后，省略时相当于 `-> void`：

```jadeer title="greet.jde"
func greet(name: String) -> String:
    return "你好, " + name

func main() -> void:
    print(greet("Jadeer"))
```

```text
你好, Jadeer
```

- 不返回值的函数可以写 `-> void`，也可以省略返回类型；函数体可以省略 `return`。
- 函数可以递归调用。程序的入口是 `main` 函数，它不接收参数。
- 函数也可以作为值保存到 `Callable` 变量中，用 lambda 创建匿名函数，并在闭包里捕获外层变量。详见[函数值、lambda 与闭包](/docs/closures/)与[教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/#t3-6-函数值与-callable)。

:::warning 不要省略参数类型
本页与教程中的函数都写全了参数类型。当前编译器对省略类型的形参使用未知类型：个别简单用法（例如把参数原样返回）可能通过检查，但稍一使用就可能编译失败，例如 `func show(x): print(x)` 会得到 `EmitError: print argument type '' is not supported by dynamic print`（错误信息中的空类型表示该形参没有类型）。请始终写明参数类型；返回类型省略时则按 `-> void` 处理。
:::

:::tip 函数体里可以写 await
函数体里出现 `await` 的函数是协程：调用它得到一个任务，用 `await` 取结果。`await`、`spawn` 与事件循环的规则见[异步：Task、await 与事件循环](/docs/async/)。
:::

## 调用函数时使用参数名

调用用户定义的函数和方法时可以写上参数名，此时参数的顺序可以任意：

```jadeer title="keywords.jde"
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

参数名写错会产生 `UnknownKeywordArgument` 诊断（通常还伴随 `CallArgumentCount`），缺少实参会产生 `CallArgumentCount` 诊断。默认参数、`*args`/`**kwargs`、`out` 参数与实参展开见[调用语法](/docs/call-syntax/)。

:::note 内建函数、内建方法与标准库函数只接受位置实参
用户定义的函数和方法可以用参数名调用；`print`、`int`、`range` 等内建函数，`String` 等类型的内建方法，以及 `std.*` 中的标准库函数都只接受位置实参。写参数名会得到 `UnknownKeywordArgument` 或 `CallArgumentCount` 一类的诊断，例如 `print(value = 1)` 报 `UnknownKeywordArgument`。
:::

## 下一步

- [函数与可空安全](/docs/functions-null-safety/)：函数声明的基础、可空类型、流敏感收窄与类型测试。
- [类型与容器](/docs/types-collections/)：数组、字典、集合、元组与 `Range`。
- [教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)：用完整项目练习本页的语法与类型。
