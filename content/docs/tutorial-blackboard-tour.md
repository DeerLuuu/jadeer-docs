---
title: 示例教程：黑板实验室——事实、规则与状态机守卫 AI
description: jadeer-blackboard 的渐进式实战教程：从类型化事实与默认值、命名空间 Scope、精确/前缀/全量 watcher、上升沿条件-动作规则、snapshot/restore，到把黑板事实接入 jadeer-state-manager 的守卫 AI（GuardController）；含独立可运行示例 examples/jadeer_blackboard_tour、真实输出、87 checks 测试矩阵与设计边界。
section: 示例
order: 11
updated: 2026-12-29
---

这一篇是 [`jadeer-blackboard`](/docs/jadeer-blackboard/) 的渐进式教程。黑板库本身不依赖其他库；示例的后半部分把它和 [`jadeer-state-manager`](/docs/jadeer-state-manager/) 组合成一个“守卫 AI”：

- 黑板存**事实**：玩家可见吗？距离多少？还有弹药吗？搜索计时多久？
- 状态机管**控制流**：巡逻、追击、攻击、搜索
- 状态机守卫读取黑板；进入/更新钩子把结果写回黑板
- watcher 记录 UI 变化；规则从事实派生新事实

完整代码：

- [examples/jadeer_blackboard_tour/main.jde](https://github.com/DeerLuuu/jadeer-blackboard/blob/main/examples/blackboard_tour/main.jde)
- 库源码：`S:\jadeer-libs\blackboard\src\`
- 独立黑板演示：`S:\jadeer-libs\blackboard\main.jde`（14 checks）
- 库测试：`S:\jadeer-libs\blackboard\tests\blackboard_test.jde`（87 checks）

## 快速运行

先跑只有黑板的演示：

```powershell
cd S:\jadeer-libs\blackboard
S:\jadeer\build\Release\jadeer.exe run main.jde --sema-root .
S:\jadeer\build\Release\jadeer.exe run tests\blackboard_test.jde --sema-root .
```

```text
JADEER BLACKBOARD DEMO
player.hp = 75, keys = 4
watch log = 4 events
rules fired = 2, hinted = 警戒升级
snapshot size = 8, revision = 17
BLACKBOARD_DEMO_PASS checks=14
BLACKBOARD_TESTS_PASS checks=87
```

组合示例（黑板 + 状态机，两个库的 `src/` 放进同一个 sema root）：

```powershell
$stage = 'build\jadeer-blackboard-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src" | Out-Null
Copy-Item examples\jadeer_blackboard_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\blackboard\src\* "$stage\src" -Force
Copy-Item S:\jadeer-libs\state-manager\src\* "$stage\src" -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

实际输出：

```text
JADEER BLACKBOARD TOUR

== 1. BLACKBOARD CORE ==
  scope player keys = alive, hp, name, speed
  watched keys=7 rulesFired=1 energy=2
  snapshot keys=6 revision=12

== 2. BLACKBOARD × STATE MACHINE · GUARD AI ==
  start: fsm=patrol hint=巡逻 ammo=2
  spotted: fsm=chase hint=追击 alarm=sounding
  attack: fsm=attack hint=攻击 ammo=1 attacks=1
  lost: fsm=search hint=搜索 timer=3
  give up: fsm=patrol hint=巡逻
  hint log: 6 writes; enter log: 6 entries
  hooks: enter_log=patrol, chase, attack, chase, search, patrol

BLACKBOARD_TOUR_PASS checks=23
```

统一 smoke：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\jadeer_blackboard_smoke.ps1
```

```text
blackboard-tests PASS: BLACKBOARD_TESTS_PASS checks=87
blackboard-demo PASS: BLACKBOARD_DEMO_PASS checks=14
blackboard-tour PASS: BLACKBOARD_TOUR_PASS checks=23
JADEER_BLACKBOARD_SMOKE_PASS
```

---

## 第 1 步：类型化事实与默认值

黑板按类型分表存储：`String`、`int`、`float`、`bool`、`object(any)`。同一个 key 只属于一种类型；写其他类型会替换。

```jadeer
from src.blackboard import Blackboard, KIND_INT

var board: Blackboard = Blackboard.new()
board.set_string("player.name", "Archer")
board.set_int("player.hp", 100)
board.set_float("player.speed", 4.5)
board.set_bool("player.alive", true)

print(board.get_int("player.hp"))            # 100
print(board.get_int("missing", 42))         # 42（默认值）
print(board.kind_of("player.hp") == KIND_INT)
print(board.get_int("player.name", -1))     # -1（不做跨类型转换）
```

一次真实的变化：

```jadeer
var rev: int = board.revision()
board.set_int("player.hp", 100)             # 同值 -> false
assert(board.revision() == rev)             # 不增加
board.set_int("player.hp", 80)              # true，revision +1
assert(board.get_int("player.hp") == 80)
```

要点：

- `set_*` 返回 `bool`：值真的变了才是 `true`
- 同值写入不递增 `revision()`，也不通知 watcher
- 空 key 被拒绝（`false`）
- `get_object` / `get_any` 缺失返回 `null`
- `set_object` 每次写入都算变化（浅引用，不做深比较）
- `keys()` 按字典序；`keys_with_prefix()`、`size()`、`remove()`、`clear()` 都可观测

---

## 第 2 步：用 Scope 给事实分命名空间

直接写 `player.hp` 可行，但容易拼错/冲突。`scope("player")` 是一个前缀视图：

```jadeer
var player = board.scope("player")
player.set_int("hp", 100)
print(board.get_int("player.hp"))     # 100

var stats = player.scope("stats")
stats.set_int("kills", 3)             # 实际键 "player.stats.kills"

print(player.keys())                  # 相对键名，自动排序
print(player.size())
print(player.full_key("hp"))          # "player.hp"
```

- `player.prefix()` 非空时带结尾点号：`"player."`
- `keys()` 去掉前缀；`size()` 统计前缀下全部键（含嵌套）
- `clear()` 删除整个前缀子树（`player.stats.*` 也会被清）
- scope 是前缀视图，**没有父子 fallback**；缺失键由 getter 默认值处理
- scope 的 `watch` / `watch_prefix` / `watch_all` 委托给根黑板；回调收到**完整根键名**

---

## 第 3 步：Watcher 监听变化

```jadeer
var seen: Array[String] = []

func on_change(key: String) -> void:
    seen.append(key + "=" + board.get_string(key, "?"))

board.watch_prefix("ui.", on_change)
board.watch_all(on_change)

board.set_string("ui.msg", "ready")   # prefix + all 各通知一次
board.set_int("energy", 2)            # 只有 all 通知
```

- `watch(key, cb)` 精确键
- `watch_prefix(prefix, cb)` 前缀；`prefix=""` 等价全部
- `watch_all(cb)` 全部键
- watcher 回调只有一个 `String` 参数：发生变化的**完整键名**
- id 单调递增；`unwatch(id)` 返回是否成功
- 通知同步发生在写入/删除的调用栈；按 watcher 注册顺序
- 同值写入不通知；类型替换会通知
- `clear()` 按排序后的键名逐个通知
- 回调里递归写同一个 key 可能引发递归通知，需要调用方做重入保护

---

## 第 4 步：上升沿规则（condition → action）

规则把“事实”转换为“另一条事实/动作”：

```jadeer
var fired: int = 0

func enough_energy() -> bool:
    return board.get_int("energy") >= 2

func on_enough_energy() -> void:
    fired += 1
    board.set_string("ui.msg", "能量足够")

var rid: int = board.add_rule(enough_energy, on_enough_energy)
board.update()       # 条件 true 且上次 false -> 触发，返回 1
board.update()       # 保持 true -> 不再触发，返回 0
```

完整语义：

- 只有在显式 `board.update()` 时评估规则（set 只通知 watcher，不自动跑规则）
- **上升沿触发**：condition false → true 时执行 action
- `once=true`：第一次触发后跳过，直到 `reset_rules()`
- `set_rule_enabled(id, enabled)` 会重置该规则的边沿，重新启用后 true 可在下一次 `update` 触发
- `reset_rules()`：所有规则恢复启用、清空边沿/fired/fire_count
- action 可以写黑板；后续规则按注册顺序看到新数据
- 规则没有优先级/并发；按注册顺序评估

示例中的“警戒升级”规则：

```jadeer
func alert_ready() -> bool:
    return board.get_bool("alarm.active") and board.get_int("alarm.threat") >= 2

func alert_action() -> void:
    rule_hits += 1
    board.set_string("ui.hint", "警戒升级")
    board.set_bool("alarm.locked", true)
```

---

## 第 5 步：快照、恢复与 revision

```jadeer
var snap: BlackboardSnapshot = board.snapshot()
board.set_int("player.hp", 1)
board.set_string("debug.temp", "x")
board.restore(snap)
assert(board.get_int("player.hp") == 90)
assert(not board.has("debug.temp"))
```

语义：

- `snapshot()` 复制五张类型表；object 值是浅引用
- `restore(snap)` 用快照替换全部数据并递增 revision
- 默认 `notify=false`：不触发 watcher（回滚不产生 UI 副作用）
- `restore(snap, true)`：通知旧/新键并集（按排序），回调看到恢复后的黑板
- 恢复会重置规则的边沿 `last_result=false`，但不还原规则、watcher、fired/fire_count
- 快照不包含规则、监听器、状态机状态
- 需要整局回滚：恢复黑板后由控制器显式重置/重建状态机（`fsm.start("ready")` 或 `send("reset")`）

---

## 第 6 步：黑板 × 状态机——守卫 AI

现在进入本教程的重点：**状态机只做控制流，黑板只存事实，控制器（GuardController）负责把两者接起来**。

### 事实键

```text
player.visible     bool    玩家是否可见
sense.distance     float   与玩家距离
agent.ammo         int     剩余弹药
search.timer       int     搜索剩余时间
alarm.level        int     警报等级
alarm.locked       bool    警报已锁定
stats.chases       int     追击次数
stats.attacks      int     攻击次数
ui.hint            string  UI 提示
ui.alarm           string  警报 UI
```

### 守卫读取黑板

```jadeer
func sees_player() -> bool:
    return self.board.get_bool("player.visible") and self.board.get_float("sense.distance") < 8.0

func can_attack() -> bool:
    return self.sees_player() and self.board.get_float("sense.distance") <= 2.0 and self.board.get_int("agent.ammo") > 0

func lost_target() -> bool:
    return not self.board.get_bool("player.visible")

func search_done() -> bool:
    return self.board.get_int("search.timer") <= 0
```

### Eventless 条件把事实变成状态迁移

```jadeer
self.fsm.add_state("patrol")
self.fsm.add_state("chase")
self.fsm.add_state("attack")
self.fsm.add_state("search")

self.fsm.add_condition("patrol", "chase", self.sees_player, 10)
self.fsm.add_condition("chase", "attack", self.can_attack, 10)
self.fsm.add_condition("chase", "search", self.lost_target, 5)
self.fsm.add_condition("attack", "chase", self.cannot_attack, 10)
self.fsm.add_condition("search", "chase", self.sees_player, 10)
self.fsm.add_condition("search", "patrol", self.search_done, 1)
self.fsm.start("patrol")
```

`self.fsm.update(dt)` 一次调用可以连续结算多个条件（例如失去目标时 `attack → chase → search`）。

### 钩子把结果写回黑板

```jadeer
func enter_chase() -> void:
    self.board.set_string("ui.hint", "追击")
    self.board.set_int("alarm.level", 2)
    self.board.set_int("stats.chases", self.board.get_int("stats.chases") + 1)

func enter_attack() -> void:
    self.board.set_string("ui.hint", "攻击")
    self.board.set_int("stats.attacks", self.board.get_int("stats.attacks") + 1)
    self.board.set_int("agent.ammo", self.board.get_int("agent.ammo") - 1)

func enter_search() -> void:
    self.board.set_string("ui.hint", "搜索")
    self.board.set_int("search.timer", 3)

func search_tick(_dt: float) -> void:
    var t: int = self.board.get_int("search.timer")
    if t > 0:
        self.board.set_int("search.timer", t - 1)
```

`search_tick` 注册为 `on_update("search", ...)`；每次 `fsm.update(dt)` 先把黑板 `search.timer` 减 1，再由条件转换 `search_done` 在计时归零时切回 `patrol`。

### Watcher 与规则作为副作用层

```jadeer
# UI watcher：只记录 UI 变化
func on_ui_changed(key: String) -> void:
    self.hint_log.append(key + "=" + self.board.get_string(key))

# 黑板规则：alarm.level >= 2 且尚未锁定 -> 写 alarm 事实
func alarm_ready() -> bool:
    return self.board.get_int("alarm.level") >= 2 and not self.board.get_bool("alarm.locked")

func raise_alarm() -> void:
    self.board.set_bool("alarm.locked", true)
    self.board.set_string("ui.alarm", "sounding")
```

驱动一段完整故事：

```jadeer
# 1) 玩家不可见 -> 巡逻
controller.board.set_bool("player.visible", false)
controller.board.set_float("sense.distance", 9.0)
controller.fsm.update(0.1)     # patrol

# 2) 玩家进入视野 -> 守卫 sees_player -> chase
controller.board.set_bool("player.visible", true)
controller.board.set_float("sense.distance", 6.0)
controller.fsm.update(0.1)     # chase
controller.board.update()      # 规则：alarm.level=2 -> alarm.locked / ui.alarm
# 3) 距离足够近 -> can_attack -> attack
controller.board.set_float("sense.distance", 1.2)
controller.fsm.update(0.1)     # attack，ammo 2 -> 1
# 4) 目标消失 -> attack -> chase -> search（连续结算）
controller.board.set_bool("player.visible", false)
controller.fsm.update(0.1)     # search, search.timer = 3
# 5) 搜索计时归零 -> patrol
controller.fsm.update(0.1)     # timer 2
controller.fsm.update(0.1)     # timer 1
controller.fsm.update(0.1)     # timer 0 -> patrol
```

实际日志：

```text
start: fsm=patrol hint=巡逻 ammo=2
spotted: fsm=chase hint=追击 alarm=sounding
attack: fsm=attack hint=攻击 ammo=1 attacks=1
lost: fsm=search hint=搜索 timer=3
give up: fsm=patrol hint=巡逻
hooks: enter_log=patrol, chase, attack, chase, search, patrol
```

### 为什么这样分工

- **状态机不保存业务数据**：`StateMachine` 只存状态名、转换、当前/previous
- **黑板不决定控制流**：它只是事实仓库；规则只做“事实 → 事实”的派生，不做状态迁移
- **控制器**把事实映射成守卫；把状态变化映射成黑板写入；这是唯一的耦合层
- 事件名只有 `String`；需要携带数据时，先写黑板（如 `combat.target`）再 `fsm.send("attack")`
- 不要在 FSM 的 `on_enter` / `on_exit` / `action` 里递归 `send`；用 `guard` 在 `update()` 中轮询黑板事实，或由控制器/规则在安全时机发送事件
- HFSM 历史只恢复状态路径，不恢复黑板；整局回滚需恢复黑板快照并显式重置 FSM
- Parallel 区域建议按命名空间写黑板（`movement.*` / `audio.*` / `combat.*`），一个 key 尽量一个主要写入者

---

## 第 7 步：测试、边界与下一步

库测试 87 checks：

```text
BLACKBOARD_TESTS_PASS checks=87
```

覆盖：

- 类型化存储、同值不变化、类型覆盖、空 key 拒绝、对象引用、键排序、remove/clear/revision
- watcher 精确/前缀/全量、顺序、同值静默、unwatch、clear 通知
- 规则上升沿、保持 true 不重触发、once、禁用/启用边沿重置、remove/reset、action 写黑板
- 快照数据/对象浅引用/隔离/`restore(notify=false|true)` 通知并集
- scope 读写/嵌套/相对键/clear 前缀子树/watch 完整键/规则委托

边界：

- 单线程、同步；没有异步事件队列、事务/批量通知合并
- 对象值浅引用，没有深拷贝
- 没有持久化格式；snapshot 为内存快照
- 没有 scope fallback 父级查找
- 没有规则优先级/并发调度；按注册顺序 update
- watcher 回调异常会传播；递归写同 key 需调用方保护
- 无自动类型转换

下一步可以：

- 把 `GuardController` 拆成多个 Parallel 区域（移动 / AI / 音频），共享一个 `Blackboard`
- 给黑板加持久化（把 snapshot 的五张类型表写成 JSON）或可视化调试面板
- 在真实游戏（例如 [Relic Rush](/docs/tutorial-godot-navigation-demo/)）中用黑板保存分数、计时、目标状态，再通过 watcher 更新 UI

相关页面：[jadeer-blackboard：类型化共享黑板](/docs/jadeer-blackboard/)、[jadeer-state-manager：FSM、分层状态机与并行状态机](/docs/jadeer-state-manager/)、[示例教程：状态机实验室](/docs/tutorial-state-machine-tour/)、[扩展与可选库](/docs/extensions/)
