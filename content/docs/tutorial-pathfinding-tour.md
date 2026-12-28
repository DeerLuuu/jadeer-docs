---
title: 扩展教程：jadeer-pathfinding 算法与平滑
description: jadeer-pathfinding 的可运行入门教程：用 examples/jadeer_pathfinding_tour 在带墙与泥地的网格上对比 BFS/DFS/Dijkstra/A*/Greedy/Bidirectional，学习 10/14 成本模型、启发式、统计与 string pulling 平滑；附带依赖库测试与边界。
section: 示例
order: 7
updated: 2026-12-29
---

这是 [`jadeer-pathfinding`](/docs/jadeer-pathfinding/) 的独立可运行教程，也是 [`jadeer-navigation`](/docs/jadeer-navigation/) 的底层依赖练习。它不打开窗口，直接输出路径与统计。

完整教程代码：

- [examples/jadeer_pathfinding_tour/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/jadeer_pathfinding_tour/main.jde)
- 库源码：`S:\jadeer-libs\pathfinding\src\`
- 库自带测试：`S:\jadeer-libs\pathfinding\tests\pathfinding_test.jde`

## 快速运行

```powershell
$stage = 'build\jadeer-pathfinding-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src" | Out-Null
Copy-Item examples\jadeer_pathfinding_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\pathfinding\src\* "$stage\src" -Recurse -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

预期输出：

```text
astar: steps=8 cost=100 visited=49 expanded=27
astar: (0,2) -> (1,2) -> (2,1) -> (3,0) -> (4,0) -> (5,0) -> (6,1) -> (7,2) -> (8,3)
dijkstra cost= 100 ; bfs steps= 8
greedy found= true ; bidir steps= 8
smoothed: (0,2) -> (4,0) -> (5,0) -> (8,3)
PATHFINDING_DEMO_OK
```

运行库测试：

```powershell
cd S:\jadeer-libs\pathfinding
S:\jadeer\build\Release\jadeer.exe run tests\pathfinding_test.jde --sema-root .
# PATHFINDING_TESTS_PASS checks=53
```

## 地图：墙与地形权重

教程代码：

```jadeer
var grid: Grid = Grid.new(9, 6)
for y in range(1, 5):
    grid.block(4, y)          # x=4 的墙，只留 y=0 和 y=5 两个口
grid.set_weight(2, 2, 3)      # 泥地：经过成本 x3
grid.set_weight(2, 3, 3)
var start: GridPos = GridPos.new(0, 2)
var goal: GridPos = GridPos.new(8, 3)
```

Grid 坐标：x 向右、y 向下；`key = y*width+x`。成本单位：

```text
正交一步 = 10 * 目的地格子权重
对角一步 = 14 * 目的地格子权重（约 sqrt(2)*10）
```

`grid.allow_diagonal` 默认 true；`grid.allow_corner_cut` 默认 false（对角移动要求两个相邻正交格都可通行）。设为 `allow_diagonal=false` 就是 4 邻域。

## 对比各算法

```jadeer
var best = astar(grid, start, goal)
var d = dijkstra(grid, start, goal)
var b = breadth_first(grid, start, goal)
var g = greedy_best_first(grid, start, goal)
var bi = bidirectional_bfs(grid, start, goal)
```

- **A***：`steps=8, cost=100, visited=49, expanded=27`
  - h 使用 octile 且与 10/14 成本自洽，路径最优且展开更少
- **Dijkstra**：同样 `cost=100`，没有启发式，用于验证 A* 结果
- **BFS**：最少步数 8（8 邻域时对角线算一步），报告成本仍是 100；迷宫寻路/棋盘常用
- **Greedy Best-First**：只按 h 扩展，通常更快但可能绕路/不最优——本图找到了路径
- **Bidirectional BFS**：两端交替扩展较小 frontier，最短步数；对较深目标通常访问更少
- 另有 `depth_first`（第一条路径，不保证最短）、`weighted_astar`（`astar(..., weight=2)`，更快但可能次优）

每条策略共享同一 Grid 邻域/权重规则，所以结果可比较。

## 启发式

```jadeer
from src.heuristics import manhattan, chebyshev, octile, zero
```

| 名称 | 函数 | 适用 / 说明 |
|---|---|---|
| `manhattan` | `10*(dx+dy)` | 4 邻域；8 邻域下可能高估 |
| `chebyshev` | `10*max(dx,dy)` | 8 邻域、对角成本 10 时精确 |
| `octile` | `10*max + 4*min` | 8 邻域、对角 14 的紧下界（默认） |
| `zero` | 0 | 退化为 Dijkstra |

A* 签名：`astar(grid, start, goal, heuristic="octile", weight=1)`。未知 heuristic 回退到 octile。

## 返回结果 `PathResult`

```jadeer
var r: PathResult = astar(grid, start, goal)
print(r.found, r.cost, r.steps(), r.visited, r.expanded)
```

- `found` / `path`（`Array[GridPos]`，含起终点）
- `cost`（整数成本）
- `visited` 发现的格子数、`expanded` 实际展开的格子数
- `algorithm` 名称
- `steps()` = 路径点数 − 1
- `describe()` 一行摘要
- 起终点阻塞/越界/不可达返回 `found=false`，不抛异常；`start==goal` 返回单点、cost 0

## 平滑：line of sight + string pulling

```jadeer
from src.smoothing import line_of_sight, simplify_path

var smooth: Array[GridPos] = simplify_path(grid, best.path)
```

本图原始路径有 9 个点，平滑后只有 4 个：

```text
(0,2) -> (4,0) -> (5,0) -> (8,3)
```

- `line_of_sight(grid, a, b)` 用 Bresenham 线逐步检查每个格子；对角/切角规则跟随 Grid 配置
- `simplify_path` 贪心保留锚点与视线可见的最远点；不增加点数，不修改原数组
- 适合让实体沿直线段移动；`jadeer-navigation.PathFollower` 可直接消费

## 通用加权图与 MinHeap

`src/graph.jde` 的 `WeightedGraph` 是整数节点 id、正整数边权的有向图（Dijkstra）：

```jadeer
var wg: WeightedGraph = WeightedGraph.new()
wg.add_edge(1, 2, 2)
wg.add_edge(2, 3, 3)
wg.add_edge(1, 3, 10)
wg.add_undirected(3, 4, 1)
var route: GraphPathResult = wg.dijkstra(1, 4)
```

- `add_edge` 有向；`add_undirected` 双向；重复边更新权重
- 返回 `GraphPathResult`：`found`、`nodes:Array[int]`、`cost`、`visited`、`expanded`
- 与 `jadeer-collections.Graph` 独立；本库不依赖 collections
- `src/priority_queue.jde` 的 `MinHeap` 同时被网格算法和导航流场复用

## 做完后

- 把算法与网格包装成 `GridNavigator`：见 [扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)
- 查看完整 API 与边界：[jadeer-pathfinding：寻路算法库](/docs/jadeer-pathfinding/)
- 想加入自己的算法：先写一个返回 `PathResult` 的模块函数，遵循相同的 `Grid.neighbors`/`step_cost` 语义即可参与对比

相关页面：[jadeer-pathfinding：寻路算法库](/docs/jadeer-pathfinding/)、[jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)、[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)、[扩展与可选库](/docs/extensions/)
