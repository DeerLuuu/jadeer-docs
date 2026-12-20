---
title: 标准库
description: 了解 std.fs 文本与原始字节、std.env、std.text、std.num、std.bytes、std.async 的接口与当前缺口。
section: 语言指南
order: 9
updated: 2026-12-21
---

Jadeer 的标准库刻意保持很小：核心语言提供容器与内建函数，宿主模块只暴露已经稳定验证过的接口。当前 Rust 参考实现（`jadeer`）可用的宿主命名空间包括 `std.fs`、`std.env`、`std.text`、`std.num`、`std.bytes`，以及 `std.async` 中与 `spawn`/`CancelledError` 相关的部分。自举编译器也已映射其中部分函数（见各节标注）。
## 模块与导入
日常代码推荐使用 `from ... import ...`，按名称导入其他模块的公开类、枚举、函数、常量或模块级变量：
```jadeer
from std.env import args
from std.fs import read_text, write_text, read_bytes, write_bytes
from std.text import utf8_bytes
from std.num import float_bits
from std.bytes import concat, fnv1a64
```
用户模块也可以这样导入。例如在同一个源根下准备 `utils.jde` 与 `main.jde`：
```jadeer title="utils.jde"
func double(x: int) -> int:
    return x * 2
```
```jadeer title="main.jde"
from utils import double

func main() -> void:
    print(double(21))
```
运行入口 `main.jde` 时会将 `utils.jde` 作为依赖模块解析。`from <module> import Name [as Alias]` 支持点分模块路径与相对导入（按 Stage 5 契约）；导入私有/未导出名称会被拒绝。日常建议使用明确的 `from ... import ...`，而不是依赖模块别名成员访问。
## std.fs：UTF-8 文本与原始字节
| API | 说明 |
|---|---|
| `read_text(path: String) -> String` | 读取整个 UTF-8 文本文件；内容必须是合法 UTF-8 |
| `write_text(path: String, text: String) -> void` | 覆盖写入 UTF-8 文本；文件不存在时创建，**不创建父目录** |
| `read_bytes(path: String) -> Array[int]` | 读取整个文件的原始字节，每项是 `0..=255` 的 `int`；可包含 NUL/非法 UTF-8 |
| `write_bytes(path: String, data: Array[int]) -> void` | 将字节数组写入/截断文件；先整体校验每个元素在 `0..=255`，失败时不改动旧文件 |
文本示例：
```jadeer title="fs-demo/main.jde"
from std.fs import read_text, write_text

func main() -> void:
    write_text("note.txt", "hello\nworld")
    var text: String = read_text("note.txt")
    print("chars:", len(text))
    print(text.trim())
```
在 `fs-demo` 目录中运行 `jadeer run .`，输出为：
```text
chars: 11
hello
world
```
字节与 UTF-8 示例（本站 `std-bytes-bits` 示例，已在当前 Rust CLI 上验证）：
```jadeer title="std-bytes-bits/main.jde"
from std.fs import read_bytes, write_bytes
from std.text import utf8_bytes
from std.num import float_bits

func main() -> void:
    var data: Array[int] = utf8_bytes("A中")
    write_bytes("bytes.bin", data)
    var raw: Array[int] = read_bytes("bytes.bin")
    print(len(data), len(raw), raw[0], raw[1], raw[2], raw[3])
    var bits: Array[int] = float_bits(1.0)
    print(len(bits), bits[0], bits[7])
```
输出：
```text
4 4 65 228 184 173
8 0 63
```
注意：
- 路径相对于**当前进程的工作目录**，不是 `.jde` 文件所在目录。没有针对路径的沙箱或访问限制，程序拥有运行它的用户权限。
- 在 Rust 参考实现中，读取文本要求合法 UTF-8；原始字节读取不做 UTF-8 校验。I/O 失败映射为可捕获的 `OSError`/`IoError` 家族等异常；`write_bytes` 的元素越界属于 `InvalidOperation`（RuntimeError），读取超过 `max_array_len` 可能报 `LimitExceeded`。自举前端与原生 Host Builtin 使用 `HostBadArg` / `HostRange` / `HostNotFound` / `HostIO` 等宿主异常族，类别不同，不要混用诊断文案。
- 当前没有 `std.io` stdin 读取、流式/随机文件访问、目录变更（mkdir/rmdir/unlink/rename）、时间、随机数或网络 API。
## std.env：命令行参数
```jadeer
from std.env import args

func main() -> void:
    var argv: Array[String] = args()
    print(len(argv))
    for item in argv:
        print(item)
```
使用 `jadeer run <source-root> -- hello world` 运行后，`args()` 返回 `["hello", "world"]`。`--` 之后的参数不会再被 CLI 解析。每次调用 `args()` 都会返回一个**新的** `Array[String]`，修改它不影响下一次调用。
## std.text 与 std.num：字节/位视图
这两个模块是**合成的标准模块**，不要求磁盘上存在 `std/text.jde` 或 `std/num.jde`。在 Rust 参考实现中，它们于 2026-12-20 随自举阶段 2 同步加入：
| 模块 | 函数 | 签名 |
|---|---|---|
| `std.text` | `utf8_bytes` | `utf8_bytes(text: String) -> Array[int]` |
| `std.num` | `float_bits` | `float_bits(value: float) -> Array[int]` |
### std.text.utf8_bytes
- 返回输入字符串的精确 UTF-8 编码，数组每项在 `0..=255`；长度等于 UTF-8 **字节数**，不是 Unicode 标量数。
- 空串返回 `[]`；NUL 编码为单字节 `0`；不追加终止符、不写 BOM、不做 Unicode 规范化。
- 纯函数、无 I/O；每次调用返回新的 `Array[int]`，修改它不会影响其他调用。
常见字节值：
| 输入 | UTF-8 字节 |
|---|---|
| `"A"` | `[65]` |
| `"中"` | `[228, 184, 173]` |
| `"😀"` | `[240, 159, 152, 128]` |
| `"A\0中😀"` | `[65, 0, 228, 184, 173, 240, 159, 152, 128]` |
### std.num.float_bits
- 返回 `value` 的 IEEE-754 binary64 位模式，固定 8 个字节，按**小端序**排列（下标 0 是最低有效字节）。
- 逐位保留：`+0.0` 与 `-0.0` 不同；`±Inf`、NaN 的符号/quiet/signaling 位与 payload、次正规数都原样读取。不做数值运算或舍入。
- 纯函数、无 I/O；每次返回独立的新数组。
| 输入 | 8 字节（下标 0 → 7） |
|---|---|
| `1.0` | `[0, 0, 0, 0, 0, 0, 240, 63]` |
| `-0.0` | `[0, 0, 0, 0, 0, 0, 0, 128]` |
| `+0.0` | `[0, 0, 0, 0, 0, 0, 0, 0]` |
| `1.0e999`（溢出为 `+Inf`） | `[0, 0, 0, 0, 0, 0, 240, 127]` |
| 最小正次正规数 | `[1, 0, 0, 0, 0, 0, 0, 0]` |
导入规则与 `std.fs` 一致：只支持显式 `from std.text import ...` / `from std.num import ...`；支持 `as` 别名；`import std.text`、通配符与子路径仍按 `StdNamespace` 等规则拒绝。两个函数本身不提供 UTF-8 解码、字节序转换或浮点构造。
:::tip 自举前端与原生 VM 的映射
当前自举编译器已把 `std.fs.read_bytes/write_bytes/read_text/write_text`、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat/fnv1a64` 映射到原生 Host Builtins（对应 `fs.read_bytes`、`fs.write_bytes`、`fs.read_text`、`fs.write_text`、`proc.args`、`str.utf8_bytes`、`num.float_bits`、`bytes.concat`、`bytes.fnv1a64` 等名称），发射 `.jbc` v2 后由 `jadeer-vm` 默认注入的 26 项核心表提供。当前这些映射只覆盖上面的函数，不代表整个 Rust 标准库都已在自举编译器中实现。
:::
## std.bytes：拼接与 FNV-1a 64

`std.bytes` 于 2026-12-21 随自举固定点一并加入，用于替代自举编译器里最热的逐字节循环。它同样是合成标准模块：

| 函数 | 签名 | 行为 |
|---|---|---|
| `concat` | `concat(parts: Array[Array[int]]) -> Array[int]` | 按顺序拼接所有字节片段为一个新数组；空片段跳过，空 `parts` 返回 `[]` |
| `fnv1a64` | `fnv1a64(data: Array[int]) -> int` | 返回标准 FNV-1a 64-bit 校验和（无符号 64 位结果，非负 `int`） |

```jadeer
from std.bytes import concat, fnv1a64

func main() -> void:
    var parts: Array[Array[int]] = [[65, 66], [], [67]]
    var image: Array[int] = concat(parts)
    var checksum: int = fnv1a64(image)
    print(len(image), checksum)
```

输出为 `3 18027876433081418475`（`"ABC"` 的 FNV-1a 64 值）。规则：

- 两个函数的输入字节都必须在 `0..=255`；`concat` 返回**新数组**，不修改内层数组；`fnv1a64` 不分配数组、确定性、空输入返回 offset basis `14695981039346656037`。
- Rust oracle 对非法元素抛 `InvalidOperation`；`concat` 在分配前检查 `max_array_len`/`max_heap_arrays`，`fnv1a64` 返回值受 `max_int_bits` 检查。自举前端与 native Host Builtins 使用 `HostRange`/`HostBadArg` 等宿主异常族。
- 标准向量：`fnv1a64([]) = 14695981039346656037`、`fnv1a64([97]) = 12638187200555641996`、`fnv1a64("foobar") = 9625390261332436968`。

## 内建函数
| 函数 | 作用 | 备注 |
|---|---|---|
| `print(...)` | 输出任意数量参数，以单空格分隔，并换行 | `print()` 输出空行；CLI 写到 stdout，宿主可选择 sink |
| `len(x)` | 求长度 | 支持 Array、Tuple、Dictionary、Set、String、Range |
| `assert(condition, message?)` | 条件失败时抛出可捕获 `AssertionError` | 消息参数惰性求值 |
| `range(stop)` / `range(start, stop)` / `range(start, stop, step)` | 构造整数 Range | `step` 不能为 0 |
`print` 不是字符串插值语法；需要把多个值拼成字符串时请使用 `+`，或使用下面的 `prompt` 模板。自举前端阶段 2 的动态 `print` 只支持 String、int、bool、Null 及对应的可空类型；float、Array、对象等仍会被拒绝，打印它们需要先转成支持的表示。
## 内建容器与 String 方法
当前只有 11 个方法：Array 的 `append`/`pop`，Dictionary 的 `get`/`keys`/`values`，Set 的 `add`/`remove`，以及 String 的 `split`/`trim`/`starts_with`/`ends_with`。完整签名与语义见[类型与容器](/docs/types-collections/)。自举前端阶段 2 目前已发射 Array 的 `append`/`pop` 与 String 的 `starts_with`/`ends_with`、标量索引和长度，其余方法和容器仍待补齐。
## prompt：带静态检查的模板插值
`prompt` 是语言内建的特殊表达式，不是 LLM 调用。它把字符串字面量中的 `{expr}` 在**当前作用域**求值并格式化，结果静态类型为 `String`：
```jadeer
func main() -> void:
    var name: String = "Jadeer"
    var hp: int = 10
    var s: String = prompt("Hello {name}, hp={hp}")
    print(s)
    var literal: String = prompt("braces {{x}} and }} done")
    print(literal)
```
输出：
```text
Hello Jadeer, hp=10
braces {x} and } done
```
规则：
- `prompt(...)` 必须恰好有一个参数，且必须是字符串字面量；不能传变量或拼接表达式（否则 `InvalidPromptTemplate`）。
- `{expr}` 是完整的 Jadeer 表达式，会按当前作用域做类型与名称检查；插值表达式不能是 `void` 或 `Task`，否则报 `InvalidPromptExpression`。
- `{{` 和 `}}` 分别输出字面量 `{` 与 `}`；反斜杠转义遵循普通字符串规则。
- 每个插值在运行时只求值一次；值按与 `print` 单值格式化一致的规则转换成字符串。
`prompt` 不是模型调用，也不会访问网络；真正的 AI 运行时是后置能力，详见[注解与工具元数据](/docs/annotations/)。
## std.async：只保留最小入口
Rust 参考实现目前只有 `std.async.spawn[T](task)` 与 `std.async.CancelledError`。`spawn` 需要显式的类型实参，并接收一次尚未启动的协程调用结果；`CancelledError` 直接继承 `BaseException`。没有 `std.async.sleep`、超时、任务组或用户取消 API。
```jadeer
std.async.spawn[int](some_coroutine())
```
原生 VM 提供 JTask/await/yield 的底层调度（以及 `jadeer-vm` 的 `--max-steps` 等限制），但当前 `jadeer-vm` 不驱动任务，含 `await`/`yield` 的程序会被视为非法的 VM 运行状态；自举编译器也还没有实现 async/signal。详见[异步与信号](/docs/async-signals/)。
## 尚未提供的标准库
下列内容在 Rust 参考实现的现阶段**不存在**，代码中引用会产生名称/导入/命名空间错误：
- `std.io`（stdin）、`std.math`（当前只有 `std.num.float_bits` 的位视图，不是数学函数库）、`std.time`、`std.random`、`std.net`、`std.http`、`std.json`、数据库客户端；
- `std.scene`、`Node`、帧循环、渲染、物理、输入、导出；
- `std.ai`、`LLM`、`Agent`、`ModelError`、`@model` 与真实模型 provider；
- 列表/字典的排序、切片、查找、迭代器协议等扩展方法。
想确认哪些能力会在何时补上，请看[路线图与限制](/docs/roadmap/)；想了解当前自举前端到底映射了哪些 API，请看[自举编译器](/docs/selfhost-compiler/)。
