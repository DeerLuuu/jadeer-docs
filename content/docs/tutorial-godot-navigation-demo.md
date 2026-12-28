---
title: 示例：遗迹寻路——jadeer-navigation × jadeer.godot 可视化导航
description: 一个真实窗口的可视化导航示例（含真实连续帧录制的 FlowField / 路点 GIF）：用 jadeer-navigation 的 GridNavigator、FlowField、WaypointNavigator、PathFollower 驱动 16×11 遗迹地图，jadeer.godot 0.5.0 渲染 UI 与动画；素材来自 Kenney Tiny Dungeon（CC0 1.0，随仓库保留 License）。包含三种视角截图、运行方法、素材来源、核心代码与 smoke 协议。
section: 示例
order: 9
updated: 2026-12-29
---

这是 [`jadeer-navigation`](/docs/jadeer-navigation/) 与 [`jadeer.godot`](/docs/jadeer-godot/) 结合的真实窗口示例：**遗迹寻路 · RELIC ROUTE**。同一张 16×11 地图提供三种可切换的导航视角，所有路径、流场和路点都由导航库实时计算。

![遗迹寻路动图：群体流场视角，8 个战士沿同一 FlowField 朝宝库移动并循环](/assets/godot-navigation-flow.gif)

完整代码与资源：

- [examples/godot_navigation_demo/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/main.jde)
- [app/navigation_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/navigation_window.jde) — UI / 三种视图 / 动画 / demo 协议
- [app/temple_map.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/temple_map.jde) — 地图 ASCII、Grid、A*、FlowField、路点网络
- [app/flow_agent.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/flow_agent.jde) — 读取流场方向并平滑移动的单位
- [app/nav_assets.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/nav_assets.jde) — `Image.load` → `ImageTexture` → `TextureRect`
- [app/relic_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/relic_theme.jde) — 深色遗迹主题
- 项目 fixture：`examples/godot_navigation_demo_project/`（`project.godot`、`main.tscn`、`assets/kenney_tiny_dungeon/`）
- 一键启动：[run.ps1](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/run.ps1)
- 真实窗口 smoke：`scripts/godot_navigation_smoke.ps1`（主仓库）

下面 FlowField 与路点巡礼两节使用真实 Godot 窗口连续帧录制的 **GIF 动图**（约 10 帧/秒，循环播放）；静态截图保留为 PNG。

## 三种视角

### 1. A* + string pulling（`GridNavigator`）

![A* 路径视角：暗门关闭时绕北侧，路径成本 196，展开 75 格，平滑后 4 个路点](/assets/godot-navigation-astar.png)

- 16×11 网格：石墙、酸性水池、泥地（地形权重 ×5）、沙地
- `GridNavigator.find_path(start, goal, "astar", true)` 返回原始最优路径 + 平滑路点
- 金色一格一格的高亮是原始路径；更亮的小方块是 string pulling 后的锚点
- 初始暗门关闭：A* 绕北侧走廊，`cost=196`、`expanded=75`、平滑后 4 个路点（原始 16 步）
- 点 **「打开暗门」** 后同一张地图重算：`cost=110`，路径沿第 8 行直接穿过暗门到宝库

### 2. 群体流场（`FlowField`）

![FlowField 动图：暗门打开后到目标成本 110、可达 115 格，8 个角色共享同一张积分场与流向并持续移动](/assets/godot-navigation-flow.gif)

- `FlowField.build(goal)` 从宝库反向 Dijkstra，生成 `integration` 积分场
- 地图覆盖层的明暗表示到目标的积分成本；靠近宝库颜色更亮
- 8 个不同角色（Kenney 精灵）位于下方入口，每帧只调用 `flow.direction_at(cell)`，**不各自跑 A***
- `distance_at(start)=110`、`reachable_count()=115`、`units=8`
- 切换暗门会调用 `rebuild_flow()` 重建整张流场，所有角色从头开始新的流
- 单位到达目标后停留 1.4 秒，再回到起点，循环演示

### 3. 路点巡礼（`WaypointNavigator` + `PathFollower`）

![Waypoint 动图：命名路点 camp→bridge→sigil→sun→east→vault，路费 250，六个路点，五个路径段；旅人沿路线循环巡游](/assets/godot-navigation-waypoint.gif)

- 路点图（手工路网）：

```text
camp(2,8) ─40─ bridge(6,8) ─70─ sigil(6,1) ─50─ sun(11,1) ─70─ east(11,8) ─20─ vault(13,8)
```

- `WaypointNavigator.route("camp","vault")` 做 Dijkstra；最短总路费 **250**，6 个路点、5 段
- 直接 `camp→vault` 边故意设为 900，展示图路由比直达便宜
- 金色覆盖格是 `NavRoute.points` 折线；青色方块是路点标记
- 绿色旅人纹理由 `PathFollower.set_path(route.points)` 驱动，每帧 `advance(dt)` 连续移动并循环
- 路点导航使用自己的命名路网；暗门开/关只影响 `GridNavigator` 与 `FlowField`，不会改变手工路网

## 一键运行

在主仓库根：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File examples\godot_navigation_demo\run.ps1
```

脚本会把以下内容复制到 `build\godot-navigation\run\sema` 并用 `jadeer run` 打开 1180×780 的真实 Godot 窗口：

```text
examples/godot_navigation_demo/main.jde + app/*.jde
extensions/jadeer-godot/lib/jadeer/godot.jde
extensions/jadeer-godot/lib/jadeer/godot_app_bindings.jde
S:\jadeer-libs\navigation\src\*.jde
S:\jadeer-libs\navigation\vendor\pathfinding\*.jde
```

依赖：

- Jadeer 工具链 `build\Release\jadeer.exe` / `jadeer-vm.exe`
- `jadeer.godot` 0.5.0 + Batch1 0.5.0 生成绑定
- 导航库 `S:\jadeer-libs\navigation`（或 `DeerLuuu/jadeer-navigation`）
- fixture 与 CC0 素材：`examples/godot_navigation_demo_project/`

交互：

| 操作 | 效果 |
|---|---|
| 点击 **A* 路径** | 重算并高亮最优原始路径 + 平滑路点 |
| 点击 **群体流场** | 重建 FlowField，8 个单位同时从下方入口出发 |
| 点击 **路点巡礼** | Dijkstra 路点路线 + PathFollower 旅人 |
| 点击 **打开暗门 / 关闭暗门** | 切换 (9,8) 暗门，A*/FlowField 立即重算；按钮文案同步变化 |
| 点击 **重置演示** | 关闭暗门、恢复 A* 视图 |

## 真实窗口 smoke

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_navigation_smoke.ps1
```

smoke 会：

1. 用 `jadeer build` 编译 demo 为 `.jbc`
2. 用 `jadeer-vm` 启动真实窗口，等待标题含 `Jadeer Navigation`
3. 在三个视角分别用 Win32 截图并检查非空/不同
4. 校验退出码、输出标记与 `live_handle_count()==0`

预期输出：

```text
nav-demo: ready demo=true
nav-demo: gate-open cost=110 mode=astar
nav-demo: demo-flow-ready mode=flow agents=8
nav-demo: demo-waypoint-ready mode=waypoint cost=250
nav-demo: live-before-shutdown=0 subs=0 input_handlers=0
godot_navigation_demo: ok
GODOT_NAVIGATION_SMOKE_PASS; exit=0; colours=100/161/101
```

smoke 文件驱动的 demo 协议（`--demo <workdir>`）：

```text
就绪 -> 写 go.txt    -> 打开暗门并打印 gate-open cost=110，6 帧后切到 FlowField
     -> 等 36 帧     -> 打印 demo-flow-ready，等待 flow.txt
写 flow.txt        -> 切到 Waypoint，等 36 帧，打印 demo-waypoint-ready
写 close.txt       -> ui_request_quit()，正常清理并退出
```

这保证截图时机稳定；普通运行时没有这些文件操作，完全交互。

## 录制文档 GIF

两张动图由真实 Godot 窗口连续帧录制（非合成动画）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_navigation_gif.ps1
```

- 驱动同一套 `--demo` 协议：`go.txt` → FlowField → `flow.txt` → Waypoint → `close.txt`
- 使用 `Save-M5ClientShot` 抓取 20 帧 × 100ms（`build/godot-navigation/gif/frames`）
- `scripts/make_gif.py`（Pillow）缩放至 820×542、全局 96 色调色板、循环播放
- 输出：`build/godot-navigation/gif/godot-navigation-flow.gif` 与 `godot-navigation-waypoint.gif`

## 核心代码

### 同一张地图，三种策略

`app/temple_map.jde`：

```jadeer
var map: TempleMap = TempleMap.new()       # ASCII -> Grid + GridNavigator + FlowField + WaypointNavigator

var path: NavPath = map.astar_path()       # GridNavigator.find_path(..., "astar", true)
map.rebuild_flow()                         # FlowField 从 goal 反向 Dijkstra
var route: NavRoute = map.route()          # WaypointNavigator Dijkstra
```

地图由 11 行 16 列 ASCII 定义：

```text
################
#.mmm..........#
#.mmm....#.....#
#.mmm....#.....#
#........#..aa.#
#........#..aa.#
#.m......#.....#
#.m......#.....#
#.S......D...G.#
#........#.....#
################
```

- `#` 石墙（blocked） / `a` 酸池（blocked）
- `m` 泥地（权重 5，成本 5×）
- `.` 沙地（权重 1） / `S` 起点 / `G` 宝库 / `D` 暗门
- 暗门位于 (9,8)：关闭时绕北侧走廊；打开后第 8 行直通

动态暗门：

```jadeer
func set_gate(open: bool) -> void:
    self.gate_open = open
    self.grid.set_blocked(self.gate.x, self.gate.y, not open)
```

`GridNavigator` / `FlowField` 保持引用同一 `Grid`，所以下一次查询/`rebuild_flow()` 会看到新障碍。

### FlowField 单位

`app/flow_agent.jde` 每帧：

```jadeer
if not self.moving:
    var d: Array[int] = flow.direction_at(self.cell.x, self.cell.y)
    self.target = GridPos.new(self.cell.x + d[0], self.cell.y + d[1])
    self.moving = true
# 向 target 的格子中心平滑插值；到达后把 self.cell 更新为 target
```

8 个单位共用一个 `FlowField` 对象；切换暗门时 `rebuild_flow()` 一次，所有单位下一次判断立即使用新流向。

### PathFollower（路点旅人）

```jadeer
walker.speed = 5.0
walker.x = route.points[0].x
walker.y = route.points[0].y
walker.set_path(route.points)
# on_process:
walker.advance(FRAME_DT)
if walker.finished:
    walker.x = route.points[0].x
    walker.y = route.points[0].y
    walker.set_path(route.points)
```

`PathFollower` 的距离/速度为 L1（无浮点 sqrt），沿路点连续推进；到达终点后重新从营地出发巡游。

### 从 CC0 PNG 到 TextureRect

`jadeer.godot` 没有专用图片加载 helper，`app/nav_assets.jde` 使用通用资源接口：

```jadeer
var img: int = resource_new("Image")
var path_v: int = variant_from_string("res://assets/kenney_tiny_dungeon/tile_0098.png")
var rv: int = call_variant(img, "load", [path_v])
variant_destroy(path_v)
var rc: int = variant_as_i64(rv)
variant_destroy(rv)

var tex: int = resource_new("ImageTexture")
var img_v: int = object_to_variant(img)
var sv: int = call_variant(tex, "set_image", [img_v])
variant_destroy(img_v)
variant_destroy(sv)
object_release(img)
```

然后用 `texture_rect_set_texture(rect, tex)` 绑定到 `TextureRect`：

- `TextureRectBindings.set_expand_mode(rect, 1)`（忽略纹理原尺寸）
- `TextureRectBindings.set_stretch_mode(rect, 0)`（拉伸填满）
- `CanvasItemBindings.set_texture_filter(rect, 1)`（NEAREST，像素清晰）
- `TextureRectBindings.set_mouse_filter(rect, 2)`（忽略鼠标，不挡按钮）

每种 tile 只加载一次 `ImageTexture` 并缓存；28 种图块/角色纹理共 28 个 PNG。**所有创建的 Variant 必须 `variant_destroy`、ImageTexture 必须 `object_release`**，否则 `live_handle_count()` 不会归零——本示例如实处理并在 smoke 中校验 `live-before-shutdown=0`。

## 素材来源与授权

示例使用 **Kenney Tiny Dungeon (1.0)** 的 28 个原始 tile PNG（未修改像素，仅按最近邻放大于 38px 显示）。

- 作者：**Kenney** — <https://www.kenney.nl>
- 原素材页：<https://kenney.nl/assets/tiny-dungeon>
- 许可证：**CC0 1.0 Universal**（公共领域；可商用、可修改、无需署名，保留许可是良好习惯）
  - <https://creativecommons.org/publicdomain/zero/1.0/>
- 下载镜像（CC0 包稳定 URL）：<https://raw.githubusercontent.com/bill2432/kenney-2d-mirror/main/packs/tiny-dungeon.zip>
- 原包 SHA-256：`c109438ab06f65fd80f9b2686a4cf9c7c11dc64444b47333ec71d602f8bb5fc7`

仓库保留：

```text
examples/godot_navigation_demo_project/assets/kenney_tiny_dungeon/LICENSE.txt
examples/godot_navigation_demo_project/assets/kenney_tiny_dungeon/ASSET_SOURCE.md   # 逐文件清单与来源
examples/godot_navigation_demo_project/assets/kenney_tiny_dungeon/tile_*.png       # 28 个原始 tile
```

`ASSET_SOURCE.md` 记录每个 tile id 的用途（沙地 / 泥地 / 酸池 / 石墙 / 暗门 / 宝箱 / 主角 / 8 个流场角色）与下载校验信息。CC0 不要求署名；教程与画面仍注明 Kenney 作为致谢。

## 项目结构与职责

```text
examples/godot_navigation_demo/
├── main.jde                      入口：ui_init / start / ui_run / cleanup / shutdown
├── run.ps1                       正常运行时的一键 staging + jadeer run
├── app/
│   ├── relic_theme.jde           深色遗迹主题（Theme/StyleBoxFlat/Font）
│   ├── temple_map.jde            地图 ASCII -> Grid + 四种导航策略
│   ├── nav_assets.jde            Image -> ImageTexture -> TextureRect + 缓存/释放
│   ├── flow_agent.jde            FlowField 驱动的平滑单位
│   └── navigation_window.jde     UI、交互、动画、demo 协议、清理
├── screenshot.png                群体流场截图（真实窗口）
├── screenshot-astar.png          A* 截图
└── screenshot-waypoint.png       路点截图
examples/godot_navigation_demo_project/
├── project.godot                 1180×780，标题 Jadeer Navigation — Relic Route
├── main.tscn
└── assets/kenney_tiny_dungeon/   CC0 tiles + LICENSE + ASSET_SOURCE
scripts/godot_navigation_smoke.ps1
```

分工要点：

- **导航逻辑不依赖 UI**：`TempleMap` + `FlowAgent` 只调用 `jadeer-navigation`；`NavigationWindow` 负责控件/素材/模式切换
- **同一 Grid 共享**：A*、FlowField 读取同一障碍/权重/暗门状态，避免三套地图数据不一致
- **资源所有权清晰**：nodes 逆序销毁 → assets.release() → theme.release() → node_destroy(root) → `live_handle_count()==0`
- **真实窗口验证**：三张截图、不同视角哈希互异、输出 marker、零泄漏、退出码 0

## 可以继续扩展

- 用 `OptionButton` 切换地形权重预设（沙地/泥地/酸池缩放）
- 在流场模式下增加多目标/多阵营流场与重算按钮
- 把 8 个单位换成 `jadeer-ecs` 实体 + `FlowAgent` 组件，这是 ECS 与导航库的自然组合
- 用 `PathFollower` 驱动真实 2D 角色移动而非单格贴图
- 将路点图从手工改为从地图导出（仍保留 `WaypointNavigator` 的命名路网与 Dijkstra）

相关页面：[jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)、[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)、[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[设置中心示例](/docs/godot-settings-center/)、[示例与扩展教程总览](/docs/#示例)
