---
title: 调用语法增强
description: 给函数更多调用方式：默认参数、关键字实参、varargs、out 与实参展开。
section: 语言指南
order: 8
updated: 2026-12-23
---

从 2026-12-23 的「调用语法增强」批次起，native 自举编译器支持**默认参数**、**关键字实参**、**可变参数（`*args` / `**kwargs`）**、**`out` 参数**与 **`*` / `**` 实参展开**的 v1 子集。本页给出常用写法和边界；完整规则、诊断码与验证探针见 [JADEER_CALL_SYNTAX_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_CALL_SYNTAX_CONTRACT.md)。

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

- 默认表达式必须是**默认常量表达式**：字面量、模块/导入 `const`、枚举成员、常量的一元/二元运算或 Tuple/Array/Dictionary/Set 字面量。不能调用函数，也不能引用 `self`、前序参数或局部变量。
- 默认值只在实参被省略时求值，并且每次调用都重新构造（`[]`、`{}` 这类可变默认值不会在调用之间共享）。
- 默认参数必须写在必填参数之后、`*args` / `**kwargs` 之前。
- 重写与接口的规则：具体方法覆写要求参数名与默认存在性一致；抽象方法覆写可以不同；接口调用使用接口声明的默认值和参数名；trait 兼容要求参数名与默认存在性一致。
- 类 `const` 作默认值、枚举成员作 `int` 形参默认值会被语义分析拒绝。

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

- `f(1, b = 2)` 可以；`f(b = 2, 1)` 是语法错误。
- 参数名写错会产生 `UnknownKeywordArgument`，同一个参数被绑定两次会产生 `DuplicateArgument`，缺少必填参数会产生 `CallArgumentCount`。
- `print`、`len`、`range`、`assert` 等内建函数以及标准库函数是**仅位置参数**的：不能写参数名（会产生 `UnknownKeywordArgument`）。
- `any` 动态调用在 v1 中只支持纯位置实参：关键字实参、spread 和 `out` 会在编译期被拒绝。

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
- `*args` 的变量名不是关键字名；`**kwargs` 的键是调用点写的名字。
- `for` 仍然不能遍历元组（包括 `Tuple[T, ...]`）；可以用 `len(xs)` 与常量下标访问，或把整个元组传给 `Tuple[T, ...]` 形参。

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

- 调用时可以写 `out lvalue`，也可以直接传可写左值（上例），或用关键字 `quotient = q` 传入。
- `out` 实参必须是可写左值（局部变量、参数、模块 `var`、字段、`static` 字段、Array/Dictionary 下标等），并且类型必须与形参**完全相同**（不做隐式转换或收窄）。
- 被调函数必须在每一条正常返回路径上给 `out` 形参赋值，否则报 `OutParameterUnassigned`；读取调用方未赋值的局部变量并把它传给 `out` 是允许的，调用成功后它被视为已赋值。
- 先按源码顺序求值实参（`out` 位置的对象/下标在此时求值并捕获一次），再调用；返回后按**参数声明顺序**写回。被调函数抛出异常时**不写回**。
- 内建函数、`any` 动态调用不支持 `out`；接口类型上的属性不能作为 `out` 目标。
- `out` 与 `*` / `**` 实参展开不能混用（含 `out` 形参的签名不能带 spread 实参）。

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

- `*expr` 的静态类型必须是 `Array[T]` 或 `Tuple`（固定长度或 `Tuple[T, ...]`）；`**expr` 必须是 `Dictionary[String, T]`。类型不符报 `InvalidSpreadArgument`，元素/值类型不覆盖形参报 `CallArgumentType`。
- 位置类实参（普通位置、`*expr`、`out expr`）必须在关键字类实参（`name = expr`、`**expr`）之前，后置会报语法错误。
- 含 spread 的调用在运行期按目标签名绑定。未知键、重复键、一个参数被多次提供、缺少必填参数、位置实参过多，都会抛出可被 `except TypeError` 捕获的 `TypeError`（未捕获时退出码 1）。
- `print`/`len` 等内建函数与标准库、异常构造器不接受 spread（`InvalidSpreadArgument`）；`any` 动态调用在 v1 中拒绝 spread。
- 空展开：空 `Array` / 空 Tuple 不提供位置实参；空 `Dictionary` 不提供关键字实参。

## v1 边界

| 情况 | 说明 |
|---|---|
| 默认表达式 | 仅默认常量表达式；不能调用函数、引用变量、前序参数或 `self`，不能写条件表达式 |
| 默认取值来源 | 具体虚调用取运行时目标的默认值；非 spread 抽象声明调用取抽象声明的默认值；接口调用取接口声明的默认值 |
| `any` 动态调用 | 只支持纯位置实参；关键字、spread、`out` 在编译期拒绝；默认省略也不支持 |
| 不支持的默认写法 | 类 `const` 作默认、枚举成员作 `int` 默认值在 Sema 拒绝；不支持 `import lib` 模块别名常量作默认 |
| `out` | 写回越界等故障走 native 运行期错误通道（不保证可捕获）；接口属性不能作 out 目标；`out` 与 spread 不能混用 |
| 其他 | 解构式展开（如数组/元组字面量里的 `*`）不在本批；`Callable`、`async`/`await`/`signal`、注解/AI 仍为非目标（`match`/`case` 已由 2026-12-23 的[模式匹配](/docs/match-case/)批次支持；`with` 已由[上下文管理 with](/docs/with/)批次支持，管理器表达式与钩子方法体都可使用默认/关键字/varargs/out/spread 调用） |

:::note 旧调用诊断码已对齐
自本批起，用户函数与方法的调用诊断使用 `CallArgumentCount`、`CallArgumentType`、`UnknownKeywordArgument`（旧名 `CallArity`、`CallArgType`、`UnknownKeywordArg` 仅保留在标准库函数的 legacy 路径上）。
:::

## 延伸阅读

- [语言指南](/docs/language-overview/)：按主题阅读语言
- [函数与可空安全](/docs/functions-null-safety/)：函数声明与可空类型
- [路线图与限制](/docs/roadmap/)：完整能力清单
- [调用语法增强契约](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_CALL_SYNTAX_CONTRACT.md)：完整规则、诊断、探针与偏差
- [调用语法增强集成报告](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_CALL_SYNTAX_INTEGRATION_REPORT_2026-12-23.md)：验收数字与固定点
