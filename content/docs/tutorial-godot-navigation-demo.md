---
title: 示例教程：遗迹寻宝——用 jadeer-navigation 做一个小游戏
description: 类似前面的渐进式教程：从开始界面、地图素材、HUD 与状态机，到 A* 寻路、PathFollower 行走、收集圣物、倒计时、返回营地结算与重开，一步步用 jadeer.godot 与 jadeer-navigation 写出一个 20 秒限时小游戏。导航只是其中一步，完整玩法循环才是教程主体；含 7 张真实窗口截图、玩法 GIF、CC0 素材与 smoke 测试。
section: 示例
order: 9
updated: 2026-12-29
---

前面的 [TXT 编辑器](/docs/godot-txt-editor/) 和 [ECS 弹跳粒子池](/docs/tutorial-ecs/) 都是渐进式实战教程；这个示例也改成同样的结构。它不再只是「导航实验台」，而是一个完整的小游戏 **遗迹寻宝 · RELIC RUSH**：

> 20 秒内找齐 3 件圣物，带着它们回到营地。
> 选择目标 → 英雄自动赶路 → 收集 → 回营地 → 结算 → 再来一局。

`jadeer-navigation` 在游戏里只负责**移动**这一步（A* 找路 + `PathFollower` 走路）；真正让示例成为游戏的是：状态机、目标选择、收集触发、倒计时、胜负结算、重开与完整 UI。

![遗迹寻宝玩法动图：点击目标后，英雄沿 A* 路径穿过神殿，在倒计时内收集第一件圣物](/assets/tutorial/relic-rush-gameplay.gif)

- [examples/godot_navigation_demo/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/main.jde) — 入口
- [app/navigation_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/navigation_window.jde) — 状态机 / HUD / 事件 / 动画
- [app/temple_map.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/temple_map.jde) — 地图、圣物位置、A* 查询
- [app/nav_assets.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/nav_assets.jde) — CC0 PNG → `TextureRect`
- [app/relic_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/app/relic_theme.jde) — 深色神殿主题
- 一键运行：[run.ps1](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_navigation_demo/run.ps1)
- 真实窗口 smoke：`scripts/godot_navigation_smoke.ps1`（主仓库）
- 全流程 GIF 录制：`scripts/godot_navigation_gif.ps1` + `scripts/make_gif.py`

## 玩法循环

```text
                ┌──────────────────────────────┐
                ▼                              │
READY(0) ──开始寻宝──▶ PLAYING(1) ──集齐 3 件并回营地──▶ WIN(2) ──再来一局──┐
                         │                                           │        │
                         └──────── 倒计时到 0 ───▶ LOSE(3) ──再来一局─┴────────┘
```

- **READY**：地图和开始弹窗；计时未开始，目标按钮禁用
- **PLAYING**：倒计时 20 秒；选圣物后英雄沿 A* 路径自动走；到达自动收集；集齐 3/3 后「返回营地」才可用；回营地 → WIN
- **WIN**：得分 = 圣物 ×100 + `int(剩余秒数 × 10)`；弹窗显示结果和「再来一局」
- **LOSE**：倒计时归零；弹窗显示带回了几件；「再来一局」
- **重开**：关闭暗门、圣物恢复、计时回到 20 秒、英雄回到营地

一局的完整规则只用几句话就能说清，但已经包含一个游戏该有的最小循环：**开始、目标、行动、反馈、结算、重试**。

---

## 第 1 步：窗口与开始界面

先不写寻路。只搭出一个能运行、能显示开始弹窗的窗口：

```jadeer
# main.jde
const PROJECT: String = "examples/godot_navigation_demo_project"

func main() -> void:
    var window: NavigationWindow = NavigationWindow.new(demo_mode, demo_dir)
    ui_init(PROJECT)
    start()
    window.build()
    ui_run(window.on_ready, window.on_process)
    window.cleanup()
    shutdown()
```

`NavigationWindow.build()` 里先创建背景、标题、地图面板、侧边栏、底部说明，以及最后的开始弹窗：

```jadeer
engine_set_max_fps(60)
self.root = get_root()
window_set_title(self.root, "Jadeer Relic Rush — 遗迹寻宝")
window_set_size(self.root, WIN_W, WIN_H)
```

> **为什么是 60 FPS**：游戏逻辑在 `on_process()` 里用固定 `FRAME_DT = 1/60` 推进。限制窗口帧率为 60，倒计时和人物移动才会按真实时间走。  
> 这是本步容易踩的坑：不限帧时逻辑一帧接一帧跑得飞快，画面里角色会「瞬移」。

开始弹窗复用同一个 `Panel`，用 `LabelBindings` / `ButtonBindings` 控制文本，用 `CanvasItemBindings.set_visible` 控制显示：

```jadeer
func _show_ready_modal() -> void:
    LabelBindings.set_text(self.modal_title, "遗迹寻宝")
    LabelBindings.set_text(self.modal_body, "20 秒内找齐 3 件圣物，\n并带着它们回到营地。\n\n选择目标后，英雄会自动寻路。")
    ButtonBindings.set_text(self.modal_button, "开始寻宝")
    CanvasItemBindings.set_visible(self.modal_panel, true)
```

![第 1 步：遗迹寻宝开始界面，1180×780 深色神殿窗口，开始弹窗写清 20 秒、3 件圣物与回营地规则](/assets/tutorial/relic-rush-step01-ready.png)

**运行检查点**：`run.ps1` 打开窗口，显示开始弹窗；还没有任何玩法逻辑。

---

## 第 2 步：地图、素材与营地

游戏地图继续用 16×11 的 ASCII 网格，和导航库的 `Grid` 一一对应：

```text
################
#.mmm..........#
#.mmm....#.....#
#.mmm....#.....#
#........#..aa.#
#........#..aa.#
#.m......#.....#
#.m......#.....#
#.S......D.....#
#........#.....#
################
```

- `#` 石墙（blocked） / `a` 酸池（blocked）
- `m` 泥地（权重 5，成本 ×5）
- `D` 暗门（初始 blocked；打开后可通行）
- `S` 营地（英雄出生点）
- `.` 沙地

`app/temple_map.jde` 把字符翻译成 `Grid`：

```jadeer
if ch == "#" or ch == "a":
    fresh.block(x, y)
elif ch == "m":
    fresh.set_weight(x, y, MUD_WEIGHT)
elif ch == "D":
    self.gate = GridPos.new(x, y)
    if not self.gate_open:
        fresh.block(x, y)
elif ch == "S":
    self.camp = GridPos.new(x, y)
```

圣物位置与营地是游戏数据，不放在地形字符里：

```jadeer
var camp: GridPos = GridPos.new(2, 8)
# sun -> moon -> star
var relic_cells: Array[GridPos] = [GridPos.new(13, 8), GridPos.new(13, 1), GridPos.new(8, 3)]
```

渲染层用 CC0 的 Kenney Tiny Dungeon 图块：沙地、泥地、酸池、石墙、暗门、篝火、三个圣物宝箱和英雄。`app/nav_assets.jde` 负责 `Image.load("res://...png") → ImageTexture → TextureRect`，启用了最近邻过滤保持像素清晰。

![第 2 步：游戏地图与素材已就位，开始弹窗关闭后可见石墙、沙地、泥地、酸池、篝火、三件圣物与英雄](/assets/tutorial/relic-rush-step02-playing.png)

**运行检查点**：点开始后，弹窗关闭；地图上能看到 3 个宝箱、营地的篝火和绿色英雄。

---

## 第 3 步：用 jadeer-state-manager 管游戏状态、HUD 与按钮

现在加入真正的「游戏感」：状态机、计时器、圣物计数、得分和按钮状态。用 `jadeer-state-manager` 的扁平 `StateMachine` 管理游戏循环，而不是散落的整数标志。

```jadeer
from vendor.state_manager.state_machine import StateMachine

var fsm: StateMachine = StateMachine.new()

func _setup_state_machine() -> void:
    self.fsm.add_state("ready")
    self.fsm.add_state("playing")
    self.fsm.add_state("win")
    self.fsm.add_state("lose")
    self.fsm.add_transition("ready", "playing", "start")
    self.fsm.add_transition("playing", "win", "win")
    self.fsm.add_transition("playing", "lose", "timeout")
    self.fsm.add_transition("win", "ready", "retry")
    self.fsm.add_transition("lose", "ready", "retry")
    self.fsm.add_transition("*", "ready", "reset")   # 任意状态都能重置
    self.fsm.start("ready")
```

状态迁移：

```text
ready --start--> playing --win--> win --retry--> ready
                     └--timeout--> lose --retry--> ready
任意状态 --reset--> ready
```

`jadeer-state-manager` 是独立纯 Jadeer 库（`S:\jadeer-libs\state-manager`）；`run.ps1` / smoke / GIF 脚本会把它的 `src` 复制为 `vendor/state_manager/` 并把 `from src.` 改写成 `from vendor.state_manager.`，不需要 Godot 或 native 依赖。API 详见 [jadeer-state-manager](/docs/jadeer-state-manager/)、渐进教程见 [状态机实验室](/docs/tutorial-state-machine-tour/)。

侧边栏上方是 HUD，三个数字用 `LabelBindings.set_text` 实时更新：

```jadeer
self.timer_label = self.stat_vals[0]   # 剩余时间 00:20
self.relic_label = self.stat_vals[1]   # 圣物 0 / 3
self.score_label = self.stat_vals[2]   # 得分 0
```

三件圣物的目标按钮分别绑定到 `on_relic_0/1/2`，指向 `_choose_relic(i)`。按钮和弹窗按钮都通过 `ui_on_pressed(button, callback)` 连接；不需要手动注册 Callable 桥。

`_update_ui()` 统一处理反馈，避免各按钮各写一套：

```jadeer
for i in range(self.relic_buttons.size()):
    var text: String = self.relic_names[i] + " · " + self.relic_places[i]
    if self.relic_taken[i]:
        text = self.relic_names[i] + " · 已取得"
    ButtonBindings.set_text(self.relic_buttons[i], text)
    var disabled: bool = not self.fsm.is_state("playing") or self.moving or self.relic_taken[i]
    BaseButtonBindings.set_disabled(self.relic_buttons[i], disabled)
```

规则：

- 只有 `PLAYING` 且没有移动时才能选目标
- 已取得的圣物按钮禁用，文本变成「已取得」
- `返回营地` 在集齐 3 件前禁用，并显示还差几件
- `重置本局` 随时可用
- 暗门按钮只在 `PLAYING` 且未移动时可用，防止走到一半地图改了

**运行检查点**：倒计时显示 `00:20`；三个目标按钮在 READY 下禁用、开始后启用；移动中目标按钮禁用。

---

## 第 4 步：把 A* 寻路接进游戏

这一小步才开始使用 `jadeer-navigation`。之前的状态机、素材和 UI 才是教程主体。

`TempleMap` 持有一个 `GridNavigator`：

```jadeer
var navigator: GridNavigator = GridNavigator.new(Grid.new(1, 1))

func find_path(start: GridPos, goal: GridPos) -> NavPath:
    return self.navigator.find_path(start, goal, "astar", true)

func find_raw_path(start: GridPos, goal: GridPos) -> NavPath:
    return self.navigator.find_path(start, goal, "astar", false)
```

为什么查询两次：

- `find_raw_path`（`smooth=false`）得到**每一步都经过的格子**，用来画青色路线覆盖层。只画平滑后的 4 个路点会让玩家看不出完整路线
- `find_path`（`smooth=true`）得到 string pulling 后的少路点路径，交给 `PathFollower` 走得更顺
- 两条路径起点/终点相同，用的是同一个 `Grid` 障碍和地形权重

选择目标：

```jadeer
func _choose_relic(i: int) -> void:
    if not self.fsm.is_state("playing") or self.moving or self.relic_taken[i]:
        return
    self._start_move(self.map.relic_cells[i], i)
```

`_start_move` 把覆盖层画出来，并把平滑路径交给 `PathFollower`：

```jadeer
var p: NavPath = self.map.find_path(self.player_cell, dest)
var raw: NavPath = self.map.find_raw_path(self.player_cell, dest)
if not p.found:
    LabelBindings.set_text(self.info_label, "没有可通行路线，试试打开暗门或重置本局。")
    return
self.path = p
self.target = kind
self.move_dest = GridPos.new(dest.x, dest.y)
self.moving = true
self._clear_overlays()
self._paint_path(raw.points)
self.walker.x = float(self.player_cell.x)
self.walker.y = float(self.player_cell.y)
self.walker.set_grid_path(p.points)
```

![第 4 步：选择日轮圣物后，青色 A* 路径覆盖整条路线，英雄从营地出发，HUD 倒计时开始走秒](/assets/tutorial/relic-rush-step03-moving.png)

当前例子中：

- 从营地 `(2,8)` 到日轮圣物 `(13,8)`，暗门关闭时 A* 必须绕北侧：`raw_steps=16`、`cost=196`
- 先打开暗门再选日轮，直接走第 8 行：`raw_steps=11`、`cost=110`，能省下大量时间
- 从日轮→月轮：`raw_steps=7, cost=78`；月轮→星轮：`raw_steps=7, cost=70`；最后回营地：`raw_steps=6, cost=80`

**运行检查点**：点任意圣物，地图出现青色完整路线，英雄开始移动；移动中所有目标按钮变灰。

---

## 第 5 步：让人物真的走过去——PathFollower 与到达事件

只在 `on_process()` 里让寻路器找路还不够，人物必须沿路径连续移动。`PathFollower` 在 `grid` 坐标下做 L1 平滑插值：

```jadeer
func on_process() -> void:
    if self.fsm.is_state("playing"):
        if not (self.demo_mode and self.demo_waiting):
            self.time_left -= FRAME_DT
            ...
        if self.fsm.is_state("playing") and self.moving:
            self.walker.advance(FRAME_DT)
            self._sync_hero()
            if self.walker.finished:
                self._on_arrival()
```

`_sync_hero()` 把 `walker.x/y` 映射回屏幕像素：

```jadeer
control_set_position(self.hero_node, Vector2.new(
    MAP_X + self.walker.x * TILE_SIZE,
    MAP_Y + self.walker.y * TILE_SIZE
))
```

到达目的地时，才是「收集反馈」：

```jadeer
self.player_cell = GridPos.new(self.move_dest.x, self.move_dest.y)
self.moving = false
...
if arrived_kind >= 0 and arrived_kind <= 2:
    if not self.relic_taken[arrived_kind]:
        self.relic_taken[arrived_kind] = true
        self.relics_collected += 1
        self.score = self.relics_collected * 100
        CanvasItemBindings.set_visible(self.relic_nodes[arrived_kind], false)
```

圣物从地图上消失，HUD 的 `圣物` 从 `0 / 3` 变为 `1 / 3`，得分变为 `100`；信息栏提示已取得数量。按钮状态也由 `_update_ui()` 自动更新。

![第 5 步：英雄到达日轮宝库，圣物从地图消失，HUD 显示 1/3、得分 100，其余目标重新可选](/assets/tutorial/relic-rush-step04-one-relic.png)

**运行检查点**：角色沿青色路径走到宝箱后，宝箱消失，计数 +1，目标按钮恢复可用。

---

## 第 6 步：三件圣物 → 返回营地

现在把「收集」串成真正的目标链：

- 日轮圣物 · 东侧宝库 `(13,8)`
- 月轮圣物 · 北侧高台 `(13,1)`
- 星轮圣物 · 西北回廊 `(8,3)`

`_update_ui()` 根据已收集数量更新返回按钮：

```jadeer
ButtonBindings.set_text(self.btn_return, "返回营地")
if self.relics_collected < 3:
    ButtonBindings.set_text(self.btn_return, "返回营地 · 还差 " + String(3 - self.relics_collected) + " 件")
BaseButtonBindings.set_disabled(self.btn_return, not self.fsm.is_state("playing") or self.moving or self.relics_collected < 3)
```

集齐 3 件后，「返回营地」变为可用；点击后 `_choose_camp()` 走 `_start_move(self.map.camp, 3)`。

![第 6 步：三件圣物全部收集，HUD 3/3、得分 300，「返回营地」按钮启用，英雄准备回家](/assets/tutorial/relic-rush-step05-all-relics.png)

**运行检查点**：三件都拿到后，三个圣物按钮均显示「已取得」，「返回营地」亮起。

---

## 第 7 步：倒计时、失败与重开

计时器是玩法循环的压力来源。`on_process()` 每帧推进固定步长：

```jadeer
if self.fsm.is_state("playing"):
    if not (self.demo_mode and self.demo_waiting):
        self.time_left -= FRAME_DT
        if self.time_left <= 0.0:
            self.time_left = 0.0
            self._on_time_up()
        else:
            self._tick_timer()
```

`_tick_timer()` 只在「显示秒数」变化时更新 Label，避免每帧重复排版：

```jadeer
func _tick_timer() -> void:
    var s: int = int(self.time_left + 0.999)
    if s != self.displayed_second:
        self.displayed_second = s
        LabelBindings.set_text(self.timer_label, self._fmt_time(self.time_left))
```

归零：

```jadeer
func _on_time_up() -> void:
    if not self.fsm.is_state("playing"):
        return
    self.fsm.send("timeout")          # playing -> lose
    self.time_left = 0.0
    self.moving = false
    ...
    self._update_ui()
    self._show_lose_modal()
```

失败弹窗显示带回圣物数量；「再来一局」由 `on_modal_pressed()` 调用 `_reset_round()` + `_begin_game()`，把暗门关上、圣物全部放回、英雄回营地、时间回到 20 秒。

![第 7 步：20 秒倒计时耗尽，失败弹窗显示带回 0/3 件圣物与「再来一局」按钮](/assets/tutorial/relic-rush-step07-lose.png)

**运行检查点**：不点目标等 20 秒（或 demo 的 0.8 秒极短局），时间到 00:00 时弹窗出现，移动被禁止。

---

## 第 8 步：回营地、胜利结算与再来一局

回到营地是 WIN 的唯一条件；只有集齐 3 件后返回按钮才可用：

```jadeer
elif arrived_kind == 3:
    self.score = self.relics_collected * 100 + int(self.time_left * 10.0)
    self.fsm.send("win")              # playing -> win
    self._update_ui()
    self._show_win_modal()
```

- 得分 = 已收集圣物 ×100 + 剩余秒数 ×10（向下取整）
- 示例自动对局在还有约 10.5 秒时回到营地：`300 + 104 = 404` 分
- 弹窗显示「寻宝成功！」、得分与「再来一局」
- 胜利/失败后 `on_modal_pressed()` 重新开始；`重置本局` 可随时回到 READY 开始界面

![第 9 步：寻宝成功结算弹窗，3/3 件圣物已带回营地，剩余 00:11，得分 404，提供「再来一局」](/assets/tutorial/relic-rush-step06-win.png)

**运行检查点**：三件集齐 → 回营地 → 胜利弹窗；点「再来一局」后 HUD、地图圣物、英雄位置、计时全部复位。

---

## 第 9 步：验证、截图与 GIF

### 一键运行

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File examples\godot_navigation_demo\run.ps1
```

### 真实窗口 smoke

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_navigation_smoke.ps1
```

`--demo <dir>` 是测试用的文件驱动协议，不影响正常游玩：

```text
就绪 -> 写 start.txt -> 进入 PLAYING（计时暂停等待输入）
写 go.txt  -> 选择日轮 -> A* 移动 -> 到达自动收集 1/3
写 go2.txt -> 选择月轮 -> 收集 2/3
写 go3.txt -> 选择星轮 -> 收集 3/3
写 go4.txt -> 返回营地 -> WIN
写 win.txt -> 重开且计时 0.8 秒 -> LOSE
写 close.txt -> 退出
```

smoke 在此过程中截取 7 张真实窗口截图（`step01-ready` … `step07-lose`），并验证输出标记、截图互不相同、退出码和零句柄泄漏。

实测输出：

```text
relic-rush: ready demo=true
relic-rush: playing time=20.0
relic-rush: moving target=0 raw_steps=16 cost=196
relic-rush: demo-collected count=1
relic-rush: moving target=1 raw_steps=7 cost=78
relic-rush: demo-collected count=2
relic-rush: moving target=2 raw_steps=7 cost=70
relic-rush: demo-collected count=3
relic-rush: moving target=3 raw_steps=6 cost=80
relic-rush: demo-win score=404 time_left=10.5...
relic-rush: demo-losing-soon
relic-rush: demo-lose relics=0 time_left=0.0
relic-rush: live-before-shutdown=0 subs=0 input_handlers=0
relic_rush: ok
GODOT_NAVIGATION_SMOKE_PASS; exit=0; screenshots=7
```

### 录制玩法 GIF

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_navigation_gif.ps1
```

- 驱动 `start.txt` + `go.txt`，在日轮圣物路线上抓取真实窗口连续帧
- `scripts/make_gif.py`（Pillow）合成 720×476 GIF，循环播放
- 输出：`build/godot-navigation/gif/relic-rush-gameplay.gif`（也就是本页顶部的动图）

---

## 素材与 CC0 许可

示例使用 **Kenney Tiny Dungeon (1.0)** 的 22 个原始 tile PNG（未修改像素，仅以最近邻放大于 38px 显示）：

- 作者：**Kenney** — <https://www.kenney.nl>
- 原素材页：<https://kenney.nl/assets/tiny-dungeon>
- 许可证：**CC0 1.0 Universal**（公共领域；可商用、可修改、无需署名）
  - <https://creativecommons.org/publicdomain/zero/1.0/>
- 下载镜像：<https://raw.githubusercontent.com/bill2432/kenney-2d-mirror/main/packs/tiny-dungeon.zip>
- 原包 SHA-256：`c109438ab06f65fd80f9b2686a4cf9c7c11dc64444b47333ec71d602f8bb5fc7`

仓库保留：

```text
examples/godot_navigation_demo_project/assets/kenney_tiny_dungeon/
├── LICENSE.txt
├── ASSET_SOURCE.md       # 每个 tile 的用途、来源与校验信息
└── tile_*.png            # 22 个未修改像素的原始 tile
```

用途：沙地（42/48/49/50）、泥地（0/1/12/13）、酸池（32/44）、石墙（36/38/39/40/41/57）、暗门（34）、篝火（29）、三件圣物（90/91/92）、英雄（98）。CC0 不强制署名，教程与画面仍注明 Kenney 作为致谢。

## 项目结构

```text
examples/godot_navigation_demo/
├── main.jde                      入口与 --demo 模式
├── run.ps1                       正常运行时的一键 staging + jadeer run
├── screenshot.png                移动中的游戏画面
├── screenshot-win.png            胜利结算
├── screenshot-lose.png           失败弹窗
└── app/
    ├── navigation_window.jde     状态机、HUD、按钮、收集、计时、结算、动画
    ├── temple_map.jde            地图 ASCII、Grid、营地/圣物/暗门、A* 查询
    ├── nav_assets.jde            PNG → ImageTexture → TextureRect
    └── relic_theme.jde           深色神殿 Theme / StyleBoxFlat / Font

examples/godot_navigation_demo_project/
├── project.godot                 1180×780，Jadeer Relic Rush — 遗迹寻宝
├── main.tscn
└── assets/kenney_tiny_dungeon/   CC0 tiles + LICENSE + ASSET_SOURCE

scripts/godot_navigation_smoke.ps1   真实窗口 7 步骤截图 + 完整循环验证
scripts/godot_navigation_gif.ps1     玩法 GIF 录制
scripts/make_gif.py                  Pillow 合成
```

职责边界：

- `TempleMap` 只负责地图/导航，不依赖 UI
- `NavigationWindow` 负责游戏状态（`StateMachine`）、时间、目标、收集、结算、UI 与清理
- `StateMachine`（`jadeer-state-manager`）只负责游戏状态迁移；`PathFollower` 只负责沿路径移动；它们都不是整个游戏
- CC0 素材只影响表现，不进入游戏规则

## 可以继续扩展

- 增加「守卫」：用 `FlowField` 或 `A*` 追逐玩家；抓到扣时间或直接失败
- 打开暗门需要消耗 2 秒，形成风险/收益选择
- 多局累计分数、最高分记录、每日固定种子
- 增加音效/粒子反馈（本示例保持最小依赖）
- 把英雄移动改为手动 WASD，导航路径作为路线提示或怪物 AI

相关页面：[jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)、[扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)、[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[ECS 弹跳粒子池教程](/docs/tutorial-ecs/)、[示例与扩展教程总览](/docs/#示例)
