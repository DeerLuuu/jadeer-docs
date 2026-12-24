---
title: 标准库
description: Jadeer 内置的模块与函数：文件读写、命令行参数、字符串与数值工具、字节运算。
section: 语言指南
order: 11
updated: 2026-12-22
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

`print` 支持 `int`、`float`、`bool`、`String`、`null`（以及这些类型的可空形式），也支持 `Array`、`Tuple`、`Dictionary`、`Set` 及其任意嵌套。几个例子：

```jadeer
print(3.14)                    # 3.14
print([1, 2, 3])               # [1, 2, 3]
print(["a", "b"])              # ['a', 'b']
print((1, "x"))                # (1, 'x')
print({"a": 1, "b": 2})        # {'a': 1, 'b': 2}
print({1, 2, 3})               # {1, 2, 3}
var empty: Set[int] = {}
print(empty)                   # set()
var none: int? = null
print(none)                    # null
```

- 浮点数按 **最短往返** 十进制输出：`1.0`、`0.0`、`-0.0`、`inf`、`-inf`、`NaN`（`print(1.0e999)` 输出 `inf`）。
- 容器里的字符串用单引号并转义 `\`、`'`、换行、回车、制表符；其它字符原样输出。元组的单元素写作 `(7,)`，空元组 `()`。
- 字典与集合保持**插入顺序**；空集合输出 `set()`，空字典 `{}`。
- 不支持打印的值：enum、类实例、`Range`、`Task`（会产生编译错误）；`any` 与异常值自模式匹配批次起可打印，`Callable` 自 2026-12-24 闭包批次起可打印（`<function f>` / `<static method C.m>` / `<bound method C.m>` / `<closure main$lambda$N>`）。
- 可空的 `float?`、容器? 也支持：值为 `null` 时输出 `null`。

### 转换函数

四个预置转换函数各接受**一个位置实参**：

| 调用 | 接受的实参类型 | 结果 |
|---|---|---|
| `int(x)` | `int`、`bool`、`float`、`String` | `int`：`bool` → 0/1；`float` 向零截断（`int(2.9) == 2`，NaN/Inf 会运行期失败）；`String` 按十进制整数解析（两端 ASCII 空白、可选正负号，不允许小数/下划线/十六进制） |
| `float(x)` | `float`、`int`、`bool`、`String` | `float`：最近偶舍入；`String` 支持小数/科学记数法/`inf`/`nan`（大小写不敏感），溢出为 `±Inf` |
| `bool(x)` | `bool`、`int`、`float`、`String` | `bool`：`int` 非零、`float` 非 `0.0`（NaN 为 true）、`String` 非空为 true |
| `String(x)` | `String`、`int`、`bool`、`float` | `String`：`float` 的文本与 `print(float)` 完全相同 |

```jadeer
print(int("42"), int(3.9), int(true))        # 42 3 1
print(float("1.5"), float(2))                # 1.5 2.0
print(bool(0), bool("x"))                    # false true
print(String(12), String(1.5))               # 12 1.5
```

解析失败（例如 `int("abc")`、`float("1e")`）或 `int(NaN/Inf)` 是**运行期失败**：程序以未捕获的 `HostBadArg` 终止（退出码 1）。这类内建函数的失败不能用 `except ValueError` 接住，详见[异常处理](/docs/exceptions/#两种运行期失败)。`assert(false)` 抛出的 `AssertionError` 则是可捕获的例外。

### 数学函数

| 调用 | 实参 | 结果 |
|---|---|---|
| `abs(x)` | 1 个 `int` 或 `float` | 与实参同类型：`abs(-3) == 3`、`abs(-1.5) == 1.5`、`abs(-0.0)` 为 `0.0` |
| `min(a, b, ...)` | 至少 2 个，且**同为** `int` 或**同为** `float` | 最小值（同类型）；相等时取先出现者；按左折叠比较，不对 NaN 做特判 |
| `max(a, b, ...)` | 同上 | 最大值 |

不混合 `int`/`float`，也不接受容器或字符串（静态类型错误）。

### assert

```jadeer
assert(cond)             # cond: bool
assert(cond, msg)        # msg: String
```

条件为 `true` 时什么也不做；为 `false` 时立即以**未捕获的 `AssertionError`** 终止（退出码 1）：

```text
Uncaught AssertionError: assertion failed: one is not two
  at main:2
```

- 失败文本为 `assertion failed`（无 msg）或 `assertion failed: <msg>`（有 msg）。
- `msg` 只在条件为假时才求值（惰性）；条件只求值一次。
- 条件必须是 `bool`，消息必须是 `String`；否则编译错误（`assert condition must have type bool` 等）。
- `assert(false)` 之后的代码不可达，但断言本身不被当作返回语句（非 void 函数末尾的 `assert` 不能代替 `return`）。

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
