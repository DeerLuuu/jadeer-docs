---
title: 类型与容器
description: 了解 Array、Tuple、Dictionary、Set、Range、String 的语义、方法与迭代规则。
section: 语言指南
order: 4
updated: 2026-12-21
---

Jadeer 的内建容器覆盖了本地程序最常用的数据组织方式。它们奉行三条一致的原则：**类型写清楚、内容语义可预期、缺失与越界通过可捕获异常暴露**。

:::note 实现路径 · 2026-12-21
完整容器语义由 Rust 参考实现支持。当前自举编译器主要发射 Array 的 `append`/`pop`、数组下标赋值与 String 的标量索引、`len`、`starts_with`/`ends_with`、`in` 子串测试；Dictionary、Set、Tuple 与其余容器方法尚未覆盖，`range` 仅支持 1–2 个参数。Rust oracle 在 12 月 20–21 日还新增了原始字节文件读写、`std.text` / `std.num` 的字节/位视图与 `std.bytes.concat/fnv1a64`（见[标准库](/docs/stdlib/)）。
:::

## Array[T]：可变序列

```jadeer
func main() -> void:
    var xs: Array[int] = [1, 2, 3]
    xs.append(4)
    print(len(xs))
    print(xs[0])
    var last: int = xs.pop()
    print(last, len(xs))
```

- 下标从 `0` 开始；越界或负索引在运行期抛出可捕获的 `IndexError`。
- `append(value)` 追加元素；`pop()` 移除并返回末尾元素，空数组上调用会在运行期出错。
- `+` 拼接两个同类数组并返回新数组；`in` / `not in` 检查元素；`==` 按内容比较。
- **引用语义**：赋值与传参会共享同一个底层数组。若不想共享，需要显式构造新数组。

## Tuple[...]：不可变定长序列

```jadeer
func main() -> void:
    var t: Tuple[int, String] = (1, "a")
    print(t[0], t[1])

func swap[A, B](a: A, b: B) -> Tuple[B, A]:
    return (b, a)
```

- `Tuple[T1, T2, ...]` 表示固定长度与逐位类型。
- `Tuple[T, ...]` 表示同类型可变长度元组，也是 `*args` 形参在函数体内的类型。
- `Tuple[]` 是空元组类型。
- 元组只支持下标读取与按元素相等，不提供可变操作；它也不是通用可迭代对象。

## Dictionary[K, V]：插入有序字典

```jadeer
func main() -> void:
    var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
    scores["carol"] = 70
    print(scores["alice"])
    print(scores.get("dave", 0))
    print(len(scores.keys()), len(scores.values()))
    for name in scores:
        print(name, scores[name])
```

- 键必须可哈希；`Array`、`Dictionary`、`Set` 等不能作为键，否则会触发 `UnhashableDictionaryKey` 类诊断。
- 用下标读取不存在的键会抛出可捕获的 `KeyError`；`get(key, default)` 在缺失时返回默认值。
- `keys()` 返回 `Array[K]`，`values()` 返回 `Array[V]`，都保持插入顺序。
- `for k in dict` 迭代的是键；`in` / `not in` 也测试键。
- 内容相等用 `==` 比较；字典是引用类型，赋值/传参共享底层对象。

## Set[T]：插入有序集合

```jadeer
func main() -> void:
    var s: Set[int] = {1, 2}
    s.add(3)
    print(s.remove(2))
    print(1 in s, 2 in s)
    print(len(s))
```

输出为 `true`、`true false`、`2`。集合保持插入顺序、无重复元素；`add` 添加，`remove` 返回该元素此前是否存在，`for` 遍历元素，`in` 测试成员，`==` 按集合内容比较。元素类型必须可哈希。

:::tip 空 {} 的类型如何确定
`{}` 既可能是空字典，也可能是空集合。没有期望类型时会报歧义；用显式类型标注消除歧义：
```jadeer
var empty_dict: Dictionary[String, int] = {}
var empty_set: Set[int] = {}
```
:::

## Range：整数范围

```jadeer
func main() -> void:
    for i in range(4):
        print(i)
    for j in range(1, 7, 2):
        print(j)
```

- `range(stop)`、`range(start, stop)`、`range(start, stop, step)` 三种形式。
- 可迭代，也可用 `len(range(...))` 求元素个数。
- `step` 为 `0` 会触发 `InvalidRangeStep` 诊断或运行期错误。

## String：不可变 Unicode 字符串

String 支持 `+` 拼接、`==` / `!=` 内容比较、`in` / `not in` 子串测试、`len(s)`、按 Unicode 标量下标读取，以及 `for ch in s` 遍历字符（每个元素是单字符 String）。

```jadeer
func main() -> void:
    var text: String = "  a,b,c  "
    print(text.trim())
    var parts: Array[String] = text.trim().split(",")
    print(parts)
    print(text.starts_with("  "))
    print(text.ends_with("  "))
```

## 内建方法速查

| 类型 | 方法 | 返回/作用 |
|---|---|---|
| `Array[T]` | `append(v)` | 追加元素，无返回值 |
| `Array[T]` | `pop()` | 移除并返回末尾元素 |
| `Dictionary[K, V]` | `get(k, default)` | 读取键；缺失时返回默认值 |
| `Dictionary[K, V]` | `keys()` | 按插入顺序返回键数组 |
| `Dictionary[K, V]` | `values()` | 按插入顺序返回值数组 |
| `Set[T]` | `add(v)` | 添加元素 |
| `Set[T]` | `remove(v) -> bool` | 是否存在并移除 |
| `String` | `split(sep) -> Array[String]` | 按分隔符切分 |
| `String` | `trim() -> String` | 去除首尾空白 |
| `String` | `starts_with(prefix) -> bool` | 前缀测试 |
| `String` | `ends_with(suffix) -> bool` | 后缀测试 |

:::note 标准库仍然很小
除了上表列出的 11 个方法，目前没有切片、排序、查找、迭代器协议等更丰富的内建 API。需要它们时，可以在 Jadeer 中自己实现；完整缺口见[标准库](/docs/stdlib/)与[路线图](/docs/roadmap/)。
:::

## 相等、成员测试与迭代

| 场景 | 语义 |
|---|---|
| `Array == Array`、`Tuple == Tuple`、`Dictionary == Dictionary`、`Set == Set` | 按内容比较 |
| `Array` 赋值 / 传参 | 共享底层数组（引用语义） |
| `in` / `not in` | Array 查元素，Dictionary 查键，Set 查元素，String 查子串 |
| `for` over Array | 元素值 |
| `for` over Dictionary | 键（插入顺序） |
| `for` over Set | 元素（插入顺序） |
| `for` over String | 单字符 String |
| `for` over Tuple | 不支持通用迭代 |

## 下一步

容器经常与类、模式匹配一起使用。继续阅读[类与继承](/docs/classes/)或[异常与模式匹配](/docs/exceptions-patterns/)。
