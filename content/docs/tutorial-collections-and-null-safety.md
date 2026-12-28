---
title: 教程 2：类型、容器与可空安全
navTitle: 教程 2：类型、容器与可空安全
description: 六篇教程的第 2 篇：在词频统计的基础上，系统掌握基本类型与运算符、String/Array/Dictionary 全量常用方法、Set/Tuple/Range、嵌套容器、可空类型与流敏感收窄，做出排序报告 wordreport。
section: 入门
order: 4
navKey: docs
updated: 2026-12-25
---

这是「从词频统计到 WordLab」六篇教程的第 2 篇。教程 1 的 `wordcount` 已经能读文件、切词、用字典计数、取命令行参数并按阈值筛选。这一篇我们不换赛道，而是在同一个程序上继续加功能，把它变成 `wordreport`：在词频前面加一行总词数、一行唯一词数，把词按字母顺序输出，并用可空类型实现「查找某个词第一次出现的位置」。它还是教程 3 里 `wordfilter` 的起点。

在改造项目之前，我们会先用几支可以独立运行的小程序把工具箱补齐：基本类型与运算符、条件与循环、`String` / `Array` / `Dictionary` 的当前全部常用方法、`Set`、`Tuple`、`Range`、嵌套容器的共享与复制、可空类型与流敏感收窄。最后一节把这些能力组合回 `wordreport`。这些练习都放在同一个项目目录里，但各自是独立的 `.jde` 文件，不会互相影响；正文会明确标出它们和上一篇程序的关系。

本篇假设你已经完成[教程 1：词频统计](/docs/tutorial-wordcount/)。下文所有命令都在 `wordreport` 项目目录里执行。你可以把教程 1 的 `wordcount` 目录复制一份并改名为 `wordreport`，也可以直接沿用原名；为叙述方便，下文统一叫它 `wordreport`，其中 `main.jde` 一开始就是教程 1 的最终版本。

## 你将学到什么

读完并做完这一篇，你应该能够：

1. 说清 `int`、`float`、`bool`、`String`、`T?`、`void` 的写法与边界，正确使用算术、比较、逻辑（含短路）、位运算、成员测试、赋值与复合赋值、条件表达式。
2. 熟练使用 `if` / `elif` / `else`、`while`、`for`（遍历 `Array`、`Dictionary`、`Set`、`String`、`Range`）、`break` / `continue` / `pass`，并知道 `Tuple` 不能被 `for` 遍历。
3. 用 `String` 的当前全部常用方法处理文本，并知道 Unicode 标量、仅 ASCII 的大小写与空白、以及「方法只接受位置参数」这些边界。
4. 使用 `Array` / `Dictionary` 的全部常用方法，`Set` / `Tuple` / `Range` 的构造、遍历、查询、属性与相等；理解可变容器共享引用、`duplicate` / `slice` 的浅拷贝和嵌套容器。
5. 用 `T?` / `null` 表示缺失，正确使用流敏感收窄、提前返回与收窄失效规则，写出 `wordreport` 项目。

对应的参考页：[基础语法](/docs/syntax-basics/)、[类型与容器](/docs/types-collections/)、[函数与可空安全](/docs/functions-null-safety/)、[标准库](/docs/stdlib/)。

## 前置条件

- 完成[教程 1：词频统计](/docs/tutorial-wordcount/)；会写函数、`for` / `while`、`if`，用过 `Array[String]` 和 `Dictionary[String, int]`，会传命令行参数。
- 和教程 1 一样，命令写成 `jadeer ...`；如果 `jadeer` 不在 `PATH` 里，就换成完整路径。当前目录是 `wordreport`。
- 以下练习都用 `jadeer run <文件名>` 运行。像 `basics.jde`、`strings.jde` 这样的练习文件都放在 `wordreport` 目录下，和 `main.jde` 并排；文件名本身不影响程序行为。

## 最终效果

成品 `wordreport` 在教程 1 的词频统计基础上多做了三件事：输出总词数与唯一词数、把词按字母顺序排列、用可空返回值查找一个词第一次出现的位置。

```powershell
jadeer run main.jde -- sample.txt lazy
```

```text
total 9
unique 7
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
index lazy 5
```

```powershell
jadeer run main.jde -- sample.txt zebra
```

```text
total 9
unique 7
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
missing zebra
```

```powershell
jadeer run main.jde
```

```text
用法：wordreport <文件> [查找的词]
```

`sample.txt` 仍然是教程 1 里的三行文本：

```text title="sample.txt"
the quick brown fox
the lazy dog
the end
```

从结果可以看出：词频前面多了 `total`（总词数 9）和 `unique`（唯一词数 7）；词频从字典的首次出现顺序变成了字母顺序；最后一行回答「查找的词在词序列里第一次出现在哪里」——`lazy` 在下标 5（从 0 数起），`zebra` 不存在，所以给出 `missing`。当没有提供查找词时，默认查找 `lazy`。

## T2-1 基本类型、变量、常量与运算符

这一节先不改 `main.jde`。请在 `wordreport` 目录下新建 `basics.jde`，把下面这段完整程序放进去。它把本篇要用的运算符和前面的控制流放在一起，方便你随时对照。

```jadeer title="basics.jde"
const LIMIT: int = 3

# if / elif / else 产生一个值

func classify(n: int) -> String:
    if n < 0:
        return "negative"
    elif n == 0:
        return "zero"
    else:
        return "positive"

func main() -> void:
    # while 与 continue / break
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
    print(classify(-1), classify(0), classify(5))
    if LIMIT > 0:
        pass
    # 算术、比较、逻辑
    print("arith", 7 + 3, 7 - 3, 7 * 3, 7 / 2, 7 // 2, 7 % 2, 2 ** 8)
    print("cmp", 1 < 2, 2 <= 2, 3 > 4, 3 >= 3, 5 == 5, 3 != 4)
    print("logic", true and false, true or false, not true)
    print("short", side("a", false) and side("b", true), side("c", true) or side("d", false))
    print("bit", 6 & 3, 6 | 1, 6 ^ 3, ~1, 1 << 4, 32 >> 3)
    print("in", 2 in [1, 2, 3], 9 not in [1, 2, 3], "ad" in "Jadeer")
    var n: int = 1
    n += 5
    n *= 2
    n -= 2
    print("assign", n)
    var answer: String = "yes" if LIMIT == 3 else "no"
    print("cond", answer)
    var maybe: int? = null
    print("null", maybe, maybe == null)

func side(tag: String, value: bool) -> bool:
    print("side", tag)
    return value
```

```powershell
jadeer run basics.jde
```

```text
sum 8
negative zero positive
arith 10 4 21 3.5 3 1 256
cmp true true false true true true
logic false true false
side a
side c
short false true
bit 2 7 5 -2 16 4
in true true true
assign 10
cond yes
null null true
```

逐行对照：

- **变量与常量**：`var` 声明可重新赋值的变量，`const` 声明常量。类型标注可以省略，由初始值推断：`var x = 1` 推断为 `int`，`var s = "x" + "y"` 推断为 `String`，`const LIMIT = 3` 也一样；但类型一旦确定，再赋另一种类型的值就会报 `TypeMismatch`。没有类型也没有初始值的 `var x` 报 `MissingType`；空字面量 `var xs = []` 报 `ArrayElementTypeUnresolved`、`var d = {}` 报 `EmptyContainerTypeUnresolved`，这两种情况必须写明类型（如 `var xs: Array[int] = []`）。`var x = null` 虽然可以通过检查，但随后给它赋 `int` 会报 `TypeMismatch`；需要可空整数时写 `var x: int? = null`。本教程的示例统一写明类型。`const LIMIT: int = 3` 之后不能再给 `LIMIT` 赋值（`AssignToConstant`）；`const` 不能声明 `Array`、`Dictionary`、`Set` 这类可变容器（会得到 `ConstTypeNotAllowed`），只含标量的 `Tuple` 可以作常量。变量可以先声明、稍后再赋值，但读取前必须已赋值。
- **基本类型**：`int` 是整数，大小不受限制（`2 ** 8` 只是小例子）；`float` 是 64 位浮点数；`bool` 只有 `true` / `false`；`String` 是 Unicode 文本；`void` 只表示函数不返回值。给变量赋值时不会在 `int` 与 `float` 之间自动转换：`var f: float = 1` 需要写成 `1.0` 或 `float(1)`。**但算术和比较可以混用**两种数值：`1 + 2.0` 得到 `3.0`，`7 // 2.0` 也得到 `3.0`，`1 == 1.0` 为 `true`。`min` / `max` 则是例外，它们要求所有实参同为 `int` 或同为 `float`。
- **算术**：`+`、`-`、`*`、`/`、`//`、`%`、`**`。`7 / 2` 是真除法，结果是 `float` 的 `3.5`；`7 // 2` 是向下取整的整数除法 `3`；`7 % 2` 是 `1`；`2 ** 8` 是 `256`。`+` 还可以拼接两个 `String`。
- **比较**：`==`、`!=`、`<`、`<=`、`>`、`>=` 都得到 `bool`。`5 == 5` 是 `true`，`3 != 4` 也是 `true`。
- **逻辑与短路**：`and`、`or`、`not`。`side(...)` 会打印 `side <tag>` 再返回布尔值。`side("a", false) and side("b", true)` 左边已经是 `false`，右边不会求值；`side("c", true) or side("d", false)` 左边已经是 `true`，右边也不会求值。所以只看到 `side a`、`side c`，最后一行汇总为 `short false true`。记住这个求值顺序，后面写判空条件时会用到。
- **位运算**：`&`（与）、`|`（或）、`^`（异或）、`~`（按位取反）、`<<`（左移）、`>>`（右移）。`6 & 3` 是 `2`、`6 | 1` 是 `7`、`6 ^ 3` 是 `5`、`~1` 是 `-2`、`1 << 4` 是 `16`、`32 >> 3` 是 `4`。位运算只用于整数。
- **成员测试**：`in` 与 `not in` 判断左边是否在右边里。数组看元素、字符串看子串、字典看键、集合看元素、元组看元素；结果都是 `bool`。`"ad" in "Jadeer"` 为 `true`。
- **赋值**：除了 `=`，还有 `+=`、`-=`、`*=` 等复合赋值。`n` 从 1 出发：`+= 5` 得 6，`*= 2` 得 12，`-= 2` 得 10。复合赋值也能用于数组元素、字典元素和字段。
- **条件表达式**：`a if 条件 else b` 按条件取其中一个值。`LIMIT == 3` 为真，所以 `answer` 是 `"yes"`。条件必须是 `bool`，而且它不会触发下一节之外的可空收窄（T2-8 详说）。
- **可空**：`var maybe: int? = null` 声明一个可以为空的 `int`；打印出来是 `null`，`maybe == null` 是 `true`。可空类型在 T2-8 系统讲。

**泛型类型参数**：`Array[T]`、`Dictionary[K, V]`、`Set[T]` 与 `Tuple[...]` 方括号里的 `T`、`K`、`V` 是类型参数——使用时替换成实际的类型，例如 `Array[String]`、`Dictionary[String, int]`、`Set[int]`、`Tuple[int, String]`。变量声明可以省略类型标注、由初始值推断：`var xs = [1, 2]` 推出 `Array[int]`，`var d = {"a": 1}` 推出 `Dictionary[String, int]`。但空字面量推断不出元素类型或容器类型：`var xs = []` 报 `ArrayElementTypeUnresolved`，`var d = {}` 报 `EmptyContainerTypeUnresolved`，这时必须写完整类型实参，例如 `var xs: Array[int] = []`、`var d: Dictionary[String, int] = {}`。注意：能省略的只是变量声明的类型标注；**泛型类型实参仍必须显式写出**——调用泛型函数或构造泛型类时不能靠实参自动推断类型实参（省略会报 `TypeArgumentCount`，具体规则在后面的泛型教程展开）。这一篇只需要会使用容器泛型并写对类型实参；自己声明泛型类、泛型函数与泛型方法会在后面的教程里讲。

### 类型推断：什么时候可以省略标注

`var` / `const` 带初始值时，类型标注可以省略，编译器会从初始值推断类型。新建 `infer.jde`：

```jadeer title="infer.jde"
func main() -> void:
    var x = 1
    var s = "x" + "y"
    var ratio = 1 + 2.0
    var xs = [1, 2]
    var d = {"a": 1}
    const LIMIT = 3
    print(x, s, ratio, xs, d, LIMIT)
```

```powershell
jadeer run infer.jde
```

```text
1 xy 3.0 [1, 2] {'a': 1} 3
```

从初始值推断出的类型分别是：`x` → `int`，`s` → `String`，`ratio` → `float`（`1 + 2.0` 的数值提升），`xs` → `Array[int]`，`d` → `Dictionary[String, int]`，`LIMIT` → `int` 常量。

- **推断出的类型就是变量的类型**：`x = 2` 可以；`x = 2.0` 会得到 `TypeMismatch`（不隐式转换）。`const` 的推断类型确定后同样不能再赋值。
- **推断不出来时就要写出类型**：没有类型也没有初始值的 `var x`；空字面量 `var xs = []`、`var d = {}`。可以写 `var x: int`、`var xs: Array[int] = []`、`var d: Dictionary[String, int] = {}`。
- **`var x = null`** 推断出的类型是 `null` 本身，之后 `x = 5` 会得到 `TypeMismatch`；需要可空整数请写 `var x: int? = null`。
- **泛型类型实参不能省**：`var xs = [1, 2]` 推断的是容器本身的元素类型；调用泛型函数或构造泛型类时，类型实参仍要显式写出，不能靠实参自动推断（省略会报 `TypeArgumentCount`，后面的泛型教程会讲）。

本教程的示例仍统一写明类型，方便阅读。上面这些推断限制在 T2-10 的「类型标注与推断」里有对应的诊断码和完整反例。

### 内建函数：转换、数学与长度

接下来用 `builtins.jde` 看当前版本常用的内建函数。它同样是一个独立文件。

```jadeer title="builtins.jde"
func main() -> void:
    print("conv-int", int("42"), int(3.9), int(true), int(false))
    print("conv-float", float("1.5"), float(2), float(true))
    print("conv-bool", bool(0), bool(1), bool(""), bool("x"), bool(0.0))
    print("conv-str", String(12), String(true), String(1.5))
    print("math", abs(-3), abs(-1.5), min(2, 1), max(2, 1), min(1.5, 2.5))
    print("len", len("Jadeer"), len([1, 2]), len({"a": 1}), len({1, 2, 2}), len((1, 2)), len(range(3)), len(Range(0, 4)))
    print("mix", 1 + 2.0, 7 // 2.0, 1 == 1.0)
```

```powershell
jadeer run builtins.jde
```

```text
conv-int 42 3 1 0
conv-float 1.5 2.0 1.0
conv-bool false true false true false
conv-str 12 true 1.5
math 3 1.5 1 2 1.5
len 6 2 1 2 2 3 4
mix 3.0 3.0 true
```

解释：

- **四个转换函数**各接受一个位置实参：
  - `int(x)` 接受 `int`、`bool`、`float`、`String`。`int(true)` 是 1，`int(false)` 是 0，`int(3.9)` 向零截断为 3。`int("42")` 按十进制整数解析，允许两端 ASCII 空白和可选的 `+` / `-` 号；`int("2.5")`、`int("0x10")`、`int("")` 会失败（抛出宿主异常 `HostBadArg`；可用 `except HostBadArg` / `except HostError` 捕获，未捕获退出码 1）。
  - `float(x)` 接受 `float`、`int`、`bool`、`String`。`float("1.5")` 是 `1.5`，`float(2)` 是 `2.0`。字符串支持小数、科学记数法和 `inf` / `nan`。
  - `bool(x)` 接受 `bool`、`int`、`float`、`String`。整数非零、浮点数非 `0.0`、字符串非空时为 `true`；`bool("")` 和 `bool(0.0)` 都是 `false`。
  - `String(x)` 接受 `String`、`int`、`bool`、`float`，结果和打印那个值一致：`String(12)` 是 `"12"`，`String(true)` 是 `"true"`，`String(1.5)` 是 `"1.5"`。
- **数学内建**：`abs(x)` 接受 `int` 或 `float`，返回同类型的结果；`min` / `max` 至少接受两个**同类型**的数值实参（全 `int` 或全 `float`），返回最小值 / 最大值。`min(1, 2.0)` 会报 `CallArgumentType`，不会替你转换。
- **`len`**：字符串、数组、字典、集合、元组、`Range` 都可以求长度。这里依次得到 `"Jadeer"` 的 6、`[1, 2]` 的 2、单键字典的 1、去重后集合的 2、二元组的 2、`range(3)` 的 3、`Range(0, 4)` 的 4。
- **`print`**：可以输出多个值，值之间用空格分隔、末尾换行。它支持 `int`、`float`、`bool`、`String`、`null`、可空类型，以及 `Array`、`Tuple`、`Dictionary`、`Set`、`Range` 和它们的嵌套；容器里的字符串显示为单引号（后面的例子会看到）。`print()` 不传实参时输出一个空行。
- **`range` 与 `Range`**：`range(stop)` / `range(start, stop)` 是内建函数，**立刻**返回 `Array[int]`；`Range(...)` 是惰性的整数区间类型，可以带步长。它们在 T2-6 详细比较。
- `mix` 行再次验证：赋值时不转换，但算术与比较可以混用 `int` 和 `float`，结果是 `float` 或相应的比较结果。

**检查点**：`jadeer run basics.jde` 应得到上面 `basics.jde` 的 13 行输出；`jadeer run builtins.jde` 应得到 7 行输出，包括 `mix 3.0 3.0 true`。如果 `var f: float = 1` 这类赋值报 `TypeMismatch`，那是正常的：显式写 `1.0` 或 `float(1)`。

## T2-2 条件、循环与赋值

这一节继续用 `basics.jde` 的完整程序来理解控制流；不需要再新建文件。先看 `classify`：

```jadeer
func classify(n: int) -> String:
    if n < 0:
        return "negative"
    elif n == 0:
        return "zero"
    else:
        return "positive"
```

这是上面完整程序里的片段。`if` 的条件必须是 `bool`；不成立就依次检查 `elif`，最后走 `else`。`classify(-1)`、`classify(0)`、`classify(5)` 分别是 `negative`、`zero`、`positive`。如果分支里都有 `return`，函数就会在第一个命中的分支返回。

`while`、`break`、`continue` 在 `main` 的开头：

```jadeer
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
```

`i` 从 0 开始，每次先加 1。`i == 2` 时 `continue` 跳过本轮剩下的累加；`i == 5` 时 `break` 直接离开整个 `while`。于是累加的是 1、3、4，输出 `sum 8`。几条规则：

- `break` 只离开**最内层**的那个循环；如果循环里还有里层循环，外层的循环不受影响。
- `continue` 只跳过当前这一轮，不结束循环。
- `pass` 是空语句，什么也不做。例子里的 `if LIMIT > 0: pass` 就是为了满足「块里必须有一条语句」的语法，同时不改变任何输出。
- `while` 的条件最终必须变假，否则程序会一直循环下去。

`for` 的遍历对象在本篇里会逐个见到：

| 遍历对象 | 每轮得到 | 在哪个例子里能看到 |
|---|---|---|
| `Array[T]` | 每个元素 | 本节的 `loops.jde`；T2-9 的 `wordreport` 用 `for key in keys` 遍历排序后的键数组 |
| `Dictionary[K, V]` | 每个键，按插入顺序 | 本节的 `loops.jde`；教程 1 的 `for w in counts` |
| `Set[T]` | 每个元素，按首次加入顺序 | T2-6 的 `set-extra.jde` |
| `String` | 每个 Unicode 标量（单字符 `String`） | T2-8 的 `nullable.jde` 的 `for c in "hé"` |
| `Range` | 区间里的每个 `int`（惰性） | T2-6 的 `sets-tuples-range.jde` 的 `for i in r` |
| `Tuple` | **不能遍历** | 见 T2-10 的诊断 |

把 `Array` 与 `Dictionary` 的遍历写成一份完整程序。新建 `loops.jde`：

```jadeer title="loops.jde"
func main() -> void:
    var xs: Array[String] = ["red", "green", "blue"]
    for x in xs:
        print("array", x)
    var d: Dictionary[String, int] = {"a": 1, "b": 2}
    for k in d:
        print("dict", k, d[k])
```

```powershell
jadeer run loops.jde
```

```text
array red
array green
array blue
dict a 1
dict b 2
```

`for x in xs:` 每轮拿到数组元素；`for k in d:` 每轮拿到的是**键**，按插入顺序是 `a`、`b`，再用 `d[k]` 取值。

两个常用写法：

- `for n in range(3):` 依次得到 0、1、2。`range` 会先把整个数组造出来，所以范围很大时改用 `for n in Range(0, 1000000, 2):`。
- 从一个数组里取「下标 + 元素」时，可以写 `for i in Range(len(xs)):`，再用 `xs[i]`；也可以直接 `for x in xs:` 拿元素。前者在 T2-9 的 `find_index` 里会用到。

赋值方面，除了 `=`，还可以用 `+=`、`-=`、`*=` 等复合赋值，作用于变量、数组元素、字典元素和字段（字段在后面的类教程）。例如 `xs[0] += 10`、`d["a"] *= 3`。复合赋值的左侧必须是可写的变量、下标或字段，不能是字面量。

**检查点**：在 `basics.jde` 的输出中核对 `sum 8`、`negative zero positive`，并确认 `short false true` 前面只出现过 `side a` 与 `side c`——这就是短路的证据。

## T2-3 String：不可变的 Unicode 文本

`String` 是 Unicode 文本。`len(s)` 给出 **Unicode 标量**的个数，`s[i]` 取出第 `i` 个标量（得到只含一个字符的 `String`，不是 `int`），下标从 0 开始。`+` 拼接两个字符串，`in` 判断子串是否存在，`for c in s` 逐字符遍历。字符串是**不可变**的：所有方法都返回一个新字符串，不会改动原来的 `s`。

先把 `Strings` 的当前全部常用方法放在一份完整程序里看一遍。新建 `strings.jde`：

```jadeer title="strings.jde"
func main() -> void:
    var s: String = "  Hello, Jadeer  "
    print("trim=[" + s.trim() + "]")
    print("trim_start=[" + s.trim_start() + "]")
    print("trim_end=[" + s.trim_end() + "]")
    print("strip=[" + s.strip_edges() + "]")
    print("strip_left_off=[" + s.strip_edges(false, true) + "]")
    print("strip_right_off=[" + s.strip_edges(true, false) + "]")
    print("trim_chars=[" + "xxhixx".trim_chars("x") + "]")
    print("trim_start_chars=[" + "xxhixx".trim_start_chars("x") + "]")
    print("trim_end_chars=[" + "xxhixx".trim_end_chars("x") + "]")
    print("contains", "Hello".contains("ell"), "Hello".contains("xyz"))
    print("find", "Hello".find("l"), "Hello".rfind("l"), "Hello".find("z"))
    print("affix", "Hello".starts_with("He"), "Hello".ends_with("lo"), "Hello".begins_with("He"))
    print("replace", "Hello".replace("l", "L"))
    print("case", "Hello".to_upper(), "Hello".to_lower())
    print("substr", "Hello".substr(1, 3), "Hello".substr(3))
    print("edges", "Hello".left(2), "Hello".right(2))
    print("repeat", "ab".repeat(3))
    print("join", "-".join(["a", "b", "c"]))
    print("split", "a,,b,".split(","), "".split(","), "abc".split(""))
    print("zero", "[" + "abc".substr(0, 0) + "]", "[" + "abc".left(0) + "]", "[" + "abc".right(0) + "]")
    print("unicode", "été".to_upper())
```

```powershell
jadeer run strings.jde
```

```text
trim=[Hello, Jadeer]
trim_start=[Hello, Jadeer  ]
trim_end=[  Hello, Jadeer]
strip=[Hello, Jadeer]
strip_left_off=[  Hello, Jadeer]
strip_right_off=[Hello, Jadeer  ]
trim_chars=[hi]
trim_start_chars=[hixx]
trim_end_chars=[xxhi]
contains true false
find 2 3 -1
affix true true true
replace HeLLo
case HELLO hello
substr ell lo
edges He lo
repeat ababab
join a-b-c
split ['a', '', 'b', ''] [''] ['a', 'b', 'c']
zero [] [] []
unicode éTé
```

方法一览（参数都是**仅位置**的，不能写参数名）：

| 方法 | 作用 | 例子中的结果 |
|---|---|---|
| `contains(x)` | 是否包含子串 `x` | `Hello.contains("ell")` → `true`，`"xyz"` → `false` |
| `find(x)` | `x` 第一次出现的下标；没有返回 `-1` | `"Hello".find("l")` → 2 |
| `rfind(x)` | `x` 最后一次出现的下标；没有返回 `-1` | `"Hello".rfind("l")` → 3，`find("z")` → -1 |
| `starts_with(prefix)` / `ends_with(suffix)` | 前缀 / 后缀判断 | `He`、`lo` → `true` |
| `begins_with(prefix)` | `starts_with` 的别名 | `true` |
| `replace(what, with)` | 把所有 `what` 替换为 `with` | `Hello` → `HeLLo` |
| `to_upper()` / `to_lower()` | 仅转换 ASCII 字母的大小写 | `Hello` → `HELLO` / `hello` |
| `substr(from[, len])` | 从 `from` 开始取 `len` 个字符；省略 `len` 取到末尾 | `substr(1, 3)` → `ell`，`substr(3)` → `lo` |
| `left(n)` / `right(n)` | 左 / 右起 `n` 个字符；`n <= 0` 时是空串 | `He`、`lo`；`left(0)`、`right(0)` 都是 `""` |
| `repeat(count)` | 重复 `count` 次 | `"ab".repeat(3)` → `ababab` |
| `join(parts)` | 用当前字符串连接一个字符串数组 | `"-".join(["a", "b", "c"])` → `a-b-c` |
| `split(delimiter)` | 按分隔符切成 `Array[String]`，保留空段 | 见下 |
| `trim()` | 去掉两端的 ASCII 空白 | 两端的空格被去掉 |
| `trim_start()` / `trim_end()` | 只去左端 / 只去右端 | 对应输出里另一端空格保留 |
| `strip_edges(left, right)` | 两个开关都默认 `true`；只给一个实参时另一个开关仍保持默认 `true` | `strip_edges(false, true)` 去右侧，`(true, false)` 去左侧；`strip_edges(false)` 只去右侧 |
| `trim_chars(chars)` | 去掉两端出现在 `chars` 里的字符 | `"xxhixx".trim_chars("x")` → `hi` |
| `trim_start_chars(chars)` / `trim_end_chars(chars)` | 只去左端 / 右端 | `hixx` / `xxhi` |

:::warning 文本方法的边界

- **`split` 会保留空段**：`"a,,b,".split(",")` 是 `['a', '', 'b', '']`；空字符串 `"".split(",")` 是 `['']`（一个空段），不是空数组；空分隔符 `"abc".split("")` 是 `['a', 'b', 'c']`。这正是教程 1 的切词要跳过空段的原因。
- **大小写与 `trim` 只处理 ASCII**：`"été".to_upper()` 的结果是 `éTé`，重音字符 `é` 不变。`trim` 系列去掉的是 ASCII 空格、`\t`、`\n`、`\r`、`\v`、`\f`，不认识全角空格等其它空白。
- **所有方法只接受位置参数**：`" x ".strip_edges(left = false)` 会报 `UnknownKeywordArgument`（退出码 4）。要写 `" x ".strip_edges(false, true)`。
- **`substr` / `left` / `right` 的零长度**：结果都是空串；上面的 `zero` 行用 `[...]` 把空串夹起来，所以看到的是 `[] [] []`。
- **不要写 `s.len()`**：`String` 没有 `len` 方法，长度用内建函数 `len(s)`。`s.trim()` 是方法，可以直接调用。
- **下标越界**：`"abc"[5]` 或 `"abc"[-1]` 会抛出宿主异常 `HostRange`：未捕获时程序以 `Uncaught HostRange: str.at: range`（退出码 1）终止，可用 `except HostRange` / `except HostError` 捕获；这和数组越界的虚拟机运行错误（退出码 5，不可捕获）不是同一条错误通道，但同样说明下标前应检查长度。
- **`for c in s` 按 Unicode 标量**：`"\r\n"` 会迭代两次，组合字符不合并；它不是按字节遍历。

:::

**检查点**：`strings.jde` 的输出应与上面的 21 行完全一致（`trim_start`、`strip_right_off` 两行方括号里的空格也要保留）；`unicode` 行必须是 `éTé`，说明 `to_upper` 没动 `é`。

## T2-4 Array：有序、可变、可重复

`Array[T]` 是有序、可修改、允许重复的容器。下标从 0 开始；`append` 在末尾加元素，`pop` 删除并返回末尾元素；`len(xs)` 与 `xs.size()` 都是元素个数。下面这份 `collections.jde` 一次演示 `Array` 和 `Dictionary` 的全部常用方法；运行后先关注以数组相关的行，字典部分在 T2-5 解释。

```jadeer title="collections.jde"
func main() -> void:
    var xs: Array[int] = [3, 1, 2]
    print("base", xs, xs.size(), len(xs), xs.is_empty(), xs.has(2), xs.find(2), xs.find(9))
    xs.insert(1, 9)
    print("insert", xs)
    var removed: int = xs.pop_at(1)
    print("pop_at", removed, xs)
    xs.erase(3)
    print("erase", xs)
    print("slice", xs.slice(0, 1))
    xs.reverse()
    print("reverse", xs)
    xs.sort()
    print("sort", xs)
    var copy: Array[int] = xs.duplicate()
    copy.append(99)
    print("duplicate", xs, copy)
    var last: int = xs.pop()
    print("pop", last, xs)
    xs.clear()
    print("clear", xs, xs.is_empty())

    var d: Dictionary[String, int] = {"x": 1, "y": 2}
    print("get", d.get("x", 0), d.get("z", 0))
    print("keys", d.keys(), "values", d.values())
    print("dict_meta", d.size(), len(d), d.is_empty(), d.has("x"), d.has("z"))
    print("erase", d.erase("x"), d.erase("x"), d)
    d["z"] = 30
    print("insert", d)
    var e: Dictionary[String, int] = d.duplicate()
    e["q"] = 9
    print("duplicate", d, e)
    var extra: Dictionary[String, int] = {"y": 200, "w": 400}
    d.merge(extra)
    print("merge_keep", d)
    d.merge(extra, true)
    print("merge_over", d)
    d.clear()
    print("clear", d, d.is_empty())
```

```powershell
jadeer run collections.jde
```

```text
base [3, 1, 2] 3 3 false true 2 -1
insert [3, 9, 1, 2]
pop_at 9 [3, 1, 2]
erase [1, 2]
slice [1]
reverse [2, 1]
sort [1, 2]
duplicate [1, 2] [1, 2, 99]
pop 2 [1]
clear [] true
get 1 0
keys ['x', 'y'] values [1, 2]
dict_meta 2 2 false true false
erase true false {'y': 2}
insert {'y': 2, 'z': 30}
duplicate {'y': 2, 'z': 30} {'y': 2, 'z': 30, 'q': 9}
merge_keep {'y': 2, 'z': 30, 'w': 400}
merge_over {'y': 200, 'z': 30, 'w': 400}
clear {} true
```

先看数组部分：

- `var xs: Array[int] = [3, 1, 2]` 用字面量创建数组。`xs.size()`、`len(xs)` 都是 3；`is_empty()` 是 `false`；`has(2)` 为 `true`（等价于 `2 in xs`）；`find(2)` 返回下标 2，`find(9)` 找不到返回 `-1`。`not in` 的用法同 `in` 相反。
- `xs.insert(1, 9)`：在下标 1 处插入 9，原下标 1 及其后的元素后移，得到 `[3, 9, 1, 2]`。
- `xs.pop_at(1)`：删除并返回下标 1 的元素（`9`），数组回到 `[3, 1, 2]`。
- `xs.erase(3)`：删除第一个等于 3 的元素，得到 `[1, 2]`；如果没有这个值就什么也不做。
- `xs.slice(0, 1)`：返回下标 `[0, 1)` 范围的新数组 `[1]`。`slice` 不会改动原数组。
- `xs.reverse()` 与 `xs.sort()` 都是**原地**操作。`reverse` 把 `[1, 2]` 变成 `[2, 1]`，`sort` 再升序排回 `[1, 2]`。`sort` 只支持元素同为 `int`、`float`、`String` 或 `bool` 的数组；它没有自定义比较函数。
- `xs.duplicate()` 返回一个新数组。`copy.append(99)` 后 `copy` 多了 99，而 `xs` 不变，说明这是两个外层数组对象。
- `xs.pop()` 删除并返回末尾元素（`2`），`xs` 剩 `[1]`；`xs.clear()` 清空数组，`xs.is_empty()` 变回 `true`。

其余相关操作：

- 读写下标：`xs[0]`；`xs[1] = 9`；`xs[0] += 10`（元素复合赋值）。
- 遍历：`for x in xs:` 每轮拿到元素；`for i in Range(len(xs)):` 想要下标时用。
- `append(value)` 在末尾追加（教程 1 的 `words.append(word)`）。
- **越界是虚拟机运行错误**：对 `var xs: Array[int] = [1]` 执行 `print(xs[5])`，程序以 `jadeer-vm: runtime error range at main:0` 终止，退出码 5。不会被 `except` 接住，访问前用 `len(xs)` 或 `Range(len(xs))` 保证下标有效。

**检查点**：`jadeer run collections.jde` 应得到上面 19 行；数组的 `base` 行应依次是 `[3, 1, 2] 3 3 false true 2 -1`。若某个方法报「method call not resolved」，先核对方法名和它是不是当前版本支持的。

## T2-5 Dictionary：键值对与插入顺序

`Dictionary[K, V]` 保存键到值的映射。键必须唯一，而且必须可哈希（`String`、`int`、`bool` 等都行；`Array`、`Dictionary`、`Set`、`Tuple` 和 `Callable` 不行）。字典保持**插入顺序**：新键追加到末尾，更新已有键的值不改变位置。

T2-4 的 `collections.jde` 后半段就是本节的全部操作。把那段代码再单独抄在下面便于对照（片段，来自 T2-4 的完整程序；单独运行需要保留完整的 `func main() -> void:` 包装）：

```jadeer
    var d: Dictionary[String, int] = {"x": 1, "y": 2}
    print("get", d.get("x", 0), d.get("z", 0))
    print("keys", d.keys(), "values", d.values())
    print("dict_meta", d.size(), len(d), d.is_empty(), d.has("x"), d.has("z"))
    print("erase", d.erase("x"), d.erase("x"), d)
    d["z"] = 30
    print("insert", d)
    var e: Dictionary[String, int] = d.duplicate()
    e["q"] = 9
    print("duplicate", d, e)
    var extra: Dictionary[String, int] = {"y": 200, "w": 400}
    d.merge(extra)
    print("merge_keep", d)
    d.merge(extra, true)
    print("merge_over", d)
    d.clear()
    print("clear", d, d.is_empty())
```

对应输出（`collections.jde` 的第 11–19 行）：

```text
get 1 0
keys ['x', 'y'] values [1, 2]
dict_meta 2 2 false true false
erase true false {'y': 2}
insert {'y': 2, 'z': 30}
duplicate {'y': 2, 'z': 30} {'y': 2, 'z': 30, 'q': 9}
merge_keep {'y': 2, 'z': 30, 'w': 400}
merge_over {'y': 200, 'z': 30, 'w': 400}
clear {} true
```

方法逐个看：

| 操作 | 说明 |
|---|---|
| `d[key]` | 读取键对应的值。键不存在是运行时错误（见下） |
| `d[key] = value` | 设置键对应的值：不存在就插入，存在就更新 |
| `d.get(key, default)` | 键存在时返回对应的值，否则返回 `default`。返回类型是 `V`，不是 `V?` |
| `d.keys()` | 返回按插入顺序排列的键数组 |
| `d.values()` | 返回按插入顺序排列的值数组 |
| `d.size()` / `len(d)` | 键值对个数 |
| `d.is_empty()` | 是否为空字典 |
| `d.has(key)` / `key in d` | 是否包含这个键；`key not in d` 是相反的判断 |
| `d.erase(key)` | 删除这个键：删掉了返回 `true`，本来不存在返回 `false` |
| `d.clear()` | 删除全部键值对，输出 `{}` |
| `d.duplicate()` | 返回一个新字典，之后两个字典各自增删互不影响 |
| `d.merge(other, overwrite)` | 把 `other` 的键值对并入当前字典。第二个参数只能按位置传；省略或 `false` 时保留已有值，`true` 时用 `other` 的值覆盖 |

`erase true false {'y': 2}` 表示连续调用两次 `d.erase("x")`：第一次删掉了 `x` 并返回 `true`，第二次 `x` 已经不在，返回 `false`。`merge` 的行为也值得细看：

- `d` 当时是 `{'y': 2, 'z': 30}`，`extra` 是 `{'y': 200, 'w': 400}`。
- 默认 `d.merge(extra)` **保留旧值**：`y` 还是 2，新键 `w` 按 `extra` 里的顺序追加到末尾，得到 `{'y': 2, 'z': 30, 'w': 400}`。
- `d.merge(extra, true)` **覆盖旧值**：`y` 变成 200，但键的位置不变；`w` 已经在字典里，位置也不变，得到 `{'y': 200, 'z': 30, 'w': 400}`。
- `merge` 只合并一层：如果值本身是数组或字典，两个字典会共享同一个容器（见 T2-7）。

`for k in d:` 遍历的是**键**，按插入顺序；要用值就写 `d[k]`。`d.keys()` 返回的是一个新数组，之后可以自由排序或修改，不会影响字典本身。

再补充两个 `collections.jde` 没覆盖的点：字典之间的 `==` 与 `in`。新建 `dict-extra.jde`：

```jadeer title="dict-extra.jde"
func main() -> void:
    var a: Dictionary[String, int] = {"x": 1, "y": 2}
    var b: Dictionary[String, int] = {"y": 2, "x": 1}
    var c: Dictionary[String, int] = {"x": 1, "y": 3}
    print("eq", a == b, a != b, a == c)
    print("in", "x" in a, "z" in a, "z" not in a)
```

```powershell
jadeer run dict-extra.jde
```

```text
eq true false false
in true false true
```

`a` 和 `b` 插入顺序不同，但键值对完全相同，所以 `a == b` 是 `true`、`a != b` 是 `false`；`a` 和 `c` 的 `y` 值不同，所以 `a == c` 是 `false`。`in` 判断的是键而不是值：`"x" in a` 为 `true`，`"z" in a`、`"z" not in a` 分别是 `false` 和 `true`。

:::warning 缺失的键：读取和 += 都会失败
`d["missing"]` 会先查键，查不到就是虚拟机运行错误：`jadeer-vm: runtime error not-found at main:0`，退出码 5。`d["missing"] += 1` 同理（它要先读出旧值）。不确定键是否存在时，用 `d.get(key, default)` 或先用 `in` / `has` 判断。注意 `get` 返回的是值类型 `V`，不是可空类型；如果 `V` 本身不可空，`get` 一定给你一个值（由你提供的默认值兜底）。
:::

**检查点**：`collections.jde` 的字典部分应为 9 行且与上面一致；`dict-extra.jde` 应输出 `eq true false false` 和 `in true false true`。特别注意 `merge` 的两个结果里，`w` 都在末尾、`y` 的位置都没变。

## T2-6 Set、Tuple 与 Range

三种容器各有不同的用途：`Set` 去重、不按下标访问；`Tuple` 是固定长度的只读组合；`Range` 是惰性的整数区间。下面这份 `sets-tuples-range.jde` 把三种放在一起。

```jadeer title="sets-tuples-range.jde"
func main() -> void:
    var seen: Set[int] = {3, 1, 2, 3, 1}
    print("set", seen, len(seen))
    seen.add(9)
    seen.add(2)
    print("add", seen)
    print("remove", seen.remove(2), seen.remove(2), seen)
    print("in", 1 in seen, 100 in seen, 100 not in seen)

    var t: Tuple[int, String, bool] = (7, "seven", true)
    print("tuple", t, len(t), t[0], t[1], t[2])
    print("tuple_in_eq", 7 in t, t == (7, "seven", true), t != (1, "x", false))
    print("single", (42,))
    print("nested", (3, (4, 5))[1][0])

    var r: Range = Range(1, 10, 2)
    print("range", r, len(r), r.size(), r.is_empty(), r.has(5), r.has(6))
    print("range_fields", r.start, r.stop, r.step, r[2])
    for i in r:
        print("r", i)
    print("empty_range", Range(3, 3), len(Range(3, 3)))
    print("eq", Range(0, 3) == Range(0, 3), Range(0, 3) != Range(1, 3))
```

```powershell
jadeer run sets-tuples-range.jde
```

```text
set {3, 1, 2} 3
add {3, 1, 2, 9}
remove true false {3, 1, 9}
in true false true
tuple (7, 'seven', true) 3 7 seven true
tuple_in_eq true true true
single (42,)
nested 4
range range(1, 10, 2) 5 5 false true false
range_fields 1 10 2 5
r 1
r 3
r 5
r 7
r 9
empty_range range(3, 3) 0
eq true true
```

### Set：去重、保留首次加入的顺序

- `var seen: Set[int] = {3, 1, 2, 3, 1}` 创建集合，重复的 3 和 1 被去掉，剩下 `{3, 1, 2}`，按**首次加入的顺序**排列。`len(seen)` 是 3。空集合也写作 `{}`，由左边的声明类型区分它是 `Set` 而不是 `Dictionary`。
- `seen.add(9)` 添加新元素；`seen.add(2)` 因为 2 已在集合里，不改变任何东西，位置也不变（所以 `add` 后是 `{3, 1, 2, 9}`）。
- `seen.remove(2)` 删除并返回 `true`；第二次调用时 2 已不在，返回 `false`，集合是 `{3, 1, 9}`。
- `in` / `not in` 判断元素是否存在。`1 in seen` 是 `true`，`100 in seen` 是 `false`，`100 not in seen` 是 `true`。
- 遍历集合按首次加入顺序（下一个程序会看到）。集合**没有下标**：`s[0]` 会得到 `NotIndexable` 编译错误。它没有 `has` 方法，成员测试用 `in`。
- 集合适用于「我要记住出现过哪些不重复的值」：停用词表、已访问集合等。

再新建 `set-extra.jde` 补看空集合、遍历与空元组：

```jadeer title="set-extra.jde"
func main() -> void:
    var empty: Set[int] = {}
    print("empty", empty, len(empty))
    var seen: Set[int] = {3, 1, 2}
    for x in seen:
        print("set", x)
    var none: Tuple[] = ()
    print("tuple-empty", none, len(none))
```

```powershell
jadeer run set-extra.jde
```

```text
empty set() 0
set 3
set 1
set 2
tuple-empty () 0
```

空集合打印为 `set()`（不是 `{}`，因为 `{}` 表示空字典）；`for x in seen` 按 3、1、2 的首次加入顺序输出。空元组的类型可以写成 `Tuple[]`，字面量是 `()`。

### Tuple：固定长度、只读

- 类型写成 `Tuple[int, String, bool]`，依次列出每个位置的类型；字面量 `(7, "seven", true)` 的元素类型和个数必须与声明一致。`len(t)` 是 3。
- 下标必须是**编译期常量**：`t[0]`、`t[1]`，或者 `const SECOND: int = 1` 之后的 `t[SECOND]`。用变量作下标会得到 `TupleIndexNotConstant`；下标超出元组长度会在编译期得到 `TupleIndexOutOfBounds`。
- 元组是只读的：`t[0] = 9` 会得到 `AssignToTuple`。但**整个元组变量可以重新赋值**（`t = (8, "eight", false)` 合法），只是不能改其中某个位置。
- `7 in t` 判断元素是否存在，`t == (7, "seven", true)` 做逐元素相等比较；`!=` 同理。元组可以嵌套，`(3, (4, 5))[1][0]` 得到 4。
- 单元素元组必须带尾逗号：`(42,)`；`(42)` 只是加了括号的整数。空元组是 `()`，类型写成 `Tuple[]`。
- **元组不能 `for` 遍历**：`for x in t:` 的 `code` 是 `UnsupportedSemanticFeature(TupleIteration)`（退出码 4）。需要逐个处理元素时用常量下标或 `len(t)` 展开。元组也不能作字典的键或集合的元素。
- 元组适合从函数返回固定数量的值（例如 `(min, max)` 或 `(quotient, remainder)`）；可变长的一组同类值用 `Array`。

### Range 与 range：惰性区间 vs 立刻生成的数组

`Range` 只记录起点、终点和步长，**惰性**地产生整数。T2-4 的 `sets-tuples-range.jde` 里：

- `Range(1, 10, 2)` 构造从 1 到 10（不含）步长 2 的区间；打印为 `range(1, 10, 2)`。`len(r)` 和 `r.size()` 都是 5，`r.is_empty()` 是 `false`，`r.has(5)` 是 `true`、`r.has(6)` 是 `false`。
- 只读属性 `r.start` / `r.stop` / `r.step` 分别是 1、10、2；`r[2]` 是第 2 个元素（从 0 数）`5`。越界或负数下标会报运行期错误。
- `for i in r:` 依次输出 `r 1`、`r 3`、`r 5`、`r 7`、`r 9`，而且不会先分配一个长度为 5 的数组。
- 空区间 `Range(3, 3)` 打印 `range(3, 3)`，长度是 0。
- `==` 和 `!=` 比较区间本身：`Range(0, 3) == Range(0, 3)` 是 `true`，`Range(0, 3) != Range(1, 3)` 是 `true`。
- 构造可以写 1、2 或 3 个位置参数：`Range(stop)`、`Range(start, stop)`、`Range(start, stop, step)`。步长可以是负数（`Range(10, 0, -3)` 给出 10、7、4、1）。
- 步长为 0 会在**运行时**抛出一个可捕获的 `ValueError`（`range step must not be zero`），不是编译错误。构造时三个实参都会先求值，再检查步长。

再新建 `range-tour.jde`，把 `range` 内建、`Range` 类型和步长为 0 的情况放在一起：

```jadeer title="range-tour.jde"
func main() -> void:
    print(range(3))
    print(range(2, 5))
    var r: Range = Range(1, 10, 3)
    print(r, len(r), r[0], r[2])
    try:
        var bad: Range = Range(0, 5, 0)
        print(len(bad))
    except ValueError as e:
        print("caught:", e.message)
```

```powershell
jadeer run range-tour.jde
```

```text
[0, 1, 2]
[2, 3, 4]
range(1, 10, 3) 3 1 7
caught: range step must not be zero
```

最后两行用到了 `try` / `except`；异常处理会在后面的教程系统讲，这里只需要知道：`Range(0, 5, 0)` 的错误可以在运行时被 `ValueError` 接住并继续执行。平时写循环优先考虑 `Range`；`range` 是为了兼容早期写法保留的物化数组内建，只接受 1–2 个参数，写 `range(1, 5, 2)` 会编译失败。

**检查点**：`sets-tuples-range.jde` 应有 17 行输出，其中 `r` 开头的 5 行是 1、3、5、7、9；`set-extra.jde` 应是首行 `empty set() 0`、随后 `set 3` / `set 1` / `set 2` / `tuple-empty () 0`；`range-tour.jde` 应是 4 行，最后一行是 `caught: range step must not be zero`。

## T2-7 嵌套容器与别名

容器的元素也可以是容器：`Array[Array[int]]`、`Dictionary[String, Array[int]]`、`Set[String]` 的数组，甚至更多层。类型从里往外读：`Dictionary[String, Array[int]]` 是「键为 `String`、值为 `Array[int]` 的字典」。

关键要理解的是：`Array`、`Dictionary`、`Set` 都是**可变对象**。把一个容器赋给另一个变量、作为实参传给函数、放进另一个容器、从字典里取出来，得到的都只是**同一个对象的另一个名字**（别名）；修改任何一个名字看到的内容，其它的名字也会看到。`duplicate()` 和 `slice(...)` 只复制外层容器，内部的元素仍然共享——这叫**浅拷贝**。

新建 `aliasing.jde`：

```jadeer title="aliasing.jde"
func main() -> void:
    var grid: Array[Array[int]] = [[1], [2]]
    var copy: Array[Array[int]] = grid.duplicate()
    copy[0].append(9)
    print("shallow", grid, copy)
    var part: Array[Array[int]] = grid.slice(0, 1)
    part[0].append(7)
    print("slice", grid, part)
    var seen: Set[int] = {1, 2}
    var alias: Set[int] = seen
    alias.add(3)
    print("set", seen, alias)
```

```powershell
jadeer run aliasing.jde
```

```text
shallow [[1, 9], [2]] [[1, 9], [2]]
slice [[1, 9, 7], [2]] [[1, 9, 7]]
set {1, 2, 3} {1, 2, 3}
```

解释：

- `grid` 是「两个数组的数组」。`grid.duplicate()` 只生成一个新的外层数组，`copy[0]` 和 `grid[0]` 仍是同一个内层数组。所以 `copy[0].append(9)` 之后，`grid` 和 `copy` 都显示 `[[1, 9], [2]]`。
- `grid.slice(0, 1)` 同样只复制外层，新数组的 `part[0]` 与 `grid[0]` 还是同一个内层数组；`part[0].append(7)` 之后两边都变成 `[[1, 9, 7], [2]]`。
- 集合的赋值 `var alias: Set[int] = seen` 不会复制集合；`alias.add(3)` 之后 `seen` 与 `alias` 都是 `{1, 2, 3}`。

同样的别名关系也出现在 T2-8 的 `nullable.jde`：把数组放进字典再取出来，改一个名字，另一个也会变：

```jadeer
    var table: Dictionary[String, Array[int]] = {"even": [2]}
    table["even"].append(4)
    var list: Array[int] = table["even"]
    list.append(6)
    print(table)
    var grid: Array[Array[int]] = [[1, 2], [3, 4]]
    print(grid[1][0])
```

这是 `nullable.jde` 里的片段（完整程序在下一节）。`table["even"]` 与 `list` 是同一个数组，两次追加之后字典里是 `{'even': [2, 4, 6]}`；`grid` 是 `[[1, 2], [3, 4]]`，所以 `grid[1][0]` 是 `3`。

想得到真正独立的内层容器，需要手动复制每一层，例如 `var inner: Array[int] = grid[0].duplicate()`，再把 `inner` 放进新数组。需要独立副本时就明确调用 `duplicate()` / `slice()`，不要以为赋值会复制。

还有一个类型上的限制：容器的类型实参是**不变量**。即使 `Dog` 是 `Animal` 的子类，`Array[Dog]` 也不能赋给 `Array[Animal]`；`Dictionary[String, Dog]` 也不能当 `Dictionary[String, Animal]` 用。这避免了「往父类数组里放一只猫、再按狗读出来」的问题；泛型与继承会在后面的教程展开。

最后提醒：在一个 `for` 循环里一边遍历一边增删同一个容器，可能漏掉元素或重复处理。需要修改时，先 `duplicate()` 一份，或者先收集要删的元素，循环结束后再处理。

**检查点**：`aliasing.jde` 应输出 3 行，前两行都是 `[[1, 9], [2]] [[1, 9], [2]]` 与 `[[1, 9, 7], [2]] [[1, 9, 7]]`，第三行是 `set {1, 2, 3} {1, 2, 3}`。若你认为 `duplicate` 会连内层一起复制，结果恰好说明它不会。

## T2-8 可空类型、流敏感收窄与条件表达式

「可能没有值」在 Jadeer 里用可空类型 `T?` 表示。`null` 是它唯一的「没有值」的值。例如查找一个词的下标，找到了是 `int`，没找到就用 `null`，返回类型写作 `int?`：

```jadeer
func find_index(xs: Array[String], target: String) -> int?:
    for i in Range(len(xs)):
        if xs[i] == target:
            return i
    return null
```

把这一节的所有情况放在 `nullable.jde` 里。新建该文件：

```jadeer title="nullable.jde"
func find_index(xs: Array[String], target: String) -> int?:
    for i in Range(len(xs)):
        if xs[i] == target:
            return i
    return null

func describe(v: int?) -> String:
    if v == null:
        return "null"
    return "value=" + String(v + 1)

func positive(v: int?) -> int:
    if v != null and v > 0:
        return v
    return 0

func countdown(v: int?) -> void:
    while v != null and v > 0:
        print("down", v)
        v = v - 1

func main() -> void:
    var xs: Array[String] = ["red", "green", "blue"]
    var hit: int? = find_index(xs, "green")
    var miss: int? = find_index(xs, "black")
    print(hit, miss, hit == null, miss == null)
    if hit != null:
        print("hit+1", hit + 1)
    if miss == null:
        print("no index")
    print(describe(4), describe(null))
    var label: String = "hit" if hit != null else "miss"
    print(label)
    var maybe: String? = null
    if not (maybe != null):
        print("maybe is null")
    var words: Dictionary[String, int]? = {"a": 1}
    if words != null:
        print("words", words["a"])
    var odds: Array[int?] = [1, null, 3]
    print(odds, len(odds))
    var table: Dictionary[String, Array[int]] = {"even": [2]}
    table["even"].append(4)
    var list: Array[int] = table["even"]
    list.append(6)
    print(table)
    var grid: Array[Array[int]] = [[1, 2], [3, 4]]
    print(grid[1][0])
    for c in "hé":
        print(c)
    for i in Range(1, 5, 2):
        print(i)
    print("positive", positive(3), positive(null), positive(-1))
    countdown(2)
```

```powershell
jadeer run nullable.jde
```

```text
1 null false true
hit+1 2
no index
value=5 null
hit
maybe is null
words 1
[1, null, 3] 3
{'even': [2, 4, 6]}
3
h
é
1
3
positive 3 0 0
down 2
down 1
```

把输出逐段对照：

- **可空返回与 `null`**：`find_index(xs, "green")` 返回 `1`，`"black"` 找不到返回 `null`。`hit` 和 `miss` 的类型是 `int?`。`print(hit, miss, hit == null, miss == null)` 输出 `1 null false true`。`null` 可以打印；`int?` 变量也可以赋给 `int?`，但**不能**赋给非可空 `int`：`var n: int = null` 会报 `TypeMismatch`（`cannot assign null to int`）。
- **收窄（narrowing）**：`if hit != null:` 的块里，编译器知道 `hit` 一定不是 `null`，于是把它的类型收窄为 `int`，可以写 `hit + 1`；`if miss == null:` 的块里也一样。`describe(4)` 里 `if v == null: return "null"` 之后，函数后面的 `v` 被收窄为 `int`，所以能写 `String(v + 1)`，得到 `value=5`；`describe(null)` 走早退分支返回 `null`。
- **分支里的收窄**：`if v != null and v > 0:`（`positive`）左边成立时，右边 `v > 0` 里的 `v` 已收窄；`while v != null and v > 0:`（`countdown`）每轮先判空，再比较、打印、用 `v = v - 1` 重新赋值，直到条件不再成立。`not (maybe != null)` 也被识别：`maybe` 为 `null`，打印 `maybe is null`。
- **可空容器先收窄**：`var words: Dictionary[String, int]? = {"a": 1}` 之后直接 `words["a"]` 会报 `NullableAccess`；在 `if words != null:` 的块里才能下标，输出 `words 1`。
- **可空元素**：`var odds: Array[int?] = [1, null, 3]` 可以放 `null`，长度是 3，打印为 `[1, null, 3] 3`。
- **嵌套与别名**：`table["even"].append(4)` 之后再把 `table["even"]` 赋给 `list`、`list.append(6)`，最后 `table` 是 `{'even': [2, 4, 6]}`（同一个数组的两个名字）；`grid[1][0]` 是 `3`。
- **String 与 Range 遍历**：`for c in "hé"` 输出 `h`、`é` 两个 Unicode 标量；`for i in Range(1, 5, 2)` 输出 `1`、`3`。
- **条件表达式**：`"hit" if hit != null else "miss"` 根据条件选一个字符串；这里 `hit` 不是 `null`，所以 `label` 是 `hit`。条件表达式**不会**把 `hit` 在之后收窄，也不会在分支里提供收窄：例如 `print(v + 1 if v != null else 0)` 对 `var v: int? = 3` 会报 `InvalidOperator`，因为 `v + 1` 所在的表达式并没有被 `if` 块包住。需要收窄就用 `if` / `elif` / `else` 或提前返回。

### 收窄的规则与失效时机

流敏感收窄只在编译器能确定的地方生效。把关键规则集中记在这里：

1. **只有局部 `var` 和函数参数参与收窄**。字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部变量和模块级变量不会因为判空而改变类型。类的可空字段如何访问属于后面的类教程；这里先记住「字段不会自动收窄」。
2. **判断形式**：`v != null`、`v == null`（`null != v`、`null == v` 也可以）、`not (v == null)`、`not (v != null)`，以及用 `and` / `or` 组合的短路条件。`if` / `elif` / `else` 的分支与早退守卫（`if v == null: return`）都有效。
3. **赋值之后事实复位**：在收窄分支里给变量重新赋值（包括 `v = v - 1` 这种普通赋值）之后，编译器不再沿用之前的收窄事实；如果后面还要用，重新判空。**复合赋值**更严格：`v += 1` 即使在 `if v != null:` 里也会报 `InvalidOperator`（`invalid operand types for compound assignment`），因为复合赋值的左值按声明类型 `int?` 处理。需要自增时写 `var n: int = v + 1` 再 `v = n`。
4. **分支汇合与循环结束**：只有每条路径都成立的事实才会保留；`if` / `else` 汇合之后、`while` / `for` 循环结束之后，都按声明类型 `T?` 处理。例子里的 `countdown` 在循环体末尾给 `v` 赋了新值，下一轮仍由 `while` 条件重新判空。
5. **可空类型上的运算限制**：未收窄的 `v + 1` 会报 `InvalidOperator`（`operator cannot be applied to nullable operands`）；未收窄的 `s.trim()` 会报 `NullableAccess`；未收窄的可空容器不能下标。这些都要先收窄。
6. **可空能做什么**：和 `null` 比较、和同类型的值比较（`v == 5`）、打印、赋给另一个 `T?`、传给可空参数、放进可空元素容器，都是允许的。收窄以后才做算术、下标、方法调用、赋给非可空变量或返回非可空值。
7. **不要写 `is null` / `is not null`**：Jadeer 里没有这种语法（`null` 不是类型名），会得到语法错误；判空一律用 `== null` / `!= null`。`is` / `as` 类型测试在本篇不展开：`is int` 这样的标量目标当前并不支持，`is` 面向类、枚举、接口与 `Callable`，`as` 从 `any` 转标量在教程 3 会看到。可空类型本身不做 `is T?` 测试。

### 补一个 elif 的例子

上面的程序没有 `elif` 收窄。新建 `narrowing.jde`：

```jadeer title="narrowing.jde"
func describe(v: int?) -> String:
    if v == null:
        return "none"
    elif v > 5:
        return "big " + String(v)
    else:
        return "small " + String(v)

func main() -> void:
    print(describe(null))
    print(describe(9))
    print(describe(2))
```

```powershell
jadeer run narrowing.jde
```

```text
none
big 9
small 2
```

`if v == null:` 的块里直接返回，所以后面的 `elif v > 5` 与 `else` 中 `v` 都是非空 `int`；`String(v)` 把整数转成文本拼进结果。`describe(null)` 在第一个分支就返回，不会去算 `v > 5`，这也体现了 `elif` 只在前面的条件不成立时才会求值。

**检查点**：`jadeer run nullable.jde` 应输出 17 行，最后三行是 `positive 3 0 0`、`down 2`、`down 1`；`jadeer run narrowing.jde` 应输出 `none`、`big 9`、`small 2`。若 `countdown` 忘了给 `v` 减 1，`while v != null and v > 0` 会一直成立，程序会一直打印——请确保循环里真的让 `v` 变小。

## T2-9 项目里程碑：wordreport

现在把工具箱用回项目：在教程 1 的 `wordcount` 上加入「排序报告 + 可空查找」。最终 `main.jde` 把教程 1 的切词、计数函数原样留下，再新增 `find_index` 并在 `main` 里输出更多内容。把 `wordreport` 目录里的 `main.jde` 替换为：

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

func find_index(words: Array[String], target: String) -> int?:
    for i in Range(len(words)):
        if words[i] == target:
            return i
    return null

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordreport <文件> [查找的词]")
        return
    var text: String = read_text(argv[0])
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    var keys: Array[String] = counts.keys()
    keys.sort()
    print("total", len(words))
    print("unique", len(counts))
    for key in keys:
        print(key, counts[key])
    var target: String = "lazy"
    if len(argv) >= 2:
        target = argv[1]
    var idx: int? = find_index(words, target)
    if idx == null:
        print("missing", target)
    else:
        print("index", target, idx)
```

运行三种情况（当前目录是 `wordreport`）：

```powershell
jadeer run main.jde -- sample.txt lazy
```

```text
total 9
unique 7
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
index lazy 5
```

```powershell
jadeer run main.jde -- sample.txt zebra
```

```text
total 9
unique 7
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
missing zebra
```

```powershell
jadeer run main.jde
```

```text
用法：wordreport <文件> [查找的词]
```

把这份 `main.jde` 拆成四段来理解：

1. **读取、切词、计数**：`split_words` 与 `count_words` 和教程 1 一模一样——这是整篇「在上一篇的程序上继续改」的基础。`read_text(argv[0])` 读入文件；`words` 保留每个词（包括重复），`counts` 保存每个唯一词及其次数。
2. **排序键**：`var keys: Array[String] = counts.keys()` 取出键数组，再用 `keys.sort()` **原地按字典序升序**排序。排序只改变 `keys` 的输出顺序，不会改 `counts` 里的计数，也不影响 `words` 的顺序（`find_index` 找的是原始词序列里的位置）。`print("total", len(words))` 是总词数 9，`print("unique", len(counts))` 是唯一词数 7。
3. **可空索引查找**：`find_index(words, target)` 用 `for i in Range(len(words))` 依次检查 `words[i] == target`，找到就 `return i`（类型从 `int` 自动当作 `int?` 返回），循环结束还没找到就 `return null`。返回类型 `int?` 告诉调用者「可能没有」。
4. **输出分支**：`target` 默认是 `"lazy"`；如果给了第二个参数就用 `argv[1]`。`var idx: int? = find_index(...)` 之后，`if idx == null:` 打印 `missing <target>`；`else` 分支里 `idx` 已收窄为 `int`，所以 `print("index", target, idx)` 能正常输出下标。这正是 T2-8 的收窄在真实项目里的用法。

常见坑与检查点：

- **排序改变的是输出顺序，不是计数**：`the` 仍然是 3 次，只是从第一行挪到了 `the 3` 所在的字母序位置；不要把 `keys.sort()` 写成对 `counts` 的某种排序，字典本身没有排序方法。
- **`idx` 在 `else` 分支里是 `int`**：这是收窄的结果；如果写成 `print(idx + 1)` 放在 `if` 外面，编译器不会允许，因为 `idx` 外面仍是 `int?`。
- **空 `argv` 要早退**：不这样做的话 `argv[0]` 会越界。三个用例中无参数只输出用法，退出码 0。
- **`String(v)`**：本篇已在 `describe` 里用过它把整数拼进字符串；在 `wordreport` 里 `print` 直接接受多个参数，不需要手动拼接。

这个 `wordreport` 就是教程 3 的起点：下一篇会在它上面加「最短词长」过滤，并把过滤谓词做成闭包、把阈值解析改成 `out` 参数，得到 `wordfilter`。

**检查点**：三个运行结果应与上面的输出逐一比较：`lazy` 有 `index lazy 5`，`zebra` 有 `missing zebra`，无参数有用法一行；`total 9`、`unique 7` 与 7 行字母序词频始终在。

## T2-10 常见错误与诊断

编译期的诊断可以用 `jadeer check` 查看；加 `--json` 会输出一行 JSON，`diagnostics[].code` 是稳定的诊断码。下面用一个可空复合赋值的负例演示怎么读出 `code`。新建 `nullable-compound.jde`：

```jadeer title="nullable-compound.jde"
func main() -> void:
    var v: int? = 1
    if v != null:
        v += 1
    print(v)
```

```powershell
jadeer check nullable-compound.jde --json
```

上面这条会打印一行 JSON 并以退出码 4 结束。用 PowerShell 取关键字段：

```powershell
$doc = jadeer check nullable-compound.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics[0].code
```

```text
False
InvalidOperator
```

也就是说：即使已经在 `if v != null:` 里，`v += 1` 仍然会报错——复合赋值的左值按声明类型 `int?` 处理。需要自增时用普通赋值（`v = v + 1`）或在收窄后先算出 `int` 再赋回去。

下面是本篇其他常见诊断。每个文件都是完整、最小的复现程序，放在 `wordreport` 目录并用 `jadeer check <文件名> --json` 检查；**退出码都是 4**，表中的 `code` 是 `diagnostics[].code`。

| 文件 | 实测 `code` | 原因与修复 |
|---|---|---|
| `nullable-compound.jde` | `InvalidOperator` | 可空变量的复合赋值；先收窄并算出 `int`，再用普通赋值 |
| `nullable-method.jde` | `NullableAccess` | 对未收窄的可空值调用方法 / 下标 / 访问成员 |
| `tuple-var-index.jde` | `TupleIndexNotConstant` | 元组下标用了变量；改为字面量常量或 `const` |
| `tuple-oob.jde` | `TupleIndexOutOfBounds` | 元组下标大于等于长度；检查下标 |
| `tuple-iter.jde` | `UnsupportedSemanticFeature(TupleIteration)` | `for` 遍历元组；改用常量下标或 `len` |
| `tuple-assign.jde` | `AssignToTuple` | 给元组元素赋值；元组只读，需要可变就改用 `Array` |
| `const-array.jde` | `ConstTypeNotAllowed` | 用 `const` 声明数组；这种可变容器不能是常量 |
| `set-index.jde` | `NotIndexable` | 给集合下标；集合不可下标，遍历或另建数组 |
| `null-to-int.jde` | `TypeMismatch` | 把 `null` 赋给非可空类型；把类型改成 `int?` 或给非空默认值 |
| `strip-keyword.jde` | `UnknownKeywordArgument` | 给 `String` 方法写关键字实参；全部改位置实参 |

### 可空相关

```jadeer title="nullable-method.jde"
func main() -> void:
    var s: String? = "abc"
    print(s.trim())
```

`s` 仍然是 `String?`，没有收窄。加上 `if s != null:` 再调用 `s.trim()`。注意另一条：`var v: int? = 1; print(v + 1)` 报的是 `InvalidOperator`（`operator cannot be applied to nullable operands`），而不是 `NullableAccess`；同样是「没先收窄」，诊断码取决于用的是什么运算。

```jadeer title="null-to-int.jde"
func main() -> void:
    var n: int = null
    print(n)
```

### Tuple 相关

```jadeer title="tuple-var-index.jde"
func main() -> void:
    var t: Tuple[int, int] = (1, 2)
    var i: int = 0
    print(t[i])
```

```jadeer title="tuple-oob.jde"
func main() -> void:
    var t: Tuple[int, int] = (1, 2)
    print(t[5])
```

```jadeer title="tuple-iter.jde"
func main() -> void:
    var t: Tuple[int, int] = (1, 2)
    for x in t:
        print(x)
```

```jadeer title="tuple-assign.jde"
func main() -> void:
    var t: Tuple[int, int] = (1, 2)
    t[0] = 5
    print(t)
```

上面四个文件分别用下标变量、越界常量、`for` 和元素赋值触发了四种不同的错误。元组的元素不可改，但整个变量可以重新赋值；下标要常量；要遍历就改用 `Array`。

### 常量与容器

```jadeer title="const-array.jde"
const NUMS: Array[int] = [1, 2]

func main() -> void:
    print(NUMS)
```

如果只需要一组只读的值，可以改用 `Tuple`（例如 `const PAIR: Tuple[int, String] = (1, "a")` 是合法的），或者把数组当作 `var` 并约束自己不改它；`Array`、`Dictionary`、`Set` 不能是 `const`。

### 集合下标与关键字实参

```jadeer title="set-index.jde"
func main() -> void:
    var s: Set[int] = {1, 2}
    print(s[0])
```

集合不能下标；需要按位置访问时用 `Array`，只想判断有没有某个值就用 `in`。

```jadeer title="strip-keyword.jde"
func main() -> void:
    print(" x ".strip_edges(left = false))
```

`strip_edges` 的参数是仅位置的，要写 `" x ".strip_edges(false, true)`。`d.merge(extra, overwrite = true)` 也会报 `UnknownKeywordArgument`，正确写法是 `d.merge(extra, true)`。

再记两条「不要写」：

- 不要写 `s.len()`，用 `len(s)` 求长度；`String` 没有 `len` 方法。
- 不要写 `is null` / `is not null`，用 `== null` / `!= null`。`range(1, 5, 2)` 这种三参数 `range` 也会编译失败——需要步长请用 `Range(1, 5, 2)`。

### 类型标注与推断

`var` / `const` 省略类型标注时由初始值推断；推断失败或类型不匹配时，可以在 `jadeer check --json` 里看到下面这些诊断码。每个文件都是完整、最小的复现（退出码都是 4）。

| 文件 | 实测 `code` | 说明 |
|---|---|---|
| `var-bare.jde` | `MissingType`（并伴随 `UnassignedLocal`） | 既没有类型也没有初始值 |
| `var-empty-array.jde` | `ArrayElementTypeUnresolved` | 空数组字面量推断不出元素类型 |
| `var-empty-dict.jde` | `EmptyContainerTypeUnresolved` | 空 `{}` 无法区分字典还是集合，也无法推断类型 |
| `const-reassign.jde` | `AssignToConstant` | 给常量重新赋值 |
| `var-null-assign.jde` | `TypeMismatch` | `var x = null` 推断出的类型不能接 `int`；需要可空请显式写 `var x: int? = null` |
| `infer-reassign.jde` | `TypeMismatch` | `var x = 1` 推断为 `int` 后给 `x` 赋 `2.0`；赋另一类型不隐式转换 |

```jadeer title="var-bare.jde"
func main() -> void:
    var x
    print(x)
```

```jadeer title="var-empty-array.jde"
func main() -> void:
    var xs = []
    print(xs)
```

```jadeer title="var-empty-dict.jde"
func main() -> void:
    var d = {}
    print(d)
```

```jadeer title="const-reassign.jde"
const LIMIT = 3

func main() -> void:
    LIMIT = 4
    print(LIMIT)
```

```jadeer title="var-null-assign.jde"
func main() -> void:
    var x = null
    x = 5
    print(x)
```

```jadeer title="infer-reassign.jde"
func main() -> void:
    var x = 1
    x = 2.0
    print(x)
```

## 小结与练习

这一篇的重点不是背方法名，而是建立四层认识：

1. **类型与运算**：`var` / `const` 可以从初始值推断类型，空容器与 `null` 这类推断不了的地方要写明类型标注；类型一旦确定就不可赋成另一种类型；`/` 得 `float`、`//` 做整数除法；赋值不隐式转换，但算术与比较可以让 `int` 与 `float` 混合提升；条件必须是 `bool`；`and` / `or` 短路；`in` 判断成员。
2. **容器各司其职**：`Array` 有序可变可重复，`Dictionary` 按键映射并保持插入顺序，`Set` 去重且无下标，`Tuple` 定长只读且不能遍历，`Range` 惰性表示整数区间；`range(...)` 则立刻生成一个数组。
3. **别名与拷贝**：把容器赋值、传参、放进另一个容器，共享的是同一个对象；`duplicate` / `slice` 只复制外层；`merge` 只合并一层。
4. **可空与收窄**：`T?` 表示可能缺失；判空后局部变量与参数会被收窄；赋值后事实复位，复合赋值被拒绝；字段、下标、模块变量不参与收窄；条件表达式不提供收窄。

动手练习（都在 `wordreport` 项目上做；验收方式是给出结果特征，做完后自己运行核对）：

1. **区分不同词与最长词**：在输出里增加 `different`（唯一词数，已有 `unique`）和 `longest`（最长词及其长度）。提示：用 `len(w)` 比较，最长词可能不唯一，先约定取第一个。验收：对 `sample.txt`，`longest` 应为 `quick` / `brown` 这一类长度为 5 的词之一，按你约定的规则输出稳定。
2. **可空返回的设计**：写一个 `longest_word(words: Array[String]) -> String?`，空数组返回 `null`，否则返回最长的词；在 `main` 里判空后再输出。验收：给程序一个空文件时不崩溃，而是显示「没有词」之类的提示。
3. **`find_all` 对比可空返回**：写一个 `find_all(words: Array[String], target: String) -> Array[int]`，返回所有出现位置；同一个 `sample.txt` 查找 `the` 应得到三个下标（第一次是 0）。对比 `find_index`：一个返回 `int?`（可能没有），一个返回数组（可能为空）。
4. **Set 过滤停用词**：用 `var stop: Set[String] = {"the"}` 做停用词表，输出报告前把停用词从词列表中剔除。验收：`sample.txt` 的 `total` 变成 6、`unique` 变成 6，`the` 不再出现在词频里，其余计数不变。
5. **用 Range 生成索引**：把 `find_index` 的下标循环改写为 `for i in Range(len(words))`（它已经是这样）并再把输出改成「同时打印下标与词」的小程序，确认下标从 0 开始、不越界。验收：`sample.txt` 的九个下标是 0 到 8。
6. **合并两份计数**：把 `{"the": 1, "fox": 1}` 与另一份计数字典用 `merge` 合并，先保留旧值、再覆盖旧值，观察键的顺序。验收：两次输出分别等于 T2-5 中 `merge_keep` 与 `merge_over` 的行为。
7. **按值排序**：`keys.sort()` 只能按字典序排键。要按次数从多到少输出，可以额外构造 `Array[int]` 并排序，或手写两层循环。验收：`sample.txt` 的第一行是 `the 3`，其余计数为 1 的词按字母序排列。

## 下一步

你现在能把数据放进合适的容器、能安全地处理「可能没有」的值，也能读懂容器方法的边界。下一篇[教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/) 会在 `wordreport` 的基础上做出 `wordfilter`：用默认参数、关键字实参、`*args` / `**kwargs`、`out` 与实参展开来写更好用的调用，再把函数当作值（`Callable`）、写 lambda 与闭包，用闭包捕获最短词长并过滤词频。

可以对照查阅：

- [类型与容器](/docs/types-collections/)：本篇所有容器方法的完整签名与边界。
- [函数与可空安全](/docs/functions-null-safety/)：可空类型、收窄与函数返回。
- [标准库](/docs/stdlib/)：`std.fs`、`std.env` 与内建函数的完整列表。
- [文档总览](/docs/)：全部文档与教程的入口。
