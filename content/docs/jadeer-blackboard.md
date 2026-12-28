---
title: jadeer-blackboard：类型化共享黑板
description: 纯 Jadeer 的 Blackboard 库 API 参考：String/int/float/bool/object 类型化存储、点号命名空间 Scope、精确/前缀/全局 watcher、上升沿条件-动作规则、snapshot/restore、revision 与对象浅引用；含与 jadeer-state-manager 的组合模式、示例、测试与边界。
section: 工程与参考
order: 17
updated: 2026-12-29
---

`jadeer-blackboard` 是纯 Jadeer 的共享知识库（Blackboard）。它把“当前世界是什么样”集中成类型化事实，供 AI、状态机、游戏循环、任务系统读取与写入，并在变化时通知监听者。它不依赖 Godot、FFI、native 或第三方库。

- 本地目录：`S:\jadeer-libs\blackboard`
- 独立仓库：<https://github.com/DeerLuuu/jadeer-blackboard>
- 组合示例：`examples/blackboard_tour/main.jde`（独立仓库）／主仓库 `examples/jadeer_blackboard_tour/main.jde`
- 渐进式教程：[示例教程：黑板实验室——事实、规则与状态机守卫 AI](/docs/tutorial-blackboard-tour/)
- 状态机库：[jadeer-state-manager](/docs/jadeer-state-manager/)

## 安装到项目

```powershell
New-Item -ItemType Directory -Force -Path <sema>\src | Out-Null
Copy-Item S:\jadeer-libs\blackboard\src\*.jde <sema>\src\ -Force
```

```jadeer
from src.blackboard import Blackboard, BlackboardScope, KIND_INT, KIND_STRING
from src.blackboard_snapshot import BlackboardSnapshot
from src.blackboard_watcher import BlackboardWatcher
from src.blackboard_rule import BlackboardRule
```

## 运行示例与测试

```powershell
cd S:\jadeer-libs\blackboard
jadeer run main.jde --sema-root .
jadeer run tests\blackboard_test.jde --sema-root .
```

预期：

```text
BLACKBOARD_DEMO_PASS checks=14
BLACKBOARD_TESTS_PASS checks=87
```

组合示例（需同时 staging `jadeer-blackboard/src` 与 `jadeer-state-manager/src` 到同一个 `src/`）：

```text
JADEER BLACKBOARD TOUR
...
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

# 数据模型

`Blackboard` 按类型分五张表存储：

```text
String / int / float / bool / object(any)
```

一个 key 同时只属于一种类型；写入另一种类型的 setter 会删除旧类型并替换。空 key 被 setter 拒绝（返回 `false`）。类型化 getter 不做跨类型转换：`get_int` 读取 float/string 键时返回默认值。

```jadeer
var board: Blackboard = Blackboard.new()
board.set_string("player.name", "Archer")
board.set_int("player.hp", 100)
board.set_float("player.speed", 4.5)
board.set_bool("player.alive", true)
board.set_object("player.target", target_object)   # any；按引用保存

print(board.get_string("player.name"))
print(board.get_int("player.hp"))
print(board.get_float("player.speed"))
print(board.get_bool("player.alive"))
print(board.get_object("player.target"))
```

## 类型常量

```text
KIND_MISSING = -1
KIND_STRING  = 0
KIND_INT     = 1
KIND_FLOAT   = 2
KIND_BOOL    = 3
KIND_OBJECT  = 4
```

## 数据 API

```text
set_string(key, value) -> bool
set_int(key, value) -> bool
set_float(key, value) -> bool
set_bool(key, value) -> bool
set_object(key, value: any) -> bool

get_string(key, default="") -> String
get_int(key, default=0) -> int
get_float(key, default=0.0) -> float
get_bool(key, default=false) -> bool
get_object(key) -> any                # 缺失返回 null
get_any(key) -> any                   # 任意类型值；缺失返回 null

has(key) / contains(key) -> bool
kind_of(key) -> int
remove(key) -> bool
clear() -> void

keys() -> Array[String]               # 字典序
keys_with_prefix(prefix) -> Array[String]
size() / count() / is_empty()
revision() -> int
```

语义：

- **同值写入不产生变化**：如果 key 在当前类型表中已经是相同值，`set_*` 返回 `false`，不递增 revision，不通知 watcher
- **类型替换**：key 从 int 改为 string（或任何其他类型）视为变化，旧类型项被删除
- **object**：`set_object` 每次写入都返回 `true` 并通知（库不猜测对象的深相等/身份）；快照只保存浅引用
- `remove(key)`：存在时删除并通知；返回是否删除了键
- `clear()`：清空全部键；revision 只加一次；按排序后的旧键名依次通知各自 watcher
- `revision()`：每次有效数据变化递增；`clear`、`restore` 也递增
- `get_object` / `get_any` 缺失返回 `null`
- `get_any` 返回已存值（任意类型）；用于日志/调试/动态规则，失去静态类型保护

---

# 监听（Watchers）

```jadeer
var board: Blackboard = Blackboard.new()

func on_hp(key: String) -> void:
    print("changed " + key)

var id: int = board.watch("player.hp", on_hp)
```

## API

```text
watch(key, cb: Callable) -> int          # 精确键
watch_prefix(prefix, cb: Callable) -> int # 前缀匹配（prefix="" 等价 watch_all）
watch_all(cb: Callable) -> int
unwatch(watcher_id) -> bool
watcher_count() -> int
clear_watchers() -> void
```

- watcher 回调签名：`cb(changed_key: String) -> void`，收到**变化的键名**
- id 从 1 单调递增；空 key 的 `watch` 返回 `-1`
- 通知在 `set_*` / `remove` / `clear` 的调用栈中**同步**执行，顺序为 watcher 注册顺序
- `set_*` 返回 false（相同值）时不通知；类型替换会通知
- 在一次通知中目标 watcher 列表先被快照，因此回调里 `unwatch`/新增 watcher 不会打乱当前通知
- `clear()` 按 keys 排序顺序逐个通知被删除的键
- watcher 回调中递归修改同一个 key 可能引发递归通知，调用方需自行做重入保护；库不提供事件队列

```jadeer
func on_ui(key: String) -> void:
    print("ui changed: " + key)

board.watch_prefix("ui.", on_ui)
board.set_string("ui.hint", "巡逻")     # on_ui("ui.hint")
board.set_string("player.hp", "90")    # 不触发 on_ui 的 watcher id
```

---

# 规则（Rules）

规则把“黑板事实”变成“条件-动作”反应，适合低代码/声明式逻辑：

```jadeer
func low_hp() -> bool:
    return board.get_int("player.hp") < 30

func warn() -> void:
    board.set_string("ui.hint", "HP 低！")

var rid: int = board.add_rule(low_hp, warn, false)
board.set_int("player.hp", 20)
board.update()          # condition 从 false -> true：action 执行，返回 1
board.update()          # 仍为 true：返回 0
board.set_int("player.hp", 80)
board.update()          # false，无动作
board.set_int("player.hp", 10)
board.update()          # 再次上升沿：action 再次执行
```

## API

```text
add_rule(condition: Callable, action: Callable, once=false) -> int
remove_rule(rule_id) -> bool
get_rule(rule_id) -> BlackboardRule?
rule_count() -> int
set_rule_enabled(rule_id, enabled) -> bool
reset_rules() -> void
update() -> int                 # 本次调用新增触发的规则数
```

`BlackboardRule` 字段：

```text
id: int
condition: Callable       # 无参 -> bool
action: Callable          # 无参 -> void
once: bool
enabled: bool
last_result: bool         # 上次评估结果
fired: bool               # 是否曾触发
fire_count: int
```

语义：

- **只在 `update()` 中评估**，不自动在 `set` 时运行；`set` 只负责通知 watcher
- **上升沿触发**：本轮 condition 为 true 且 `last_result` 为 false 时执行 action，随后设置 `last_result=true`
- `once=true`：首次触发后 `fired=true`，之后被跳过直到 `reset_rules()`
- `set_rule_enabled(id, enabled)` 会重置该规则的 `last_result=false`；重新启用后，如果 condition 为 true，可在下一次 `update()` 触发
- `reset_rules()`：所有规则恢复 `enabled=true`、`last_result=false`、`fired=false`、`fire_count=0`
- action 可以写黑板；后续规则按插入顺序评估，会看到修改后的值
- action 可以 `send` 状态机事件（状态机不在 FSM 的 enter/exit/action 中递归 send 的前提下）；推荐在控制器层把黑板事件转换为状态机事件
- 规则不做异常捕获；action/condition 内异常会传播
- 没有规则优先级：按注册顺序评估；需要顺序请按注册顺序添加

---

# 快照（Snapshot）

```jadeer
var snap: BlackboardSnapshot = board.snapshot()
board.set_int("player.hp", 1)
board.set_string("debug.temp", "x")
board.restore(snap)
assert(board.get_int("player.hp") == 100)
```

```text
snapshot() -> BlackboardSnapshot
restore(snap, notify=false) -> void
```

`BlackboardSnapshot` 字段：

```text
strings: Dictionary[String, String]
ints: Dictionary[String, int]
floats: Dictionary[String, float]
bools: Dictionary[String, bool]
objects: Dictionary[String, any]
revision: int
size() -> int
```

语义：

- `snapshot()` 复制五张类型表；object 值是浅引用，不深拷贝对象内部
- `restore(snap)` 用快照内容替换全部数据；`revision` 递增
- 默认 `notify=false`：恢复期间**不触发 watcher**，避免回滚时产生 UI/逻辑副作用
- `restore(snap, true)`：通知旧/新键的并集（排序后的每个键）；回调看到的是恢复后的黑板
- 恢复会清空所有规则的 `last_result`（让边沿重新评估），但**不恢复/不重置** watcher、rules、`fired`/`fire_count`
- 快照不包含规则、监听器、状态机状态；也不回滚 `jadeer-state-manager` 的当前状态/历史路径
- 需要“整局回滚”时：恢复黑板快照后，由控制器显式重置/重建状态机（例如 `fsm.start("ready")` 或 `send("reset")`）

---

# 作用域视图（BlackboardScope）

命名空间前缀视图，不复制数据：

```jadeer
var board: Blackboard = Blackboard.new()
var player: BlackboardScope = board.scope("player")
player.set_int("hp", 100)              # 实际写入 "player.hp"
print(board.get_int("player.hp"))       # 100
print(player.get_int("hp"))             # 100

var stats: BlackboardScope = player.scope("stats")
stats.set_int("kills", 3)               # "player.stats.kills"
```

## API

```text
board.scope(prefix) -> BlackboardScope
scope.scope(subprefix) -> BlackboardScope
scope.prefix() -> String        # 非空前缀带结尾 "."，如 "player."
scope.full_key(key) -> String
scope.board() -> Blackboard

# 与 Blackboard 一致的类型化数据 API（自动加前缀）：
has / kind_of / get_string / get_int / get_float / get_bool / get_object / get_any
set_string / set_int / set_float / set_bool / set_object / remove
keys() -> Array[String]        # 去掉前缀，按字典序
size() / is_empty() / revision()
clear()                        # 删除整个前缀子树（含嵌套 scope 的键）

# watcher / rule 委托给根黑板：
watch(key, cb)                 # 实际监听 full_key；回调收到完整键名
watch_prefix(prefix, cb)
watch_all(cb)
unwatch(id)
add_rule(condition, action, once=false)
update()
remove_rule(id)
reset_rules()
```

注意：

- `prefix()` 返回的字符串带结尾 `.`（非空时）；`full_key("hp") == "player.hp"`
- `keys()` 返回**相对键名**；`size()` 统计该前缀下的全部键（含嵌套）
- `clear()` 删除该前缀下所有键（包括 `player.stats.*`），不影响其他前缀
- scope 的 `watch` 回调收到**完整根键名**（`player.hp`），不是相对键
- scope 是前缀视图，没有父子 fallback 查找：读取缺失 key 使用 getter 默认值

---

# 与 jadeer-state-manager 组合

推荐分工：

```text
黑板：事实（player.visible / sense.distance / agent.ammo）、UI 提示、统计数据
状态机：状态与迁移（patrol / chase / attack / search）
控制器：guard 读黑板；enter/exit/update 钩子写黑板
规则：事实 → 另一条事实（alarm.level → alarm.locked + ui.alarm）
watcher：UI 副作用、日志、指标
```

独立示例 `examples/blackboard_tour/main.jde` 的 `GuardController`：

```jadeer
# 守卫读取黑板
func sees_player() -> bool:
    return self.board.get_bool("player.visible") and self.board.get_float("sense.distance") < 8.0

# 条件转换由黑板事实驱动
self.fsm.add_condition("patrol", "chase", self.sees_player, 10)
self.fsm.add_condition("chase", "attack", self.can_attack, 10)
self.fsm.add_condition("chase", "search", self.lost_target, 5)

# 进入状态时写回黑板
func enter_chase() -> void:
    self.board.set_string("ui.hint", "追击")
    self.board.set_int("alarm.level", 2)

# 黑板规则写 alarm 事实
func alarm_ready() -> bool:
    return self.board.get_int("alarm.level") >= 2 and not self.board.get_bool("alarm.locked")

func raise_alarm() -> void:
    self.board.set_bool("alarm.locked", true)
    self.board.set_string("ui.alarm", "sounding")
```

运行结果：

```text
patrol (start) -> chase (player.visible=true, distance=6) -> attack (distance=1.2)
-> search (player.visible=false -> chase -> search) -> patrol (search.timer reaches 0)
```

完整输出：

```text
JADEER BLACKBOARD TOUR
...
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

组合原则：

- 事件名只有字符串；携带数据先写黑板（如 `combat.target`）再 `state_machine.send("attack")`
- 状态机钩子不要递归 `send`；让守卫在 `update()` 轮询黑板事实，或在控制器层由 watcher/rule 产生事件
- 一个 key 尽量只有一个主要写入者；Parallel 区域按命名空间使用（`movement.*`、`audio.*`、`combat.*`）
- HFSM 历史只恢复状态路径；黑板的业务快照由调用方保存/恢复
- 黑板快照不会回滚 FSM 状态；整局回滚时二者分别恢复
- 规则只在 `board.update()` 轮询；如果希望自变更立即响应，用 watcher 设置事件标志，在下一帧 `update()` 统一处理

---

# 测试矩阵与边界

`tests/blackboard_test.jde` 87 checks 覆盖：

- 类型化 set/get/kind/default、同值不变化、类型覆盖、空 key 拒绝、对象引用、keys 排序/前缀、remove/clear、revision
- watcher：精确/前缀/全量、通知顺序、同值不通知、unwatch、remove/clear 通知、`clear_watchers`
- rules：false 不触发、上升沿、保持 true 不重复、once、禁用/启用、重新启用边沿重置、remove、reset、action 写黑板、id 递增
- snapshot：五类数据恢复、删除新增键、object 浅引用、快照隔离、restore 通知并集与排序
- scope：前缀读写、嵌套、相对 keys、scope watch 完整键回调、前缀隔离、scope clear 前缀子树、rule 委托

边界：

- 单线程、同步；无异步事件队列、无事务/批量通知合并
- 无深拷贝；object 为 `any` 浅引用
- 无持久化/序列化格式（可自行序列化 snapshot 的五张表）
- 无层级 fallback；scope 只是前缀视图
- 无规则优先级/并发调度；update 按注册顺序
- watcher 回调异常会传播；回调内递归写同 key 需调用方保护
- 无自动类型转换

## 相关页面

- [示例教程：黑板实验室——事实、规则与状态机守卫 AI](/docs/tutorial-blackboard-tour/)
- [jadeer-state-manager：FSM、分层状态机与并行状态机](/docs/jadeer-state-manager/)
- [示例教程：状态机实验室](/docs/tutorial-state-machine-tour/)
- [扩展与可选库](/docs/extensions/)
