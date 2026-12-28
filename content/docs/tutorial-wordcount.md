---
title: 教程 1：词频统计
navTitle: 教程 1：词频统计
description: 六篇教程的第 1 篇：从创建项目开始，一步步写出读取文本文件、切分单词、统计词频并支持阈值筛选的命令行工具 wordcount。
section: 入门
order: 3
navKey: docs
updated: 2026-12-27
---

这是「从词频统计到 WordLab」六篇教程的第 1 篇。整套教程围绕同一个命令行文本分析工具做增量改造：这一篇先写出 `wordcount`，让它读入一个文本文件、数出每个词出现的次数，并支持「只显示出现次数不少于某个值的词」；下一篇会让它输出排序后的报告，再往后逐步加入过滤、对象化、模式匹配、多文件项目，最后在进阶篇里用异步任务并发处理多个章节。

本篇不需要任何 Jadeer 基础，但需要你会打开终端、会输入命令。我们会从 `jadeer new` 开始，先展示最终要做出的程序是什么样，再把它拆成六个可以单独运行的小步骤；每一步都有完整代码、运行命令、真实输出和常见坑。文中所有程序都在当前 Jadeer 工具链上编译并运行过。

## 你将学到什么

读完并跟着做完，你应该能够：

1. 用 `jadeer new` 创建项目，用 `jadeer run`、`jadeer build`、`jadeer check` 编译、运行与检查程序；知道程序参数要写在 `--` 之后。
2. 用 `std.fs.read_text` 读取文本、用 `std.env.args` 取得命令行参数、用内建函数 `int(String)` 把数字文本转成整数，并认识文件找不到、数字非法时的失败表现。
3. 用 `String.split`、`trim`、`for`、`if` / `elif` / `else`、`break` / `continue` / `pass` 等基本语法切分单词，并能读懂缩进、注释、`var` / `const`、基本类型与函数参数、返回值。
4. 用 `Array[String]` 收集单词，用 `Dictionary[String, int]` 统计次数，用 `get` 处理缺失键，输出保持单词第一次出现的顺序。
5. 实现阈值过滤与一个完整的命令行程序，能按「目标 → 步骤 → 预期输出 → 常见坑」自查，并独立完成小结中的小改动。

写代码时遇到不确定的语法，可以查[基础语法](/docs/syntax-basics/)、[类型与容器](/docs/types-collections/)与[标准库](/docs/stdlib/)。本篇只用到其中很小的一部分。

## 前置条件

- 先按[快速开始](/docs/getting-started/)准备好一套可用的 Jadeer 工具链；本篇在 Windows x64 上用仓库构建出的工具实测。
- 能在终端里切换目录、查看文件。本篇的所有命令都在 **`wordcount` 项目目录** 中执行；每段命令前会再次说明当前在哪。
- 命令统一写成 `jadeer ...`。如果你的 `jadeer` 不在 `PATH` 里，就用可执行文件的完整路径来调用（例如在仓库根目录构建出的 `.\build\Release\jadeer.exe`，在其它目录里则写该 exe 的完整路径或正确的相对路径），或者把这个目录加入 `PATH`，再把命令中的 `jadeer` 换成对应路径。

## 最终效果

项目目录里先放一个 `sample.txt`：

```text title="sample.txt"
the quick brown fox
the lazy dog
the end
```

最终的 `main.jde` 可以从命令行接收一个文件名，还可以再接收一个可选的「最少出现次数」：

```powershell
jadeer run main.jde -- sample.txt
```

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

```powershell
jadeer run main.jde -- sample.txt 2
```

```text
the 3
```

```powershell
jadeer run main.jde
```

```text
用法：wordcount <文件> [最少次数]
```

结果按单词**第一次出现**的顺序排列（`the` 虽然出现了三次，仍排在最前面），只显示次数达到阈值的词。没给阈值时按 1 处理，所以默认列出全部单词。

接下来就用六个步骤把这个程序做出来。每一步的代码都是一个完整、可以独立运行的程序；把上一步的 `main.jde` 整体替换成本步的代码即可。

## 第一步：创建项目，准备输入

**目标**：建一个能跑起来的空项目，准备好输入文件，并弄清「程序在哪里运行」这件事。

在你想放项目的目录（下文这个位置是仓库根，也可以是任意工作目录）执行：

```powershell
jadeer new wordcount
```

```text
jadeer: created project: wordcount

Next steps:
  cd "wordcount"
  jadeer run main.jde
```

`jadeer new wordcount` 会创建 `wordcount` 目录，并在里面生成一个最小的 `main.jde`（不会初始化 Git，也不会生成包管理清单）。进入该项目：

```powershell
cd wordcount
```

此时 `main.jde` 的内容是：

```jadeer title="main.jde"
# Jadeer project created by jadeer new.

func main() -> void:
    print("Hello, Jadeer!")
```

运行它（当前目录是 `wordcount`）：

```powershell
jadeer run main.jde
```

```text
Hello, Jadeer!
```

这一步已经展示了几个基本事实：

- 源文件扩展名是 `.jde`；顶层函数 `main` 是程序入口。
- `func main() -> void:` 表示「定义函数 `main`，没有参数，不返回值」。`void` 表示不返回任何值。
- 冒号后面的缩进行属于这个函数体；Jadeer 用**缩进**表示代码块，不用花括号，也不写分号。
- `#` 到行尾是注释，编译器会忽略它。
- 一行写一条语句。推荐统一用 4 个空格缩进，同一个块内要保持一致。

接着在 `wordcount` 目录里创建输入文件。下面这条 PowerShell 命令用不带 BOM 的 UTF-8 写出三行文本，并在末尾保留换行：

```powershell
[IO.File]::WriteAllText("sample.txt", "the quick brown fox`nthe lazy dog`nthe end`n", [Text.UTF8Encoding]::new($false))
```

:::warning 小心 BOM
PowerShell 5.1 的 `Set-Content -Encoding utf8` 会在文件开头写入 UTF-8 BOM（字节 `EF BB BF`）。`read_text` 不会去掉它，于是第一个词会带一个看不见的字符，`the` 会被算成两个词。上面用 `[IO.File]::WriteAllText` 加 `[Text.UTF8Encoding]::new($false)` 明确写「无 BOM」的 UTF-8。若你的终端本身是 UTF-8 且换行正常，用 `Set-Content -Encoding utf8` 在 PowerShell 7 上也可以，但初学时按上面的写法最稳妥。
:::

现在目录里有两样东西：

```text
wordcount/
├── main.jde
└── sample.txt
```

这里的 `.` 指当前目录，`..` 指上一级目录。后面 `read_text("sample.txt")` 的路径是**相对于运行程序时所在的目录**（当前工作目录），而不是相对于 `main.jde` 文件所在的目录。我们现在就在 `wordcount` 里运行，所以直接写 `"sample.txt"` 即可。

**检查点**：`jadeer run main.jde` 应输出 `Hello, Jadeer!`。如果提示找不到 `main.jde`，先确认当前目录是不是 `wordcount`。

## 第二步：读入文件

**目标**：让程序把 `sample.txt` 的内容读进来并原样打印。

把 `main.jde` 整体替换为：

```jadeer title="main.jde"
from std.fs import read_text

func main() -> void:
    var text: String = read_text("sample.txt")
    print(text)
```

在 `wordcount` 目录运行：

```powershell
jadeer run main.jde
```

```text
the quick brown fox
the lazy dog
the end
```

（`read_text` 读回的内容末尾带着文件里的换行，`print` 又会在末尾补一个换行，所以终端上最后会多出一个空行；上面的输出块按惯例省略了末尾空行。后面的输出也一样。）

逐行看：

- `from std.fs import read_text`：从标准库模块 `std.fs` 导入 `read_text`。Jadeer 的导入写成 `from 模块 import 名称`，需要多个名称时写成 `from std.fs import read_text, write_text`。只导入用到的名字。
- `var text: String = read_text("sample.txt")`：声明一个变量 `text`；冒号后的 `String` 是类型标注。类型标注可以省略、让编译器从初始值推断（`var text = read_text("sample.txt")` 也能通过检查并运行），但本教程统一写明类型，读起来更清楚。右边是函数调用：把字符串字面量 `"sample.txt"` 作为路径传给 `read_text`，它返回文件的全部文本。
- `print(text)`：内建函数 `print` 把各实参用空格连接、末尾换行。传入一个字符串时就原样输出。

:::note 文件读不到时会怎样
文件不存在、路径写错，或当前目录不在 `wordcount` 时，程序抛出宿主异常：未捕获时终端显示 `Uncaught HostNotFound: fs.read_text: not-found`（下一行是 `  at main:0`），退出码为 1。这类错误来自运行时与操作系统的交互，属于宿主异常：可写 `except HostNotFound` / `except HostError` 捕获（本教程的 `main` 没有捕获它，所以程序以退出码 1 终止）；先检查文件名和当前目录。

`read_text` 还要求文件是合法的 UTF-8 文本；如果文件是别的编码，读取会失败。
:::

**检查点**：输出应与 `sample.txt` 的三行内容一致。若输出的是「Hello, Jadeer!」，说明你还没有替换 `main.jde` 的内容。

## 第三步：把文本切成词

**目标**：把整段文本变成一个个单词，放进 `Array[String]`，先数一数有多少个词。

切词的思路很直接：

1. 按换行把文本切成若干行；
2. 每一行去掉首尾空白（`trim`）；空行跳过；
3. 每一行再按空格切成若干段；连续空格会产生空段，跳过长度为 0 的段；
4. 剩下的每一段就是一个词，依次追加到数组里。

把 `main.jde` 整体替换为：

```jadeer title="main.jde"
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

func main() -> void:
    var text: String = read_text("sample.txt")
    var words: Array[String] = split_words(text)
    print(len(words))
    for w in words:
        print(w)
```

运行：

```powershell
jadeer run main.jde
```

```text
9
the
quick
brown
fox
the
lazy
dog
the
end
```

第一行是词的总数 9，后面九行是依次得到的词。注意 `the` 出现了三次（第 1、5、8 个），它现在仍然是三个独立的词，等下一步再用字典去重并计数。

这一段新出现了不少语法，逐条解释：

- **函数**：`func split_words(text: String) -> Array[String]:` 定义了一个名为 `split_words` 的函数。它接收一个 `String` 参数 `text`，返回 `Array[String]`（字符串数组）。参数类型要写明；返回类型写成 `-> Array[String]`，这样函数体里的 `return words` 才能把数组交回调用者（如果省略返回类型，函数会按 `void` 处理，不能返回值）。
- **局部变量**：`var words: Array[String] = []` 声明空数组。空数组字面量是 `[]`，元素类型由左边的 `Array[String]` 决定，所以它知道只能放字符串。`var clean: String = line.trim()` 声明了一个字符串变量。
- **`String.split`**：`text.split("\n")` 按换行符把文本切成数组；`clean.split(" ")` 按一个空格切分。`split` 会保留空段：`"a  b".split(" ")` 里有空串，所以后面要用 `len(word) > 0` 把空段滤掉。`"\n"` 在 Jadeer 字符串里表示换行符。
- **`trim`**：`line.trim()` 去掉这一行两端的空格、制表符、回车、换行等 ASCII 空白字符，返回新字符串。它不会修改 `line` 本身（`String` 是不可变的）。
- **`for ... in ...`**：`for line in text.split("\n"):` 依次取出数组里的每个元素；循环体是缩进的那几行。`for w in words:` 同理。
- **`if` 与 `continue`**：`if len(clean) == 0:` 判断这一行是不是空行；`continue` 跳过本轮循环剩下的语句，直接处理下一行。`if len(word) > 0:` 只在词非空时执行 `words.append(word)`。
- **`Array.append`**：把元素追加到数组末尾。`words` 是 `Array[String]`，所以只能追加字符串。
- **`len`**：内建函数，返回字符串的字符数或数组的元素个数。`len(words)` 得到 9。

:::note 这些方法的边界
- `split` 与 `trim` 按 ASCII 处理：`"\r\n"` 在两个 `split("\n")` 的段里会留下一个 `\r`，`trim` 会把它去掉；但 `trim` 不认识全角空格等非 ASCII 空白。
- `len(text)` 与 `text[i]` 按 **Unicode 标量**计数，不是按字节。一个汉字算一个字符；`\r\n` 算两个字符。本教程的 `sample.txt` 只用 ASCII，所以不必担心。
- 这个版本只按空格和换行切词，标点仍会粘在词上（`"fox,"` 是一个词），连续空格由「跳过空段」处理。标点与大小写留到练习。
:::

**检查点**：第一步输出应为 `9`；把 `sample.txt` 临时改成一个带空行的文件时，程序不应崩溃（`trim` 后为空的行走 `continue`）。

## 第四步：用字典统计次数

**目标**：把词列表变成「词 → 出现次数」的映射，并按首次出现顺序输出。

把 `main.jde` 整体替换为：

```jadeer title="main.jde"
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

func main() -> void:
    var text: String = read_text("sample.txt")
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    for w in counts:
        print(w, counts[w])
```

运行：

```powershell
jadeer run main.jde
```

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

讲解：

- `Dictionary[String, int]` 是字典类型：键是 `String`，值（次数）是 `int`。`{}` 是空字典字面量，由左边的声明类型确定键和值的类型。
- `counts.get(w, 0)`：键 `w` 存在时返回它的值，不存在时返回第二个参数 `0`。把它加 1 再赋回 `counts[w]`。**第一次遇到的词因此得到 0 + 1 = 1**，之后每次加 1。这是「计数」最常用的写法。
- `counts[w] = ...` 做赋值：键不存在就插入，存在就更新。字典保持**插入顺序**——某个词第一次出现时被插入，之后更新它的值不会改变位置。所以 `the` 即使出现三次也排在最前面。
- `for w in counts:` 遍历字典时，每轮得到的是**键**（不是键值对）。用 `counts[w]` 取回对应的值，再和键一起打印。

另一种等价写法是先用 `in` 判断，再分别处理：

```jadeer
if w in counts:
    counts[w] += 1
else:
    counts[w] = 1
```

这段只是对照理解，不需要改动上面的程序。现在用它来理解为什么 `get` 更简洁。

:::warning 不能直接对缺失的键做复合赋值
如果 `w` 还不在 `counts` 里，`counts[w] += 1` 会先读取旧值，而读取不存在的键是运行时错误：终端显示 `jadeer-vm: runtime error not-found at main:0`，退出码为 5。请先用 `get(w, 0) + 1` 或 `in` 判断。`counts[w]` 读取不存在的键同样会报 `not-found`。

字典的键必须可哈希；`String` 可以作键，这正是这里用词作键的原因。
:::

**检查点**：应有 7 行输出，第一行是 `the 3`，其余 6 行都是计数 1，顺序与词在 `sample.txt` 中首次出现的顺序一致。

## 第五步：从命令行接收文件名

**目标**：不再把 `"sample.txt"` 写死在代码里，而是从程序参数中取文件名。

把 `main.jde` 整体替换为：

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

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordcount <文件> [最少次数]")
        return
    var text: String = read_text(argv[0])
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    for w in counts:
        print(w, counts[w])
```

在 `wordcount` 目录运行，先给文件名：

```powershell
jadeer run main.jde -- sample.txt
```

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

再试试不给任何参数：

```powershell
jadeer run main.jde
```

```text
用法：wordcount <文件> [最少次数]
```

讲解：

- `from std.env import args` 导入 `args`。调用 `args()` 得到 `Array[String]`：**`--` 之后的程序参数**，按原样排列，不包含程序名或 `jadeer` 自己的选项。`argv[0]` 是你写的第一个程序参数，这里是 `"sample.txt"`。
- `if len(argv) == 0:` 在取 `argv[0]` 之前先检查数组是否为空；否则下标 0 会越界。空参数时打印用法并 `return`。
- `main` 声明为 `-> void`，所以这里可以直接写 `return` 提前结束；不写 `return` 也会在执行完函数体后返回。
- **`--` 不能省**：`jadeer run main.jde -- sample.txt` 中，`--` 之前是给 `jadeer` 的；`--` 之后才原样交给程序。如果写成 `jadeer run main.jde sample.txt`，`jadeer` 会把 `sample.txt` 当成多余的入口文件而报用法错误（退出码 2）。

:::note 路径里有空格怎么办
在 PowerShell 里用引号包住参数，例如 `jadeer run main.jde -- "my notes.txt"`；程序里的 `argv[0]` 会得到完整的 `my notes.txt`。如果文件不在 `wordcount` 目录，就写相对路径或绝对路径；路径都相对**当前工作目录**解析。
:::

**检查点**：带 `-- sample.txt` 应得到 7 行词频；不带参数应只打印用法。再试着传一个不存在的文件名，应看到 `HostNotFound`，先确认文件名。

## 第六步：按最少次数筛选

**目标**：接受第二个可选参数「最少出现次数」，只输出次数不低于它的词。

把 `main.jde` 整体替换为：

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

func show_counts(counts: Dictionary[String, int], minimum: int) -> void:
    for w in counts:
        if counts[w] >= minimum:
            print(w, counts[w])

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordcount <文件> [最少次数]")
        return
    var text: String = read_text(argv[0])
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    var minimum: int = 1
    if len(argv) >= 2:
        minimum = int(argv[1])
    show_counts(counts, minimum)
```

默认（阈值 1）：

```powershell
jadeer run main.jde -- sample.txt
```

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

只要出现至少 2 次的词：

```powershell
jadeer run main.jde -- sample.txt 2
```

```text
the 3
```

不给参数仍然打印用法：

```powershell
jadeer run main.jde
```

```text
用法：wordcount <文件> [最少次数]
```

讲解：

- `var minimum: int = 1` 先给默认值 1；只有当 `len(argv) >= 2` 时才读取 `argv[1]`，所以不会在下标 1 上越界。
- **`int(argv[1])` 把字符串转成整数**。`int` 是当前版本内置的转换函数：`int("2")` 得到 `2`，也接受带正负号或两端 ASCII 空白的十进制文本，例如 `int("-3")`、`int(" 42 ")`。空串、带小数点的 `"2.5"`、`"0x10"` 或非数字字符都会失败（见下一节）。不需要自己手写 `parse_int` / `digit_value`；直接调用 `int` 即可。
- `show_counts(counts, minimum)` 把「筛选并打印」封装成函数。`minimum` 是 `int` 参数，调用时把值传进去；函数里的 `counts[w] >= minimum` 只打印达到阈值的词。
- 第二个参数是「最少次数」：2 表示至少出现 2 次。阈值大于所有计数时程序什么也不打印，这是正常的结果。

:::warning 非数字的阈值
`jadeer run main.jde -- sample.txt abc` 会走到 `int("abc")`，抛出宿主异常 `HostBadArg`；未捕获时程序以 `Uncaught HostBadArg: conv.int: bad-arg` 终止（退出码 1）。它可被 `except HostBadArg` / `except HostError` 捕获；想让程序友好地提示，也可以先检查字符串里的字符（见练习）。
:::

**检查点**：`-- sample.txt 2` 只输出 `the 3`；`-- sample.txt` 输出全部 7 行；无参数只输出用法。

## 完整程序

把上面的内容合并在一起，就是最终的 `wordcount/main.jde`：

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

func show_counts(counts: Dictionary[String, int], minimum: int) -> void:
    for w in counts:
        if counts[w] >= minimum:
            print(w, counts[w])

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordcount <文件> [最少次数]")
        return
    var text: String = read_text(argv[0])
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    var minimum: int = 1
    if len(argv) >= 2:
        minimum = int(argv[1])
    show_counts(counts, minimum)
```

下面几条命令仍然在 `wordcount` 目录执行。先检查语法与类型，再编译成一个镜像文件：

```powershell
jadeer check main.jde
```

```text
jadeer: check ok: main.jde
```

```powershell
jadeer build main.jde -o app.jbc
```

```text
jadeer: built app.jbc
```

`jadeer check` 只做编译（一直做到生成字节码），成功时退出码为 0，不会写出 `.jbc`；`jadeer build` 才会生成 `app.jbc` 这个可分发的镜像。`jadeer run` 每次编译到一个临时的私有镜像后运行，不会在你的目录里留下 `app.jbc`——所以平时用 `jadeer run`，要交付镜像时才用 `jadeer build`。本教程后面继续用 `jadeer run`：

```powershell
jadeer run main.jde -- sample.txt 2
```

```text
the 3
```

```powershell
jadeer run main.jde -- sample.txt
```

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

```powershell
jadeer run main.jde
```

```text
用法：wordcount <文件> [最少次数]
```

**检查点**：三条运行命令的输出应与上面逐字一致。若 `jadeer check` 给出错误，先按上一节的诊断码定位。

## 语言基础补充：变量、常量与循环

前面的程序已经用到了不少语法。这一节用一个单独的小程序把它们集中复习一遍。**它不是 `wordcount` 的一部分**：在 `wordcount` 目录里新建 `syntax.jde`，把下面的代码放进去，它和 `main.jde` 互不影响。

```jadeer title="syntax.jde"
# 注释：从井号到行尾，编译器不会执行它。
# 这一份是语法速览，和最终的词频程序分开；在 wordcount 目录里另存为 syntax.jde。

const LIMIT: int = 3

func classify(n: int) -> String:
    if n < 0:
        return "negative"
    elif n == 0:
        return "zero"
    else:
        return "positive"

func main() -> void:
    # while、continue、break：计算不算 2、也不走到 5 的和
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

    # if / elif / else 与函数返回值
    print(classify(-1), classify(0), classify(5))

    # 算术：/ 得到 float，// 才是整数除法
    print("arith", 7 + 3, 7 - 3, 7 * 3, 7 / 2, 7 // 2, 7 % 2, 2 ** 8)

    # 比较、逻辑与成员测试
    print("cmp", 1 < 2, 2 <= 2, 3 > 4, 3 >= 3, 5 == 5, 3 != 4)
    print("logic", true and false, true or false, not true, 3 < 5 and 5 >= 5)
    print("in", 2 in [1, 2, 3], 9 not in [1, 2, 3], "Jad" in "Jadeer")

    # 复合赋值
    var count: int = 1
    count += 5
    count *= 2
    count -= 2
    print("count", count)

    # pass：这里无事可做，但又需要一个语句体
    if LIMIT > 0:
        pass

    # String 的下标从 0 开始，len 给出字符个数
    var title: String = "Jadeer"
    print("text", title[0], title[5], len(title))

    # range(n) 立刻给出 Array[int]；Range(...) 是惰性的整数区间
    for n in range(3):
        print("range", n)
    for n in Range(1, 6, 2):
        print("Range", n)
```

运行：

```powershell
jadeer run syntax.jde
```

```text
sum 8
negative zero positive
arith 10 4 21 3.5 3 1 256
cmp true true false true true true
logic false true false true
in true true true
count 10
text J r 6
range 0
range 1
range 2
Range 1
Range 3
Range 5
```

把这份输出对照着看：

- **变量与常量**：`var i: int = 0` 声明可重新赋值的变量，`i += 1` 是 `i = i + 1` 的简写。`const LIMIT: int = 3` 声明常量，之后不能再赋值（会得到 `AssignToConstant`）。Jadeer 的 `var`、`const` 可以省略类型标注，由初始值推断：`var x = 1` 推断为 `int`，`const LIMIT = 3` 也是；但类型一旦确定，再赋另一种类型的值就会报 `TypeMismatch`。有两种情况不能省类型标注：既没有类型也没有初始值的 `var x`（`MissingType`），以及空字面量 `var xs = []`（`ArrayElementTypeUnresolved`）或 `var d = {}`（`EmptyContainerTypeUnresolved`）。`var x = null` 虽然能通过检查，但之后给它赋 `int` 会是 `TypeMismatch`；需要可空整数时请写 `var x: int? = null`。本教程的示例统一写明类型，方便阅读。常量也可以是表达式，但必须在编译期能算出来。`const` 不能用来声明 `Array`、`Dictionary`、`Set` 这类可变容器；只含标量的 `Tuple` 可以。变量可以先声明、之后赋值，但在读取之前必须已经赋过值。可运行的推断示例 `infer.jde` 与每个诊断码的完整反例见[教程 2](/docs/tutorial-collections-and-null-safety/) 的 T2-1「类型推断：什么时候可以省略标注」与 T2-10「类型标注与推断」。
- **基本类型**：`int` 是整数（大小不受限制），`float` 是 64 位浮点数，`bool` 是 `true` / `false`，`String` 是 Unicode 文本，`void` 只用于表示函数不返回值。给变量赋值时不会自动做 `int` ↔ `float` 的转换（`var f: float = 1` 无法通过编译，需写 `1.0` 或 `float(1)`）；但算术和比较可以混用 `int` 与 `float`，结果提升为 `float`：`1 + 2.0` 得到 `3.0`。`/` 总得到 `float`（`7 / 2` 是 `3.5`）；`//` 在两边都是 `int` 时得到 `int`（`7 // 2` 是 `3`），遇到 `float` 则得到 `float`（`7 // 2.0` 是 `3.0`）。`**` 是乘方。
- **比较与逻辑**：`<`、`<=`、`>`、`>=`、`==`、`!=` 得到 `bool`。`and`、`or` 会**短路**：左边已经能决定结果时，右边不会求值。`if`、`while` 后面的条件必须是 `bool`，Jadeer 不会把 `1` 或非空字符串当成真。
- **`in` / `not in`**：判断成员是否存在。字符串、数组、字典（键）、集合、元组都支持；`"Jad" in "Jadeer"` 为 `true`。
- **复合赋值**：`+=`、`-=`、`*=` 等把「读旧值、运算、写回」合成一步；也可以用在数组元素、字典元素和字段上。
- **`if` / `elif` / `else`**：条件不成立时依次检查下一个 `elif`，最后走 `else`。`classify(-1)`、`classify(0)`、`classify(5)` 分别返回 `negative`、`zero`、`positive`。
- **`while`、`break`、`continue`**：`while i < 6:` 在条件为真时反复执行循环体；`continue` 跳过本轮剩余部分，`break` 立即结束整个循环。例子中 `i` 到 2 时跳过累加，到 5 时直接退出，所以 `total` 是 1 + 3 + 4 = 8。
- **`pass`**：空语句。有些块在语法上不能为空，但眼下又不想做任何事，就写 `pass` 占位。
- **下标与 `len`**：`"Jadeer"` 的下标是 0 到 5，`title[0]` 是 `J`，`title[5]` 是 `r`，`len(title)` 是 6。下标越界不会返回特殊值，而是运行期错误（数组和字符串都是如此）。
- **`range` 与 `Range`**：小写 `range(n)` 是内建函数，立刻生成 `Array[int]`（`range(3)` 是 `[0, 1, 2]`；`range(2, 5)` 是 `[2, 3, 4]`）；大写 `Range(...)` 是惰性的整数区间类型，可以带步长，`Range(1, 6, 2)` 依次给出 `1`、`3`、`5`。两者都可以用 `for` 遍历，下一篇会在容器里详细比较。

**检查点**：`jadeer run syntax.jde` 应得到上面的 14 行输出。若看到缩进相关错误，确认 `while`、`if`、`for` 的下一行都正确缩进，并且同一块的空格数一致。

## 常见错误与诊断

程序不按预期工作时，先让 `jadeer check` 只做编译、不运行：

```powershell
jadeer check main.jde
```

成功时输出 `jadeer: check ok: main.jde`、退出码 0。失败时会打印 `<文件>:<行>:<列>: error[<阶段>:<诊断码>]: <说明>`，并以退出码 4 结束。例如把 `add(1)` 传给需要两个参数的函数，会看到：

```text
add1.jde:5:11: error[sema:CallArgumentCount]: call argument count or keyword binding does not match the signature
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

（终端里的文件前缀实际是磁盘上的完整路径；上面为了易读只写成文件名。行号、诊断码与消息是本机实测的。）

`--json` 会输出一行机器可读的 JSON。`code` 字段是稳定的诊断码，适合用作检索关键词；`message` 的文字、行列号可能随版本调整。可以用 PowerShell 把诊断码取出来：

```powershell
$doc = jadeer check add1.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics[0].code
```

```text
False
CallArgumentCount
```

下面这张表按「症状 → 原因 → 修复 → 诊断或退出码」列出本篇最常遇到的问题。再往后是几个可以亲手复现的完整最小文件。

| 症状 | 原因 | 修复 | 诊断或退出码 |
|---|---|---|---|
| 运行时出现 `Uncaught HostNotFound: fs.read_text: not-found` | 文件不存在，或当前目录不是 `wordcount`，相对路径找不到文件 | 在 `wordcount` 目录运行，或把 `sample.txt` 放到 `read_text` 路径解析到的地方 | 宿主异常（可 `except HostNotFound` / `HostError`），未捕获退出码 1 |
| 结果里多出一个带不可见字符的词，`the` 的计数变成 2 | `sample.txt` 带 UTF-8 BOM；`read_text` 不剥离 BOM | 用 `[IO.File]::WriteAllText(..., [Text.UTF8Encoding]::new($false))` 写无 BOM 文件 | 没有报错，输出却不对 |
| 运行时出现 `jadeer-vm: runtime error not-found at main:0` | 对不存在的字典键读取，或写了 `counts[w] += 1` 但 `w` 不在字典中 | 用 `counts.get(w, 0) + 1`，或先用 `in` 判断 | 虚拟机运行错误，退出码 5 |
| `CallArgumentCount` | 调用函数时实参个数不对；给只接受位置参数的内建函数写了关键字，例如 `int(text = "2")` | 按函数签名补齐或去掉实参；内建函数只按位置传参 | 编译错误，退出码 4 |
| `CallArgumentType` | 实参类型与形参类型不符，例如把 `"2"` 传给 `int` 形参 | 把值转成需要的类型再传，例如先 `int("2")` 再传给 `int` 形参 | 编译错误，退出码 4 |
| `UnknownKeywordArgument` | 关键字实参的名字不是该函数的参数名，例如 `print("x", sep = ",")` | 去掉关键字；`print`、`int` 等内建函数不接受关键字实参，多个值用位置参数传入 | 编译错误，退出码 4 |
| `Uncaught HostBadArg: conv.int: bad-arg` | `int(...)` 的文本不是十进制整数，例如 `int("abc")` | 先检查输入字符串再转换（见练习），或用 `except HostBadArg` / `except HostError` 捕获 | 宿主异常（可 `except HostError`），未捕获退出码 1 |
| `jadeer: usage error: unexpected argument 'sample.txt': only one entry file may be given` | 运行程序时忘了写 `--` | 写成 `jadeer run main.jde -- sample.txt` | 用法错误，退出码 2 |

### 复现例子 1：参数个数不对

```jadeer title="add1.jde"
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(add(1))
```

```powershell
jadeer check add1.jde
```

```text
add1.jde:5:11: error[sema:CallArgumentCount]: call argument count or keyword binding does not match the signature
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

`add` 需要两个 `int`，这里只给了一个。补成 `add(1, 2)`，或者只给需要的一个实参，都能通过。注意这里 `jadeer check` 的退出码是 4——**编译失败要用 `jadeer check` 或 `jadeer build` 的退出码判断**；直接调用底层的 `jadeer-vm` 运行编译器镜像时，编译诊断通常仍让它以 0 退出，所以要看输出中的 `ok` / 是否写出镜像。

### 复现例子 2：实参类型不对

```jadeer title="twice.jde"
func twice(n: int) -> int:
    return n * 2

func main() -> void:
    print(twice("2"))
```

```powershell
jadeer check twice.jde
```

```text
twice.jde:5:17: error[sema:CallArgumentType]: argument 1 has type String but the parameter expects int
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

`"2"` 是 `String`，不会自动变成 `int`。需要整数就写整数 `twice(2)`；如果手里是文本，先明确转换 `twice(int("2"))`。

### 复现例子 3：给内建函数写关键字

```jadeer title="kw.jde"
func main() -> void:
    print("x", sep = ",")
```

```powershell
jadeer check kw.jde
```

```text
kw.jde:2:16: error[sema:UnknownKeywordArgument]: unknown keyword argument 'sep'
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

`print` 没有名为 `sep` 的参数。另外，`int(text = "2")` 的实测诊断码是 `CallArgumentCount`（`int` 只接受一个位置实参），不是 `UnknownKeywordArgument`；两类错误的共同点是：**内建函数与标准库函数只接受位置实参**。

### 复现例子 4：非法的整数文本

```jadeer title="conv.jde"
func main() -> void:
    var minimum: int = int("abc")
    print(minimum)
```

```powershell
jadeer run conv.jde
```

```text
Uncaught HostBadArg: conv.int: bad-arg
  at main:2
```

退出码为 1。`int` 的失败来自宿主异常 `HostBadArg`，不是 `raise` 抛出的语言异常，但可被 `except HostBadArg` / `except HostError` 捕获（`except ValueError` 接不住）；写命令行工具时，要么在调用前校验字符串，要么捕获后给出提示，或者让程序明确地失败。

### 复现例子 5：对缺失的字典键做 `+=`

```jadeer title="lookup.jde"
func main() -> void:
    var counts: Dictionary[String, int] = {}
    counts["the"] += 1
    print(counts["the"])
```

```powershell
jadeer run lookup.jde
```

```text
jadeer-vm: runtime error not-found at main:0
```

退出码为 5，这是虚拟机运行错误。改用 `counts["the"] = counts.get("the", 0) + 1` 就能正常计数。

### 复现例子 6：BOM 导致首词分裂

用带 BOM 的方式写一份相同的文本，再用最终程序跑它：

```powershell
Set-Content -Path sample-bom.txt -Encoding utf8 -Value "the quick brown fox`nthe lazy dog`nthe end"
jadeer run main.jde -- sample-bom.txt
```

```text
﻿the 1
quick 1
brown 1
fox 1
the 2
lazy 1
dog 1
end 1
```

第一行开头那个看不见的字符就是 BOM（U+FEFF），它和紧随其后的 `the` 连在一起，成了另一个键；真正的 `the` 只有 2 次。文件能读、程序也没报错，所以这类问题要盯住输出。回到无 BOM 的 `sample.txt`，结果就恢复成 7 行。

### 复现例子 7：忘了写 `--`

```powershell
jadeer run main.jde sample.txt
```

```text
jadeer: usage error: unexpected argument 'sample.txt': only one entry file may be given
Try 'jadeer --help' for more information.
```

退出码为 2。`jadeer` 把 `sample.txt` 当成了另一个入口文件。记住：**程序自己的参数必须放在 `--` 之后。**

## 小结与练习

这一篇的程序是一条清楚的数据流水线：**读文件（`read_text`）→ 切词（`split` + `trim` + 过滤空段）→ 计数（`Dictionary` + `get`）→ 取参数（`args`）→ 筛阈值（`int` + `show_counts`）**。贯穿其中的语法是：用 `func` 把每一小步做成有类型的函数，用 `var` / `const` 与基本类型表达数据，用 `for`、`if`、`continue`、`return` 控制流程，用 `Array` 收集中间结果、用 `Dictionary` 保存映射。遇到错误时，先用 `jadeer check` 找编译期的诊断码，再区分宿主异常（退出码 1）与虚拟机运行错误（退出码 5）。

下面的练习都在这个 `wordcount` 项目上改。每题只给了目标与验收方式，没有给出需要照抄的代码；做不出来时，可以回头查对应小节和参考页。

1. **忽略大小写**：在计数之前把每个词转成小写。提示：`String.to_lower` 只转换 ASCII 字母。验收：把 `sample.txt` 中的某个 `the` 改成 `The` 后，`The` 与 `the` 会合并为同一个词，计数之和等于原来 `the` 的次数；`"É"` 这样带重音的字符保持不变。
2. **去掉句读**：如果词尾有 `.`、`,`、`!`、`?`，统计前把它去掉。验收：`fox,` 与 `fox` 会被算作同一个词；`sample.txt` 的原有结果不变。
3. **停用词过滤**（选做，会用到下一篇的 `Set`）：在计数前跳过 `the`、`a`、`an` 等常见虚词。提示：`var stop: Set[String] = {"the", "a", "an"}`，用 `in` 判断。验收：输出中不再出现被过滤的词，其余词的计数不变。
4. **按出现次数排序**：输出时先按次数从多到少、次数相同再按字母顺序排。提示：下一篇会讲 `Array.sort`，但 `sort` 没有自定义比较函数；可以先把键数组排序，再用循环找出次数最高的词，或者自己写一个两层循环的选择排序。验收：`sample.txt` 的最大次数 3 对应 `the`，它排在第一行。
5. **支持多个文件**：把 `--` 后面的所有参数都当成文件名，依次统计。验收：`jadeer run main.jde -- a.txt b.txt` 能同时处理两个文件，并把计数相加后再输出。
6. **校验阈值**：在调用 `int(argv[1])` 之前检查它是不是非空的十进制数字串；不是就打印 `用法：wordcount <文件> [最少次数]` 并返回，而不是让 `HostBadArg` 终止程序。验收：`jadeer run main.jde -- sample.txt abc` 不再崩溃，退出码为 0。
7. **统一用法文案**：检查所有打印用法的地方，确保都是 `用法：wordcount <文件> [最少次数]`，与本节测试的输出一致。

## 下一步

你现在已经会创建项目、读写文件、取命令行参数、用数组与字典组织数据，以及用函数拆分步骤。下一篇[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/) 会在这个词频程序的基础上做出 `wordreport`：加入总数与唯一词数、按字母顺序输出、用可空类型做「查找不存在的词」的结果，并系统补齐 `String`、`Array`、`Dictionary`、`Set`、`Tuple`、`Range` 的方法。

想先查更多细节，可以看：

- [基础语法](/docs/syntax-basics/)：缩进、变量、运算符、控制流与函数。
- [类型与容器](/docs/types-collections/)：本篇用到的 `String`、`Array`、`Dictionary` 的完整方法。
- [标准库](/docs/stdlib/)：`std.fs` 与 `std.env` 的全部函数。
- [文档总览](/docs/)：全部文档与教程的入口。
