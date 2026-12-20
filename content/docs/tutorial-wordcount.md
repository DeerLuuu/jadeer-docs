---
title: 完整示例：词频统计 CLI
navTitle: 完整示例：词频 CLI
description: 把导入、容器、字符串、文件 I/O 与命令行参数串联成一个真正可运行的小工具。
section: 入门
order: 3
navKey: docs
updated: 2026-12-21
---

这一页用一个小而完整的 CLI 把前面零散的语言特性串起来：读取一个文本文件，按空格切分单词，统计出现次数，并按**首次出现的顺序**打印结果。

:::note 运行方式
本页示例依赖 Rust 参考实现的 Dictionary、String `split`/`trim` 与 `std.fs`/`std.env`。当前自举编译器尚未覆盖这些容器/String 方法，请使用 `jadeer run` 运行本教程。
:::

## 项目结构

在仓库根目录准备三个文件：

```text
wordcount/
├── main.jde
└── sample.txt
```

`sample.txt` 的内容：

```text title="wordcount/sample.txt"
go go jadeer
run go
```

## 完整代码

```jadeer title="wordcount/main.jde"
from std.env import args
from std.fs import read_text

func main() -> void:
    var argv: Array[String] = args()
    if len(argv) == 0:
        print("usage: jadeer run <root> -- <file>")
        return
    var text: String = read_text(argv[0])
    var counts: Dictionary[String, int] = {}
    for raw_line in text.split("\n"):
        var line: String = raw_line.trim()
        if line == "":
            continue
        for word in line.split(" "):
            var w: String = word.trim()
            if w == "":
                continue
            counts[w] = counts.get(w, 0) + 1
    for key in counts:
        print(key, counts[key])
```

## 运行

先检查再执行：

```powershell
.\runtime\target\debug\jadeer.exe check .\wordcount
.\runtime\target\debug\jadeer.exe run .\wordcount -- .\wordcount\sample.txt
```

实际输出：

```text
go 3
jadeer 1
run 1
```

`--` 之后的 `.\wordcount\sample.txt` 被传给程序自身，由 `args()` 读取；路径相对于当前工作目录。

## 逐段拆解

### 1. 导入标准库与读取参数

`from std.env import args` 让程序可以取得命令行参数；`from std.fs import read_text` 导入 UTF-8 文本读取函数。`args()` 的返回类型是 `Array[String]`，没有传入参数时程序打印用法并提前返回。

### 2. 用 Dictionary 保存计数

`Dictionary[String, int]` 要求键可哈希；`String` 是合法的键类型。字典保持插入顺序，因此后面遍历键时，输出顺序就是每个单词**第一次出现**的顺序。`counts.get(w, 0)` 在键不存在时返回默认值 `0`。

### 3. 按行、按空格切分

`text.split("\n")` 把文本切成行数组，`raw_line.trim()` 去掉首尾空白。`continue` 跳过空行与切分产生的空单词。这个例子只按单个空格切分；生产级实现还需要处理制表符与连续空格，这可以作为你的第一个练习。

### 4. 遍历并打印

对 `Dictionary` 使用 `for ... in` 会遍历**键**，所以 `counts[key]` 能取到对应计数。`print` 用单个空格分隔多个参数，并在末尾换行。

:::tip 为什么不用 `counts[w] += 1`
直接对缺失键自增会在读取阶段触发键不存在错误。`counts.get(w, 0) + 1` 明确给出缺失时的默认值，再写回字典，是这里更稳妥的写法。
:::

## 继续练习

- 把文件读取放进 `try / except OSError`，在文件不存在时打印更友好的错误信息。
- 把“仅按单个空格切分”改为按空白、标点切分，并保持首次出现顺序。
- 用 `match` 解析一个可选的 `--top N` 参数，只输出出现次数最多的前 N 个单词。

## 下一步

这个程序已经用到了导入、容器、字符串、循环、`continue`、I/O 与 CLI 参数。想理解每个规则背后的类型系统，请继续阅读[语言概览](/docs/language-overview/)与[类型与容器](/docs/types-collections/)。
