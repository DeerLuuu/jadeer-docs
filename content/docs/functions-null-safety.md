---
title: 函数与可空安全
description: 掌握默认参数、关键字实参、varargs、out 输出参数，以及 T?、流敏感收窄和 any 边界。
section: 语言指南
order: 3
updated: 2026-12-21
---

Jadeer 的函数调用有一套明确的规则：位置参数在前、关键字参数在后，默认值在调用时求值，`out` 采用 copy-out。类型系统则默认拒绝 `null`，只有显式可空类型才允许缺失，并在控制流中逐步收窄。

:::note 实现路径 · 2026-12-21
本页完整语义由 Rust 参考实现支持。当前自举编译器只覆盖其中一部分：`is`/`as` 目标限定类与顶层 enum，nullable 的值比较/打印/类成员访问 lowering 有部分支持；完整的流敏感收窄、确定赋值、默认/关键字/varargs/kwargs/`out` 等尚未完整覆盖。遇到这些高级调用或类型能力时，请使用 Rust oracle。
:::

## 函数与返回类型

```jadeer
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(1, 2))
```

- 每个函数必须写出返回类型；没有返回值写 `void`。
- 非 `void` 函数的每条路径都必须返回兼容类型的值。
- 函数可声明在模块级或类内；不支持 lambda、匿名函数与函数内嵌套声明。
- 函数可作为 `Callable` 值传递；动态调用结果是 `any`，需要显式转换或收窄，详见下文。

## 默认参数与关键字实参

```jadeer
func greet(name: String, greeting: String = "Hello") -> String:
    return greeting + ", " + name

func main() -> void:
    print(greet("Jadeer"))
    print(greet("Jadeer", "Hi"))
    print(greet(greeting = "Hey", name = "Jadeer"))
```

输出：

```text
Hello, Jadeer
Hi, Jadeer
Hey, Jadeer
```

规则：

- 有默认值的参数可以省略；默认表达式在**调用时**按声明顺序求值，不要求是编译期常量。
- 位置实参必须在关键字实参之前。
- 关键字名必须匹配参数名，不能重复，也不能缺少没有默认值的参数。
- 覆写方法时，参数名、参数种类与默认值存在性需要满足兼容规则；抽象方法另有契约规定。

## 可变参数与调用展开

```jadeer
func collect(first: int, *rest: int, **kw: String) -> void:
    print(first)
    print(rest)
    print(kw)

func main() -> void:
    collect(1, 2, 3, k = "v")
```

- `*rest: T` 在函数体内是 `Tuple[T, ...]`。
- `**kw: T` 在函数体内是 `Dictionary[String, T]`，键类型始终是 `String`。
- 一个函数至多有一个 `*args` 与一个 `**kwargs`，且位于普通参数之后。

调用时也可以反向展开：

```jadeer
func add3(a: int, b: int, c: int) -> int:
    return a + b + c

func main() -> void:
    var xs: Array[int] = [1, 2, 3]
    print(add3(*xs))
    var kw: Dictionary[String, int] = {"a": 1, "b": 2, "c": 3}
    print(add3(**kw))
```

`*expr` 可展开 Array/Tuple，`**expr` 可展开 `Dictionary[String, T]`。对静态可解析的调用，参数冲突与缺失会在编译期检查；对动态 `Callable` 调用则会在运行期抛出可捕获的 `TypeError`。

## out 输出参数

`out` 让函数在正常返回时把结果写回调用方的可写左值：

```jadeer
func fill(out x: int, n: int = 1) -> int:
    x = n
    return n

func main() -> void:
    var acc: int = 0
    fill(out acc)
    print(acc)
    fill(n = 9, x = acc)
    print(acc)
```

输出为 `1` 和 `9`。关键规则：

- 形参写作 `out name: Type`；调用时写 `out lvalue`、裸可写左值，或 `name = lvalue`。
- 写回是 **copy-out**：函数正常返回时，先求返回表达式，再按形参声明顺序写回。
- 被调函数抛出异常时，**不会**写回任何 `out` 参数。
- 写回失败会停止后续写回；实参必须是可写左值，不能是常量或临时值。
- 动态 `Callable` 调用与 `any` 动态调用不接受 `out` 实参。
- 带 `await` 的协程不能声明 `out` 参数（`CoroutineOutParameter`）。

:::tip out 不等于引用传参
函数内部对 `out` 形参的修改不会立刻改变调用方变量；只有函数正常返回时才写回。因此 `out` 参数在异常路径上保持调用方原值。
:::

## 可空类型 T? 与 null

类型默认非空。`String` 不能赋 `null`，只有 `T?` 才能同时容纳 `T` 与 `null`。可空字段若要默认 `null`，必须显式写 `= null`。

```jadeer
func find(xs: Array[int], target: int) -> int?:
    for x in xs:
        if x == target:
            return x
    return null

func main() -> void:
    var v: int? = find([1, 2, 3], 2)
    if v != null:
        print(v)
    else:
        print("not found")
```

在 `if v != null:` 分支内部，`v` 的类型被收窄为 `int`，所以 `print(v)` 与后续运算都是安全的。

## 流敏感收窄

编译器会跟踪局部变量与参数上的可空状态：

```jadeer
func show(name: String?) -> void:
    if name == null:
        print("anonymous")
        return
    print("Hello, " + name)
```

支持的收窄来源包括：

- `if x != null:`、`if x == null:` 以及早退之后的分支；
- `and`、`or`、`not` 的组合条件；
- 早期 `return` 或 `raise` 之后的否定分支；
- `x is T` / `x is not T`（用于 `any` 或兼容的联合情况）；
- 再次赋值会重置该局部变量的收窄状态。

:::warning 收窄不会穿透字段与下标
`self.maybe`、`items[0]` 这类字段访问与容器下标不会被持续收窄。把值读到局部变量后判空，是更稳妥的做法。
:::

## 确定赋值（DA）

声明局部变量时可以省略初始化器，但读取前必须证明它一定已经赋值：

```jadeer
func main() -> void:
    var x: int
    if true:
        x = 1
    print(x)
```

编译器逐路径跟踪赋值状态。复杂循环与分支可能按保守规则处理，因此“运行起来总会赋值”的逻辑不一定能通过 DA 检查。不确定时，在声明处直接初始化。

## any、is 与 as

`any` 是动态边界类型：可以持有任意运行时值，读取成员、调用、下标或运算时静态结果仍是 `any`，失败会在运行期抛出可捕获的 `TypeError`。它不会自动变成具体类型。

```jadeer
func _describe(v: any) -> String:
    if v is int:
        return "int"
    if v is String:
        return "string"
    return "other"

func _to_int(v: any) -> int:
    return v as int

func _try_int(v: any) -> int?:
    return v as int?
```

- `x is T` 是类型测试；在 `if x is int:` 分支里 `x` 被收窄为 `int`。
- `x as T` 是检查式转换：成功返回 `T`，失败抛出可捕获 `TypeError`。
- `x as T?` 失败时返回 `null`。
- 无关类型之间的 `is` / `as`（例如 `int as String`）是静态错误 `InvalidTypeTest`。

:::danger 公开 API 中不要使用 any
公开的模块级函数/变量与公开类成员不能使用 `any`，否则会报 `AnyNotAllowed`。`any` 只应用于局部变量、私有实现细节或 `_` 前缀的签名/字段。优先用具体类型、泛型或 interface 表达公开契约。
:::

## 下一步

继续学习[类型与容器](/docs/types-collections/)，或者用[完整示例](/docs/tutorial-wordcount/)把函数、`out` 与可空处理放进一个真实程序。
