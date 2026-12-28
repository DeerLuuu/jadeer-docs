---
title: 示例教程：用 jadeer-ecs 与 jadeer.godot 写弹跳粒子池
description: 像「你的第一个 Jadeer 桌面应用」那样，用多文件渐进式搭一个有窗口、有真实图像的 ECS 示例：从打开窗口、拆分组合根，到组件与工厂、移动与呈现系统、寿命与补充、浅色主题，最后用真实窗口烟雾测试抓图验收。
section: 示例
order: 2
updated: 2026-12-29
---

本篇是渐进式实战教程：不会一开始就贴出全部源码，而是**每一步只加一小块，运行并看到窗口效果，再进入下一步**。照着做完，你会得到一个真正可运行的 720×480 桌面应用：ECS 管粒子逻辑，`jadeer.godot` 管窗口与圆形粒子绘制。

> 最终成品按职责拆成多个文件：`main.jde` 是组合根，`app/` 下是 `ArenaTheme`、`ParticleWorld`、`ParticleFactory`、`MoveSystem`、`RenderSystem`、`LifeSystem`、`ParticleWindow`。教程会随功能需要逐个引入，而不是一次堆完。

## 完成后的样子

![Jadeer ECS 弹跳粒子池最终界面：720×480 浅薄荷主题、12 个彩色圆形粒子、顶部暂停/重置/加 5 个按钮与底部状态栏](/assets/tutorial/ecs-step04-particles.png)

| 功能 | 使用到的能力 |
|---|---|
| 有窗口的 2D 图像演示 | `ui_init`、`ui_run`、`Panel` + `StyleBoxFlat` 圆角 |
| 实体与组件 | `Entity`、`ComponentStore[T]`、`query1/2` |
| 运动与边界反弹 | `MoveSystem`（纯 ECS 逻辑，不导入 Godot） |
| 逻辑同步到画面 | `RenderSystem` + `control_set_position` |
| 寿命与补充 | `Lifetime`、`ResourceStore[int]`、`defer_destroy` |
| 暂停 / 重置 / 加 5 个 | `ui_on_pressed`、`ui_emit_signal` |
| 浅色主题与中文 | `ArenaTheme`、`Theme`、`StyleBoxFlat`、`FontFile` |
| 自动演示与真实窗口测试 | `_demo_step()`、`scripts/godot_ecs_particles_smoke.ps1` |

每一步都按同样的节奏推进：

```text
🎯 目标：这一步要完成什么
🧩 新增/修改：只列出这一步需要写的代码
▶ 运行检查：应该看到什么日志或窗口效果
✅ 检查点：确认完成后再进入下一步
```

若某一步卡住，可直接对照最终文件：

- [main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/main.jde)
- [app/arena_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/arena_theme.jde)
- [app/components.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/components.jde)
- [app/particle_factory.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/particle_factory.jde)
- [app/move_system.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/move_system.jde)
- [app/render_system.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/render_system.jde)
- [app/life_system.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/life_system.jde)
- [app/particle_world.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/particle_world.jde)
- [app/particle_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_ecs_particles/app/particle_window.jde)

ECS API 总表见 [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)；窗口与句柄模型见 [jadeer.godot：接入 Godot](/docs/jadeer-godot/)。

---

## 准备：创建 Godot 工程与练习目录

### 🎯 目标

用 `jadeer godot init` 生成 720×480 窗口工程，再把一个最小 sema root 准备好；后面每一步只改练习目录里的文件。

### 🧩 创建 Godot 工程

在 Jadeer 仓库根目录执行（已装好 `jadeer-godot` 扩展与 CLI；若未构建 CLI，先按 [jadeer godot CLI](/docs/godot-cli/) 编译）：

```powershell
.\build\Release\jadeer.exe godot init examples\godot_ecs_particles_project --name "Jadeer ECS Particles" --width 720 --height 480 --force
.\build\Release\jadeer.exe godot doctor --project examples\godot_ecs_particles_project
```

`doctor` 全部 ok 后，建立练习目录 `examples/godot_ecs_particles/`：

```text
examples/godot_ecs_particles/
├── jadeer.json              {"entry": "main.jde", "semaRoot": "."}
├── main.jde
└── app/                     后面逐步加入的类
```

由于当前还没有包管理器，编译时要先把 `jadeer/godot.jde`、Batch1 生成的 `jadeer/godot_app_bindings.jde` 与 `jadeer-ecs` 的 `src/`、`vendor/` 复制到同一个 sema root。下面统一把 `<sema>` 设为 `build\ecs-particles-sema`：

```powershell
New-Item -ItemType Directory -Force -Path build\ecs-particles-sema\jadeer,build\ecs-particles-sema\app | Out-Null
Copy-Item extensions\jadeer-godot\lib\jadeer\godot.jde build\ecs-particles-sema\jadeer\godot.jde
Copy-Item extensions\jadeer-godot\lib\jadeer\godot_app_bindings.jde build\ecs-particles-sema\jadeer\godot_app_bindings.jde
Copy-Item S:\jadeer-libs\ecs\src build\ecs-particles-sema\src -Recurse -Force
Copy-Item S:\jadeer-libs\ecs\vendor build\ecs-particles-sema\vendor -Recurse -Force
'{"entry": "main.jde", "semaRoot": "."}' | Set-Content -Encoding ascii build\ecs-particles-sema\jadeer.json
```

`semaRoot` 必须是 `"."`；设成 `".."` 会把仓库里的测试与基准 fixture 扫进项目模块导致编译失败。

后面每一步修改 `examples/godot_ecs_particles/` 下的文件后，同步并编译运行：

```powershell
Copy-Item examples\godot_ecs_particles\main.jde build\ecs-particles-sema\main.jde -Force
Copy-Item examples\godot_ecs_particles\app\*.jde build\ecs-particles-sema\app\ -Force
# Batch1 / 0.5.0: 推荐直接用 jadeer run（默认 --max-steps unlimited，自动编译并运行）
build\Release\jadeer.exe run build\ecs-particles-sema\main.jde --sema-root build\ecs-particles-sema
```

> **直接运行 `jadeer-vm` 时必须加 `--max-steps unlimited`。** `jadeer-vm` 默认的总指令预算只有 10,000,000 步，这个示例每帧大约消耗几千步，按 60fps 跑二三十秒就会耗尽，报 `runtime error step-limit at app.move_system::MoveSystem.update:0`，窗口随即卡住不再刷新。从 0.5.0 起 `jadeer run` 默认以 `--max-steps unlimited` 运行程序（也接受显式 `--max-steps <n|unlimited>`），所以用 `jadeer run` 启动不会撞到预算；直接调用 `jadeer-vm` 时仍要自己加这个选项（例如 `jadeer-vm.exe build\ecs_particles.jbc --max-steps unlimited`）。

嫌手动拼命令麻烦，也可以直接用示例自带的启动脚本：它会自动拼好 sema root（含 `godot_app_bindings.jde`）、编译，并用 `jadeer run` 默认 unlimited 启动：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File examples\godot_ecs_particles\run.ps1
```

运行时的当前目录保持为仓库根，因为代码里的 `PROJECT` 常量指向 `examples/godot_ecs_particles_project`。

✅ **检查点**：`godot doctor` 5 ok / 0 fail，sema root 已包含 `jadeer/godot.jde`、`jadeer/godot_app_bindings.jde`、`src/`、`vendor/`。

---

## 第 1 步：打开第一个窗口

### 🎯 目标

启动 Godot 4.8 窗口模式，打开 720×480 窗口，打印 `ecs-particles: ready`，然后干净退出。

### 🧩 写最小 `main.jde`

```jadeer title="examples/godot_ecs_particles/main.jde"
from std.io import flush as flush_stdout
from jadeer.godot import ui_init, start, shutdown, ui_run, ui_request_quit
from jadeer.godot import get_root, window_set_title, window_set_size

const PROJECT: String = "examples/godot_ecs_particles_project"

func on_ready() -> void:
    print("ecs-particles: ready")
    flush_stdout()

func on_process() -> void:
    ui_request_quit()

func main() -> void:
    ui_init(PROJECT)
    start()
    var root: int = get_root()
    window_set_title(root, "Jadeer ECS · 弹跳粒子池 — Godot 4.8")
    window_set_size(root, 720, 480)
    ui_run(on_ready, on_process)
    shutdown()
    print("godot_ecs_particles: ok")
    flush_stdout()
```

### ▶ 运行检查

```text
Godot Engine v4.8.stable.custom_build.6b1d9928d ...
OpenGL API 3.3.0 ... Compatibility ...
ecs-particles: ready
godot_ecs_particles: ok
```

`on_process` 每帧调用 `ui_request_quit()`，所以窗口会很快关闭。这一步先确认 `ui_init` → `start` → `ui_run(on_ready, on_process)` → `shutdown` 的生命周期。

✅ **检查点**：进程 exit 0，日志出现 `ecs-particles: ready` 与 `godot_ecs_particles: ok`。

---

## 第 2 步：组合根与 `ParticleWindow` 类

### 🎯 目标

把窗口逻辑搬进 `app/particle_window.jde`，让 `main.jde` 只负责组装与生命周期。这是后面所有功能的基础。

### 🧩 新增 `app/particle_window.jde`（先写骨架）

```jadeer title="examples/godot_ecs_particles/app/particle_window.jde"
from std.io import flush as flush_stdout
from jadeer.godot import get_root, window_set_title, window_set_size, ui_request_quit

const WIN_W: int = 720
const WIN_H: int = 480

class ParticleWindow:
    var root: int = 0

    func _say(line: String) -> void:
        print(line)
        flush_stdout()

    func on_ready() -> void:
        self._say("ecs-particles: ready")

    func on_process() -> void:
        ui_request_quit()

    func build() -> void:
        self.root = get_root()
        window_set_title(self.root, "Jadeer ECS · 弹跳粒子池 — Godot 4.8")
        window_set_size(self.root, WIN_W, WIN_H)

    func cleanup() -> void:
        self._say("ecs-particles: clean")
```

### 🧩 精简 `main.jde`

```jadeer title="examples/godot_ecs_particles/main.jde"
from std.io import flush as flush_stdout
from jadeer.godot import ui_init, start, shutdown, ui_run
from app.particle_window import ParticleWindow

const PROJECT: String = "examples/godot_ecs_particles_project"

func main() -> void:
    var window: ParticleWindow = ParticleWindow.new()
    ui_init(PROJECT)
    start()
    window.build()
    ui_run(window.on_ready, window.on_process)
    window.cleanup()
    shutdown()
    print("godot_ecs_particles: ok")
    flush_stdout()
```

`ui_run(window.on_ready, window.on_process)` 传入的是**绑定方法** Callable；后面每个按钮也会用 `self.on_*` 注册。

### ▶ 运行检查

```text
ecs-particles: ready
ecs-particles: clean
godot_ecs_particles: ok
```

✅ **检查点**：窗口行为与第 1 步一致，`main.jde` 已成为组合根。

---

## 第 3 步：窗口骨架与浅色主题

### 🎯 目标

把配色与样式集中到 `ArenaTheme`，在 `ParticleWindow.build()` 里摆出标题、三个按钮、白色竞技场和状态栏。这一步先不接 ECS，不画粒子。

### 🧩 新增 `app/arena_theme.jde`

先看配色常量与核心结构（完整实现见仓库文件）：

```jadeer title="examples/godot_ecs_particles/app/arena_theme.jde"
from std.fs import exists as file_exists
from jadeer.godot import theme_new, font_load_dynamic, theme_set_default_font
from jadeer.godot import theme_set_default_font_size, theme_set_color, theme_set_font_size
from jadeer.godot import theme_set_stylebox, stylebox_flat_new
from jadeer.godot import stylebox_flat_set_bg_color, stylebox_flat_set_border_color
from jadeer.godot import stylebox_flat_set_corner_radius_all, stylebox_flat_set_border_width_all
from jadeer.godot import stylebox_flat_set_content_margin_all, control_set_theme
from jadeer.godot import control_add_theme_stylebox_override, object_release, Color

const FONT_PATH: String = "C:\\Windows\\Fonts\\msyh.ttc"
const COL_BG: Color = Color.new(0.953, 0.973, 0.961, 1.0)
const COL_CARD: Color = Color.new(1.0, 1.0, 1.0, 1.0)
const COL_TEXT: Color = Color.new(0.18, 0.25, 0.27, 1.0)
const COL_ACCENT: Color = Color.new(0.86, 0.95, 0.92, 1.0)
const COL_BORDER: Color = Color.new(0.74, 0.85, 0.81, 1.0)
const COL_FOCUS: Color = Color.new(0.35, 0.65, 0.59, 1.0)
const COL_TRANSPARENT: Color = Color.new(0.0, 0.0, 0.0, 0.0)

class ArenaTheme:
    var theme_handle: int = 0
    var font_handle: int = 0
    var styleboxes: Array[int] = []
    var background_sb: int = 0
    var arena_sb: int = 0
    var particle_sbs: Array[int] = []

    func _box(bg: Color, border: Color, radius: int, border_width: int, margin: float) -> int:
        var sb: int = stylebox_flat_new()
        self.styleboxes.append(sb)
        stylebox_flat_set_bg_color(sb, bg)
        stylebox_flat_set_border_color(sb, border)
        stylebox_flat_set_corner_radius_all(sb, radius)
        stylebox_flat_set_border_width_all(sb, border_width)
        stylebox_flat_set_content_margin_all(sb, margin)
        return sb

    func install(stage: int) -> void:
        self.theme_handle = theme_new()
        if file_exists(FONT_PATH):
            self.font_handle = font_load_dynamic(FONT_PATH)
            theme_set_default_font(self.theme_handle, self.font_handle)
        theme_set_default_font_size(self.theme_handle, 14)
        # ...按钮五态、Label 颜色与字号、背景/竞技场 StyleBox、6 种粒子 StyleBox...
        control_set_theme(stage, self.theme_handle)

    func particle_color(index: int) -> Color:
        var k: int = index % 6
        if k == 0:
            return Color.new(0.96, 0.42, 0.38, 1.0)
        elif k == 1:
            return Color.new(0.99, 0.72, 0.28, 1.0)
        elif k == 2:
            return Color.new(0.28, 0.74, 0.61, 1.0)
        elif k == 3:
            return Color.new(0.29, 0.62, 0.90, 1.0)
        elif k == 4:
            return Color.new(0.62, 0.48, 0.88, 1.0)
        return Color.new(0.93, 0.45, 0.68, 1.0)

    # style_background / style_arena / style_particle / release 见完整文件；
    # style_particle 用 index % 6 复用 particle_sbs 中的 StyleBoxFlat。
```

关键点：**6 种粒子样式只建一次并缓存**（`particle_sbs`），`style_particle` 用 `index % 6` 取用。这样生成/销毁几百个粒子也不会持续增长 Godot 句柄数；所有 Theme、Font 与 StyleBox 在 `release()` 里统一释放。

### 🧩 `ParticleWindow` 摆出控件树

```jadeer
    var nodes: Array[int] = []
    var theme: ArenaTheme = ArenaTheme.new()
    var stage: int = 0
    var arena: int = 0
    var status_label: int = 0
    var pause_btn: int = 0
    var reset_btn: int = 0
    var spawn_btn: int = 0

    func _n(h: int) -> int:
        self.nodes.append(h)
        return h

    func _place(h: int, x: float, y: float, w: float, hgt: float) -> void:
        control_set_position(h, Vector2.new(x, y))
        control_set_size(h, Vector2.new(w, hgt))

    func build() -> void:
        self.root = get_root()
        window_set_title(self.root, "Jadeer ECS · 弹跳粒子池 — Godot 4.8")
        window_set_size(self.root, WIN_W, WIN_H)
        self.theme.install(self.root)

        self.stage = self._n(control_create())
        self._place(self.stage, 0.0, 0.0, float(WIN_W), float(WIN_H))
        add_child(self.root, self.stage)
        var background: int = self._n(panel_create())
        self._place(background, 0.0, 0.0, float(WIN_W), float(WIN_H))
        add_child(self.stage, background)
        self.theme.style_background(background)
        # ...标题 Label、暂停/重置/加 5 个按钮、状态栏 Label...
        self.arena = self._n(panel_create())
        self._place(self.arena, 8.0, 52.0, 704.0, 386.0)
        add_child(self.stage, self.arena)
        self.theme.style_arena(self.arena)
```

`_n` 把每个控件句柄记下来，`cleanup()` 时逆序 `node_destroy`；`_place` 统一设置绝对位置与大小。

### ▶ 运行检查

窗口显示浅薄荷背景、顶部三个薄荷色按钮、中间白色圆角竞技场与底部状态栏；关闭窗口后进程 exit 0。

✅ **检查点**：界面布局与中文正常显示，没有深色默认主题残留。

---

## 第 4 步：ECS 组件、工厂与 `ParticleWorld`

### 🎯 目标

把粒子数据建模成四个组件，用 `ParticleFactory` 统一组装「实体 + 四个组件 + 一个圆形 `Panel` 句柄」，再由 `ParticleWorld` 注册 `World` 并生成 12 个粒子。窗口里马上能看到彩色圆形粒子。

### 🧩 新增 `app/components.jde`

```jadeer title="examples/godot_ecs_particles/app/components.jde"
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

class ParticleView:
    var handle: int = 0
    var size: float = 20.0

    func _init(handle0: int = 0, size0: float = 20.0) -> void:
        self.handle = handle0
        self.size = size0

class Bounds:
    var left: float = 0.0
    var top: float = 0.0
    var right: float = 0.0
    var bottom: float = 0.0

    func _init(left0: float = 0.0, top0: float = 0.0, right0: float = 0.0, bottom0: float = 0.0) -> void:
        self.left = left0
        self.top = top0
        self.right = right0
        self.bottom = bottom0
```

`ParticleView` 只存 `int` 句柄，不继承 `Node`：ECS 与 `jadeer.godot` 之间就靠这个普通组件连接。`Bounds` 是竞技场边界，逻辑系统靠它反弹。

### 🧩 新增 `app/particle_factory.jde`

```jadeer title="examples/godot_ecs_particles/app/particle_factory.jde"
func spawn(world: World, x0: float, y0: float, dx0: float, dy0: float, ttl: int) -> Entity:
    var e: Entity = world.spawn()
    var panel: int = panel_create()
    control_set_size(panel, Vector2.new(20.0, 20.0))
    control_set_position(panel, Vector2.new(x0, y0))
    add_child(self.arena, panel)
    self.theme.style_particle(panel, self.next_color)
    self.next_color += 1
    self.next_id += 1
    self.pos.insert(e, Position.new(x0, y0))
    self.vel.insert(e, Velocity.new(dx0, dy0))
    self.life.insert(e, Lifetime.new(ttl))
    self.views.insert(e, ParticleView.new(panel, 20.0))
    return e
```

`spawn_auto` 用 `next_id` 计算出确定的初始位置、速度方向，所以每次重置后的画面完全一致，便于截图与测试。

### 🧩 新增 `app/particle_world.jde`（先只注册组件与工厂）

```jadeer title="examples/godot_ecs_particles/app/particle_world.jde"
class ParticleWorld:
    var world: World = World.new()
    var arena: int = 0
    var theme: ArenaTheme = ArenaTheme.new()
    var bounds: Bounds = Bounds.new(0.0, 0.0, 684.0, 366.0)
    var pos: ComponentStore[Position] = ComponentStore[Position].new()
    var vel: ComponentStore[Velocity] = ComponentStore[Velocity].new()
    var life: ComponentStore[Lifetime] = ComponentStore[Lifetime].new()
    var views: ComponentStore[ParticleView] = ComponentStore[ParticleView].new()
    var frame: ResourceStore[int] = ResourceStore[int].new()
    var target: ResourceStore[int] = ResourceStore[int].new()
    var factory: ParticleFactory = ParticleFactory.new(...)
    var initial_target: int = 12
    var max_target: int = 48

    func _init(arena0: int, theme0: ArenaTheme) -> void:
        self.arena = arena0
        self.theme = theme0
        self.pos = self.world.register_component[Position](ComponentStore[Position].new())
        self.vel = self.world.register_component[Velocity](ComponentStore[Velocity].new())
        self.life = self.world.register_component[Lifetime](ComponentStore[Lifetime].new())
        self.views = self.world.register_component[ParticleView](ComponentStore[ParticleView].new())
        self.frame.set(0)
        self.world.register_resource(self.frame)
        self.target.set(self.initial_target)
        self.world.register_resource(self.target)
        self.factory = ParticleFactory.new(self.arena, self.theme, self.bounds, self.pos, self.vel, self.life, self.views)

    func spawn_initial(count: int) -> void:
        var i: int = 0
        while i < count and self.world.alive_count() < self.target.require():
            self.factory.spawn_auto(self.world, 80 + (i % 5) * 20)
            i += 1
        self.world.update(0.0)
```

`register_component[T]` 返回同一个 store 句柄，`World` 因此能在 `destroy` 时清理实体在所有 store 中的组件。目标数量 `target` 用 `ResourceStore[int]` 而不是普通 `int` 字段：系统在构造时拿到的是句柄引用，后面「加 5 个」要抬高目标时，`SpawnSystem` 能读到新值。

注意 `bounds` 的四个数：粒子是 `add_child(self.arena, panel)` 挂在竞技场下的，`Position` 与 `control_set_position` 用的都是**相对竞技场的局部坐标**。竞技场尺寸是 704×386，粒子尺寸 20×20，所以粒子左上角的合法范围是 `(0, 0)` 到 `(704 - 20, 386 - 20) = (684, 366)`。如果误填屏幕绝对坐标，粒子就会在右边缘和底部跑出框。

在 `ParticleWindow.build()` 末尾加两行并调节状态栏：

```jadeer
        self.world = ParticleWorld.new(self.arena, self.theme)
        self.world.spawn_initial(12)
        self._update_status()
```

### ▶ 运行检查

窗口出现 12 个彩色圆形粒子，状态栏显示 `帧 0 | 粒子 12 | Godot 句柄 37 | ECS 驱动彩色粒子 · 边界反弹`。

![第 4 步：12 个彩色圆形粒子出现在白色竞技场中，浅薄荷窗口与状态栏](/assets/tutorial/ecs-step04-particles.png)

*图 4-1：ECS 生成 12 个实体，ParticleFactory 为每个实体创建一个圆角 `Panel` 并挂到竞技场下。*

✅ **检查点**：12 个彩色圆形可见，`Godot 句柄` 数为 37（不随粒子样式增长）。

---

## 第 5 步：`MoveSystem` 与 `RenderSystem`

### 🎯 目标

把运动计算与画面同步拆成两个系统。`MoveSystem` 是纯 ECS 逻辑，完全不导入 `jadeer.godot`；`RenderSystem` 只把 `Position` 写到对应的 Control 句柄。

### 🧩 新增 `app/move_system.jde`

```jadeer title="examples/godot_ecs_particles/app/move_system.jde"
class MoveSystem:
    implements System

    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _vel: ComponentStore[Velocity] = ComponentStore[Velocity].new()
    var _bounds: Bounds = Bounds.new()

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
            if p.x < self._bounds.left:
                p.x = self._bounds.left + (self._bounds.left - p.x)
                v.dx = -v.dx
            elif p.x > self._bounds.right:
                p.x = self._bounds.right - (p.x - self._bounds.right)
                v.dx = -v.dx
            # y 轴同理...
```

### 🧩 新增 `app/render_system.jde`

```jadeer title="examples/godot_ecs_particles/app/render_system.jde"
class RenderSystem:
    implements System

    var _pos: ComponentStore[Position] = ComponentStore[Position].new()
    var _views: ComponentStore[ParticleView] = ComponentStore[ParticleView].new()

    func update(world: World, dt: float) -> void:
        var drawables: Array[Entity] = world.query2[Position, ParticleView](self._pos, self._views)
        for i in range(drawables.size()):
            var e: Entity = drawables[i]
            var p_opt: Position? = self._pos.get(e)
            var v_opt: ParticleView? = self._views.get(e)
            if p_opt == null or v_opt == null:
                continue
            var p: Position = p_opt
            var v: ParticleView = v_opt
            control_set_position(v.handle, Vector2.new(p.x, p.y))
```

在 `ParticleWorld._init` 注册系统，并在 `ParticleWindow` 加帧循环：

```jadeer
        self.world.add_system(MoveSystem.new(self.pos, self.vel, self.bounds))
        self.world.add_system(RenderSystem.new(self.pos, self.views))

# ParticleWindow.on_process（非 demo 模式）
        if self.paused:
            return
        self.frame += 1
        self.world.update(0.02)
        self._update_status()
```

这里有两处来自当前编译器的写法约束：`System` 实现类的 store 字段必须带初值（在 `_init` 里替换成注入句柄）；`get(e)` 返回可空类型 `T?`，必须先收窄再访问成员。

### ▶ 运行检查

粒子在竞技场内移动并在四壁反弹，不会越过白色卡片边界。`DT = 0.02` 是每帧固定步长，接近实时：粒子速度 50~142 像素/秒，60fps 下每秒移动约 60~170 像素，在 704×386 的场地里横穿需要几秒，肉眼节奏舒适。

![第 5 步动图：运行中的粒子池，12 个彩色粒子在竞技场白框内反弹；真实窗口连续帧录制，状态栏帧数随时间推进](/assets/tutorial/ecs-step05-running.gif)

> 上图为真实窗口连续帧录制的 GIF 动图（20 帧，约 90ms/帧，循环播放）；下面的静态截图仍可用于对照。录制脚本：`scripts/godot_ecs_particles_gif.ps1`（真实窗口帧 → `scripts/make_gif.py`）。

*图 5-1：`MoveSystem` 更新 ECS 位置、`RenderSystem` 同步到 Godot 节点后的第 90 帧画面；粒子全部在白色竞技场内，句柄数保持 36 左右不变。*

✅ **检查点**：粒子运动、反弹正常，`live_handle_count()` 不随帧数增长。

---

## 第 6 步：寿命、资源与节点回收

### 🎯 目标

让粒子有寿命，到期时先释放 Godot 节点、再延迟销毁实体；由 `SpawnSystem` 按帧补充新粒子，把数量维持在 12 个。

### 🧩 新增 `app/life_system.jde`（含 `LifeSystem` 与 `SpawnSystem`）

```jadeer title="examples/godot_ecs_particles/app/life_system.jde"
class LifeSystem:
    implements System

    func update(world: World, dt: float) -> void:
        var aging: Array[Entity] = world.query2[Lifetime, ParticleView](self._life, self._views)
        for i in range(aging.size()):
            var e: Entity = aging[i]
            var l_opt: Lifetime? = self._life.get(e)
            if l_opt == null:
                continue
            var l: Lifetime = l_opt
            l.frames -= 1
            if l.frames <= 0:
                var v_opt: ParticleView? = self._views.get(e)
                if v_opt != null:
                    var v: ParticleView = v_opt
                    remove_child(self._arena, v.handle)
                    node_destroy(v.handle)
                world.defer_destroy(e)

class SpawnSystem:
    implements System

    var _factory: ParticleFactory = ParticleFactory.new(...)
    var _frame: ResourceStore[int] = ResourceStore[int].new()
    var _target: ResourceStore[int] = ResourceStore[int].new()

    func _init(factory: ParticleFactory, frame: ResourceStore[int], target: ResourceStore[int]) -> void:
        self._factory = factory
        self._frame = frame
        self._target = target

    func update(world: World, dt: float) -> void:
        var frame: int = self._frame.require()
        self._frame.set(frame + 1)
        if frame % 8 == 0 and world.alive_count() < self._target.require():
            self._factory.spawn_auto(world, 90)
```

`ResourceStore[int]` 在系统中充当共享帧计数器与目标数量；`SpawnSystem` 每 8 帧补一个粒子，`LifeSystem` 把到期的粒子卸下。

销毁顺序不能反：先 `remove_child` + `node_destroy` 释放 Godot 节点，再 `world.defer_destroy(e)` 让 `World.update` 在末尾统一 `flush_destroys()`。遍历 `query2` 结果期间直接 `world.destroy(e)` 会改变 dense 数组，`defer_destroy` 正是为这个场景准备的。

在 `ParticleWorld._init` 按这个顺序追加系统：

```jadeer
        self.world.add_system(LifeSystem.new(self.arena, self.life, self.views))
        self.world.add_system(SpawnSystem.new(self.factory, self.frame, self.target))
```

再给 `ParticleWorld` 补上「加 5 个」与「重置」：

```jadeer
    func add_particles(count: int) -> int:
        var room: int = self.max_target - self.target.require()
        if room <= 0:
            return 0
        var add: int = count
        if add > room:
            add = room
        self.target.set(self.target.require() + add)
        var i: int = 0
        while i < add:
            self.factory.spawn_auto(self.world, 120)
            i += 1
        self.world.update(0.0)
        return add

    func clear() -> void:
        var entities: Array[Entity] = self.world.query1[ParticleView](self.views)
        for i in range(entities.size()):
            var e: Entity = entities[i]
            var v_opt: ParticleView? = self.views.get(e)
            if v_opt != null:
                var v: ParticleView = v_opt
                remove_child(self.arena, v.handle)
                node_destroy(v.handle)
            self.world.destroy(e)
        self.frame.set(0)
        self.target.set(self.initial_target)
        self.factory.next_color = 0
        self.factory.next_id = 0
```

两个容易写错的地方：

- **加粒子不能复用 `spawn_initial`**：`spawn_initial` 带 `alive_count() < target` 上限，池子满时点「加 5 个」一个也加不进去。`add_particles` 先把 `target` 抬高再生成，同时保留 `max_target` 上限，`SpawnSystem` 之后也会按新目标补充。
- **重置不能调用 `world.clear()`**：`World.clear()` 会把 `_systems`、`_stores`、`_resources` 一起清空，世界里的系统全部消失，粒子从此不再移动。`clear()` 改成逐个 `world.destroy(e)`，只清实体与组件，系统、存储与资源保持注册状态。

### ▶ 运行检查

长时间运行后状态栏的粒子数在 11~12 之间浮动（到期与补充交替），`Godot 句柄` 稳定在 36~37，没有泄漏；点「重置」后粒子回到 12 个并继续运动，点「加 5 个」后粒子数变成 17、句柄 42。

✅ **检查点**：粒子数在 11~12 之间（到期与补充交替），节点句柄数不随运行时间增长。

---

## 第 7 步：按钮回调、自动演示与真实窗口测试

### 🎯 目标

接上三个按钮，再加入一个由文件握手驱动的 demo 状态机，让真实窗口能自动验收并抓图，最后确认句柄与订阅全部清零。

### 🧩 `ParticleWindow` 的按钮回调与清理

> **0.5.0 更新**：`ParticleWindow` 使用 `jadeer.godot_app_bindings` 的 `ButtonBindings.set_text` / `LabelBindings.set_text` 替代通用 `set_string`；状态栏、暂停按钮的文字更新都有按类生成方法。`src/` 与 `vendor/` 之外，sema root 也要复制 `jadeer/godot_app_bindings.jde`。


```jadeer
    func on_pause_pressed() -> void:
        self.paused = not self.paused
        if self.paused:
            ButtonBindings.set_text(self.pause_btn, "继续")
        else:
            ButtonBindings.set_text(self.pause_btn, "暂停")

    func on_reset_pressed() -> void:
        self.world.clear()
        self.frame = 0
        self.world.spawn_initial(12)

    func on_spawn_pressed() -> void:
        var added: int = self.world.add_particles(5)
        self.hint = "补充 " + String(added) + " 个粒子"
        self._update_status()

    func cleanup() -> void:
        self.world.clear()
        var i: int = self.nodes.size() - 1
        while i >= 0:
            node_destroy(self.nodes[i])
            i = i - 1
        node_destroy(self.root)
        self.theme.release()
        self._say("ecs-particles: live-before-shutdown=" + String(live_handle_count()) + " subs=" + String(ui_subscription_count()) + " input_handlers=" + String(ui_input_handler_count()))
```

`main.jde` 解析 `--demo <dir>`（来自 `std.env.args`），把目录交给 `window.build(demo_dir)`。`_demo_step` 按 `go.txt` → 跑 90 帧 → `go2.txt` → 用 `ui_emit_signal(reset_btn, UI_SIGNAL_BUTTON_PRESSED)` 触发真实重置回调、再发一次 `spawn_btn` 信号 → 跑 20 帧并核对首个粒子确实移动（`moved=true`）→ `go3.txt` → 发 `pause_btn` 信号验证暂停期间帧号冻结（`frozen=true`）、再发一次验证恢复后帧号继续增长（`advanced=true`）→ `ui_request_quit()`。烟雾测试脚本据此在固定时机抓图。

### ▶ 运行真实窗口烟雾测试

```powershell
$env:TMP = 'S:\jadeer\.tmp'
$env:TEMP = 'S:\jadeer\.tmp'
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_ecs_particles_smoke.ps1 -RepoRoot S:\jadeer
```

预期结果：

```text
built ...particles.jbc (174073 bytes)
window title confirmed; initial screenshot colours=44
running screenshot colours=42
reset screenshot colours=42
ecs-particles: ready demo=true
ecs-particles: demo frame90 alive=11 handles=36
ecs-particles: demo reset-spawn ok alive=17 handles=42 moved=true
ecs-particles: demo pause ok frozen=true
ecs-particles: demo pause-resume ok advanced=true
ecs-particles: demo ok
ecs-particles: live-before-shutdown=0 subs=0 input_handlers=0
godot_ecs_particles: ok
GODOT_ECS_PARTICLES_SMOKE_PASS; exit=0; colors1=44; colors2=42; colors3=42
```

脚本会抓三张真实窗口截图：

![第 7 步：重置并补充 5 个粒子后的窗口，状态栏显示帧 20、粒子 17、句柄 42](/assets/tutorial/ecs-step07-reset.png)

*图 7-1：通过真实按钮信号触发「重置」与一次「加 5 个」后的画面：粒子从 12 变成 17，且重置后仍在运动（`moved=true`）；暂停/继续验证通过，退出前句柄为 0。*

✅ **检查点**：`GODOT_ECS_PARTICLES_SMOKE_PASS`，退出码 0，`live-before-shutdown=0 subs=0 input_handlers=0`。

---

## 完成！你做出了什么

```text
main.jde                       组合根：解析参数、组装对象、生命周期
app/components.jde             Position / Velocity / Lifetime / ParticleView / Bounds
app/arena_theme.jde            ArenaTheme：浅薄荷配色、6 种粒子样式缓存与释放
app/particle_factory.jde       ParticleFactory：实体 + 组件 + 圆形 Panel 的唯一组装点
app/move_system.jde            MoveSystem：纯 ECS 移动与边界反弹
app/render_system.jde          RenderSystem：ECS 位置同步到 Godot Control
app/life_system.jde            LifeSystem + SpawnSystem：寿命回收与按帧补充
app/particle_world.jde         ParticleWorld：World 组装、系统顺序、spawn_initial / clear
app/particle_window.jde        ParticleWindow：控件、按钮、状态栏、demo 状态机、cleanup
scripts/godot_ecs_particles_smoke.ps1   真实窗口烟雾测试与截图
```

加一个新行为只动一处：改反弹规则只动 `MoveSystem`，改粒子外观只动 `ArenaTheme`，加新组件只动 `components.jde` 与工厂。逻辑层（`MoveSystem`）甚至不导入 `jadeer.godot`，可以单独测试。

## 继续挑战

- **鼠标交互**：用 `ui_on_gui_input` 在竞技场点击处生成新粒子，或做「吸引/排斥」中心点组件。
- **更多视觉属性**：给粒子加 `Rotation` / `Scale` 组件，让 `RenderSystem` 同步 `control_set_rotation` 或大小，做出拖尾与旋转效果。
- **暂停时仍可点按钮**：当前 `on_process` 在暂停时跳过 `world.update`，按钮回调不受影响；试着加一个「单步」按钮推进一帧。
- **切到 Node2D**：把 `Panel` 换成 `Node2D` + `node2d_set_position`，对比 Control 布局与 2D 场景树两种呈现方式。
- **分代复用**：在 `LifeSystem` 到期后立刻 `world.spawn()`，观察新实体复用 `id` 且 `generation` 递增，同时确认旧 `ParticleView` 句柄已释放。

## 常见问题

**窗口一闪而过？**  
第 1、2 步的 `on_process` 直接调用 `ui_request_quit()`；从第 4 步起窗口会持续运行，只有 demo 模式完成后才自动退出。

**运行二三十秒后报 `runtime error step-limit` 并卡住？**  
`jadeer-vm` 默认有 10,000,000 步的总指令预算，交互式窗口每帧都在消耗预算，跑一会儿就会耗尽。直接运行 `jadeer-vm` 时启动要加上 `--max-steps unlimited`：`jadeer-vm.exe build\ecs_particles.jbc --max-steps unlimited`。从 0.5.0 起 `jadeer run` 默认就以 `--max-steps unlimited` 运行程序（显式 `--max-steps <n|unlimited>` 可覆盖），所以长期运行的窗口程序也可以直接用 `jadeer run` 启动。

**粒子会跑出白色竞技场？**  
检查 `Bounds` 用的是哪套坐标。粒子挂在竞技场 `Panel` 下，`Position` 与 `control_set_position` 都是相对竞技场的局部坐标；`Bounds.new(0.0, 0.0, 684.0, 366.0)` 才是正确范围（704×386 减去粒子 20×20）。填屏幕绝对坐标会让粒子整体偏移并越过右下边界。

**粒子动得太快或太慢？**  
速度感由 `ParticleWindow` 里的固定步长 `DT` 决定：每帧调用 `world.update(DT)`，`DT = 0.02` 接近实时；调大 `DT` 变快、调小变慢，不需要改 `MoveSystem`。

**点「重置」后粒子不动了？**  
检查 `ParticleWorld.clear()` 是不是调用了 `world.clear()`。`World.clear()` 会同时清空 `_systems`、`_stores`、`_resources`，系统没了粒子自然不再移动。正确做法是遍历粒子逐个 `world.destroy(e)`，保留系统与资源注册。

**点「加 5 个」没反应？**  
检查是不是用了带 `alive_count() < target` 上限的 `spawn_initial`。池子满时它一个也不会加；用 `add_particles(5)` 先抬高 `target` 再生成。

**暂停后按钮没反应/窗口像卡住？**  
先确认直接启动的 `jadeer-vm` 命令带了 `--max-steps unlimited`（`jadeer run` 自 0.5.0 起默认不限；显式传了 `--max-steps <n>` 则仍可能耗尽）；再确认没有先点「重置」把系统清空。示例的自动演示会用真实按钮信号验证 `frozen=true` 与 `advanced=true`。

**切到别的窗口一会儿，回来标题栏显示“（未响应）”、粒子却还在动？**  
这是 Windows 的窗口幽灵化（ghosting）：失焦几秒后系统把窗口替换成“（未响应）”幽灵窗口，幽灵窗口会吞掉点回来的点击，窗口就卡在失焦状态。Godot 官方入口 `widechar_main()` 会先调用 `DisableProcessWindowsGhosting()` 避免它，但 LibGodot 嵌入路径不走那个入口。适配器 `jadeer-godot-sys` 现在在 `jg_init` 里、创建窗口之前补上了这个调用；如果仍遇到，重新构建 `extensions\jadeer-godot\sys\build\jadeer-godot-sys.dll` 即可（构建脚本已补 `user32.lib` 链接）。

**鼠标移进窗口后看不见光标？**  
Godot 4.8 的窗口类注册时没有默认光标，且 `cursor_set_shape()` 只在形状变化时才调用 `SetCursor`，所以一直保持箭头形状的窗口从不设置光标。适配器已在 `jg_start` 里给 `Engine` 窗口类安装箭头光标、按引擎当前 `cursor_get_shape()` 响应 `WM_SETCURSOR`，并在每帧迭代后补回被引擎置空的光标；使用旧版 `jadeer-godot-sys.dll` 时重新构建适配器即可。

**`Godot 句柄` 数为什么会涨？**  
`jadeer.godot` 的节点与 StyleBox/Object 都是 `int` 句柄，不受 Jadeer GC 管理。`ArenaTheme` 缓存 6 个粒子 StyleBox 就是为了避免每生成一个粒子新建一份资源；退出前 `cleanup()` 按逆序释放全部句柄与主题资源，`live_handle_count()` 应为 0。

**`ui_run` 可以调用两次吗？**  
不能。每个进程只调用一次 `ui_run`；需要重新开始请重启进程。

**为什么 `semaRoot` 必须是 `"."`？**  
设成 `".."` 会把 `jadeer-ecs` 同级目录里的测试与基准 fixture 扫进项目模块导致编译失败；用 `"."` 并把 `src/`、`vendor/` 复制到项目根即可。

相关页面：[jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)、[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[你的第一个 Jadeer 桌面应用：TXT 编辑器](/docs/godot-txt-editor/)、[示例：设置中心](/docs/godot-settings-center/)、[扩展与可选库](/docs/extensions/)。
