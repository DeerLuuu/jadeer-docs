---
title: 类型与容器
description: Jadeer 的整数、浮点数、Unicode 字符串，以及数组、字典、集合、元组、惰性 Range 与泛型容器的用法。
section: 语言指南
order: 4
updated: 2026-12-27
---

Jadeer 的标量类型有 `int`、`float`、`bool` 与 `String`；常用容器有 `Array`（数组）、`Dictionary`（字典）、`Set`（集合）和 `Tuple`（元组）。容器都是**类型化**的：元素类型在声明时必须确定——可以写类型标注，也可以由非空字面量推断；空字面量 `[]` / `{}` 推断不出元素类型，必须写出标注。编译器会检查放进去的每一个值。另有只读、惰性的整数范围 `Range`。

| 容器 | 有序 | 可修改 | 允许重复 | 典型用途 |
|---|---|---|---|---|
| `Array[T]` | 是 | 是 | 是 | 一系列同类型的值 |
| `Dictionary[K, V]` | 是（插入顺序） | 是 | 键唯一 | 键到值的映射 |
| `Set[T]` | 是（首次出现顺序） | 是 | 否 | 不重复的值 |
| `Tuple[...]` | 是 | 否 | 是 | 一组固定数量的值 |

本页是速查参考；如果想跟着步骤写出完整程序，请从[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)开始。

## 基本类型

### 整数与浮点数

`int` 是任意精度整数；`float` 是 64 位双精度浮点数。

```jadeer
var count: int = 42
var ratio: float = 0.75
```

**赋值时不隐式转换。** 把 `int` 直接赋给 `float` 变量（或反过来）是 `TypeMismatch` 编译错误：

```jadeer
var f: float = 1       # TypeMismatch: cannot assign int to float
var i: int = 1.5       # TypeMismatch: cannot assign float to int
```

需要换类型时使用显式的 `float(x)`、`int(x)` 等转换函数，见[标准库的转换函数](/docs/stdlib/#转换函数)。

**运算和比较时会做数值提升。** 只要一侧是 `float`，另一侧就按 `float` 计算；`/` 总是返回 `float`（`int / int` 也是）。`//` 和 `%` 在两侧都是 `int` 时返回 `int`，否则返回 `float`。比较运算始终返回 `bool`：

| 表达式 | 结果 |
|---|---|
| `7 / 2` | `3.5`（`float`） |
| `7 // 2` | `3`（`int`） |
| `7 % 2` | `1`（`int`） |
| `1 + 2.0` | `3.0`（`float`） |
| `7 // 2.0` | `3.0`（`float`） |
| `1 == 1.0` | `true`（`bool`） |

`//` 与 `%` 对负数向下取整：`-7 // 2` 是 `-4`，`-7 % 2` 是 `1`。除数为零（`int` 或 `float` 的 `/`、`//`、`%`）是 VM 运行时错误 `div-zero`，退出码 5，不能捕获。

### 布尔值与字符串

```jadeer
var ok: bool = true
var name: String = "Jadeer"
```

字符串是不可变的 Unicode 文本。`len` 返回 **Unicode 标量（码点）** 的个数，而不是字节数或字形簇数；下标也按标量计，`s[i]` 得到一个只含单个标量的 `String`：

```jadeer
var s: String = "你好, Jadeer"
print(len(s))      # 10
print(s[0])        # 你
```

```jadeer
var s: String = "Hello, Jadeer"
print(s[0])                      # H
print(s + "!")                   # Hello, Jadeer!
print(s.starts_with("Hello"))    # true
print(s.ends_with("Jadeer"))     # true
print("Jade" in s)               # true
```

字符串的方法不会修改原字符串：返回新字符串的方法与 `String` 不可变一致，`split` 返回新数组。

:::warning 字符串下标越界或为负
`s[i]` 只接受 `0 <= i < len(s)`。越界（如 `"abc"[5]`）或负数（如 `"abc"[-1]`）都会抛出宿主异常 `HostRange`：未捕获时以 `Uncaught HostRange: str.at: range` 终止（退出码 1），可用 `except HostRange` / `except HostError` 捕获。`s[-1]` 不是“最后一个字符”。
:::

:::warning 内建方法只接受位置实参
`String`、`Array`、`Dictionary` 的内建方法都不接受关键字实参，包括带默认值的 `strip_edges(left=true, right=true)`、`substr(from, len=-1)` 与 `merge(other, overwrite=false)`。默认值只能通过省略尾部实参或传入位置实参表达；写 `strip_edges(left = false)` 会报 `UnknownKeywordArgument`。普通函数的关键字调用规则见[调用语法](/docs/call-syntax/)。
:::

### 字符串的查找与判断

| 调用 | 返回 | 说明 |
|---|---|---|
| `s.contains(x)` | `bool` | 是否包含子串 `x`；`x in s` 等价，`x not in s` 取反 |
| `s.find(x)` | `int` | `x` 第一次出现的起始标量下标；未找到返回 `-1` |
| `s.rfind(x)` | `int` | `x` 最后一次出现的起始标量下标；未找到返回 `-1` |
| `s.starts_with(prefix)` / `s.ends_with(suffix)` | `bool` | 前缀 / 后缀判断 |

`begins_with` 是 `starts_with` 的别名，两者行为完全相同。空串作为查找目标时，`find("")` 返回 `0`，`rfind("")` 返回 `len(s)`。

```jadeer
var s: String = "hello world"
print(s.contains("wor"), s.contains("xyz"))    # true false
print(s.find("o"), s.rfind("o"), s.find("xyz")) # 4 7 -1
print("éa".find("a"))                          # 1（按标量计，不是字节下标）
```

### 字符串的修改与转换

| 调用 | 返回 | 说明 |
|---|---|---|
| `s.replace(what, with)` | `String` | 把所有不重叠的 `what` 替换为 `with` |
| `s.to_upper()` / `s.to_lower()` | `String` | 转大写 / 小写，**仅 ASCII** |
| `s.substr(from, len=-1)` | `String` | 从标量下标 `from` 开始取 `len` 个标量；`-1` 表示到末尾 |
| `s.left(n)` / `s.right(n)` | `String` | 左 / 右起 `n` 个标量 |
| `s.repeat(count)` | `String` | 重复 `count` 次 |
| `s.join(parts)` | `String` | 用 `s` 作分隔符连接 `Array[String]` |
| `s.split(delimiter)` | `Array[String]` | 按分隔符切分成数组 |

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

- `substr`：`from < 0` 或 `from > len(s)` 返回空串；省略 `len` 或 `len < 0` 取到末尾；`len` 超过剩余长度时截到末尾。例如 `"Hello".substr(-1)` 是 `""`，`"Hello".substr(9)` 是 `""`，`"Hello".substr(2, -5)` 是 `"llo"`。
- `left` / `right`：`n <= 0` 返回空串；`n >= len(s)` 返回整个字符串，不会报错。
- `repeat`：`count <= 0` 返回空串。
- `replace`：`what` 为空串时原样返回；匹配从左到右、不重叠，例如 `"aaa".replace("aa", "b")` 得到 `"ba"`。
- `join`：空数组得到空串，只有一个元素时得到该元素本身。
- 以上方法的位置参数类型是精确的，例如 `s.split(1)` 报 `CallArgumentType`。

`split` 的边界情况：

| 调用 | 结果 | 说明 |
|---|---|---|
| `"a,b,c".split(",")` | `['a', 'b', 'c']` | 正常切分 |
| `"a,,b,".split(",")` | `['a', '', 'b', '']` | 保留空段与尾空段 |
| `"".split(",")` | `['']` | 空串包含一个空段 |
| `"abc".split("")` | `['a', 'b', 'c']` | 空分隔符按标量拆分 |
| `"".split("")` | `[]` | 空串按空分隔符拆分为零段 |
| `"a--b--".split("--")` | `['a', 'b', '']` | 分隔符可以是多个字符 |

:::note 大小写与空白只处理 ASCII
`"été".to_upper()` 得到 `"éTé"`，重音字符保持不变。`trim` 系列只去除六种 ASCII 空白：空格、`\t`、`\n`、`\r`、`\x0b`（U+000B，垂直制表）、`\x0c`（U+000C，换页）；Unicode 空白（如 U+00A0 不换行空格、U+3000 全角空格）不会被去掉。`trim_chars(chars)` 不同，它把 `chars` 视为一组 Unicode 标量，去掉两侧出现在这组标量中的字符。
:::

:::note 字符串放大操作的上限
`replace`、`repeat`、`join` 的结果超过 16 MiB（16,777,216 字节 UTF-8）时，会抛出宿主异常 `HostRange`（可用 `except HostRange` / `except HostError` 捕获；未捕获时退出码 1）。`split`、`trim` 系列、`substr`、`left` / `right` 与大小写转换不会生成比输入更大的文本，不受这个上限影响。
:::

### 去除首尾

| 调用 | 返回 | 说明 |
|---|---|---|
| `s.trim()` | `String` | 去除两侧的 ASCII 空白 |
| `s.trim_start()` / `s.trim_end()` | `String` | 只去除左侧 / 右侧 |
| `s.strip_edges(left=true, right=true)` | `String` | 按两个布尔开关去除两侧 ASCII 空白 |
| `s.trim_chars(chars)` | `String` | 去除两侧出现在 `chars` 中的字符（按 Unicode 标量匹配） |
| `s.trim_start_chars(chars)` / `s.trim_end_chars(chars)` | `String` | 只去除左侧 / 右侧 |

```jadeer
print("[" + "  hi  ".trim() + "]")                  # [hi]
print("[" + "  hi  ".trim_start() + "]")            # [hi  ]
print("[" + "  hi  ".trim_end() + "]")              # [  hi]
print("[" + "  hi  ".strip_edges(false) + "]")      # [  hi]
print("[" + "  hi  ".strip_edges(true, false) + "]") # [hi  ]
print("[" + "xxhixx".trim_chars("x") + "]")         # [hi]
```

这里的“空白”指 ASCII 的空格、`\t`、`\n`、`\r`、`\x0b`（U+000B，垂直制表）、`\x0c`（U+000C，换页）六种。`strip_edges` 的两个开关只能按位置传入；只写 `strip_edges(false)` 等价于 `strip_edges(false, true)`。

### 遍历字符串

`for` 按 Unicode 标量遍历字符串，每轮得到一个单标量的 `String`：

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

标量不是字形簇：组合字符与 ZWJ 序列不会被合并。`"e\u0301"`（字母 `e` 加组合重音）长度为 `2`、迭代两轮；`"\r\n"` 也是两个标量、两轮；空串零轮。中文与单个 emoji 标量不会被拆成字节：

```jadeer
var t: String = "a😀b"
print(len(t), t[1])     # 3 😀
```

## 数组

数组保存一列同一静态类型的值，长度可以变化。数组方法同样只接受位置实参。

### 数组的创建

```jadeer
var xs: Array[int] = [3, 1, 2]
var names: Array[String] = []
```

### 数组的读取与修改

下标从 `0` 开始。

```jadeer
var xs: Array[int] = [3, 1, 2]
print(xs[0])        # 3
xs[1] = 9           # xs 现在是 [3, 9, 2]
xs[0] += 10         # xs 现在是 [13, 9, 2]
```

:::danger 数组下标越界是 VM 运行时错误
正数越界（例如 `xs[len(xs)]`）会让程序以运行时错误 `range` 终止（退出码 5）；负数下标（例如 `xs[-1]`）以 `bad-value` 终止（同样是退出码 5）。它们不进入 `except`，也不能被捕获。访问前请先用 `len(xs)` 检查长度，并只使用非负下标。
:::

### 数组的添加与删除

```jadeer
var xs: Array[int] = [1, 2]
xs.append(3)            # xs 现在是 [1, 2, 3]
var last: int = xs.pop()    # last 为 3，xs 现在是 [1, 2]
xs.insert(0, 9)         # xs 现在是 [9, 1, 2]
var first: int = xs.pop_at(0)    # first 为 9，xs 现在是 [1, 2]
xs.erase(1)             # xs 现在是 [2]
xs.clear()              # xs 现在是 []
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `xs.append(value)` | `void` | 在末尾添加一个元素 |
| `xs.pop()` | `T` | 删除并返回末尾元素 |
| `xs.insert(pos, value)` | `void` | 在 `pos` 处插入 `value`，之后的元素后移 |
| `xs.pop_at(pos)` | `T` | 删除并返回 `pos` 处的元素 |
| `xs.erase(value)` | `void` | 删除第一个等于 `value` 的元素；不存在时不做任何事 |
| `xs.clear()` | `void` | 删除全部元素 |

:::warning 位置越界与空数组 pop
`insert` 的 `pos` 必须是 `0..len(xs)`，`pop_at` 的 `pos` 必须是 `0..len(xs)-1`；越界或负数会抛出宿主异常 `HostRange`（可用 `except HostRange` / `except HostError` 捕获；未捕获时退出码 1）。对空数组调用 `pop()` 也抛出 `HostRange`。
:::

### 数组的查找与判断

```jadeer
var xs: Array[String] = ["a", "b", "a"]
print(xs.size(), xs.is_empty())     # 3 false
print(xs.has("b"), xs.has("z"))     # true false
print(xs.find("a"), xs.find("z"))   # 0 -1
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `xs.size()` | `int` | 元素个数，与 `len(xs)` 相同 |
| `xs.is_empty()` | `bool` | 是否为空数组 |
| `xs.has(value)` | `bool` | 是否包含 `value`，与 `value in xs` 相同 |
| `xs.find(value)` | `int` | 第一个匹配元素的下标；未找到返回 `-1` |

### 数组的复制、切片与排序

```jadeer
var xs: Array[int] = [3, 1, 2]
var copy: Array[int] = xs.duplicate()
copy.append(4)
print(xs, copy)              # [3, 1, 2] [3, 1, 2, 4]

var part: Array[int] = xs.slice(0, 2)
print(part)                  # [3, 1]
part[0] = 99
print(xs[0])                 # 3（外层数组是新数组）

xs.reverse()
print(xs)                    # [2, 1, 3]
xs.sort()
print(xs)                    # [1, 2, 3]
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `xs.duplicate()` | `Array[T]` | 返回一个**浅拷贝**的新外层数组 |
| `xs.slice(begin, end)` | `Array[T]` | 返回 `[begin, end)` 范围内的新外层数组，也是浅拷贝 |
| `xs.reverse()` | `void` | 就地反转元素顺序 |
| `xs.sort()` | `void` | 就地升序排序；静态元素类型须为 `int`、`float`、`String` 或 `bool` |

`slice` 会把 `begin` 和 `end` 截到 `0..len(xs)`：负数按 `0`，超过长度按 `len(xs)`；`begin >= end` 时返回空数组：

```jadeer
print([1, 2, 3].slice(-1, 2))    # [1, 2]
print([1, 2, 3].slice(1, 99))    # [2, 3]
print([1, 2, 3].slice(2, 1))     # []
```

:::note duplicate 与 slice 是浅拷贝
它们只创建新的外层数组，元素仍指向同一批对象。元素本身若是数组或字典，通过副本修改该元素会同时反映到原数组：

```jadeer
var rows: Array[Array[int]] = [[1]]
var copy: Array[Array[int]] = rows.duplicate()
copy[0].append(2)
print(rows)          # [[1, 2]]
```
:::

:::note sort 的顺序与限制
`sort` 不稳定：相等的元素排序后的先后顺序不保证与原来一致；`float` 的 `NaN` 排在所有数之后；`false` 排在 `true` 之前；字符串按 UTF-8 字节（即 Unicode 标量码点）升序。元素类型为类、可空类型或类型参数的数组不能调用 `sort`：会报 `CallArgumentType`。
:::

### 遍历数组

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

### 数组的长度与成员测试

```jadeer
var xs: Array[int] = [1, 2, 3]
print(len(xs))          # 3
print(2 in xs)          # true
print(9 not in xs)      # true
```

数组的 `==` / `!=` 按顺序逐项比较：长度相同且每个对应元素都相等才为 `true`。例如 `[1, 2] == [1, 2]` 是 `true`，`[1, 2] == [2, 1]` 是 `false`。

## 字典

字典保存键值对，每个键对应一个值。键必须唯一，重复的键会更新原有的值。

:::warning 键与集合元素的类型限制
字典的键和集合的元素必须是可哈希值。当前实现中实际可用的是 `int`、`float`（不能是 `NaN`）、`bool` 与 `String`；请只用这四种类型作键或集合元素。

- `Array`、`Dictionary`、`Set`、`Range`、可空类型、`Callable` 等会被静态检查拒绝：字典键报 `UnhashableDictionaryKey`，集合元素报 `UnhashableSetElement`。
- 类、接口、枚举与元组能通过静态检查，但当前原生运行时不支持：类、接口、枚举值作键或集合元素时以 VM 运行时错误 `unhashable` 失败（退出码 5）；元组作字典键或集合元素时在发射阶段报 `EmitError`。
:::

### 字典的创建

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
```

空的字典写作 `{}`。编译器会根据变量声明中的类型判断它是字典还是集合。

```jadeer
var empty: Dictionary[String, int] = {}
```

### 字典的读取与修改

用方括号读写：

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
print(scores["alice"])     # 90

scores["bob"] = 85             # 修改已有的键
scores["carol"] = 70           # 添加新的键
scores["alice"] += 5           # 复合赋值
```

:::warning 读取不存在的键是 VM 运行时错误
`d["missing"]` 会让程序以运行时错误 `not-found` 终止（退出码 5），不能捕获。同样，`d["missing"] += 1` 也会失败，因为它需要先读取旧值。不确定键是否存在时，请用 `in` 判断或使用 `get`：

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
if "dave" in scores:
    print(scores["dave"])

var dave: int = scores.get("dave", 0)     # 键不存在时返回默认值
print(dave)                               # 0
```
:::

### 字典的方法

| 调用 | 返回 | 说明 |
|---|---|---|
| `d[key]` | `V` | 读取键对应的值；键不存在时是运行时错误 `not-found` |
| `d[key] = value` | — | 设置键对应的值 |
| `d.get(key, default)` | `V` | 键存在时返回对应的值，否则返回 `default` |
| `d.keys()` | `Array[K]` | 返回包含所有键的新数组（插入顺序） |
| `d.values()` | `Array[V]` | 返回包含所有值的新数组（插入顺序） |
| `d.size()` | `int` | 键值对个数，与 `len(d)` 相同 |
| `d.is_empty()` | `bool` | 是否为空字典 |
| `d.has(key)` | `bool` | 是否包含 `key`，与 `key in d` 相同 |
| `d.erase(key)` | `bool` | 删除 `key` 并返回 `true`；`key` 不存在时返回 `false` |
| `d.clear()` | `void` | 删除全部键值对 |
| `d.duplicate()` | `Dictionary[K, V]` | 返回一个**浅拷贝**的新字典 |
| `d.merge(other, overwrite=false)` | `void` | 并入 `other` 的键值对，见下文 |

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
var ks: Array[String] = scores.keys()
var vs: Array[int] = scores.values()
print(ks[0], vs[0])       # alice 90
print(scores.get("carol", 0))     # 0
print(scores.size(), scores.is_empty(), scores.has("bob"))    # 2 false true
print(scores.erase("carol"))       # false
ks.append("zzz")
print(scores.keys())               # ['alice', 'bob']（keys 是新数组，改它不影响字典）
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
- `other` 必须和当前字典具有相同的键值类型；`overwrite` 是 `bool`，只能按位置传入。
- 只合并一层，不递归；值如果是容器，两个字典会共享同一个容器。`duplicate()` 同样是浅拷贝：新的字典结构，但共享值对象。

### 遍历字典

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

### 字典的顺序

字典保持**插入顺序**。修改已有键的值不会改变它的位置：

```jadeer
var d: Dictionary[String, int] = {"x": 1, "y": 2}
d["x"] = 100
var ks: Array[String] = d.keys()
print(ks[0], ks[1])       # x y
```

### 字典的比较

两个字典相等，当且仅当它们包含相同的键值对，与顺序无关：

```jadeer
var a: Dictionary[String, int] = {"x": 1, "y": 2}
var b: Dictionary[String, int] = {"y": 2, "x": 1}
print(a == b)             # true
```

## 集合

集合保存不重复的值。它只提供 `add` 与 `remove` 两个方法；长度用 `len(s)`，成员测试用 `in`，判断为空用 `len(s) == 0`。

### 集合的创建

重复的元素会被自动去掉：

```jadeer
var seen: Set[int] = {3, 1, 2, 3, 1}
print(len(seen))          # 3
```

### 集合的添加与删除

```jadeer
var seen: Set[int] = {1, 2}
seen.add(9)                   # seen 现在是 {1, 2, 9}
seen.add(2)                   # 已存在，集合不变
var removed: bool = seen.remove(2)    # removed 为 true
var again: bool = seen.remove(2)      # again 为 false，元素已不存在
```

| 调用 | 返回 | 说明 |
|---|---|---|
| `s.add(value)` | `void` | 添加元素；已存在时不做任何事 |
| `s.remove(value)` | `bool` | 删除元素并返回 `true`；元素不存在时返回 `false` |

### 集合的成员测试

```jadeer
var seen: Set[int] = {1, 2, 9}
print(2 in seen)          # true
print(7 in seen)          # false
print(7 not in seen)      # true
```

### 遍历集合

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

集合的 `==` / `!=` 不看插入顺序：`{1, 2} == {2, 1}` 为 `true`。

:::note 集合没有下标
集合不能通过下标访问，`s[0]` 会产生 `NotIndexable` 编译错误。需要按位置访问时请改用数组。
:::

## 范围 Range

`Range` 表示一段按固定步长前进的整数序列。它是**惰性**的：只保存起点、终点与步长，不存储每个元素，所以 `Range(1000000000000)` 不会占用与范围成正比的内存。

```jadeer
var r: Range = Range(5)              # 0, 1, 2, 3, 4
var s: Range = Range(1, 10, 2)       # 1, 3, 5, 7, 9
var d: Range = Range(10, 0, -3)      # 10, 7, 4, 1

print(len(r), s, d)                  # 5 range(1, 10, 2) range(10, 0, -3)
print(r.start, r.stop, r.step)       # 0 5 1
for i in s:
    print(i)                         # 1 3 5 7 9
```

| 操作 | 返回 | 说明 |
|---|---|---|
| `Range(stop)` | `Range` | 从 `0` 到 `stop`（不含），步长 1 |
| `Range(start, stop)` | `Range` | 从 `start` 到 `stop`（不含），步长 1 |
| `Range(start, stop, step)` | `Range` | 按指定步长；`step` 不能为 0 |
| `len(r)` / `r.size()` | `int` | 元素个数（任意精度） |
| `r.is_empty()` | `bool` | 是否为空 |
| `r.has(x)` | `bool` | 是否包含整数 `x` |
| `r.start` / `r.stop` / `r.step` | `int` | 只读的起点、终点、步长 |
| `r[i]` | `int` | 第 `i` 个元素；`i` 必须非负且小于 `len(r)` |
| `r == s` / `r != s` | `bool` | 比较起点、终点与步长 |

- 构造参数必须是 1–3 个位置 `int` 实参。关键字实参（如 `Range(stop = 3)`）报 `UnknownKeywordArgument`；非 `int` 实参报 `CallArgumentType`。
- `Range` 不可修改：`r.start` 等字段是只读的，`r[i]` 只能读取。
- `r[i]` 支持任意精度的非负下标。越界下标报 VM 运行时错误 `range`（退出码 5），负数下标报 `bad-value`（同样是退出码 5）；这与数组下标的错误通道相同。
- `r == s` 是**结构相等**，按 `(start, stop, step)` 比较，而不是比较生成的元素集合。因此 `Range(0, 5, 2)` 与 `Range(0, 6, 2)` 都生成 `0, 2, 4`，但两者不相等。
- `Range` 不可哈希、没有排序方法，也不能写 `x in r`（`InvalidOperator`，提示改用 `Range.has`）；请用 `r.has(x)`。
- `for x in r` 惰性产出 `int`，不会先物化数组；超出 `i64` 的元素会自动用任意精度整数表示。`print(r)` 的格式为 `range(start, stop)`（步长为 1 时）或 `range(start, stop, step)`。

:::warning Range 与 range 是两个东西
小写 **`range(...)`** 是内建函数，**立即生成一个 `Array[int]`**；大写 **`Range(...)`** 才是惰性类型。

```jadeer
var a: Array[int] = range(3)         # 立即生成 [0, 1, 2]
var b: Range = Range(3)              # 惰性，只记录 0..3

print(a)                             # [0, 1, 2]
print(b)                             # range(0, 3)
```

`range` 只接受 1–2 个位置实参，生成步长为 1 的数组；零个或三个参数会以 `EmitError` 编译失败。实参应为 `int`：它不做参数类型检查，非 `int` 实参能通过编译但运行期会以 `bad-tag` 失败（退出码 5）。需要步长、超大范围或惰性遍历时请用 `Range`。
:::

:::danger 步长不能为零
`Range(0, 5, 0)` 会在**运行时**抛出可捕获的 `ValueError`（所有实参先求值，再检查步长）：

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

### 元组的创建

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

### 元组的读取

下标必须是**非负的编译期整数常量**，且小于元组长度：

```jadeer
var point: Tuple[int, String] = (7, "seven")
print(point[0])           # 7
print(point[1])           # seven
print(len(point))         # 2
```

```jadeer
var point: Tuple[int, String] = (7, "seven")
const SECOND: int = 1
print(point[SECOND])      # seven
```

用变量作下标会报 `TupleIndexNotConstant`（“tuple index must be a compile-time integer constant”）；负数或越界下标会报 `TupleIndexOutOfBounds`。

:::warning 元组不可修改
`t[0] = 9` 会产生 `AssignToTuple` 编译错误。需要修改内容时请改用数组。
:::

### 元组的嵌套

元组可以嵌套：

```jadeer
var nested: Tuple[int, Tuple[int, int]] = (3, (4, 5))
print(nested[1][0])       # 4
```

### 元组的成员测试与比较

```jadeer
var t: Tuple[int, int, int] = (1, 2, 3)
print(2 in t)             # true
print((1, "a") == (1, "a"))     # true
```

元组的 `==` / `!=` 按位置逐项比较，顺序敏感。

### 元组作为参数与返回值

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
`for x in t` 会产生 `UnsupportedSemanticFeature(TupleIteration)` 诊断（退出码 4）。请用常量下标逐个访问元素。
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

数组、字典和集合都是可变对象：赋值、传参、放进另一个容器或从字典取出，得到的都是同一个对象的别名。`Array` 的 `duplicate()` / `slice()` 与 `Dictionary` 的 `duplicate()` 只复制外层（浅拷贝）；需要独立的内层容器时必须逐层复制。

## 可空类型

在类型后加 `?` 表示这个值也可以是 `null`：

```jadeer
var hit: int? = 5
var miss: int? = null
```

未收窄的可空值不能直接访问成员或下标（`NullableAccess`），也不能直接参与算术等运算（`InvalidOperator`）。先用 `!= null` 判断或通过 `match` 收窄，再使用其值。完整规则见[函数与可空安全](/docs/functions-null-safety/)。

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
- 泛型**不变量**：`Box[Child]` 不能赋给 `Box[Parent]`，`Array[Child]` 不能赋给 `Array[Parent]`（`TypeMismatch`）。
- 可空：`T?`、`Box[int]?` 合法；`Box[int]?` 按 `!= null` 收窄后再访问成员。
- 上界：`T: Animal` 的 `T` 可以按 `Animal` 的成员使用；无界 `T` 只能做安全操作。
- 类型擦除：`Box[int]` 与 `Box[String]` 运行期是同一个类；`is`/`as` 只检查原始类，且目标带实参时源必须是 `any`。

完整的泛型函数、方法、trait/interface 与 `is`/`as` 规则见[泛型与抽象类型](/docs/generics-abstractions/)；教程中的逐步讲解见[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)。

## 函数值类型 Callable

`Callable` 是不透明类型，可以出现在变量、参数、返回类型、字段、`Array[Callable]` 等容器元素、泛型实参（`Box[Callable]`）、上界 `[T: Callable]` 与 `Callable?` 中。它没有类型参数、没有成员，也不可哈希：不能作字典键或集合元素（报 `UnhashableDictionaryKey` / `UnhashableSetElement`）。`print` 可以打印函数值，格式见[标准库的 print](/docs/stdlib/#print)。完整规则见[函数值、lambda 与闭包](/docs/closures/)。

## 任务类型 Task[T]

协程（函数体里有 `await` 的函数）被调用时返回 `Task[T]`，`T` 是它声明的返回类型。`Task[T]` 是一个普通的泛型类型，可以作容器元素、可空类型（`Task[T]?`）与泛型实参：

```jadeer
from std.async import yield_now

func one() -> int:
    await yield_now()
    return 1

func two() -> int:
    await yield_now()
    return 2

func main() -> void:
    var tasks: Array[Task[int]] = [one(), two()]
    var sum: int = 0
    for t in tasks:
        sum += await t
    print(sum, tasks)
    var a: Task[int] = one()
    var b: Task[int] = one()
    print(a == a, a == b)
```

```text
3 [<task>, <task>]
true false
```

- 任务按**身份**比较：同一个任务等于自己，两次调用得到两个不同的任务。
- `print` 显示 `<task>`；任务不可哈希，不能作字典键或集合元素，也不能直接作条件。
- 没有 `cancel` 之类的成员，也不支持 `is Task[T]` / `as Task[T]`；可空的 `Task[T]?` 要先收窄再 `await`。

任务的创建、等待、后台运行与事件循环见[异步：Task、await 与事件循环](/docs/async/)。

## 下一步

- [函数与可空安全](/docs/functions-null-safety/)：`T?`、`null` 与类型测试。
- [类与继承](/docs/classes/)：用类组织数据与行为。
- [标准库](/docs/stdlib/)：`print`、转换函数与 `std.*` 模块。
