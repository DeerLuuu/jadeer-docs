---
title: 扩展教程：jadeer-ecs 最小 ECS（控制台）
description: 不打开 Godot 窗口也能学 jadeer-ecs：从 Entity、ComponentStore、World、System 到 query1/query2 与 update，跟随可运行的 examples/jadeer_ecs_tour 输出逐步理解 ECS；同时指向完整窗口示例 jadeer-ecs 弹跳粒子池。
section: 示例
order: 5
updated: 2026-12-29
---

[ECS 弹跳粒子池教程](/docs/tutorial-ecs/) 把 `jadeer-ecs` 和 `jadeer.godot` 混在一个大桌面应用里。本页把 **`jadeer-ecs` 单独拿出来**：没有窗口、没有 Godot、没有渲染，只有 ECS 本身，适合先快速掌握数据模型，再进入完整应用。

完整教程代码：

- [examples/jadeer_ecs_tour/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/jadeer_ecs_tour/main.jde)

## 快速运行

`jadeer-ecs` 库位于 `S:\jadeer-libs\ecs`（也可用 README 中独立仓库 `DeerLuuu/jadeer-ecs`）。在仓库根：

```powershell
$stage = 'build\jadeer-ecs-tour-sema'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage\src", "$stage\vendor" | Out-Null
Copy-Item examples\jadeer_ecs_tour\main.jde "$stage\main.jde"
Copy-Item S:\jadeer-libs\ecs\src\* "$stage\src" -Recurse -Force
Copy-Item S:\jadeer-libs\ecs\vendor\* "$stage\vendor" -Recurse -Force
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

预期输出：

```text
  report: 3 positioned entities
  report: 3 positioned entities
player: x=4.0 y=1.0
drone:  x=-2.0 y=4.0
ECS_TOUR_PASS checks=7 alive=3
```

> 如果 `jadeer-ecs` 不在 `S:\jadeer-libs\ecs`，把 `src/`、`vendor/` 换成本地库路径。  
> `jadeer run` 默认以 `--max-steps unlimited` 运行，但本控制台程序只需很少步数。

## 教程代码在做什么

`main.jde` 创建三个实体：

```text
player  Position(1,2)   Velocity(3,-1)
drone   Position(0,0)   Velocity(-2,4)
marker  Position(10,10) 无 Velocity
```

两个系统：

```text
MoveSystem    只查询同时有 Position + Velocity 的实体 → 移动 player / drone
ReportSystem  只查询 Position → 报告 3 个有位置的实体（包含 marker）
```

两次 `world.update(0.5)`：

```text
player  x: 1 + 3×0.5 + 3×0.5 = 4.0   y: 2 - 1×0.5 - 1×0.5 = 1.0
drone   x: 0 - 2×0.5 - 2×0.5 = -2.0  y: 0 + 4×0.5 + 4×0.5 = 4.0
marker  保持 (10,10)
```

## 1. 组件：普通类

ECS 的组件就是普通 Jadeer 类，不需要继承基类：

```jadeer
class Position:
    var x: float = 0.0
    var y: float = 0.0

    func _init(x0: float = 0.0, y0: float = 0.0) -> void:
        self.x = x0
        self.y = y0

class Velocity:
    var dx: float = 0.0
    var dy: float = 0.0

    func _init(dx0: float = 0.0, dy0: float = 0.0) -> void:
        self.dx = dx0
        self.dy = dy0
```

设计原则：

- 数据放在组件字段里
- 行为放在 `System.update(world, dt)` 里
- 一个实体可以有任意组件组合（player 有 Position+Velocity，marker 只有 Position）

## 2. World 与 ComponentStore 注册

```jadeer
var world: World = World.new()
var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
var vel: ComponentStore[Velocity] = world.register_component[Velocity](ComponentStore[Velocity].new())
```

- `ComponentStore[T]` 是稀疏存储：按 `Entity` 查/插入/删除组件
- 泛型实参必须写（`ComponentStore[Position].new()`）
- 注册后得到 store 句柄，后续 System 通过构造器注入使用

## 3. 生成实体并挂组件

```jadeer
var player: Entity = world.spawn()
pos.insert(player, Position.new(1.0, 2.0))
vel.insert(player, Velocity.new(3.0, -1.0))

var drone: Entity = world.spawn()
pos.insert(drone, Position.new(0.0, 0.0))
vel.insert(drone, Velocity.new(-2.0, 4.0))

var marker: Entity = world.spawn()
pos.insert(marker, Position.new(10.0, 10.0))
```

`world.spawn()` 返回带 generation 的 `Entity` 值；销毁后旧句柄不会被新实体误用。

## 4. System：查询 + 修改组件

```jadeer
class MoveSystem:
    implements System
    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _vel: ComponentStore[Velocity] = ComponentStore[Velocity].new()

    func _init(pos: ComponentStore[Position], vel: ComponentStore[Velocity]) -> void:
        self._pos = pos
        self._vel = vel

    func update(world: World, dt: float) -> void:
        var movers: Array[Entity] = world.query2[Position, Velocity](self._pos, self._vel)
        for i in range(movers.size()):
            var e: Entity = movers[i]
            var p_opt: Position? = self._pos.get(e)
            var v_opt: Velocity? = self._vel.get(e)
            if p_opt == null or v_opt == null:
                continue
            var p: Position = p_opt
            var v: Velocity = v_opt
            p.x += v.dx * dt
            p.y += v.dy * dt
```

要点：

- `query2[A, B](storeA, storeB)` 返回同时拥有两个组件的实体
- `get()` 返回 `T?`，需先判空再取 `T`（Jadeer 的可空收窄）
- `ComponentStore` 返回的组件是引用对象；修改 `p.x` 即修改世界里该实体的组件

`ReportSystem` 只依赖 Position：

```jadeer
var entities: Array[Entity] = world.query1[Position](self._pos)
print("  report: " + String(entities.size()) + " positioned entities")
```

所以 marker 会被报告，但不会被 MoveSystem 移动——这就是按组件组合做查询与行为分离。

## 5. 注册系统与驱动帧

```jadeer
world.add_system(MoveSystem.new(pos, vel))
world.add_system(ReportSystem.new(pos))

world.update(0.5)
world.update(0.5)
```

`world.update(dt)` 依次调用已注册 System 的 `update(world, dt)`。系统按注册顺序执行：

```text
MoveSystem → ReportSystem
```

由于 Report 每帧跑一次，所以输出出现两次 `report: 3 positioned entities`。

## 6. 查询结果与断言

教程用 `assert` 风格的比较统计 checks：

```jadeer
if world.alive_count() == 3: checks += 1
if world.query1[Position](pos).size() == 3: checks += 1
if world.query2[Position, Velocity](pos, vel).size() == 2: checks += 1

var p_opt: Position? = pos.get(player)
if p_opt != null:
    var p: Position = p_opt
    if p.x == 4.0 and p.y == 1.0: checks += 1
```

最终：

```text
ECS_TOUR_PASS checks=7 alive=3
```

## 从控制台到真实窗口

学会这个最小例子后，再看 [ECS 弹跳粒子池教程](/docs/tutorial-ecs/)：

- 用 `jadeer.godot` 的 `ColorRect` 显示粒子（`RenderSystem` 把 Position 同步到控件）
- 用 `ParticleFactory` 统一创建实体与组件
- `LifeSystem` 到期销毁、`ParticleWorld` 重建初始粒子
- 按钮 + demo 状态机 + 真实窗口 smoke

更多 API 细节（`query3`、`deferred destroy`、`ResourceStore`、`generation`、迭代安全等）：

- [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/) 参考页
- 库自身示例：`S:\jadeer-libs\ecs\main.jde`、`examples\movement.jde`
- 独立仓库 `DeerLuuu/jadeer-ecs`

## 当前边界

- `jadeer-ecs` 是纯 Jadeer 库，不依赖 native 扩展；可以直接在 headless/控制台/窗口程序中使用
- 没有内置序列化、脚本系统、编辑器或并行调度器
- `World.clear()` 会清空系统/存储/资源；只清实体请逐个 `world.destroy(e)` 或使用延迟销毁（见参考页与 `examples/movement.jde`）
- 在遍历查询结果时不要直接销毁当前 store；遵守参考页的“迭代安全”规则

相关页面：[jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)、[ECS 弹跳粒子池教程](/docs/tutorial-ecs/)、[扩展与可选库](/docs/extensions/)、[Settings Center 示例](/docs/godot-settings-center/)
