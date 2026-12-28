---
title: 标准库
description: Jadeer 的内置函数与标准库模块：print、转换、数学、assert、len、range，以及 std.fs、std.env、std.io、std.time、std.text、std.num、std.bytes、std.json、std.path、std.process、std.log、std.random 的签名、边界与示例。
section: 语言指南
order: 11
updated: 2026-12-27
---

Jadeer 的标准库由运行时直接提供，不需要安装包或配置依赖。可用的模块有 `std.fs`、`std.env`、`std.io`、`std.time`、`std.text`、`std.num`、`std.bytes`、`std.json`、`std.path`、`std.process`、`std.log` 与 `std.random`；`print`、转换、数学、`assert`、`len` 与 `range` 则是不用导入的内建。

想把这里的内容放进一个完整项目，见[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。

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
标准库只支持 `from std.<模块> import <名称>` 这一种写法（可带 `as` 别名）。`import std.fs` 会报 `UnsupportedSemanticFeature(StdNamespace)`；`from std.fs import *` 会报 `UnresolvedImportName`；导入模块不存在的名字同样报 `UnresolvedImportName`。
:::

:::warning 内建与标准库函数只接受位置实参
函数调用不能使用关键字实参，包括带默认值的 `mkdir(path, recursive=false)`。例如 `read_text(path = "x")` 会报 `UnknownKeywordArgument`。默认值只能通过省略尾部实参或传入位置实参表达。普通用户函数的关键字调用规则见[调用语法](/docs/call-syntax/)。
:::

## 错误约定

内建函数与标准库在运行期的失败通过宿主异常报告。这类失败不是 `raise` 抛出的语言异常，但当有 `except Host*`（或基类 `HostError`）处理器时**可以**被捕获：

| 类别 | 典型来源 |
|---|---|
| `HostBadArg` | 数值转换解析失败；非法的路径或环境变量名（空、超长、含 NUL、非法 UTF-8、环境名含 `=`） |
| `HostNotFound` | 文件、父目录不存在；`rename` 的源不存在；`list_dir` 的目标不是目录 |
| `HostIO` | 权限不足、`mkdir` 目标已存在（非递归时）、删除非空目录、重命名覆盖目录、跨卷重命名等 I/O 失败 |
| `HostInvalidUtf8` | `read_text`、`read_all`、`read_line` 读到非法 UTF-8，或环境变量值不是合法 UTF-8 |
| `HostRange` | 字符串放大操作或 stdin 超过 16 MiB、字节数组元素不在 `0..255`、`Array` 的 `pop`/`insert`/`pop_at` 位置越界、字符串下标越界或为负（`str.at`） |

可用 `except HostBadArg` 等具体类型或 `except HostError` 兜底捕获（`except Exception` / `except BaseException` 接不住它们）；未捕获时输出 `Uncaught Host<类别>: <来源>: <原因>`，进程以**退出码 1**终止；已经进入的 `finally` 仍会执行。`assert(false)` 抛出的 `AssertionError` 是普通语言异常（`Exception` 的后代），见下文 [assert](#assert)。两类运行期失败的完整对照见[异常处理](/docs/exceptions/#两种运行期失败)。

## 内置函数

以下函数不需要导入即可使用。

### print

`print(value, ...)` 输出一个或多个值，之间以一个空格分隔，末尾换行；`print()` 只输出一个空行。

```jadeer
print("你好")
print("a", 1, true)
print()             # 输出一个空行
```

```text
你好
a 1 true

```

`print` 支持的值：

- `int`、`float`、`bool`、`String` 及其可空形式（可空值为 `null` 时输出 `null`）。裸 `print(null)` 会报 `NullLiteralNotAllowed`：`null` 要先赋给可空类型变量再打印，例如 `var none: int? = null`。
- `Array`、`Tuple`、`Dictionary`、`Set` 及任意嵌套。容器里的字符串用单引号并转义 `\`、`'`、换行、回车、制表符；其它字符原样输出。单元素元组写作 `(7,)`，空元组 `()`；空集合输出 `set()`，空字典 `{}`。字典与集合保持插入顺序。
- `Range`：输出 `range(start, stop)`（步长为 1）或 `range(start, stop, step)`。
- `any`：按运行期实际值渲染，可以是数值、字符串、容器、`Range`、异常、`Callable` 或普通类实例（输出 `<类名>`）。
- 异常值：有消息时输出 `类名: 消息`（如 `ValueError: boom`），没有消息时只输出类名。
- `Callable`：`<function f>`、`<static method C.m>`、`<bound method C.m>`、`<closure main$lambda$0>` 等。

可空的容器、`Range?` 与 `Callable?` 同样支持：值为 `null` 时输出 `null`，否则按对应的非空类型输出。

浮点数按**最短往返**十进制输出：`1.0`、`0.0`、`-0.0`、`inf`、`-inf`、`NaN`。浮点字面量溢出同样得到无穷大，例如 `print(1.0e999)` 输出 `inf`。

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

```jadeer
func double(x: int) -> int:
    return x * 2

func main() -> void:
    print(Range(0, 3))             # range(0, 3)
    print(double)                  # <function double>
    print(ValueError.new("boom"))  # ValueError: boom
```

:::note 静态类型为枚举、接口或普通类实例的值不能直接 print
编译器会以 `EmitError` 拒绝（例如 `print(Color.Red)`、`print(Point.new())`）。把这样的值放进 `any` 后，`print` 会按运行期值渲染；普通类实例输出 `<类名>`。
:::

### 转换函数

四个预置转换函数各接受**恰好一个位置实参**（否则报 `CallArgumentCount`）；实参类型不在下表范围内时报 `CallArgumentType`。

| 调用 | 接受的实参类型 | 结果 |
|---|---|---|
| `int(x)` | `int`、`bool`、`float`、`String` | `int`：`bool` → 0/1；`float` 向零截断（`int(2.9) == 2`，NaN/Inf 运行期失败）；`String` 按十进制整数解析 |
| `float(x)` | `float`、`int`、`bool`、`String` | `float`：`int` 按最近偶舍入；`String` 支持小数、科学记数法、`inf`/`infinity`/`nan`（大小写不敏感）；溢出为 `±Inf` |
| `bool(x)` | `bool`、`int`、`float`、`String` | `bool`：`int` 非零为 `true`；`float` 非 `0.0` 为 `true`（`NaN` 为 `true`）；`String` 非空为 `true` |
| `String(x)` | `String`、`int`、`bool`、`float` | `String`：`float` 的文本与 `print(float)` 完全相同 |

```jadeer
print(int("42"), int(3.9), int(true))        # 42 3 1
print(float("1.5"), float(2))                # 1.5 2.0
print(bool(0), bool("x"))                    # false true
print(String(12), String(1.5))               # 12 1.5
```

- `int(String)`：先去掉两端 ASCII 空白，再接受可选的正负号与一个或多个十进制数字。不允许小数点、下划线或十六进制前缀，空串与只有空白的串会失败。整数没有位数限制，例如 `int("99999999999999999999999999999999")` 保留全部数字。
- `float(String)`：先去掉两端 ASCII 空白，再接受可选符号、十进制小数（`1.5`、`.5`、`5.` 均可）、`e`/`E` 科学记数法，以及大小写不敏感的 `inf`、`infinity`、`nan`。`float("1e999")` 得到 `inf`，`float("-1e999")` 得到 `-inf`，`float("1e-999")` 得到 `0.0`。
- `bool(String)` 不解析内容：`bool("false")`、`bool("0")` 都是 `true`，只有 `bool("")` 是 `false`。`bool(float("nan"))` 是 `true`。
- `String(float)` 不添加多余的数字：`String(-0.0)` 是 `"-0.0"`，`String(float("inf"))` 是 `"inf"`，`String(float("nan"))` 是 `"NaN"`。

解析失败（例如 `int("abc")`、`float("1e")`）或 `int(NaN/Inf)` 是**运行期失败**：未捕获时 stderr 输出 `Uncaught HostBadArg: conv.int: bad-arg`（或 `conv.float: bad-arg`），退出码 1。这类内建函数的失败不能用 `except ValueError` 接住，但可用 `except HostBadArg` / `except HostError` 捕获，详见[异常处理](/docs/exceptions/#两种运行期失败)。`assert(false)` 抛出的 `AssertionError` 则是普通可捕获异常。

### 数学函数

| 调用 | 实参 | 结果 |
|---|---|---|
| `abs(x)` | 1 个 `int` 或 `float` | 与实参同类型：`abs(-3) == 3`、`abs(-1.5) == 1.5`、`abs(-0.0)` 为 `0.0` |
| `min(a, b, ...)` | 至少 2 个，且**同为** `int` 或**同为** `float` | 最小值（同类型）；相等时取先出现者；按左折叠比较，不对 `NaN` 做特判 |
| `max(a, b, ...)` | 同上 | 最大值 |

不混合 `int` / `float`，也不接受容器或字符串（静态类型错误）。`abs` 的类型不符时报 `CallArgumentType`；参数个数不对时报 `CallArgumentCount`。例如 `min(1, 2.0)` 会报 `CallArgumentType: min expects arguments of the same type, found float`。

```jadeer
print(abs(-3), abs(-1.5))                 # 3 1.5
print(min(2, 1), max(2, 1))               # 1 2
print(min(1, 1), max(1.5, 2.5))           # 1 2.5
```

### assert

```jadeer
assert(cond)             # cond: bool
assert(cond, msg)        # msg: String
```

条件为 `true` 时什么也不做；为 `false` 时抛出 `AssertionError`，它可以被 `except AssertionError` 捕获：

```jadeer
func main() -> void:
    try:
        assert(false, "demo failure")
    except AssertionError as e:
        print("caught:", e.message)     # caught: assertion failed: demo failure
```

- 失败文本为 `assertion failed`（无 msg）或 `assertion failed: <msg>`（有 msg）。
- `msg` 只在条件为假时才求值；条件只求值一次。
- 条件必须是 `bool`，消息必须是 `String`；否则报 `CallArgumentType`，例如 `assert condition must have type bool, found int`、`assert message must have type String, found int`。
- `assert(false)` 之后的代码不可达，但断言本身不被当作返回语句：非 `void` 函数末尾只有 `assert` 时仍报 `MissingReturn`。

未捕获的断言按普通异常输出。下面这个两行程序以退出码 1 终止：

```jadeer
func main() -> void:
    assert(false, "one is not two")
```

```text
Uncaught AssertionError: assertion failed: one is not two
  at main:2
```

### len

`len(x)` 返回 `Array`、`Dictionary`、`Set`、`Tuple`、`String` 或 `Range` 的长度（一个 `int`）。字符串的长度是 Unicode 标量数，不是字节数；`Range` 的长度按任意精度计算。

```jadeer
print(len([1, 2, 3]))           # 3
print(len({"a": 1}))            # 1
print(len({1, 2, 2}))           # 2
print(len((1, 2, 3)))           # 3
print(len("你好, Jadeer"))       # 10
print(len(Range(0, 10, 2)))     # 5
```

可空类型、`int`、类实例等其它类型不能作为 `len` 的实参，会报 `CallArgumentType`。

### range

`range(stop)` 与 `range(start, stop)` 生成一个从 `start`（默认 `0`）到 `stop`（不含）的整数数组，步长为 1：

```jadeer
var xs: Array[int] = range(3)       # [0, 1, 2]
var ys: Array[int] = range(2, 5)    # [2, 3, 4]
for i in range(3):
    print(i)                        # 0、1、2 各占一行
```

`range` 立即物化整个数组。它只接受 1–2 个位置实参：零个或三个实参（如 `range(0, 10, 2)`）会以 `EmitError` 编译失败，关键字实参报 `UnknownKeywordArgument`。实参应当是 `int`：由于 `range` 不做参数类型检查，非 `int` 实参能通过编译，但运行时会以 VM 错误 `bad-tag` 失败（退出码 5），所以不要依赖它替你转换类型。范围很大或需要步长时，用惰性的 `Range` 类型：

:::tip 大范围、步长与惰性遍历请用 Range
大写的 `Range(...)` 是惰性范围值：`for i in Range(0, 1000000, 2):` 不会先创建一个百万元素的数组，`print(Range(0, 3))` 输出 `range(0, 3)`。构造、索引、`has`、比较与全部边界见[类型与容器](/docs/types-collections/#范围-range)。

`for` 可以直接遍历 `String` 与 `Range`：字符串每轮给出一个只含单个 Unicode 标量的 `String`（`\r\n` 是两轮，组合字符不合并）；`Range` 每轮惰性给出一个 `int`。它们的细节见[类型与容器](/docs/types-collections/#遍历字符串)与[范围 Range](/docs/types-collections/#范围-range)。
:::

## std.fs

读写文本文件、二进制文件与目录。导入全部名称：

```jadeer
from std.fs import read_text, write_text, read_bytes, write_bytes, list_dir, exists, is_dir, is_file, mkdir, remove, rename
from std.fs import temp_dir, temp_file, temp_directory, walk, copy_file, copy_tree
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `read_text(path: String)` | `String` | 读取整个文本文件；内容必须是合法 UTF-8 |
| `write_text(path: String, text: String)` | `void` | 写入文本文件；覆盖已有内容，不自动创建父目录 |
| `read_bytes(path: String)` | `Array[int]` | 读取文件原始字节，每项为 `0..255` |
| `write_bytes(path: String, data: Array[int])` | `void` | 写入 `Array[int]`；元素须为 `0..255`，先整体校验再写文件 |
| `list_dir(path: String)` | `Array[String]` | 目录条目名（无路径前缀、无 `.`/`..`、含隐藏项）；顺序是 OS 枚举顺序，**不排序**；缺失或非目录报 `HostNotFound` |
| `exists(path: String)` | `bool` | 跟随符号链接检查；缺失或悬空链接返回 `false`，不报错 |
| `is_dir(path: String)` | `bool` | 跟随符号链接；存在且是目录返回 `true`，否则 `false` |
| `is_file(path: String)` | `bool` | 跟随符号链接；存在且不是目录返回 `true`，否则 `false` |
| `mkdir(path: String, recursive: bool = false)` | `void` | 建目录；`recursive=false` 要求父目录已存在，且目标已存在即失败；`true` 时逐级创建，目标已是目录则无事发生，目标是文件则失败 |
| `remove(path: String)` | `void` | 删除常规文件、**空目录**或符号链接/联接本身（不跟随链接目标）；非空目录失败；不递归 |
| `rename(from: String, to: String)` | `void` | 同卷重命名/移动；不覆盖已有目录；目标已有文件时仅当源也是文件才覆盖；跨卷失败（不回退复制）；`from == to` 时若存在则无事发生，不存在报 `HostNotFound` |
| `temp_dir()` | `String` | 操作系统临时目录的路径（只返回路径，不创建任何东西） |
| `temp_file(prefix: String = "jadeer-")` | `String` | 在临时目录里独占创建一个空文件，返回它的路径；文件名是 `prefix` 加 16 位十六进制随机后缀 |
| `temp_directory(prefix: String = "jadeer-")` | `String` | 同上，创建的是空目录 |
| `walk(root: String, max_depth: int = -1)` | `Array[String]` | 列出 `root` 下的全部条目（相对 `root` 的路径）；`max_depth` 限制相对根的层数，`-1` 表示不限制 |
| `copy_file(from: String, to: String, overwrite: bool = false)` | `void` | 复制常规文件；`overwrite=false` 时目标已存在则失败 |
| `copy_tree(from: String, to: String, overwrite: bool = false)` | `void` | 递归复制整个目录；目标存在时合并，同名文件按 `overwrite` 决定是否覆盖 |

- 路径相对于**运行程序时所在的目录**，而不是 `.jde` 文件所在的目录。路径必须是 1–4096 字节的合法 UTF-8 且不能含 NUL；否则报 `HostBadArg`。
- `write_text` / `write_bytes` 在文件不存在时创建它，覆盖原有内容，但不会创建父目录（父目录缺失报 `HostNotFound`）。`write_bytes` 的元素若有不在 `0..255` 范围内的值，会在打开文件之前报 `HostRange`，不会留下部分写入。
- 读写失败、链接目标问题等经宿主异常报告：`HostBadArg`、`HostNotFound`、`HostIO`、`HostInvalidUtf8`、`HostRange`；它们可用 `except Host*` / `except HostError` 捕获，未捕获时退出码为 1。详见[异常处理](/docs/exceptions/#两种运行期失败)。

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

目录操作放在一起看：

```jadeer
from std.fs import mkdir, write_text, list_dir, exists, is_dir, is_file, rename, remove

func main() -> void:
    mkdir("demo/sub", true)
    write_text("demo/a.txt", "A")
    write_text("demo/sub/b.txt", "B")
    rename("demo/a.txt", "demo/sub/a.txt")
    var names: Array[String] = list_dir("demo/sub")
    names.sort()
    print(names)
    print(exists("demo/sub/a.txt"), is_file("demo/sub/a.txt"), is_dir("demo/sub"))
    remove("demo/sub/a.txt")
    remove("demo/sub/b.txt")
    remove("demo/sub")
    remove("demo")
    print(exists("demo"))
```

```text
['a.txt', 'b.txt']
true true true
false
```

### 临时目录、遍历与复制

临时文件和临时目录适合存放中间结果；`walk` 用来列出一个目录树，`copy_tree` 用来整体复制。下面的程序在系统临时目录里搭一个小目录树，列出它，再复制一份：

```jadeer
from std.fs import temp_dir, is_dir, temp_directory, mkdir, write_text, walk, copy_tree, list_dir, exists

func main() -> void:
    var sys_tmp: String = temp_dir()
    print(is_dir(sys_tmp))
    var root: String = temp_directory("jadeer-demo-")
    mkdir(root + "\\src\\lib", true)
    write_text(root + "\\src\\main.jde", "func main() -> void:\n    pass\n")
    write_text(root + "\\src\\lib\\util.jde", "pass\n")
    for entry in walk(root + "\\src"):
        print(entry)
    copy_tree(root + "\\src", root + "\\backup")
    var names: Array[String] = list_dir(root + "\\backup")
    names.sort()
    print(exists(root + "\\backup\\lib\\util.jde"), names)
```

```text
true
lib
lib\util.jde
main.jde
true ['lib', 'main.jde']
```

- `walk` 的结果是**相对 `root` 的路径**，使用当前平台的分隔符，不包含 `root` 本身。每一层目录内部按名字排序，整体是深度优先的前序遍历，所以结果顺序是确定的。`walk(root, 1)` 只列出直接子项；`max_depth` 只能是 `-1` 或 0–256。
- `walk` 包含隐藏项；符号链接与目录联接（junction）会作为条目列出，但**不会跟进**。`root` 不存在报 `HostNotFound`，`root` 是文件报 `HostBadArg`；遍历中出错时整个调用失败，不返回部分结果。
- `temp_file` / `temp_directory` 创建的名字不会与已有条目冲突；`prefix` 不能为空、不能含路径分隔符（否则报 `HostBadArg`）。用完后用 `remove` 删除；`remove` 只删空目录，没有递归删除。
- `copy_file` 的目标已存在而 `overwrite=false` 时报 `HostBadArg`；源文件不存在报 `HostNotFound`。`copy_tree` 要求目标是 `from` 之外的位置（把目录复制进自己的子目录会报 `HostBadArg`），遇到符号链接与特殊文件会跳过，也不会回滚已经复制的文件。

## std.env

```jadeer
from std.env import args, get, has, get_or
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `args()` | `Array[String]` | 启动程序时 `--` 之后传入的命令行参数（不含程序名，也不含 VM 选项） |
| `get(name: String)` | `String?` | 变量存在时返回值（空值是一个长度为 0 的 `String`），不存在时返回 `null` |
| `has(name: String)` | `bool` | 变量是否存在（空值也算存在） |
| `get_or(name: String, default: String)` | `String` | 变量存在时返回值（包括空值），不存在时返回 `default` |

变量名必须是 1–4096 字节的合法 UTF-8，不能为空、不能含 `=` 或 NUL；否则报 `HostBadArg`。变量名的比较：Windows 不区分大小写，POSIX 区分大小写。标准库只提供读取，没有写入、删除或枚举全部环境变量的 API。

### args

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

### get、has 与 get_or

```jadeer
from std.env import get, has, get_or

func main() -> void:
    var name: String = "JADEER_DOCS_GUIDE_DEMO"
    print(has(name), get(name) == null, get_or(name, "fallback"))
```

假设演示变量没有设置，输出为：

```text
false true fallback
```

若它存在（包括被设置为空串），`has` 为 `true`，`get` 返回 `String` 而不是 `null`，`get_or` 不再使用 `default`。

## std.io

标准输入输出。导入全部名称：

```jadeer
from std.io import read_line, read_all, read_all_bytes, write, write_line, write_bytes, write_err, write_err_line, write_err_bytes, flush, flush_err
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `read_line()` | `String?` | 从 stdin 读一行到 `\n` 或 EOF：不含 `\n`，`\r\n` 的 `\r` 也去掉；立即 EOF 返回 `null`，没有换行结尾的最后一行仍返回内容 |
| `read_all()` | `String` | 读完 stdin 剩余的**全部**字节并校验 UTF-8；不转换换行（`\r\n` 原样保留）；EOF 返回 `""` |
| `read_all_bytes()` | `Array[int]` | 读完 stdin 剩余的全部原始字节（每项 `0..255`，不校验 UTF-8）；EOF 返回 `[]` |
| `write(text: String)` | `void` | 把 `text` 的 UTF-8 字节写到 stdout，不加换行 |
| `write_line(text: String)` | `void` | 写到 stdout，并在末尾加 `\n` |
| `write_err(text: String)` | `void` | 把 `text` 的 UTF-8 字节写到 stderr，不加换行 |
| `write_err_line(text: String)` | `void` | 写到 stderr，并在末尾加 `\n` |
| `write_bytes(data: Array[int])` | `void` | 把 `Array[int]` 作为原始字节写到 stdout；元素须为 `0..255`，先整体校验再写出 |
| `write_err_bytes(data: Array[int])` | `void` | 同上，写到 stderr |
| `flush()` / `flush_err()` | `void` | 刷新 stdout / stderr |

- 标准流不归运行时所有，**没有 close API**。所有 stdin 读取共享同一个字节流，按调用顺序消费；例如先 `read_line()` 再 `read_all()` 只会得到后续内容，`read_all_bytes()` 在流已耗尽时返回 `[]`。
- `read_line` 遇到 `\r\n` 才去掉行尾的 `\r`；单独的 `\r` 保留。`read_all` 与 `read_all_bytes` 不做任何换行转换。
- 单行与整段读取的上限都是 16 MiB（16,777,216 字节）：超过时以 `HostRange` 失败。`read_line` 与 `read_all` 读到非法 UTF-8 时以 `HostInvalidUtf8` 失败；`read_all_bytes` 不校验 UTF-8。
- 文本写入（`write*` / `write_err*` 的文本版本）与 `print` 共用底层输出通道；`write_bytes` / `write_err_bytes` 绕过文本转换、逐字节写出，元素不在 `0..255` 时在写出前报 `HostRange`。在 Windows 上，第一次二进制写入会把对应流切换到二进制模式；此后本进程对该流的文本写入也不再经过文本模式的新行转换。
- 失败经 `HostBadArg` / `HostIO` / `HostInvalidUtf8` / `HostRange` 报告；可用 `except Host*` / `except HostError` 捕获，未捕获时退出码为 1。

下面这个程序会调用 `std.io` 的全部 11 个函数。假设标准输入是 `first`、换行、`ABC`（末尾没有换行）：

```jadeer
from std.io import read_line, read_all, read_all_bytes, write, write_line, write_bytes, write_err, write_err_line, write_err_bytes, flush, flush_err

func main() -> void:
    var first: String? = read_line()
    if first != null:
        write_line("first=" + first)
    var rest: Array[int] = read_all_bytes()
    print(rest)
    print(read_all() == "")
    write("A")
    write_bytes([66, 10])
    flush()
    write_err("E")
    write_err_bytes([70, 10])
    write_err_line("done")
    flush_err()
```

标准输出：

```text
first=first
[65, 66, 67]
true
AB
```

标准错误：

```text
EF
done
```

## std.time

```jadeer
from std.time import unix_ms, monotonic_ms
```

| 函数 | 返回 | 说明 |
|---|---|---|
| `unix_ms()` | `int` | 自 Unix epoch（1970-01-01T00:00:00Z）起的毫秒数，读取系统墙上时钟；会受系统时间调整影响，**不适合测量持续时间** |
| `monotonic_ms()` | `int` | 单调增加的毫秒计数（Windows 为系统启动以来的毫秒数，POSIX 为 `CLOCK_MONOTONIC`）；起点没有约定，只应比较两次调用的差来测量持续时间 |

两个函数都不接受实参。打印绝对时间戳没有可移植的意义；需要计时时取首尾两个 `monotonic_ms()` 的差值。

```jadeer
from std.time import unix_ms, monotonic_ms

func main() -> void:
    print(unix_ms() > 0, monotonic_ms() >= 0)
```

```text
true true
```

## std.text

### utf8_bytes

把字符串按 UTF-8 编码为字节数组：

```jadeer
from std.text import utf8_bytes

func main() -> void:
    var data: Array[int] = utf8_bytes("A中")
    print(len(data), data[0], data[1], data[2], data[3])
```

```text
4 65 228 184 173
```

`utf8_bytes(s: String) -> Array[int]` 返回的字节数一般与 `len(s)` 的 Unicode 标量数不同：`"A中"` 有 2 个标量、4 个 UTF-8 字节。每个元素都在 `0..255` 范围内。字符串已经合法，不需要校验。

## std.num

### float_bits

`float_bits(x: float) -> Array[int]` 返回浮点数的 IEEE 754 64 位位模式，按小端序排列为恒定的 8 个字节：

```jadeer
from std.num import float_bits

func main() -> void:
    var bits: Array[int] = float_bits(1.0)
    print(len(bits), bits[0], bits[7])
```

```text
8 0 63
```

`1.0` 的位模式是 `0x3ff0000000000000`，最低字节是 0、最高字节是 63。参数必须是 `float`；`float_bits(1)` 这类 `int` 实参会被静态类型检查拒绝，报 `CallArgType`（`argument type int does not match parameter float`）。

## std.bytes

```jadeer
from std.bytes import concat, fnv1a64
```

| 函数 | 返回 | 说明 |
|---|---|---|
| `concat(parts: Array[Array[int]])` | `Array[int]` | 把多个 `Array[int]` 按顺序拼接成一个**新数组**；输入数组不会被修改 |
| `fnv1a64(data: Array[int])` | `int` | 计算字节数组的 FNV-1a 64 位校验和，返回值是 64 位无符号数 |

```jadeer
from std.bytes import concat, fnv1a64

func main() -> void:
    var a: Array[int] = [65, 66]
    var b: Array[int] = [67]
    var joined: Array[int] = concat([a, b])
    print(len(joined), joined[0], joined[2])
    print(fnv1a64(joined))
    print(fnv1a64([]))
```

```text
3 65 67
18027876433081418475
14695981039346656037
```

- 两个函数都按字节处理：`data` 的每个元素、`concat` 每个片段中的每个元素都必须在 `0..255` 之间，否则报 `HostRange`；`concat` 在分配结果之前就会验证全部片段。
- `concat([])` 返回 `[]`；空片段不贡献任何字节。`fnv1a64` 对相同内容总是返回相同结果，空数组的校验和是 `14695981039346656037`。
- `fnv1a64` 的结果可以超过 `i64`，仍然是合法的 `int`。

## std.json

`std.json` 负责 JSON 文本的读取与写出。它不引入新的“JSON 值类型”：解析结果是一棵由现有容器与标量组成的 `any` 树，访问时用类型化访问器取出具体值。

| JSON | Jadeer 值 |
|---|---|
| 对象 | `Dictionary[String, any]` |
| 数组 | `Array[any]` |
| 字符串 | `String` |
| 不带小数点或指数的数字 | `int`（任意精度） |
| 带 `.` 或指数的数字 | `float` |
| `true` / `false` | `bool` |
| `null` | `null` |

```jadeer
from std.json import parse, is_valid, stringify, stringify_pretty, kind, is_null, as_bool, as_int, as_float, as_string, as_array, as_object
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `is_valid(text: String)` | `bool` | 文本是合法 JSON 时为 `true`；语法错误或超出限制时为 `false`，不抛错 |
| `parse(text: String)` | `any` | 解析 JSON 文本；不合法时报 `HostBadArg`，超出限制报 `HostRange` |
| `kind(value: any)` | `String` | 值的种类：`"null"`、`"bool"`、`"int"`、`"float"`、`"string"`、`"array"`、`"object"`；其它值（类实例、函数值等）为 `"other"` |
| `is_null(value: any)` | `bool` | 是否为 JSON 的 `null` |
| `as_bool` / `as_int` / `as_float` / `as_string` / `as_array` / `as_object` | 对应类型 | 取出精确类型的值；类型不符报 `HostBadArg`（`as_float` 另外接受 `int`，转换成最近的 `float`）。`as_array` / `as_object` 返回**同一个**容器，修改它会反映到原树上 |
| `stringify(value: any)` | `String` | 输出紧凑 JSON（无空格、无换行）；对象键按插入顺序 |
| `stringify_pretty(value: any, indent: int = 2)` | `String` | 带换行与缩进的输出；`indent` 取 1–8 |

下面读入一份配置、逐层取出字段，再把它改写并输出：

```jadeer
from std.json import parse, is_valid, stringify, stringify_pretty, kind, is_null, as_bool, as_int, as_float, as_string, as_array, as_object

func main() -> void:
    var text: String = "{\"name\":\"Ada\",\"age\":36,\"tags\":[\"x\",\"y\"],\"score\":9.5,\"ok\":true,\"note\":null}"
    print(is_valid(text), is_valid("{\"name\": }"))
    var root: any = parse(text)
    print(kind(root))
    var obj: Dictionary[String, any] = as_object(root)
    print(as_string(obj["name"]), as_int(obj["age"]), as_float(obj["score"]), as_bool(obj["ok"]))
    print(kind(obj["note"]), is_null(obj["note"]))
    var tags: Array[any] = as_array(obj["tags"])
    for t in tags:
        print(as_string(t))
    obj["age"] = 37
    tags.append("z")
    print(stringify(root))
```

```text
true false
object
Ada 36 9.5 true
null true
x
y
{"name":"Ada","age":37,"tags":["x","y","z"],"score":9.5,"ok":true,"note":null}
```

构造 JSON 不需要特殊的构建器：用 `Dictionary[String, any]`、`Array[any]` 与标量拼出结构，再交给 `stringify`。

```jadeer
from std.json import stringify, stringify_pretty

func main() -> void:
    var addr: Dictionary[String, any] = {"city": "杭州", "zip": 310000}
    var profile: Dictionary[String, any] = {"id": 7, "active": false, "addr": addr, "scores": [10, 9.5, null]}
    print(stringify(profile))
    print(stringify_pretty(profile, 2))
```

```text
{"id":7,"active":false,"addr":{"city":"杭州","zip":310000},"scores":[10,9.5,null]}
{
  "id": 7,
  "active": false,
  "addr": {
    "city": "杭州",
    "zip": 310000
  },
  "scores": [
    10,
    9.5,
    null
  ]
}
```

- **数字的归类**看写法而不是数值：`1.0` 与 `1e2` 是 `float`（输出 `1.0` 与 `100.0`），`-0` 是 `int` 的 `0`，`-0.0` 保留负号；很大的整数不会丢精度。
- **容器的类型**：`Array[int]` 等具体类型的数组不能直接传给期望 `Array[any]` 的地方（容器不协变）。把元素逐个放进 `Array[any]` 即可。
- **缺键不是 null**：`obj["missing"]` 是字典缺键的虚拟机错误。先用 `obj.has("k")` 判断，或用 `obj.get("k", null)` 取默认值。
- **`print` 不是 JSON 输出**：`print` 打印的是 Jadeer 的调试形态（单引号、逗号后有空格），要 JSON 文本请用 `stringify`。
- 语法按 RFC 8259 的严格子集：允许首尾空白与开头的 UTF-8 BOM；不允许注释、尾逗号、`NaN`/`Infinity`、前导零（`01`）、`.5`、`1.`；字符串里的 `\u` 代理项必须成对。重复的键保留第一次出现的位置、取最后一次的值。
- `stringify` 遇到无法表示的值时报 `HostUnserializable`：环、`NaN`、无穷大、非 `String` 的字典键、类实例与函数值。同一个容器被多处引用（有向无环）是允许的。
- 限制：输入最多 16 MiB、输出最多 64 MiB、嵌套深度最多 128 层、单个整数字面量最多 10000 位；超出时报 `HostRange`（`is_valid` 返回 `false`）。
- 没有内置的 `JsonValue` 类，也没有 JSON Pointer、JSON Patch、流式解析或键排序。

## std.path

`std.path` 提供**纯词法**的路径函数：只处理字符串，不访问文件系统，也不解析符号链接。Windows 上 `/` 与 `\` 都当作分隔符，输出统一用 `\`；POSIX 上只认 `/`。

```jadeer
from std.path import join, normalize, basename, dirname, extname, stem, is_absolute, relative, separator
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `separator()` | `String` | 当前平台的分隔符：Windows 是 `\`，POSIX 是 `/` |
| `join(parts: Array[String])` | `String` | 用分隔符连接各段并归一化；空段被跳过 |
| `normalize(path: String)` | `String` | 消解 `.` 与 `..`（不越过根）、合并连续分隔符、去掉末尾分隔符 |
| `basename(path: String)` | `String` | 最后一段 |
| `dirname(path: String)` | `String` | 去掉最后一段后的目录部分；没有目录时是 `.` |
| `extname(path: String)` | `String` | 最后一个扩展名（含 `.`）；没有扩展名时是空串 |
| `stem(path: String)` | `String` | 最后一段去掉 `extname` |
| `is_absolute(path: String)` | `bool` | 是否绝对路径 |
| `relative(from: String, to: String)` | `String` | 从 `from` 到 `to` 的相对路径 |

```jadeer
from std.path import join, normalize, basename, dirname, extname, stem, is_absolute, relative

func main() -> void:
    var exe: String = join(["build", "Release", "jadeer.exe"])
    print(exe)
    print(normalize("C:\\a\\..\\b"), normalize("C:/a/b/"))
    var src: String = "C:\\work\\demo\\src\\main.jde"
    print(basename(src), dirname(src), extname(src), stem(src))
    print(extname("notes.tar.gz"), stem("notes.tar.gz"))
    print(is_absolute(src), is_absolute("a\\b"))
    print(relative("C:\\work\\demo", src), relative("C:\\a\\b", "C:\\a\\c"))
```

```text
build\Release\jadeer.exe
C:\b C:\a\b
main.jde C:\work\demo\src .jde main
.gz notes.tar
true false
src\main.jde ..\c
```

- `join` 会顺手归一化：`join(["a", ".."])` 是 `.`；Windows 上某一段自带盘符或根（如 `C:\b`）时，该段原样接在前一段之后。
- `basename` / `dirname` / `extname` / `stem` 只是词法切片，不会消解 `.` 与 `..`；`.gitignore` 这类以点开头的文件名没有扩展名。
- `relative` 先把两端归一化，再要求同根（Windows 的盘符比较不区分大小写）；`relative("C:\\a", "c:\\a\\b")` 得到 `b`。
- Windows 的盘符相对路径（`C:foo`）不是绝对路径；设备命名空间（`\\?\`、`\\.\`）与畸形 UNC 属于不支持的形态，除 `is_absolute` 外的函数对它们报 `HostBadArg`。含 NUL 的路径一律报 `HostBadArg`。

## std.process

`std.process` 让程序启动另一个程序并等待它结束。只有两个同步函数，没有 shell：参数原样传给子进程，`&`、`|`、`>` 这类字符不会被解释。

| 调用 | 返回 | 说明 |
|---|---|---|
| `run(argv, cwd = null, env = null, stdin = null, timeout_ms = 0)` | `Tuple[int, bool, String, String]` | 启动并等待结束，捕获文本输出 |
| `run_bytes(argv, cwd = null, env = null, stdin = null, timeout_ms = 0)` | `Tuple[int, bool, Array[int], Array[int]]` | 同上，`stdin` 与输出都是原始字节 |

- `argv: Array[String]`：`argv[0]` 是程序路径或名字；裸名字按 `PATH` 查找（Windows 上没有扩展名时补 `.exe`）。
- `cwd: String?`：子进程的工作目录；`null` 表示继承当前目录。
- `env: Dictionary[String, String]?`：`null` 表示继承当前环境；给了字典就**整体替换**子进程环境（`{}` 是空环境，此时按 `PATH` 查找会失败，需要的话请自己把 `PATH` 传进去）。
- `stdin`：传给子进程的标准输入；`null` 表示立即读到 EOF。
- `timeout_ms`：`0` 表示一直等待；否则到时间仍未结束就终止子进程。
- 返回的四元组依次是 `exit_code`、`timed_out`、stdout、stderr。**超时不是错误**：`timed_out` 为 `true`、`exit_code` 为 `-1`，已捕获的输出照常返回。
- `run` 要求子进程输出是合法 UTF-8，否则报 `HostInvalidUtf8`；不确定编码时用 `run_bytes` 取字节。
- 程序不存在报 `HostNotFound`；`argv` 为空报 `HostBadArg`。Windows 上不会运行 `.bat`、`.cmd`、`.ps1` 脚本（报 `HostIO`）。
- 每个 stdout / stderr 最多捕获 16 MiB，`stdin` 最多 16 MiB，`argv` 最多 4096 个参数、合计 1 MiB；超出报 `HostRange`。
- 没有后台进程、流式读写、取消或进程组管理；需要并行时只能启动多个程序各自运行。

下面的程序调用工具链的 `jadeer check --json`，再用 `std.json` 读出诊断结果：

```jadeer
from std.process import run
from std.json import parse, as_object, as_bool, as_array, as_string
from std.fs import write_text, remove

func main() -> void:
    write_text("lint_demo.jde", "func main() -> void:\n    print(undefined_name)\n")
    var r = run(["build\\Release\\jadeer.exe", "check", "lint_demo.jde", "--json"])
    print("exit", r[0], "timed_out", r[1])
    var report: Dictionary[String, any] = as_object(parse(r[2]))
    print("ok", as_bool(report["ok"]))
    var diags: Array[any] = as_array(report["diagnostics"])
    print(len(diags), as_string(as_object(diags[0])["code"]))
    remove("lint_demo.jde")
```

在仓库根目录运行（`build\Release\jadeer.exe` 相对当前目录）：

```text
exit 4 timed_out false
ok false
1 UndefinedName
```

## std.log

`std.log` 输出带时间戳与级别的结构化日志。日志器用 `int` 句柄表示；程序启动时有一个默认日志器（句柄 `1`），写到 stderr，阈值是 `info`。

```jadeer
from std.log import default_logger, set_level, create, close, log, trace, debug, info, warn, error
```

| 调用 | 说明 |
|---|---|
| `trace` / `debug` / `info` / `warn` / `error`(module: String, message: String, fields = null) | 用默认日志器写一条记录 |
| `log(logger: int, level: String, module: String, message: String, fields = null)` | 用指定日志器写一条记录；`level` 取 `"trace"`、`"debug"`、`"info"`、`"warn"`、`"error"` |
| `default_logger()` | 返回默认日志器的句柄（`1`） |
| `create(sink: String, path: String, level: String)` | 新建日志器并返回句柄：`sink` 是 `"stdout"`、`"stderr"` 或 `"file"`（写文件时 `path` 是日志文件，追加写入） |
| `set_level(logger: int, level: String)` | 修改阈值；阈值可以是五个级别之一或 `"off"` |
| `close(logger: int)` | 关闭日志器；重复关闭无害 |

每条记录占一行：

```text
2026-12-26T00:52:24.547Z WARN db: 连接较慢
2026-12-26T00:52:24.547Z INFO http: listening {"port":8080,"ok":true}
```

格式是「UTC 时间戳（24 字符）、级别（大写）、模块名、冒号、消息」，带 `fields` 时在末尾追加一段紧凑 JSON（规则同 `stringify`）。`module` 为空时显示为 `-`。

- **阈值**：级别从低到高是 `trace`、`debug`、`info`、`warn`、`error`。只有不低于阈值的记录会输出；默认阈值是 `info`，所以 `trace` 与 `debug` 默认不显示。
- `fields` 是 `Dictionary[String, any]?`；`null` 或空字典不输出后缀。字段里有无法序列化的值时报 `HostUnserializable`。
- 未知的级别名、未知的 sink、已关闭或不存在的句柄都报 `HostBadArg`；同时存活的日志器最多 64 个，超出报 `HostRange`。
- 写文件是追加模式，每条记录写完立即落盘。stdout / stderr 日志器复用程序的标准流。
- 日志是同步写出的，没有后台线程、轮转或自定义格式。

```jadeer
from std.log import default_logger, set_level, info, warn, error, debug, create, close, log
from std.fs import read_text, remove, temp_file

func main() -> void:
    debug("app", "默认阈值下不显示")
    info("app", "服务启动")
    var lg: int = default_logger()
    set_level(lg, "debug")
    debug("app", "现在显示了")
    var path: String = temp_file("jadeer-log-")
    var file_log: int = create("file", path, "info")
    var fields: Dictionary[String, any] = {"port": 8080, "ok": true}
    log(file_log, "info", "http", "listening", fields)
    close(file_log)
    var text: String = read_text(path)
    print(text.replace(text.substr(0, 24), "<TS>"))
    remove(path)
```

标准错误（前两行在 `set_level` 之前和之后各一条，时间戳随运行变化）：

```text
2026-12-26T00:52:24.547Z INFO app: 服务启动
2026-12-26T00:52:24.547Z DEBUG app: 现在显示了
```

标准输出（把文件里的时间戳替换成 `<TS>` 之后）：

```text
<TS> INFO http: listening {"port":8080,"ok":true}
```

## std.random

`std.random` 提供可复现的伪随机数。生成器是全局的：`seed` 之后，同样的调用顺序在所有平台上得到同样的数。

```jadeer
from std.random import seed, randomize, next_u64, next_int, next_range, next_float, next_bool, choice, shuffle
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `seed(seed: int)` | `void` | 用给定的种子重新播种 |
| `randomize()` | `int` | 用操作系统的随机源播种，并返回所用的种子（保存它即可复现） |
| `next_u64()` | `int` | 0 到 2⁶⁴−1 之间的整数 |
| `next_int(bound: int)` | `int` | `[0, bound)` 内的整数；`bound` 至少为 1 |
| `next_range(lo: int, hi: int)` | `int` | `[lo, hi)` 内的整数；`hi` 必须大于 `lo` |
| `next_float()` | `float` | `[0.0, 1.0)` 内的浮点数 |
| `next_bool()` | `bool` | `true` 或 `false` 各占一半 |
| `choice(xs: Array[any])` | `any` | 随机取一个元素（返回原元素的引用）；空数组报 `HostRange` |
| `shuffle(xs: Array[any])` | `void` | 原地把数组打乱；长度为 0 或 1 时不消耗随机数 |

```jadeer
from std.random import seed, next_int, next_range, next_float, next_bool, choice, shuffle

func main() -> void:
    seed(42)
    print(next_int(6), next_int(6), next_int(6))
    print(next_range(1, 7), next_range(-5, 5))
    print(next_float())
    print(next_bool())
    var deck: Array[any] = ["a", "b", "c", "d"]
    print(choice(deck))
    shuffle(deck)
    print(deck)
    seed(42)
    print(next_int(6), next_int(6), next_int(6))
```

```text
0 0 5
6 1
0.7697394604342425
true
d
['a', 'b', 'd', 'c']
0 0 5
```

- 第一次抽取之前没有 `seed` 或 `randomize` 时，生成器会自动用操作系统的随机源播种，每次运行结果不同。
- `choice` 与 `shuffle` 只接受 `Array[any]`：`Array[int]`、`Array[String]` 不能直接传入。对具体类型的数组，可以用下标 `xs[next_int(len(xs))]` 取随机元素，或者先把元素复制进 `Array[any]`。
- 参数越界（`next_int(0)`、`next_range(5, 5)` 等）报 `HostRange`，且不会改变生成器状态。
- 这个生成器**不是密码学安全的**，不要用来生成密钥、令牌或其它需要不可预测性的值。

## std.async

```jadeer
from std.async import spawn, sleep, yield_now
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `spawn[T](task: Task[T])` | `void` | 把一个**待处理**的任务排进就绪队列，不等待它；类型实参必须显式写出；任务不是待处理状态时抛可捕获的 `TypeError` |
| `sleep(ms: int)` | `Task[void]` | 创建一个定时器任务；`await` 它会在 `ms` 毫秒的**虚拟时间**到期后继续，不会真的等待 |
| `yield_now()` | `Task[void]` | 创建一个立即让出的任务；`await` 它会让此刻已就绪的其它任务先运行 |

这是唯一需要 `from std.async import ...` 的三个名字；协程、`await`、事件循环与退出码的完整规则见[异步：Task、await 与事件循环](/docs/async/)。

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

- [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)：把标准库、多文件项目与工具链串起来。
- [类型与容器](/docs/types-collections/)：`String`、容器、`Range` 与 `Callable` 的完整用法。
- [工具与诊断](/docs/cli-diagnostics/)：`jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的命令行选项和诊断格式。
