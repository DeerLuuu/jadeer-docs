---
title: jadeer-ecs：实体组件系统
description: 纯 Jadeer 实现的 ECS 库：Entity generation、ComponentStore[T]、SparseSet 存储、Query、System 接口、ResourceStore[T] 与延迟销毁。
section: 工程与参考
order: 12
updated: 2026-12-28
---

`jadeer-ecs` 是一个**纯 Jadeer** 编写的实体组件系统库：不依赖 Godot、FFI、原生扩展或反射，可在当前 Jadeer 原生 VM 上直接运行。本地目录 `S:\jadeer-libs\ecs`；完整源码与测试见该目录的 `README.md` 与 `docs/DESIGN.md`。

## 安装到项目

把整个 `ecs` 目录复制到项目源码根下，确保 `src/`、`vendor/` 与 `jadeer.json`（`{"semaRoot": "."}`）都在：

```text
myapp\
  jadeer.json
  main.jde
  src\                 ← 从 ecs 复制
    entity.jde
    component.jde
    resource.jde
    world.jde
  vendor\collections\
    sparse_set.jde     ← jadeer-collections 上游固定副本
```

`ComponentStore[T]` 复用 `jadeer-collections` 的 `SparseSet[T]`；上游文件以固定副本放在 `vendor/collections/sparse_set.jde`（未修改实现），因此库无需额外配置即可独立运行。

## 最小示例

```jadeer
from src.entity import Entity
from src.component import ComponentStore
from src.world import World, System

class Position:
    var x: float = 0.0

class Velocity:
    var dx: float = 0.0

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

func main() -> void:
    var world: World = World.new()
    var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
    var vel: ComponentStore[Velocity] = world.register_component[Velocity](ComponentStore[Velocity].new())
    var e: Entity = world.spawn()
    pos.insert(e, Position.new())
    vel.insert(e, Velocity.new())
    world.add_system(MoveSystem.new(pos, vel))
    world.update(0.5)
```

运行 `jadeer run main.jde` 即可。库目录里还有 `main.jde`（多系统演示）、`examples/movement.jde`（延迟销毁）与 `tests/ecs_test.jde`（测试矩阵）。

## 核心概念

| 概念 | 实现 | 说明 |
|---|---|---|
| Entity | `src.entity.Entity` | `id` + `generation` 两个整数字段；id 复用时 generation 递增，旧句柄可被 `is_alive` 识别为过期 |
| 组件存储 | `src.component.ComponentStore[T]` | 显式句柄，底层 `SparseSet[T]`；O(1) 增删查，交换删除不保证 dense 顺序 |
| 查询 | `World.query1/2/3[...]` | 返回 `Array[Entity]`；从最小 store 出发做交集，结果顺序确定 |
| 系统 | `src.world.System` | 接口 `func update(world: World, dt: float) -> void`，按注册顺序执行 |
| 全局数据 | `src.resource.ResourceStore[T]` | 类型安全的单例容器，通过系统构造注入 |
| 迭代安全 | `World.defer_destroy` | 系统内排队，在 `update` 末尾统一销毁并清理所有组件 |

当前 Jadeer 没有注解/反射，因此组件类型不靠 `@component` 自动发现，而是每个类型创建一个 `ComponentStore[T]` 并注册到 `World`；系统通过构造注入持有需要的 store。这样组件与资源的类型全部在编译期确定，不需要 `any` 或运行时类型表。

## 当前边界

- 没有反射/自动组件注册、Archetype、并行系统、异步系统。
- 没有实体父子层级、事件队列、JSON 快照；Godot 场景接入需后续 `jadeer-godot-ecs` 适配层。
- 查询期间不要直接 `destroy` 实体或增删组件，使用 `defer_destroy`。
