---
title: 扩展教程：jadeer-collections 常用容器速览
description: jadeer-collections 的独立可运行教程：Queue、Deque、RingBuffer、LRUCache、Graph、BitSet、UnionFind 七种结构各一小段示例，组成 examples/jadeer_collections_tour；包含 staging/运行命令、预期输出、每段代码讲解与常见错误约定。
section: 示例
order: 6
updated: 2026-12-29
---

`jadeer-collections` 是纯 Jadeer 数据结构库，也是 `jadeer-ecs` 与桌面工具常用的基础扩展。参考页有完整 API；本页提供一份**可直接运行的控制台教程**，每个结构配一小段代码和断言，适合边跑边学。

完整教程代码：

- [examples/jadeer_collections_tour/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/jadeer_collections_tour/main.jde)

## 快速运行

`jadeer-collections` 位于 `S:\jadeer-libs\collections`。在仓库根：

```powershell
$stage = 'build\jadeer-collections-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src" | Out-Null
Copy-Item examples\jadeer_collections_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\collections\src\* "$stage\src" -Recurse -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

预期输出：

```text
COLLECTIONS_TOUR_PASS checks=10
```

> 如果本地库路径不同，替换 `S:\jadeer-libs\collections`。  
> 该库是纯 Jadeer，不需要 `jadeer-godot` 或 Godot 窗口。

## 1. Queue[T]：FIFO 队列

```jadeer
from src.queue import Queue

var q: Queue[int] = Queue[int].new()
q.push(10)
q.push(20)
print(q.pop(), q.pop(), q.is_empty())   # 10 20 true
```

- `push` 入队尾，`pop` 出队首
- 还提供 `peek()`、`size()`、`clear()`、`to_array()`、`drain()`
- 对空队列 `pop`/`peek` 会抛 `HostError`/`Host...`（按错误约定，消息为 `Queue is empty`）

## 2. Deque[T]：双端队列

```jadeer
from src.deque import Deque

var d: Deque[String] = Deque[String].new()
d.push_back("b")
d.push_front("a")
d.push_back("c")
print(d.pop_front(), d.pop_back(), d.size())   # a c 1
```

- 两端都可以 `push_*/pop_*`
- `front()/back()` 读端点但不移除
- `to_array()` 按从 front 到 back 顺序导出

## 3. RingBuffer[T]：固定容量环形缓冲

```jadeer
from src.ring_buffer import RingBuffer

var ring: RingBuffer[int] = RingBuffer[int].new(3)
ring.push(1)
ring.push(2)
ring.push(3)
print(ring.size(), ring.first(), ring.last(), ring.get(1))   # 3 1 3 2
```

- 构造时必须给正整数容量（`RingBuffer.new(0)` 抛 `RingBuffer capacity must be positive`）
- 适合滚动日志、最近 N 条采样、输入历史
- `size()/capacity()/is_full()/is_empty()` 与 `to_array()`；`get(i)` 越界抛错

## 4. LRUCache[K, V]：最近最少使用缓存

```jadeer
from src.lru_cache import LRUCache

var cache: LRUCache[String, int] = LRUCache[String, int].new(2)
cache.put("a", 1)
cache.put("b", 2)
cache.put("c", 3)                 # 淘汰最久未使用的 "a"
print(cache.get("a"))             # null
print(cache.get("c"))             # 3（并刷新 c 为最近使用）
print(cache.contains("b"))        # true（contains 不改变顺序）
```

- `get()` 命中会刷新 recency；`peek()` / `contains()` 不刷新
- `put` 超过容量自动淘汰最久未使用的 key
- `keys()` / `values()` 按从旧到新顺序返回
- 适合：文件内容缓存、Godot 句柄/资源缓存、请求结果缓存

## 5. Graph：有向加权图

```jadeer
from src.graph import Graph

var g: Graph = Graph.new()
g.add_edge(1, 2, 1.0)
g.add_edge(1, 3, 4.0)
g.add_edge(2, 3, 2.0)
g.add_edge(3, 4, 1.0)

print(g.node_count(), g.edge_count())   # 4 4
print(g.neighbors(1))                   # [2, 3]
print(g.bfs(1))                         # [1, 2, 3, 4]
print(g.has_cycle())                    # false
print(g.dijkstra(1))                    # {1: 0.0, 2: 1.0, 3: 3.0, 4: 4.0}
```

- 节点是 `int` 编号；`add_edge` 会自动创建不存在的端点
- `dfs` / `bfs` / `topological_sort` / `has_cycle` / `dijkstra`
- `topological_sort()` 在有环时返回 `null`；`edge_weight` 不存在返回 `null`
- 适合：依赖分析、菜单/流程导航、简单寻路、任务图

## 6. BitSet：位集合

```jadeer
from src.bitset import BitSet

var a: BitSet = BitSet.new(0)
a.set(1)
a.set(3)
a.set(7)
print(a.size(), a.count(), a.has(3), a.has(4), a.set_bits())   # 8 3 true false [1, 3, 7]

a.reset(3)
a.toggle(9)
var b: BitSet = BitSet.new(0)
b.set(1)
b.set(2)
print(a.union(b).set_bits())          # [1, 2, 7, 9]
print(a.intersection(b).count())      # 1
```

- 容量按机器字分块；`set(i)` 超容量时自动扩展
- 可做集合交并差、子集判断、权限/标签位掩码
- 适合：权限 flags、已访问集合、网格/图上的位标记

## 7. UnionFind：并查集

```jadeer
from src.union_find import UnionFind

var uf: UnionFind = UnionFind.new(5)
print(uf.union(0, 1), uf.union(1, 2))   # true true
print(uf.connected(0, 2))               # true
print(uf.connected(0, 3))               # false
print(uf.count(), uf.component_size(0)) # 3 3
```

- `union(a, b)` 合并两个组；已在同组返回 `false`
- `connected(a, b)` / `component_size(x)` / `count()`
- `reset(n)` 重新初始化；`DisjointSet` 是同一类的别名
- 适合：连通分量、聚类、最小生成树/Kruskal、集合合并

## 组合起来：为什么这些结构重要

- **Queue / Deque / RingBuffer** → 任务队列、撤销历史、最近日志、消息缓冲
- **LRUCache** → 最近使用的文件/资源缓存
- **Graph** → 依赖/导航/关系分析
- **BitSet / UnionFind** → 集合标记、分组、连通性
- **SparseSet** → `jadeer-ecs` 的 ComponentStore 基础思想（项目里也有实现）
- **PriorityQueue / IntPriorityQueue** → 调度器、事件队列

`jadeer-ecs` 本身是独立库，不强制依赖 collections；两者可以一起用于需要实体 + 高效容器的应用。

## 错误约定与注意

- 空 `Queue` / `Deque` / `PriorityQueue` / `RingBuffer` 的 `pop`、`peek`、`front`、`back` 等抛错，消息形如 `Queue is empty`
- `RingBuffer.new(0)` / `LRUCache.new(0)` 抛容量错误
- `Graph` / `BitSet` / `UnionFind` 的负下标/负大小按各自错误约定检查
- 泛型结构在 `new()` 时写出类型实参；`Graph`、`BitSet`、`UnionFind` 直接 `new()`
- 所有结构都是纯 Jadeer，不依赖 native 扩展，可在任何 Jadeer 程序/平台使用

完整 API 与错误表：[jadeer-collections：数据结构库](/docs/jadeer-collections/)。

相关页面：[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)、[扩展教程：jadeer-ecs 最小 ECS](/docs/tutorial-ecs-tour/)、[扩展与可选库](/docs/extensions/)
