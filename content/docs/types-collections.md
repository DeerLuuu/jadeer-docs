---
title: 类型与容器
description: Jadeer 的基本类型，以及数组、字典、集合、元组四种容器的用法。
section: 语言指南
order: 4
updated: 2026-12-24
---

Jadeer 提供四种容器：`Array`（数组）、`Dictionary`（字典）、`Set`（集合）和 `Tuple`（元组）。它们都是**类型化**的：声明时必须指明元素类型，编译器会检查放进去的每一个值。

| 容器 | 有序 | 可修改 | 允许重复 | 典型用途 |
|---|---|---|---|---|
| `Array[T]` | 是 | 是 | 是 | 一系列同类型的值 |
| `Dictionary[K, V]` | 是（插入顺序） | 是 | 键唯一 | 键到值的映射 |
| `Set[T]` | 是（首次出现顺序） | 是 | 否 | 不重复的值 |
| `Tuple[...]` | 是 | 否 | 是 | 一组固定数量的值 |

## 基本类型

### 整数与浮点数

`int` 的大小不受限制。`float` 是 64 位浮点数。

```jadeer
var count: int = 42
var ratio: float = 0.75
```

整数与浮点数不会自动互相转换。`/` 总是返回 `float`，`//` 返回 `int`。

### 布尔值与字符串

```jadeer
var ok: bool = true
var name: String = "Jadeer"
```

字符串是 Unicode 文本。`len` 返回字符数（而非字节数），下标按字符取值：

```jadeer
var s: String = "你好, Jadeer"
print(len(s))      # 10
print(s[0])        # 你
```

字符串是**不可变**的：所有方法都返回新字符串，不会修改原字符串。下标与方法参数都按 Unicode 标量计，不是字节。

```jadeer
var s: String = "Hello, Jadeer"
print(s[0])                      # H
print(s + "!")                   # Hello, Jadeer!
print(s.starts_with("Hello"))    # true
print(s.ends_with("Jadeer"))     # true
print("Jade" in s)               # true
```

### 查找与判断

| 方法 | 说明 |
|---|---|
| `s.contains(x)` | 是否包含子串 `x` |
| `s.find(x)` | `x` 第一次出现的下标；未找到返回 `-1` |
| `s.rfind(x)` | `x` 最后一次出现的下标；未找到返回 `-1` |
| `s.starts_with(prefix)` / `s.ends_with(suffix)` | 前缀 / 后缀判断 |

`begins_with` 是 `starts_with` 的别名，两者行为完全相同。

```jadeer
var s: String = "hello world"
print(s.contains("wor"), s.contains("xyz"))    # true false
print(s.find("o"), s.rfind("o"), s.find("xyz")) # 4 7 -1
```

### 修改与转换

| 方法 | 说明 |
|---|---|
| `s.replace(what, with)` | 把所有 `what` 替换为 `with` |
| `s.to_upper()` / `s.to_lower()` | 转大写 / 小写（**仅 ASCII**） |
| `s.substr(from, len=-1)` | 从 `from` 开始取 `len` 个字符；`-1` 表示到末尾 |
| `s.left(n)` / `s.right(n)` | 左 / 右起 `n` 个字符；`n <= 0` 返回空串 |
| `s.repeat(count)` | 重复 `count` 次 |
| `"-".join(parts)` | 用 `-` 连接字符串数组 |
| `s.split(delimiter)` | 按分隔符切分成数组 |

```jadeer
var s: String = "Hello"
print(s.replace("l", "L"))         # HeLLo
print(s.to_upper(), s.to_lower())  # HELLO hello
print(s.substr(1, 3))              # ell
print(s.left(2), s.right(2))       # He lo
print(s.repeat(2))                 # HelloHello
print("-".join(["a", "b", "c"]))   # a-b-c
print("a,b,c".split(","))          # ['a', 'b', 'c']
```

:::note 大小写转换只处理 ASCII
`"été".to_upper()` 得到 `"éTé"`，重音字符保持不变。同理，`trim` 系列只去除 ASCII 空白。
:::

`split` 的几种边界情况：

| 调用 | 结果 | 说明 |
|---|---|---|
| `"a,b,c".split(",")` | `['a', 'b', 'c']` | 正常切分 |
| `"a,,b,".split(",")` | `['a', '', 'b', '']` | 保留空段与尾空段 |
| `"".split(",")` | `['']` | 空串产生一个空段 |
| `"abc".split("")` | `['a', 'b', 'c']` | 空分隔符按字符拆分 |

### 去除首尾

| 方法 | 说明 |
|---|---|
| `s.trim()` | 去除两侧的 ASCII 空白 |
| `s.trim_start()` / `s.trim_end()` | 只去除左侧 / 右侧 |
| `s.strip_edges(left=true, right=true)` | 按开关去除两侧 ASCII 空白 |
| `s.trim_chars(chars)` | 去除两侧出现在 `chars` 中的字符 |
| `s.trim_start_chars(chars)` / `s.trim_end_chars(chars)` | 只去除左侧 / 右侧 |

```jadeer
print("  hi  ".trim(), "|")          # hi |
print("  hi  ".trim_start(), "|")    # hi   |
print("xxhixx".trim_chars("x"), "|") # hi |
print("xxhixx".strip_edges(false), "|")  # xxhixx |
```

这里的“空白”指 ASCII 的空格、`\t`、`\n`、`\r`、`\v`、`\f` 六种。

### 遍历字符串

`for` 按字符遍历，每轮得到一个单字符的 `String`：

```jadeer
for c in "héllo":
    print(c)
```

```text
h
é
l
l
o
```

中文与 emoji 同样按字符处理，不会被拆成字节。

## 数组

数组保存一列同类型的值，长度可以变化。

### 创建

```jadeer
var xs: Array[int] = [3, 1, 2]
var names: Array[String] = []
```

### 读取与修改

下标从 `0` 开始。

```jadeer
var xs: Array[int] = [3, 1, 2]
print(xs[0])        # 3
xs[1] = 9           # xs 现在是 [3, 9, 2]
xs[0] += 10         # xs 现在是 [13, 9, 2]
```

:::danger 越界是运行时错误
读取不存在的下标会让程序以运行时错误 `range` 终止（退出码 5）。访问前请先用 `len(xs)` 检查长度。
:::

### 添加与删除

```jadeer
var xs: Array[int] = [1, 2]
xs.append(3)            # xs 现在是 [1, 2, 3]
var last: int = xs.pop()    # last 为 3，xs 现在是 [1, 2]
xs.insert(0, 9)         # xs 现在是 [9, 1, 2]
var first: int = xs.pop_at(0)    # first 为 9，xs 现在是 [1, 2]
xs.erase(1)             # xs 现在是 [2]
xs.clear()              # xs 现在是 []
```

| 方法 | 说明 |
|---|---|
| `xs.append(value)` | 在末尾添加一个元素 |
| `xs.pop()` | 删除并返回末尾元素 |
| `xs.insert(pos, value)` | 在 `pos` 处插入 `value`，之后的元素后移 |
| `xs.pop_at(pos)` | 删除并返回 `pos` 处的元素 |
| `xs.erase(value)` | 删除第一个等于 `value` 的元素；不存在时不做任何事 |
| `xs.clear()` | 删除全部元素 |

### 查找与判断

```jadeer
var xs: Array[String] = ["a", "b", "a"]
print(xs.size(), xs.is_empty())     # 3 false
print(xs.has("b"), xs.has("z"))     # true false
print(xs.find("a"), xs.find("z"))   # 0 -1
```

| 方法 | 说明 |
|---|---|
| `xs.size()` | 元素个数，与 `len(xs)` 相同 |
| `xs.is_empty()` | 是否为空数组 |
| `xs.has(value)` | 是否包含 `value`，与 `value in xs` 相同 |
| `xs.find(value)` | 第一个匹配元素的下标；未找到返回 `-1` |

### 复制、切片与排序

```jadeer
var xs: Array[int] = [3, 1, 2]
var copy: Array[int] = xs.duplicate()
copy.append(4)
print(xs, copy)              # [3, 1, 2] [3, 1, 2, 4]

var part: Array[int] = xs.slice(0, 2)
print(part)                  # [3, 1]
part[0] = 99
print(xs[0])                 # 3（切片是新数组）

xs.reverse()
print(xs)                    # [2, 1, 3]
xs.sort()
print(xs)                    # [1, 2, 3]
```

| 方法 | 说明 |
|---|---|
| `xs.duplicate()` | 返回一个新数组，与原数组互不影响 |
| `xs.slice(begin, end)` | 返回下标 `[begin, end)` 范围内元素组成的新数组 |
| `xs.reverse()` | 就地反转元素顺序 |
| `xs.sort()` | 就地升序排序；元素须同为 `int`、`float`、`String` 或 `bool` |

:::note sort 不稳定
相等的元素排序后顺序不保证与原来一致。`float` 的 `NaN` 会被排到末尾。
:::

### 遍历

```jadeer
var xs: Array[int] = [10, 20, 30]
for x in xs:
    print(x)
```

```text
10
20
30
```

### 长度与成员测试

```jadeer
var xs: Array[int] = [1, 2, 3]
print(len(xs))          # 3
print(2 in xs)          # true
print(9 not in xs)      # true
```

## 字典

字典保存键值对，每个键对应一个值。键必须唯一，重复的键会更新原有的值。

### 创建

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
```

空的字典写作 `{}`。编译器会根据变量声明中的类型判断它是字典还是集合。

```jadeer
var empty: Dictionary[String, int] = {}
```

### 读取与修改

用方括号读写：

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
print(scores["alice"])     # 90

scores["bob"] = 85             # 修改已有的键
scores["carol"] = 70           # 添加新的键
scores["alice"] += 5           # 复合赋值
```

:::warning 读取不存在的键是运行时错误
`d["missing"]` 会让程序以运行时错误 `not-found` 终止（退出码 5）。同样，`d["missing"] += 1` 也会失败，因为它需要先读取旧值。不确定键是否存在时，请用 `in` 判断或使用 `get`：

```jadeer
if "dave" in scores:
    print(scores["dave"])

var dave: int = scores.get("dave", 0)     # 键不存在时返回默认值
```
:::

### 方法

| 方法 | 说明 |
|---|---|
| `d[key]` | 读取键对应的值 |
| `d[key] = value` | 设置键对应的值 |
| `d.get(key, default)` | 键存在时返回对应的值，否则返回 `default` |
| `d.keys()` | 返回包含所有键的新数组 |
| `d.values()` | 返回包含所有值的新数组 |
| `d.size()` | 键值对个数，与 `len(d)` 相同 |
| `d.is_empty()` | 是否为空字典 |
| `d.has(key)` | 是否包含 `key`，与 `key in d` 相同 |
| `d.erase(key)` | 删除 `key` 并返回 `true`；`key` 不存在时返回 `false` |
| `d.clear()` | 删除全部键值对 |
| `d.duplicate()` | 返回一个新字典，与原字典互不影响 |
| `d.merge(other, overwrite=false)` | 并入 `other` 的键值对，见下文 |

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
var ks: Array[String] = scores.keys()
var vs: Array[int] = scores.values()
print(ks[0], vs[0])       # alice 90
print(scores.get("carol", 0))     # 0
print(scores.size(), scores.is_empty(), scores.has("bob"))    # 2 false true
print(scores.erase("carol"))       # false
```

### 合并两个字典

`merge` 把另一个字典的键值对并入当前字典。是否覆盖已有键由第二个参数决定：

```jadeer
var a: Dictionary[String, int] = {"x": 1, "y": 2}
var b: Dictionary[String, int] = {"y": 20, "z": 30}

var c: Dictionary[String, int] = a.duplicate()
c.merge(b)
print(c)                  # {'x': 1, 'y': 2, 'z': 30}

c.merge(b, true)
print(c)                  # {'x': 1, 'y': 20, 'z': 30}
```

- 默认 `overwrite=false`：已有的键**保留原值**，只有新键被加入。
- `overwrite=true`：已有的键**改成新值**，但位置不变。
- 新键按 `other` 中的顺序追加到末尾。
- 只合并一层，不递归；值如果是容器，两个字典会共享同一个容器。

### 遍历

`for` 遍历字典时得到的是**键**：

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
for name in scores:
    print(name, scores[name])
```

```text
alice 90
bob 80
```

也可以遍历 `values()`：

```jadeer
for score in scores.values():
    print(score)
```

### 顺序

字典保持**插入顺序**。修改已有键的值不会改变它的位置：

```jadeer
var d: Dictionary[String, int] = {"x": 1, "y": 2}
d["x"] = 100
var ks: Array[String] = d.keys()
print(ks[0], ks[1])       # x y
```

### 比较

两个字典相等，当且仅当它们包含相同的键值对，与顺序无关：

```jadeer
var a: Dictionary[String, int] = {"x": 1, "y": 2}
var b: Dictionary[String, int] = {"y": 2, "x": 1}
print(a == b)             # true
```

## 集合

集合保存不重复的值。

### 创建

重复的元素会被自动去掉：

```jadeer
var seen: Set[int] = {3, 1, 2, 3, 1}
print(len(seen))          # 3
```

### 添加与删除

```jadeer
var seen: Set[int] = {1, 2}
seen.add(9)                   # seen 现在是 {1, 2, 9}
seen.add(2)                   # 已存在，集合不变
var removed: bool = seen.remove(2)    # removed 为 true
var again: bool = seen.remove(2)      # again 为 false，元素已不存在
```

| 方法 | 说明 |
|---|---|
| `s.add(value)` | 添加元素；已存在时不做任何事 |
| `s.remove(value)` | 删除元素并返回 `true`；元素不存在时返回 `false` |

### 成员测试

```jadeer
var seen: Set[int] = {1, 2, 9}
print(2 in seen)          # true
print(7 in seen)          # false
print(7 not in seen)      # true
```

### 遍历

集合按元素**首次出现的顺序**迭代：

```jadeer
var seen: Set[int] = {3, 1, 2}
for x in seen:
    print(x)
```

```text
3
1
2
```

:::note 集合没有下标
集合不能通过下标访问，`s[0]` 会产生 `NotIndexable` 诊断。需要按位置访问时请改用数组。
:::

## 范围 Range

`Range` 表示一段连续的整数。它是**惰性**的：不存储每个数，只记录起点、终点与步长，所以 `Range(1000000000000)` 不会占用与范围成正比的内存。

```jadeer
var r: Range = Range(5)              # 0, 1, 2, 3, 4
var s: Range = Range(1, 10, 2)       # 1, 3, 5, 7, 9
var d: Range = Range(10, 0, -3)      # 10, 7, 4, 1

print(len(r), s, d)                  # 5 range(1, 10, 2) range(10, 0, -3)
print(r.start, r.stop, r.step)       # 0 5 1
for i in s:
    print(i)                         # 1 3 5 7 9
```

| 操作 | 说明 |
|---|---|
| `Range(stop)` | 从 `0` 到 `stop`（不含），步长 1 |
| `Range(start, stop)` | 从 `start` 到 `stop`（不含），步长 1 |
| `Range(start, stop, step)` | 按指定步长 |
| `len(r)` / `r.size()` | 元素个数 |
| `r.is_empty()` | 是否为空 |
| `r.has(x)` | 是否包含 `x` |
| `r.start` / `r.stop` / `r.step` | 只读的起点、终点、步长 |
| `r[i]` | 第 `i` 个元素 |
| `r == s` / `r != s` | 比较起点、终点与步长 |

:::warning Range 与 range 是两个东西
小写的 **`range(...)`** 是早期提供的内建函数，**立即生成一个 `Array[int]`**；大写的 **`Range(...)`** 才是惰性类型。

```jadeer
var a: Array[int] = range(3)         # 立即生成 [0, 1, 2]
var b: Range = Range(3)              # 惰性，只记录 0..3

print(a)                             # [0, 1, 2]
print(b)                             # range(0, 3)
```

`range` 只接受 1–2 个参数，写 3 个会编译失败；需要步长时请用 `Range`。新写的循环建议一律使用 `Range`，尤其是范围很大的时候。
:::

:::danger 步长不能为零
`Range(0, 5, 0)` 会在**运行时**抛出可捕获的 `ValueError`：

```jadeer
try:
    var r: Range = Range(0, 5, 0)
    print(len(r))
except ValueError as e:
    print("caught:", e.message)      # caught: range step must not be zero
```
:::

## 元组

元组把固定数量的值组合在一起。它一旦创建就不能修改。

### 创建

```jadeer
var point: Tuple[int, String] = (7, "seven")
var pair: Tuple[int, int] = (1, 2)
```

单元素元组必须带一个尾逗号，否则会被当作普通的括号：

```jadeer
var single: Tuple[int] = (42,)     # 元组，长度为 1
var number: int = (42)             # 只是整数 42
var empty: Tuple[] = ()            # 空元组
```

### 读取

下标必须是**编译期常量**：

```jadeer
var point: Tuple[int, String] = (7, "seven")
print(point[0])           # 7
print(point[1])           # seven
print(len(point))         # 2
```

```jadeer
const SECOND: int = 1
print(point[SECOND])      # seven
```

:::warning 元组不可修改
`t[0] = 9` 会产生 `AssignToTuple` 诊断。需要修改内容时请改用数组。
:::

### 嵌套

元组可以嵌套：

```jadeer
var nested: Tuple[int, Tuple[int, int]] = (3, (4, 5))
print(nested[1][0])       # 4
```

### 成员测试与比较

```jadeer
var t: Tuple[int, int, int] = (1, 2, 3)
print(2 in t)             # true
print((1, "a") == (1, "a"))     # true
```

### 作为函数的参数与返回值

元组适合让函数返回多个值：

```jadeer
func min_max(xs: Array[int]) -> Tuple[int, int]:
    var lo: int = xs[0]
    var hi: int = xs[0]
    for x in xs:
        if x < lo:
            lo = x
        if x > hi:
            hi = x
    return (lo, hi)

func main() -> void:
    var result: Tuple[int, int] = min_max([4, 9, 2])
    print(result[0], result[1])     # 2 9
```

:::note 元组不能遍历
`for x in t` 会产生 `TupleIteration` 诊断。请用下标逐个访问元素。
:::

## 嵌套容器

容器的元素也可以是容器：

```jadeer
var grid: Array[Array[int]] = [[1, 2], [3, 4]]
print(grid[1][0])             # 3

var table: Dictionary[String, Array[int]] = {"odd": [1, 3], "even": [2]}
table["even"].append(4)       # table["even"] 现在是 [2, 4]
print(len(table["even"]))     # 2
```

字典里的数组与取出来赋给变量的数组是同一个对象，修改其中一处，另一处也会看到：

```jadeer
var table: Dictionary[String, Array[int]] = {"even": [2]}
var list: Array[int] = table["even"]
list.append(4)
print(len(table["even"]))     # 2
```

## 可空类型

在类型后加 `?` 表示这个值也可以是 `null`：

```jadeer
var hit: int? = 5
var miss: int? = null
```

可空类型的详细规则见[函数与可空安全](/docs/functions-null-safety/)。

## 泛型类型参数

容器的元素类型可以是类型参数（`T`）、泛型类实例或其他已定义类型。自己声明泛型类型时，类型参数写在声明名后的方括号里，上界用冒号：

```jadeer
class Box[T]:
    var items: Array[T] = []

func first[T](xs: Array[T], fallback: T) -> T:
    if len(xs) > 0:
        return xs[0]
    return fallback

func main() -> void:
    var b: Box[int] = Box[int].new()      # 类型实参必须显式写出
    b.items.append(1)
    print(first[int]([3, 4], 0))          # 3
```

- 类型实参**不推断**：`first([3, 4], 0)` 会报 `TypeArgumentCount`。
- 泛型**不变量**：`Box[Child]` 不能赋给 `Box[Parent]`；`Array[Child]` 不能赋给 `Array[Parent]`。
- 可空：`T?`、`Box[int]?` 合法；未收窄的可空值不能访问成员（`I?`/`Box[int]?` 同样按 `!= null` 规则收窄）。
- 上界：`T: Animal` 的 `T` 可以按 `Animal` 的成员使用；无界 `T` 只能做安全操作。
- 类型擦除：`Box[int]` 与 `Box[String]` 运行期是同一个类；`is`/`as` 只检查原始类且目标带实参时源必须是 `any`。

完整规则、泛型函数/方法/构造与 `is`/`as` 边界见[泛型与抽象类型](/docs/generics-abstractions/)。

## 下一步

- [函数与可空安全](/docs/functions-null-safety/)：`T?`、`null` 与类型测试。
- [类与继承](/docs/classes/)：用类组织数据与行为。

## 函数值类型 Callable（2026-12-24）

`Callable` 是不透明类型，可用于变量、参数、返回、字段、`Array[Callable]` 等容器元素、泛型实参（`Box[Callable]`）、上界 `[T: Callable]` 与 `Callable?`。它没有类型参数、没有成员、不可哈希。详见[函数值、lambda 与闭包](/docs/closures/)。
