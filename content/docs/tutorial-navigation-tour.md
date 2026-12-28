---
title: 扩展教程：jadeer-navigation 四种导航方案
description: jadeer-navigation 的可运行教程：在同一个带墙和泥地的 9×6 网格上演示 GridNavigator（A* + string pulling）、FlowField（群体共享目标）、WaypointNavigator（命名路网 Dijkstra）与 PathFollower（连续移动）；含 staging/运行命令、输出、代码讲解、测试与选型建议。
section: 示例
order: 8
updated: 2026-12-29
---

本页是 [`jadeer-navigation`](/docs/jadeer-navigation/) 的实战教程：不先讲一堆概念，而是跑一个真实程序，依次看到**网格导航、流场、路点路由、路径跟随**四种方案在同一地图上的输出。

完整教程代码：

- [examples/jadeer_navigation_tour/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/jadeer_navigation_tour/main.jde)
- 导航库：`S:\jadeer-libs\navigation\src\`
- 依赖库（内嵌副本）：`S:\jadeer-libs\navigation\vendor\pathfinding\`
- 测试：`S:\jadeer-libs\navigation\tests\navigation_test.jde`（51 checks）
- 底层算法教程：[jadeer-pathfinding 算法与平滑](/docs/tutorial-pathfinding-tour/)（53 checks）

## 快速运行

导航库需要自己的 `src/` 加上 `vendor/pathfinding/`：

```powershell
$stage = 'build\jadeer-navigation-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src", "$stage\vendor\pathfinding" | Out-Null
Copy-Item examples\jadeer_navigation_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\navigation\src\* "$stage\src" -Recurse -Force
Copy-Item S:\jadeer-libs\navigation\vendor\pathfinding\* "$stage\vendor\pathfinding" -Recurse -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

预期输出：

```text
GridNavigator: found= true  raw_steps= 8  smoothed_steps= 3  cost= 100  smoothed= true
  points:  4  line_of_sight(start, first_smoothed_after_start) uses grid rules
FlowField: reachable= 50  start_distance= 100  dir=( 1 , 0 )
  path cells= 9
WaypointNavigator: found= true  cost= 20  steps= 3
PathFollower: pos= (4.0,0.0)  remaining= 2  finished= false
NAVIGATION_DEMO_OK
```

运行库测试：

```powershell
cd S:\jadeer-libs\navigation
S:\jadeer\build\Release\jadeer.exe run tests\navigation_test.jde --sema-root .
# NAVIGATION_TESTS_PASS checks=51
```

## 同一张地图

```jadeer
var grid: Grid = Grid.new(9, 6)
for y in range(1, 5):
    grid.block(4, y)              # 中间一堵墙，上下各有口
grid.set_weight(2, 2, 3)
grid.set_weight(2, 3, 3)          # 泥地代价 x3
var start: GridPos = GridPos.new(0, 2)
var goal: GridPos = GridPos.new(8, 3)
```

成本模型来自 `jadeer-pathfinding`：正交 `10*weight`、对角 `14*weight`。下面四种方案都使用它。

## 方案 1：GridNavigator（A* + string pulling）

```jadeer
from src.grid_navigator import GridNavigator

var grid_nav: GridNavigator = GridNavigator.new(grid)
var p = grid_nav.find_path(start, goal, "astar", true)
print(p.found, p.raw_steps, p.steps(), p.cost, p.smoothed)
```

输出：

```text
found=true  raw_steps=8  smoothed_steps=3  cost=100  smoothed=true
```

- `raw_steps=8`：原始 A* 每步一格的路径（9 个点）
- `steps()=3`：string pulling 后只剩 4 个路点；`raw_steps`/`cost`/`visited`/`expanded` 保留原始搜索结果
- `cost=100`：原始最优路线成本
- `set_movement(diagonal, corner_cut)` 控制 4/8 邻域与切角；`set_walkable` / `set_weight` 可动态改地图，下一次查询生效
- 其他策略：`"dijkstra"`、`"bfs"`、`"dfs"`、`"greedy"`、`"bidirectional"`、`"weighted_astar"`（`find_path(..., weight=2)`）
- 也可以直接 `astar_path/dijkstra_path/bfs_path(start, goal, smooth)`；`line_of_sight(a,b)` 检查直线可见

## 方案 2：FlowField（多单位共享目标）

```jadeer
from src.flow_field import FlowField

var flow: FlowField = FlowField.new(grid)
flow.build(goal)
print(flow.reachable_count(), flow.distance_at(0, 2), flow.direction_at(0, 2))
print(flow.path_from(start).size())
```

输出：

```text
reachable=50  start_distance=100  dir=(1,0)
path cells=9
```

- `build(goal)` 从目标反向 Dijkstra，生成 `integration` 到目标的积分成本与每格流向
- `direction_at(x, y)` 返回下一步 `[dx,dy]`（各分量 -1/0/1）；`[0,0]` = 已到达/阻塞/不可达
- `path_from(start)` 沿流场走到目标（与 A* 最优步数一致）
- 所有单位共享同一个 `FlowField`，**不用每个单位各跑 A***——适合 RTS、塔防、人群、巡逻
- 地图/地形变化后调用 `build(goal)` 重建
- 对角线向量为格步；如果需要速度归一化，在移动层处理

> 输出 `reachable=50` 是当前可达格子数（9×6=54，减去 4 个墙格）。

## 方案 3：WaypointNavigator（命名路网）

```jadeer
from src.waypoint_navigator import WaypointNavigator

var wp: WaypointNavigator = WaypointNavigator.new()
wp.add_waypoint("base", 0.0, 0.0)
wp.add_waypoint("bridge", 3.0, 0.0)
wp.add_waypoint("forest", 6.0, 0.0)
wp.add_waypoint("mine", 9.0, 3.0)
wp.add_link("base", "bridge", 10)
wp.add_link("bridge", "forest", 5)
wp.add_link("forest", "mine", 5)
wp.add_link("base", "mine", 100)       # 直达很贵

var route = wp.route("base", "mine")
print(route.found, route.cost, route.steps())
```

输出：

```text
found=true  cost=20  steps=3
```

- 路线 `base → bridge → forest → mine`，总路费 10+5+5=20（比直达 100 便宜）
- `add_link` 无向；`add_one_way` 有向且重复调用会更新权重
- `cost<0` 时默认用 `round(L1 距离*10)`，至少 1；推荐显式指定道路类型成本
- `route` 返回 `NavRoute`：`ids`、`names`、`points:Array[NavPoint]`、`cost`、`visited`、`expanded`
- `nearest_waypoint(x, y)` 按 L1 找最近路点名；重名 `add_waypoint` 保留 id 只更新坐标
- 适合世界地图、房间/传送门图、手工路网；内部是 `WeightedGraph` + 整数 Dijkstra

## 方案 4：PathFollower（沿路径连续移动）

```jadeer
from src.path_follower import PathFollower

var follower: PathFollower = PathFollower.new(0.0, 2.0, 3.0, 0.01)
follower.set_grid_path(p.points)
var pp = follower.advance(2.0)
print(pp.to_text(), follower.remaining_waypoints(), follower.finished)
```

输出：

```text
pos=(4.0,0.0)  remaining=2  finished=false
```

- `set_grid_path(p.points)` 直接消费 `GridNavigator` 的平滑路径；`set_path(route.points)` 可消费路点路由
- 若首点等于当前位置，会自动从下一个点开始
- `advance(dt)` 每帧消耗 `speed*dt` 的 **L1 距离**（`abs(dx)+abs(dy)`），可跨过多个路点；到达终点后 `finished=true` 并停在终点
- 不依赖 sqrt、Godot 或浮点物理引擎；适合简单 2D 移动、回合动画、测试
- 这是路径跟随，不是局部避障：地图/障碍变化后请重新寻路并设置新路径；需要平滑转向/碰撞时由上层移动系统处理

## 方案怎么选

| 场景 | 方案 |
|---|---|
| 单个/少量单位，带墙体与地形权重的格子地图 | `GridNavigator`（A*/Dijkstra/Weighted A* + 平滑） |
| 迷宫最短步数、棋盘回合移动 | `GridNavigator` 的 `bfs`（或底层 `breadth_first`） |
| 大量单位追同一个目标（RTS/塔防/人群） | `FlowField` |
| 城镇、房间、传送门、道路网络 | `WaypointNavigator` |
| 实体沿既有路径移动 | `PathFollower` |
| 只想要纯算法/自定义网格结构 | 直接依赖 `jadeer-pathfinding` |

## 测试覆盖（51 checks）

`tests/navigation_test.jde` 覆盖：

- GridNavigator：A* == Dijkstra 成本、策略记录、统计、平滑 flag/线段可见性、多策略、阻塞起点、动态开墙与权重、4 邻域、切角规则
- FlowField：build、可达数、goal 距离 0、沿流场路径、路径起终点、非零方向、goal/阻塞方向 0、阻塞起点、两个共享单位、阻塞目标拒绝、改图后重建
- WaypointNavigator：注册/重名更新、无向/有向边、最短路成本与名字顺序、最近路点、缺失路点拒绝、一方向权重更新、坐标读取
- PathFollower：路径初始化、分段移动、到达终点、finished 保持、消费路点路由

底层算法另由 `jadeer-pathfinding/tests/pathfinding_test.jde` 的 53 checks 覆盖（BFS/DFS/Dijkstra/A*/Weighted A*/Greedy/Bidirectional、启发式、切角、不可达、平滑、WeightedGraph、MinHeap）。

## 自己的扩展方向

- 在 `FlowField` 上增加“多个目标/阵营流场”
- 给 `WaypointNavigator` 增加传送门互斥/开关状态
- 用 `PathFollower` 驱动 `jadeer.godot` 的 `ColorRect` 或 `jadeer-ecs` 实体
- 用地形权重表达道路/雪地/沼泽，配合 `Weighted A*` 调速度
- 在 `jadeer-pathfinding` 增加自己的可替换启发式或算法（返回 `PathResult` 即可复用 GridNavigator 比较框架）

## 边界

- 纯 Jadeer，无 Godot/native/FFI，核心整数运算
- 没有 navmesh 自动生成、3D、JPS、HPA*/分层、动态局部避障、流场动态障碍增量更新、多线程
- `FlowField` 地图变化后必须重建；`WaypointNavigator` 需手工添加路点/边
- `PathFollower` 不处理碰撞、转向平滑、爬坡/惯性

相关页面：[jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)、[jadeer-pathfinding：寻路算法库](/docs/jadeer-pathfinding/)、[扩展教程：jadeer-pathfinding 算法与平滑](/docs/tutorial-pathfinding-tour/)、[渐进式游戏教程：遗迹寻宝](/docs/tutorial-godot-navigation-demo/)、[扩展与可选库](/docs/extensions/)
