---
title: 模式匹配 match / case
description: 按模式给值分类：字面量、枚举、容器、类与接口模式，守卫、绑定、穷尽性与不可达诊断。
section: 语言指南
order: 9
updated: 2026-12-25
---

`match` 按模式给一个值分类：把 subject 与依次写出的 `case` 臂比较，执行第一个命中的臂。模式可以是字面量、枚举成员、容器结构、类字段，还能加守卫条件。编译器会检查是否覆盖了所有情况。`match` 可以与[上下文管理 with](/docs/with/)、异常处理等特性自由组合。

## 基本写法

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
    for v in [0, 2, -5, 9]:
        print(describe(v))
```

```text
zero
small
negative
other
```

- `match <subject>:` 后跟至少一个**缩进**的 `case` 臂；臂体是普通的缩进代码块（没有单行 `case 1: print(...)` 写法）。`match` 是**语句**，不是表达式，没有返回值。
- subject 只求值一次；按源码顺序测试各臂，**第一个模式命中且守卫为真的臂**执行后结束（不贯穿）。
- 同一个主体不能直接写 `case 1, 2:`（多模式用 `|`）；没有 `when`、`default` 关键字（`default` 只是一个普通名字）。

## 模式

| 模式 | 写法 | 匹配 |
|---|---|---|
| 字面量 | `0`、`1.5`、`"hi"`、`true`、`null` | 值相等；在 `any` 主体上按运行时 tag 严格比较（`1` 不匹配 `1.0`）。没有负数字面量模式（用 capture + 守卫） |
| 通配 | `_` | 任何值，不绑定 |
| 捕获 | `x` | 任何值，绑定为 `x`（单个名字永远是 capture） |
| 枚举成员 | `Color.Red`、`Kind.A` | 同枚举同成员的枚举值；nullable 枚举的 `null` 不匹配 |
| OR | `1 \| 2`、`Color.Red \| Color.Blue` | 从左到右；各分支必须绑定同名同型的变量 |
| as | `p as name` | 先匹配 `p`，再把整个值绑定为 `name`；可链式 `_ as a as b` |
| 数组 | `[a, b]`、`[1, *rest]`、`[]` | 长度精确（无 rest）或 `len >= n`（有 rest）；`*rest` 是剩余元素的**新数组**拷贝 |
| 固定 Tuple | `[a, b]`（主体是 `Tuple[int, int]`） | 按位置、长度必须精确；不能写 `*rest`；变长的 `Tuple[T, ...]` 不能用序列模式匹配 |
| 映射 | `{"k": p}`、`{**rest}`、`{}` | `Dictionary[String, V]`；键只能是字符串字面量；无 rest 时额外键允许；`**rest` 是剩余条目的新字典（保留源字典顺序） |
| 类 | `Point(x = 1, y = y)`、`Point()` | 具名实例字段子模式；空括号是类型测试（含子类、`null` 不匹配）；抽象类可作头；`any` 主体按运行期类型 |
| 接口 | `Named()`（只能零字段） | 运行期 `implements` 类型测试 |

```jadeer
class Point:
    var x: int = 0
    var y: int = 0
    func _init(x: int, y: int) -> void:
        self.x = x
        self.y = y

func main() -> void:
    var p: Point = Point.new(3, 4)
    match p:
        case Point(x = 3) as whole:
            print(whole.y)
        case _:
            print("other")
    var xs: Array[int] = [1, 2, 3]
    match xs:
        case [1, *rest]:
            print(rest)
        case _:
            print("no")
```

```text
4
[2, 3]
```

**陷阱**：裸类型名、枚举名、常量名都是 capture，不是类型测试或常量模式：

```jadeer
const LIMIT: int = 3
class Point:
    var x: int = 0
enum Color { Red, Green }

func main() -> void:
    match 42:
        case Point:          # 不是类型测试：声明了一个叫 Point 的变量，接住 42
            print(Point == LIMIT, Point)     # false 42
    match Color.Red:
        case Red:            # 绑定名为 Red 的变量（不是枚举模式）
            print(Red == Color.Red)  # true：拿到的是整个 subject
```

```text
false 42
true
```

第一个例子里，`case Point:` 看起来像“匹配 `Point` 类型的值”，实际上只是声明了一个叫 `Point` 的变量并接住 42——它遮蔽了上面的类名，且任何值都会命中。第二个例子里，`case Red:` 同样只是把 subject 整个绑定给 `Red`。

需要类型测试时用 `Point()`（含子类；`null` 不匹配）；需要常量判断时用守卫 `case n if n == LIMIT:`。守卫 `case n if n is P:` 为真时会把 `n` 收窄到 `P`，因此可以在臂体里访问 `n.x` 这样的 `P` 成员。

## 守卫

`case <pattern> if <expr>:` —— `expr` 必须是 `bool`（`bool?` 不是 `bool`，会报 `GuardMustBeBool`）。守卫**只在模式命中并提交绑定之后**求值；为假继续下一臂；守卫抛出的异常向外传播；守卫条件中的 `n != null` / `n is P` 会把收窄带进臂体。

```jadeer
func f(v: int?) -> int:
    match v:
        case n if n != null:
            return n + 1
        case _:
            return 0

func main() -> void:
    print(f(1), f(null))
```

```text
2 0
```

:::warning 可空绑定要先判空
capture 保留 subject 的可空类型。对 `int?` 直接写 `case n if n > 0:` 会报 `InvalidOperator`；先在守卫里判空，例如 `case n if n != null and n > 0:`，再在臂体中使用 `n`。
:::

## 绑定与作用域

- capture / `as name` / `*rest` / `**rest` 引入的变量只在**该臂的守卫与臂体**内可见；可以遮蔽外层局部/参数/全局，臂结束后恢复。
- 同一臂的模式里同名绑定只能出现一次（`DuplicatePatternBinding`）；OR 分支必须绑定相同名字与类型（`PatternBindingMismatch`）。
- `_` 不能作 `as` 名或 rest 名（`ReservedName`），rest 名 `*_`、`**_` 也被拒绝。
- 绑定是只读的：给绑定赋值、复合赋值或作为 `out` 实参，会在语义分析阶段被拒绝（`AssignToConst`）。
- 绑定类型：capture 取 subject 的声明类型（可空值仍可空）；类模式 `Point() as p` 的 `p` 是 `Point`；接口模式 `I() as n` 的 `n` 是接口类型。

## 穷尽性（必须覆盖全部情况）

`match` 必须穷尽，否则报 `MatchNotExhaustive`：

- **无守卫的不可反驳模式**可以作为兜底臂：通配 `_`、捕获 `name`、由不可反驳内层组成的 `as`（如 `_ as name`）、任一分支不可反驳的 OR，以及 **subject 的静态类型是 `Dictionary[String, V]` 时的空映射模式 `{}` 与 `{**rest}`**（两者都匹配任意该类型的字典）。
- 否则只有**枚举**主体能靠枚举成员覆盖：每条无守卫的 `Enum.Member`（可经 OR 与 `as`）要覆盖所有成员；nullable 枚举还必须有无守卫的 `null`。
- `bool`、`int`、`String`、可空标量、数组、固定 Tuple、含键的映射模式、类与接口模式只靠模式本身都不算穷尽，需要一条兜底臂。`bool` 的 `true` / `false` 两臂也要补 `_` 或 capture。
- **守卫臂不参与穷尽**；`[*rest]` 对 `Array` 不是不可反驳模式，`P()`、`I()` 类型测试也不是。
- `{}` / `{**rest}` 的例外依赖 subject 的静态类型：`any` 主体上的 `case {}:` 不算兜底，必须另有不可反驳的臂。

## 不可达臂

只检查两条规则，命中即报 `UnreachableMatchArm`：

1. 某条无守卫的不可反驳臂（`_`、capture、`as` 包裹的不可反驳模式、含不可反驳分支的 OR，以及静态类型为 `Dictionary[String, V]` 时的 `{}` 与 `{**rest}`）之后的所有臂都不可达。
2. 枚举成员已在此前某条无守卫臂的**顶层**覆盖（含 OR 分支与 `as` 内层）的臂不可达；守卫臂既不覆盖也不被判不可达。

重复的字面量臂（如两个 `case 1:`）**不会**报错（第二个只是运行期不会命中）；没有其它不可达规则。

下面的程序会被拒绝：

```jadeer
func f(x: int) -> String:
    match x:
        case _:
            return "any"
        case 0:
            return "zero"

func main() -> void:
    print(f(0))
```

`jadeer check` 报告 `UnreachableMatchArm`（第二个 `case` 位于无守卫的 `_` 之后）。

## 与其它特性

- **nullable**：字面量与枚举模式会解包一层 `T?`（`null` 永不匹配非 null 的字面量）；类模式允许 `T?` 主体（`null` 不命中）；数组与映射模式不接受可空主体。
- **枚举**：`Enum.Member` 支持 `from ... import`、别名导入、`from ... import *` 与 `模块别名.Enum.Member`。底层值重复的别名枚举上的成员模式会被拒绝（`PatternTypeMismatch`）。
- **泛型**：类型参数 subject 可捕获/通配；有界类型参数按上界视图匹配类模式（`case Base(a = v)`）；泛型类不能作类模式头：裸写 `Box()` 报 `TypeArgumentCount`，写出类型实参的 `Box[int]()` 在解析阶段即被拒绝。
- **abstract / trait / interface**：抽象类可作为类模式头；trait 只能用守卫 `is T`；接口只有零字段 `I()`；接口带属性子模式被拒绝（`InvalidClassPatternType`）。
- **异常**：`match` 可用于 `try` / `except` / `finally` 内；用户异常类可作类模式头，内建异常类不行；守卫与臂体中的异常照常传播。
- **static / const**：`match` 可在静态方法内使用；`const` 不是模式（`case LIMIT:` 是 capture，见上）。
- **调用语法**：subject 与守卫里可以正常使用默认参数、关键字实参、varargs 等调用形式。
- **with**：`with` 与 `match` 可以互相嵌套——`with` 里可以写 `match`，`match` 的臂里可以写 `with`，`match` 的绑定也可以直接作管理器。

## 诊断

| 码 | 含义 |
|---|---|
| `MatchNotExhaustive` | `match` 不穷尽（位置在 subject 表达式） |
| `UnreachableMatchArm` | 某条臂不可达（位置是整条臂） |
| `PatternTypeMismatch` | 模式或子模式与静态类型不符（字面量、枚举成员、数组/Tuple、映射键、类/接口头、`void` 主体、别名枚举成员等） |
| `PatternBindingMismatch` | OR 分支绑定不同的名字或类型 |
| `DuplicatePatternBinding` | 同一臂内重复绑定同名变量 |
| `GuardMustBeBool` | 守卫不是（非可空的）`bool` |
| `InvalidClassPatternType` | 类模式头不合法（trait、带字段的接口头、内建类型/异常类、`Callable` 等） |
| `InvalidClassPatternField` | 类模式的字段不是实例字段（static 字段、方法、不存在） |

复用已有码的例子：未知枚举成员 `UnknownMember`、未解析的枚举名 `UndefinedName`、泛型类模式头 `TypeArgumentCount`、`_` 保留名 `ReservedName`。

## 当前边界

- 非目标：`match` 表达式、位置类模式 `P(a, b)`、常量/范围/类型测试模式、字典的非字符串键、泛型类模式头、泛型枚举、trait 作模式头、接口属性子模式、负数字面量模式、单行臂体。`with` 与 `match` 可以自由嵌套（见上文与 [with](/docs/with/)）。
- 其他边界：底层值重复的别名枚举不能用作成员模式；具体类或 `any` 主体上 `Interface() as n` 的 `n` 取接口类型；`print(any)` 持有枚举值时显示 `<Kind>` 而不是 `Kind.A`。

## 与闭包和 Callable

`match` 和 `with` 都可以出现在 lambda 体内；`match` 绑定与 `with` 别名可以被闭包捕获（只读）。`case Callable():` 不是合法模式头（`InvalidClassPatternType`）。详见[函数值、lambda 与闭包](/docs/closures/)；完整练习见[教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)。
