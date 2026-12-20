---
title: 基础语法
description: 掌握 Jadeer 的缩进规则、变量与常量、运算符、控制流和函数声明。
section: 语言指南
order: 2
updated: 2026-12-21
---

Jadeer 的语法借鉴了 Python 的可读性：用缩进表示代码块，每条语句占一行。但它的类型标注是强制的，类型系统也比动态脚本语言严格得多。

:::note 实现路径 · 2026-12-21
本页的语法由 Rust 参考实现完整支持。当前自举编译器只接受其中用于固定子集的部分语法；某一写法是否已被自举编译器发射，请以[语言概览的能力矩阵](/docs/language-overview/)和[自举编译器](/docs/selfhost-compiler/)为准。新读者先用 `jadeer` CLI 练习即可。
:::

## 源码文件、缩进与注释

- 源文件后缀为 `.jde`；仓库中的示例以 `main.jde` 为入口文件。
- 推荐使用 **4 个空格**缩进；不要混用 tab 与空格。
- 没有分号，也没有 C 风格的 `{}` 代码块。冒号 `:` 引入代码块。
- `#` 开始普通行注释；紧邻声明之前的连续 `##` 行是文档注释，详见[注解与工具元数据](/docs/annotations/)。

```jadeer
# 普通注释
func add(a: int, b: int) -> int:
    return a + b
```

标识符由字母、数字与下划线组成，不能以数字开头。常见关键字包括 `func`、`class`、`trait`、`interface`、`abstract`、`enum`、`extends`、`uses`、`implements`、`var`、`const`、`static`、`if`、`elif`、`else`、`for`、`while`、`match`、`case`、`with`、`try`、`except`、`finally`、`raise`、`return`、`break`、`continue`、`pass`、`import`、`from`、`as`、`and`、`or`、`not`、`in`、`is`、`await`、`out`、`true`、`false`、`null`、`self`、`super`。

## 变量、常量与作用域

`var` 与 `const` **必须写出类型**，不支持 `var x = 1` 这种省略类型标注的写法；`const` 还要求初始化器是编译期常量表达式。

```jadeer
const LIMIT: int = 10
var total: int = 0
var pending: int

if LIMIT > 0:
    pending = LIMIT

print(total, pending)
```

规则要点：

- 局部变量可以省略初始化器，但在读取前必须按**确定赋值**规则证明已经赋值。
- `const` 不可重新赋值、自增，也不能作为 `out` 目标。
- 模块级 `var` 与类中的 `static var` 必须有初始化器。
- 实例字段默认公开；非空字段必须有初始化器，或在 `_init` 中被确定赋值。可空字段若要默认 `null`，必须显式写 `= null`。
- `if`、`while`、`for`、`match`、`with` 的代码块都会形成作用域；内层同名变量受重名/遮蔽规则约束。

:::tip 先赋值，再读取
`var pending: int` 只是声明，不是把变量初始化为 `0`。在所有可能到达的读取路径上，编译器都必须能证明它已经被赋值，否则会拒绝程序。
:::

## 值与基本类型

| 类型 | 含义 | 示例 |
|---|---|---|
| `int` | 任意精度整数（BigInt），不会按 64 位溢出 | `42`、`0xFF`、`0b1010` |
| `float` | 双精度浮点数 | `3.14`、`1.0` |
| `bool` | 布尔值 | `true`、`false` |
| `String` | 不可变 Unicode 字符串 | `"Jadeer"`、`'hi'`、三引号字符串 |
| `T?` | 可空的 `T` 或 `null` | `int?`、`String?` |
| 复合类型 | 数组、元组、字典、集合、范围、可调用值、任务 | `Array[int]`、`Task[int]` |

源码中的 `int` 与 `float` 不会静默互相赋值，混用前要写出明确的数值类型。`/` 的结果是 `float`；整数除法使用 `//`。

## 运算符与表达式

```jadeer
func main() -> void:
    print(7 + 3, 7 - 3, 7 * 3, 7 / 2, 7 // 2, 7 % 2, 2 ** 8)
    print(1 < 2, 1 <= 2, 1 == 1, 1 != 2)
    print(true and false, true or false, not false)
    print(1 if true else 2)
```

运行结果：

```text
10 4 21 3.5 3 1 256
true true true true
false true true
1
```

| 类别 | 运算符 |
|---|---|
| 算术 | `+`、`-`、`*`、`/`、`//`、`%`、`**` |
| 比较 | `==`、`!=`、`<`、`<=`、`>`、`>=` |
| 逻辑 | `and`、`or`、`not`；`and`/`or` 短路求值 |
| 位运算 | `&`、`|`、`^`、`<<`、`>>`、`~`（用于整数） |
| 条件表达式 | `a if condition else b` |
| 复合赋值 | `+=`、`-=`、`*=`、`/=`、`//=`、`%=` 等 |

补充说明：

- `+` 也可用于 String 与 Array 拼接；容器的相等与成员测试规则见[类型与容器](/docs/types-collections/)。
- 赋值左侧必须是可写左值；赋值会重置该局部变量已有的可空收窄状态。
- 用 `in` / `not in` 做成员测试；用 `is` / `is not` 做类型测试。`is` 还参与类型收窄，见[函数与可空安全](/docs/functions-null-safety/)。

## 条件与循环

### if / elif / else

条件必须是 `bool`，不会把任意值隐式当作真假：

```jadeer
func grade(score: int) -> String:
    if score >= 90:
        return "A"
    elif score >= 60:
        return "B"
    else:
        return "C"
```

### while

```jadeer
func main() -> void:
    var i: int = 0
    while i < 3:
        i += 1
        if i == 2:
            continue
        print("i", i)
```

`break` 结束最近一层循环，`continue` 进入下一次迭代。

### for

```jadeer
func main() -> void:
    var total: int = 0
    for i in range(4):
        total += i
    print(total)

    var xs: Array[int] = [1, 2, 3]
    for x in xs:
        print(x)
```

`for` 循环变量不能写类型注解（`for x: int in xs` 是非法的）。可迭代对象包括：

- `Array[T]`：元素值；
- `Range`：范围内的整数；
- `Dictionary[K, V]`：**键**，按插入顺序；
- `Set[T]`：元素；
- `String`：字符，每个元素是单字符 `String`。

`Tuple` 不是通用可迭代对象，遍历它需要专门的逻辑或按下标访问。

### pass 与 return

```jadeer
func noop() -> void:
    pass

func early(x: int) -> int:
    if x < 0:
        return 0
    return x
```

`pass` 是空语句。`void` 函数可以显式 `return` 或省略；非 `void` 函数的所有路径都必须返回值。

## 函数声明

函数声明在模块级或类内，必须显式写返回类型：

```jadeer
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(1, 2))
```

当前不支持 lambda、匿名函数或函数内嵌套声明；需要传递行为时使用 `Callable`（见[函数与可空安全](/docs/functions-null-safety/)或[Callable 与异步](/docs/async-signals/)）。程序入口是模块级 `func main() -> void:`，它也可以是协程。

## 常见语法误区

| 写法 | 问题 | 正确做法 |
|---|---|---|
| `var x = 1` | 缺少类型 | `var x: int = 1` |
| `for x: int in xs:` | `for` 变量不允许类型注解 | `for x in xs:` |
| `if 1:` | 条件必须为 `bool` | `if flag:` 或 `if x != 0:` |
| 使用 `{}` 代码块或分号 | 不是 Jadeer 语法 | 用冒号、缩进与换行 |
| 非 `void` 函数有路径未返回 | 返回完整性错误 | 在所有路径返回值，或把返回类型改为 `void` |

## 下一步

继续阅读[函数与可空安全](/docs/functions-null-safety/)，掌握默认参数、`out`、可空收窄与动态类型边界。
