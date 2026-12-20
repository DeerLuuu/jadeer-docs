---
title: 类型与容器
description: 当前公开 Jadeer 子集的 int/float/bool/String/Array/range 与可空类型行为；Dictionary、Set、Tuple、泛型与完整容器方法尚未实现。
section: 语言指南
order: 4
updated: 2026-12-21
---

公开 Jadeer 自举编译器当前支持的值类型是 `int`、`float`、`bool`、`String`、`void`，容器只有 `Array[T]`，以及物化为 `Array[int]` 的 `range(...)`。**Dictionary、Set、Tuple 尚未纳入自举前端**；不存在 Rust 参考实现可用来运行这些类型。本页只描述当前公开子集。

## 基本类型

| 类型 | 说明 | 示例 |
|---|---|---|
| `int` | 整数值；支持负数、算术、比较与位运算（底层 native BigInt 支撑大整数和 64-bit 校验和结果） | `42`、`-7`、`fnv1a64(bytes)` |
| `float` | IEEE 754 binary64 浮点；十进制/科学记数法字面量正确舍入到 binary64，支持 ±0、次正规与 ±Inf | `3.14`、`1.0e3` |
| `bool` | `true` / `false` | `true` |
| `String` | UTF-8 字符串值；`+` 拼接；按 Unicode 标量索引与 `len` | `"Jadeer"`、`"A中😀"` |
| `Array[T]` | 同质元素的可变数组；`append`、`pop`、下标读写与 `len` | `[1, 2, 3]` |
| `T?` | 可空类型 | `int?`、`String?` |
| `void` | 无返回值 | `func main() -> void:` |

- `int` 与 `float` 不静默互相赋值；`/` 为真除法（结果 `float`），`//` 为整数除法。
- 当前只有 `Array`，没有 Dictionary、Set、Tuple、Range 类型、`Callable`、`Task` 或 `any`。
- `print` 只支持 String、int、bool、null 及其可空形式；**`print(float)` 尚不支持**，数组/对象打印也未实现。
- `int()` / `float()` / `bool()` / `String()` 转换、`abs` / `min` / `max`、`assert` 尚未纳入发射器。

## Array[T]

```jadeer
func main() -> void:
    var xs: Array[int] = [3, 1, 2]
    xs.append(4)
    var last: int = xs.pop()
    print(len(xs), xs[0], xs[2], last)
    xs[1] = 9
    print(xs[1])
```

当前支持：

- 数组字面量、下标读取与下标赋值（下标越界由 native VM 报告运行时错误）。
- `append(value)`：追加到末尾。
- `pop()`：移除并返回末尾元素；空数组上的 `pop` 有运行期检查；接收者只求值一次。
- `len(xs)`：数组长度。
- `for x in xs:` 遍历数组元素。
- `range(n)` / `range(a, b)`：生成 `Array[int]`，步长 +1，只支持 1–2 个参数。例如 `for i in range(4):` 遍历 `0, 1, 2, 3`。

当前不支持：

- 对数组元素使用复合赋值（`xs[i] += 1` 不合法；请写 `xs[i] = xs[i] + 1`）。
- 数组 `+` 拼接、切片/排序/反转/filter/map 等方法。
- 数组相等比较或 Array 的 `in` 成员测试不作为当前子集承诺；字符串的 `in`/`not in` 是支持的。
- 多维数组（`Array[Array[int]]`）与 `std.bytes.concat` 是支持的；但不存在 Tuple/Dictionary/Set 容器。

## String

```jadeer
func main() -> void:
    var s: String = "Hello, 中😀"
    print(len(s), s[0], s[1])
    print(s.starts_with("Hello"), s.ends_with("😀"))
    print("中" in s, "xyz" not in s)
```

- `len(s)` 按 Unicode 标量计数，`s[i]` 返回该位置的标量（单字符 String）；越界是运行时错误。
- `+` 拼接；`starts_with(prefix)` / `ends_with(suffix)`；`in` / `not in` 子串测试。
- 字符串字面量支持 UTF-8 原文（CJK、emoji、四字节标量、嵌入 `\0`）与 `\u` / `\U` 转义；`\n` 等转义可用。
- 当前没有 `split`、`trim`、`replace`、`substring`、`find` 等字符串方法，也没有模板插值/`prompt`。
- `len` 不接受 `String?`；null 值与 String 不能混用。
- `std.text.utf8_bytes` 可取得 UTF-8 字节数组；`std.bytes.fnv1a64` 可计算字节序列校验和。详见[标准库](/docs/stdlib/)。

## 可空类型 T?

```jadeer
func main() -> void:
    var maybe: int? = null
    if maybe == null:
        print("none")
    else:
        print("some", maybe)
```

- `T?` 可以接受 `T` 或 `null`；可空值支持相等比较与 print 的相应形式。
- nullable 类成员访问有部分 lowering 支持，但完整流敏感收窄、确定赋值与所有可空组合尚未完成；不要假设任意可空表达式都能自动收窄。
- `len(String?)` 等组合会被 Sema 拒绝。

## 尚未实现的容器（后续路线）

Dictionary、Set、Tuple 以及它们对应的字面量、下标、`len`、迭代、比较/打印、Sema/HIR/emitter 支持仍在下一阶段路线中，**当前公开版本不可用**。native 运行时底层虽有部分容器代码，但前端尚未把它们纳入语言。详见[路线图与限制](/docs/roadmap/)与[类型概览](/docs/language-overview/)。
