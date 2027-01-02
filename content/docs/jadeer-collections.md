---
title: jadeer-collections：数据结构库
description: 纯 Jadeer 实现的附加数据结构库：Queue、Deque、RingBuffer、PriorityQueue、IntPriorityQueue、LRUCache、Trie、Graph、SymbolGraph、BitSet、SparseSet、UnionFind 的用法、完整 API 与错误约定。
section: 工程与参考
order: 11
updated: 2026-12-27
---

`jadeer-collections` 是一个**纯 Jadeer** 编写的附加库：十一种常用数据结构（十个模块），只用语言核心与标准库，没有 native 代码，也不依赖 Jadeer 主仓库。它不是标准库的一部分，需要把源码放进自己的项目里再用。

- 源码仓库：[DeerLuuu/jadeer-collections](https://github.com/DeerLuuu/jadeer-collections)
- 每种结构一个模块，都在库的 `src/` 目录下：`queue.jde`、`deque.jde`、`ring_buffer.jde`、`priority_queue.jde`、`lru_cache.jde`、`trie.jde`、`graph.jde`、`symbol_graph.jde`、`bitset.jde`、`sparse_set.jde`、`union_find.jde`。

## 安装到项目

库的导入路径是 `from src.<模块> import <名字>`，所以要让 `src/` 位于项目的源码根（`--sema-root`）之下。最省事的做法是在项目根放一个 `jadeer.json`：

```text
myapp\
  jadeer.json
  main.jde
  src\                 ← 从库复制整个 src/ 目录
    queue.jde
    deque.jde
    ...
```

```json
{
  "semaRoot": "."
}
```

有了这个清单，`jadeer run main.jde`、`jadeer build`、`jadeer check` 会自动进入项目模式，不需要再写 `--sema-root`（见[项目结构](/docs/project-structure/)）。

也可以使用离线包管理：把库目录放在项目 `vendor/jadeer-collections/`，在项目 `jadeer.json` 中声明依赖 `"jadeer-collections": { "version": "0.1.0" }`，运行 `jadeer deps install`，然后直接使用 `from jadeer_collections.graph import Graph`。详见[离线包管理](/docs/package-management/)。

## 快速开始

```jadeer
from src.queue import Queue

func main() -> void:
    var q: Queue[int] = Queue[int].new()
    q.push(10)
    q.push(20)
    print(q.pop(), q.size())
```

```text
10 1
```

泛型结构在 `new()` 时写出类型实参；非泛型结构（`Graph`、`BitSet`、`UnionFind`）直接 `new()`。

## Queue[T]

先进先出队列。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空队列 |
| `push(v: T) -> void` | 入队 |
| `pop() -> T` | 出队；空队列抛 `ValueError` |
| `peek() -> T` | 查看队首，不移除；空队列抛 `ValueError` |
| `size() -> int` / `is_empty() -> bool` | 元素个数 / 是否为空 |
| `clear() -> void` | 清空 |
| `to_array() -> Array[T]` | 从队首到队尾的副本 |
| `drain() -> Array[T]` | 取出全部元素并清空 |

## Deque[T]

双端队列，两端都能进出。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空双端队列 |
| `push_front(v: T)` / `push_back(v: T)` | 从队首 / 队尾加入 |
| `pop_front() -> T` / `pop_back() -> T` | 从队首 / 队尾取出；空时抛 `ValueError` |
| `front() -> T` / `back() -> T` | 查看队首 / 队尾，不移除；空时抛 `ValueError` |
| `size()` / `is_empty()` / `clear()` | 同 `Queue` |
| `to_array() -> Array[T]` | 从队首到队尾的副本 |

```jadeer
from src.queue import Queue
from src.deque import Deque

func main() -> void:
    var q: Queue[int] = Queue[int].new()
    q.push(10)
    q.push(20)
    q.push(30)
    print(q.pop(), q.peek(), q.size())
    var d: Deque[String] = Deque[String].new()
    d.push_back("b")
    d.push_front("a")
    d.push_back("c")
    print(d.front(), d.back(), d.to_array())
    print(d.pop_front(), d.pop_back(), d.size())
    print(d.to_array())
```

```text
10 20 2
a c ['a', 'b', 'c']
a c 1
['b']
```

## RingBuffer[T]

固定容量的环形缓冲区；满了以后再 `push` 会**覆盖最旧的元素**，适合保存“最近 N 个”。

| 方法 | 说明 |
|---|---|
| `_init(capacity: int)` | 创建指定容量的缓冲区；容量必须为正数 |
| `capacity() -> int` / `size() -> int` | 容量 / 当前元素个数 |
| `is_empty() -> bool` / `is_full() -> bool` | 是否为空 / 是否已满 |
| `push(v: T) -> void` | 写入；已满时覆盖最旧元素 |
| `get(i: int) -> T` | 按逻辑下标读取（0 是最旧的）；越界抛 `ValueError` |
| `first() -> T` / `last() -> T` | 最旧 / 最新的元素；空时抛 `ValueError` |
| `to_array() -> Array[T]` | 从最旧到最新的副本 |
| `clear() -> void` | 清空 |

```jadeer
from src.ring_buffer import RingBuffer

func main() -> void:
    var ring: RingBuffer[int] = RingBuffer[int].new(3)
    ring.push(1)
    ring.push(2)
    print(ring.size(), ring.capacity(), ring.is_full(), ring.is_empty())
    ring.push(3)
    print(ring.first(), ring.last(), ring.get(1), ring.is_full())
    ring.push(4)
    print(ring.to_array())
```

```text
2 3 false false
1 3 2 true
[2, 3, 4]
```

## PriorityQueue[T] 与 IntPriorityQueue[V]

二叉堆实现的最小优先队列：每次 `pop` 取出“最优先”的元素。

`PriorityQueue[T]` 在创建时给出比较函数 `less: Callable`——`less(a, b)` 返回 `true` 表示 `a` 应排在 `b` 前面。

| 方法 | 说明 |
|---|---|
| `_init(less: Callable)` | 用比较函数创建空堆 |
| `push(v: T) -> void` | 加入元素 |
| `peek() -> T` / `pop() -> T` | 查看 / 取出最优先元素；空时抛 `ValueError` |
| `replace_top(v: T) -> T` | 用 `v` 替换堆顶并返回旧堆顶；空时抛 `ValueError` |
| `extend(values: Array[T])` / `build(values: Array[T])` | 追加一批元素 / 用一批元素重建堆 |
| `size()` / `is_empty()` / `clear()` | 同上 |
| `to_array() -> Array[T]` / `drain() -> Array[T]` | 堆内元素的数组（堆序，不保证排好序）/ 按 `pop` 顺序全部取出并清空 |

`IntPriorityQueue[V]` 不需要比较函数：每个元素带一个 `int` 优先级，数值小的先出。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空堆 |
| `push(value: V, priority: int) -> void` | 带优先级加入 |
| `peek() -> V` / `peek_priority() -> int` | 查看最优先元素 / 它的优先级；空时抛 `ValueError` |
| `pop() -> V` | 取出最优先元素；空时抛 `ValueError` |
| `replace_top(value: V, priority: int) -> V` | 替换堆顶并返回旧值 |
| `size()` / `is_empty()` / `clear()` / `to_array()` / `drain()` | 同 `PriorityQueue` |

```jadeer
from src.priority_queue import PriorityQueue, IntPriorityQueue

func by_len(a: String, b: String) -> bool:
    return len(a) < len(b)

func main() -> void:
    var pq: PriorityQueue[String] = PriorityQueue[String].new(by_len)
    pq.push("pear")
    pq.push("fig")
    pq.push("apple")
    print(pq.peek(), pq.size())
    print(pq.pop(), pq.pop(), pq.pop(), pq.is_empty())
    var ipq: IntPriorityQueue[String] = IntPriorityQueue[String].new()
    ipq.push("low", 5)
    ipq.push("high", 1)
    ipq.push("mid", 3)
    print(ipq.peek(), ipq.peek_priority())
    print(ipq.pop(), ipq.pop(), ipq.pop())
```

```text
fig 3
fig pear apple true
high 1
high mid low
```

比较函数是普通的 Jadeer 函数（也可以是 lambda）。`to_array()` 返回的是堆的内部顺序，需要有序结果请用 `drain()`。

## LRUCache[K, V]

容量固定的 LRU 缓存：超过容量时淘汰最久没有被使用的键。`get` 会把命中的键移到“最近使用”位置；`peek` 与 `contains` 不改变顺序。

| 方法 | 说明 |
|---|---|
| `_init(capacity: int)` | 创建缓存；容量必须为正数 |
| `capacity() -> int` / `size() -> int` / `is_empty() -> bool` | 容量 / 键的个数 / 是否为空 |
| `put(key: K, value: V) -> void` | 插入或更新；已有的键更新值并变为最近使用 |
| `get(key: K) -> V?` | 取值并标记为最近使用；不存在返回 `null` |
| `peek(key: K) -> V?` | 取值但不改变顺序；不存在返回 `null` |
| `contains(key: K) -> bool` | 是否存在（不改变顺序） |
| `remove(key: K) -> bool` | 删除；返回是否真的删掉了 |
| `keys() -> Array[K]` / `values() -> Array[V]` | 按从最久未用到最近使用的顺序返回 |
| `clear() -> void` | 清空 |

```jadeer
from src.lru_cache import LRUCache

func main() -> void:
    var cache: LRUCache[String, int] = LRUCache[String, int].new(2)
    cache.put("a", 1)
    cache.put("b", 2)
    cache.put("c", 3)
    print(cache.get("a"), cache.get("c"), cache.size(), cache.capacity())
    print(cache.contains("b"), cache.remove("b"), cache.remove("b"))
    cache.put("x", 10)
    cache.put("y", 20)
    print(cache.get("x"), cache.keys(), cache.values())
```

```text
null 3 2 2
true true false
10 ['y', 'x'] [20, 10]
```

容量是 2，放入 `c` 时淘汰了最早的 `a`，所以 `get("a")` 是 `null`。最后一行里 `get("x")` 把 `x` 变成最近使用，于是 `keys()` 从旧到新是 `y`、`x`。

## Trie[V]

前缀树，键是 `String`。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空前缀树 |
| `put(key: String, value: V) -> void` | 插入或更新 |
| `get(key: String) -> V?` | 精确查找；不存在返回 `null` |
| `contains(key: String) -> bool` | 是否包含键 |
| `starts_with(prefix: String) -> bool` | 是否有以 `prefix` 开头的键 |
| `keys_with_prefix(prefix: String) -> Array[String]` | 以 `prefix` 开头的全部键 |
| `keys() -> Array[String]` | 全部键 |
| `remove(key: String) -> bool` | 删除；返回是否真的删掉了 |
| `size() -> int` / `is_empty() -> bool` / `clear() -> void` | 键的个数 / 是否为空 / 清空 |

```jadeer
from src.trie import Trie

func main() -> void:
    var t: Trie[int] = Trie[int].new()
    t.put("cat", 1)
    t.put("car", 2)
    t.put("cart", 3)
    print(t.get("cat"), t.get("ca"), t.contains("car"), t.size())
    print(t.starts_with("ca"), t.starts_with("dog"), t.keys_with_prefix("ca"), t.keys())
    print(t.remove("car"), t.remove("car"), t.size())
```

```text
1 null true 3
true false ['cat', 'car', 'cart'] ['cat', 'car', 'cart']
true false 2
```

## Graph

用邻接表表示的有向加权图，节点是 `int` 编号。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空图 |
| `add_node(id: int) -> bool` | 加入节点；已存在返回 `false` |
| `add_edge(src: int, to: int, weight: float = 1.0) -> bool` | 加入有向边（不存在的端点会自动创建）；已存在返回 `false` |
| `has_node(id)` / `has_edge(src, to)` | 是否存在 |
| `remove_edge(src, to) -> bool` / `remove_node(id) -> bool` | 删除；返回是否真的删掉了 |
| `neighbors(id) -> Array[int]` / `degree(id) -> int` | 后继节点 / 出度 |
| `in_neighbors(id) -> Array[int]` / `in_degree(id) -> int` | 前驱节点 / 入度（内部维护反向邻接表） |
| `reverse() -> Graph` | 返回所有边方向相反的新图（保留节点和边权） |
| `edge_weight(src, to) -> float?` | 边权；没有这条边返回 `null` |
| `nodes() -> Array[int]` / `adjacency() -> Dictionary[int, Array[int]]` | 全部节点 / 邻接表 |
| `node_count() -> int` / `edge_count() -> int` / `is_empty() -> bool` / `clear()` | 计数与清空 |
| `bfs(start, max_depth = -1) -> Array[int]` / `dfs(start, max_depth = -1) -> Array[int]` | 从 `start` 出发的遍历；起点深度为 0，非负 `max_depth` 限制深度，负数不限制 |
| `topological_sort() -> Array[int]?` | 拓扑序；有环时返回 `null` |
| `has_cycle() -> bool` | 是否有向有环 |
| `dijkstra(start) -> Dictionary[int, float]` | `start` 到各可达节点的最短距离 |

```jadeer
from src.graph import Graph

func main() -> void:
    var g: Graph = Graph.new()
    g.add_edge(1, 2, 1.0)
    g.add_edge(1, 3, 4.0)
    g.add_edge(2, 3, 2.0)
    g.add_edge(3, 4, 1.0)
    print(g.node_count(), g.edge_count(), g.has_node(5), g.has_edge(1, 2))
    print(g.neighbors(1), g.degree(1), g.edge_weight(1, 3), g.edge_weight(3, 1))
    print(g.bfs(1), g.dfs(1), g.has_cycle(), g.topological_sort())
    print(g.dijkstra(1), g.nodes())
    print(g.add_edge(3, 1), g.has_cycle(), g.topological_sort())
    print(g.remove_edge(3, 1), g.remove_node(4), g.node_count(), g.edge_count())
    print(g.adjacency())
```

```text
4 4 false true
[2, 3] 2 4.0 null
[1, 2, 3, 4] [1, 2, 3, 4] false [1, 2, 3, 4]
{1: 0.0, 2: 1.0, 3: 3.0, 4: 4.0} [1, 2, 3, 4]
true true null
true true 3 3
{1: [2, 3], 2: [3], 3: []}
```

到节点 3 的最短距离是 3（经 1 → 2 → 3），不是直达的 4。边是有向的，所以 `edge_weight(3, 1)` 是 `null`。

## SymbolGraph

`src.symbol_graph` 提供带边类型的符号关系图 `SymbolGraph` 与元数据节点 `SymbolNode`，适合代码调用图、依赖图、影响范围查询。

- 节点使用 String 符号 ID；内部映射到 `Graph` 的 int 节点
- 每种关系 `kind`（`calls` / `references` / `imports` / `implements` 等）单独建图
- 同时维护反向图
- `add_edge` 端点不存在时自动创建占位 `SymbolNode`
- `bfs/reverse_bfs/dfs/reverse_dfs` 均支持 `max_depth`

常用 API：

```text
add_node(node: SymbolNode) -> bool
add_edge(kind, source: String, target: String, weight = 1.0) -> bool
neighbors(symbol_id, kind) / reverse_neighbors(symbol_id, kind)
callers(symbol_id) / callees(symbol_id)
references(symbol_id) / referenced_by(symbol_id)
imports(symbol_id) / imported_by(symbol_id)
implementations(symbol_id) / implementers(symbol_id)
bfs(symbol_id, kind, max_depth = -1) -> Array[String]
reverse_bfs(...) / dfs(...) / reverse_dfs(...)
remove_edge(kind, source, target) / remove_node(symbol_id)
edge_count(kind = "") / has_edge(kind, source, target) / edge_weight(...)
```

```jadeer
from src.symbol_graph import SymbolNode, SymbolGraph

var sg: SymbolGraph = SymbolGraph.new()
var n: SymbolNode = SymbolNode.new()
n.id = "sym:demo:main::demo_fsm"
n.kind = "function"
sg.add_node(n)
sg.add_edge("calls", "sym:demo:main::demo_fsm", "sym:demo:main::_check")
print(sg.callees("sym:demo:main::demo_fsm"))
print(sg.callers("sym:demo:main::_check"))
```

## BitSet

位集合，下标是非负整数。`_init(bits = 0)` 给出初始容量，超出容量的 `set` 会自动扩展。

| 方法 | 说明 |
|---|---|
| `_init(bits: int = 0)` | 创建；`bits` 是初始容量（非负） |
| `size() -> int` / `capacity() -> int` / `resize(bits: int) -> void` | 当前位数 / 容量 / 调整位数 |
| `set(i)` / `reset(i)` / `toggle(i)` | 置 1 / 清 0 / 取反 |
| `has(i) -> bool` | 第 `i` 位是否为 1 |
| `count() -> int` | 为 1 的位数 |
| `any() -> bool` / `none() -> bool` / `is_empty() -> bool` | 是否有任一位置位 / 没有位置位 / `size()` 为 0 |
| `clear() -> void` | 全部清 0 |
| `set_bits() -> Array[int]` | 全部为 1 的下标（升序） |
| `union(other)` / `intersection(other)` / `difference(other)` | 返回新的 `BitSet` |
| `is_subset_of(other) -> bool` / `is_disjoint(other) -> bool` | 子集 / 不相交 |

```jadeer
from src.bitset import BitSet

func main() -> void:
    var a: BitSet = BitSet.new(0)
    a.set(1)
    a.set(3)
    a.set(7)
    print(a.size(), a.capacity(), a.count(), a.has(3), a.has(4), a.set_bits())
    a.reset(3)
    a.toggle(9)
    print(a.set_bits(), a.any(), a.none(), a.is_empty())
    var b: BitSet = BitSet.new(0)
    b.set(1)
    b.set(2)
    print(a.union(b).set_bits(), a.intersection(b).set_bits(), a.difference(b).set_bits())
    print(a.is_subset_of(a), a.is_disjoint(b), b.is_subset_of(a))
```

```text
8 8 3 true false [1, 3, 7]
[1, 7, 9] true false false
[1, 2, 7, 9] [1] [7, 9]
true false false
```

## SparseSet[T]

用整数 id 快速定位元素的集合：插入、删除、按 id 查找都是常数时间，同时保留插入顺序，适合按 densely 编号的实体做“按 id 查数据”。

| 方法 | 说明 |
|---|---|
| `_init()` | 创建空集合 |
| `insert(id: int, value: T) -> bool` | 插入；id 已存在时**替换值并返回 `false`** |
| `has(id)` / `contains(id)` | 是否存在 |
| `get(id: int) -> T?` | 取值；不存在返回 `null` |
| `remove(id: int) -> bool` | 删除；返回是否真的删掉了 |
| `id_at(i: int) -> int` / `value_at(i: int) -> T` | 按插入顺序的下标访问；越界抛 `ValueError` |
| `ids() -> Array[int]` / `values() -> Array[T]` | 按插入顺序的全部 id / 值 |
| `size()` / `is_empty()` / `clear()` | 同上 |

```jadeer
from src.sparse_set import SparseSet

func main() -> void:
    var s: SparseSet[String] = SparseSet[String].new()
    print(s.insert(10, "a"), s.insert(10, "dup"), s.insert(20, "b"), s.size())
    print(s.has(10), s.get(10), s.get(99), s.contains(20))
    print(s.ids(), s.values(), s.id_at(0), s.value_at(1))
    print(s.remove(10), s.remove(10), s.size(), s.is_empty())
```

```text
true false true 2
true dup null true
[10, 20] ['dup', 'b'] 10 b
true false 1 false
```

第二次 `insert(10, "dup")` 返回 `false`，但值已经换成 `"dup"`。

## UnionFind 与 DisjointSet

并查集：把 0 到 n−1 的编号分组，支持合并与“是否同组”查询。`DisjointSet` 是同一个类的别名，用法完全相同。

| 方法 | 说明 |
|---|---|
| `_init(n: int)` | 创建 n 个各自成组的元素 |
| `size() -> int` / `count() -> int` / `is_empty() -> bool` | 元素个数 / 组数 / 是否为空 |
| `find(x: int) -> int` | `x` 所在组的代表元；越界抛 `ValueError` |
| `union(a: int, b: int) -> bool` | 合并两个组；本来就在同一组时返回 `false` |
| `connected(a, b) -> bool` | 是否同组 |
| `component_size(x) -> int` | `x` 所在组的元素个数 |
| `reset(n: int) -> void` / `clear() -> void` | 重新初始化为 n 个单元素组 / 清空 |

```jadeer
from src.union_find import UnionFind, DisjointSet

func main() -> void:
    var uf: UnionFind = UnionFind.new(5)
    print(uf.size(), uf.count(), uf.find(0), uf.find(3))
    print(uf.union(0, 1), uf.union(1, 2), uf.connected(0, 2), uf.count())
    print(uf.union(0, 2), uf.component_size(0), uf.component_size(3))
    var ds: DisjointSet = DisjointSet.new(3)
    print(ds.union(0, 1), ds.connected(0, 1), ds.connected(0, 2), ds.count())
    uf.reset(4)
    print(uf.size(), uf.count(), uf.connected(0, 1))
```

```text
5 5 0 3
true true true 3
false 3 1
true true false 2
4 4 false
```

## 错误约定

库里的错误全部抛出语言异常 **`ValueError`**，可以用 `except` 捕获（这一点与标准库的宿主异常不同）：

| 触发 | 消息 |
|---|---|
| 对空的 `Queue` / `Deque` / `PriorityQueue` / `IntPriorityQueue` / `RingBuffer` 做 `pop`、`peek`、`front`、`back` 等 | `Queue is empty`、`Deque is empty`、`PriorityQueue is empty`、`IntPriorityQueue is empty`、`RingBuffer is empty` |
| `RingBuffer.get(i)`、`SparseSet.id_at(i)` / `value_at(i)`、`UnionFind.find(x)` 等下标越界 | `<类名> index out of range` |
| `RingBuffer.new(0)`、`LRUCache.new(0)` | `RingBuffer capacity must be positive`、`LRUCache capacity must be positive` |
| `BitSet` / `UnionFind` 用负数作为大小或下标 | `<类名> size must be non-negative`、`BitSet index must be non-negative` |

```jadeer
from src.queue import Queue

func main() -> void:
    var q: Queue[int] = Queue[int].new()
    try:
        q.pop()
    except ValueError as e:
        print("caught:", e.message)
```

```text
caught: Queue is empty
```

## 实现要点

- `Queue`、`Deque`、`RingBuffer` 都建立在 `Array` 之上；`PriorityQueue` 是二叉堆（比较器稳定），`IntPriorityQueue` 是整数优先级的最小堆。
- `LRUCache` 用字典加双向链表（链表用并行数组表示）；`Trie` 是前缀树；`Graph` 是邻接表。
- `BitSet` 按机器字分块存储；`SparseSet` 的插入、删除、查找都是常数时间；`UnionFind` 使用路径压缩与按秩合并。
- 所有容器存的是**引用**：放入的是对象或容器时，外面修改它会反映到结构里。`to_array()`、`keys()`、`values()` 返回的是新数组，但数组里的元素仍是原来的引用。

相关页面：[扩展与可选库](/docs/extensions/)、[项目结构](/docs/project-structure/)、[类型与容器](/docs/types-collections/)。
