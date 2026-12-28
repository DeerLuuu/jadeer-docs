---
title: 教程 5：模式匹配与 signal 信号
description: 用 match / case 分类命令与配置，用 signal 同步通报事件，完成事件驱动的 WordLab v5。
section: 入门
order: 7
navKey: docs
updated: 2026-12-27
---

这是「从词频统计到 WordLab」六篇教程的第五篇。上一篇把 WordLab 改造成对象化的报告器：类负责数据，抽象类与接口负责扩展点，用户异常负责拒绝坏输入。这一篇给这些对象加上两件事：**用 `match` 把命令和值分门别类**，以及**用 `signal` 在分析器与观察者之间同步地通报开始、进度和完成事件**。读完后你得到的是事件驱动的 WordLab v5。

`match` 与 `signal` 可以分别学习，但它们在分析器里经常一起出现：`match` 选择要执行的命令，`signal` 把命令的执行过程报告给已连接的处理器。T5-1 到 T5-6 讲模式匹配，T5-7 到 T5-12 讲 signal，T5-13 把它们合起来。

## 你将学到什么

完成本篇后，你可以：

- 用 `match` / `case` 做分类：字面量、通配 `_`、捕获、枚举成员、OR、`as`、数组 / Tuple / 字典模式、类字段模式、接口零字段模式和 `null`。
- 写守卫、使用只读绑定，理解绑定作用域、OR 绑定一致、穷尽性、不可达臂与相关诊断。
- 知道 `match` 的当前版本边界：它是语句不是表达式，没有位置类模式、常量模式、负数字面量模式或单行臂体。
- 声明 `signal` 并用 `emit` / `connect` / `disconnect` / `is_connected` 管理 `Callable` 处理器，理解静态签名检查与同步发射的快照、重入、递归和异常传播。
- 在 trait、interface、继承、泛型和跨模块代码中使用 signal，理解连接表的生命周期与“仅同步”的当前边界。
- 把命令路由、异常分类与事件通报组合成 `WordLab v5`。

可以配合这些参考页阅读：[模式匹配 match / case](/docs/match-case/)、[signal 信号（同步 v1）](/docs/signal/)、[异常处理](/docs/exceptions/)、[函数值、lambda 与闭包](/docs/closures/)、[泛型与抽象类型](/docs/generics-abstractions/)。

## 前置条件

先完成[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)（或已经掌握类、枚举、接口、异常、`with`、闭包和 `Callable`）。本篇继续使用上一篇建立的 `wordlab` 练习目录与 `sample.txt`；所有命令都在该目录中执行。如果 `jadeer` 不在 PATH 中，请把它换成可执行文件的完整路径。

`sample.txt` 应是 UTF-8 无 BOM；从教程 4 继续的话已经准备好了。需要重建时运行：

```powershell
[IO.File]::WriteAllText("$PWD\sample.txt", "the quick brown fox`nthe lazy dog`nthe end`n", [Text.UTF8Encoding]::new($false))
```

## 最终效果

本篇的里程碑程序 `t5-13-wordlab-v5.jde` 仍然读取 `sample.txt`，用 `match` 把 `args()` 路由到不同命令，再让 `Analyzer` 通过 signal 向三个处理器同步报告开始、进度与完成。运行（不带参数）：

```powershell
jadeer run .\t5-13-wordlab-v5.jde
```

```text
started report
progress 1 / 4
progress 2 / 4
progress 3 / 4
progress 4 / 4
finished true events 4
unique 7
```

同一条命令加 `empty` 参数，走异常处理路径：

```powershell
jadeer run .\t5-13-wordlab-v5.jde -- empty
```

```text
started empty
error empty input
finished false events 0
```

加一个不认识的参数，`match` 的兜底臂给出用法提示：

```powershell
jadeer run .\t5-13-wordlab-v5.jde -- todo
```

```text
usage: wordlab [report|empty]
```

下面先把两块能力分别学扎实。

---

## T5-1 match 的基本写法

**目标**：写出第一个 `match` 语句，按值选择分支，并知道它和 `if` / `elif` 在求值顺序上的区别。

把下面的程序保存为 `t5-01-basic.jde`：

```jadeer title="t5-01-basic.jde"
enum Level { Low, Mid, High }

func level_name(level: Level) -> String:
    match level:
        case Level.Low:
            return "low"
        case Level.Mid:
            return "mid"
        case Level.High:
            return "high"

func describe(n: int) -> String:
    match n:
        case 0:
            return "zero"
        case 1 | 2:
            return "small"
        case n if n < 0:
            return "negative"
        case _:
            return "other"

func main() -> void:
    for n in [0, 2, -5, 9]:
        print(describe(n))
    print(level_name(Level.Low), level_name(Level.Mid), level_name(Level.High))
```

```powershell
jadeer run .\t5-01-basic.jde
```

```text
zero
small
negative
other
low mid high
```

- `match <subject>:` 后面至少有一条缩进的 `case <模式> [if 守卫]:` 臂，每条臂有自己的缩进代码块。`match` 是**语句**，没有返回值；需要返回时，在臂里写 `return`（`describe`、`level_name` 都是这样）。
- subject 只求值**一次**。`describe(n)` 的 `n` 被依次与 `0`、`1 | 2`、捕获 `n` 加守卫 `n < 0`、`_` 比较；第一个模式命中且守卫（如果有）为真的臂执行，执行完就结束，**不会贯穿**到下一臂。
- `case 1 | 2:` 是 OR 模式：匹配 `1` 或 `2`。不能写 `case 1, 2:`；`|` 两侧可以是更复杂的模式，但绑定要一致（T5-3）。
- `case _:` 是通配，匹配任何值且不绑定名字；`case n if n < 0:` 是捕获加守卫。`case n:` 单独出现时是捕获模式，它会接住所有值——因此通常放在最后或配合守卫。
- 没有 `when`、`default` 关键字；`default` 只是普通名字。没有单行臂（`case 1: return "one"` 不合法），臂体必须换行缩进。
- `match` 可以写在函数、方法、静态方法、循环、`try` / `with` 的代码块里；它不能写作表达式（`var x = match ...` 不支持），也不像 `if` 那样有 `elif` 链——多个分支就是多个 `case`。
- 对枚举类型，如果每个成员都写了无守卫的 `case`，编译器可以证明穷尽（`level_name` 没有 `_`）；其他类型通常需要一个通配兜底（`describe` 的 `_`）。穷尽性规则见 T5-4。

:::warning 第一个匹配就赢
臂按书写顺序测试。如果把 `case _:` 写在最前面，后面的臂永远不会执行；对枚举来说，先写了覆盖所有成员的臂之后，后面的成员或通配臂会成为不可达。先写具体模式，再写守卫，最后写兜底。
:::

**检查点**：应看到五行：`zero`、`small`、`negative`、`other`、`low mid high`。如果把 `case 1 | 2:` 写成 `case 1, 2:`，会得到语法诊断，而不是两个模式。

---

## T5-2 模式全集

**目标**：认识当前版本支持的所有模式，并能从示例中判断哪个臂会命中。

下面的完整程序把主要模式放在一起。保存为 `t5-02-patterns.jde`：

```jadeer title="t5-02-patterns.jde"
enum Kind { Idle, Busy, Done }

class Point:
    var x: int = 0
    var y: int = 0

    func _init(x0: int, y0: int) -> void:
        self.x = x0
        self.y = y0

interface Named:
    func label() -> String

class Tag:
    implements Named
    var text: String = "t"

    func _init(t: String) -> void:
        self.text = t

    func label() -> String:
        return self.text

func kind_name(k: Kind) -> String:
    match k:
        case Kind.Idle:
            return "idle"
        case Kind.Busy:
            return "busy"
        case Kind.Done:
            return "done"

func num_name(x: int) -> String:
    match x:
        case 0:
            return "zero"
        case 1 | 2:
            return "small"
        case n if n < 0:
            return "negative"
        case _:
            return "other"

func array_name(xs: Array[int]) -> String:
    match xs:
        case []:
            return "empty"
        case [1, *rest]:
            return "one-plus:" + String(len(rest))
        case [a, b]:
            return "sum:" + String(a + b)
        case _:
            return "other"

func pair_name(p: Tuple[int, String]) -> String:
    match p:
        case [1, s]:
            return "one:" + s
        case [n, _]:
            return "int:" + String(n)
        case _:
            return "?"

func map_name(d: Dictionary[String, int]) -> String:
    match d:
        case {"kind": 1, **rest}:
            return "kind1:" + String(len(rest))
        case {"kind": k}:
            return "kind:" + String(k)
        case _:
            return "other"

func point_name(p: Point) -> String:
    match p:
        case Point(x = 1, y = y):
            return "one:" + String(y)
        case Point(x = x, y = y):
            return "sum:" + String(x + y)
        case _:
            return "other"

func label_of(v: any) -> String:
    match v:
        case Named():
            return "named"
        case Tag():
            return "tag"
        case _:
            return "other"

func nullable_name(v: int?) -> String:
    match v:
        case null:
            return "null"
        case n if n != null and n > 0:
            return "positive"
        case n if n != null:
            return "nonpositive"
        case _:
            return "?"

func as_name(x: int) -> String:
    match x:
        case 42 as answer:
            return "answer=" + String(answer)
        case _:
            return "other"

func main() -> void:
    print("enum", kind_name(Kind.Idle), kind_name(Kind.Busy), kind_name(Kind.Done))
    print("num", num_name(0), num_name(2), num_name(-5), num_name(9))
    print(
        "array",
        array_name([]),
        array_name([1, 2, 3]),
        array_name([4, 5]),
        array_name([7, 8, 9, 10])
    )
    print("tuple", pair_name((1, "a")), pair_name((5, "x")))
    print("map", map_name({"kind": 1, "x": 2, "y": 3}), map_name({"kind": 7}), map_name({"other": 1}))
    print("point", point_name(Point.new(1, 5)), point_name(Point.new(2, 3)))
    print("iface", label_of(Tag.new("a")), label_of(5), label_of("x"))
    print("nullable", nullable_name(null), nullable_name(3), nullable_name(0))
    print("as", as_name(42), as_name(7))
```

```powershell
jadeer run .\t5-02-patterns.jde
```

```text
enum idle busy done
num zero small negative other
array empty one-plus:2 sum:9 other
tuple one:a int:5
map kind1:2 kind:7 other
point one:5 sum:5
iface named other other
nullable null positive nonpositive
as answer=42 other
```

逐个对照：

| 模式 | 写法示例 | 匹配什么、注意什么 |
|---|---|---|
| 字面量 | `0`、`1.5`、`"hi"`、`true`、`null` | 值相等；在 `any` 主体上按运行时标签严格比较，`1` 不匹配 `1.0`。没有负数字面量模式，负值用捕获加守卫 |
| 通配 | `_` | 任何值，不绑定名字 |
| 捕获 | `x` | 任何值，绑定为 `x`；裸类型名 / 枚举名 / 常量名也按捕获解析（见下面的陷阱） |
| 枚举成员 | `Kind.Busy` | 同一枚举的同一成员；可空枚举的 `null` 不匹配任何成员模式 |
| OR | `case 1 \| 2:` | 从左到右；各分支绑定的名字与类型必须一致 |
| as | `case 42 as answer:` | 先匹配前面的模式，再把整个 subject 绑定为 `answer`；可链式，但绑定只读 |
| 数组 | `[]`、`[a, b]`、`[1, *rest]` | 长度必须精确（无 rest）或至少 n（有 rest）；`*rest` 绑定剩余元素组成的**新数组** |
| 固定 Tuple | `[1, s]`、`[n, _]` | 按位置匹配，长度必须精确；可以写通配，不能写 `*rest` |
| 映射 | `{"kind": 1}`、`{"kind": k}`、`{**rest}`、`{}` | 主体是 `Dictionary[String, V]`；键只能是字符串字面量；没有 rest 时允许额外键 |
| 类 | `Point(x = 1, y = y)`、`Point()` | 具名实例字段子模式；空括号是类型测试（含子类，`null` 不匹配）；抽象类可作头 |
| 接口 | `Named()` | 只能零字段；按运行期的 `implements` 关系判断 |
| null | `null` | 只匹配 `null` |

结合程序看几个容易混淆的地方：

- `kind_name` 的三个 `Kind.*` 臂没有 `_`：枚举成员覆盖完整，所以 `match` 是穷尽的（T5-4）。
- `num_name` 里的 `case 1 | 2:` 是 OR；`case n if n < 0:` 是带守卫的捕获；`case _:` 兜底。
- `array_name` 中，`[]` 只匹配空数组；`[1, *rest]` 要求至少一个元素且第一个是 `1`，`rest` 是其余元素的**新数组**副本（`[1, 2, 3]` 的 `rest` 长度为 2）；`[a, b]` 严格要求长度 2，所以 `[7, 8, 9, 10]` 落到 `_`。`[*rest]` 本身对数组**不是**穷尽的（T5-4）。
- `pair_name` 的参数是 `Tuple[int, String]`，用的是 `[1, s]` 这种彼此对应的方括号模式；它不匹配嵌套数组，也不能写 `*rest`。
- `map_name` 的第一个臂 `{"kind": 1, **rest}` 要求键 `"kind"` 的值为 `1`，`rest` 得到其余条目的**新字典**（保持源字典顺序；该输入里剩余两项，所以输出 `kind1:2`）；第二个臂 `{"kind": k}` 只要求有 `"kind"` 键，额外键允许；`{"other": 1}` 没有 `"kind"`，落到 `_`。`{}` 与 `{**rest}` 都匹配任何 `Dictionary[String, V]`，所以都能单独作为兜底。
- `point_name` 的 `Point(x = 1, y = y)` 只写想检查的字段，字段必须是非静态的实例字段；`Point(x = x, y = y)` 接着匹配置换后的值；最后 `_` 兜底。`Point()` 可以用于类型测试，但类模式本身不穷尽。
- `label_of(v: any)` 的 subject 是 `any`：`Named()` 按运行期类型判断，`Tag` 实现了 `Named`，所以 `Tag` 会命中第一臂；`5` 与 `"x"` 都不命中接口，落到 `_`。`case Tag():` 在这里是冗余的（`Named()` 已经接住所有 `Tag`），但编译器没有把它判为不可达，因为不可达规则只覆盖 T5-4 列出的两条。
- `nullable_name` 的 `case null:` 先处理空值；`case n if n != null and n > 0:` 先把 `n` 收窄成 `int`，再用 `String(n)`；`case n if n != null:` 处理剩下的非正值；最后一臂 `_` 对可空标量是必需的（守卫不参与穷尽）。如果守卫写成 `n > 0` 而 `n: int?`，会得到 `InvalidOperator`。
- `as_name` 的 `case 42 as answer:` 先匹配字面量 `42`，再把值绑定成 `answer`；输出 `answer=42`。

:::danger 裸名字是捕获，不是类型或常量
`case Point:` 看起来像“匹配 `Point` 类型”，其实它声明了一个叫 `Point` 的变量并接住**任何** subject；`case Red:` 同样只是把 subject 绑定到 `Red`，`case LIMIT:`（`LIMIT` 是 `const`）也是捕获。需要类型判断时写 `Point()`；需要常量判断时写 `case n if n == LIMIT:`。下面这个完整程序演示了这个陷阱：
:::

保存为 `t5-02-capture-traps.jde`：

```jadeer title="t5-02-capture-traps.jde"
const LIMIT: int = 3

class Point:
    var x: int = 0

enum Color { Red, Green }

func main() -> void:
    match 42:
        case Point:
            print(Point == LIMIT, Point)
    match Color.Red:
        case Red:
            print(Red == Color.Red)
    match 3:
        case n if n == LIMIT:
            print("limit", n)
        case _:
            print("other")
```

```powershell
jadeer run .\t5-02-capture-traps.jde
```

```text
false 42
true
limit 3
```

第一段里 `case Point:` 绑定了一个 `int`（值为 42）的变量 `Point`，所以 `Point == LIMIT` 是 `false`，`print(Point)` 打印 `42`。第二段里 `case Red:` 绑定的是整个 subject（`Color.Red`），所以 `Red == Color.Red` 是 `true`。第三段使用 `case n if n == LIMIT:`，这才是按常量值判断的写法；因为守卫不参与穷尽，还补了 `_`。如果只是需要一个总命中的臂，也可以写 `case _:`。

**边界与 v1 限制。** `match` 是语句不是表达式；没有位置参数形式的类模式 `Point(1, 2)`、没有常量 / 范围 / 类型测试模式；映射键只能是字符串字面量；泛型类不能作类模式头；泛型枚举不是当前能力；trait 只能配合 `is` 用在守卫里，不能作模式头；接口带属性子模式不支持；没有负数字面量模式；没有单行臂体。`case Callable():`、`case ValueError():`（内置异常类）都会得到 `InvalidClassPatternType`。下面的 T5-5 会讲 nullable、泛型与异常类模式。

**检查点**：应看到 9 行：`enum idle busy done`、`num zero small negative other`、`array empty one-plus:2 sum:9 other`、`tuple one:a int:5`、`map kind1:2 kind:7 other`、`point one:5 sum:5`、`iface named other other`、`nullable null positive nonpositive`、`as answer=42 other`；陷阱程序应输出 `false 42`、`true`、`limit 3`。如果 `case Point:` 导致编译报类型错误，检查是否误写成 `case Point():` 或把变量改名。

---

## T5-3 守卫与绑定作用域

**目标**：在模式上附加条件，理解绑定在什么时候可见、能不能改、OR 分支为什么要绑定一致。

把下面的程序保存为 `t5-03-guards.jde`：

```jadeer title="t5-03-guards.jde"
func sign_of(v: int?) -> String:
    match v:
        case null:
            return "null"
        case n if n != null and n > 0:
            return "positive " + String(n)
        case n if n != null:
            return "nonpositive " + String(n)
        case _:
            return "never"

func pick(pair: Tuple[int, int]) -> String:
    match pair:
        case [a, 1] | [a, 2]:
            return "first:" + String(a)
        case _:
            return "none"

func classify(n: int) -> String:
    match n:
        case 0:
            return "zero"
        case n if n > 10:
            return "big:" + String(n)
        case n:
            return "small:" + String(n)

func shadow(x: int) -> String:
    match x:
        case x:
            return "bound:" + String(x)

func main() -> void:
    print("sign", sign_of(null), sign_of(3), sign_of(0), sign_of(-3))
    print("pick", pick((7, 1)), pick((7, 3)))
    print("classify", classify(0), classify(11), classify(5))
    print("shadow", shadow(4))
```

```powershell
jadeer run .\t5-03-guards.jde
```

```text
sign null positive 3 nonpositive 0 nonpositive -3
pick first:7 none
classify zero big:11 small:5
shadow bound:4
```

- `case <模式> if <expr>:` 的守卫必须是非可空的 `bool`；`bool?` 或 `int` 都会报 `GuardMustBeBool`。守卫在模式**命中并提交绑定之后**才求值；为假就继续测试下一臂（这时绑定不会泄漏到下一臂）；守卫自身抛出的异常向外传播。
- 守卫中的收窄可以带进臂体。`sign_of` 的 `case n if n != null and n > 0:` 在臂体里能写 `String(n)`；第二个 `case n if n != null:` 用同样的方式收窄后返回 `nonpositive`。因为守卫不参与穷尽，最后仍要 `case _:`。
- `pick` 的 `case [a, 1] | [a, 2]:` 两个 OR 分支都绑定 `a: int`，所以是合法的；若写成 `[a, 1] | [b, 2]`，名字不一致，会得到 `PatternBindingMismatch`。
- 同一个臂里重复绑定同一个名字（例如 `Point(x = x, y = x)`）会报 `DuplicatePatternBinding`。
- 绑定在它所属臂的守卫与臂体中可见，可以遮蔽外层同名参数或局部；臂结束后恢复外层含义。`shadow(x: int)` 的 `case x:` 绑定了同名的新 `x`，返回 `bound:4`，不影响外层的 `x`。
- 绑定是**只读**的：写 `n = 1` 会得到 `AssignToConst`。也不能把绑定当作 `out` 实参，或在守卫里对它重新赋值。需要新值时，声明另一个局部变量。
- 绑定的静态类型：普通捕获取 subject 的声明类型（可空 subject 的捕获仍是可空的，除非守卫收窄）；`Point() as p` 的 `p` 是 `Point`；`I() as n` 的 `n` 是接口类型 `I`。不要期待 `as` 自动去掉可空。
- `_` 不能用作 `as` 名字或 rest 名字（`ReservedName`）；例如 `case [1, *_]:` 会被拒绝。重复的 `as` 绑定、OR 两侧类型不一致、常量名当模式等问题也各自有诊断。
- `classify` 展示了多个捕获加守卫的顺序：`case n if n > 10` 在最后的 `case n:` 之前；如果把不带守卫的 `case n:` 放在前面，后面的带守卫臂就不可达了。

**检查点**：应看到 `sign null positive 3 nonpositive 0 nonpositive -3`、`pick first:7 none`、`classify zero big:11 small:5`、`shadow bound:4`。把 `sign_of` 的最后一个 `case _:` 删掉，应该得到 `MatchNotExhaustive`（守卫不算穷尽）。

---

## T5-4 穷尽性与不可达臂

**目标**：让 `match` 覆盖所有可能的值；看懂 `MatchNotExhaustive` 与 `UnreachableMatchArm`，知道哪些模式能算穷尽。

先看一个合法且穷尽的完整程序，保存为 `t5-04-exhaustive.jde`：

```jadeer title="t5-04-exhaustive.jde"
enum Color { Red, Green, Blue }

func color_name(c: Color) -> String:
    match c:
        case Color.Red:
            return "red"
        case Color.Green | Color.Blue:
            return "cool"

func state_name(b: bool) -> String:
    match b:
        case true:
            return "on"
        case false:
            return "off"
        case _:
            return "never"

func duplicate(n: int) -> String:
    match n:
        case 1:
            return "first"
        case 1:
            return "second"
        case _:
            return "other"

func dict_kind(d: Dictionary[String, int]) -> String:
    match d:
        case {}:
            return "any-map"

func main() -> void:
    print("color", color_name(Color.Red), color_name(Color.Blue))
    print("state", state_name(true), state_name(false))
    print("duplicate", duplicate(1), duplicate(2))
    print("dict", dict_kind({"a": 1}), dict_kind({}))
```

```powershell
jadeer run .\t5-04-exhaustive.jde
```

```text
color red cool
state on off
duplicate first other
dict any-map any-map
```

这个程序里的四个函数分别说明了规则：

- `color_name(c: Color)` 只写了 `Color.Red` 与 `Color.Green | Color.Blue`，没有 `_`，仍然穷尽。**只有枚举**可以只靠成员臂穷尽（包括可空枚举：`null` 和所有成员都要无守卫地覆盖）。
- `state_name(b: bool)` 写了 `true` 和 `false` 两个臂，仍需要 `case _:`；`bool`、`int`、`String`、可空标量、数组、Tuple、含键的映射模式和类/接口模式本身都不算穷尽。最后的 `_` 不会被视为不可达。
- `duplicate(n: int)` 有两个 `case 1:`。重复的字面量臂**不会**报错；运行期永远命中第一个，第二个只是冗余。
- `dict_kind(d: Dictionary[String, int])` 只用 `case {}:` 就穷尽了。`{}` 与 `{**rest}` 对字典是例外：它们都匹配任何该类型的字典，可以作为不可反驳兜底。`[*rest]` 对数组不是兜底，`[1, *rest]` 或 `[]` 等也都不是。

**穷尽性规则（`MatchNotExhaustive`，位置在 subject 表达式）：**

- 一条无守卫的通配 / 捕获 / `_ as name`（或含这些分支的 OR）可以兜底一切。
- 否则，只有枚举主体能靠无守卫的枚举成员臂覆盖：每条成员模式都要出现（可经 OR 与 `as` 包裹），可空枚举还要有无守卫的 `null` 臂。
- 有守卫的臂不参与穷尽证明；`bool`、`int`、`String`、可空标量、数组、Tuple、含键的映射模式、类与接口模式本身都不能单独穷尽（`{}` 与 `{**rest}` 对字典是上面的例外）。
- 类模式 `Point()` 是类型测试，不是兜底；`[*rest]` 不是兜底。

**不可达规则（`UnreachableMatchArm`，位置是整条臂）：**

1. 在一条无守卫的不可反驳臂（`_`、捕获、`as` 包裹的不可反驳模式、含不可反驳分支的 OR）之后，所有臂都不可达。
2. 某个枚举成员已经在此前无守卫臂的**顶层**被覆盖（含 OR 分支与 `as` 内层）时，再写该成员的臂不可达。
3. 守卫臂既不覆盖成员，也不因“之前的覆盖”被判不可达；重复的字面量臂也不报错。没有其他规则。

三个反例。先看不够穷尽：保存为 `neg-match-not-exhaustive.jde`：

```jadeer title="neg-match-not-exhaustive.jde"
func f(x: int) -> String:
    match x:
        case 0:
            return "zero"
        case 1:
            return "one"
```

`diagnostics[].code` 里会出现 `MatchNotExhaustive`。因为 `f` 在 `match` 之后没有返回语句，编译器还会同时报告 `MissingReturn`（函数可能走到末尾）；验收时以出现 `MatchNotExhaustive` 为准，不要期待“只有一个诊断”。修法：补上 `case _:` 并返回，或者让 `f` 返回 `void` 并覆盖所有情况。

再看不可达臂：保存为 `neg-match-unreachable.jde`：

```jadeer title="neg-match-unreachable.jde"
func f(x: int) -> String:
    match x:
        case _:
            return "any"
        case 0:
            return "zero"
```

`diagnostics[].code` 包含 `UnreachableMatchArm`；`case _:` 已经接住所有值，后面的 `case 0:` 永远没有机会执行。修法：把具体的臂放在通配之前，或删掉多余的通配。

最后，数组的 rest 不是兜底：保存为 `neg-match-array-rest.jde`：

```jadeer title="neg-match-array-rest.jde"
func f(xs: Array[int]) -> String:
    match xs:
        case [*rest]:
            return "many"
```

同样会出现 `MatchNotExhaustive`（以及 `MissingReturn`）。要匹配任意数组，应写 `case _:` 或 `case [*rest]` 后面再补 `case _:`；`[*rest]` 只表示“长度至少 0 的数组并绑定全部元素”，不算穷尽证明。

:::tip 默认分支放最后
写 `match` 时先把具体值 / 枚举 / 结构 / 带守卫的模式排好，最后放 `case _:`（枚举如果每个成员都写了，可以不放）。一旦某个无守卫捕获已经兜底，后面再写任何臂都会触发不可达检查。
:::

**检查点**：`t5-04-exhaustive.jde` 输出应为 `color red cool`、`state on off`、`duplicate first other`、`dict any-map any-map`；三个反例的 `jadeer check` 失败退出码为 4。`neg-match-not-exhaustive` / `neg-match-array-rest` 同时有 `MatchNotExhaustive` 与 `MissingReturn` 是正常的。

---

## T5-5 match 与 nullable、泛型、异常、静态上下文

**目标**：把 `match` 放进真实的对象和错误处理流程里：可空值、类型参数、接口、静态方法、lambda、`with`、`try` 中的用户异常。

把下面的程序保存为 `t5-05-contexts.jde`：

```jadeer title="t5-05-contexts.jde"
enum Mode { Off, On }

class Animal:
    var name: String = ""

    func _init(n: String) -> void:
        self.name = n

    func sound() -> String:
        return "..."

class Dog:
    extends Animal

    func _init(n: String) -> void:
        super._init(n)

    func sound() -> String:
        return "woof"

interface Named:
    func label() -> String

class Tag:
    implements Named
    var text: String = "t"

    func _init(t0: String) -> void:
        self.text = t0

    func label() -> String:
        return self.text

class Classifier:
    static func name(n: int) -> String:
        match n:
            case 0:
                return "zero"
            case _:
                return "other"

class Scope:
    func _enter() -> int:
        print("enter")
        return 7

    func _exit(error: BaseException?) -> bool:
        print("exit")
        return false

func mode_name(m: Mode?) -> String:
    match m:
        case null:
            return "null"
        case Mode.Off:
            return "off"
        case Mode.On:
            return "on"

func greet_animal[T: Animal](a: T) -> String:
    match a:
        case Dog() as d:
            return "dog:" + d.name
        case Animal(name = n):
            return "animal:" + n
        case _:
            return "?"

func main() -> void:
    print("mode", mode_name(null), mode_name(Mode.Off), mode_name(Mode.On))
    print("static", Classifier.name(0), Classifier.name(5))
    var f: Callable = func(n: int) -> String:
        match n:
            case 1:
                return "one"
            case _:
                return "other"
    print("lambda", f(1), f(2))
    with Scope.new() as v:
        match v:
            case 7:
                print("match-in-with", v)
            case _:
                print("other")
    var tag: any = Tag.new("x")
    match tag:
        case Named():
            print("named")
        case _:
            print("other")
    print("bounded", greet_animal[Dog](Dog.new("Rex")), greet_animal[Animal](Animal.new("Cat")))
```

```powershell
jadeer run .\t5-05-contexts.jde
```

```text
mode null off on
static zero other
lambda one other
enter
match-in-with 7
exit
named
bounded dog:Rex animal:Cat
```

这个程序覆盖的上下文：

- **可空枚举**：`mode_name(m: Mode?)` 用 `case null` 加 `Mode.Off`、`Mode.On` 三个臂就穷尽了，不需要 `_`。枚举成员模式匹配非空成员；`null` 不匹配任何成员。字面量模式会解包一层可空（`int?` 的 `3` 可以匹配 `case 3`），但 `null` 不匹配非空字面量。类模式可以匹配可空 subject，`null` 不命中；数组和映射模式不接受可空 subject。
- **静态方法中的 match**：`Classifier.name(n)` 是静态方法，里面有 `case 0` 与 `_`。`match` 不依赖 `self`。
- **lambda 与 return**：`var f: Callable = func(n: int) -> String:` 的 lambda 体里写 `match`，每个臂用 `return` 返回值。`match` 自身不是表达式，返回只能由臂中的语句完成。
- **with 中的 match**：`with Scope.new() as v:` 后，在块里对 `_enter` 返回的 `7` 做 `match`；`case 7` 命中，打印 `match-in-with 7`。
- **any 与接口模式**：`var tag: any = Tag.new("x")` 后 `case Named():` 按运行期实现关系判断为真，打印 `named`；其余情况走 `_`。接口模式只能写零字段的 `I()`。
- **有界泛型参数**：`func greet_animal[T: Animal](a: T) -> String` 里，`case Dog() as d:` 按上界 `Animal` 的视图做类模式测试，`d.name` 可读；`case Animal(name = n):` 匹配其余 `Animal`。泛型调用要写显式类型实参：`greet_animal[Dog](Dog.new("Rex"))` 与 `greet_animal[Animal](Animal.new("Cat"))`，输出 `bounded dog:Rex animal:Cat`。类模式不是穷尽的，所以最后有 `case _:`。
- **抽象类与接口**：抽象类可以作类模式头；trait 名不能作模式头，只能在守卫中写 `case x if x is SomeTrait:`。泛型类不能作类模式头，接口不能带属性子模式。当前没有位置类模式。

**用户异常类作模式头。** 再看一个短程序，保存为 `t5-05-exception-match.jde`：

```jadeer title="t5-05-exception-match.jde"
class MyErr:
    extends Exception
    func _init(message: String) -> void:
        super._init(message)

func classify(n: int) -> String:
    try:
        if n < 0:
            raise MyErr.new("negative")
        return "ok"
    except MyErr as e:
        match e:
            case MyErr():
                return "caught:" + e.message
            case _:
                return "other"

func main() -> void:
    print(classify(1), classify(-2))
```

```powershell
jadeer run .\t5-05-exception-match.jde
```

```text
ok caught:negative
```

`classify` 在 `try` 中抛出用户异常 `MyErr`，在 `except MyErr as e:` 内对 `e` 做 `match`，`case MyErr():` 是合法的类模式头，`case _:` 兜底。`classify(1)` 返回 `ok`，`classify(-2)` 抛出后捕获并返回 `caught:negative`。

- **内置异常类不能作类模式头**：`case ValueError():` 会得到 `InvalidClassPatternType`；请用 `except ValueError as e:`，然后在处理体里读 `e.message` 或用 `is` 判断。用户异常类（直接或间接 `extends Exception`）可以作类模式头。
- **match 与 try / except / finally**：`match` 可以写在三者的块里；守卫或臂体中 `raise` 的异常按普通规则向外传播，外层的 `finally` 会先执行。`except` 的 handler 内也可以放 `match`（上面的例子就是）。
- **match 与 with / 闭包**：`match` 的绑定可以被闭包捕获（只读）；`match` 可以写在 lambda 体内。subject 和守卫里可以正常使用默认参数、关键字实参、varargs 等调用语法。
- **静态方法与 const**：`match` 可用于静态方法；`const` 不是模式（`case LIMIT:` 是捕获），要写守卫。`case Callable():` 也不合法（`InvalidClassPatternType`）。

**检查点**：应看到 `mode null off on`、`static zero other`、`lambda one other`、`enter`、`match-in-with 7`、`exit`、`named`、`bounded dog:Rex animal:Cat`；异常程序应输出 `ok caught:negative`。如果 `greet_animal` 报 `TypeArgumentCount`，检查调用时是否漏了 `[Dog]` / `[Animal]`。

---

## T5-6 match 的诊断与 v1 边界

**目标**：认识匹配相关的诊断码，并在写代码前知道当前版本刻意不支持的写法。

与 `match` 直接相关的诊断码：

| `code` | 触发 | 修法 |
|---|---|---|
| `MatchNotExhaustive` | `match` 没有覆盖所有输入；位置在 subject 表达式 | 补无守卫的 `_` / 捕获，或对枚举写全成员；不要指望守卫参与穷尽 |
| `UnreachableMatchArm` | 无守卫的兜底臂之后还有臂，或枚举成员已被前一个无守卫臂覆盖 | 把具体臂放前面；删掉不可达臂；不要把 `case _:` 写在开头 |
| `PatternTypeMismatch` | 字面量 / 子模式与 subject 的静态类型不符（例如对 `int` 写 `case "zero":`） | 改成相同类型；需要按值判断时用守卫或转换 subject |
| `PatternBindingMismatch` | OR 分支绑定了不同的名字或类型 | 让每个分支绑定同名同类型的变量，例如 `[a, 1] \| [a, 2]` |
| `DuplicatePatternBinding` | 同一臂内绑定了两个同名变量 | 换一个名字；需要同一值时用 `as` 绑定整个模式 |
| `GuardMustBeBool` | 守卫不是非可空的 `bool` | 写比较或逻辑表达式；`bool?` 也要先收窄 |
| `InvalidClassPatternType` | 类模式头不是具体用户类：trait、接口带字段、`Callable`、内置异常类等 | 使用具体用户类；接口只写零字段的 `I()`；trait 用 `is` 守卫 |
| `InvalidClassPatternField` | 类模式字段不是实例字段（静态字段、方法、不存在的字段等） | 只写实例字段；需要检查其他条件时用守卫 |
| `AssignToConst` | 给模式绑定赋值或做复合赋值 | 绑定只读；把值赋给新的局部变量 |
| `ReservedName` | 把 `_` 用作 `as` 或 rest 的名字 | 起一个真实的名字，或用 `_` 作为通配但不要绑定 |
| `UnknownMember` / `UndefinedName` / `TypeArgumentCount` | 未知枚举成员、未解析的枚举名、泛型类模式头未带实参等 | 对照拼写与类型定义；泛型类不能作模式头 |
| `MissingReturn` | 函数在 `match` 后仍可能无返回值（常与 `MatchNotExhaustive` 同时出现） | 让每个臂都返回，或补全覆盖与结尾返回 |

`PatternTypeMismatch` 的最小例子：保存为 `neg-match-pattern-type.jde`：

```jadeer title="neg-match-pattern-type.jde"
func f(x: int) -> String:
    match x:
        case "zero":
            return "zero"
        case _:
            return "other"
```

`diagnostics[].code` 会是 `PatternTypeMismatch`。`case "zero"` 永远不可能匹配 `int`；如果要在整数上按值分类，写整数或守卫。

**当前版本的边界（不要写进“已支持”的区域）：**

- `match` 是**语句**，不是表达式；没有 `match` 表达式，也没有单行臂体（`case 1: return ...` 不支持），必须换行并缩进。
- 没有位置参数形式的类模式 `Point(1, 2)`；字段子模式只能写 `字段名 = 模式`。
- 没有常量模式（`const` 名不是模式）、范围模式（`case 1..9`）或独立的类型测试模式（`case is Point`）；需要的效果用 `Point()`、守卫 `is` 和比较表达式组合。
- 映射模式的键只能是字符串字面量，不能用变量、整数或常量名；没有 rest 的映射模式允许额外键。
- 泛型类不能作类模式头；泛型枚举不在当前支持范围；trait 只能配合 `is` 守卫；接口模式只有 `I()`，不能写属性子模式；内置异常类不能作类模式头（用户异常类可以）。
- 没有负数字面量模式；负值用捕获加 `n < 0` 之类的守卫。
- `[*rest]` 不是数组的穷尽依据；数组、Tuple、类、接口、可空标量等通常需要 `_`；`{}` 与 `{**rest}` 对 `Dictionary` 是可以单独穷尽当前类型的例外。
- 重复的字面量臂不会报不可达；它们只是运行期永远走不到后面的那一个。`guard` 为假的臂不覆盖任何情况。

更具体的诊断代码与最小复现见 T5-14。`match` 与 `with`、异常、闭包的组合在 T5-5 已经验证可用，不需要把它们当作“未来功能”。

**检查点**：把 `neg-match-pattern-type.jde` 交给 `jadeer check --json`，`diagnostics[].code` 应为 `PatternTypeMismatch`；再用一个 `func f(c: Callable)` 里写 `case Callable():` 的小文件，确认得到的是 `InvalidClassPatternType`。对照上面的边界列表，你应该能解释为什么 `case LIMIT:` 是捕获、为什么 `[*rest]` 不能单独穷尽数组、为什么接口模式只能写 `I()`。

---

## T5-7 signal：声明与四个成员操作

**目标**：在类里声明 signal，用 `connect` 挂上处理器，用 `emit` 同步调用它们，用 `disconnect` / `is_connected` 管理连接。

把下面的程序保存为 `t5-07-signal-basic.jde`：

```jadeer title="t5-07-signal-basic.jde"
class Gate:
    signal opened()
    signal changed(x: int)

func on_opened() -> void:
    print("opened")

func on_changed(x: int) -> void:
    print("changed", x)

class Bell:
    signal rung(n: int)

    func ring(n: int) -> void:
        print("ring", n)
        rung.emit(n)

func main() -> void:
    var g: Gate = Gate.new()
    print("connected0", g.changed.is_connected(on_changed))
    g.changed.connect(on_changed)
    g.opened.connect(on_opened)
    print("connected1", g.changed.is_connected(on_changed))
    g.changed.emit(1)
    g.opened.emit()
    g.changed.disconnect(on_changed)
    print("connected2", g.changed.is_connected(on_changed))
    g.changed.emit(2)
    var b: Bell = Bell.new()
    b.rung.connect(func(n: int) -> void: print("heard", n))
    b.ring(3)
```

```powershell
jadeer run .\t5-07-signal-basic.jde
```

```text
connected0 false
connected1 true
changed 1
opened
connected2 false
ring 3
heard 3
```

**声明。** `signal name(params)` 只能写在 `class` / `abstract class` / `trait` / `interface` 的成员位置。参数必须**显式写类型**，而且只能是普通的必填位置参数：不能有默认值、`out`、`*args` 或 `**kwargs`，也没有返回类型；不能给 signal 加 `static` / `async` / `abstract` 修饰符。`Gate` 同时声明了无参数的 `opened()` 和带一个 `int` 的 `changed(x: int)`；`Bell.rung` 在类自己的方法里用裸名 `rung.emit(n)` 发射。signal 与字段、方法、`const`、trait 复制的成员**共享成员命名空间**：同一个类里重名是 `DuplicateMember`，子类也不能重新声明继承来的 signal。

signal **不是类型**也不是值：不能写 `var x: changed`，不能写 `var h: any = e.changed`，也不能把它打印、返回、放进容器。这些误用会得到 `InvalidSignalUse` 或 `UnknownType`。只有四个成员操作：

| 操作 | 实参 | 返回 | 说明 |
|---|---|---|---|
| `sig.emit(a1, ..., an)` | 恰好 n 个位置实参，逐位可赋给参数类型 | `void` | 按连接顺序同步调用处理器 |
| `sig.connect(h)` | 单个位置实参，`h: Callable`（非可空） | `void` | 允许重复连接，每一条都会保留 |
| `sig.disconnect(h)` | 同上 | `void` | 断开**最先**一个相等的处理器；没有匹配则不做事 |
| `sig.is_connected(h)` | 同上 | `bool` | 当前连接表中是否存在任一条相等的处理器 |

- 接收者可以是类实例、`self.sig` / `self.changed.emit(...)`、类方法体里的裸名 `changed.emit(...)`，也可以是接口或抽象类类型的值。**类名**不是接收者：`Gate.changed.connect(...)` 会报 `InstanceMemberViaClass`（经类名访问实例 signal）。
- 接收者如果是可空类型，先收窄：`var g: Gate? = ...; if g != null: g.changed.emit(1)`。未收窄的可空接收者会报 `NullableAccess`；`any` 接收者也要先收窄到具体类（或接口类型）。
- `emit` 参数只支持普通的必填位置实参：不支持默认值、`out`、关键字、`*` / `**` 展开；传错个数或类型会得到 `CallArgumentCount` / `CallArgumentType` 等既有诊断。`connect` / `disconnect` / `is_connected` 的参数必须是 `Callable`；传 `int` 会得到 `CallArgumentType`。
- 程序输出里的顺序：连接前 `connected0 false`；`connect(on_changed)` 后 `connected1 true`；`changed.emit(1)` 同步调用并打印 `changed 1`；`opened.emit()` 调用带 0 个参数的处理器打印 `opened`；`disconnect` 后 `connected2 false`，再 `emit(2)` 没有任何输出。
- `Bell.ring(3)` 是类内方法调用 `rung.emit(3)` 的入口。`connect` 的 handler 是 lambda，它被同步调用并打印 `heard 3`。`emit` 结束前处理器已经执行完，没有排队或延迟。

:::warning signal 不是事件对象
不能把 `e.changed` 存进变量、作为参数传递或返回；能写的只有 `e.changed.emit(...)`、`.connect(...)`、`.disconnect(...)`、`.is_connected(...)` 这四个直接调用。也不存在 `Signal[T]` 这样的泛型类型名；泛型类里的 signal 是另一回事（T5-11）。
:::

**检查点**：应看到 `connected0 false`、`connected1 true`、`changed 1`、`opened`、`connected2 false`、`ring 3`、`heard 3`。如果 `changed 1` 出现了两次，检查是否把 `connect` 写了两遍（重复连接本来就是合法的）。

---

## T5-8 处理器与静态签名检查

**目标**：弄清哪些 `Callable` 可以作处理器，编译器在什么时候检查签名，以及“不透明 `Callable`”的运行期边界。

把下面的程序保存为 `t5-08-handlers.jde`：

```jadeer title="t5-08-handlers.jde"
class Emitter:
    signal ping(n: int)

    static func stat(n: int) -> void:
        print("static", n)

class Listener:
    var prefix: String = ""

    func _init(p: String) -> void:
        self.prefix = p

    func on_ping(n: int) -> void:
        print(self.prefix, n)

func top(n: int) -> void:
    print("top", n)

func main() -> void:
    var e: Emitter = Emitter.new()
    var a: Listener = Listener.new("a")
    var b: Listener = Listener.new("b")
    e.ping.connect(top)
    e.ping.connect(Emitter.stat)
    e.ping.connect(a.on_ping)
    e.ping.connect(b.on_ping)
    var lambda_handler: Callable = func(n: int) -> void: print("lambda", n)
    e.ping.connect(lambda_handler)
    var opaque: Callable = top
    e.ping.connect(opaque)
    e.ping.emit(1)
    print("connected", e.ping.is_connected(a.on_ping), e.ping.is_connected(b.on_ping))
    e.ping.disconnect(a.on_ping)
    print("connected-after", e.ping.is_connected(a.on_ping))
    var wrong: Callable = func(x: int, y: int) -> void: print("never", x, y)
    e.ping.connect(wrong)
    try:
        e.ping.emit(2)
    except TypeError:
        print("arity")
    e.ping.disconnect(wrong)
    e.ping.emit(3)
```

```powershell
jadeer run .\t5-08-handlers.jde
```

```text
top 1
static 1
a 1
b 1
lambda 1
top 1
connected true true
connected-after false
top 2
static 2
b 2
lambda 2
top 2
arity
top 3
static 3
b 3
lambda 3
top 3
```

合法处理器包括：

- 顶层函数或导入的函数：`on_ping`、`top`；
- 静态方法：`Emitter.stat`；
- 绑定实例方法：`a.on_ping`、`b.on_ping`。跨实例也可以，`e.ping.connect(b.on_ping)` 把 `b` 的处理器挂到 `e` 的 signal 上；调用时 `self` 是 `b`；
- lambda / 闭包：`lambda_handler`；
- 不透明 `Callable`：变量 `opaque`、参数、字段或调用结果，只要静态类型是 `Callable`（非可空）。

**静态可解析的处理器引用**（上面除 `opaque` 与 `lambda_handler` 这两个 `Callable` 变量外的直接引用）在 `connect` / `disconnect` / `is_connected` 三处都检查签名：

- 参数个数必须相等，逐位类型必须一致；
- 形参必须全是普通参数（没有 `out`，引用目标本身也不能带默认值 / `*args` / `**kwargs` / `out`，否则在构造引用时就报 `UnsupportedCallableSignature`）；
- 返回类型必须是 `void`。

不满足时得到 `SignalHandlerMismatch`（位置是传给 `connect` 的 handler 实参表达式）。例如一个 `func bad(s: String) -> void` 连接到 `signal ping(n: int)` 会直接编译失败。

**不透明 `Callable`** 的编译期不检查签名：`opaque` 在这里等于 `top`，没有问题；`wrong` 是一个接受两个 `int` 的 lambda，赋给 `Callable` 之后静态上仍是 `Callable`，所以 `connect(wrong)` 不报错。第一次 `e.ping.emit(2)` 时，处理器列表依次是 `top`、`Emitter.stat`、`b.on_ping`、`lambda_handler`、`opaque`、`wrong`（`a.on_ping` 已断开）。前五个都执行并打印，到 `wrong` 时发现**实参个数**不符，抛出可捕获的 `TypeError`：

- 这个运行期检查只比较个数，不重新检查实参类型；`wrong` 的两个参数都是 `int` 也一样会在只有一个实参时失败。
- 异常从 `emit` 抛出，立即中止剩余处理器；本例没有更多处理器，`try` 把 `TypeError` 捕获后打印 `arity`。
- 连接表不因异常自动清理；随后 `disconnect(wrong)`，再 `emit(3)`，剩下的处理器照常执行。
- 如果处理器从未被 `emit` 过，不透明 `Callable` 的个数不符不会报错。

**相等与断开。** 函数 / 静态方法是同一个目标时相等；绑定方法需要“同一个方法 + 同一个接收者对象”才相等（`a.on_ping` 与 `b.on_ping` 不等）；闭包按对象身份比较；不同类型永不相等。`connect` 允许同一个处理器重复连接，`emit` 会按条目调用多次；每次 `disconnect` 只移除最先一个匹配，`is_connected` 只要有一个匹配就是 `true`。这里的输出里 `top` 出现两次，是因为 `top` 和 `opaque`（值也是 `top`）被连接了两次；`a.on_ping` 断开后，`emit(2)` 不再打印 `a 2`。

另外，上例的 `lambda_handler` 和 `wrong` 都是通过局部变量连接，连接点看到的静态类型是 `Callable`，所以 lambda 的签名也没有在这里被静态比对；如果你直接把 lambda 写在 `connect(...)` 里，它同样按不透明 `Callable` 处理，运行期查个数。需要编译期发现签名错误时，把 handler 写成有名字的函数 / 方法引用。直接写 `e.ping.connect(1)` 则不是合法 `Callable` 实参，会得到 `CallArgumentType`。

**检查点**：输出应依次包含：
`top 1`、`static 1`、`a 1`、`b 1`、`lambda 1`、`top 1`，然后 `connected true true`、`connected-after false`，再是 `top 2`、`static 2`、`b 2`、`lambda 2`、`top 2`、`arity`，最后是带 `3` 的五行。`a 1` 只出现一次、`a 2` 不出现；`arity` 之前没有第 6 个处理器输出。

---

## T5-9 同步发射：快照、重入、递归

**目标**：理解 `emit` 的求值顺序和连接表快照语义，能预测“在处理器里 connect / disconnect / 再 emit”会发生什么。

现在把 signal 的主要语义放在一个完整程序里。保存为 `t5-09-signal-full.jde`（约 140 行）：

```jadeer title="t5-09-signal-full.jde"
class Emitter:
    signal ping(n: int)

func on_ping(n: int) -> void:
    print("ping", n)

func after(n: int) -> void:
    print("after", n)

func boom(n: int) -> void:
    print("boom", n)
    if n == 2:
        raise ValueError.new("halt")

class Counter:
    var total: int = 0

    func on_step(n: int) -> void:
        self.total = self.total + n
        print("step", n, self.total)

class Relay:
    signal tick(n: int)

    func fire(n: int) -> void:
        self.tick.emit(n)

trait Listener:
    signal heard(x: int)

    func announce(x: int) -> void:
        heard.emit(x)

interface Watchable:
    signal ticked(n: int)

class Watch:
    uses Listener
    implements Watchable
    signal ticked(n: int)

class Box[T]:
    signal changed(x: T)

    func set(x: T) -> void:
        self.changed.emit(x)

func on_heard(x: int) -> void:
    print("heard", x)

func on_ticked(n: int) -> void:
    print("ticked", n)

func on_changed(x: int) -> void:
    print("changed", x)

class BaseEvent:
    signal changed(n: int)

class SubEvent:
    extends BaseEvent

func main() -> void:
    var e: Emitter = Emitter.new()
    print("connected0", e.ping.is_connected(on_ping))
    e.ping.connect(on_ping)
    print("connected1", e.ping.is_connected(on_ping))
    e.ping.emit(1)
    e.ping.emit(2)
    e.ping.disconnect(on_ping)
    print("connected2", e.ping.is_connected(on_ping))
    e.ping.emit(3)

    var c: Counter = Counter.new()
    e.ping.connect(c.on_step)
    e.ping.emit(4)
    e.ping.emit(5)
    e.ping.disconnect(c.on_step)

    e.ping.connect(on_ping)
    e.ping.connect(on_ping)
    e.ping.emit(6)
    e.ping.disconnect(on_ping)
    print("still", e.ping.is_connected(on_ping))
    e.ping.emit(7)
    e.ping.disconnect(on_ping)

    var late: Callable = func(n: int) -> void: print("late", n)
    var add_late: Callable = func(n: int) -> void:
        print("adder", n)
        e.ping.connect(late)
    e.ping.connect(add_late)
    e.ping.emit(8)
    print("late-now", e.ping.is_connected(late))
    e.ping.emit(9)
    e.ping.disconnect(add_late)
    e.ping.disconnect(late)

    var remover: Callable? = null
    remover = func(n: int) -> void:
        print("remover", n)
        e.ping.disconnect(remover as Callable)
        print("remover-now", e.ping.is_connected(on_ping))
    e.ping.connect(remover as Callable)
    e.ping.connect(on_ping)
    e.ping.emit(10)
    print("remover-still", e.ping.is_connected(remover as Callable))
    e.ping.emit(11)
    e.ping.disconnect(on_ping)

    var r: Relay = Relay.new()
    r.tick.connect(boom)
    r.tick.connect(after)
    r.tick.emit(1)
    try:
        r.tick.emit(2)
    except ValueError as ex:
        print("caught", ex.message)
    r.tick.emit(3)

    var rec: Relay = Relay.new()
    var bounce: Callable? = null
    bounce = func(n: int) -> void:
        print("bounce", n)
        if n > 0:
            rec.tick.emit(n - 1)
    rec.tick.connect(bounce as Callable)
    rec.tick.connect(after)
    rec.tick.emit(2)

    var w: Watch = Watch.new()
    w.heard.connect(on_heard)
    w.announce(11)
    var watchable: Watchable = w
    w.ticked.connect(on_ticked)
    watchable.ticked.emit(12)

    var b: Box[int] = Box[int].new()
    b.changed.connect(on_changed)
    b.set(13)

    var s: SubEvent = SubEvent.new()
    s.changed.connect(on_changed)
    var base: BaseEvent = s
    base.changed.emit(14)
```

```powershell
jadeer run .\t5-09-signal-full.jde
```

```text
connected0 false
connected1 true
ping 1
ping 2
connected2 false
step 4 4
step 5 9
ping 6
ping 6
still true
ping 7
adder 8
late-now true
adder 9
late 9
late 10
remover 10
remover-now true
ping 10
remover-still false
late 11
ping 11
boom 1
after 1
boom 2
caught halt
boom 3
after 3
bounce 2
bounce 1
bounce 0
after 0
after 1
after 2
heard 11
ticked 12
changed 13
changed 14
```

按 `main` 的顺序读输出：

**（1）四个操作与绑定方法（输出开头到 `step 5 9`）。** `connected0 false` → `connect(on_ping)` → `connected1 true`；`emit(1)`、`emit(2)` 各打印一次 `ping 1`、`ping 2`；`disconnect(on_ping)` 后 `connected2 false`，`emit(3)` 静默。接下来 `e.ping.connect(c.on_step)` 把 `Counter` 实例的方法挂上；`emit(4)` 与 `emit(5)` 同步调用它，`self.total` 依次变成 `4`、`9`，打印 `step 4 4`、`step 5 9`。绑定方法处理器每次调用都写回它自己的接收者。

**（2）重复连接与断开（`ping 6` 两行开始）。** `e.ping.connect(on_ping)` 连续调用两次，连接表里有两个条目；`emit(6)` 按条目调用两次，所以 `ping 6` 出现两次。第一次 `disconnect(on_ping)` 只移除最先一个，`still true`，`emit(7)` 仍打印一次 `ping 7`；第二次 `disconnect` 才清空。`is_connected` 只回答“至少有一个匹配”。

**（3）快照、连接在 emit 中的效果（`adder 8` 到 `ping 11`）。** 这一段是重点：

- 先 `e.ping.connect(add_late)`。`add_late` 闭包体是“打印 `adder n`，然后 `e.ping.connect(late)`”。
- `e.ping.emit(8)` 时，快照只有 `[add_late]`；它打印 `adder 8`，并在处理器里连接 `late`。这个连接加入**当前表**，但不在本次快照里，所以 `8` 不会调用 `late`。`emit(8)` 返回后 `late-now true` 说明 `late` 现在已连接。
- `e.ping.emit(9)` 的快照是 `[add_late, late]`。`add_late` 再次运行，打印 `adder 9`，并**又连接了一次 `late`**；然后 `late` 按快照打印一次 `late 9`。此时当前表里有 `[add_late, late, late]`。
- 接着 `disconnect(add_late)` 和一次 `disconnect(late)`：前者移除 `add_late`，后者只移除**一个** `late`，所以还剩一个 `late`。
- 随后的 `remover` 段在 `emit(10)` 前连接了 `remover` 和 `on_ping`，当前表顺序是 `[late, remover, on_ping]`，于是 `emit(10)` 依次打印 `late 10`、`remover 10`、`remover-now true`、`ping 10`。`remover` 在处理器内调用 `e.ping.disconnect(remover as Callable)` 并查询 `is_connected(on_ping)`：`is_connected` 读的是**当前表**，所以 `on_ping` 仍是 `true`。尽管 `remover` 已把自己从当前表移除，它在 `emit(10)` 的快照里，所以已经调用过了。
- `emit(10)` 后 `remover-still false`；`emit(11)` 的快照是 `[late, on_ping]`（`remover` 不在了），打印 `late 11`、`ping 11`。最后 `disconnect(on_ping)`。

所以要记住：**`emit` 先求值接收者一次，再从左到右求值各实参一次，然后才复制当前连接表作为快照；对快照中的每个处理器同步调用。** 处理器里的 `connect` 不影响本次快照（但影响后续 `emit` 与当前 `is_connected`）；处理器里的 `disconnect` 不撤销已经在快照里的调用，只移除当前表里的条目。实参求值发生在取快照之前——实参求值期间抛异常就不会取快照、不会调用任何处理器（T5-10 有例子）。实参求值期间发生的 `connect` 会进入本次快照。

**（4）处理器异常会中止剩余处理器（`boom 1` 到 `after 3`）。** `Relay.tick` 连接了 `boom` 和 `after`。`emit(1)` 正常：`boom 1`、`after 1`。`emit(2)` 时 `boom` 打印 `boom 2` 后抛出 `ValueError("halt")`，`after` 不再被调用；外层的 `try` 捕获后打印 `caught halt`。连接表没有自动改变：`emit(3)` 仍打印 `boom 3`、`after 3`。`emit` 不捕获、不转换处理器异常；未捕获时按普通语言异常的 stderr 与退出码 1 处理。

**（5）递归 emit（`bounce 2` 到 `after 2`）。** `bounce` 闭包在 `n > 0` 时再次 `rec.tick.emit(n - 1)`。`rec.tick` 连接了 `bounce` 和 `after`，`emit(2)` 的快照是 `[bounce, after]`：

1. 最外层调用 `bounce 2`；`n > 0`，它调用嵌套的 `emit(1)`。嵌套 `emit` 独立取快照 `[bounce, after]`。
2. 嵌套 `bounce 1` 再调用 `emit(0)`；`emit(0)` 的快照仍是 `[bounce, after]`，`bounce 0` 不递推，接着执行它的 `after 0`，返回。
3. 回到 `emit(1)`，`bounce 1` 已返回，继续快照里的 `after 1`，返回。
4. 回到 `emit(2)`，`bounce 2` 已返回，继续快照里的 `after 2`。

输出是 `bounce 2`、`bounce 1`、`bounce 0`、`after 0`、`after 1`、`after 2`。每个嵌套 `emit` 完整执行后才回到外层；递归深度受虚拟机的调用深度和步数限制。这里没有事件队列：处理器在 `emit` 返回前已经同步执行完。

**（6）trait、接口、泛型与继承（输出最后几行）。** `Watch` 用 `uses Listener` 得到 `heard` signal 和 `announce` 方法；`w.heard.connect(on_heard)` 后 `w.announce(11)` 触发 `heard 11`。`Watch` 还 `implements Watchable` 并声明自己的 `ticked`；通过 `w.ticked` 连接后，用接口类型 `watchable.ticked.emit(12)` 发射，仍然是同一个对象的同一张连接表，打印 `ticked 12`。`Box[int]` 的 signal 参数按 `T=int` 替换，`b.set(13)` 触发 `changed 13`；`SubEvent` 继承 `BaseEvent` 的 `changed`，通过 `SubEvent` 引用连接、通过 `BaseEvent` 引用发射，打印 `changed 14`。这些组合的规则见 T5-11。

**检查点**：38 行（从 `connected0 false` 到 `changed 14`）逐个对照上面的说明；最容易写错的是 `late 10` / `late 11` 这两行——它们来自 `add_late` 在 `emit(9)` 中第二次连接 `late` 后，单次 `disconnect(late)` 只移除了一个条目。如果只有一行 `late`，请检查 `disconnect` 的次数与 `add_late` 是否在 `emit(9)` 时仍连接着。

---

## T5-10 异常与 signal

**目标**：知道处理器抛异常时 `emit` 会做什么、不会做什么，并把它放进 `try` / `with` 的清理流程。

把下面的程序保存为 `t5-10-signal-errors.jde`：

```jadeer title="t5-10-signal-errors.jde"
class Emitter:
    signal ping(n: int)

func boom(n: int) -> void:
    print("boom", n)
    if n == 2:
        raise ValueError.new("halt")

func after(n: int) -> void:
    print("after", n)

func bad_arg() -> int:
    raise ValueError.new("bad arg")

class Scope:
    func _enter() -> void:
        print("enter")

    func _exit(error: BaseException?) -> bool:
        if error != null:
            print("exit-with", error.message)
        else:
            print("exit")
        return false

func main() -> void:
    var e: Emitter = Emitter.new()
    e.ping.connect(boom)
    e.ping.connect(after)
    e.ping.emit(1)
    try:
        e.ping.emit(2)
    except ValueError as err:
        print("caught", err.message)
    print("still", e.ping.is_connected(after))
    e.ping.emit(3)
    try:
        e.ping.emit(bad_arg())
    except ValueError as err:
        print("arg", err.message)
    try:
        with Scope.new():
            e.ping.emit(2)
    except ValueError as err:
        print("with-caught", err.message)
```

```powershell
jadeer run .\t5-10-signal-errors.jde
```

```text
boom 1
after 1
boom 2
caught halt
still true
boom 3
after 3
arg bad arg
enter
boom 2
exit-with halt
with-caught halt
```

- **处理器异常中止本次 `emit` 的剩余处理器。** `e.ping` 连接了 `boom` 与 `after`。`emit(1)` 打印 `boom 1`、`after 1`；`emit(2)` 时 `boom` 先打印 `boom 2`，然后抛出 `ValueError("halt")`，`after` 没有被调用。`try` 接住后打印 `caught halt`。
- **异常不改变连接表。** 捕获之后 `after` 仍然连接着（`still true`），`emit(3)` 又打印 `boom 3`、`after 3`。`emit` 不捕获、不转换、也不自动断开任何处理器；它把异常从调用点传出去。未捕获时就是普通的语言异常：`Uncaught ValueError: halt`，退出码 1。
- **实参求值在取快照之前。** 下一段 `e.ping.emit(bad_arg())` 的接收者求值后，`bad_arg()` 先抛出 `ValueError("bad arg")`；这时还没有取连接快照，所以 `boom` 和 `after` 都没有被调用，只打印 `arg bad arg`。快照是“实参全部求值完成之后才复制”的；反过来，实参求值过程里发生的 `connect` 会进入本次快照（见 T5-9 的规则）。
- **`with` 的 `_exit` 收到被中断的异常。** 最后一个 `try` 里先用 `with Scope.new():` 进入作用域，再 `emit(2)`：`boom 2` 抛错后，`before`/`after` 这样的后续处理器不再执行，`Scope._exit` 收到 `ValueError("halt")`，打印 `exit-with halt`；然后外层 `except` 打印 `with-caught halt`。`_exit` 仍然完整执行，说明异常传播和资源清理是两条独立的规则：处理器异常照常触发清理，清理完成后异常继续传给 `except`。
- **不透明处理器的运行期错误同样中止并传播。** T5-8 里的 `wrong` 在 `emit(2)` 时抛出的可捕获 `TypeError` 与这里的 `ValueError` 行为相同：已执行的处理器完成，剩余处理器不执行，连接表保持，调用方可以 `try` 住。
- **宿主异常可捕获，虚拟机错误不在异常表里。** 如果处理器调用 `int("abc")` 或读不存在的文件，得到的是宿主异常：可被外层 `except HostError`（或具体子类）接住，未捕获时退出码 1；如果处理器本身发生越界/除零，是虚拟机错误（退出码 5，`except`、`finally` 与 `with` 的 `_exit` 都不会运行）。不要把“处理器内所有错误都能被 `try` 捕获”当成规则。
- 处理器内部在抛错前已经做过的连接或断开**会保留**；没有事务回滚。需要“要么全成功要么全撤销”的效果，得自己用 `with` 资源或状态记录来实现。
- 递归 `emit` 中任何一层抛出的异常会穿过各层调用回到最外层调用点；中间层的剩余快照条目同样不会执行（可以用 T5-9 的 `bounce` 加一个 `if n == 1: raise ...` 自行验证）。

**检查点**：应看到 12 行输出，其中 `boom 2` 后面紧接 `caught halt`（没有 `after 2`），`boom 3` 后面仍有 `after 3`；`arg bad arg` 之后没有额外的 `boom`/`after`；最后四行是 `enter`、`boom 2`、`exit-with halt`、`with-caught halt`（`enter` 属于最后一段）。如果 `after 2` 出现，说明你把它连接到了另一张表或没有重新 `connect`。

---

## T5-11 trait、interface、继承与泛型 signal

**目标**：把 signal 当作普通成员放进抽象与泛型体系，知道复制、接口要求、继承共享和泛型替换的规则。

把下面的程序保存为 `t5-11-signal-composition.jde`：

```jadeer title="t5-11-signal-composition.jde"
trait Alert:
    signal heard(x: int)

    func announce(x: int) -> void:
        heard.emit(x)

interface Watchable:
    signal ticked(n: int)

class Watch:
    uses Alert
    implements Watchable
    signal ticked(n: int)

trait Noise:
    signal beep(n: int)

interface Beepable:
    signal beep(n: int)

class Robot:
    uses Noise
    implements Beepable
    func reset() -> void:
        beep.emit(0)

class BaseEvent:
    signal changed(n: int)

class SubEvent:
    extends BaseEvent

class Box[T]:
    signal changed(x: T)

    func set(x: T) -> void:
        self.changed.emit(x)

func on_heard(x: int) -> void:
    print("heard", x)

func on_ticked(n: int) -> void:
    print("ticked", n)

func on_changed(x: int) -> void:
    print("changed", x)

func on_beep(n: int) -> void:
    print("beep", n)

func main() -> void:
    var w: Watch = Watch.new()
    w.heard.connect(on_heard)
    w.announce(11)
    var watchable: Watchable = w
    w.ticked.connect(on_ticked)
    watchable.ticked.emit(12)

    var robot: Robot = Robot.new()
    robot.beep.connect(on_beep)
    var beepable: Beepable = robot
    beepable.beep.emit(13)
    robot.reset()

    var b: Box[int] = Box[int].new()
    b.changed.connect(on_changed)
    b.set(14)

    var s: SubEvent = SubEvent.new()
    s.changed.connect(on_changed)
    var base: BaseEvent = s
    base.changed.emit(15)
    print("same-table", s.changed.is_connected(on_changed), base.changed.is_connected(on_changed))
```

```powershell
jadeer run .\t5-11-signal-composition.jde
```

```text
heard 11
ticked 12
beep 13
beep 0
changed 14
changed 15
same-table true true
```

- **trait 里的 signal 随 `uses` 复制。** `trait Alert` 声明 `signal heard(x: int)`，并提供 `announce` 方法；`class Watch: uses Alert` 后，`Watch` 拥有 `heard` 和 `announce`，`w.heard.connect(on_heard)`、`w.announce(11)` 触发 `heard 11`。trait 方法体里的 `heard.emit(x)` 中的 `heard` 是使用类的 signal。每个使用类得到自己的一份复制（字段、静态成员和 signal 都是如此；连接表仍是每个对象、每个 signal 名独立）。
- **interface 里的 signal 是实现要求。** `interface Watchable: signal ticked(n: int)`；`Watch` 声明了自己的 `signal ticked(n: int)` 来满足它。连接通过 `w.ticked` 做，发射通过接口类型的 `watchable.ticked.emit(12)` 做，操作的是同一张表：输出 `ticked 12`。
- **trait 复制来的 signal 也可以满足接口。** `trait Noise` 有 `signal beep(n: int)`，`interface Beepable` 要求同名同参数的 `beep`；`class Robot: uses Noise; implements Beepable` 没有自己再声明 `beep`，仍然满足接口，因为实现闭包里能找到 trait 复制的 signal。`robot.beep.connect(on_beep)` 后先通过接口 `beepable.beep.emit(13)`，再通过 `robot.reset()` 里的裸名 `beep.emit(0)`，两次都打印（`beep 13`、`beep 0`）。接口类型上的接收者不是另一张表，它按对象的实际类表 + signal 名找到同一张连接表。两个不同的实现类各自持有独立连接。
- **继承共享同一张表。** `class SubEvent: extends BaseEvent` 继承 `changed`；通过子类引用 `s.changed.connect(on_changed)` 连接，再通过基类引用 `base.changed.emit(15)` 发射，输出 `changed 15`。两个引用指向同一对象，`s.changed.is_connected(on_changed)` 与 `base.changed.is_connected(on_changed)` 都是 `true`（`same-table true true`）。子类不能重新声明同名的 `changed`；那会得到 `DuplicateMember`。
- **泛型 signal 按类型实参替换、运行期擦除。** `class Box[T]: signal changed(x: T)`；`Box[int].new()` 的 `changed` 接收 `int`，`b.changed.connect(on_changed)`（`on_changed(x: int)`）通过静态检查，`b.set(13)` 打印 `changed 13`。泛型只生成一份运行期类；signal 没有按 `T` 的特化表。`Box[String]` 的 `changed` 仍要求 `(String) -> void` 的静态签名。
- **同一接口体内重复 signal** 报 `DuplicateMember`；**不同接口在继承闭包里重复声明同名成员** 报 `InterfaceMemberConflict`；**两个 trait 提供同名但参数不兼容的 signal** 报 `TraitMemberConflict`；**类自己重复声明 signal** 或**子类重声明继承来的 signal** 报 `DuplicateMember`。实现类没有相应 signal 时是 `InterfaceNotSatisfied`，有但参数不符时是 `InterfaceImplementationMismatch`。
- **成员命名空间共享。** signal 不能与同类的字段、方法、`const` 同名；trait 复制发生冲突时按 trait 冲突规则报错。`signal` 本身仍不是类型或值。
- 抽象类也可以声明 signal，具体子类继承使用；接口的 signal 没有“显式实现”语法，类通过自身或继承/复制的同名同型 signal 满足。

**检查点**：应看到 7 行：`heard 11`、`ticked 12`、`beep 13`、`beep 0`、`changed 14`、`changed 15`、`same-table true true`。如果 `ticked 12` 没有输出，检查 `Watch` 是否真的声明了 `ticked` 且参数为 `int`；如果 `Robot` 报 `InterfaceNotSatisfied`，确认 `uses Noise` 与 `implements Beepable` 都写了。

---

## T5-12 GC 生命周期与当前边界

**目标**：理解“连接表属于对象”的含义，不把自动垃圾回收（GC）的触发时刻当成语言语义；同时记住 signal 只做同步通报。

**连接表与对象同寿。** 每个对象**惰性**拥有自己的连接表：第一次用到某个 signal 的连接操作时才会有。signal 的身份是（接收者对象身份，signal 名字）这一对，所以同一对象经基类、子类或接口引用访问 `changed`/`ticked` 时仍然是同一张表（T5-11），不同对象的同名 signal 互不影响。

**连接条目强引用处理器。** 连接表保存 `Callable`：

- 顶层函数与静态方法：引用的是函数目标；
- 绑定方法：保存函数以及接收者对象。`a.sig.connect(b.m)` 之后，只要 `a` 和它的连接表仍然可达，`b` 就被这张表保活，即使别处已经没有 `b` 的变量；
- 闭包：保存闭包对象，闭包捕获的 cell 及其引用的对象也随之保活。

因此“把 handler 的连接当作弱引用”是错的：只要还拿得到源对象，且没有断开，`b` 就不会因为别处删除了引用而被回收。反过来，连接表也不保活它自己的 owner：如果源对象 `a` 不可达，表、回调、它们形成的环都可以一起被自动 GC 回收。这里没有全局的事件总线或根；不存在“曾经 connect 过就永不回收”。

`disconnect` 移除条目后，连接表不再持有那个处理器；如果没有其他引用，绑定方法的接收者或闭包捕获就可以在之后的某次 GC 中被回收。`emit` 的快照在本次调用期间持有处理器引用，因此正在执行的调用不会被 GC 抽掉；但这不意味着连接表在 emit 后仍然保活这些条目（它只保留当前表中仍在的条目）。

**GC 时刻不是可观察语义。** 自动 GC 何时运行、何时真正释放内存，取决于运行时策略和对象分配情况，不保证在某个特定语句后发生。语言没有析构器/终结器，也没有 `__del__` 之类的回调；不要把“connect 了就永不回收”“断开后内存立刻归还”“某个语句执行后一定会 GC”写成规则。你在语言层面能观察的是：`connect`/`disconnect` 改变了当前表，`is_connected` 反映当前表，后续 `emit` 按快照调用剩余连接。T5-9 的 `late`/`remover` 段只用来展示表与快照，不依赖 GC 的时刻。

**当前版本（同步 signal）的边界：**

- `emit` 是同步调用：它返回时，本次快照里的处理器已经全部执行完（或遇到异常中止）。signal 不接入事件循环：不能 `await sig`，处理器也不能是协程；需要后台工作时，在处理器里用 `spawn` 启动一个任务（见[教程 7：异步任务与事件循环](/docs/tutorial-async/)）。
- 没有 `Signal[T]` 这样的泛型 signal 类型名；signal 是成员声明，不是可传递的值。没有反射、序列化、一次性连接、跨线程、优先级、过滤、聚合或事件重放。
- 对不透明 `Callable` 只检查参数个数（运行期）；静态可解析的函数/方法引用才做逐位签名检查。处理器返回值被丢弃。
- 没有“发射后自动断开”的选项；需要一次性行为就在处理器里调用 `disconnect`，或用现有 API 自己记录状态。
- 只有同步、单线程的语义；GC 的具体触发时刻不保证，不承诺内存立即归还。

**检查点**：你应该能解释两个问题：为什么 `a.sig.connect(b.m)` 之后只保留 `a` 仍然可能让 `b` 活着？为什么 `disconnect` 之后 `b` 又“可以”被回收，而不是“立刻”被回收？如果答案分别依赖“连接表强引用接收者”和“GC 时刻不保证”，说明你理解了这一节。再看一遍 T5-9 的输出：`remover` 在 emit 中把自己移除，只是当前表变化；本次调用仍按快照执行它——这也是同步语义，不是 GC 造成的。

---

## T5-13 项目里程碑：事件驱动的 WordLab v5

**目标**：把 `match` 路由与 signal 事件组合成一个可运行的小程序：命令来自 `args()`，分析器通过 signal 报告开始、进度、完成，错误走用户异常。

继续在 `wordlab` 目录中（`sample.txt` 已就位），把下面的完整程序保存为 `t5-13-wordlab-v5.jde`：

```jadeer title="t5-13-wordlab-v5.jde"
from std.env import args
from std.fs import read_text

class EmptyTextError:
    extends Exception

class Monitor:
    var events: int = 0

    func on_progress(done: int, total: int) -> void:
        self.events += 1
        print("progress", done, "/", total)

class Analyzer:
    signal started(name: String)
    signal progress(done: int, total: int)
    signal finished(ok: bool)
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func analyze(text: String) -> Dictionary[String, int]:
        self.started.emit(self.name)
        if len(text) == 0:
            raise EmptyTextError.new("empty input")
        var lines: Array[String] = text.split("\n")
        var counts: Dictionary[String, int] = {}
        var i: int = 0
        while i < len(lines):
            var clean: String = lines[i].trim()
            if len(clean) > 0:
                for word in clean.split(" "):
                    if len(word) > 0:
                        counts[word] = counts.get(word, 0) + 1
            i += 1
            self.progress.emit(i, len(lines))
        self.finished.emit(true)
        return counts

func on_started(name: String) -> void:
    print("started", name)

func choose(argv: Array[String]) -> String:
    match argv:
        case []:
            return "report"
        case ["report"]:
            return "report"
        case ["empty"]:
            return "empty"
        case _:
            return "todo"

func run_analysis(name: String, text: String) -> void:
    var analyzer: Analyzer = Analyzer.new(name)
    var monitor: Monitor = Monitor.new()
    analyzer.started.connect(on_started)
    analyzer.progress.connect(monitor.on_progress)
    var on_finished: Callable = func(ok: bool) -> void:
        print("finished", ok, "events", monitor.events)
    analyzer.finished.connect(on_finished)
    try:
        var counts: Dictionary[String, int] = analyzer.analyze(text)
        print("unique", len(counts))
    except EmptyTextError as e:
        print("error", e.message)
        analyzer.finished.emit(false)

func main() -> void:
    match choose(args()):
        case "report":
            run_analysis("report", read_text("sample.txt"))
        case "empty":
            run_analysis("empty", "")
        case _:
            print("usage: wordlab [report|empty]")
```

先运行默认报告命令：

```powershell
jadeer run .\t5-13-wordlab-v5.jde
```

```text
started report
progress 1 / 4
progress 2 / 4
progress 3 / 4
progress 4 / 4
finished true events 4
unique 7
```

再运行两条参数路径：

```powershell
jadeer run .\t5-13-wordlab-v5.jde -- empty
jadeer run .\t5-13-wordlab-v5.jde -- todo
```

```text
started empty
error empty input
finished false events 0
```

```text
usage: wordlab [report|empty]
```

程序的结构：

- **命令建模。** `choose(argv: Array[String]) -> String` 对 `args()` 做数组模式匹配：`case []:` 默认 `report`，`case ["report"]:` 与 `case ["empty"]:` 是显式命令，`case _:` 是其他参数。`main` 再对返回的字符串做 `match`：`"report"` 读取 `sample.txt` 并分析，`"empty"` 用空字符串走错误演示，`_` 打印用法。字符串 `match` 的最后一个 `case _:` 让穷尽检查通过。
- **分析器与事件。** `class Analyzer` 声明了三个 signal：`started(name: String)`、`progress(done: int, total: int)`、`finished(ok: bool)`。`analyze(text)` 先 `started.emit(self.name)`；空文本时抛出 `EmptyTextError`；否则按行切词、统计，每处理一行 `progress.emit(i, len(lines))`，结束时 `finished.emit(true)` 并返回计数字典。`sample.txt` 以换行结尾，`split("\n")` 得到 4 段（最后一段是空串），所以进度总数是 4；空行不参与计词，最后唯一的词数仍是 7。
- **三种处理器。** `run_analysis` 创建 `Analyzer` 与 `Monitor`，连接：
  - 顶层函数 `on_started(name)`，打印 `started <name>`；
  - 绑定方法 `monitor.on_progress`，让 `Monitor.events` 自增并打印 `progress done / total`；
  - 捕获了 `monitor` 的 lambda `on_finished(ok)`，打印 `finished <ok> events <n>`。
  三个处理器的参数分别与三个 signal 逐位相符，所以连接的静态检查通过。`Monitor.events` 只有在 `progress` 处理器真正被调用时才增加，因此成功报告结束时是 4，空文本时是 0。
- **异常与事件。** `try` 中的 `analyzer.analyze(text)` 对空字符串先发出 `started empty`，然后抛 `EmptyTextError("empty input")`。`except EmptyTextError as e:` 打印 `error empty input`，并显式 `analyzer.finished.emit(false)`，于是 lambda 打印 `finished false events 0`。注意异常抛出后的 `finished(true)` 不会执行；`finished(false)` 是 catch 分支主动发出的，正体现了“事件由代码显式发射，不是运行时自动补偿”。
- **结果。** 成功路径的 `counts` 在 `run_analysis` 中取 `len` 并打印 `unique 7`；打印发生在 `finished true` 之后，因为 `analyze` 是先 `emit` 再返回的。每条命令都重新创建对象、重新连接处理器；不同次运行之间没有共享连接表。

**检查点**：三条命令的输出应与上面的三个块逐字一致。如果 `progress 1 / 3` 出现，检查 `sample.txt` 末尾是否少了换行；如果 `events` 是 3 而不是 4，检查 `progress` 连接的是绑定方法还是只打印了计数的别的 handler。如果 `empty` 没有打印 `started empty`，检查 `analyze` 里 `started.emit` 是否写在了空文本检查之后（本程序中它在检查之前）。

---

## T5-14 常见错误与诊断

先复习读取诊断的方式。把下面的代码保存为 `neg-signal-handler-mismatch.jde`：

```jadeer title="neg-signal-handler-mismatch.jde"
class E:
    signal ping(n: int)

func bad(s: String) -> void:
    print(s)

func main() -> void:
    var e: E = E.new()
    e.ping.connect(bad)
```

```powershell
$doc = jadeer check .\neg-signal-handler-mismatch.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics | ForEach-Object { $_.phase + ":" + $_.code }
```

预期输出：

```text
False
sema:SignalHandlerMismatch
```

`jadeer check` 以退出码 4 结束；`--json` 时 stdout 只有紧凑 JSON 文档，`diagnostics[].phase` 与 `.code` 是后续脚本最该依赖的字段。完整字段说明见[工具与诊断](/docs/cli-diagnostics/)。

下面是最小复现与修法。每个代码块保存为表中的文件名后，用 `jadeer check <文件> --json` 都能看到对应 `code`（可能伴随其它码）。

**守卫必须是 bool。** 保存为 `neg-match-guard-not-bool.jde`：

```jadeer title="neg-match-guard-not-bool.jde"
func f(x: int) -> String:
    match x:
        case n if n:
            return "truthy"
        case _:
            return "other"
```

`GuardMustBeBool`。修法：把守卫改成显式比较，如 `case n if n > 0:`；可空值要先收窄，不能把 `int?` 直接当 bool 用。

**同一臂重复绑定。** 保存为 `neg-match-duplicate-binding.jde`：

```jadeer title="neg-match-duplicate-binding.jde"
class Point:
    var x: int = 0
    var y: int = 0

func f(p: Point) -> int:
    match p:
        case Point(x = x, y = x):
            return x
        case _:
            return 0
```

`DuplicatePatternBinding`。修法：两个字段用不同的绑定名；如果需要同一个值，用 `Point(x = x) as whole` 这样的整体绑定，再通过 `whole.y` 读另一个字段。

**给匹配绑定赋值。** 保存为 `neg-match-binding-assign.jde`：

```jadeer title="neg-match-binding-assign.jde"
func f(x: int) -> void:
    match x:
        case n:
            n = 1
```

`AssignToConst`。修法：绑定只读，新建一个局部变量再修改。

**类模式里用了非实例字段。** 保存为 `neg-match-class-field.jde`：

```jadeer title="neg-match-class-field.jde"
class Point:
    static var count: int = 0
    var x: int = 0

func f(p: Point) -> String:
    match p:
        case Point(count = 1):
            return "one"
        case _:
            return "other"
```

`InvalidClassPatternField`。这里的 `count` 是静态字段，不能出现在类模式的具名子模式里；方法、未知字段同理。修法：只用实例字段，或把静态条件放到守卫里。

**把内置异常类当类模式头。** 保存为 `neg-match-builtin-exception.jde`：

```jadeer title="neg-match-builtin-exception.jde"
func f(e: Exception) -> String:
    match e:
        case ValueError():
            return "value"
        case _:
            return "other"
```

`InvalidClassPatternType`。`ValueError` 是内置异常类，不能作模式头；请改用 `except ValueError as e:`。用户自定义异常类（`extends Exception`）可以作模式头（T5-5）；`case Callable():` 与 `case TraitName():` 同样会得到 `InvalidClassPatternType`。

**静态 handler 签名不符。** 除了上面已经演示的 `neg-signal-handler-mismatch.jde`（`bad(s: String)` 连接 `signal ping(n: int)` → `SignalHandlerMismatch`），带默认值的目标也会在引用点被拒绝：

```jadeer title="neg-signal-handler-default.jde"
class E:
    signal ping(n: int)

func handler(n: int = 1) -> void:
    print(n)

func main() -> void:
    var e: E = E.new()
    e.ping.connect(handler)
```

`UnsupportedCallableSignature`。监听器的目标只能是普通必填位置参数；默认值、`*args`、`**kwargs`、`out` 都不行。连接构造器会得到 `InvalidCallableTarget`（构造器不能作为函数引用）。

**把 signal 当值。** 保存为 `neg-signal-value.jde`：

```jadeer title="neg-signal-value.jde"
class E:
    signal ping(n: int)

func main() -> void:
    var e: E = E.new()
    var x: any = e.ping
    print(x)
```

`InvalidSignalUse`。`e.ping` 只能用于 `.emit` / `.connect` / `.disconnect` / `.is_connected` 的直接调用，不能赋给变量、打印或返回。把 signal 当类型（`var x: ping = 1`）会得到 `UnknownType`；给 signal 取未知成员（`e.ping.fire(1)`）会得到 `UnknownMember`。

**接口的 signal 参数不符。** 保存为 `neg-signal-interface-mismatch.jde`：

```jadeer title="neg-signal-interface-mismatch.jde"
interface I:
    signal ping(n: int)

class E:
    implements I
    signal ping(s: String)

func main() -> void:
    var i: I = E.new()
    print(i is I)
```

`InterfaceImplementationMismatch`。接口要求 `ping(n: int)`，实现类却声明了 `ping(s: String)`；把实现改成同名同参数即可。如果完全不声明同名 signal，会得到 `InterfaceNotSatisfied`。同一 interface 体内重复声明是 `DuplicateMember`；继承闭包里重复是 `InterfaceMemberConflict`。

**其他高频码。** 下表每一项的触发都能用一段最小代码复现；括号中的文件是本次实测使用的最小探针名（用于对照）。

| `code` | 典型触发 | 修法 |
|---|---|---|
| `MatchNotExhaustive` | `func f(x: int) -> String` 只有 `case 0` / `case 1`（`neg-match-not-exhaustive.jde`） | 补无守卫兜底或覆盖枚举全部成员；守卫不算穷尽 |
| `UnreachableMatchArm` | `case _:` 之后还有 `case 0:`（`neg-match-unreachable.jde`） | 把具体模式放前面；删除不可达臂 |
| `PatternTypeMismatch` | 对 `int` 写 `case "zero":`（`neg-match-pattern-type.jde`） | 改同类型模式或用守卫比较 |
| `PatternBindingMismatch` | `case [a, 1] \| [b, 2]:`（`neg-match-binding-mismatch.jde`） | OR 各分支绑定同名同型 |
| `DuplicatePatternBinding` | `Point(x = x, y = x)`（`neg-match-duplicate-binding.jde`） | 换绑定名或整体 `as` |
| `GuardMustBeBool` | `case n if n:`，`n` 是 `int`（`neg-match-guard-not-bool.jde`） | 写显式比较，结果必须是 `bool` |
| `InvalidClassPatternType` | `case ValueError():`、`case Callable():`、trait 名（`neg-match-builtin-exception.jde`、`neg-match-trait.jde`、`neg-match-callable.jde`） | 用具体用户类；接口写 `I()`；trait 用 `is` 守卫 |
| `InvalidClassPatternField` | `Point(count = 1)`，`count` 是静态字段（`neg-match-class-field.jde`） | 只匹配实例字段 |
| `AssignToConst` | `case n: n = 1`（`neg-match-binding-assign.jde`） | 绑定只读，另建局部变量 |
| `ReservedName` | `case [1, *_]:`（`neg-match-reserved-rest.jde`） | rest 起正常名字 |
| `InvalidSignalUse` | `var x: any = e.ping`（`neg-signal-value.jde`） | 只做四种成员调用的接收者 |
| `SignalHandlerMismatch` | 把 `(String) -> void` 的 handler 连接到 `signal ping(n: int)`（`neg-signal-handler-mismatch.jde`） | 参数个数、逐位类型和 `void` 返回完全一致 |
| `InvalidParameterList` | `signal ping(n: int = 1)`（`neg-signal-param-default.jde`） | signal 参数只用必填位置参数 |
| `MissingType` | `signal ping(n)`（`neg-signal-param-missing-type.jde`） | 给每个 signal 参数写显式类型 |
| `DuplicateMember` | 同类重复 signal，或子类重声明继承的 signal（`neg-signal-duplicate-member.jde`、`neg-signal-redeclare-inherited.jde`） | 删除重复声明；子类直接使用继承的 signal |
| `TraitMemberConflict` | 两个 trait 提供同名但不兼容的 signal（`neg-signal-trait-conflict.jde`） | 调整名称或参数使兼容，或由类自己声明 |
| `InterfaceMemberConflict` | interface 继承的两个父接口重复声明同名 signal（`neg-signal-interface-conflict.jde`） | 调整接口设计或参数 |
| `InterfaceNotSatisfied` | `implements I` 但类闭包没有 `ping`（`neg-signal-interface-missing.jde`） | 在类、基类或 trait 中提供同名同型 signal |
| `InterfaceImplementationMismatch` | 实现 `ping(s: String)` 而接口要 `ping(n: int)`（`neg-signal-interface-mismatch.jde`） | 改成接口要求的参数类型 |
| `NullableAccess` | `var e: E? = null; e.ping.emit(1)`（`neg-signal-nullable.jde`） | 先 `if e != null:` 或先赋给非空变量 |
| `UnknownMember` | `e.ping.fire(1)`（`neg-signal-unknown-op.jde`） | 只能用 `emit` / `connect` / `disconnect` / `is_connected` |
| `UnknownType` | `var x: ping = 1`（`neg-signal-as-type.jde`） | signal 不是类型；用声明它的类作类型 |
| `CallArgumentCount` / `CallArgumentType` | `emit` 的实参个数/类型不符；`connect(1)`（`neg-signal-connect-int.jde`） | 修正实参；连接处要传 `Callable` |
| `UnsupportedCallableSignature` | 把带默认值的 `handler(n: int = 1)` 当 handler（`neg-signal-handler-default.jde`） | 使用只有普通必填位置参数的函数/方法 |
| `InvalidCallableTarget` | `e.ping.connect(E.new)`（`neg-signal-invalid-target.jde`） | 构造器、内建、抽象/接口方法引用等不能作 handler 目标 |
| `UnknownKeywordArgument` / `InvalidSpreadArgument` / `InvalidOutArgument` | `emit` 使用关键字、`*`/`**` 展开或 `out` | `emit` 只接受普通位置实参，按 signal 参数逐位传 |
| `MissingReturn` / `UnassignedLocal` | 函数在 `match` 后有未返回路径、或读取未赋值局部 | 补上返回/赋值；它们常与匹配错误一起出现 |

最后提醒：`jadeer check --json` 的退出码表示编译是否成功（`ok=false` 时为 4），人类模式下的错误文字和行号可以辅助定位，但脚本里更稳的是 `diagnostics[].code`。不要用“消息里有没有某个英文短语”来判断诊断类型。

**检查点**：把 `neg-signal-handler-mismatch.jde` 保存后运行 `jadeer check .\neg-signal-handler-mismatch.jde --json | ConvertFrom-Json`，`ok` 应为 `False`、`diagnostics[0].code` 应为 `SignalHandlerMismatch`。把 `bad(s: String)` 改成 `bad(n: int)` 后应编译通过；再删掉 `case _:` 或把 `case _:` 提前，应分别看到 `MatchNotExhaustive` 或 `UnreachableMatchArm`。每个最小复现只改一处，就能把“症状、`code`、修法”对应起来。

---

## 小结与练习

**要点回顾。**

- `match` 是语句：subject 只求值一次，按源码顺序测试，第一个模式命中且守卫为真的臂执行后结束。所有模式（字面量、`_`、捕获、枚举成员、OR、`as`、数组 / Tuple / 映射、类字段、接口零字段、`null`）都在 T5-2 的完整例子里出现过。
- 裸名字是捕获；类型测试写 `Point()`，常量判断写守卫 `case n if n == LIMIT:`。守卫必须是非可空 `bool`，不参与穷尽；绑定只读且只在所属臂可见，OR 各分支必须同名同型。
- `match` 必须穷尽：只有枚举能靠成员臂穷尽，可空枚举还要无守卫 `null`；数组、Tuple、类、接口、可空标量等需要兜底；`{}` 与 `{**rest}` 对字典是例外，`[*rest]` 不是。不可达只检查“无守卫兜底之后”和“枚举成员已覆盖”两条，重复字面量不报错。
- 当前没有 `match` 表达式、位置类模式、常量/范围/类型测试模式、负数字面量模式、泛型类/内置异常类/trait 模式头、单行臂体。
- signal 只能声明在类、抽象类、trait、interface 的成员位置，参数是显式类型的普通必填位置参数；它不是类型也不是值，只有 `emit` / `connect` / `disconnect` / `is_connected` 四个操作。
- 静态可解析的 handler 会在连接、断开、查询三处检查签名；不透明 `Callable` 只在 `emit` 时检查个数，不符抛可捕获 `TypeError`。相等规则是函数身份、绑定方法（方法 + 接收者）或闭包身份；重复连接允许，单次 `disconnect` 只移除首个匹配。
- `emit` 同步执行并先取快照：处理器里的 connect 不进本次，disconnect 不撤销快照中的已计划调用，`is_connected` 读当前表；处理器抛异常立即中止剩余处理器并向外传播，连接表保持不变；递归 emit 每一层有独立快照。
- trait 的 signal 随 `uses` 复制，interface 的 signal 是实现要求，继承的 signal 通过基类/子类/接口引用共享同一张表，泛型 signal 按实参做静态检查并在运行期擦除；连接表随对象被 GC 回收，不能依赖具体回收时刻；当前只支持同步。
- `match` 与 signal 组合成 WordLab v5：`choose` 用数组模式解析 `args()`，字符串 `match` 做命令路由；`Analyzer` 的信号配合顶层函数、绑定方法和 lambda 三类 handler，异常路径通过用户异常和事件显式组合。

**练习**（验收条件都可以在本机 `jadeer check` / `jadeer run`）：

1. **形状分类。** 定义 `abstract class Shape` 与 `Point` / `Circle` 子类（各自带字段），写一个 `describe_shape(s: Shape) -> String`，用类模式 `case Circle():`、`case Point():` 与 `case _:` 覆盖全部情况。验收：`jadeer check` 成功；对三种对象各调用一次能命中对应分支，删掉 `case _:` 时要看到 `MatchNotExhaustive`。
2. **命令别名。** 在 `t5-13-wordlab-v5.jde` 的 `main` 路由里把 `case "report":` 改成 `case "report" | "summary":`（数组模式也要支持 `["summary"]`）。验收：`jadeer run .\t5-13-wordlab-v5.jde -- summary` 与不带参数的输出一致；其他未知参数仍走用法提示。
3. **一次性进度监听。** 给 `Analyzer.progress` 连接一个处理器，收到第一次进度后就 `disconnect` 自己（使用现有 API，参考 T5-9 的 `remover`）。验收：报告有 4 次 `progress` 事件，但你的处理器只打印一次；`is_connected` 在第一次之后为 `false`。
4. **快照小实验。** 写一个最小的 `Emitter` 程序：处理器 `first` 在 `emit` 中断开 `second`，`second` 仍应被本次调用——它已经在快照里；下一次 `emit` 时 `second` 不再执行。验收：第一次输出两个处理器的行，第二次只输出第一个。
5. **给接口加 signal。** 定义 `interface Reporter: signal done(ok: bool)`，再写两个不同类实现它（其中一个通过 trait `uses` 得到 signal）。分别连接 `(bool) -> void` 的 handler 并 `emit(true)`。验收：两个对象都工作；删除其中一个类的 signal 声明会得到 `InterfaceNotSatisfied` 或 `InterfaceImplementationMismatch` 之一（取决于参数是否写了）。
6. **让 `Analyzer` 只在成功时通知。** 修改 `run_analysis`，让空文本路径不再显式发射 `finished(false)`，而是在 `except` 中打印错误。验收：`empty` 路径没有 `finished` 行，`report` 路径不变。想一想：这样的修改会让“订阅了 `finished` 的读者”遇到什么风险？据此在真实项目里选择显式发失败事件还是让调用方处理异常。

## 下一步

你已经有命令路由、事件通报和异常路径。最后一篇 [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/) 会把这些类与 signal 拆到多个模块中，系统使用标准库，并掌握 `jadeer` 与底层工具链、诊断 JSON、退出码和调试选项。

参考页：[模式匹配 match / case](/docs/match-case/)、[signal 信号（同步 v1）](/docs/signal/)、[函数值、lambda 与闭包](/docs/closures/)、[异常处理](/docs/exceptions/)；回到[文档总览](/docs/)。
