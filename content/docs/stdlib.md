---
title: 标准库
description: 当前公开 Jadeer 子集可用的标准模块：std.fs 文本与原始字节、std.env.args、std.text.utf8_bytes、std.num.float_bits、std.bytes.concat/fnv1a64；纯 native Host Builtins。
section: 语言指南
order: 9
updated: 2026-12-21
---

公开 Jadeer 仓库的标准库刻意保持很小：当前自举编译器只把 **`std.fs`、`std.env.args`、`std.text`、`std.num`、`std.bytes`** 的下列函数映射到 C11 native 运行时的 Host Builtins。没有 Rust 标准库或 Rust oracle；`std.async`、`std.io`、`std.math`、`std.time`、`std.random`、`std.net`、`std.http` 等命名空间在当前公开发布中不可用。

这些模块是**合成的标准模块**：不要求磁盘上存在 `std/fs.jde`、`std/bytes.jde` 等文件。当前只支持显式 `from std.<module> import <name>`（可加 `as` 别名）；`import std.bytes`、通配符导入与子路径导入仍不支持。

## 模块与导入

```jadeer
from std.env import args
from std.fs import read_text, write_text, read_bytes, write_bytes
from std.text import utf8_bytes
from std.num import float_bits
from std.bytes import concat, fnv1a64
```

用户模块也可按名称导入：`from utils import double`；在项目模式（`--sema-root`）下由自举编译器递归加载、lower、link 后写出单个镜像。支持点分模块路径、相对导入与用户模块的 `from mod import *`；模块别名成员访问尚未支持。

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
    print(len(text))
    print(text)
```

把程序编译为 `.jbc` 后在当前目录运行，输出为 `11`、`hello`、`world` 三行。`len(text)` 按 Unicode 标量计数。

字节与 UTF-8 / float 位视图示例：

```jadeer title="bytes-bits.jde"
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

- 路径相对于**当前进程工作目录**，不是 `.jde` 文件所在目录；程序拥有运行它的用户权限，没有路径沙箱。
- `read_text` 要求合法 UTF-8；`read_bytes` 不做 UTF-8 校验。I/O 失败、参数不合法、越界与上限问题通过 native 运行时/Host Builtins 的异常通道报告（如 `HostBadArg` / `HostRange` / `HostNotFound` / `HostIO`）；当前语言子集尚无语言级 `try/except`。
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

把程序编译为 `args.jbc` 后运行：

```powershell
.\build\Release\jadeer-vm.exe .\args.jbc -- hello world
```

`args()` 返回 `["hello", "world"]`，输出两参数与逐个值；`--` 之后的参数交给程序，不经过工具自身解析。每次调用 `args()` 都返回**新的** `Array[String]`，修改它不影响下一次调用。

## std.text 与 std.num：字节/位视图

| 模块 | 函数 | 签名 |
|---|---|---|
| `std.text` | `utf8_bytes` | `utf8_bytes(text: String) -> Array[int]` |
| `std.num` | `float_bits` | `float_bits(value: float) -> Array[int]` |

### std.text.utf8_bytes

- 返回输入字符串的精确 UTF-8 编码，数组每项在 `0..=255`；长度等于 UTF-8 **字节数**，不是 Unicode 标量数。
- 空串返回 `[]`；NUL 编码为单字节 `0`；不追加终止符、不写 BOM、不做 Unicode 规范化。
- 纯函数、无 I/O；每次调用返回新的 `Array[int]`。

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

这两个模块只支持显式 `from std.text import ...` / `from std.num import ...` 与别名；不提供 UTF-8 解码、字节序转换或浮点构造。

## std.bytes：拼接与 FNV-1a 64

`std.bytes` 用于自举编译器里最热的两个批量操作，随固定点于 2026-12-21 加入：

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

编译为 `.jbc` 并运行，输出为 `3 18027876433081418475`（`"ABC"` 的 FNV-1a 64 值）。规则：

- 两个函数的输入字节都必须在 `0..=255`；`concat` 返回**新数组**，不修改内层数组；`fnv1a64` 不分配数组、确定性、空输入返回 offset basis `14695981039346656037`。
- `concat` 在分配输出前检查输出长度与内存上限；`fnv1a64` 的结果按 native 整数规则表示。非法元素/参数由 native Host Builtins 通过异常通道报告。
- 标准向量：`fnv1a64([]) = 14695981039346656037`、`fnv1a64([97]) = 12638187200555641996`、`fnv1a64("foobar") = 9625390261332436968`、`fnv1a64("ABC") = 18027876433081418475`。

## 内建函数与当前映射

| 内建/标准模块函数 | 当前公开子集 |
|---|---|
| `print(...)` | 动态输出 String、int、bool、null 及其可空形式；多参数空格分隔，无参数输出空行；写到 stdout。**不接受 float、Array 或对象**（需先转成支持的表示） |
| `len(x)` | 当前支持 `Array` 与 `String`（String 按 Unicode 标量计数）；Dictionary/Set/Tuple 不存在 |
| `range(n)` / `range(a, b)` | 物化为 `Array[int]`，步长 +1，只支持 1–2 个参数 |
| `Array.append` / `pop` / 下标 | 支持；下标赋值只支持数组元素，不支持对元素的复合赋值；`pop` 空数组有运行期检查 |
| `String.starts_with` / `ends_with` / `in` / `not in` / 标量索引 | 支持；其他字符串方法（split/trim 等）当前不可用 |

自举编译器把上述标准函数映射到 `jadeer-vm` 默认注入的 26 项核心 Host Builtins 中的一部分（如 `fs.read_bytes`、`fs.write_bytes`、`fs.read_text`、`fs.write_text`、`proc.args`、`str.utf8_bytes`、`num.float_bits`、`bytes.concat`、`bytes.fnv1a64`）。其余底层 builtin（标准输出/错误、环境、时钟、`bc.save_file`、String/格式化 helpers 等）由 native API 或运行时使用，不等于对 Jadeer 源码公开了同名模块函数。

## 尚未提供

`std.io`（stdin/流）、`std.math`、`std.time`、`std.random`、`std.net`、`std.http`、`std.json`、`std.async`、`std.scene`、`std.ai` 都不存在。`print(float)`、`int()`/`float()`/`bool()`/`String()` 转换、`abs`/`min`/`max`、`assert`、闭包和语言级异常不在当前自举子集；没有 `prompt` 模板插值或注解工具元数据的执行语义。详见[语言概览](/docs/language-overview/)与[路线图与限制](/docs/roadmap/)。
