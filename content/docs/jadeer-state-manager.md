---
title: jadeer-state-manager：FSM、分层状态机与并行状态机
description: 纯 Jadeer 的状态机库完整 API 参考：StateMachine（事件/条件转换、守卫、动作、钩子、优先级、全局转换）、HierarchicalStateMachine（嵌套状态、事件冒泡、LCA 进出、浅/深历史）、ParallelStateMachine（正交区域、广播/定向事件、all_in/any_in）与 Transition/StateMachineLike；含语义规则、安装、测试与边界。
section: 工程与参考
order: 16
updated: 2026-12-29
---

`jadeer-state-manager` 是纯 Jadeer 的状态机库，包含三种主流状态机：

| 类 | 模块 | 用途 |
|---|---|---|
| `StateMachine` | `src/state_machine.jde` | 扁平有限状态机（FSM） |
| `HierarchicalStateMachine` | `src/hierarchical_state_machine.jde` | 分层有限状态机（HFSM，statecharts 风格嵌套状态） |
| `ParallelStateMachine` | `src/parallel_state_machine.jde` | 并行状态机（正交 regions 同时运行） |
| `Transition` | `src/transition.jde` | 转换对象：来源、目标、事件、守卫、动作、优先级、历史模式 |
| `StateMachineLike` | `src/state_machine_like.jde` | 三种机器共同实现的接口，使 HFSM / Parallel 可以嵌套为 Parallel 的区域 |

不依赖 Godot、FFI、native 扩展、反射或第三方库；同步、确定性，全部核心是纯 Jadeer。

- 本地目录：`S:\jadeer-libs\state-manager`
- 可运行示例：`examples/jadeer_state_machine_tour/main.jde`（地牢之门 FSM / 冒险者 HFSM / 并行潜行）
- 渐进式教程：[示例教程：状态机实验室——FSM、HFSM 与并行状态机](/docs/tutorial-state-machine-tour/)
- 实际游戏用例：[遗迹寻宝 · Relic Rush](/docs/tutorial-godot-navigation-demo/) 用 `StateMachine` 驱动 READY / PLAYING / WIN / LOSE
- 独立仓库：<https://github.com/DeerLuuu/jadeer-state-manager>

## 安装到项目

没有包管理器，复制 `src/` 即可：

```powershell
# 仓库根；<sema> 替换成你的 sema root
New-Item -ItemType Directory -Force -Path <sema>\src | Out-Null
Copy-Item S:\jadeer-libs\state-manager\src\*.jde <sema>\src\ -Force
```

```jadeer
from src.state_machine import StateMachine
from src.hierarchical_state_machine import HierarchicalStateMachine
from src.parallel_state_machine import ParallelStateMachine
```

作为**内嵌依赖**放进另一个库/项目时，按 `jadeer-navigation` 的方式复制到 `vendor/state_manager/`，并把库内 `from src.` 改写为 `from vendor.state_manager.`；Relic Rush 游戏就是这样使用 `StateMachine` 的。

## 运行示例与测试

```powershell
cd S:\jadeer-libs\state-manager
jadeer run main.jde --sema-root .
jadeer run tests\state_manager_test.jde --sema-root .
```

预期：

```text
STATE_MACHINE_TOUR_PASS checks=62
STATE_MANAGER_TESTS_PASS checks=116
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

---

# StateMachine（扁平 FSM）

```jadeer
from src.state_machine import StateMachine

var fsm: StateMachine = StateMachine.new()

func on_enter_idle() -> void:
    print("enter idle")

func has_key() -> bool:
    return true

func main() -> void:
    fsm.add_state("locked")
    fsm.add_state("idle")
    fsm.on_enter("idle", on_enter_idle)
    fsm.add_guarded_transition("locked", "idle", "open", has_key)
    fsm.start("locked")
    fsm.send("open")
    print(fsm.current(), fsm.previous())   # idle locked
```

## 状态与钩子

```text
add_state(name) -> bool
has_state(name) -> bool
state_count() -> int
states() -> Array[String]
start(name) -> bool
 stop() -> void
current() -> String
previous() -> String
is_state(name) -> bool

on_enter(name, cb: Callable) -> bool      # cb() 无参
on_exit(name, cb: Callable) -> bool       # cb() 无参
on_update(name, cb: Callable) -> bool     # cb(dt: float)
```

- `add_state` 重名返回 `false`；空名也拒绝
- `start(name)` 进入给定状态；若已有当前状态，先调用旧状态的 `on_exit`，再调用新状态 `on_enter`；`previous` 清空
- `stop()` 调用当前状态 `on_exit`，`current()` 变为 `""`
- `is_state(name)` 仅比较当前状态
- 钩子是 `Callable`；Jadeer 的 `Callable` 不支持带默认值/`out`/可变参数的函数，因此 enter/exit/guard/action 用**无参方法或零参 lambda**，update 用**单个必填 float 参数**

## 转换 API

```text
add_transition(from, to, event_name="") -> int
add_guarded_transition(from, to, event_name, guard) -> int
add_action_transition(from, to, event_name, action) -> int
add_guarded_action_transition(from, to, event_name, guard, action) -> int
add_condition(from, to, guard, priority=0) -> int     # eventless 条件
add_transition_object(t: Transition) -> int
get_transition(index) -> Transition?
transition_count() -> int

send(event_name) -> bool
update(dt) -> bool
```

- `add_*` 返回转换 order 索引（等于 `transition_count()-1`）；无效来源或目标返回 `-1`。`from_state == "*"` 是全局转换
- `add_condition` 创建 `event_name == ""` 的事件空转换：不靠 event 触发，由 `update(dt)` 轮询
- `guard: Callable` 无参，返回 `bool`；`action: Callable` 无参、返回 void
- `send(event)`：先找当前状态的事件转换；若没有或守卫不通过，再找 `"*"` 全局事件转换；匹配成功执行转换，然后**自动连续结算 eventless 转换**直到稳定；返回是否有转换触发
- `update(dt)`：调用当前状态 `on_update(dt)`，再轮询 eventless 转换；返回是否发生了条件转换
- 守卫失败/事件未知/未启动时 `send` 返回 `false`，不会抛异常
- eventless 连续结算超过 64 步抛 `ValueError`（防止条件循环）
- 转换执行顺序：`exit(from)` → `action` → `enter(to)`；自转换也走完整 exit/enter
- `Transition` 可直接构造后交给 `add_transition_object`；也可从 `get_transition(index)` 取回后设置 `priority`、`action`、`guard`（注意可空收窄）

## 选择优先级

- 同一来源中 `priority` 大者先；同优先级按插入顺序（order 小者先）
- 事件匹配时，当前状态的具体转换优先于 `"*"` 全局转换；具体转换的守卫全部失败时再尝试全局
- 例：`locked --smash--> broken` 优先级 10 高于 `locked --unlock--> closed` 优先级 1

## Transition 字段

```text
from_state: String       # "*" = any state
to_state: String
event_name: String       # "" = eventless condition
guard: Callable?         # no args -> bool
action: Callable?        # no args -> void
priority: int = 0
order: int               # assigned by add_transition_object
history_mode: int = 0    # HFSM: 0 normal, 1 shallow, 2 deep
describe() -> String
```

---

# HierarchicalStateMachine（HFSM）

嵌套状态树示例：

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
hero.add_transition("grounded", "air", "jump")    # 父状态捕获子状态事件
hero.add_transition("air", "grounded", "land")    # 进入 grounded 的 initial idle
hero.add_transition("alive", "stunned", "hit")
hero.add_history_transition("stunned", "grounded", "recover", false) # 浅历史

hero.start("idle")    # active_path = alive > grounded > idle
hero.send("jump")     # alive > air > jump
```

## API

```text
# states / tree
add_state(name, parent="") -> bool       # parent="" 为根级状态
has_state(name), state_count(), states()
parent_of(name) -> String
children_of(name) -> Array[String]
set_initial(parent, child) -> bool       # 必须是直接父子关系
initial_of(parent) -> String

# hooks
on_enter(name, cb) -> bool
on_exit(name, cb) -> bool
on_update(name, cb) -> bool

# lifecycle / queries
start(state_name) -> bool
stop() -> void
current() -> String                      # 当前叶子；停止后 ""
previous() -> String                     # 上一个叶子
active_path() -> Array[String]           # root -> leaf 的副本
is_active(name) -> bool                  # 叶子或任意活动祖先
is_state(name) -> bool                   # 仅当前叶子

# transitions
add_transition(from, to, event_name="") -> int
add_guarded_transition(from, to, event_name, guard) -> int
add_action_transition(from, to, event_name, action) -> int
add_guarded_action_transition(from, to, event_name, guard, action) -> int
add_condition(from, to, guard, priority=0) -> int
add_condition_action(from, to, guard, action, priority=0) -> int
add_history_transition(from, to, event_name, deep=false) -> int
add_guarded_history_transition(from, to, event_name, guard, deep=false) -> int
add_history_condition(from, to, guard, deep=false, priority=0) -> int
add_transition_object(t: Transition) -> int
get_transition(index) -> Transition?
transition_count() -> int

send(event_name) -> bool
update(dt) -> bool
```

## 语义规则

### 初始子状态

- `set_initial(compound, child)` 指定默认子状态；未指定时使用**第一个加入**的子状态
- `start(compound)`、或转换目标为 compound 时，自动沿 initial 链下降到叶子
- `set_initial` 要求 `child` 的 `parent` 正是 `parent`，否则返回 `false`
- `start(leaf)` 也会进入从根到叶的全部祖先，并按 root→leaf 调用 `on_enter`

### 事件冒泡

`send(event)` 从当前叶子开始：

1. 在叶子上找该事件转换（含守卫）
2. 没有则由父状态处理，继续向上直到根级状态
3. 最后尝试 `"*"` 全局转换

因此 `grounded --jump--> air` 可以统一处理 `idle/walk/run` 发出的 `jump`；`alive --hit--> stunned` 可以处理任何后代状态的 `hit`。同一层内 `priority` 大者优先、同优先级按插入顺序。

### 进出与 LCA（最低公共祖先）

- 当前活动路径 `root → … → leaf`
- 转换目标解析成新的完整叶子路径（考虑 initial / 历史）
- 求两条路径的公共前缀；**退出**旧路径中公共前缀之后的状态（leaf → 向上），执行 action，再**进入**新路径剩余状态（向上 → leaf）
- 公共前缀上的祖先保持活动，不会重复 enter/exit
- 例：`alive/grounded/walk --jump--> alive/air/jump`：退出 `walk`、`grounded`；进入 `air`、`jump`；`alive` 保持
- 例：`alive/air/jump --hit--> alive/stunned`：退出 `jump`、`air`；进入 `stunned`；`alive` 保持

### 钩子

- `on_enter`：沿 root→leaf 调用
- `on_exit`：沿 leaf→root 调用
- `on_update(dt)`：**每个活动状态**都调用，root→leaf
- 所有钩子都是无参（update 为一个 `float` 参数）`Callable`

### 条件转换（eventless）

- `event_name == ""` 的转换
- `send(event)` 完成事件转换后，自动连续结算条件转换
- `update(dt)` 先调用所有活动状态的 `on_update(dt)`，然后从最深活动状态向根检查条件转换；守卫通过即执行并继续结算
- 条件循环超过 64 步抛 `ValueError`
- `add_condition_action` / `add_history_condition` 支持动作与历史目标

### 历史（浅 / 深）

- `add_history_transition(from, to_compound, event, deep=false)`：
  - `deep=false`（shallow）：恢复 `to_compound` 上次活动的**直接子状态**，再从该子状态沿 initial 下降到叶子
  - `deep=true`：恢复 `to_compound` 上次活动的**完整叶子路径**
- 历史按 compound 独立记录；`add_guarded_history_transition` 支持守卫；`add_history_condition` 为事件空版本
- 第一次进入（无历史）按 initial 下降；普通转换（非 history）始终走 initial，不使用历史
- `start(...)` 不使用历史（调用方明确指定状态）
- `history_mode` 也存在于 `Transition`，`add_transition_object` 接受有效历史转换

### 优先级与全局转换

- 冒泡是深度优先：深层状态的匹配优先于祖先；**priority 只在同一来源内比较**，不跨层级比较
- `"*"` 全局事件转换在活动状态都没有匹配时尝试
- 事件空全局条件转换同样在活动状态条件都未触发时尝试

---

# ParallelStateMachine（并行状态机）

```jadeer
var run: ParallelStateMachine = ParallelStateMachine.new()
run.add_region("door", door_fsm, "locked")
run.add_region("hero", hero_hfsm, "idle")
run.add_region("music", music_fsm, "quiet")
run.start_all()

run.send("unlock")                 # 广播给三个区域
run.send_to("hero", "move")        # 只发给 hero 区域
run.update(0.016)                  # 同时驱动三个区域
print(run.current())               # door=open;hero=walk;music=tension
```

## API

```text
add_region(name, machine: StateMachineLike, initial_state) -> bool
region_count() -> int
region_names() -> Array[String]
start("") / start_all() -> bool     # 每个区域用配置的 initial_state 启动
is_started() -> bool

send(event_name) -> bool            # 广播；任一区域消费即 true
send_to(region_name, event_name) -> bool
update(dt) -> bool                  # 并行 update；任一区域返回 true 即 true

current() -> String                 # "region=state;..." 摘要
region_state(region_name) -> String
is_region_state(region_name, state_name) -> bool
all_in(states: Dictionary[String, String]) -> bool
any_in(states: Dictionary[String, String]) -> bool

stop() -> void                      # 只标记容器停止；区域停止需自行持有引用调用
```

- 每个区域是 `StateMachineLike`：`StateMachine`、`HierarchicalStateMachine` 或另一个 `ParallelStateMachine`（可嵌套）
- 广播 `send`：一条事件可同时被多个区域独立消费（如 `unlock` 同时让门打开、音乐进入 tension），也可被部分区域忽略
- `send_to`：定向到某一区域；其他区域完全不受影响
- `start_all()` 按 `add_region` 顺序调用每个区域的 `start(initial_state)`；`start("任意")` 兼容接口会忽略参数并做同样的事
- `update(dt)` 逐区域调用 `update(dt)`；区域自己的条件转换正常触发
- `all_in` / `any_in` 便于上层做守卫/完成条件；也可用零参 lambda 包 `is_region_state` 或 `region_state` 做守卫
- `current()` 的字符串格式为 `region=state;region=state`，仅用于观测/日志，不建议作为程序判据

## 组合示例

`parallel` 的 region 可以是 HFSM：

```jadeer
run.add_region("hero", hero_hfsm, "idle")   # HFSM 实现 StateMachineLike
run.add_region("inner", another_parallel, "ignored")  # Parallel 忽略 initial 参数并自行 start_all
```

---

# 设计约定与边界

- **同步即时**：`send` 立即处理并结算 eventless 转换；没有事件队列、延迟事件或异步调度
- **确定性**：状态/转换按插入顺序处理，同优先级先加入者先；无随机、无反射
- **无内置可视化/代码生成**：状态名是 `String`，不读文件、不生成代码
- **无自动“最终状态”标记**：用状态 + 条件转换或调用方判断表达
- **无 UML 内置正交复合父状态转换节点**：用 `ParallelStateMachine` + 区域查询/守卫/`all_in` 组合实现
- **无 enter/exit 内递归 send 队列**：建议在 enter/exit/action 中只做副作用，不递归 `send`；eventless 转换由框架统一结算
- **Parallel.stop 不自动停区域**：接口没有 `stop`；请持有所需区域引用自行停，或直接重新 `start_all`
- **HFSM history 需显式目标**：普通转换不恢复历史，只有 `add_history_*` 系列会恢复
- **条件循环保护**：eventless 连续转换 64 步上限，超过抛 `ValueError`
- `Callable` 限制：guard/action/enter/exit 必须是无参可调用对象；on_update 必须恰好一个 `float` 参数；Jadeer 当前不支持带默认参数/`out`/可变参数的函数作为 Callable
- 没有线程安全/多核支持；状态机应只在单个逻辑线程驱动

## 测试矩阵

`tests/state_manager_test.jde` 共 **116 checks**：

- FSM：状态注册、重复状态、无效来源/目标/启动、enter/exit/action/update 顺序、守卫成功/失败、事件转换后条件结算、全局 `*`、条件轮询、previous、优先级、未知事件、自启动/停止
- HFSM：父子注册/初始状态校验、复合启动下降、事件冒泡到父状态、LCA 退出/进入顺序与钩子计数、叶子/祖先 `is_active`、浅历史恢复直接子状态、深历史恢复完整叶子、条件转换、`on_update` 调用所有活动状态、全局转换、stop 清空路径
- Parallel：注册/重名、启动、广播多区域消费、定向发送、`current` 摘要、`all_in`/`any_in`、update 驱动区域条件、嵌套 Parallel、字段状态查询

## 相关页面

- [示例教程：状态机实验室——FSM、HFSM 与并行状态机](/docs/tutorial-state-machine-tour/)
- [jadeer-blackboard：类型化共享黑板](/docs/jadeer-blackboard/) 与 [示例教程：黑板实验室](/docs/tutorial-blackboard-tour/)（用黑板事实驱动状态机守卫）
- [遗迹寻宝 · Relic Rush：渐进式游戏教程](/docs/tutorial-godot-navigation-demo/)
- [扩展与可选库](/docs/extensions/)
- [jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)
- [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)
