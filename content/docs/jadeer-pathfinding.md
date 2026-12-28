---
title: jadeer-pathfinding：寻路算法库
description: 纯 Jadeer 的通用寻路算法库（jadeer-navigation 的底层依赖）：Grid 障碍与地形权重、Manhattan/Chebyshev/Octile/Zero 启发式、BFS/DFS/Dijkstra/A*/Weighted A*/Greedy/Bidirectional BFS、line-of-sight 与 string pulling、WeightedGraph Dijkstra、MinHeap；含完整 API、成本模型、运行测试与边界。
section: 工程与参考
order: 14
updated: 2026-12-29
---

`jadeer-pathfinding` 是纯 Jadeer 的通用寻路算法库，也是 [`jadeer-navigation`](/docs/jadeer-navigation/) 的依赖。它不包含 UI、路点管理或流场——只专注可复用的网格/加权图算法与路径后处理。

- 本地目录：`S:\jadeer-libs\pathfinding`
- 内嵌副本：`jadeer-navigation/vendor/pathfinding/`
- 可运行教程：[扩展教程：jadeer-pathfinding 算法与平滑](/docs/tutorial-pathfinding-tour/)
- 独立仓库：`DeerLuuu/jadeer-pathfinding`

## 运行

在本目录：

```powershell
jadeer run main.jde --sema-root .
jadeer run tests\pathfinding_test.jde --sema-root .
```

预期：

```text
PATHFINDING_DEMO_OK
PATHFINDING_TESTS_PASS checks=53
```

## 成本模型

整数成本，单位缩放 10，避免浮点 sqrt 和精度问题：

| 移动 | 成本 |
|---|---:|
| 正交一步 | `10 * destination_weight` |
| 对角一步 | `14 * destination_weight` |

- `Grid` 的 `weights[]` 为整数 `>=1`，默认 1；`set_weight(x, y, w)` 表示地形代价（道路 1、草地 2、泥地 5…）
- `Grid.allow_diagonal`（默认 `true`）控制 4/8 邻域
- `Grid.allow_corner_cut`（默认 `false`）：对角移动要求两个相邻正交格都可通行
- BFS/DFS 按步数探索（忽略权重），结果 `cost` 仍按上述模型计算
- Dijkstra/A* 按真实整数成本优化；Weighted A* 的 `weight>1` 是速度/最优性权衡

## 网格

```jadeer
from src.grid import Grid, GridPos

var grid: Grid = Grid.new(9, 6)
grid.block(4, 1)
grid.set_weight(2, 2, 3)
var start: GridPos = GridPos.new(0, 2)
var goal: GridPos = GridPos.new(8, 3)
```

`Grid` 字段与方法：

```text
width, height, cells:Array[bool], weights:Array[int],
allow_diagonal=true, allow_corner_cut=false

in_bounds(x,y) / is_blocked(x,y) / is_walkable(x,y) / is_walkable_pos(pos)
block(x,y) / unblock(x,y) / set_blocked(x,y,bool) / clear_blocked()
weight_at(x,y) / set_weight(x,y,int) / reset_weights()
pos_at(key) / neighbors(pos)         # neighbors 返回可通行邻格（按对角/切角规则过滤）
step_cost(from_x,from_y,to_x,to_y)   # 相邻格一步成本
step_cost_pos(a,b) / path_cost(path)
```

`GridPos(x, y)` 提供 `equals(other)`、`key(width)`、`to_text()`。网格坐标 x 向右、y 向下；`key = y*width+x`。

## 启发式

`src/heuristics.jde`，单位与 Grid 成本一致（10/14）：

| 函数 | 公式 | 适用 |
|---|---|---|
| `manhattan(a,b)` | `10*(dx+dy)` | 4 邻域 |
| `chebyshev(a,b)` | `10*max(dx,dy)` | 8 邻域（对角成本 10） |
| `octile(a,b)` | `10*max + 4*min` | 8 邻域、对角成本 14（默认，最紧） |
| `zero(a,b)` | 0 | 让 A* 等价于 Dijkstra |

`heuristic_value(name, a, b)` 供 A* 内部使用；未知 name 回退到 octile。

## 算法

`src/algorithms.jde`。所有函数返回 `PathResult`：

```text
found:bool
path:Array[GridPos]     # start..goal
cost:int
visited:int             # 发现（discovered）的格子数
expanded:int            # 实际展开的格子数
algorithm:String
steps():int             # path.size()-1
describe():String
```

| 函数 | 说明 |
|---|---|
| `breadth_first(grid,start,goal)` | BFS；最少步数（不加权）；O(V+E) |
| `depth_first(grid,start,goal)` | DFS；按邻居顺序找到第一条路径，不保证最短 |
| `dijkstra(grid,start,goal)` | 权重最短路；无启发式 |
| `astar(grid,start,goal,heuristic="octile",weight=1)` | 默认 A*；weight>1 为 Weighted A* |
| `greedy_best_first(grid,start,goal,heuristic="octile")` | 仅按 h 扩展；快但可能非最优 |
| `bidirectional_bfs(grid,start,goal)` | 双向 BFS（每轮扩展较小 frontier）；最短步数 |
| `find_with(grid,start,goal,strategy="astar",heuristic="octile",weight=1)` | 按字符串选择策略；未知回退 A* |

约定：

- 起点/终点越界或被阻塞 → `found=false`，不抛异常
- 不可达 → `found=false`
- `start == goal` → 单点路径，cost 0
- 所有算法共享 `Grid` 的障碍、权重、对角/切角配置
- 返回的路径都包含起点和终点，且每格可通行

## 平滑（string pulling）

```jadeer
from src.smoothing import line_of_sight, simplify_path

if line_of_sight(grid, GridPos.new(0, 0), GridPos.new(5, 5)):
    print("clear line")
var smooth: Array[GridPos] = simplify_path(grid, result.path)
```

- `line_of_sight(grid, a, b)`：Bresenham 线经过的每个格子都必须可通行；遵守 `allow_diagonal` / `allow_corner_cut`
- `simplify_path(grid, path)`：贪心保留起点、锚点与终点，只在有视线时合并中间点；不增加点数、不修改原数组
- 平滑后的路径适合交给 `PathFollower` 或让实体沿直线段移动

## 通用加权图

`src/graph.jde` 的 `WeightedGraph` 是整数节点 id、正整数边权的有向图，提供 Dijkstra。与 `jadeer-collections.Graph` 相互独立（不互相依赖）。

```text
add_node(id)->bool
add_edge(src,to,weight=1)->bool           # 有向；重复边更新权重
add_undirected(a,b,weight=1)
has_node / has_edge / edge_weight / neighbors / nodes / node_count / edge_count / clear
dijkstra(start, goal) -> GraphPathResult
```

`GraphPathResult`：`found`、`nodes:Array[int]`、`cost`、`visited`、`expanded`、`steps()`。

用于 `jadeer-navigation` 的 `WaypointNavigator`；也可做依赖图/道路网的简单最短路。

## 最小堆

`src/priority_queue.jde` 导出 `MinHeap`：`push(item, priority: int)`、`pop() -> int`、`size()`、`is_empty()`、`clear()`。所有搜索与流场共用它。

## 示例输出

`main.jde` 在 9×6 带墙与泥地的地图上从 (0,2) 到 (8,3) 运行：

```text
astar: steps=8 cost=100 visited=49 expanded=27
astar: (0,2) -> (1,2) -> (2,1) -> (3,0) -> (4,0) -> (5,0) -> (6,1) -> (7,2) -> (8,3)
dijkstra cost= 100 ; bfs steps= 8
greedy found= true ; bidir steps= 8
smoothed: (0,2) -> (4,0) -> (5,0) -> (8,3)
PATHFINDING_DEMO_OK
```

## 边界

- 仅 2D 网格和整数正权图；没有 JPS、Bellman-Ford/负权、3D、navmesh、流场/路点管理
- `Grid` 为稠密数组，适合中小地图；超大/稀疏世界可在外部分块后使用多个 Grid 或 `WeightedGraph`
- `WeightedGraph.dijkstra` 无 A* 启发式
- 没有多目标/路径缓存/动态重规划策略（由 `jadeer-navigation` 或使用方组合）

相关页面：[jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)、[扩展教程：jadeer-pathfinding 算法与平滑](/docs/tutorial-pathfinding-tour/)、[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[扩展与可选库](/docs/extensions/)
