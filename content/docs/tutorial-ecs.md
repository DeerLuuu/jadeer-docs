---
title: 示例教程：用 jadeer-ecs 与 jadeer.godot 写 2D 粒子场景
description: 把 jadeer-ecs 的实体、组件、系统与延迟销毁接到 jadeer.godot 的 Node2D 上：用 GodotNode 组件保存节点句柄，由系统同步位置并回收节点，每步都有可运行代码与实测输出。
section: 工程与参考
order: 13
updated: 2026-12-28
---

这篇教程用一个无窗口的 2D 粒子场景把 `jadeer-ecs` 接到 `jadeer.godot` 上：**ECS 管逻辑**（`Position`、`Velocity`、`Lifetime`、系统、延迟销毁），**Godot 管呈现**（`Node2D` 与场景树）。两者之间只靠一个存 `int` 句柄的 `GodotNode` 组件连接，不需要额外的适配层。每一步都是一份完整的 `main.jde`，把上一步的内容整体替换即可。

API 总表见 [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/) 与 [jadeer.godot：接入 Godot](/docs/jadeer-godot/)。

## 准备

需要 `jadeer.exe`、已构建的 `jadeer-godot` 原生扩展，以及一份 Godot 无窗口工程。按 [jadeer.godot：接入 Godot](/docs/jadeer-godot/) 的「安装」一节准备好扩展后，建立练习目录（可放在任意位置，例如 `S:\jadeer\particles`）：

```text
particles\
  jadeer.json                 ← {"entry": "main.jde", "semaRoot": "."}
  main.jde
  jadeer\godot.jde            ← extensions/jadeer-godot/lib/jadeer/godot.jde
  src\                        ← jadeer-ecs 的 src
  vendor\collections\         ← jadeer-ecs 的 vendor/collections
```

`semaRoot` 必须是 `"."`，否则会把同级目录的测试文件扫进项目模块。下面所有命令都在 Jadeer 仓库根目录（含 `extensions/` 与 `examples/godot_headless_project/`）用 PowerShell 执行，把路径换成你自己的练习目录：

```powershell
$env:JADEER_EXTENSION_PATH = "S:\jadeer\extensions"
jadeer run .\particles\main.jde --sema-root .\particles
```

Godot 启动时会先打印一行版本横幅，标准错误里可能出现 `Could not load global script cache`；下面每步的输出块只保留程序自己的打印。

## 第 1 步：把实体接到 Godot 节点上

`jadeer.godot` 里节点是普通 `int` 句柄。把句柄放进一个普通组件 `GodotNode`，就能用 `ComponentStore[GodotNode]` 像管理 `Position` 一样管理它。先建世界、生成实体、创建 `Node2D`、写一次位置并读回：

```jadeer title="main.jde"
from jadeer.godot import init, start, shutdown, iteration, live_handle_count, node_destroy
from jadeer.godot import get_root, node2d_create, add_child, remove_child, set_string
from jadeer.godot import Vector2, node2d_set_position, node2d_get_position

from src.entity import Entity
from src.component import ComponentStore
from src.world import World

class Position:
    var x: float = 0.0
    var y: float = 0.0

    func _init(x0: float = 0.0, y0: float = 0.0) -> void:
        self.x = x0
        self.y = y0

class GodotNode:
    var handle: int = 0

    func _init(handle0: int = 0) -> void:
        self.handle = handle0

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var root: int = get_root()

    var world: World = World.new()
    var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
    var nodes: ComponentStore[GodotNode] = world.register_component[GodotNode](ComponentStore[GodotNode].new())

    var e: Entity = world.spawn()
    var n: int = node2d_create()
    add_child(root, n)
    set_string(n, "name", "ParticleA")
    pos.insert(e, Position.new(10.0, 20.0))
    nodes.insert(e, GodotNode.new(n))

    var p_opt: Position? = pos.get(e)
    var n_opt: GodotNode? = nodes.get(e)
    if p_opt != null and n_opt != null:
        var p: Position = p_opt
        var gn: GodotNode = n_opt
        node2d_set_position(gn.handle, Vector2.new(p.x, p.y))

    iteration()
    var gp: Vector2 = node2d_get_position(n)
    print("godot position=", String(gp.x), ",", String(gp.y), " handles=", String(live_handle_count()))

    remove_child(root, n)
    node_destroy(n)
    node_destroy(root)
    print("before shutdown handles=", String(live_handle_count()))
    shutdown()
```

```text
godot position= 10.0 , 20.0  handles= 2
before shutdown handles= 0
```

`iteration()` 推进一帧，让引擎处理刚才写入的属性，之后 `node2d_get_position` 才能读回 `(10.0, 20.0)`。此时 `handles=2` 是 `ParticleA` 与根节点。

句柄由 `add_child` 挂到场景树，但**不受 Jadeer GC 管理**：必须先 `remove_child` 再 `node_destroy` 释放节点，`node_destroy(root)` 只释放根句柄。退出前用 `live_handle_count()` 确认为 `0` 再 `shutdown()`，是 `jadeer.godot` 的固定收尾习惯。

还有两个写 ECS 代码绕不开的编译器约束：`pos.get(e)` 返回 `Position?`，要先收窄再访问 `.x`；`query1[Position]` 方括号里是显式类型实参，当前 Jadeer 泛型不做推断。

## 第 2 步：系统驱动运动，同步到节点

把速度做成第二个组件，写两个实现 `System` 接口的系统：`MoveSystem` 只改 ECS 数据，`SyncSystem` 把 `Position` 写到对应的 Godot 节点。注册顺序决定每帧执行顺序。

```jadeer title="main.jde"
from jadeer.godot import init, start, shutdown, iteration, live_handle_count, node_destroy
from jadeer.godot import get_root, node2d_create, add_child, remove_child, set_string
from jadeer.godot import Vector2, node2d_set_position, node2d_get_position

from src.entity import Entity
from src.component import ComponentStore
from src.world import World, System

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

class GodotNode:
    var handle: int = 0

    func _init(handle0: int = 0) -> void:
        self.handle = handle0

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

class SyncSystem:
    implements System

    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _nodes: ComponentStore[GodotNode] = ComponentStore[GodotNode].new()

    func _init(pos: ComponentStore[Position], nodes: ComponentStore[GodotNode]) -> void:
        self._pos = pos
        self._nodes = nodes

    func update(world: World, dt: float) -> void:
        var drawables: Array[Entity] = world.query2[Position, GodotNode](self._pos, self._nodes)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = self._pos.get(e)
            var n_opt: GodotNode? = self._nodes.get(e)
            if p_opt == null or n_opt == null:
                continue
            var p: Position = p_opt
            var n: GodotNode = n_opt
            node2d_set_position(n.handle, Vector2.new(p.x, p.y))

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var root: int = get_root()

    var world: World = World.new()
    var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
    var vel: ComponentStore[Velocity] = world.register_component[Velocity](ComponentStore[Velocity].new())
    var nodes: ComponentStore[GodotNode] = world.register_component[GodotNode](ComponentStore[GodotNode].new())
    world.add_system(MoveSystem.new(pos, vel))
    world.add_system(SyncSystem.new(pos, nodes))

    var a: Entity = world.spawn()
    var na: int = node2d_create()
    add_child(root, na)
    set_string(na, "name", "ParticleA")
    pos.insert(a, Position.new(0.0, 0.0))
    vel.insert(a, Velocity.new(10.0, 5.0))
    nodes.insert(a, GodotNode.new(na))

    var b: Entity = world.spawn()
    var nb: int = node2d_create()
    add_child(root, nb)
    set_string(nb, "name", "ParticleB")
    pos.insert(b, Position.new(20.0, 10.0))
    vel.insert(b, Velocity.new(-5.0, 0.0))
    nodes.insert(b, GodotNode.new(nb))

    var f: int = 0
    while f < 3:
        world.update(1.0)
        iteration()
        var drawables: Array[Entity] = world.query2[Position, GodotNode](pos, nodes)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = pos.get(e)
            var n_opt: GodotNode? = nodes.get(e)
            if p_opt != null and n_opt != null:
                var p: Position = p_opt
                var n: GodotNode = n_opt
                var gp: Vector2 = node2d_get_position(n.handle)
                print("frame ", String(f), " e=", String(e.id), " logic=", String(p.x), ",", String(p.y), " godot=", String(gp.x), ",", String(gp.y))
        f += 1

    var all_nodes: Array[Entity] = world.query1[GodotNode](nodes)
    for i in range(all_nodes.size()):
        var e: Entity = all_nodes[i]
        var n_opt: GodotNode? = nodes.get(e)
        if n_opt != null:
            var n: GodotNode = n_opt
            remove_child(root, n.handle)
            node_destroy(n.handle)
    node_destroy(root)
    print("before shutdown handles=", String(live_handle_count()))
    shutdown()
```

```text
frame  0  e= 0  logic= 10.0 , 5.0  godot= 10.0 , 5.0
frame  0  e= 1  logic= 15.0 , 10.0  godot= 15.0 , 10.0
frame  1  e= 0  logic= 20.0 , 10.0  godot= 20.0 , 10.0
frame  1  e= 1  logic= 10.0 , 10.0  godot= 10.0 , 10.0
frame  2  e= 0  logic= 30.0 , 15.0  godot= 30.0 , 15.0
frame  2  e= 1  logic= 5.0 , 10.0  godot= 5.0 , 10.0
before shutdown handles= 0
```

每一帧都是 `world.update(1.0)` → `iteration()` → 从 Godot 读回校验。`logic` 与 `godot` 完全一致，说明 ECS 位置已经同步到场景树。`MoveSystem` 不导入任何 `jadeer.godot` 符号，逻辑与呈现因此可以分开改。

`System` 实现类的 store 字段必须带初值，例如 `var _pos: ComponentStore[Position] = ComponentStore[Position].new()`，再在 `_init` 里替换成注入的句柄。

## 第 3 步：寿命、资源与节点回收

现在让粒子有寿命，并让节点与实体一起退场。新增三样东西：

- `Lifetime` 组件：还剩几轮；
- `ResourceStore[int]`：全局帧计数器，由 `CleanupSystem` 通过构造注入并每帧递增；
- `world.defer_destroy(e)`：系统遍历期间排队销毁，由 `world.update` 在末尾统一执行。

```jadeer title="main.jde"
from jadeer.godot import init, start, shutdown, iteration, live_handle_count, node_destroy
from jadeer.godot import get_root, node2d_create, add_child, remove_child, set_string
from jadeer.godot import Vector2, node2d_set_position

from src.entity import Entity
from src.component import ComponentStore
from src.resource import ResourceStore
from src.world import World, System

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

class Lifetime:
    var frames: int = 0

    func _init(frames0: int = 0) -> void:
        self.frames = frames0

class GodotNode:
    var handle: int = 0

    func _init(handle0: int = 0) -> void:
        self.handle = handle0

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

class SyncSystem:
    implements System

    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _nodes: ComponentStore[GodotNode] = ComponentStore[GodotNode].new()

    func _init(pos: ComponentStore[Position], nodes: ComponentStore[GodotNode]) -> void:
        self._pos = pos
        self._nodes = nodes

    func update(world: World, dt: float) -> void:
        var drawables: Array[Entity] = world.query2[Position, GodotNode](self._pos, self._nodes)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = self._pos.get(e)
            var n_opt: GodotNode? = self._nodes.get(e)
            if p_opt == null or n_opt == null:
                continue
            var p: Position = p_opt
            var n: GodotNode = n_opt
            node2d_set_position(n.handle, Vector2.new(p.x, p.y))

class CleanupSystem:
    implements System

    var _root: int = 0
    var _frame: ResourceStore[int] = ResourceStore[int].new()
    var _life: ComponentStore[Lifetime] = ComponentStore[Lifetime].new()
    var _nodes: ComponentStore[GodotNode] = ComponentStore[GodotNode].new()

    func _init(root: int, frame: ResourceStore[int], life: ComponentStore[Lifetime], nodes: ComponentStore[GodotNode]) -> void:
        self._root = root
        self._frame = frame
        self._life = life
        self._nodes = nodes

    func update(world: World, dt: float) -> void:
        var frame: int = self._frame.require()
        self._frame.set(frame + 1)
        var aging: Array[Entity] = world.query2[Lifetime, GodotNode](self._life, self._nodes)
        for i in range(aging.size()):
            var e: Entity = aging[i]
            var l_opt: Lifetime? = self._life.get(e)
            if l_opt == null:
                continue
            var l: Lifetime = l_opt
            l.frames -= 1
            if l.frames <= 0:
                var n_opt: GodotNode? = self._nodes.get(e)
                if n_opt != null:
                    var n: GodotNode = n_opt
                    remove_child(self._root, n.handle)
                    node_destroy(n.handle)
                print("frame ", String(frame), " destroy e=", String(e.id))
                world.defer_destroy(e)

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var root: int = get_root()

    var world: World = World.new()
    var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
    var vel: ComponentStore[Velocity] = world.register_component[Velocity](ComponentStore[Velocity].new())
    var life: ComponentStore[Lifetime] = world.register_component[Lifetime](ComponentStore[Lifetime].new())
    var nodes: ComponentStore[GodotNode] = world.register_component[GodotNode](ComponentStore[GodotNode].new())
    var frame: ResourceStore[int] = ResourceStore[int].new()
    world.register_resource(frame)
    frame.set(0)

    world.add_system(MoveSystem.new(pos, vel))
    world.add_system(SyncSystem.new(pos, nodes))
    world.add_system(CleanupSystem.new(root, frame, life, nodes))

    var a: Entity = world.spawn()
    var na: int = node2d_create()
    add_child(root, na)
    set_string(na, "name", "ParticleA")
    pos.insert(a, Position.new(0.0, 0.0))
    vel.insert(a, Velocity.new(10.0, 5.0))
    life.insert(a, Lifetime.new(3))
    nodes.insert(a, GodotNode.new(na))

    var b: Entity = world.spawn()
    var nb: int = node2d_create()
    add_child(root, nb)
    set_string(nb, "name", "ParticleB")
    pos.insert(b, Position.new(20.0, 10.0))
    vel.insert(b, Velocity.new(-5.0, 0.0))
    life.insert(b, Lifetime.new(2))
    nodes.insert(b, GodotNode.new(nb))

    var f: int = 0
    while f < 4:
        world.update(1.0)
        iteration()
        print("frame ", String(f), " alive=", String(world.alive_count()), " handles=", String(live_handle_count()))
        f += 1

    node_destroy(root)
    print("before shutdown handles=", String(live_handle_count()))
    shutdown()
```

```text
frame  0  alive= 2  handles= 3
frame  1  destroy e= 1
frame  1  alive= 1  handles= 2
frame  2  destroy e= 0
frame  2  alive= 0  handles= 1
frame  3  alive= 0  handles= 1
before shutdown handles= 0
```

销毁顺序很关键：先 `remove_child` + `node_destroy` 释放 Godot 节点句柄，再 `world.defer_destroy(e)` 排队删实体。`handles` 从 `3 → 2 → 1` 与 `alive` 从 `2 → 1 → 0` 一一对应，最后 `node_destroy(root)` 让句柄归零。

不要把 `CleanupSystem` 排在 `SyncSystem` 前面：实体在同一帧被延迟销毁，但 `world.update` 末尾才执行 `flush_destroys()`，其余系统在这期间仍会遍历到待销毁实体。也不要在遍历查询集合时直接 `world.destroy(e)`，那会改变 dense 数组；`defer_destroy` 就是为这个场景准备的。

## 第 4 步：完整场景与位置读回校验

把前三步合起来，用一个 `spawn_particle` 辅助函数统一组装实体与节点，每帧读回 Godot 节点位置，核对 ECS 逻辑位置与场景树一致：

```jadeer title="main.jde"
from jadeer.godot import init, start, shutdown, iteration, live_handle_count, node_destroy
from jadeer.godot import get_root, node2d_create, add_child, remove_child, set_string
from jadeer.godot import Vector2, node2d_set_position, node2d_get_position

from src.entity import Entity
from src.component import ComponentStore
from src.resource import ResourceStore
from src.world import World, System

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

class Lifetime:
    var frames: int = 0

    func _init(frames0: int = 0) -> void:
        self.frames = frames0

class GodotNode:
    var handle: int = 0

    func _init(handle0: int = 0) -> void:
        self.handle = handle0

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

class SyncSystem:
    implements System

    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _nodes: ComponentStore[GodotNode] = ComponentStore[GodotNode].new()

    func _init(pos: ComponentStore[Position], nodes: ComponentStore[GodotNode]) -> void:
        self._pos = pos
        self._nodes = nodes

    func update(world: World, dt: float) -> void:
        var drawables: Array[Entity] = world.query2[Position, GodotNode](self._pos, self._nodes)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = self._pos.get(e)
            var n_opt: GodotNode? = self._nodes.get(e)
            if p_opt == null or n_opt == null:
                continue
            var p: Position = p_opt
            var n: GodotNode = n_opt
            node2d_set_position(n.handle, Vector2.new(p.x, p.y))

class CleanupSystem:
    implements System

    var _root: int = 0
    var _life: ComponentStore[Lifetime] = ComponentStore[Lifetime].new()
    var _nodes: ComponentStore[GodotNode] = ComponentStore[GodotNode].new()

    func _init(root: int, life: ComponentStore[Lifetime], nodes: ComponentStore[GodotNode]) -> void:
        self._root = root
        self._life = life
        self._nodes = nodes

    func update(world: World, dt: float) -> void:
        var aging: Array[Entity] = world.query2[Lifetime, GodotNode](self._life, self._nodes)
        for i in range(aging.size()):
            var e: Entity = aging[i]
            var l_opt: Lifetime? = self._life.get(e)
            if l_opt == null:
                continue
            var l: Lifetime = l_opt
            l.frames -= 1
            if l.frames <= 0:
                var n_opt: GodotNode? = self._nodes.get(e)
                if n_opt != null:
                    var n: GodotNode = n_opt
                    remove_child(self._root, n.handle)
                    node_destroy(n.handle)
                world.defer_destroy(e)

func spawn_particle(world: World, root: int, pos_store: ComponentStore[Position], vel_store: ComponentStore[Velocity], life_store: ComponentStore[Lifetime], node_store: ComponentStore[GodotNode], x: float, y: float, dx: float, dy: float, frames: int, name: String) -> Entity:
    var e: Entity = world.spawn()
    var node: int = node2d_create()
    add_child(root, node)
    set_string(node, "name", name)
    pos_store.insert(e, Position.new(x, y))
    vel_store.insert(e, Velocity.new(dx, dy))
    life_store.insert(e, Lifetime.new(frames))
    node_store.insert(e, GodotNode.new(node))
    return e

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var root: int = get_root()

    var world: World = World.new()
    var pos: ComponentStore[Position] = world.register_component[Position](ComponentStore[Position].new())
    var vel: ComponentStore[Velocity] = world.register_component[Velocity](ComponentStore[Velocity].new())
    var life: ComponentStore[Lifetime] = world.register_component[Lifetime](ComponentStore[Lifetime].new())
    var nodes: ComponentStore[GodotNode] = world.register_component[GodotNode](ComponentStore[GodotNode].new())
    var frame: ResourceStore[int] = ResourceStore[int].new()
    world.register_resource(frame)
    frame.set(0)

    world.add_system(MoveSystem.new(pos, vel))
    world.add_system(SyncSystem.new(pos, nodes))
    world.add_system(CleanupSystem.new(root, life, nodes))

    spawn_particle(world, root, pos, vel, life, nodes, 0.0, 0.0, 10.0, 5.0, 3, "ParticleA")
    spawn_particle(world, root, pos, vel, life, nodes, 20.0, 10.0, -5.0, 0.0, 2, "ParticleB")
    print("spawned alive=", String(world.alive_count()), " handles=", String(live_handle_count()))

    var f: int = 0
    while f < 4:
        frame.set(f)
        world.update(1.0)
        iteration()
        var drawables: Array[Entity] = world.query2[Position, GodotNode](pos, nodes)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = pos.get(e)
            var n_opt: GodotNode? = nodes.get(e)
            if p_opt != null and n_opt != null:
                var p: Position = p_opt
                var n: GodotNode = n_opt
                var gp: Vector2 = node2d_get_position(n.handle)
                print("frame ", String(f), " e=", String(e.id), " logic=", String(p.x), ",", String(p.y), " godot=", String(gp.x), ",", String(gp.y))
        print("frame ", String(f), " alive=", String(world.alive_count()), " handles=", String(live_handle_count()))
        f += 1

    node_destroy(root)
    print("before shutdown handles=", String(live_handle_count()))
    shutdown()
```

```text
spawned alive= 2  handles= 3
frame  0  e= 0  logic= 10.0 , 5.0  godot= 10.0 , 5.0
frame  0  e= 1  logic= 15.0 , 10.0  godot= 15.0 , 10.0
frame  0  alive= 2  handles= 3
frame  1  e= 0  logic= 20.0 , 10.0  godot= 20.0 , 10.0
frame  1  alive= 1  handles= 2
frame  2  alive= 0  handles= 1
frame  3  alive= 0  handles= 1
before shutdown handles= 0
```

`ParticleB` 在第 0 帧末尾寿命归零，因此第 1 帧起只剩 `e=0`；`ParticleA` 在第 1 帧末尾退场，第 2 帧起场景树里没有粒子节点。整个过程中 `logic` 与 `godot` 始终一致，退出前句柄数为 `0`。

## 小结与练习

这条链路是：`world.spawn()` + `insert()` 组装实体 → `MoveSystem` 更新 ECS 数据 → `SyncSystem` 用 `node2d_set_position` 同步到 `GodotNode.handle` → `CleanupSystem` 先释放 Godot 节点、再 `defer_destroy` 实体 → `iteration()` 推进引擎帧 → `live_handle_count() == 0` 后 `shutdown()`。

可以在这份程序上试几项改动：

1. **同步更多属性**：给粒子加 `Rotation` 或 `Color` 组件，让 `SyncSystem` 同时调用 `node2d_set_rotation` 或 `set_modulate`，旋转/颜色由 ECS 系统按帧计算。
2. **改用 `queue_free`**：把 `remove_child` + `node_destroy` 换成 `queue_free(n.handle)`，在随后的 `iteration()` 里让引擎批量回收节点，观察 `live_handle_count()` 的变化；注意回收后不要再访问旧句柄。
3. **复用过期 id 生成新粒子**：在 `Lifetime` 归零后另调 `world.spawn()`，观察新实体拿到相同的 `id` 但 `generation` 加一；务必先释放旧实体对应的 `GodotNode.handle`，否则会泄漏引擎节点。
4. **切到窗口模式**：把 `init` 换成 `ui_init`、把帧循环换成 `ui_run(on_ready, on_process)`，ECS 的 `world.update` 与 `iteration()` 放进 `on_process`，即可看到真实窗口里的粒子移动；详见 [jadeer.godot：接入 Godot](/docs/jadeer-godot/#窗口模式)。

更完整的 ECS API 与边界说明见 [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)；Godot 的句柄、场景树、属性与 Variant 桥见 [jadeer.godot：接入 Godot](/docs/jadeer-godot/)。
