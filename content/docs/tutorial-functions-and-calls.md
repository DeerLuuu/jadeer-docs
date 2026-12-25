---
title: 教程 3：函数、调用语法与闭包
navTitle: 教程 3：函数、调用语法与闭包
description: 六篇教程的第 3 篇：在排序词频报告的基础上加入最短词长过滤，学会默认参数、关键字实参、*args/**kwargs、out、实参展开，以及 Callable、lambda、闭包与 wordfilter。
section: 入门
order: 5
navKey: docs
updated: 2026-12-25
---

这是「从词频统计到 WordLab」六篇教程的第 3 篇。教程 2 的 `wordreport` 已经能读文件、切词、计数、按字母顺序输出词频，并用可空类型查找一个词的下标。这一篇在同一个项目上继续改，把它变成 `wordfilter`：接受一个可选的最短词长，只统计长度达到要求的词；解析最短词长用 `out` 参数写回，过滤用的谓词是一个捕获了最短词长的闭包。它还是教程 4 的对象化报告器的起点。

本篇从「会写函数」升级到「把函数当值用」：先把调用本身写得更灵活（默认参数、关键字实参、`*args` / `**kwargs`、`out`、`*` / `**` 展开），再认识 `Callable`、方法引用、lambda 与闭包。每一步都有完整程序、运行命令与真实输出。

本篇假设你已完成[教程 1：词频统计](/docs/tutorial-wordcount/)与[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)。下文所有命令都在 `wordfilter` 项目目录里执行。为叙述方便，我们把这个目录叫作 `wordfilter`：你可以从教程 2 的 `wordreport` 目录复制一份再改名，也可以直接沿用；其中的 `main.jde` 一开始就是教程 2 的最终版本，`sample.txt` 与教程 1 相同。

## 你将学到什么

读完并做完这一篇，你应该能够：

1. 声明与调用函数、写递归与提前返回，能看懂参数个数 / 类型不匹配的诊断。
2. 使用默认参数、关键字实参、`*args`、`**kwargs`、`out` 参数与 `*` / `**` 实参展开，并说清默认常量表达式、每次调用新建默认值、`out` 的写回与异常规则、spread 绑定失败的 `TypeError`。
3. 把函数当值：`Callable` 变量、参数、返回、容器元素；方法引用的绑定与静态选择；lambda 的表达式体与块体；动态调用只检查参数个数、结果为 `any`。
4. 解释闭包按引用共享 cell、晚绑定、`for` 每轮新 cell、嵌套与递归闭包、`self` / `super` 的捕获；用 `Callable` 的 `==`、打印、`is` 与 `as`。
5. 用 `out` + 闭包 + `Callable` 过滤实现 `wordfilter` 项目，并能识别 `UnsupportedCallableSignature` 等边界。

参考页：[函数与可空安全](/docs/functions-null-safety/)、[调用语法增强](/docs/call-syntax/)、[函数值、lambda 与闭包](/docs/closures/)、[类型与容器](/docs/types-collections/)。

## 前置条件

- 完成教程 1 与教程 2：会写函数、循环、字典计数，用过 `Array` / `Dictionary`、`Range`，知道 `T?` 与流敏感收窄。
- 命令写成 `jadeer ...`；如果 `jadeer` 不在 `PATH` 里，就换成完整路径。当前目录是 `wordfilter`。
- 文中把每节的完整程序起名为 `fib.jde`、`calls.jde`、`callables.jde` 等，它们都放在 `wordfilter` 目录里、和 `main.jde` 并排；最后 T3-11 的完整程序才是最终的 `main.jde`。

## 最终效果

最终的 `wordfilter` 接受一个文件名和一个可选的最短词长（默认 1，即不过滤）。它会先按最短词长过滤词列表，再统计频次并按字母顺序输出。

```powershell
jadeer run main.jde -- sample.txt
```

```text
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
```

```powershell
jadeer run main.jde -- sample.txt 4
```

```text
brown 1
lazy 1
quick 1
```

```powershell
jadeer run main.jde
```

```text
用法：wordfilter <文件> [最短长度]
```

阈值 4 时，长度为 3 的 `the`、`dog`、`end`、`fox` 都被过滤掉，只剩长度至少为 4 的 `brown`、`lazy`、`quick`，计数仍是 1；`the` 在默认阈值下按字母顺序排到最后。下面从函数本身开始，把需要的工具一件件配上，最后在 T3-11 组合成这个程序。

## T3-1 函数回顾与递归

教程 1 已经用过函数：`func 名字(参数: 类型, ...) -> 返回类型:`，函数体缩进，`return` 交回结果，`-> void` 表示不返回值。这里强调三条规则：

- 每个参数都要写明类型；返回类型可以省略，省略时按 `void` 处理。也就是说，不返回值的函数可以不写 `-> void`；但如果函数要返回值却没有写返回类型，就会得到 `ReturnTypeMismatch`（`void function cannot return a value`）。不要省略参数类型：缺少类型标注的形参类型是未知的。实测把参数原样返回、做算术或比较可能通过检查，但把它传给 `print` 会在发射阶段得到 `EmitError`（见 T3-12 的 `untyped-param.jde`）；不要依赖这种写法。本教程的示例一律写全参数类型与返回类型。实参的个数与类型必须和声明一致，否则分别得到 `CallArgumentCount`、`CallArgumentType` 诊断（T3-12 有复现）。
- 非 `void` 的函数在每一条能走到的路径上都必须 `return`；少了会得到 `MissingReturn`。`void` 函数可以省略 `return`，也可以写 `return` 提前结束。
- 局部变量在读取前必须已经赋值，否则得到 `UnassignedLocal`。`main` 是程序入口，不接收参数。

函数可以调用自己，这就是**递归**。新建 `fib.jde`：

```jadeer title="fib.jde"
func fib(n: int) -> int:
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)

func main() -> void:
    print(fib(10))
```

```powershell
jadeer run fib.jde
```

```text
55
```

`fib(n)` 用 `n <= 1` 作终止条件，否则把问题拆成两个更小的 `fib` 调用再相加。没有终止条件（或者递归调用没有让参数向终止条件靠近）会导致无限递归，最终触发虚拟机的栈溢出；写递归时先想清楚「什么时候直接返回」。

`fib` 是**纯函数**：只看参数就能算出结果，不打印、不修改外部状态。`print` 则会向终端写东西，是副作用。把计算和输出分开，函数就更容易测试和复用——教程 1 的 `split_words`、`count_words` 都是这个思路。

### 返回类型省略时是 void

返回类型可以省略，省略时函数按 `void` 处理。下面这份 `void-default.jde` 的两个函数都省略了返回类型，它们都不返回值：

```jadeer title="void-default.jde"
func greet(name: String):
    print("hi", name)

func main():
    greet("Jadeer")
```

```powershell
jadeer run void-default.jde
```

```text
hi Jadeer
```

`greet` 和 `main` 都没有 `-> ...`，却都能正常调用；它们隐含的返回类型是 `void`。如果给这样的函数写上 `return` 一个值，就会得到 `ReturnTypeMismatch`（`void function cannot return a value`；反例 `return-type-missing.jde` 见 T3-12）。**参数类型不能省**：`name: String` 要写出来；省略参数类型后的结果见 T3-12 的 `untyped-param.jde`。

**检查点**：输出应为 `55`。把 `if n <= 1` 改成 `if n < 0` 会怎样？不要真的运行很久——那会让递归停不下来；请改回 `n <= 1`。

## T3-2 默认参数与关键字实参

这一节到 T3-5 共用一份完整程序 `calls.jde`。先把它整体跑一遍：它演示了默认参数、关键字实参、`*args` / `**kwargs`、`out`、每次调用新建默认值和实参展开。前四行和 `29` 属于本节，其余行会在后面几节解释。

```jadeer title="calls.jde"
func greet(name: String, greeting: String = "你好") -> String:
    return greeting + "，" + name

func add(a: int, b: int = 10, c: int = 20) -> int:
    return a + b + c

func summary(prefix: String, *nums: int, **tags: String) -> void:
    print(prefix, len(nums), nums, tags)

func divmod(a: int, b: int, out q: int, out r: int) -> void:
    q = a // b
    r = a % b

func bag(items: Array[int] = []) -> int:
    items.append(1)
    return len(items)

func main() -> void:
    print(greet("Jadeer"))
    print(greet("Jadeer", greeting = "欢迎"))
    print(greet(greeting = "Hi", name = "Ada"))
    print(add(4, b = 5))
    summary("sum", 1, 2, 3, label = "demo")
    summary(prefix = "empty")
    var q: int = 0
    var r: int = 0
    divmod(47, 10, q, r)
    print(q, r)
    divmod(17, 5, out q, out r)
    print(q, r)
    divmod(9, 4, q = q, r = r)
    print(q, r)
    print(bag(), bag())
    var xs: Array[int] = [1, 2]
    var kw: Dictionary[String, int] = {"c": 3}
    print(add(*xs))
    print(add(4, **kw))
    var pair: Tuple[int, int] = (7, 8)
    print(add(*pair))
```

```powershell
jadeer run calls.jde
```

```text
你好，Jadeer
欢迎，Jadeer
Hi，Ada
29
sum 3 (1, 2, 3) {'label': 'demo'}
empty 0 () {}
4 7
3 2
2 1
1 1
23
17
35
```

先看默认参数与关键字实参：

- `func greet(name: String, greeting: String = "你好")`：`greeting` 有默认值。`greet("Jadeer")` 省略它，得到 `你好，Jadeer`；`greet("Jadeer", greeting = "欢迎")` 用关键字只覆盖 `greeting`，得到 `欢迎，Jadeer`；`greet(greeting = "Hi", name = "Ada")` 两个都用关键字，关键字的**顺序可以任意**，得到 `Hi，Ada`。
- `add(a, b = 10, c = 20)`：`add(4, b = 5)` 用位置实参给了 `a`，用关键字给了 `b`，`c` 用默认值 20，结果是 29。
- **默认值只在省略时使用，而且每次调用重新构造**。`bag(items: Array[int] = [])` 的默认数组不是所有调用共享的：`bag()` 新建一个数组、追加 1、长度 1；第二次 `bag()` 又是新数组，长度仍是 1。所以 `print(bag(), bag())` 输出 `1 1`，不会是 `1 2`。
- 默认表达式必须是**默认常量表达式**：字面量、模块或导入的 `const`、枚举成员、常量的运算，或者 Tuple / Array / Dictionary / Set 的字面量。不能调用函数，也不能引用局部变量、前一个参数或 `self`。例如 `func f(a: int, b: int = a)` 会报 `NotConstantExpression`（还会伴随 `UndefinedName`）；`func f(x: int = side())` 同样报 `NotConstantExpression`。条件表达式也不能写在默认值里。涉及类的 `const`、枚举成员的默认值还有额外限制，后面的类教程会展开。
- 参数顺序：必填参数在前，带默认值的参数在后；`*args` 在它们后面，`**kwargs` 在最后。
- **关键字实参规则**：位置实参必须在前、关键字实参在后；关键字的名字必须是被调函数的参数名，且同一个参数不能绑定两次。写错名字会得到 `UnknownKeywordArgument`，绑重了得到 `DuplicateArgument`，缺少必填参数得到 `CallArgumentCount`，关键字后面再写位置实参得到 `PositionalArgumentAfterKeyword`。一次出错可能同时报告 `CallArgumentCount`（因为绑定没有完成），以实际的诊断列表为准。
- **内建函数与标准库函数只接受位置实参**。`print("x", sep = ",")` 报 `UnknownKeywordArgument`；`int(text = "2")` 报 `CallArgumentCount`（`int` 只接受一个位置实参，没有名为 `text` 的参数）。只有你在 Jadeer 里自己定义的函数才支持关键字实参。

:::warning 默认值不是运行期的变量
默认表达式只能由常量组成：不能引用局部变量、前序参数或 `self`，也不能调用函数（`NotConstantExpression`）。`[]`、`{}` 这类可变默认值每次调用都会新建，不会在调用之间共享。需要按运行期状态决定的值，请在函数体里计算。
:::

**检查点**：`calls.jde` 的前五行应为 `你好，Jadeer`、`欢迎，Jadeer`、`Hi，Ada`、`29`、以及后面 T3-3 的 `sum ...`。如果 `bag()` 两次得到不同长度，说明你把默认值当成每次调用共享的了——它不会共享。

## T3-3 可变参数 *args 与 **kwargs

`calls.jde` 里的 `summary` 展示了两种可变参数：

```jadeer
func summary(prefix: String, *nums: int, **tags: String) -> void:
    print(prefix, len(nums), nums, tags)
```

调用与输出（`calls.jde` 的第 5–6 行）：

```jadeer
summary("sum", 1, 2, 3, label = "demo")
summary(prefix = "empty")
```

```text
sum 3 (1, 2, 3) {'label': 'demo'}
empty 0 () {}
```

规则：

- `*nums: int` 让调用点多出来的**位置实参**进入 `nums`。在函数体内 `nums` 的类型是 `Tuple[int, ...]`（长度不固定的 `int` 元组），打印为 `(1, 2, 3)`；`len(nums)` 是 3。没有多出来的位置实参时它是空元组 `()`，长度 0。
- `**tags: String` 让调用点没有匹配到固定参数或 `*nums` 的**关键字实参**进入 `tags`。在函数体内 `tags` 的类型是 `Dictionary[String, String]`；键是调用点写的参数名（这里是 `label`），值必须能赋给 `String`。没有多余关键字实参时它是空字典 `{}`。
- `*args` 必须写在普通参数之后、`**kwargs` 之前，两者各最多一个；两者都不能有默认值，也不能是 `out` 参数。`*args` 的变量名不是关键字名——调用点写 `label = "demo"`，进入 `**tags` 的键是 `label`，与形参名 `tags` 无关。
- 在函数体内，`*args` 是一个**元组**，所以不能 `for` 遍历它、没有 `append`、不能用变量作下标；可以用 `len(nums)`、常量下标 `nums[0]`、`nums[1]`，或者把整个 `nums` 传给一个 `Tuple[int, ...]` 形参。需要按顺序处理全部位置实参时，可以写一个接收 `Tuple[int, ...]` 的辅助函数，或者改用 `Array[int]` 参数在调用点传数组。
- `**kwargs` 保持调用点的书写顺序（键的插入顺序）。`summary(prefix = "empty")` 用关键字给了固定的 `prefix`，因此 `nums` 是 `()`、`tags` 是 `{}`，输出 `empty 0 () {}`。注意这里 `prefix` 是普通参数，用关键字传值是合法的；只有内建 / 标准库函数一律不接受关键字。
- 注意 `print` 的参数个数是固定的：这里把 `nums`、`tags` 各作为一个实参传给 `print`，所以 `print` 显示的是整个元组和整个字典。

**检查点**：`calls.jde` 的第 5 行应是 `sum 3 (1, 2, 3) {'label': 'demo'}`，第 6 行应是 `empty 0 () {}`。试着把 `summary` 里的 `len(nums)` 换成 `nums.len()` 是不行的——元组没有方法，用内建 `len`。

## T3-4 out 参数

`calls.jde` 的 `divmod` 演示输出参数（`out`）：

```jadeer
func divmod(a: int, b: int, out q: int, out r: int) -> void:
    q = a // b
    r = a % b
```

`main` 里用三种写法调用它，随后分别打印结果：

```jadeer
var q: int = 0
var r: int = 0
divmod(47, 10, q, r)
print(q, r)
divmod(17, 5, out q, out r)
print(q, r)
divmod(9, 4, q = q, r = r)
print(q, r)
```

```text
4 7
3 2
2 1
```

`out q: int` 表示这是一个用来**写回**的参数。被调函数给 `q` 赋值，正常返回时调用方对应的实参就会被新值替换。`divmod(47, 10, q, r)` 把 47 除以 10 的商 4 写进 `q`、余数 7 写进 `r`；`17, 5` 得 `3 2`；`9, 4` 得 `2 1`。三种调用写法等价：

1. 直接传可写左值：`divmod(47, 10, q, r)`；
2. 在实参前写 `out`：`divmod(17, 5, out q, out r)`；
3. 用关键字把实参名字和值绑定：`divmod(9, 4, q = q, r = r)`。

关于 `out` 的边界：

- **实参必须可写**：局部变量、参数、模块变量、字段、`static` 字段、数组 / 字典下标等都可以；字面量和表达式不行。`set(1)` 会报 `InvalidOutArgument`（`'out' argument must be a writable lvalue`）。实参类型必须和形参**完全相同**，不做隐式转换，也不因可空收窄而通过；类型不符会得到 `CallArgumentType`（消息会说明 `out` 参数要求精确的类型）。
- **每条正常返回路径都要给所有 `out` 形参赋值**，否则报 `OutParameterUnassigned`；即使调用方传入的局部变量已经初始化也不行，义务在被调方。反过来，调用方可以传一个只声明、还没赋值的局部变量，只要调用返回它就被视为已赋值（确定赋值分析会接受）。
- **求值与写回的顺序**：先按源码顺序求值所有实参（`out` 位置对应的变量 / 下标对象此时确定），再调用；被调函数正常返回后，按**参数声明顺序**写回。如果被调函数抛出异常，则不写回。
- **内建函数、`any` 动态调用不支持 `out`**；接口类型上的属性也不能作为 `out` 目标；`out` 与 `*` / `**` 实参展开不能混用（给带 `out` 形参的签名写展开实参，会得到 `InvalidOutArgument`）。

下面用一个小程序确认「异常不写回」。新建 `out-exception.jde`（`try` / `except` 会在后面的教程系统讲，这里只做一次观察）：

```jadeer title="out-exception.jde"
func fail(out x: int) -> void:
    x = 1
    raise ValueError.new("boom")

func main() -> void:
    var v: int = 0
    try:
        fail(v)
    except ValueError:
        pass
    print(v)
```

```powershell
jadeer run out-exception.jde
```

```text
0
```

`fail` 在抛出异常前已经给 `x` 赋了 1，但异常离开了调用，`out` 不写回；所以 `v` 仍是 0。

**检查点**：`calls.jde` 的三组 `out` 结果应为 `4 7`、`3 2`、`2 1`，`out-exception.jde` 应为 `0`。如果最后一个数字不是 0，说明 `out` 在异常路径上被写回了，那不是当前版本的行为。

## T3-5 实参展开 * 与 **

`calls.jde` 的最后五行演示把容器展开成实参。`add(a, b = 10, c = 20)` 的签名在 T3-2 已介绍：

```jadeer
var xs: Array[int] = [1, 2]
var kw: Dictionary[String, int] = {"c": 3}
print(add(*xs))
print(add(4, **kw))
var pair: Tuple[int, int] = (7, 8)
print(add(*pair))
```

```text
23
17
35
```

- `add(*xs)`：`*xs` 把 `Array[int]` 的 1、2 依次变成位置实参，等价于 `add(1, 2)`，`c` 取默认 20，结果是 23。
- `add(4, **kw)`：`**kw` 把 `Dictionary[String, int]` 的 `{"c": 3}` 展开成关键字实参 `c = 3`，加上位置实参 4，`b` 取默认 10，结果是 17。
- `add(*pair)`：`*` 也可以展开元组 `(7, 8)`，等价于 `add(7, 8)`，结果是 35。

规则与边界：

- `*expr` 的静态类型必须是 `Array[T]` 或 `Tuple`（固定长度或 `Tuple[T, ...]`）；`**expr` 必须是 `Dictionary[String, T]`。类型不符会报 `InvalidSpreadArgument`。例如把 `String` 用 `*` 展开，或把键为 `int` 的字典用 `**` 展开，都会被拒绝。元素 / 值的类型不匹配形参时会报 `CallArgumentType`。
- **位置类实参在前，关键字类实参在后**：普通位置实参、`*expr`、`out expr` 都属于位置类；`name = expr`、`**expr` 属于关键字类。关键字类之后不能再写位置类。
- 含展开的调用在**运行期**按目标签名绑定。未知的关键字、重复提供同一个参数、缺少必填参数、位置实参过多，都会抛出可被 `except TypeError` 捕获的 `TypeError`；因为实参已经先求值了，但目标函数体还没有进入。空的数组 / 元组展开不提供位置实参，空的字典展开不提供关键字实参。
- 内建函数（`print`、`len` 等）、标准库函数、异常构造器不接受展开；`any` 动态调用也不接受。`*` / `**` 只能出现在调用的实参位置，不能用来解构数组 / 元组 / 字典字面量；`**` 的键必须是 `String`。
- 带 `out` 形参的签名不能用展开实参（包括 `*` 和 `**`）；`divmod(*args)` 这类调用会被拒绝。

下面用一份小程序同时观察动态调用的参数个数错误和展开的绑定错误。新建 `call-boundaries.jde`：

```jadeer title="call-boundaries.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    var dynamic: Callable = add
    try:
        print(dynamic(1, 2, 3))
    except TypeError:
        print("dynamic arity caught")
    try:
        print(add(*[1, 2, 3]))
    except TypeError:
        print("spread bind caught")
```

```powershell
jadeer run call-boundaries.jde
```

```text
dynamic arity caught
spread bind caught
```

第一段：`dynamic` 的静态类型是 `Callable`，调用它属于动态调用；`add` 只有两个形参，给了三个实参，运行期抛出 `TypeError`，被 `except TypeError` 接住，没有进入 `add`。第二段：`add(*[1, 2, 3])` 静态上是合法的 `*Array[int]` 展开，但运行期按 `add` 的两个形参绑定不了三个位置实参，同样抛出可捕获的 `TypeError`。动态调用的规则会在 T3-6 展开。

:::note 展开的失败分两种
静态类型不符（例如用 `*` 展开一个 `String`）是编译错误 `InvalidSpreadArgument`；绑定到目标签名失败（未知关键字、重复参数、缺少必填参数、位置实参过多）是运行期可捕获的 `TypeError`。只有含展开的调用才走运行期的签名绑定，普通调用在编译期就检查个数与类型。
:::

**检查点**：`calls.jde` 的最后三行应是 `23`、`17`、`35`；`call-boundaries.jde` 应是 `dynamic arity caught`、`spread bind caught` 两行。若你看到未捕获的 `TypeError`，检查是否把它包在了 `try` 里。

## T3-6 函数值与 Callable

从这一节到 T3-10，我们共用一份完整程序 `callables.jde`。它把函数值、方法引用、lambda、闭包、嵌套 / 递归、`self` / `super` 与 `is` / `as` 放在一起；先运行，再按小节逐段解释。

```jadeer title="callables.jde"
func double(x: int) -> int:
    return x * 2

func apply(f: Callable, x: int) -> int:
    return f(x) as int

class Base:
    func name() -> String:
        return "base"

class Sub:
    extends Base
    func name() -> String:
        return "sub"
    func make_super() -> Callable:
        return func() -> String:
            return super.name() + "!"

class Greeter:
    var prefix: String = "Hello"
    func greet(name: String) -> String:
        return self.prefix + ", " + name
    static func tag() -> String:
        return "greeter"
    func make_counter(start: int) -> Callable:
        var n: int = start
        return func() -> int:
            n = n + 1
            return n

class Owner:
    var n: int = 0
    func make() -> Callable:
        return func() -> int:
            self.n = self.n + 1
            return self.n

func make_nested(x: int) -> Callable:
    return func(y: int) -> Callable:
        return func(z: int) -> int: x + y + z

func main() -> void:
    var f: Callable = double
    print(f(3), apply(f, 4), f, f == double)
    var g: Greeter = Greeter.new()
    var m: Callable = g.greet
    print(m("Jadeer"), m, m == g.greet, m == Greeter.new().greet)
    var s: Callable = Greeter.tag
    print(s(), s)
    var counter: Callable = g.make_counter(10)
    print(counter(), counter(), counter())
    var inc: Callable = func(x: int) -> int: x + 1
    var add: Callable = func(x: int, y: int) -> int:
        var t: int = x + y
        return t
    print(inc(4), add(2, 3), (func(a: int, b: int) -> int: a * b)(6, 7))
    var fs: Array[Callable] = []
    for i in Range(3):
        fs.append(func() -> int: i * 10)
    for fn in fs:
        print(fn())
    var fact: Callable? = null
    fact = func(n: int) -> int:
        if n <= 1:
            return 1
        return n * ((fact as Callable)(n - 1) as int)
    print((fact as Callable)(5))
    var b: Base = Sub.new()
    var ref: Callable = b.name
    print(ref(), b.name())
    var sub: Sub = Sub.new()
    var sup: Callable = sub.make_super()
    print(sup())
    var owner: Owner = Owner.new()
    var bump: Callable = owner.make()
    print(bump(), bump(), owner.n)
    var outer: Callable = make_nested(1)
    var inner: Callable = outer(2) as Callable
    print("nested", inner(3))
    var a: any = counter
    print(a is Callable, (a as Callable)())
    var bad: any = 1
    var maybe: Callable? = bad as Callable?
    print(bad is Callable, maybe == null)
    var num: any = 5
    print("as-int", num as int)
```

```powershell
jadeer run callables.jde
```

```text
6 8 <function double> true
Hello, Jadeer <bound method Greeter.greet> true false
greeter <static method Greeter.tag>
11 12 13
5 5 42
0
10
20
120
base sub
base!
1 2 2
nested 6
true 14
false true
as-int 5
```

先看函数值：

- `var f: Callable = double` 把顶层函数 `double` 当作一个值存进 `Callable` 变量。`Callable` 是不透明的函数值类型：它可以出现在变量、参数、返回类型、字段、`Array[Callable]` 等容器、泛型实参和可空类型 `Callable?` 里，但它没有类型参数、没有成员方法、也不可哈希。
- `apply(f: Callable, x: int) -> int` 接收一个函数值作为参数，写 `return f(x) as int`。调用静态类型为 `Callable` 的值叫**动态调用**：结果类型是 `any`。`f(x)` 得到 `any`，要作为 `int` 返回就要用 `as int`；`apply(f, 4)` 得 8。`print(f(3), apply(f, 4), f, f == double)` 输出 `6 8 <function double> true`：`f` 的打印形式是 `<function double>`。
- **动态调用只检查参数个数**。静态类型为 `Callable` 时，实参在编译期不做类型检查；运行期先按顺序求值全部实参，再检查个数，个数不对抛出可捕获的 `TypeError`，不会进入目标函数体。`call-boundaries.jde` 的 `dynamic(1, 2, 3)` 就是例子。绑定方法和闭包的「参数个数」只数声明出来的参数，接收者和捕获的变量不计入。
- **能作为 `Callable` 目标的函数必须只有普通的必填位置参数**。带默认值、`*args`、`**kwargs` 或 `out` 形参的函数 / 方法，在取引用的那一刻就会得到 `UnsupportedCallableSignature`（例如 `func f(x: int, y: int = 1)` 之后的 `var c: Callable = f`）。这是引用点的编译错误，不是调用时的问题。
- 以下也不能作为 `Callable` 目标：`C.new` / `_init` 等构造器（`InvalidCallableTarget`）、内建函数或方法（`InvalidCallableTarget`）、抽象方法、接口类型接收者的方法、显式接口实现、把 `super.m` 当作值、用类名取实例方法（`InstanceMemberViaClass`）、用实例取静态成员等。
- 反过来，`any` 不是 `Callable`：不能对一个 `any` 直接调用，也不能把它当布尔条件。`Callable` 也不能作 `const`（`const F: Callable = double` 会报 `NotConstantExpression`）、不能作 `bool` 条件（`ConditionMustBeBool`）、不能 `raise`；`Callable` 不可哈希，不能作 `Dictionary` 的键或 `Set` 的元素（`UnhashableDictionaryKey`、`UnhashableSetElement`）。

:::note Callable 的边界一览
可作为目标：顶层 / 导入函数、静态方法、绑定实例方法、trait 复制方法、泛型函数 / 方法——前提是签名只有普通必填位置参数。不能作为目标：带默认值、`*args`、`**kwargs` 或 `out` 的函数（`UnsupportedCallableSignature`），构造器、内建函数（`InvalidCallableTarget`）等。动态调用的结果总是 `any`，需要具体类型时用 `as`。
:::

**检查点**：`callables.jde` 的前三行是 `6 8 <function double> true`、`Hello, Jadeer <bound method Greeter.greet> true false`、`greeter <static method Greeter.tag>`。若 `apply` 里直接写 `return f(x)` 会得到类型不匹配——动态调用的结果要 `as int`。

## T3-7 方法引用与动态调用

`callables.jde` 里的 `Greeter` 与 `Base` / `Sub` 用来演示方法引用。

```jadeer
var g: Greeter = Greeter.new()
var m: Callable = g.greet
print(m("Jadeer"), m, m == g.greet, m == Greeter.new().greet)
var s: Callable = Greeter.tag
print(s(), s)
```

```text
Hello, Jadeer <bound method Greeter.greet> true false
greeter <static method Greeter.tag>
```

- `g.greet` 是**绑定方法引用**：它在取引用的那一刻把接收者 `g` 绑定进去。`m("Jadeer")` 等价于用 `g` 调 `greet("Jadeer")`，得到 `Hello, Jadeer`；打印为 `<bound method Greeter.greet>`。
- 比较：`m == g.greet` 是 `true`（同一个函数、同一个接收者 `g`）；`m == Greeter.new().greet` 是 `false`（`Greeter.new()` 创建了另一个接收者对象）。绑定方法按 `(函数, 接收者身份)` 比较。
- `Greeter.tag` 是静态方法，直接通过类名取：`var s: Callable = Greeter.tag`，调用 `s()` 得 `greeter`；打印为 `<static method Greeter.tag>`。静态方法没有接收者。
- `g.make_counter(10)` 是实例方法调用，它返回一个闭包；返回的 `counter` 是捕获了 `g` 方法里局部变量 `n` 的 `Callable`（T3-8 解释），三次调用得 `11 12 13`。
- **方法引用是静态解析 + 绑定接收者，不做虚分派**。程序里：

```jadeer
var b: Base = Sub.new()
var ref: Callable = b.name
print(ref(), b.name())
```

```text
base sub
```

`b` 的**静态类型**是 `Base`，所以 `var ref: Callable = b.name` 取到的是 `Base.name`，`ref()` 输出 `base`；但直接调用 `b.name()` 仍按运行期对象的实际类型分派到 `Sub.name`，输出 `sub`。用方法引用时，绑定哪一个实现由接收者的静态类型决定；用 `b.name()` 直接调用时才是多态分派。这是两者最容易混淆的地方。

- 接收者的绑定发生在**求值引用时**：之后把变量 `g` 重新赋值为另一个对象，不会改变 `m` 里已经绑定的接收者。`m == g.greet` 之所以为 `true`，是因为右侧重新取引用时 binding 的仍是同一个 `g` 对象与同一个函数。
- 在类的方法里，`self.greet` 或裸写方法名也可以作函数值；`super.m` 只能直接调用，不能当值。其他不能作目标的情况与 T3-6 列出的相同。
- 绑定方法也可以作为 `Callable` 参数传给别的函数，或在 signal 的 `connect` 中当作处理器——连接时同样会绑定接收者。

**检查点**：`callables.jde` 里 `print(ref(), b.name())` 那一行必须输出 `base sub`，不是 `sub sub`；`m == g.greet` 是 `true`，`m == Greeter.new().greet` 是 `false`。

## T3-8 lambda 与闭包

`callables.jde` 的 `main` 里从 `var inc: Callable = ...` 开始演示 lambda：

```jadeer
var inc: Callable = func(x: int) -> int: x + 1
var add: Callable = func(x: int, y: int) -> int:
    var t: int = x + y
    return t
print(inc(4), add(2, 3), (func(a: int, b: int) -> int: a * b)(6, 7))
```

```text
5 5 42
```

lambda 是一个没有名字的函数表达式，静态类型恒为 `Callable`。两种写法：

- **表达式体**：冒号后面在同一行写一个表达式，它的值就是返回值。`func(x: int) -> int: x + 1` 等价于 `func(x: int) -> int: return x + 1`。对 lambda 来说，参数类型与返回类型都必须写（lambda 没有省略返回类型的写法；漏写会得到解析错误）。
- **块体**：冒号后换行并缩进，里面是普通函数体，用 `return` 返回值。`add` 就是块体。
- 可以立即调用：`(func(a: int, b: int) -> int: a * b)(6, 7)` 得 42。括号不能少，否则 `func ...` 会被当作声明。
- `void` 的 lambda 也合法，例如 `func(x: int) -> void: print(x)`，它的表达式体本身必须是 `void`（这里就是 `print` 调用）。lambda 的参数只能是普通的必填位置参数：没有默认值、没有 `*args` / `**kwargs`、没有 `out`、没有类型参数。`lambda` 不是关键字，你可以拿它当变量名；但**不能**在函数体里用 `func helper() ...` 声明一个具名的嵌套函数。
- `const` 初始化器与默认参数表达式里不能出现 lambda（`NotConstantExpression`）。
- 一个语法边界：**块体 lambda 不能直接写在尚未闭合的调用括号里**。比如把 `func(x: int) -> int:` 换行缩进的块体直接塞进 `call(...)` 的参数列表，会得到 `UnexpectedToken: a lambda expression body must be on the same line as ':'`（还伴随其它 parse 诊断）。先把 lambda 赋给一个 `Callable` 变量再传参，或者用单行表达式体。表达式体在括号内跨几行目前可以编译（例如 `func(x: int) -> int: (` 换行写表达式再 `)`），但这不如单行清楚。
- `break` / `continue` 不能越过 lambda 的边界；`return` 只从 lambda 返回。

### 捕获：按引用共享 cell，晚绑定

`callables.jde` 中 `Greeter.make_counter` 返回的闭包：

```jadeer
func make_counter(start: int) -> Callable:
    var n: int = start
    return func() -> int:
        n = n + 1
        return n
```

`main` 中：

```jadeer
var counter: Callable = g.make_counter(10)
print(counter(), counter(), counter())
```

```text
11 12 13
```

lambda 引用了外层的局部变量 `n`，这就是**捕获**。被捕获的变量放在共享的 cell 里：外层函数与所有捕获它的 lambda 读写同一个 cell。`make_counter(10)` 创建了新的 `n` 和新的闭包；连续三次调用让 `n` 从 10 变成 11、12、13。**每次调用 `make_counter` 都会得到一个新的 cell**，两个计数闭包互不影响。

- **按引用、晚绑定**：闭包不复制赋值那一刻的值，而是指向变量所在的 cell；外层之后对变量的赋值，闭包下次调用时会看到。闭包里的赋值也会让外层看到。
- **每次绑定事件一个新 cell**：每次函数调用、每次执行 `var`、每次循环绑定都会产生新的 cell。`for` 的循环变量尤其重要：

```jadeer
var fs: Array[Callable] = []
for i in Range(3):
    fs.append(func() -> int: i * 10)
for fn in fs:
    print(fn())
```

```text
0
10
20
```

三个闭包捕获的是各自那一轮的 `i`，不是循环结束后同一个 `i`。如果它们共享同一个 cell，三行都会是 20——当前版本里 `for` 的每一轮都是新的 cell。

- 可以捕获：局部 `var`、参数、`self`（隐式）、外层 lambda 的捕获、`for` 变量，以及 `with ... as` 别名与 `match` 绑定（这两类只能只读捕获，后续教程会看到）。
- **不能捕获 `out` 形参**（`CaptureOutParameter`）；被捕获的变量在 lambda 字面量求值的那一刻必须已经确定赋值（否则 `CaptureNotInitialized`）。模块变量、常量、类静态成员不是捕获，它们在调用时按全局 / 静态读取。lambda 的参数可以遮蔽同名的外层变量；内层块也可以遮蔽。
- 闭包可以逃逸：作为返回值、存进数组 / 字典 / 字段，寿命比创建它的栈帧更长；cell、闭包与容器形成的环由垃圾回收器处理。

:::warning 闭包保存的是 cell，不是当时的快照
被捕获的局部变量放在共享的 cell 里：外层之后的赋值，闭包能看到；闭包里的赋值，外层也能看到。`for` 每轮都是新的 cell，所以循环里创建的闭包各自看到那一轮的值，不要误以为它们共享同一个循环变量。
:::

**检查点**：`callables.jde` 中 `counter` 的三次调用应为 `11 12 13`，`for` 创建的三个闭包应依次输出 `0`、`10`、`20`，`inc(4)`、`add(2, 3)`、立即调用的乘积应为 `5 5 42`。

## T3-9 闭包的嵌套、递归与 self/super

`callables.jde` 的其余行演示三种更深的用法。

### 嵌套闭包

```jadeer
func make_nested(x: int) -> Callable:
    return func(y: int) -> Callable:
        return func(z: int) -> int: x + y + z
```

`main` 中：

```jadeer
var outer: Callable = make_nested(1)
var inner: Callable = outer(2) as Callable
print("nested", inner(3))
```

```text
nested 6
```

外层函数 `make_nested` 捕获 `x = 1`，返回一个 lambda；调用它并传入 `y = 2`，得到内层 lambda，它同时捕获 `x` 和 `y`；再调用并传入 `z = 3` 得 `1 + 2 + 3 = 6`。`outer(2)` 的静态结果是 `any`（动态调用），要赋给 `Callable` 必须 `as Callable`。

### 递归闭包

lambda 没有名字，不能直接写 `fact(n - 1)`。做法是先把一个可空变量声明出来，再把引用它的 lambda 赋给它：

```jadeer
var fact: Callable? = null
fact = func(n: int) -> int:
    if n <= 1:
        return 1
    return n * ((fact as Callable)(n - 1) as int)
print((fact as Callable)(5))
```

```text
120
```

`fact` 是 `Callable?`，初始为 `null`。lambda 被创建时 `fact` 已经确定赋值（值是 `null`），所以不会触发 `CaptureNotInitialized`。之后执行 `fact = func ...` 把这个闭包放进同一个 cell，调用时 `(fact as Callable)` 取到的就是闭包自己——递归通过被捕获的 cell 完成。`(fact as Callable)(5)` 算出 5! = 120；内层的 `(n - 1)` 调用同样要先 `as Callable` 再 `as int`。

### self 与 super

`Owner.make` 和 `Sub.make_super` 返回的闭包在外层实例方法里创建：

```jadeer
class Owner:
    var n: int = 0
    func make() -> Callable:
        return func() -> int:
            self.n = self.n + 1
            return self.n
```

`main` 中 `bump()` 两次并打印 `owner.n`：

```text
1 2 2
```

lambda 隐式捕获 `self`，在调用时修改接收者 `owner` 的字段 `n`，两次调用后 `owner.n` 也是 2。`Sub.make_super` 的 lambda 里写了 `super.name()`：

```jadeer
class Sub:
    extends Base
    func name() -> String:
        return "sub"
    func make_super() -> Callable:
        return func() -> String:
            return super.name() + "!"
```

`sup()` 输出 `base!`：`super` 指向外层方法所属类的基类，在 lambda 里仍然可用。`static` 方法里的 lambda 不能使用 `self`（会得到 `InvalidSelfUse`）；模块级函数里的 lambda 也不能。

**检查点**：`callables.jde` 中应依次看到 `nested 6`、`120`、`base!`、`1 2 2`；`fact` 只调用一次就得到 120。若你在 lambda 里写 `return n * fact(n - 1)` 会得到「不能调用可空值 / any」一类的错误——必须先 `as Callable`。

## T3-10 Callable 的相等、打印、is 与 as

`callables.jde` 的头几行和最后几行都在讲这个主题。先看相等与打印：

- **相等**：`==` / `!=` 只在 `Callable` 与 `Callable`（或与 `null`）之间允许。函数按身份比较；绑定方法按 `(函数, 接收者身份)` 比较（`m == g.greet` 为 `true`，`m == Greeter.new().greet` 为 `false`）；闭包按对象身份比较——同一段 lambda 字面量求值两次会得到两个不相等的闭包。数组、元组、字典的 `==` 与 `in` 递归使用这套相等规则。
- **打印**：`<function NAME>`、`<static method C.m>`、`<bound method C.m>`、`<closure main$lambda$N>`。`N` 是该模块里 lambda 字面量的 0-based 顺序编号，**不稳定**：增加、删除或移动代码里的 lambda 都会让它变化，不要把编号写进程序逻辑。容器里或 `any` 里的 `Callable` 也按同样的格式渲染。
- **不可哈希**：`Callable` 不能作 `Dictionary` 的键或 `Set` 的元素（`UnhashableDictionaryKey`、`UnhashableSetElement`）；不能用 `const` 保存（`NotConstantExpression`）；不能作 `if` / `while` 的条件（`ConditionMustBeBool`）；不能 `raise`。

用 `closure-print.jde` 实际看看闭包和函数的打印形式：

```jadeer title="closure-print.jde"
func make_adder(n: int) -> Callable:
    return func(x: int) -> int: x + n

func main() -> void:
    var add5: Callable = make_adder(5)
    print(add5)
    print(add5(1) as int)
    var twice: Callable = func(x: int) -> int: x * 2
    print(twice)
```

```powershell
jadeer run closure-print.jde
```

```text
<closure main$lambda$0>
6
<closure main$lambda$1>
```

`add5` 打印为 `<closure main$lambda$0>`：它是文件里第一个 lambda 字面量创建出的闭包；`twice` 是第二个，打印为 `<closure main$lambda$1>`。你以后在这个程序里前面再加一个 lambda，编号就会整体后移，所以不要依赖这个数字。

再看 `is` 与 `as`。`callables.jde` 的结尾：

```jadeer
var a: any = counter
print(a is Callable, (a as Callable)())
var bad: any = 1
var maybe: Callable? = bad as Callable?
print(bad is Callable, maybe == null)
var num: any = 5
print("as-int", num as int)
```

```text
true 14
false true
as-int 5
```

- `a` 的静态类型是 `any`，装着一个闭包。`a is Callable` 是 `true`，之后 `a as Callable` 转成函数值再调用；`counter` 之前已经调用了三次（11、12、13），所以这一次得到 14。
- `bad` 是 `1`，`bad is Callable` 是 `false`；`bad as Callable?` 失败时**不抛异常**，而是得到 `null`，所以 `maybe == null` 是 `true`。
- `num as int` 说明 `as` 也可以用于标量目标（从 `any` 转成 `int` 得到 5）。`as String`、`as float`、`as bool` 同理；`as` 的结果类型是目标类型，失败时会抛可捕获的 `TypeError`（`as Callable?` 是可空版本，失败得 `null`）。
- `is Callable` 对任意值都合法（不是 `Callable` 就得到 `false`）。`as Callable` 的来源必须是 `any`、`Callable` 或 `Callable?`；**不支持 `is Callable?`**（带 `?` 的 `is` 目标会得到 `InvalidTypeTest`），也不支持 `is int` 这类标量目标。需要判空可空 `Callable?` 时仍然用 `== null` / `!= null`。

可空 `Callable?` 和别的可空值一样参与局部变量 / 参数的流敏感收窄。新建 `callable-nullable.jde`：

```jadeer title="callable-nullable.jde"
func one(x: int) -> int:
    return x

func main() -> void:
    var f: Callable? = one
    if f != null:
        print(f(5) as int)
```

```powershell
jadeer run callable-nullable.jde
```

```text
5
```

在 `if f != null:` 里 `f` 被收窄为 `Callable`，可以直接动态调用；不先判空直接 `f(5)` 会得到 `NullableAccess`。

**检查点**：`callables.jde` 的 `true 14`、`false true`、`as-int 5` 三行应出现；`closure-print.jde` 的第一行应是 `<closure main$lambda$0>`、第三行是 `<closure main$lambda$1>`。这些编号只供观察，不要写进逻辑。

## T3-11 项目里程碑：wordfilter

现在回到项目。在教程 2 的 `wordreport` 里，我们把读取、切词、计数的流水线保留下来，把「可空查找 + total/unique」的输出换成「最短词长过滤」：`parse_minimum` 用 `out` 写回阈值，`keep` 是捕获 `minimum` 的闭包，`filter_words` 接收 `Callable` 并动态调用。把 `wordfilter` 目录里的 `main.jde` 替换为：

```jadeer title="main.jde"
from std.env import args
from std.fs import read_text

func split_words(text: String) -> Array[String]:
    var words: Array[String] = []
    for line in text.split("\n"):
        var clean: String = line.trim()
        if len(clean) == 0:
            continue
        for word in clean.split(" "):
            if len(word) > 0:
                words.append(word)
    return words

func count_words(words: Array[String]) -> Dictionary[String, int]:
    var counts: Dictionary[String, int] = {}
    for w in words:
        counts[w] = counts.get(w, 0) + 1
    return counts

func filter_words(words: Array[String], keep: Callable) -> Array[String]:
    var kept: Array[String] = []
    for w in words:
        if (keep(w) as bool):
            kept.append(w)
    return kept

func parse_minimum(argv: Array[String], out minimum: int) -> void:
    minimum = 1
    if len(argv) >= 2:
        minimum = int(argv[1])

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordfilter <文件> [最短长度]")
        return
    var minimum: int = 0
    parse_minimum(argv, minimum)
    var keep: Callable = func(w: String) -> bool: len(w) >= minimum
    var words: Array[String] = filter_words(split_words(read_text(argv[0])), keep)
    var counts: Dictionary[String, int] = count_words(words)
    var keys: Array[String] = counts.keys()
    keys.sort()
    for key in keys:
        print(key, counts[key])
```

运行（当前目录是 `wordfilter`）：

```powershell
jadeer run main.jde -- sample.txt
```

```text
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
```

```powershell
jadeer run main.jde -- sample.txt 4
```

```text
brown 1
lazy 1
quick 1
```

```powershell
jadeer run main.jde
```

```text
用法：wordfilter <文件> [最短长度]
```

逐段拆解：

1. **`split_words` 与 `count_words`**：和教程 1、教程 2 完全一样，读取文件、切成词、统计次数。`read_text(argv[0])` 的文本先交给 `split_words`，再交给 `filter_words`，最后才计数——所以被过滤掉的词不会进入字典。
2. **`parse_minimum(argv, out minimum)`**：`minimum` 是 `out` 参数。函数先无条件写 `minimum = 1`，第二个参数存在时再用 `int(argv[1])` 覆盖；因此无论走哪条路径都会给 `minimum` 赋值，满足「每条正常返回路径都赋值」的要求。`main` 里 `var minimum: int = 0` 初始值只是占位，调用返回后它已经由 `out` 写回成阈值。这里也可以写 `parse_minimum(argv, out minimum)`，效果相同。
3. **闭包捕获阈值**：`var keep: Callable = func(w: String) -> bool: len(w) >= minimum`。lambda 引用了外层的局部变量 `minimum`，按引用捕获同一个 cell；`filter_words` 调用 `keep(w)` 时，读到的是这个 cell 里的当前值。本程序在创建闭包之后不再修改 `minimum`，所以行为就像「把 4 固定进函数」；但如果你之后在 `main` 里改 `minimum`，`keep` 也会跟着看到新值（这就是按引用捕获）。
4. **`filter_words` 与 `as bool`**：`keep(w)` 是动态调用，结果类型是 `any`；用 `as bool` 转成布尔值后才能放在 `if` 里。写 `if (keep(w) as bool):` 里的括号是为了把 `as` 表达清楚；当前版本不写括号（`if keep(w) as bool:`）也能编译通过（实测），但本教程沿用带括号的写法。`kept` 是新数组，只收集满足条件的词。
5. **排序输出**：`count_words` 之后取 `keys = counts.keys()`，`keys.sort()` 做字母序排序，再按排序后的键输出计数。`the` 的原始词长是 3，所以阈值 4 时它连同 `dog`、`end`、`fox` 一起被过滤；`lazy` 长度正好 4 被保留。默认阈值 1 时所有非空词都保留，输出与教程 2 的排序词频一致。

常见坑与检查点：

- **`out` 的确定赋值**：`parse_minimum` 的每条返回路径都必须写 `minimum`；否则会得到 `OutParameterUnassigned`。`main` 中传 `minimum` 之前它可以未赋值，但本程序给了 `0` 作为清晰的占位初值。
- **闭包捕获的是 cell**：`keep` 使用 `minimum` 的值是在**调用时**读取的，不是在创建时抄一份。如果在创建 `keep` 之后又修改 `minimum`，过滤结果会随之改变。
- **表达式体 lambda**：`len(w) >= minimum` 本身就是返回值，不写 `return`；返回类型 `-> bool` 必须写。
- **`if` 条件里 `as`**：本程序写 `(keep(w) as bool)`。如果以后某个版本对优先级有疑问，括号都可以保留；当前不写也通过实测。不要依赖未实测的写法。
- **空 `argv` 早退**：没有参数时直接打印用法并 `return`，不读 `argv[0]`。

**检查点**：三个运行结果应与上面的输出逐行一致：默认 7 行、阈值 4 三行（`brown 1`、`lazy 1`、`quick 1`）、无参数一行用法。`diff` 一下阈值 4 的运行和教程 2 的 `wordreport` 输出，可以直观看到过滤掉了哪些词。

## T3-12 常见错误与诊断

和之前一样，先用 `jadeer check` 看编译期诊断；`--json` 里的 `diagnostics[].code` 是稳定的关键词。把带默认参数的函数当 `Callable` 引用，是这一篇最典型的边界。新建 `callable-default.jde`：

```jadeer title="callable-default.jde"
func f(x: int, y: int = 1) -> int:
    return x + y

func main() -> void:
    var c: Callable = f
    print(c(1) as int)
```

```powershell
jadeer check callable-default.jde --json
```

它会打印一行 JSON 并以退出码 4 结束。取出关键字段：

```powershell
$doc = jadeer check callable-default.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics[0].code
```

```text
False
UnsupportedCallableSignature
```

`f` 带一个默认参数，不能作为 `Callable` 的目标。只有普通必填位置参数的函数才能被引用；要么去掉默认值再引用，要么用一个不带默认值的包装函数来调用它。注意这里检查的是**取引用的那一刻**，所以即使 `c(1)` 看起来只传了一个实参（默认值本可以补全），也会在`var c: Callable = f` 这一行被拒绝。

下面的表把本篇常见的诊断码、对应的最小复现文件和修复方式列在一起。表中每个文件都用 `jadeer check <文件名> --json` 检查，**退出码都是 4**；`code` 一栏是 `diagnostics[].code` 中应包含的值。有些错误会同时产生不止一条诊断（表中用「并伴随」标出），所以不要只盯着第一条看。所有完整文件都在后面的小节里，可以直接复制运行。

| 诊断码（`code`） | 复现文件 | 触发与修复 |
|---|---|---|
| `CallArgumentCount` | `arg-count.jde`；`int(text = "2")` 也属于此类 | 实参个数与签名不符，或给内建函数写了关键字；按签名传参，内建函数只用位置实参 |
| `CallArgumentType` | `arg-type.jde` | 实参类型与形参不符（`out` 实参类型不完全相同时也报这个）；显式转换或传正确类型的值 |
| `UnknownKeywordArgument` | `keyword-unknown.jde`；用户函数的错名字如 `add(1, c = 2)` 也会报它（并伴随 `CallArgumentCount`） | 关键字名写错；核对参数名，内建 / 标准库不接受关键字 |
| `DuplicateArgument` | `keyword-duplicate.jde` | 同一个参数被位置和关键字绑定（并伴随 `CallArgumentCount`）；每个参数只绑定一次 |
| `PositionalArgumentAfterKeyword` | `positional-after-keyword.jde` | 关键字实参后面又写了位置实参；位置实参全部写在关键字实参之前 |
| `InvalidOutArgument` | `out-literal.jde` | 给 `out` 传了字面量 / 表达式，或带 `out` 的签名用了 spread 实参；传可写左值，`out` 与展开不能混用 |
| `OutParameterUnassigned` | `out-unassigned.jde` | 被调函数有正常返回路径没有给 `out` 形参赋值；每条正常路径都先赋值 |
| `InvalidSpreadArgument` | `spread-string.jde` | 用 `*` 展开非 `Array` / `Tuple`，或 `**` 展开键不是 `String` 的字典；只展开 `Array`、`Tuple`（`*`）与 `Dictionary[String, T]`（`**`） |
| `UnsupportedCallableSignature` | `callable-default.jde` | 把带默认值、`*args`、`**kwargs` 或 `out` 的函数 / 方法当 `Callable` 引用；只引用普通必填位置参数的函数，或写包装函数 |
| `InvalidCallableTarget` | `callable-builtin.jde` | `C.new`、内建函数等作为 `Callable` 值；换一个普通函数、静态方法或绑定方法 |
| `NotCallable` | `not-callable.jde` | 对非函数值使用调用语法；先确认值的类型，需要函数值就取函数 / 方法引用 |
| `CaptureNotInitialized` | `capture-uninit.jde` | lambda 引用了在字面量求值时尚未确定赋值的局部变量；在创建 lambda 之前先赋值 |
| `CaptureOutParameter` | `capture-out.jde` | lambda 捕获 `out` 形参（此文件并伴随 `OutParameterUnassigned`）；把需要的值复制到普通局部变量再捕获 |
| `NotConstantExpression` | `default-not-constant.jde` | 默认参数引用前序参数 / 局部变量 / 函数调用（此文件并伴随 `UndefinedName`）；`const F: Callable = ...` 也会报它 |
| `InvalidTypeTest` | `is-callable-nullable.jde` | `f is Callable?`（带 `?` 的 `is`）；用 `== null` / `!= null` 判空，再用 `is Callable` |
| `ConditionMustBeBool` | `callable-condition.jde` | 把 `Callable` 当 `if` / `while` 的条件；条件必须是 `bool` |
| `UnexpectedToken` | `lambda-in-call.jde` | 块体 lambda 直接写在未闭合的调用括号里（并伴随 `ExpectedExpression` 等）；先赋给 `Callable` 变量，或用单行表达式体 |
| `UnhashableDictionaryKey` / `UnhashableSetElement` | `callable-dict-key.jde` / `callable-set.jde` | 把 `Callable` 当字典键或集合元素；`Callable` 不可哈希，换一种容器或键 |
| `MissingReturn` | `missing-return.jde` | 非 `void` 函数有路径没有返回；补全所有路径的返回 |
| `UnassignedLocal` | `unassigned-local.jde` | 读取还没有赋值的局部变量；先赋值再读 |
| `ReturnTypeMismatch` | `return-type-missing.jde` | 函数有返回值却没有写返回类型；补上 `-> 返回类型`，或改成 `void` 并去掉 `return` 的值 |
| `EmitError` | `untyped-param.jde` | 省略参数类型后，把未知类型的形参传给 `print`；给形参补上类型（`name: String`） |

下面给出这些完整反例，先按主题逐个看，再看表里还没有展开的常规诊断。

### 展开类型不对

```jadeer title="spread-string.jde"
func f(a: int) -> int:
    return a

func main() -> void:
    var s: String = "x"
    print(f(*s))
```

`jadeer check spread-string.jde --json` → `InvalidSpreadArgument`（`'*' spread requires an Array or Tuple value`）。`*` 不能展开字符串；用 `*` 展开数组或元组。把键类型换成 `Dictionary[int, int]` 再写 `**kw` 也同样会报 `InvalidSpreadArgument`。

### `out` 实参不可写

```jadeer title="out-literal.jde"
func set(out x: int) -> void:
    x = 1

func main() -> void:
    set(1)
```

→ `InvalidOutArgument`。要传一个变量，例如 `var v: int = 0; set(v)`。

### `out` 形参没有在所有路径上赋值

```jadeer title="out-unassigned.jde"
func f(out x: int) -> void:
    pass

func main() -> void:
    var v: int = 0
    f(v)
```

→ `OutParameterUnassigned`。即使调用方的 `v` 已初始化，被调函数仍然必须在每条正常返回路径上给 `x` 赋值。

### 捕获尚未初始化的变量

```jadeer title="capture-uninit.jde"
func main() -> void:
    var x: int
    var f: Callable = func() -> int:
        return x
    x = 1
    print(f() as int)
```

→ `CaptureNotInitialized`。把 `x = 1` 移到创建 `f` 之前（或者在 `var x: int = 0` 时就赋初值），就通过了。

### 捕获 `out` 形参

```jadeer title="capture-out.jde"
func make(out x: int) -> Callable:
    return func() -> int:
        return x

func main() -> void:
    var v: int = 0
    var f: Callable = make(v)
    print(f() as int)
```

→ 除了 `CaptureOutParameter`，还伴随 `OutParameterUnassigned`（`make` 本身也没有在返回前给 `out` 赋值）。把 `x` 的值复制到普通局部变量再捕获，或者不用 `out` 而改为返回普通值。

### 带 `?` 的 `is` 目标

```jadeer title="is-callable-nullable.jde"
func double(x: int) -> int:
    return x * 2

func main() -> void:
    var f: Callable = double
    print(f is Callable?)
```

→ `InvalidTypeTest`。应写 `f == null` 或 `f != null` 判空（`f` 本身非空时这没有意义），`is Callable` 只判断是不是函数值。

### 块体 lambda 写在调用括号里

```jadeer title="lambda-in-call.jde"
func call(f: Callable) -> int:
    return f(1) as int

func main() -> void:
    print(call(func(x: int) -> int:
        return x + 1
    ))
```

→ 一组 parse 诊断，其中包含 `UnexpectedToken`（`a lambda expression body must be on the same line as ':'`）、`ExpectedExpression` 等。先把 lambda 赋给变量：

```jadeer
var inc: Callable = func(x: int) -> int:
    return x + 1
print(call(inc))
```

或者在调用里写单行表达式体 `call(func(x: int) -> int: x + 1)`（片段，说明修复方式；把它放回上面的 `main` 就能运行，输出 `2`）。

### 更多完整反例：参数、调用与闭包

下面每个文件都完整、最小，用 `jadeer check <文件名> --json` 检查（退出码 4），箭头后面是应出现的 `code`。

**参数个数不对**（`CallArgumentCount`）：

```jadeer title="arg-count.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(1))
```

**参数类型不对**（`CallArgumentType`）：

```jadeer title="arg-type.jde"
func twice(n: int) -> int:
    return n * 2

func main() -> void:
    print(twice("2"))
```

**关键字名字写错**（`UnknownKeywordArgument`）：

```jadeer title="keyword-unknown.jde"
func main() -> void:
    print("x", sep = ",")
```

**同一个参数绑定两次**（`DuplicateArgument`，并伴随 `CallArgumentCount`）：

```jadeer title="keyword-duplicate.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(1, a = 2))
```

**关键字实参后面又写位置实参**（`PositionalArgumentAfterKeyword`）：

```jadeer title="positional-after-keyword.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(a = 1, 2))
```

**内建函数不能作 `Callable` 目标**（`InvalidCallableTarget`）：

```jadeer title="callable-builtin.jde"
func main() -> void:
    var c: Callable = print
    print(c)
```

**非函数值不能调用**（`NotCallable`）：

```jadeer title="not-callable.jde"
func main() -> void:
    var n: int = 1
    print(n())
```

**默认值不能引用前序参数**（`NotConstantExpression`，并伴随 `UndefinedName`）：

```jadeer title="default-not-constant.jde"
func f(a: int, b: int = a) -> int:
    return a + b

func main() -> void:
    print(f(1))
```

**`Callable` 不能当条件**（`ConditionMustBeBool`）：

```jadeer title="callable-condition.jde"
func double(x: int) -> int:
    return x * 2

func main() -> void:
    if double:
        print("yes")
```

**`Callable` 不能作字典键**（`UnhashableDictionaryKey`，并伴随 `IndexTypeMismatch`）：

```jadeer title="callable-dict-key.jde"
func double(x: int) -> int:
    return x * 2

func main() -> void:
    var d: Dictionary[Callable, int] = {}
    d[double] = 1
    print(d)
```

**`Callable` 不能作集合元素**（`UnhashableSetElement`）：

```jadeer title="callable-set.jde"
func double(x: int) -> int:
    return x * 2

func main() -> void:
    var s: Set[Callable] = {double}
    print(s)
```

**非 `void` 函数有路径不返回**（`MissingReturn`）：

```jadeer title="missing-return.jde"
func f(n: int) -> int:
    if n > 0:
        return 1

func main() -> void:
    print(f(1))
```

**读取未赋值的局部变量**（`UnassignedLocal`）：

```jadeer title="unassigned-local.jde"
func main() -> void:
    var x: int
    print(x)
```

**函数有返回值却省略了返回类型**（`ReturnTypeMismatch`）：

```jadeer title="return-type-missing.jde"
func f(n: int):
    return n + 1

func main() -> void:
    print(f(1))
```

**省略参数类型**（`EmitError`）：

```jadeer title="untyped-param.jde"
func hi(name):
    print(name)

func main() -> void:
    hi("x")
```

`hi` 的形参没有类型，类型是未知的；把它传给 `print` 时，编译在生成字节码的阶段失败，`code` 是 `EmitError`。请写成 `func hi(name: String):`。个别简单用法（例如 `func f(x) -> int: return x`）可能通过检查，但 `x` 仍是未知类型，不要依赖省略参数类型。

### 其他要记住的「不要写」

- 引用带默认值 / varargs / `out` 的函数作 `Callable` → `UnsupportedCallableSignature`；这类函数只能在普通调用里用。
- `var c: Callable = 1` → `TypeMismatch`；`var n: int = 1; n()` → `NotCallable`。
- `const F: Callable = double`、`const F: Callable = func(...)` → `NotConstantExpression`。
- 用 `jadeer check` / `jadeer build` 的退出码判断编译失败（失败为 4）。直接调用底层编译器镜像时，编译诊断不一定会改变它的退出码，底层工具的用法放在工具链教程里。

## 小结与练习

这一篇可以概括成三件事：

1. **调用更灵活**：默认参数（默认常量表达式、每次调用新建值）、关键字实参（位置在前、关键字顺序任意、只给自定义函数用）、`*args` / `**kwargs`（元组 / 字典，只收集多余实参）、`out`（可写左值、每路径赋值、按声明顺序写回、异常不写回）以及 `*` / `**` 展开（运行期绑定，失败抛 `TypeError`）。
2. **函数是值**：`Callable` 不透明，可作变量、参数、返回和容器元素；方法引用绑定接收者并且按静态类型选择；直接调用才走动态分派。动态调用返回 `any`，只查参数个数。
3. **闭包**：lambda 有表达式体与块体；捕获按引用共享 cell、晚绑定；`for` 每轮新 cell；嵌套、递归与 `self` / `super` 都可以；`Callable` 支持 `==`、打印、`is Callable`、`as Callable` / `as Callable?`，不能哈希、不能当条件。

练习（都在 `wordfilter` 目录里做；每题给验收方式，不提供完整答案）：

1. **`apply_twice(f, x)`**：写一个接收 `Callable` 与 `int`、返回 `int` 的函数，把 `f` 连续应用两次。验收：传 `double` 与 `3` 得到 12（`double(double(3))`）；`f(x)` 的结果要先 `as int` 再交给下一次。
2. **计数器工厂**：写 `make_counter(start: int) -> Callable`，返回一个每次调用加一并返回新值的闭包。验收：两个独立创建的计数器互不影响；同一个计数器连续三次调用返回 `start + 1`、`start + 2`、`start + 3`。
3. **`for` 闭包**：用 `for i in Range(4)` 创建四个闭包放进数组，分别调用应得到按各自那轮 `i` 计算的值（例如 `i * 10` 得到 0、10、20、30）。再用 `while` 手写一个对照组，看看循环变量是否共享——解释差异与 T3-8 的 cell 规则。
4. **给 `wordfilter` 加 `--top`**：在现有输出基础上限制最多显示前 N 个词（按字母序或按次数由你规定），额外参数缺省时显示全部。验收：对 `sample.txt` 传 `--top 3` 只输出 3 行；不传时输出与 T3-11 完全相同。
5. **英文常见停用词过滤**：在 `filter_words` 里再叠加一个 `Callable` 谓词，把长度为 1 的词或常用虚词过滤掉（例如保留 `len(w) >= 2`）。验收：构造一个含 `a`、`I` 的输入，确认它们被过滤，而 `the` 等正常保留。
6. **用 `out` 还是返回元组**：把 `parse_minimum` 改成返回 `(minimum, )` 或 `(ok, minimum)` 的 `Tuple`，对比两种写法在「需要多个结果」时的可读性；说明为什么当前程序选择 `out`。验收：改造后的程序三个用例输出不变。
7. **`Callable` 的边界小实验**：把 `apply_twice` 的参数改成 `Callable` 后，试着传入带默认值的函数；记下 `UnsupportedCallableSignature`，再写一个只含必填参数的包装函数让它通过。

## 下一步

到这里，你已经会把函数当值传来传去，并用闭包保存上下文。下一篇是教程 4：类、抽象与异常处理。它会在 `wordfilter` 的基础上把报告器对象化：用类与字段保存数据，用继承与 `super` 复用行为，用抽象类、trait 与 interface 约束接口，再学会 `try` / `except` / `finally` 与 `with` 清理资源。本篇见到的 `self` / `super` 捕获、方法和 `Callable` 的关系，都会在那里再次出现。

系列的总目录、其余教程与所有文档的入口见[文档总览](/docs/)。想再查本篇的内容，可以看：

- [函数与可空安全](/docs/functions-null-safety/)：函数声明、返回值与可空收窄。
- [调用语法增强](/docs/call-syntax/)：默认参数、关键字、varargs、`out`、展开的完整规则。
- [函数值、lambda 与闭包](/docs/closures/)：`Callable`、方法引用、lambda、捕获与边界。
- [类型与容器](/docs/types-collections/)：回顾 `Array`、`Dictionary`、`Tuple` 与 `Callable` 的组合。
