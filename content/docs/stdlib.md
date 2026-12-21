---
title: 标准库
description: Jadeer 内置的模块与函数：文件读写、命令行参数、字符串与数值工具、字节运算。
section: 语言指南
order: 9
updated: 2026-12-21
---

Jadeer 的标准库很小，只包含已经稳定验证过的功能。它们由运行时直接提供，不需要安装任何东西。

## 导入

用 `from ... import ...` 导入需要的函数：

```jadeer
from std.fs import read_text, write_text
from std.env import args
from std.text import utf8_bytes
from std.num import float_bits
from std.bytes import concat, fnv1a64
```

可以只用其中几行。也支持用 `as` 起别名：

```jadeer
from std.bytes import concat as join_bytes
```

:::note 导入的写法
标准库只支持 `from 模块 import 名称` 这一种写法。`import std.fs` 与 `from std.fs import *` 都无法使用。
:::

## 内置函数

以下函数不需要导入即可使用。

### print

输出一个或多个值，之间以空格分隔，末尾换行。

```jadeer
print("你好")
print("a", 1, true)
print()             # 输出一个空行
```

```text
你好
a 1 true

```

`print` 接受 `String`、`int` 与 `bool`，也接受这些类型的可空形式（例如 `int?`）。

:::warning print 不能直接输出 float 与容器
`print(3.14)`、`print([1, 2])` 无法编译。需要输出浮点数时，可以用 `float_bits` 查看它的位模式；需要输出容器时，请遍历后逐个输出元素。
:::

### len

返回数组、字典、集合、元组或字符串的长度：

```jadeer
print(len([1, 2, 3]))           # 3
print(len({"a": 1}))            # 1
print(len({1, 2, 2}))           # 2
print(len((1, 2, 3)))           # 3
print(len("你好, Jadeer"))       # 10
```

### range

生成一个从 `start` 到 `stop`（不含）的整数数组，步长为 1：

```jadeer
var xs: Array[int] = range(3)       # [0, 1, 2]
var ys: Array[int] = range(2, 5)    # [2, 3, 4]
```

`range` 常与 `for` 搭配使用：

```jadeer
for i in range(3):
    print(i)            # 0、1、2
```

## std.fs

读写文本文件与二进制文件。

| 函数 | 说明 |
|---|---|
| `read_text(path) -> String` | 读取整个文本文件 |
| `write_text(path, text)` | 写入文本文件 |
| `read_bytes(path) -> Array[int]` | 读取文件的原始字节，每项为 `0..255` |
| `write_bytes(path, data)` | 写入字节 |

```jadeer
from std.fs import read_text, write_text

func main() -> void:
    write_text("note.txt", "第一行\n第二行")
    var text: String = read_text("note.txt")
    print(len(text))
    print(text)
```

```text
7
第一行
第二行
```

- 文件不存在时，`write_text` 与 `write_bytes` 会创建它。
- 写入会覆盖原有内容，但**不会自动创建父目录**。
- `read_text` 要求文件内容是合法的 UTF-8 文本。

```jadeer
from std.fs import read_bytes, write_bytes

func main() -> void:
    write_bytes("data.bin", [65, 66, 67])
    var data: Array[int] = read_bytes("data.bin")
    print(len(data), data[0], data[2])
```

```text
3 65 67
```

:::note 路径是相对于工作目录的
文件路径相对于**运行程序时所在的目录**，而不是 `.jde` 文件所在的目录。
:::

## std.env

### args

返回启动程序时传入的命令行参数：

```jadeer
from std.env import args

func main() -> void:
    var argv: Array[String] = args()
    print(len(argv))
    for a in argv:
        print(a)
```

参数通过 `--` 传给程序：

```powershell
.\build\Release\jadeer-vm.exe .\app.jbc -- hello world
```

```text
2
hello
world
```

## std.text

### utf8_bytes

把字符串编码为 UTF-8 字节数组：

```jadeer
from std.text import utf8_bytes

func main() -> void:
    var data: Array[int] = utf8_bytes("A中")
    print(len(data), data[0], data[1], data[2], data[3])
```

```text
4 65 228 184 173
```

返回的长度是**字节数**，与 `len` 返回的字符数不同。

## std.num

### float_bits

返回一个浮点数的 64 位表示，按小端序排列为 8 个字节：

```jadeer
from std.num import float_bits

func main() -> void:
    var bits: Array[int] = float_bits(1.0)
    print(len(bits), bits[0], bits[7])
```

```text
8 0 63
```

## std.bytes

处理字节数组。

| 函数 | 说明 |
|---|---|
| `concat(parts) -> Array[int]` | 把多个字节数组按顺序拼接成一个新数组 |
| `fnv1a64(data) -> int` | 计算字节数组的 FNV-1a 64 位校验和 |

```jadeer
from std.bytes import concat, fnv1a64

func main() -> void:
    var a: Array[int] = [65, 66]
    var b: Array[int] = [67]
    var joined: Array[int] = concat([a, b])
    print(len(joined), joined[0], joined[2])
    print(fnv1a64(joined))
```

```text
3 65 67
18027876433081418475
```

- `concat` 返回一个**新数组**，不会修改传入的数组。
- `fnv1a64` 对相同的内容总是返回相同的结果，可以用来校验数据是否一致。
- 数组中的每个数都必须在 `0` 到 `255` 之间。

## 一个完整的例子

下面的程序统计一段文字中每个单词出现的次数，用到了字典、数组与标准库：

```jadeer title="word_count.jde"
from std.fs import read_text, write_text

func main() -> void:
    write_text("words.txt", "go run go")
    var text: String = read_text("words.txt")

    var counts: Dictionary[String, int] = {}
    var word: String = ""
    var words: Array[String] = []

    var i: int = 0
    while i < len(text):
        var ch: String = text[i]
        if ch == " ":
            if len(word) > 0:
                words.append(word)
                word = ""
        else:
            word = word + ch
        i += 1
    if len(word) > 0:
        words.append(word)

    for w in words:
        if w in counts:
            counts[w] += 1
        else:
            counts[w] = 1

    for w in counts:
        print(w, counts[w])
```

```text
go 2
run 1
```

## 下一步

- [类型与容器](/docs/types-collections/)：容器的完整用法。
- [工具与诊断](/docs/cli-diagnostics/)：`jadeer-vm` 与 `jadeer-jbc` 的全部选项。
