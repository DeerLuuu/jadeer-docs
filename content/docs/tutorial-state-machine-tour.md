---
title: 示例教程：状态机实验室——FSM、HFSM 与并行状态机
description: jadeer-state-manager 的渐进式实战教程：从地牢之门的扁平 FSM（事件、守卫、动作、条件转换、全局转换），到冒险者的分层状态机（嵌套状态、事件冒泡、LCA 进出、浅/深历史），再到门/冒险者/音乐三个区域并行的状态机；含独立可运行示例 examples/jadeer_state_machine_tour、真实验证输出、116 checks 测试矩阵，以及 Relic Rush 游戏中的 FSM 实战。
section: 示例
order: 10
updated: 2026-12-29
---

这一篇是 [`jadeer-state-manager`](/docs/jadeer-state-manager/) 的独立渐进式教程。示例完全不用 Godot，纯控制台运行，用三幕把状态机从「能用」带到「用得稳」：

1. **FSM**：地牢之门的开关
2. **HFSM**：冒险者的站立、奔跑、跳跃、受击与恢复
3. **Parallel**：门 + 冒险者 + 音乐三个区域同时运行

完整教程代码：

- [examples/jadeer_state_machine_tour/main.jde](https://github.com/DeerLuuu/jadeer-state-manager/blob/main/examples/state_machine_tour/main.jde)
- 库源码：`S:\jadeer-libs\state-manager\src\`
- 库测试：`S:\jadeer-libs\state-manager\tests\state_manager_test.jde`

## 快速运行

```powershell
$stage = 'build\jadeer-state-machine-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src" | Out-Null
Copy-Item examples\jadeer_state_machine_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\state-manager\src\* "$stage\src" -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

预期：

```text
JADEER STATE MANAGER TOUR

== 1. FSM · 地牢之门 ==
  door: locked
  door: key turns
  door: closed
  door: open
  door: leaving open
  door: closed
  door: locked
  door: broken open
  final door state = broken

== 2. HFSM · 冒险者 ==
  active path = alive > air > fall
  shallow/deep history restored run / fall

== 3. PARALLEL · 地牢潜行 ==
  start: door=locked;hero=idle;music=quiet
  music: tension
  unlock: door=open;hero=idle;music=tension
  music: battle
  hit: door=open;hero=stunned;music=battle
  music: tension
  final: door=open;hero=walk;music=tension

STATE_MACHINE_TOUR_PASS checks=62
```

运行库测试：

```powershell
cd S:\jadeer-libs\state-manager
S:\jadeer\build\Release\jadeer.exe run tests\state_manager_test.jde --sema-root .
# STATE_MANAGER_TESTS_PASS checks=116
```

---

## 第 1 步：扁平 FSM——地牢之门

先只做一台门状态机：

```jadeer
from src.state_machine import StateMachine

var door: StateMachine = StateMachine.new()

func door_enter_locked() -> void:
    print("  door: locked")

func demo_fsm() -> void:
    door.add_state("locked")
    door.add_state("closed")
    door.add_state("open")
    door.add_state("broken")
    door.on_enter("locked", door_enter_locked)

    door.add_transition("closed", "open", "open")
    door.add_transition("open", "closed", "close")
    door.add_transition("*", "locked", "relock")

    door.start("locked")
    print(door.current())      # locked
    print(door.previous())     # ""
```

要点：

- 状态是字符串名；`start(name)` 进入初始状态
- `send("open")` 触发事件转换
- `"*"` 是 any-state 全局转换：无论当前在哪个状态，`relock` 都回到 `locked`
- `on_enter(name, callback)` 注册进入钩子；钩子是**无参** `Callable`
- `current()` 当前状态，`previous()` 上一个状态，`is_state(name)` 判断

本步输出：

```text
door: locked
door: closed
door: open
```

---

## 第 2 步：守卫、动作与条件转换

门不是随时都能打开：需要钥匙；也可以用蛮力砸开；开门后还会自动关上。

```jadeer
var door_has_key: bool = false
var door_force: bool = false
var door_auto: bool = false

func door_can_unlock() -> bool:
    return door_has_key

func door_can_smash() -> bool:
    return door_force

func door_action_unlock() -> void:
    print("  door: key turns")

func door_auto_close() -> bool:
    return door_auto

door.add_guarded_action_transition("locked", "closed", "unlock", door_can_unlock, door_action_unlock)
door.add_guarded_action_transition("locked", "broken", "smash", door_can_smash, door_action_smash)
door.add_condition("open", "closed", door_auto_close)
```

运行：

```jadeer
door.start("locked")
assert(not door.send("unlock"))         # 没钥匙 -> 守卫失败，仍 locked
door_has_key = true
assert(door.send("unlock"))             # 有钥匙 -> closed，action 执行
assert(door.send("open"))               # closed -> open
door_auto = true
assert(door.update(0.1))                # eventless 条件：open -> closed
door_auto = false
assert(door.send("relock"))             # 全局转换 -> locked
door_force = true
assert(door.send("smash"))              # 守卫通过 -> broken
```

三类转换的区别：

| 转换 | 触发方式 | 本例 |
|---|---|---|
| 普通事件转换 `add_transition` | `send(event)` | `closed --open--> open` |
| 守卫事件转换 `add_guarded_transition` | `send(event)` + guard 返回 true | `locked --unlock--> closed` |
| 动作转换 `add_action_transition` / `add_guarded_action_transition` | 转换时执行 action | `door: key turns` |
| Eventless 条件 `add_condition` | 每次 `update(dt)` 轮询 guard | `open --auto_close--> closed` |

注意：`send("open")` 之后框架会**自动连续结算 eventless 条件**；如果 `door_auto` 一开始就是 `true`，`open` 会立刻变成 `closed`。本例保持 `door_auto=false`，在需要时再置 true 并 `update`。

输出片段：

```text
door: locked
door: key turns
door: closed
door: open
door: leaving open
door: closed
door: locked
door: broken open
final door state = broken
```

`on_exit("open", ...)` 在离开 open 时打印 `door: leaving open`。

### 本步学到的 FSM API

```text
add_state(name)
has_state(name) / state_count() / states()
start(name) / stop()
current() / previous() / is_state(name)
on_enter(name, cb) / on_exit(name, cb) / on_update(name, cb)
add_transition(from, to, event_name)
add_guarded_transition(from, to, event_name, guard)
add_action_transition(from, to, event_name, action)
add_guarded_action_transition(from, to, event_name, guard, action)
add_condition(from, to, guard, priority=0)
send(event_name) -> bool
update(dt) -> bool
```

- 守卫/动作都是无参 `Callable`；`guard` 返回 `bool`，`action` 返回 void
- `add_*` 返回 order 索引；无效来源/目标返回 `-1`
- `priority` 大者先；同优先级按插入顺序
- 条件循环超过 64 步抛 `ValueError`
- 转换顺序：`exit → action → enter`；自转换也执行完整退出/进入

---

## 第 3 步：HFSM——把冒险者组织成状态树

扁平的 `idle/walk/run/jump/fall` 会让每个状态都重复处理 `jump`、`hit`。分层后：

```text
alive
├── grounded
│   ├── idle
│   ├── walk
│   └── run
├── air
│   ├── jump
│   └── fall
└── stunned
```

```jadeer
from src.hierarchical_state_machine import HierarchicalStateMachine

var hero: HierarchicalStateMachine = HierarchicalStateMachine.new()
hero.add_state("alive")
hero.add_state("grounded", "alive")
hero.add_state("idle", "grounded")
hero.add_state("walk", "grounded")
hero.add_state("run", "grounded")
hero.add_state("air", "alive")
hero.add_state("jump", "air")
hero.add_state("fall", "air")
hero.add_state("stunned", "alive")

hero.set_initial("alive", "grounded")
hero.set_initial("grounded", "idle")
hero.set_initial("air", "jump")

hero.add_transition("idle", "walk", "move")
hero.add_transition("walk", "run", "sprint")
hero.add_transition("walk", "idle", "stop")

# 父状态统一处理子状态的事件
hero.add_transition("grounded", "air", "jump")
hero.add_transition("air", "grounded", "land")
hero.add_transition("alive", "stunned", "hit")
```

运行：

```jadeer
hero.start("idle")
assert(hero.current() == "idle")
assert(hero.active_path().size() == 3)        # alive / grounded / idle
assert(hero.is_active("alive"))               # 祖先也算 active
assert(hero.is_active("grounded"))
assert(not hero.is_active("air"))

assert(hero.send("move"))                     # idle -> walk
assert(hero.send("sprint"))                   # walk -> run
assert(hero.send("jump"))                     # run 冒泡到 grounded，进入 air 的初始 jump
assert(hero.current() == "jump")
assert(hero.is_active("air"))
assert(not hero.is_active("grounded"))
```

### 事件冒泡

`hero.send("jump")` 发生在 `run` 叶子，但 `jump` 转换声明在 `grounded` 上：

```text
尝试当前叶子 run → 没有 jump
尝试祖先 grounded → 有 grounded --jump--> air
停止向上，执行转换
```

进入目标 `air`（compound）时，沿 `initial` 下降到 `jump`，所以最终活动路径是：

```text
alive > air > jump
```

### 状态查询

- `current()` = 当前叶子，如 `"run"`、`"jump"`
- `active_path()` = root → leaf 的完整数组，如 `["alive","grounded","run"]`
- `is_active(name)` = 叶子或任意活动祖先
- `is_state(name)` = 只比较叶子

---

## 第 4 步：LCA 进出、钩子与历史

### 进出按最低公共祖先

假设当前在 `alive > grounded > walk`，`send("jump")` 到 `alive > air > jump`：

```text
旧路径: alive > grounded > walk
新路径: alive > air > jump
公共:   alive
退出:   walk, grounded     （leaf → 向上）
执行:   action（如果有）
进入:   air, jump          （向上 → leaf）
保持:   alive（不重复 enter/exit）
```

`send("hit")` 从 `alive > air > jump` 到 `alive > stunned`：

```text
退出: jump, air
进入: stunned
保持: alive
```

钩子注册：

```jadeer
hero.on_enter("walk", func() -> void: hero_log.append("enter:walk"))
hero.on_exit("walk", func() -> void: hero_log.append("exit:walk"))
hero.on_update("run", func(dt: float) -> void: hero_log.append("tick"))   # on_update 需要一个 float 参数
```

- `on_enter`：沿 root→leaf
- `on_exit`：沿 leaf→root
- `on_update(dt)`：每个活动状态都会调用，root→leaf

### 浅/深历史

先跑到 `run`，然后跳进 `air/jump`，再被 `hit` 到 `stunned`：

```jadeer
hero.start("run")
hero.send("jump")      # alive > air > jump
hero.send("hit")       # alive > stunned
```

此时恢复：

- **浅历史**（只记直接子状态）`recover` 目标是 `grounded`：之前 `grounded` 的直接子状态是 `run`，所以恢复 `alive > grounded > run`

```jadeer
hero.add_history_transition("stunned", "grounded", "recover", false)
assert(hero.send("recover"))
assert(hero.current() == "run")
```

- **深历史**（记完整叶子）`recover_air` 目标是 `air`：之前 `air` 下最后活动叶子是 `fall`（先 `jump`，然后 `apex` 到 `fall`），所以恢复 `alive > air > fall`

```jadeer
hero.add_history_transition("stunned", "air", "recover_air", true)
hero.start("run")
hero.send("jump")
hero.send("apex")      # alive > air > fall
hero.send("hit")       # alive > stunned
assert(hero.send("recover_air"))
assert(hero.current() == "fall")
```

历史只对 `add_history_*` 转换生效；普通转换到 compound 仍走 `initial`。历史按 compound 分别记录，首次进入无历史时按 initial。

### 条件转换

```jadeer
var stamina_low: bool = false

func hero_stamina_low() -> bool:
    return stamina_low

hero.add_condition("run", "walk", hero_stamina_low)
```

`update(dt)` 调用活动状态的 `on_update(dt)`，然后从最深状态向根找条件转换；若 `stamina_low` 为 true，`run` 自动转回 `walk`。

---

## 第 5 步：Parallel——门、冒险者、音乐同时运行

现在把三个独立机器放进一个并行状态机：

```jadeer
from src.parallel_state_machine import ParallelStateMachine

var run: ParallelStateMachine = ParallelStateMachine.new()
run.add_region("door", door2, "locked")
run.add_region("hero", hero, "idle")
run.add_region("music", music, "quiet")
run.start_all()
print(run.current())     # door=locked;hero=idle;music=quiet
```

三个区域各有自己的状态和转换。例如音乐区域：

```jadeer
music.add_state("quiet")
music.add_state("tension")
music.add_state("battle")
music.add_transition("quiet", "tension", "unlock")
music.add_transition("tension", "battle", "hit")
music.add_transition("tension", "quiet", "recover")
music.add_transition("battle", "tension", "recover")
```

### 广播事件

```jadeer
assert(run.send("unlock"))
# door: locked -> open
# music: quiet -> tension
# hero: idle -> idle（忽略 unlock）
assert(run.region_state("door") == "open")
assert(run.is_region_state("music", "tension"))
assert(run.is_region_state("hero", "idle"))
```

同一条 `unlock` 被 door 和 music 两个区域各自消费；hero 忽略它。

### 定向事件

```jadeer
assert(run.send_to("hero", "move"))
assert(run.region_state("hero") == "walk")
assert(run.region_state("door") == "open")      # 不受影响
```

### 区域查询与谓词

```jadeer
run.all_in({"door": "open", "hero": "walk", "music": "tension"})   # true
run.any_in({"hero": "run", "music": "tension"})                    # true
```

### 广播 hit、恢复、并行 update

```jadeer
run.send("jump")           # hero: walk -> jump；door/music 忽略
run.send("hit")            # hero: jump -> stunned；music: tension -> battle
run.send_to("hero", "recover")   # 浅历史 -> walk
run.send_to("music", "recover")  # battle -> tension

stamina_low = false
run.send_to("hero", "sprint")    # walk -> run
stamina_low = true
run.update(0.016)                # 并行 update：hero run -> walk（条件）
```

最终：

```text
final: door=open;hero=walk;music=tension
```

完整运行输出：

```text
== 3. PARALLEL · 地牢潜行 ==
  start: door=locked;hero=idle;music=quiet
  music: tension
  unlock: door=open;hero=idle;music=tension
  music: battle
  hit: door=open;hero=stunned;music=battle
  music: tension
  final: door=open;hero=walk;music=tension
```

### Parallel API

```text
add_region(name, machine: StateMachineLike, initial_state)
region_count() / region_names()
start_all()                 # 推荐；start("任意") 也启动所有区域并忽略参数
is_started()
send(event) -> bool         # 广播；任一区域消费即 true
send_to(region, event) -> bool
update(dt) -> bool
region_state(region) -> String
is_region_state(region, state) -> bool
all_in(states) / any_in(states)
current() -> String         # "region=state;..." 观测摘要
```

- 每个区域是 `StateMachineLike`：FSM、HFSM 或另一个 Parallel 都可以作为 region
- `run.add_region("hero", hero_hfsm, "idle")` 的 HFSM 初始状态必须是有效状态（例如 `"idle"`）
- 嵌套 Parallel 的 `start` 忽略 initial 参数并自行启动内部区域

---

## 第 6 步：测试与冒烟

库自带的 116 checks 测试覆盖三类机器；独立 tour 的 62 checks 覆盖三幕示例。

```powershell
cd S:\jadeer-libs\state-manager
S:\jadeer\build\Release\jadeer.exe run main.jde --sema-root .
S:\jadeer\build\Release\jadeer.exe run tests\state_manager_test.jde --sema-root .
```

主仓库统一 smoke：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\jadeer_state_machine_smoke.ps1
```

```text
state-manager-tests PASS: STATE_MANAGER_TESTS_PASS checks=116
state-manager-demo PASS: STATE_MACHINE_TOUR_PASS checks=62
state-machine-tour PASS: STATE_MACHINE_TOUR_PASS checks=62
JADEER_STATE_MACHINE_SMOKE_PASS
```

`tests/state_manager_test.jde` 验证的边界包括：

- FSM：重复/无效状态、守卫成功与失败、enter/exit/action/update 顺序、事件后 eventless 结算、全局转换、优先级、条件轮询、未知事件、stop
- HFSM：复合初始下降、祖先冒泡、LCA 进出/钩子顺序、浅/深历史、条件转换、活动状态 `on_update`、全局转换、stop
- Parallel：区域注册/重名拒绝、广播多区域消费、定向发送、`all_in`/`any_in`、update 条件、嵌套 Parallel

---

## 第 7 步：在 Relic Rush 游戏里使用 FSM

[遗迹寻宝 · Relic Rush](/docs/tutorial-godot-navigation-demo/) 的第 3 步就用上了 `StateMachine`，把原先的手工整数状态替换为真正的事件驱动状态机：

```jadeer
from vendor.state_manager.state_machine import StateMachine

var fsm: StateMachine = StateMachine.new()

fsm.add_state("ready")
fsm.add_state("playing")
fsm.add_state("win")
fsm.add_state("lose")
fsm.add_transition("ready", "playing", "start")
fsm.add_transition("playing", "win", "win")
fsm.add_transition("playing", "lose", "timeout")
fsm.add_transition("win", "ready", "retry")
fsm.add_transition("lose", "ready", "retry")
fsm.add_transition("*", "ready", "reset")
fsm.start("ready")
```

游戏里的使用：

```jadeer
# 开始一局
fsm.send("start")

# 回营地 -> 胜利
fsm.send("win")

# 倒计时归零 -> 失败
fsm.send("timeout")

# 打开/重置
fsm.send("reset")

# 查询
if fsm.is_state("playing"):
    self.walker.advance(FRAME_DT)
```

这样 `StateMachine` 是唯一状态来源；UI 禁用、目标选择、计时、移动和胜负结算都只查询 `fsm.is_state("playing")` 等，不再维护独立的 `int state`。

Relic Rush 以 vendored 方式内嵌本库：`vendor/state_manager/state_machine.jde`（导入改写为 `from vendor.state_manager.*`）；`run.ps1` / smoke / GIF 脚本会自动 staging `S:\jadeer-libs\state-manager\src` 并完成改写。

---

## 设计边界与选型建议

- **只要一个对象的不同事件状态**：用 `StateMachine`（如 Relic Rush 游戏循环、UI 模式、门/按钮）
- **状态有层次、子状态共享父级行为**：用 `HierarchicalStateMachine`（角色 AI、菜单层级、工作流）
- **多个互不干扰的子系统同时运行、共享广播事件**：用 `ParallelStateMachine`（角色移动 + 音频 + 门 + 动画）
- **需要记住打断前的状态**：HFSM 的 `add_history_transition(..., deep=false|true)`
- **需要数据驱动切换**：用 `guard` 无参回调读取外部标志/服务
- 本库**没有**：事件队列、异步/延迟事件、状态图可视化、代码生成、最终状态语义、线程安全
- 不要在 enter/exit/action 内递归 `send` 同一机器；用 `guard` + `update` 或外部驱动事件

相关页面：[jadeer-state-manager：FSM、分层状态机与并行状态机](/docs/jadeer-state-manager/)、[示例教程：黑板实验室](/docs/tutorial-blackboard-tour/)（状态机与黑板组合的守卫 AI）、[遗迹寻宝 · Relic Rush 渐进式游戏教程](/docs/tutorial-godot-navigation-demo/)、[扩展与可选库](/docs/extensions/)
