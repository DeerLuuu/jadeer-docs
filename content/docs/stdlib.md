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
- 不支持打印的值：enum、类实例、`Task`（`Range` 自 2026-12-24 起打印为 `range(start, stop[, step])`）；`any` 与异常值自模式匹配批次起可打印，`Callable` 自 2026-12-24 闭包批次起可打印（`<function f>` / `<static method C.m>` / `<bound method C.m>` / `<closure main$lambda$N>`）。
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

> **2026-12-24 更新**：`range(stop)` / `range(start, stop)` 是兼容旧程序的**物化数组**内置（`range(start, stop, step)` 仍编译错误）。要**懒遍历**（不物化 N 个元素）请用新值类型 `Range(...)`：

```jadeer
for x in Range(0, 1000000000000000000000000000000):
    print(x)                   # 0、1、2…（O(1) 额外内存）
    if x == 2:
        break

var r: Range = Range(10, 0, -2)    # 10, 8, 6, 4, 2
print(len(r), r[0], r.has(6))      # 5 10 true
print(r)                           # range(10, 0, -2)
```

- 构造：`Range(stop)` / `Range(start, stop)` / `Range(start, stop, step)`（位置 int 实参 1..3，默认 start=0、step=1；关键字实参不支持）；`step == 0` 在全部实参求值后抛可捕获 `ValueError`。
- `len(r)`、`r.size()`、`r.is_empty()`、`r.has(x)`；只读 `r.start/.stop/.step`；`r[i]`（非负索引，支持任意精度大索引；负数/越界与数组索引同错误通道）；`==`/`!=` 结构相等（native 扩展）；`print` 为 `range(start, stop[, step])`；不可哈希、不可排序、不支持 `x in r`。
- `for c in s:` 遍历 `String`：按 **Unicode 标量（码点）** 逐轮返回单标量 `String`（不是 int；组合字符不合并；`\r\n` 两轮；空串 0 轮）。`for x in r:` 遍历 `Range`：懒生成 int（不物化数组；跨 i64 自动提升 BigInt）。

## std.fs

读写文本文件与二进制文件。

| 函数 | 说明 |
|---|---|
| `read_text(path) -> String` | 读取整个文本文件 |
| `write_text(path, text)` | 写入文本文件 |
| `read_bytes(path) -> Array[int]` | 读取文件的原始字节，每项为 `0..255` |
| `write_bytes(path, data)` | 写入字节 |
| `list_dir(path) -> Array[String]` | 目录条目名（无路径前缀、无 `.`/`..`、含隐藏项；**顺序 = OS 枚举序，不排序**；缺失/常规文件 → HostNotFound） |
| `exists(path) -> bool` | 跟随符号链接的 stat；缺失/悬空链接 → false（非错误） |
| `is_dir(path) -> bool` | 跟随符号链接；存在且是目录 → true |
| `is_file(path) -> bool` | 跟随符号链接；存在且非目录 → true |
| `mkdir(path, recursive=false)` | 建目录；`recursive=false`：父目录须已存在、已存在则失败；`true`：逐级创建、目标已是目录则成功 no-op、目标是文件则失败 |
| `remove(path)` | 删除常规文件、**空目录**或符号链接/联接本身（不跟随链接目标）；非空目录失败；不递归 |
| `rename(from, to)` | 同卷重命名/移动；不覆盖已有目录；已有文件目标仅当源也是文件时原子覆盖；跨卷失败（不回退复制）；`from==to` no-op |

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
- 新增函数均为 position-only；错误经 **Host* 异常**（`HostNotFound`/`HostIO`/`HostBadArg`/`HostInvalidUtf8`/`HostRange`，未捕获 exit 1；语言 `except` 不能捕获 Host*）。路径规则/错误映射/Windows 与 POSIX 差异见 `docs/JADEER_RANGE_STDLIB_CONTRACT.md` §6。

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

### 环境变量（2026-12-24 新增）

| 函数 | 返回 | 说明 |
|---|---|---|
| `get(name)` | `String?` | 命中 → 值（空值 = 长度 0 的 String）；缺失 → `null`；名字空/含 `=`/含 NUL/非法 UTF-8/超 4096 B → HostBadArg |
| `has(name)` | `bool` | 变量存在（空值也算存在）；不返回值 |
| `get_or(name, default)` | `String` | 命中 → 值（含空值）；缺失 → `default` |

只读：没有写入/删除/枚举全部环境变量的 API；错误消息不包含变量值。Windows 环境名不区分大小写、POSIX 区分。

## std.io（2026-12-24 新增）

`from std.io import ...`。标准流不归运行时所有，**无 close API**；全部 position-only（0 或 1 个实参）。

| 函数 | 返回 | 说明 |
|---|---|---|
| `read_line()` | `String?` | 读 stdin 一行：到 `\n` 或 EOF；不含 `\n`（`\r\n` 的 `\r` 也去掉）；立即 EOF → `null`；末行无换行仍返回内容；行上限 16 MiB → HostRange；非法 UTF-8 → HostInvalidUtf8 |
| `read_all()` | `String` | 读完 stdin 剩余全部字节并按 UTF-8 校验；**不转换换行**（`\r\n` 原样）；>16 MiB → HostRange；EOF → `""` |
| `read_all_bytes()` | `Array[int]` | 读完 stdin 剩余原始字节（0..255；不校验 UTF-8）；>16 MiB → HostRange；EOF → `[]` |
| `write(text)` / `write_err(text)` | void | 写 text 的 UTF-8 字节到 stdout / stderr，不加换行（复用既有 stdout/stderr sink） |
| `write_line(text)` / `write_err_line(text)` | void | 文本 + `\n` |
| `write_bytes(data)` / `write_err_bytes(data)` | void | 把 `Array[int]`（元素 0..255，先整体校验）作为原始字节写出；**不翻译 0x0A**；Windows 上首次二进制写会切二进制模式（此后本进程文本 stdout/stderr 的换行不再被 CRT 转 CRLF） |
| `flush()` / `flush_err()` | void | 刷新 stdout / stderr |

- 所有 stdin 读取共享同一字节流（按调用顺序消费；`read_line` 后 `read_all` 得到后续内容）；Windows 首次任何 stdin 读取时切二进制模式（runtime 自行处理 CRLF），不影响 stdout/stderr。
- 文本写入沿用既有 CRT/console 换行行为（与 `print` 一致）；二进制写保证逐字节精确。错误为 Host*（HostIO/HostInvalidUtf8/HostRange/HostBadArg；未捕获 exit 1）。

## std.time（2026-12-24 新增）

| 函数 | 返回 | 说明 |
|---|---|---|
| `unix_ms()` | `int` | Wall clock 自 Unix epoch（1970-01-01T00:00:00Z）起的毫秒数；i64 → `JV_INT`；会受系统时钟调整影响，**不可用于测持续时间** |
| `monotonic_ms()` | `int` | 单调时钟毫秒（Win `GetTickCount64`、POSIX `CLOCK_MONOTONIC`）；同一进程内不递减；原点任意（不是 epoch）；u64 → `JV_INT`（≤INT64_MAX） |

无参数/无错误；不提供 sleep、定时器、格式化、时区。

## String / Array / Dictionary 常用方法（2026-12-24 新增）

String（receiver 静态类型非 nullable；全 position-only；索引单位是 Unicode 标量；无 `from/count/deep` 参数）：`split(delimiter)`（空分隔符→逐标量；保留空段/尾空段；`""` 空分隔符→`[]`、非空分隔符→`[""]`）、`trim()`/`trim_start()`/`trim_end()`（ASCII 空白 `' ' \t \n \r \v \f`）、`strip_edges(left=true, right=true)`、`trim_chars(chars)`/`trim_start_chars`/`trim_end_chars`（标量集合）、`begins_with`（=`starts_with`）、`ends_with`、`contains`、`find`/`rfind`（返回标量索引，未找到 −1；空 needle：find→0、rfind→len）、`replace(what, with)`、`to_upper()`/`to_lower()`（**仅 ASCII**）、`substr(from, len=-1)`、`left(n)`/`right(n)`（≤0→""）、`repeat(count)`、`join(parts: Array[String])`。`repeat/join/replace` 结果 >16 MiB → HostRange；String 不可变。

Array（新增）：`size()`, `is_empty()`, `insert(pos, v)`, `erase(v)`, `pop_at(pos) -> T`, `clear()`, `has(v)`, `find(v) -> int`, `slice(begin, end)`, `reverse()`, `sort()`（仅 int/float/String/bool；NaN 末尾；不稳定）, `duplicate()`（浅拷贝）。`insert/pop_at` 非法位置 → HostRange 且不修改。

Dictionary（新增）：`size()`, `is_empty()`, `has(k)`, `erase(k) -> bool`, `clear()`, `merge(other, overwrite=false)`, `duplicate()`（浅拷贝）。merge：键不存在则追加（按 other 插入序）、存在且 overwrite=false 保留旧值、overwrite=true 改值不改位置；不递归；self-merge 合法。完整签名/错误/边界见 `docs/JADEER_RANGE_STDLIB_CONTRACT.md` §5/§10。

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
