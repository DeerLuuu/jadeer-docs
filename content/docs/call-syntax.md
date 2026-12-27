---
title: 调用语法
description: 默认参数、关键字实参、可变参数、out 参数与实参展开的用法、规则和边界。
section: 语言指南
order: 8
updated: 2026-12-27
---

Jadeer 的函数调用支持多种形式：**默认参数**、**关键字实参**、**可变参数（`*args` / `**kwargs`）**、**`out` 参数**，以及用 `*` / `**` **展开**容器作为实参。本页介绍它们的写法、规则与当前版本的边界。

## 默认参数

在参数类型之后写 `= 表达式`，调用时可以省略这个实参：

```jadeer
func greet(name: String, greeting: String = "你好") -> String:
    return greeting + "，" + name

func main() -> void:
    print(greet("Jadeer"))
    print(greet("Jadeer", greeting = "欢迎"))
```

```text
你好，Jadeer
欢迎，Jadeer
```

- 默认表达式必须是**默认常量表达式**：字面量、模块/导入 `const`、枚举成员、常量的一元/二元运算，或由这些组成的 Tuple/Array/Dictionary/Set 字面量。
- 默认值只在实参被省略时求值，并且每次调用都重新构造：`[]`、`{}` 这类可变默认值不会在调用之间共享。
- 默认参数必须写在必填参数之后、`*args` / `**kwargs` 之前，否则报 `InvalidParameterList`。
- 重写规则：具体方法覆写要求参数名与「是否有默认值」一致，否则报 `OverrideSignatureMismatch`；覆写抽象方法时默认值的有无可以不同。trait 成员兼容检查同样要求参数名与默认存在性一致。

:::warning 默认值里不能写什么
默认表达式不能调用函数，也不能引用 `self`、前序参数或局部变量，不能写条件表达式。下面的写法都会报 `NotConstantExpression`：

```jadeer
func helper() -> int:
    return 2

func bad(a: int = helper()) -> int:     # 调用函数
    return a

func bad2(a: int, b: int = a + 1) -> int:   # 引用前序参数
    return b
```
:::

类 `const` 不能用作默认值：`C.K` 会报 `NotConstantExpression`。枚举成员本身是合法的默认常量，但类型必须匹配；把枚举成员用作 `int` 形参的默认值会报 `TypeMismatch`。

:::note 默认值从哪里来
- 具体方法的调用由运行期实际调用到的方法求值默认值。
- 抽象类类型上的非 spread 调用使用抽象声明的默认值；接口类型上的调用使用接口声明的参数名与默认值。
:::

## 关键字实参

调用时可以写参数名，顺序任意；位置实参必须在前，关键字实参在后：

```jadeer
func sub(a: int, b: int) -> int:
    return a - b

func main() -> void:
    print(sub(a = 10, b = 3))
    print(sub(b = 3, a = 10))
```

```text
7
7
```

- `sub(10, b = 3)` 可以；`sub(b = 3, 10)` 是语法错误，报 `PositionalArgumentAfterKeyword`。
- 参数名写错会产生 `UnknownKeywordArgument`，同一个参数被绑定两次会产生 `DuplicateArgument`，缺少必填参数会产生 `CallArgumentCount`。
- `print`、`len`、`range`、`assert` 等内建函数、转换函数以及标准库函数是**仅位置参数**的：不能写参数名。`print("x", sep = ",")`、`range(stop = 3)` 与 `read_text(path = "x")` 会报 `UnknownKeywordArgument`；`int(text = "2")`、`abs(x = 1)`、`float(x = 1)` 这类只有一个位置实参的函数则报 `CallArgumentCount`。
- 在 `any` 值上的调用只放行纯位置实参：关键字实参、spread 和 `out` 会在编译期被拒绝。当前 `any` 上的调用还不会被发射为可运行代码（`EmitError`）；需要动态调用函数值时请使用 `Callable`，见[函数值、lambda 与闭包](/docs/closures/)。

## 可变参数：`*args` 与 `**kwargs`

`*args: T` 在函数体内是一个 `Tuple[T, ...]`；`**kwargs: T` 在函数体内是一个 `Dictionary[String, T]`：

```jadeer
func total(prefix: String, *nums: int, **tags: String) -> void:
    print(prefix)
    print(len(nums))
    print(nums)
    print(tags)

func main() -> void:
    total("sum", 1, 2, 3, label = "demo")
    total(prefix = "empty")
```

```text
sum
3
(1, 2, 3)
{'label': 'demo'}
empty
0
()
{}
```

- 多余的位置实参进入 `*args`，没有时是空元组 `()`；没有命中固定形参的关键字实参进入 `**kwargs`，没有时是空字典 `{}`（保留插入顺序）。
- `*args` 在 `**kwargs` 之前，且各至多一个；两者都不能有默认值，也不能是 `out` 参数。
- `*args` 的变量名不是关键字名：传入 `xs = 9` 不会填充 `*args`；有 `**kwargs` 时它成为 `**kwargs` 的一个键。`**kwargs` 的键就是调用点写的名字。
- `for` 不能遍历元组（包括 `Tuple[T, ...]`），会报 `UnsupportedSemanticFeature(TupleIteration)`；可以用 `len` 与常量下标访问，或把整个元组传给类型为 `Tuple[T, ...]` 的形参。

## `out` 参数

`out name: T` 声明一个输出参数。被调函数把值赋给 `out` 形参，正常返回时调用方把它写回对应的实参位置：

```jadeer
func split(value: int, out quotient: int, out remainder: int) -> void:
    quotient = value // 10
    remainder = value % 10

func main() -> void:
    var q: int = 0
    var r: int = 0
    split(47, q, r)
    print(q)
    print(r)
```

```text
4
7
```

- 调用时可以写 `out q`，也可以直接传可写左值（上例），或用关键字 `quotient = q` 传入。

  ```jadeer
  split(47, out q, out r)
  split(47, q = q, r = r)
  ```

- `out` 实参必须是可写左值（局部变量、参数、模块 `var`、字段、`static` 字段、Array/Dictionary 下标等），并且类型必须与形参**完全相同**（不做隐式转换或收窄）。不满足时报 `InvalidOutArgument` 或 `CallArgumentType`。
- 被调函数必须在每一条正常返回路径上给 `out` 形参赋值，否则报 `OutParameterUnassigned`。读取调用方未赋值的局部变量并把它传给 `out` 是允许的；调用成功后它被视为已赋值。
- 先按源码顺序求值实参（`out` 位置的对象或下标在此时求值并捕获一次），再调用；正常返回后写回。被调函数抛出异常时**不写回**。
- 同一个可写位置不能传给多于一个 `out` 形参，否则报 `DuplicateArgument`。
- 内建函数与 `any` 上的调用不支持 `out`；接口类型上的属性不能作为 `out` 目标（`InvalidOutArgument`）。
- `out` 与 `*` / `**` 实参展开不能混用：含 `out` 形参的签名不能带 spread 实参，含 `out` 的调用也不能再写 spread（报 `InvalidOutArgument`）。

## 实参展开：`*` 与 `**`

`*expr` 把 `Array[T]` 或 `Tuple` 的元素展开成位置实参；`**expr` 把 `Dictionary[String, T]` 的条目展开成关键字实参：

```jadeer
func add(a: int, b: int = 10, c: int = 20) -> int:
    return a + b + c

func main() -> void:
    var xs: Array[int] = [1, 2]
    var kw: Dictionary[String, int] = {"c": 3}
    print(add(4, b = 5))
    print(add(*xs))
    print(add(4, **kw))
```

```text
29
23
17
```

- `*expr` 的静态类型必须是 `Array[T]` 或 `Tuple`（固定长度或 `Tuple[T, ...]`）；`**expr` 必须是 `Dictionary[String, T]`。类型不符报 `InvalidSpreadArgument`，元素/值类型不匹配报 `CallArgumentType`。
- 位置类实参（普通位置、`*expr`、`out expr`）必须在关键字类实参（`name = expr`、`**expr`）之前；后置报 `PositionalArgumentAfterKeyword`。
- 含 spread 的调用在运行期按目标签名绑定。未知键、一个参数被多次提供、缺少必填参数、位置实参过多，都会抛出可被 `except TypeError` 捕获的 `TypeError`（未捕获时退出码 1）。
- `print`/`len` 等内建函数、标准库函数与异常构造器（`E.new(...)`）不接受 spread（`InvalidSpreadArgument`）；`any` 上的调用也在编译期拒绝 spread。
- 空展开：空 `Array` 或空 Tuple 不提供位置实参；空 `Dictionary` 不提供关键字实参。

:::note 可变参数元组也能展开
`*args` 形参的类型就是 `Tuple[T, ...]`，因此可以原样 `*xs` 传给另一函数的同类形参：

```jadeer
func add(a: int, b: int) -> int:
    return a + b

func forward(*xs: int) -> int:
    return add(*xs)
```
:::

## 当前边界

| 情况 | 说明 |
|---|---|
| 默认表达式 | 仅默认常量表达式；不能调用函数、引用变量/前序参数/`self`，也不能写条件表达式（`NotConstantExpression`） |
| 默认值来源 | 具体方法调用取运行期目标的默认值；抽象类类型上的非 spread 调用取抽象声明的默认值；接口调用取接口声明的默认值 |
| `any` 上的调用 | 只放行纯位置实参：关键字、spread、`out` 在编译期拒绝；纯位置调用当前也不会发射为可运行代码（`EmitError`），动态调用请用 `Callable` |
| 不支持的默认值 | 类 `const` 作默认值（`NotConstantExpression`）、枚举成员作 `int` 默认值（`TypeMismatch`）会被语义分析拒绝 |
| `out` | 实参必须可写左值且类型精确相同；每条正常返回路径须赋值；被调抛异常时不写回；内建函数、`any` 上的调用与接口属性不能作目标；不能与 spread 混用 |
| 展开 | 只支持调用实参位置的 `*` / `**`；数组/元组字面量里的解构展开不在支持范围；`**` 的键必须是 `String` |

注解与 AI 相关能力不在当前范围内。`async` / `await` 见[异步](/docs/async/)：`await` 是一元表达式，可以直接写在实参里，例如 `add(await g(), 4)`。

## 延伸阅读

- [教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)：默认参数、关键字、varargs、out、spread 与 `Callable` 的完整练习
- [函数与可空安全](/docs/functions-null-safety/)：函数声明的基础与可空类型
- [函数值、lambda 与闭包](/docs/closures/)：`Callable` 与动态调用
- [类与继承](/docs/classes/)：方法、`super` 与重写
- [模式匹配](/docs/match-case/)：另一种按值分支的写法
- [路线图与限制](/docs/roadmap/)：完整能力清单
