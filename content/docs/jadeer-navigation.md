---
title: jadeer-navigation：导航与路径规划
description: 纯 Jadeer 的导航库，依赖 jadeer-pathfinding：GridNavigator（地形权重/策略/string pulling）、FlowField（群体共享积分场）、WaypointNavigator（命名路点网络）、PathFollower（连续移动），以及依赖嵌入方式、完整 API、测试与边界。
section: 工程与参考
order: 15
updated: 2026-12-29
---

`jadeer-navigation` 是建立在独立算法库 [`jadeer-pathfinding`](/docs/jadeer-pathfinding/) 之上的纯 Jadeer 导航库。它把常见寻路算法组合成**针对不同场景的导航方案**，不依赖 Godot、FFI、native 扩展或反射。

- 本地目录：`S:\jadeer-libs\navigation`
- 依赖：`S:\jadeer-libs\pathfinding`（内嵌于 `vendor/pathfinding/`）
- 可运行教程：[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)
- 真实窗口游戏教程：[示例教程：遗迹寻宝——用 jadeer-navigation 做一个小游戏](/docs/tutorial-godot-navigation-demo/)（渐进式 9 步，含限时寻宝玩法循环；导航只是其中一步）
- 独立仓库：`DeerLuuu/jadeer-navigation`、`DeerLuuu/jadeer-pathfinding`

## 为什么分成两个库

```text
jadeer-pathfinding     纯算法：网格、BFS/DFS/Dijkstra/A*/Greedy/Bidirectional、平滑、加权图
        ↑ vendored
jadeer-navigation      方案：GridNavigator / FlowField / WaypointNavigator / PathFollower
```

分开的好处：

- 只用寻路算法（棋盘、迷宫、工具内部图搜索）可以只依赖 `jadeer-pathfinding`
- 导航层不重复实现 A*、Dijkstra、string pulling
- `jadeer-navigation/vendor/pathfinding/` 是 `jadeer-pathfinding/src/` 的内嵌副本（只把导入前缀 `from src.` 改写为 `from vendor.pathfinding.`），复制 `src/` 与 `vendor/` 即可独立使用

## 安装到项目

由于还没有包管理器，把以下内容复制到你的 sema root：

```powershell
# 在仓库根；<sema> 替换成你的 sema root
New-Item -ItemType Directory -Force -Path <sema>\src,<sema>\vendor\pathfinding | Out-Null
Copy-Item S:\jadeer-libs\navigation\src\* <sema>\src\ -Recurse -Force
Copy-Item S:\jadeer-libs\navigation\vendor\pathfinding\* <sema>\vendor\pathfinding\ -Recurse -Force
```

然后：

```jadeer
from vendor.pathfinding.grid import Grid, GridPos
from src.grid_navigator import GridNavigator
```

## 四种针对性方案

### 1. `GridNavigator` — 地形感知的网格导航

适合战棋、2D 格子地图、带墙体/泥地/道路等代价的工具地图。

```jadeer
var grid: Grid = Grid.new(12, 8)
grid.block(5, 2)
grid.set_weight(3, 3, 3)                    # 泥地代价 x3
var nav: GridNavigator = GridNavigator.new(grid)

var p = nav.find_path(GridPos.new(0, 0), GridPos.new(11, 7), "astar", true)
print(p.found, p.cost, p.steps())
```

`find_path(start, goal, strategy, smooth, heuristic, weight)`：

- `strategy`：`astar`（默认）、`weighted_astar`、`dijkstra`、`bfs`、`dfs`、`greedy`、`bidirectional`
- `smooth=true`：用 `line_of_sight` + string pulling 减少路点
- `heuristic`：`octile` / `manhattan` / `chebyshev` / `zero`
- `weight>1`：Weighted A*（更快、可能次优）
- 障碍、地形权重可动态修改，下一次查询立即生效
- `set_movement(diagonal, corner_cut)` 切换 4/8 邻域与切角规则
- `line_of_sight(a, b)` 检查直线可见性
- 返回 `NavPath`：`found`、`points:Array[GridPos]`、`cost`（原始搜索成本，整数单位：正交 10、对角 14 乘地形权重）、`visited`、`expanded`、`strategy`、`smoothed`、`raw_steps`、`steps()`

### 2. `FlowField` — 多单位共享目标的流场

适合 RTS、塔防、人群、巡逻队：所有单位朝同一目标移动。

```jadeer
var ff: FlowField = FlowField.new(grid)
ff.build(GridPos.new(11, 7))                 # 从目标反向 Dijkstra
var dir: Array[int] = ff.direction_at(0, 0)  # [dx, dy]，各分量 -1/0/1
var cells: Array[GridPos] = ff.path_from(GridPos.new(0, 0))
```

- 一次 `build(goal)`：反向 Dijkstra 积分场 `integration` + 每格 `flow_dx/flow_dy`
- `direction_at(x, y) -> [dx, dy]`，`[0,0]` 表示已到目标/不可达/阻塞
- `distance_at(x, y)`：到目标的积分成本（-1 = 不可达/阻塞）
- `path_from(start)`：沿流场回溯到目标的完整格子路径
- `reachable_count()`
- **地图/权重修改后重新 `build(goal)`**；流场是静态/低频变化地图的方案

### 3. `WaypointNavigator` — 命名路点 / 道路网络

适合世界地图、房间图、传送门、手工路网。

```jadeer
var wp: WaypointNavigator = WaypointNavigator.new()
wp.add_waypoint("base", 0.0, 0.0)
wp.add_waypoint("bridge", 3.0, 0.0)
wp.add_waypoint("mine", 9.0, 3.0)
wp.add_link("base", "bridge", 10)
wp.add_link("bridge", "mine", 10)
wp.add_link("base", "mine", 100)

var route = wp.route("base", "mine")          # Dijkstra
print(route.found, route.cost, route.names)   # true 20 ['base','bridge','mine']
```

- `add_waypoint(name, x, y)`：返回稳定 int id；重名保留 id 并更新坐标
- `add_link(a, b, cost=-1)`：无向；`cost<0` 时默认 `round(L1 距离*10)`，至少 1
- `add_one_way(a, b, cost=-1)`：有向边；重复调用更新权重
- `route(from, to) -> NavRoute`：整数路费 Dijkstra；包含 `ids`、`names`、`points:Array[NavPoint]`、`cost`
- `nearest_waypoint(x, y)`：L1 最近路点名
- `has_link` / `link_count` / `waypoint_count` / `waypoint_names` / `waypoint_position`
- 路费由调用者按道路类型指定（5=土路、10=石板路、50=传送门……）

### 4. `PathFollower` — 沿路径连续移动

把网格路径或路点路径交给实体移动层：

```jadeer
var follower: PathFollower = PathFollower.new(0.0, 0.0, speed0=4.0)
follower.set_grid_path(p.points)
var pos = follower.advance(dt)     # 每帧推进 speed*dt 的 L1 距离
print(pos.x, pos.y, follower.finished, follower.remaining_waypoints())
```

- `set_path(Array[NavPoint])` / `set_grid_path(Array[GridPos])`
- 若首点等于当前坐标自动跳过
- 距离/速度为 L1（`abs(dx)+abs(dy)`），不用浮点 sqrt，确定性
- 可跨越多个路点；到达终点后 `finished=true` 并保持位置
- 这是**路径跟随**，不是局部避障；世界变化后重新寻路并设置新路径

## 字段/API 汇总

```text
src/nav_types.jde
  NavPoint(x, y): equals, to_text
  NavPath: found, points, cost, visited, expanded, strategy, smoothed, raw_steps, steps()
  NavRoute: found, ids, names, points, cost, visited, expanded, steps()
src/grid_navigator.jde   GridNavigator
src/flow_field.jde       FlowField
src/waypoint_navigator.jde WaypointNavigator
src/path_follower.jde    PathFollower
```

## 运行示例与测试

```powershell
cd S:\jadeer-libs\navigation
<repo>\build\Release\jadeer.exe run main.jde --sema-root .
<repo>\build\Release\jadeer.exe run tests\navigation_test.jde --sema-root .
```

预期：

```text
NAVIGATION_DEMO_OK
NAVIGATION_TESTS_PASS checks=51
```

对应底层算法库：

```powershell
cd S:\jadeer-libs\pathfinding
<repo>\build\Release\jadeer.exe run main.jde --sema-root .
<repo>\build\Release\jadeer.exe run tests\pathfinding_test.jde --sema-root .
```

```text
PATHFINDING_DEMO_OK
PATHFINDING_TESTS_PASS checks=53
```

在线可运行教程：[tutorial-navigation-tour](/docs/tutorial-navigation-tour/)（依赖底层：[tutorial-pathfinding-tour](/docs/tutorial-pathfinding-tour/)）。

## 边界

- 纯 Jadeer，无 Godot/native/FFI；核心整数运算
- 没有 navmesh 自动生成、3D 寻路、JPS、多楼层/分层 HPA*、动态局部避障、自动路点生成、路径缓存/多线程
- `FlowField` 只适用于静态/低频变化地图（变化后重建）
- `WaypointNavigator` 只做图上的 Dijkstra；不生成路网，需显式添加路点与边
- `PathFollower` 不做碰撞/局部避障/转向平滑
- 依赖库内嵌在 `vendor/pathfinding/`；升级 `jadeer-pathfinding` 后需同步副本并改写导入前缀

相关页面：[jadeer-pathfinding：寻路算法库](/docs/jadeer-pathfinding/)、[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)、[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)
