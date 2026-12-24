---
title: 教程：词频统计
navTitle: 教程：词频统计
description: 一步一步写出一个读取文本文件并统计每个词出现次数的程序。
section: 入门
order: 3
navKey: docs
updated: 2026-12-21
---

在这个教程里，我们会写一个实用的小工具：读取一个文本文件，统计其中每个词出现的次数，并把结果打印出来。

你会用到函数、循环、条件、数组与字典。整个过程分为五步，每一步都可以单独运行。

## 目标

给定这样一个文件：

```text title="sample.txt"
the quick brown fox
the lazy dog
the end
```

程序应该输出：

```text
the 3
quick 1
brown 1
fox 1
lazy 1
dog 1
end 1
```

## 准备

先按[快速开始](/docs/getting-started/)构建好工具链，然后新建一个目录存放项目：

```powershell
New-Item -ItemType Directory wordcount
New-Item -ItemType Directory wordcount\src
```

在本教程中，`main.jde` 放在 `wordcount\src` 目录下。为简单起见，下面每一步都只展示 `main.jde` 的内容。

## 第一步：读取文件

先让程序读出一个文本文件并原样打印。

```jadeer title="main.jde"
from std.fs import read_text

func main() -> void:
    var text: String = read_text("sample.txt")
    print(text)
```

编译并运行之前，先在当前目录准备好 `sample.txt`：

```powershell
Set-Content -Encoding utf8 sample.txt "the quick brown fox`nthe lazy dog`nthe end"
```

编译：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\wordcount\src\main.jde --emit-jbc .\wordcount\app.jbc
.\build\Release\jadeer-vm.exe .\wordcount\app.jbc
```

```text
the quick brown fox
the lazy dog
the end
```

:::note 文件在哪里
`read_text` 的路径相对于**运行程序时所在的目录**。上面的命令在仓库根目录执行，所以 `sample.txt` 也应该放在那里。
:::

## 第二步：把文本切分成词

Jadeer 已提供 `String.split` 等常用方法（2026-12-24）；本教程仍手写一个 `split_words` 作为教学示例：逐个字符扫描，遇到空格或换行就把之前累积的字符当作一个词。

```jadeer title="main.jde"
from std.fs import read_text

func split_words(text: String) -> Array[String]:
    var words: Array[String] = []
    var current: String = ""

    var i: int = 0
    while i < len(text):
        var ch: String = text[i]
        if ch == " " or ch == "\n":
            if len(current) > 0:
                words.append(current)
                current = ""
        else:
            current = current + ch
        i += 1

    if len(current) > 0:
        words.append(current)

    return words

func main() -> void:
    var text: String = read_text("sample.txt")
    var words: Array[String] = split_words(text)
    print(len(words))
    for w in words:
        print(w)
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
end
```

这段代码里有几点值得注意：

- `while` 循环用下标 `i` 逐个访问字符，`text[i]` 返回第 `i` 个字符。
- `or` 用来判断是不是分隔符。
- **循环结束后还要再检查一次** `current`，因为最后一个词后面没有分隔符。

## 第三步：统计每个词

现在用字典来计数。字典的键是词，值是出现的次数。

```jadeer title="main.jde"
func count_words(words: Array[String]) -> Dictionary[String, int]:
    var counts: Dictionary[String, int] = {}

    for w in words:
        if w in counts:
            counts[w] += 1
        else:
            counts[w] = 1

    return counts
```

这里的关键是先判断词是否已经在字典里：

- 如果在，就把计数加一。
- 如果不在，就把它设为一。

:::warning 不能直接对缺失的键做加法
`counts[w] += 1` 在 `w` 还不存在时会失败，因为它需要先读出旧值。所以上面必须先用 `in` 判断。另一种等价写法是用 `get` 提供默认值：

```jadeer
for w in words:
    counts[w] = counts.get(w, 0) + 1
```
:::

把这一步加入 `main`：

```jadeer title="main.jde"
from std.fs import read_text

func split_words(text: String) -> Array[String]:
    var words: Array[String] = []
    var current: String = ""

    var i: int = 0
    while i < len(text):
        var ch: String = text[i]
        if ch == " " or ch == "\n":
            if len(current) > 0:
                words.append(current)
                current = ""
        else:
            current = current + ch
        i += 1

    if len(current) > 0:
        words.append(current)

    return words

func count_words(words: Array[String]) -> Dictionary[String, int]:
    var counts: Dictionary[String, int] = {}
    for w in words:
        if w in counts:
            counts[w] += 1
        else:
            counts[w] = 1
    return counts

func main() -> void:
    var text: String = read_text("sample.txt")
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)

    for w in counts:
        print(w, counts[w])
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

输出正是我们想要的结果。字典保持了词**第一次出现**的顺序。

## 第四步：从命令行读取文件名

把文件名写死在程序里不够灵活。改用 `std.env.args()` 从命令行读取：

```jadeer title="main.jde"
from std.env import args
from std.fs import read_text

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("用法：wordcount <文件>")
        return

    var text: String = read_text(argv[0])
    var words: Array[String] = split_words(text)
    var counts: Dictionary[String, int] = count_words(words)

    for w in counts:
        print(w, counts[w])
```

参数写在 `--` 之后：

```powershell
.\build\Release\jadeer-vm.exe .\wordcount\app.jbc -- sample.txt
```

不传参数时会显示用法：

```powershell
.\build\Release\jadeer-vm.exe .\wordcount\app.jbc
```

```text
用法：wordcount <文件>
```

:::note 提前返回
`main` 声明为 `-> void`，所以在 `if` 里可以直接写 `return` 来结束程序。
:::

## 第五步：只显示出现多次的词

最后加一个功能：通过第二个参数指定一个阈值，只显示出现次数不少于它的词。

```jadeer title="main.jde"
func show_counts(counts: Dictionary[String, int], minimum: int) -> void:
    for w in counts:
        if counts[w] >= minimum:
            print(w, counts[w])
```

在 `main` 中，如果有第二个参数就用它，否则默认为 1：

```jadeer
var minimum: int = 1
if len(argv) >= 2:
    minimum = parse_int(argv[1])
show_counts(counts, minimum)
```

这里需要一个把字符串转换成整数的函数。Jadeer 目前没有内置的转换函数，我们自己写一个：

```jadeer title="main.jde"
func parse_int(text: String) -> int:
    var result: int = 0
    for i in range(len(text)):
        var ch: String = text[i]
        var digit: int = digit_value(ch)
        result = result * 10 + digit
    return result

func digit_value(ch: String) -> int:
    if ch == "0":
        return 0
    elif ch == "1":
        return 1
    elif ch == "2":
        return 2
    elif ch == "3":
        return 3
    elif ch == "4":
        return 4
    elif ch == "5":
        return 5
    elif ch == "6":
        return 6
    elif ch == "7":
        return 7
    elif ch == "8":
        return 8
    else:
        return 9
```

`range(len(text))` 生成从 0 到 `len(text) - 1` 的整数数组，正好用来逐个访问字符。

现在可以这样运行：

```powershell
.\build\Release\jadeer-vm.exe .\wordcount\app.jbc -- sample.txt 2
```

```text
the 3
```

只有 `the` 出现了 3 次，达到了阈值 2。

## 完整程序

把上面的部分合在一起：

```jadeer title="wordcount/src/main.jde"
from std.env import args
from std.fs import read_text

func split_words(text: String) -> Array[String]:
    var words: Array[String] = []
    var current: String = ""

    var i: int = 0
    while i < len(text):
        var ch: String = text[i]
        if ch == " " or ch == "\n":
            if len(current) > 0:
                words.append(current)
                current = ""
        else:
            current = current + ch
        i += 1

    if len(current) > 0:
        words.append(current)

    return words

func count_words(words: Array[String]) -> Dictionary[String, int]:
    var counts: Dictionary[String, int] = {}
    for w in words:
        if w in counts:
            counts[w] += 1
        else:
            counts[w] = 1
    return counts

func digit_value(ch: String) -> int:
    if ch == "0":
        return 0
    elif ch == "1":
        return 1
    elif ch == "2":
        return 2
    elif ch == "3":
        return 3
    elif ch == "4":
        return 4
    elif ch == "5":
        return 5
    elif ch == "6":
        return 6
    elif ch == "7":
        return 7
    elif ch == "8":
        return 8
    else:
        return 9

func parse_int(text: String) -> int:
    var result: int = 0
    for i in range(len(text)):
        result = result * 10 + digit_value(text[i])
    return result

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
        minimum = parse_int(argv[1])

    show_counts(counts, minimum)
```

编译：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\wordcount\src\main.jde --emit-jbc .\wordcount\app.jbc
```

运行：

```powershell
.\build\Release\jadeer-vm.exe .\wordcount\app.jbc -- sample.txt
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

## 接下来

这个程序还可以继续改进，不妨动手试试：

- 忽略标点符号。
- 按出现次数从多到少排序。
- 支持制表符与回车作为分隔符。
- 把结果写入文件而不是打印。

相关的语言内容：

- [类型与容器](/docs/types-collections/)：字典与数组的完整用法。
- [函数与可空安全](/docs/functions-null-safety/)：把函数拆得更小。
- [标准库](/docs/stdlib/)：文件读写的更多选项。
