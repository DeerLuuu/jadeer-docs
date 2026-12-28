---
title: jadeer-ecs：实体组件系统
description: 纯 Jadeer 实现的 ECS 库：Entity generation、ComponentStore[T]、SparseSet 存储、Query、System 接口、ResourceStore[T] 与延迟销毁的完整 API 与使用约定。
section: 工程与参考
order: 12
updated: 2026-12-28
---

`jadeer-ecs` 是一个**纯 Jadeer** 编写的实体组件系统库：不依赖 Godot、FFI、原生扩展或反射，可在当前 Jadeer 原生 VM 上直接运行。本地目录 `S:\jadeer-libs\ecs`，发布仓库 `DeerLuuu/jadeer-ecs`；完整测试与设计说明见该仓库的 `README.md` 与 `docs/DESIGN.md`。

上手实操见 [示例教程：用 jadeer-ecs 与 jadeer.godot 写 2D 粒子场景](/docs/tutorial-ecs/)，它演示了如何用 `GodotNode` 组件把实体接到 `Node2D` 上。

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

`ComponentStore[T]` 复用 `jadeer-collections` 的 `SparseSet[T]`；上游文件以固定副本放在 `vendor/collections/sparse_set.jde`（未修改实现），因此库无需额外配置即可独立运行。注意 `semaRoot` 必须是 `.`（库目录本身）；若指向上层，会把同级的测试与基准 fixture 一起扫进项目模块导致编译失败。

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

## 核心约定

| 概念 | 实现 | 说明 |
|---|---|---|
| Entity | `src.entity.Entity` | `id` + `generation` 两个整数字段；id 复用时 generation 递增，旧句柄可被 `is_alive` 识别为过期 |
| 组件存储 | `src.component.ComponentStore[T]` | 显式句柄，底层 `SparseSet[T]`；O(1) 增删查，交换删除不保证 dense 顺序 |
| 查询 | `World.query1/2/3[...]` | 返回 `Array[Entity]`；从最小 store 出发做交集，结果顺序确定 |
| 系统 | `src.world.System` | 接口 `func update(world: World, dt: float) -> void`，按注册顺序执行 |
| 全局数据 | `src.resource.ResourceStore[T]` | 类型安全的单例容器，通过系统构造注入 |
| 迭代安全 | `World.defer_destroy` | 系统内排队，在 `update` 末尾统一销毁并清理所有组件 |

当前 Jadeer 没有注解/反射，因此组件类型不靠 `@component` 自动发现，而是每个类型创建一个 `ComponentStore[T]` 并注册到 `World`；系统通过构造注入持有需要的 store。这个设计避免 `any` 与运行时类型表——组件与资源的类型全部在编译期确定。

### 字段初始化与可空收窄

当前编译器要求实例字段都有初值，所以系统里被注入的 store 字段要写成带默认构造的形式：

```jadeer
var _pos: ComponentStore[Position] = ComponentStore[Position].new()
```

`ComponentStore[T].get(e)` 返回 `T?`，类成员访问前必须先收窄（不能直接写 `pos.get(e).x`）：

```jadeer
var p_opt: Position? = self._pos.get(e)
if p_opt == null:
    continue
var p: Position = p_opt
p.x += 1.0
```

### Entity 的 generation 规则

1. 首次分配：`id = _next_id++`，`generation = 0`，写入存活表 `_generations[id] = 0`。
2. 销毁：从 `_generations` 删除 `id`，把 `id` 推入空闲列表。
3. 复用：弹出空闲 `id`，`generation = _generations.get(id, 0) + 1`，写回存活表。
4. 存活判定：`_generations[id] == entity.generation`。

类实例默认按对象身份比较，因此判断两个 `Entity` 是否指向同一实体要用 `equals(other)`，而不是 `==`；`World` 内部只按 `int` id 索引，从不把 `Entity` 对象当字典键。

## API 参考

### `src.entity`

| 成员 | 返回 | 说明 |
|---|---|---|
| `Entity.new(id0: int = -1, generation0: int = 0)` | `Entity` | 无参构造为空实体 |
| `e.id` / `e.generation` | `int` | 实体句柄的两个字段 |
| `e.is_none()` | `bool` | `id < 0` 时为真 |
| `e.equals(other: Entity)` | `bool` | 按 id + generation 比较 |
| `e.describe()` | `String` | 调试字符串 `Entity(id,gen)` |

| `EntityAllocator` 成员 | 返回 | 说明 |
|---|---|---|
| `spawn()` | `Entity` | 优先复用空闲 id，generation 递增 |
| `destroy(entity: Entity)` | `bool` | 销毁并回收 id；重复销毁返回 `false` |
| `is_alive(entity: Entity)` | `bool` | 含 generation 校验 |
| `entity_of_id(id: int)` | `Entity?` | 还原存活实体的句柄，不存在返回 `null` |
| `alive_count()` | `int` | 存活实体数 |
| `clear()` | `void` | 清空存活表、空闲列表与计数器 |

### `src.component`

`ComponentStorage` 是类型擦除契约，供 `World` 在销毁实体时统一清理组件，签名：`size() -> int`、`id_at(i: int) -> int`、`has_entity(id: int) -> bool`、`remove_entity(id: int) -> void`、`clear() -> void`。一般不必直接使用它。

`ComponentStore[T]` 的公共 API：

| 成员 | 返回 | 说明 |
|---|---|---|
| `insert(e: Entity, value: T)` | `bool` | 插入或替换；`true` 表示新增，`false` 表示替换 |
| `get(e: Entity)` | `T?` | 读取组件；不存在返回 `null` |
| `set(e: Entity, value: T)` | `void` | 等价于 `insert` |
| `has(e: Entity)` | `bool` | 是否存在 |
| `remove(e: Entity)` | `bool` | 删除；不存在返回 `false` |
| `size()` / `is_empty()` | `int` / `bool` | 组件数量 |
| `clear()` | `void` | 清空 |
| `id_at(i: int)` | `int` | dense 中第 i 个实体 id；越界抛 `ValueError` |
| `value_at(i: int)` | `T` | dense 中第 i 个组件值；越界抛 `ValueError` |
| `ids()` / `values()` | `Array[int]` / `Array[T]` | 按 dense 顺序返回副本 |

`remove` 使用交换末元素，不保证 dense 顺序稳定；`ids()` / `values()` 每次都返回新数组，修改返回值不影响 store。

### `src.resource`

| 类型 / 成员 | 返回 | 说明 |
|---|---|---|
| `ResourceStorage` | 接口 | 类型擦除契约 `clear() -> void`，供 `World.clear` 使用 |
| `ResourceStore[T].has()` | `bool` | 是否已设置 |
| `ResourceStore[T].get()` | `T?` | 读取，未设置返回 `null` |
| `ResourceStore[T].set(value: T)` | `void` | 设置或替换 |
| `ResourceStore[T].require()` | `T` | 读取；未设置抛 `ValueError` |
| `ResourceStore[T].clear()` | `void` | 清空 |

`World` 不提供按名字取回并向下转型的资源 API——当前 `as` 不允许在接口类型上做带类型实参的窄化。系统通过 `_init` 接收具体的 `ResourceStore[T]`，保持全程静态类型。

### `src.world`

`interface System:` 只声明 `func update(world: World, dt: float) -> void`。实现类是普通类，用 `implements System` 声明。

| `World` 成员 | 返回 | 说明 |
|---|---|---|
| `spawn()` | `Entity` | 分配实体 |
| `destroy(e: Entity)` | `bool` | 立即销毁，并清理所有已注册 store 中该 id 的组件 |
| `defer_destroy(e: Entity)` | `void` | 加入延迟销毁队列；非存活实体忽略 |
| `flush_destroys()` | `int` | 应用队列，返回实际销毁数 |
| `is_alive(e: Entity)` | `bool` | 含 generation 校验 |
| `entity_of_id(id: int)` | `Entity?` | 还原存活实体句柄 |
| `alive_count()` | `int` | 存活实体数 |
| `deferred_count()` | `int` | 队列中待销毁实体数 |
| `register_component[T](store)` | `ComponentStore[T]` | 注册组件存储并返回同一句柄 |
| `component_store_count()` | `int` | 已注册组件存储数 |
| `register_resource(res)` | `void` | 注册资源，使 `clear` 一并清理 |
| `add_system(system)` | `void` | 按注册顺序追加系统 |
| `system_count()` | `int` | 系统数量 |
| `update(dt: float)` | `void` | 顺序执行系统，末尾调用 `flush_destroys()` |
| `query1[T](a)` | `Array[Entity]` | 单组件查询 |
| `query2[T, U](a, b)` | `Array[Entity]` | 双组件交集，从较小 store 出发 |
| `query3[T, U, V](a, b, c)` | `Array[Entity]` | 三组件交集，从最小 store 出发 |
| `clear()` | `void` | 清空实体、组件、资源、系统与延迟队列 |

## 查询与迭代安全

- 查询返回 `Array[Entity]`，顺序确定：以元素数最少的 store 的 dense 顺序为基准，逐个检查其他 store 的 `has_entity(id)`，再经 `entity_of_id` 生成带正确 generation 的句柄。
- `World.update(dt)` 先跑完所有系统，再统一 `flush_destroys()`。因此**在系统迭代期间不要直接 `destroy` 实体或增删组件**，一律用 `defer_destroy`。
- 立即销毁 `World.destroy(e)` 会同时清理所有已注册 `ComponentStore`，所以 id 被复用后不会残留旧组件。

## 当前边界

- 没有反射/自动组件注册、Archetype、并行系统、异步系统。
- 没有实体父子层级、事件队列、JSON 快照；与 Godot 的对接由使用方自己写组件和系统完成（见教程），库本身不依赖 `jadeer.godot`。
- 组件值是可变类实例时共享引用，深拷贝由组件类型自己决定。

## 相关页面

- [示例教程：用 jadeer-ecs 与 jadeer.godot 写 2D 粒子场景](/docs/tutorial-ecs/)
- [扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[泛型与抽象类型](/docs/generics-abstractions/)（`interface` / `implements`）
