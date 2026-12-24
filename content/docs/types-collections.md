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

常用方法：

| 方法 | 说明 |
|---|---|
| `s[i]` | 取第 `i` 个字符 |
| `s + t` | 拼接字符串 |
| `s.starts_with(prefix)` | 是否以 `prefix` 开头 |
| `s.ends_with(suffix)` | 是否以 `suffix` 结尾 |
| `x in s` | 是否包含子串 `x` |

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
```

| 方法 | 说明 |
|---|---|
| `xs.append(value)` | 在末尾添加一个元素 |
| `xs.pop()` | 删除并返回末尾元素 |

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

```jadeer
var scores: Dictionary[String, int] = {"alice": 90, "bob": 80}
var ks: Array[String] = scores.keys()
var vs: Array[int] = scores.values()
print(ks[0], vs[0])       # alice 90
print(scores.get("carol", 0))     # 0
```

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
