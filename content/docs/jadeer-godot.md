---
title: jadeer.godot：接入 Godot
description: 可选的 Jadeer × LibGodot 4.8 接入：安装 jadeer-godot 扩展与高层库 jadeer.godot，用句柄操作场景树、属性、方法调用与 Variant；窗口模式下用 ui_run、控件与信号、更多 UI 节点、Theme、Input System 与 UI transform/offset 搭建界面。
section: 工程与参考
order: 10
updated: 2026-12-28
---

`jadeer.godot` 让 Jadeer 程序驱动 [Godot](https://godotengine.org/) 引擎：创建节点、读写属性、调用引擎方法、响应控件信号。它由两部分组成：

- **原生扩展 `jadeer-godot`**（适配器 `jadeer-godot-sys.dll`）：把 LibGodot 的 C 接口暴露成模块 `std.godot` 下的 82 个函数（manifest 0.5.0，ABI 1）。需要 LibGodot **4.8-stable** 与 Visual Studio 2022，目前只在 Windows x64 上验证。
- **高层库 `jadeer.godot`**：一个纯 Jadeer 文件 `jadeer/godot.jde`，把 `std.godot` 的句柄包装成值类、树操作、类型化方法调用和 UI 辅助函数；M5 提供更多 UI 节点、Theme、Input System 与 UI transform/offset；0.5.0（Batch 1）补上 StringName/NodePath、9 种 `Packed*Array`、`Basis`/`Projection`/`RID`、`Callable` 回调、`call_variant` 的 0..16 参可变参数调用、Node 句柄转换与属性转换。另有一个**生成**模块 `jadeer/godot_app_bindings.jde`，为常用应用类提供类型化的属性/方法包装（见下文“生成的类型化绑定”）。它不含任何 native 代码，本身也不是扩展——只是普通项目模块。

:::tip CLI 命令扩展（`jadeer godot ...`）
同一个扩展目录还提供独立 CLI 扩展（CLI 0.1.0）：`jadeer godot init/doctor/info/help` 可创建 Godot 工程（`project.godot` + `main.tscn`，默认 720x480、`gl_compatibility`、`accessibility_support=2`）、诊断平台/manifest/adapter/LibGodot/工程，并查看版本、pin、路径与 SHA-256。命令完整参考见 [jadeer godot CLI](/docs/godot-cli/)；通用发现/信任边界见 [CLI 命令扩展](/docs/cli-extensions/)。
:::

:::warning 可选组件
两者都不在核心里，`jadeer.exe`、`jadeer-vm.exe` 与标准库不依赖它们。没有安装扩展时，任何导入 `std.godot` 或 `jadeer.godot` 的程序都会在编译期得到 `MissingExtension`。扩展的发现规则见[扩展与可选库](/docs/extensions/)。
:::

## 安装

1. **取得仓库**：扩展与高层库都在 Jadeer 仓库的 `extensions/jadeer-godot/` 下；独立仓库是 [DeerLuuu/jadeer-godot](https://github.com/DeerLuuu/jadeer-godot)。
2. **构建适配器**（需要 VS 2022 与一份按 `disable_path_overrides=no` 构建的 LibGodot 4.8-stable；`m0/build-libgodot.ps1` 固定 tag `4.8-stable` / commit `6b1d9928…`，并自动应用 4.8 的 Windows cleanup patch）：

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File extensions\jadeer-godot\sys\build.ps1
   ```

   产物是 `extensions/jadeer-godot/sys/build/jadeer-godot-sys.dll`；清单 `extensions/jadeer-godot/jadeer-extension.json` 把它登记为模块 `std.godot`。
3. **让运行时找到扩展**：从 Jadeer 仓库根运行 `jadeer run`（它会查找当前目录下的 `extensions/`），或者设置 `JADEER_EXTENSION_PATH` 指向仓库的 `extensions` 目录。
4. **把高层库放进项目**：把 `extensions/jadeer-godot/lib/jadeer/` 复制到项目的源码根下，使它成为 `<源码根>/jadeer/godot.jde`，然后用 `from jadeer.godot import ...` 导入。

仓库自带的测试工程可以直接用来试跑：`examples/godot_headless_project`（无窗口）、`examples/godot_ui_project`（M4.5 窗口）以及 `examples/godot_ui_m5_project`（M5 窗口，含 7 个 InputMap action 与 defensive `accessibility_support=2`）。下面所有示例都从仓库根运行，因此工程路径写成相对仓库根的形式。

## 无窗口模式

无窗口（headless）模式不打开窗口，适合脚本、批处理与测试：`init` 启动引擎，需要时调用 `iteration()` 推进一帧，最后 `shutdown()`。把下面的程序保存为 `app/main.jde`，并确保 `app/jadeer/godot.jde` 存在：

```jadeer title="app/main.jde"
from jadeer.godot import init, start, shutdown, live_handle_count, node_destroy
from jadeer.godot import get_root, node2d_create, add_child, remove_child, set_string, get_node
from jadeer.godot import Vector2, node2d_set_position, node2d_get_position

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var root: int = get_root()
    var n: int = node2d_create()
    add_child(root, n)
    set_string(n, "name", "Player")
    node2d_set_position(n, Vector2.new(10.0, 20.0))
    var p: Vector2 = node2d_get_position(n)
    print(p.x, p.y)
    print(get_node(root, "Player") == n)
    remove_child(root, n)
    node_destroy(n)
    node_destroy(root)
    print(live_handle_count())
    shutdown()
```

```powershell
jadeer run .\app\main.jde --sema-root .\app
```

```text
Godot Engine v4.8.stable.custom_build.6b1d9928d (2026-12-10 10:22:37 UTC) - https://godotengine.org

10.0 20.0
true
0
```

第一行是引擎启动时打印的版本横幅（后面跟一个空行），之后才是程序自己的输出。测试工程没有脚本缓存，引擎还会在标准错误里打印一条 `Could not load global script cache`，可以忽略。

这段程序体现了高层库的基本模型：

- **一切都是句柄**。节点、Variant、Object 都是普通的 `int`；`get_root()`、`node2d_create()` 返回句柄，`add_child`、`set_string` 等接收句柄。
- **值类只是数据**。`Vector2`、`Color`、`Transform3D` 等是纯 Jadeer 类，字段全是 `float`；传给引擎时按值复制，取回时得到新的实例。使用时记得把类名一起导入；它们是类实例，不能直接 `print`，要打印具体的字段。
- **名字会被缓存**。`get_node(root, "Player")` 返回的句柄与 `n` 相等：同一个引擎对象对应同一个句柄。
- **句柄要显式释放**。Jadeer 的垃圾回收不跟踪 Godot 对象。`node_destroy(n)` 对脱离树的 SHIM-OWNED 节点销毁并释放句柄，对树内 TREE-OWNED 节点只释放句柄（节点保留，真正销毁用 `free_node` / `queue_free`）；根节点的 `node_destroy(root)` 只释放句柄，引擎的根仍然存在。退出前用 `live_handle_count()` 确认它是 0，再 `shutdown()`。

## 窗口模式

窗口模式用 `ui_init` + `start()` + `ui_run`：你负责创建控件与登记回调，引擎负责窗口、渲染与操作系统输入。`ui_run(on_ready, on_process)` 会一直运行到引擎退出（用户关闭窗口，或程序调用 `ui_request_quit()`），期间每次收到“就绪”“帧”“信号”事件就调用对应的回调。

```jadeer title="app/main.jde"
from jadeer.godot import ui_init, start, shutdown, ui_run, ui_request_quit, window_set_title, window_set_size
from jadeer.godot import get_root, add_child, get_string, set_string
from jadeer.godot import vbox_create, button_create, label_create, control_set_full_rect
from jadeer.godot import ui_on_pressed, ui_emit_signal, ui_subscription_count
from jadeer.godot import UI_SIGNAL_BUTTON_PRESSED

var frames: int = 0
var label: int = 0

func on_pressed() -> void:
    set_string(label, "text", "已点击")
    print("ui: pressed")

func on_ready() -> void:
    print("ui: ready")

func on_process() -> void:
    frames += 1
    if frames == 3:
        ui_request_quit()

func main() -> void:
    ui_init("examples/godot_ui_project")
    start()
    var root: int = get_root()
    window_set_title(root, "Jadeer UI demo")
    window_set_size(root, 320, 180)
    var box: int = vbox_create()
    add_child(root, box)
    control_set_full_rect(box)
    var button: int = button_create("点我")
    label = label_create("等待点击")
    add_child(box, button)
    add_child(box, label)
    ui_on_pressed(button, on_pressed)
    ui_emit_signal(button, UI_SIGNAL_BUTTON_PRESSED)
    print(get_string(label, "text"))
    ui_run(on_ready, on_process)
    print("ui: subscriptions", ui_subscription_count())
    shutdown()
```

```powershell
jadeer run .\app\main.jde --sema-root .\app
```

```text
Godot Engine v4.8.stable.custom_build.6b1d9928d (2026-12-10 10:22:37 UTC) - https://godotengine.org
OpenGL API 3.3.0 - Build 32.0.101.6733 - Compatibility - Using Device: Intel - Intel(R) RaptorLake-S Mobile Graphics Controller

等待点击
ui: ready
ui: pressed
ui: subscriptions 0
```

前两行是引擎的横幅与渲染器信息（显卡型号随机器变化）。为了让示例不依赖鼠标也能验证，程序在进入 `ui_run` 之前用 `ui_emit_signal` 自己发射了一次“按钮被按下”的信号，事件循环在就绪后把它派发给 `on_pressed`；`on_process` 在第三帧调用 `ui_request_quit()` 结束循环。

- **控件在 `ui_run` 之前创建**。`on_ready` 只适合做“界面已就绪”之后的事，不要把建控件的代码放在里面。
- **回调在 `ui_poll` 返回后同步执行**，没有并发。`on_process` 每帧调用一次；`on_ready` 只调用一次。
- **`ui_run` 返回时自动断开本库登记的全部订阅**，所以 `ui_subscription_count()` 是 0。回调里未捕获的异常会在清理之后原样重新抛出。
- `ui_run` 每个进程只能调用一次；嵌套调用或结束后再调用会抛 `ValueError`。窗口模式下再调用无窗口的 `iteration()` 会抛 `HostBadState`。

用户真实的点击与关闭窗口同样走这几个信号：按钮点击对应 `ui_on_pressed`，窗口的关闭按钮对应 `ui_on_close_requested`。

## 低 CPU 模式（low processor mode）

Godot 的 low processor mode 用来降低应用空闲时的 CPU 唤醒。它是**项目级/OS 级设置**，不是帧率上限：

- `application/run/low_processor_mode=true`：启用低处理器模式
- `application/run/low_processor_mode_sleep_usec`：空闲 sleep 的微秒数，例如 `10000`

### 1. 通过 `project.godot` 配置（推荐）

作为正式配置入口，在项目根目录的 `project.godot` 中写入：

```ini
[application]

run/low_processor_mode=true
run/low_processor_mode_sleep_usec=10000
```

可以用 `jadeer godot init --low-cpu` 生成带这两项的 `project.godot`；不传 `--low-cpu` 时保持默认模板不变：

```powershell
jadeer godot init .\my-game --low-cpu
```

### 2. 通过 `jadeer.godot` 运行时 API 设置

```jadeer
from jadeer.godot import engine_set_low_processor_mode, engine_get_low_processor_mode
from jadeer.godot import engine_get_low_processor_mode_sleep_usec

engine_set_low_processor_mode(true, 10000)
print(engine_get_low_processor_mode())
print(engine_get_low_processor_mode_sleep_usec())
```

接口：

| API | 说明 |
|---|---|
| `engine_set_low_processor_mode(enabled: bool, sleep_usec: int = 10000)` | 设置 `OS.low_processor_usage_mode` 与 `OS.low_processor_usage_mode_sleep_usec`；`sleep_usec` 为负数时抛 `ValueError` |
| `engine_get_low_processor_mode() -> bool` | 读取当前 low processor mode |
| `engine_get_low_processor_mode_sleep_usec() -> int` | 读取当前 sleep 微秒数 |

### 3. low processor mode 与 `max_fps` 的区别

| 设置 | 作用 |
|---|---|
| `engine_set_max_fps(n)` / `Engine.max_fps` | 控制**活跃帧**的最大频率；是帧率上限，不是空闲休眠 |
| `low_processor_mode` | 在不需要重绘/无输入时减少引擎唤醒与重绘，从而降低空闲 CPU |
| `low_processor_mode_sleep_usec` | low processor mode 的 sleep 粒度；只影响低处理器模式 |

两者不是替代关系。持续动画/游戏应使用 `max_fps` 控制帧率；工具类/编辑器类窗口应用可同时开启 low processor mode 降低空闲 CPU。

推荐组合：

```jadeer
from jadeer.godot import engine_set_max_fps, engine_set_low_processor_mode

# 活跃帧率上限
engine_set_max_fps(60)
# 空闲时降低 CPU；10ms sleep 可按应用响应要求调整
engine_set_low_processor_mode(true, 10000)
```

也可以只在 `project.godot` 中配置低处理器模式，再由应用运行时用 `engine_set_max_fps` 调整上限。

### 4. headless（无窗口）不默认开启

- `init(project_path)` 固定使用无窗口模式，不会自动写入或设置 `low_processor_mode`。
- 未在 `project.godot` 或运行时 API 中显式启用时，`engine_get_low_processor_mode()` 保持引擎默认值（通常为 `false`）。
- 无窗口模式下引擎自身已有 `OS::add_frame_delay` 的帧延迟行为；这与应用显式开启 low processor mode 是两回事。
- 自动化测试/基准保持默认即可；如确实需要，也可以显式调用 `engine_set_low_processor_mode`，但会改变帧调度，应单独评估。

## 值类

九个纯数据类，字段全是 `float`，`_init` 的参数顺序与字段顺序一致。

| 类 | 字段 |
|---|---|
| `Vector2` | `x, y` |
| `Vector3` | `x, y, z` |
| `Vector4` | `x, y, z, w` |
| `Color` | `r, g, b, a`（`a` 默认 1.0） |
| `Transform2D` | `xx, xy, yx, yy, ox, oy` |
| `Transform3D` | `xx, xy, xz, yx, yy, yz, zx, zy, zz, ox, oy, oz` |
| `Quat` | `x, y, z, w` |
| `Rect2` | `x, y, w, h` |
| `AABB` | `x, y, z, w, h, d` |

引擎内部的单精度浮点会把写入的值舍入到最近的 `float32`，所以 `10.0`、`0.5` 这类可以精确表示的值可以做 `==` 比较，`0.1` 这类需要容差。

## 生命周期与属性

| 函数 | 说明 |
|---|---|
| `init(project_path: String)` | 无窗口模式启动：初始化引擎并打开工程（固定 headless） |
| `ui_init(project_path: String)` | 窗口模式初始化并打开工程 |
| `start()` | 启动引擎；两种模式都要调用，且在 `init` / `ui_init` 之后 |
| `iteration() -> bool` | 无窗口模式推进一帧；返回 `true` 表示引擎请求退出 |
| `ui_run(on_ready: Callable, on_process: Callable)` | 窗口模式事件循环，直到退出 |
| `ui_request_quit()` | 请求结束 `ui_run` |
| `shutdown()` | 关闭引擎；之后不能再使用任何句柄 |
| `live_handle_count() -> int` | 当前存活的句柄数（节点与 Variant），退出前应为 0 |

一个进程只有一个生命周期：`init → start → … → shutdown`。`shutdown` 之后再调用引擎函数会抛 `HostBadState`。

| 函数 | 说明 |
|---|---|
| `node_create(class_name: String) -> int` | 按类名创建一个尚未挂到树上的节点 |
| `node_destroy(h)` | 释放句柄；对脱离树的 SHIM-OWNED 节点销毁子树，对树内 TREE-OWNED 节点与根只退句柄、不销毁节点 |
| `set_f64` / `get_f64`、`set_i64` / `get_i64`、`set_bool` / `get_bool`、`set_string` / `get_string` | 按名字读写节点的属性，形式是 `(h, prop[, value])` |
| `get_f64(h, prop) -> float` 等 | 读取属性；属性不是该类型时抛宿主异常 `HostError`（例如对 `name` 调用 `get_f64`） |

## 场景树

| 函数 | 说明 |
|---|---|
| `get_root() -> int` | 场景树的根窗口 |
| `node_create_child(class_name, parent) -> int` | 创建节点并挂到 `parent` 下 |
| `add_child(parent, child)` / `remove_child(parent, child)` | 挂接 / 摘下 |
| `get_parent(h) -> int` / `get_node(h, path: String) -> int` | 父节点 / 按路径查找 |
| `is_inside_tree(h) -> bool` / `get_child_count(h) -> int` / `get_child(h, index) -> int` | 树位置与子节点 |
| `queue_free(h)` / `free_node(h)` | 延迟到下一帧释放 / 立即释放整个子树（根节点不允许） |
| `node2d_create() -> int` / `node3d_create() -> int` | `Node2D` / `Node3D` 的快捷创建 |

| 函数 | 说明 |
|---|---|
| `node2d_set_position(h, Vector2)` / `node2d_get_position(h) -> Vector2` | `Node2D` 的位置；`_rotation`（`float`，弧度）、`_scale`（`Vector2`）、`_transform`（`Transform2D`）同理 |
| `node3d_set_position(h, Vector3)` / `node3d_get_position(h) -> Vector3` | `Node3D` 的位置；`_rotation`（`Vector3`）、`_scale`（`Vector3`）、`_transform`（`Transform3D`）同理 |
| `set_modulate(h, Color)` / `get_modulate(h) -> Color` | 颜色调制 |

## 调用引擎方法

高层库提供按参数与返回类型命名的辅助函数，`h` 是对象句柄，`method` 是引擎方法名：

| 形式 | 说明 |
|---|---|
| `call0(h, method)` | 无参数、无返回值 |
| `call0_bool` / `call0_i64` / `call0_f64` / `call0_string` | 无参数，返回 `bool` / `int` / `float` / `String` |
| `call_f64(h, method, arg)`、`call_i64`、`call_bool`、`call_string` | 一个参数，无返回值 |
| `call_f64_f64(h, method, arg) -> float`、`call_i64_i64 -> int`、`call_bool_bool -> bool` | 一个参数，返回同类型 |
| `call_string_bool(h, method, arg: String) -> bool`、`call_string_string -> String` | 一个 `String` 参数 |

方法名或参数类型不对时，适配器抛出 `HostBadArg` / `HostError`。

## 通用 Variant 桥

需要传递上面没有覆盖的类型时，用 Variant 句柄：

| 函数 | 说明 |
|---|---|
| `variant_from_bool` / `variant_from_i64` / `variant_from_f64` / `variant_from_string` | 从标量创建 Variant 句柄 |
| `variant_from_vector2` / `vector3` / `vector4` / `color` / `transform2d` / `transform3d` / `quat` / `rect2` / `aabb` | 从值类创建 |
| `variant_new(kind: int)` / `variant_set_component(vh, index, value)` / `variant_get_component(vh, index) -> float` | 按类型编号创建，并按分量读写 |
| `variant_as_bool` / `variant_as_i64` / `variant_as_f64` / `variant_as_string` | 取出标量 |
| `variant_type_of(vh) -> int` / `variant_clone(vh) -> int` / `variant_destroy(vh)` | 类型编号 / 复制 / 释放 |
| `call_variant(h, method, args: Array[int]) -> int` | 用 Variant 句柄数组调用方法，返回新的 Variant 句柄 |
| `get_property_variant(h, name) -> int` / `set_property_variant(h, name, value)` | 用 Variant 读写属性 |

每次返回 Variant 句柄的调用都产生一个需要你释放的句柄（`variant_destroy`）；传给引擎的句柄只是借用，不会被接管。

## 控件、主题与信号

| 函数 | 说明 |
|---|---|
| `window_set_title(window, title)` / `window_show(window)` / `window_set_size(window, width, height)` | 窗口 |
| `control_create()` / `vbox_create()` / `hbox_create()` / `margin_container_create()` | 容器 |
| `button_create(text)` / `label_create(text)` / `line_edit_create(text)` / `text_edit_create(text)` / `code_edit_create(text)` | 带文字的控件 |
| `control_set_full_rect(control)` | 让控件填满父容器 |
| `control_set_min_size(control, width, height)` | 最小尺寸 |
| `control_get_position(control)` / `control_get_global_position(control)` / `control_get_size(control) -> Vector2` | 几何信息 |
| `theme_new()` / `font_load_dynamic(path)` | 创建主题 / 加载字体文件（失败抛 `HostError`） |
| `control_set_theme(control, theme)` / `control_add_theme_font_override(control, name, font)` | 应用主题与字体 |

创建函数返回的控件还没挂到树上，用 `add_child(parent, h)` 挂接。

| 函数 | 回调 |
|---|---|
| `ui_on_pressed(button, cb)` | 用户点击按钮：`cb()` |
| `ui_on_text_changed(edit, cb)` | `TextEdit` / `CodeEdit` 的文本变化：`cb()` |
| `ui_on_line_edit_changed(edit, cb)` | `LineEdit` 的文本变化：`cb(new_text: String)` |
| `ui_on_close_requested(window, cb)` | 用户请求关闭窗口：`cb()` |
| `ui_on_gui_input(control, cb)` | 控件收到输入事件：`cb(event_payload: int)`（借用的 Variant） |
| `ui_on_signal(target, signal_code, cb)` | 通用形式；`signal_code` 取常量 `UI_SIGNAL_*` |
| `ui_emit_signal(target, signal_code)` / `ui_emit_signal_with(target, signal_code, payload)` | 以编程方式发射信号（后者用于带参数的信号） |
| `ui_disconnect(subscription)` | 取消一个订阅；`ui_on_*` 的返回值就是订阅号 |

带参数的回调收到的 payload 只在回调期间有效，不能保存或销毁它；需要保留其中的对象时用 `object_from_variant(payload)` 取得 Object 句柄，并自己负责 `object_release`。

## Array、Dictionary、Object 与 Resource

| 函数 | 说明 |
|---|---|
| `array_new() -> int` / `array_size(vh)` / `array_get(vh, index) -> int` / `array_set(vh, index, value)` / `array_push(vh, value) -> int` | 引擎 `Array`（句柄是 Variant）；`array_get` 返回需要释放的新句柄 |
| `dict_new()` / `dict_size(vh)` / `dict_get(vh, key) -> int` / `dict_set(vh, key, value)` / `dict_has(vh, key) -> bool` | 引擎 `Dictionary`，键是 `String` |
| `object_from_variant(variant) -> int` / `object_to_variant(object) -> int` / `object_release(object)` | Object 句柄与 Variant 互转；RefCounted 对象句柄持有一个强引用；Node 句柄按 TREE-OWNED / SHIM-OWNED 语义释放 |
| `resource_new(class_name) -> int` | 创建资源（如 `"Theme"`、`"FontFile"`） |

缺键、越界与类型不符分别抛 `HostBadArg` 与 `HostError`。

## 常量

可以直接从 `jadeer.godot` 导入：

- 事件：`UI_EVENT_READY`（1）、`UI_EVENT_FRAME`（2）、`UI_EVENT_SIGNAL`（3）、`UI_EVENT_QUIT`（4）、`UI_EVENT_INPUT`（5）、`UI_EVENT_CALLBACK`（6，0.5.0 自定义 Callable 回调）。
- 信号：M4.5 的 `UI_SIGNAL_BUTTON_PRESSED`（1）、`UI_SIGNAL_TEXT_CHANGED`（2）、`UI_SIGNAL_LINE_EDIT_TEXT_CHANGED`（3）、`UI_SIGNAL_WINDOW_CLOSE_REQUESTED`（4）、`UI_SIGNAL_GUI_INPUT`（5）；M5 追加 `UI_SIGNAL_TOGGLED`（6）到 `UI_SIGNAL_SPLIT_DRAG_ENDED`（33）共 28 个新信号（含 Tree/ItemList/Tab/Popup/OptionButton/FileDialog/Scroll/RichText/Split 等）。
- `UI_OP_*`：既有 22 个底层操作码保持不变；M5 追加 `UI_OP_SINGLETON_GET`（44）、`UI_OP_BORROWED_OBJECT_FROM_VARIANT`（45）、`UI_OP_INPUT_GET_VECTOR`（100），只在直接使用 `std.godot.ui_op` 时需要。

## M5：更多 UI 节点、Theme、Input 与 transform/offset

M5 在 M4.5 之上是 **additive** 扩展：v0 / Phase 1 / M4.5 的签名保持不变；M5 本身**不增加 manifest 函数或导出**（当时仍为 0.4.0 / 62 函数 / 54 exports），新能力通过既有 `ui_poll` / `ui_op` 与通用 object 调用实现。0.5.0（Batch 1）之后 manifest 为 **0.5.0 / 82 函数 / 74 exports**（旧 62 个函数签名不变，新增 20 个）。本库不包含任何 IDE 应用。

### 更多 UI 节点

M5 新增 22 个节点创建 helper（返回 detached、SHIM-OWNED 句柄，需 `add_child` 挂树），以及 1 个纹理资源 helper：

| 分组 | 函数 |
|---|---|
| 列表/树 | `tree_create()`、`item_list_create()`、`tab_container_create()`、`scroll_container_create()` |
| 对话框/菜单 | `file_dialog_create()`、`popup_menu_create()`、`option_button_create()`、`menu_bar_create()`、`menu_button_create(text)` |
| 选择/输入 | `check_box_create(text)`、`check_button_create(text)`、`spin_box_create()` |
| 显示 | `progress_bar_create()`、`rich_text_label_create(text)`、`texture_rect_create()`、`color_rect_create()`、`h_separator_create()`、`v_separator_create()` |
| 容器 | `h_split_container_create()`、`v_split_container_create()`、`panel_create()`、`panel_container_create()` |
| 资源 | `placeholder_texture_create(width, height)` |

常用节点操作 helper（完整签名见扩展目录下的 `lib/README.md`）：

```text
tree_create_item / tree_create_root / tree_get_root / tree_clear
tree_item_set_text / tree_item_get_text / tree_item_set_checked
tree_set_selected / tree_get_selected
item_list_add_item / item_list_get_item_count / item_list_get_item_text / item_list_select
tab_container_add_page / tab_container_get_tab_count / tab_container_set_current_tab
popup_menu_add_item / popup_menu_get_item_id / popup_menu_get_item_text
option_button_add_item / option_button_select / option_button_get_selected
progress_bar_set_value / progress_bar_get_value
rich_text_label_append_text / rich_text_label_get_parsed_text / rich_text_label_clear
split_container_get_split_offset / split_container_set_split_offset
spin_box_set_value / spin_box_get_value
texture_rect_set_texture / texture_rect_get_texture
color_rect_set_color / color_rect_get_color
menu_bar_get_menu_count / menu_bar_get_menu_title
```

新增的 28 个信号（6..33）可用通用 `ui_on_signal(target, code, cb)` 或对应的 typed helper（如 `ui_on_toggled`、`ui_on_tab_changed`、`ui_on_tree_item_selected`、`ui_on_item_list_selected`、`ui_on_value_changed`、`ui_on_file_selected`、`ui_on_split_dragged` 等）注册；`ui_run` 的 `on_process`/回调中事件按 `INPUT → SIGNAL → FRAME` 顺序执行。

### Theme

Theme 相关 API 覆盖六类 item：`color`、`constant`、`font`、`font_size`、`stylebox`、`icon`。每个类别提供 `theme_set_*` / `theme_get_*` / `theme_has_*` / `theme_clear_*`。

- defaults：`theme_get/set_default_font`、`theme_get/set_default_font_size`、`theme_get/set_default_base_scale`；`theme_clear(theme)` 清空六类 item 并复位 defaults。
- `StyleBoxFlat`：`stylebox_flat_new()` 及 `bg_color`、`border_color`、`corner_radius`、`border_width`、`content_margin` 常用属性。
- 字体：`font_load_dynamic(path)`（失败时释放字体句柄并抛 `HostError`，消息含 `load_dynamic_font`）。
- 主题来源：`theme_db_get_default_theme()`、`theme_db_get_project_theme()`（无项目主题返回 `0`）。
- 应用与覆盖：`control_set_theme` / `control_get_theme`；`control_add/remove/has_theme_*_override`；`control_get_theme_*(control, name, theme_type)`。
- 资源保存/加载：`theme_save(theme, path)` 与 `theme_load(path)` 支持**绝对路径 `.tres`** 的 Theme round-trip；这不是通用资源加载 API。

常用 helper 分组：

```text
theme_set/get/has/clear_{color,constant,font,font_size,stylebox,icon}
theme_set/get_default_{font,font_size,base_scale}
theme_clear
stylebox_flat_new / stylebox_flat_set/get_bg_color / border_color
stylebox_flat_set_corner_radius_all / border_width_all / content_margin_all
font_load_dynamic
theme_db_get_default_theme / theme_db_get_project_theme
control_get_theme / control_add/remove/has_theme_*_override
control_get_theme_{color,constant,font,font_size,stylebox,icon}
theme_save / theme_load
```

### Input System

Input System 是本阶段最高优先能力。它提供五类 InputEvent、Input singleton 轮询、InputMap、焦点、Shortcut 与剪贴板 API。

| 类别 | 主要 API |
|---|---|
| InputEvent 构造 | `input_event_key_new`、`input_event_mouse_button_new`、`input_event_mouse_motion_new`、`input_event_joypad_button_new`、`input_event_joypad_motion_new` |
| InputEvent 读取 | `input_event_get_class`、`input_event_get_{bool,i64,f64,string,vector2}`、`input_event_get_modifiers_mask`、`input_event_is_pressed/is_echo`；Key 的 `input_event_keycode/physical_keycode/key_label/unicode` 与 `input_event_ctrl/shift/alt/meta_pressed`；Mouse 的 `button_index/position/global_position/relative/velocity/double_click/button_mask`；Joypad 的 `button_index/pressure/axis/axis_value` |
| Input 轮询 | `input_action_pressed/just_pressed/just_released(action, exact_match=false)`、`input_action_strength/raw_strength`、`input_axis`、`input_vector`、`input_mouse_button_pressed/mask`、`input_key_pressed`、`input_physical_key_pressed`、`input_connected_joypads`、`input_joy_button_pressed`、`input_joy_axis`、`input_joy_name` |
| 合成/事件泵 | `input_parse_event(event)`、`input_action_press(action, strength=1.0)`、`input_action_release(action)`、`input_flush_buffered_events()` |
| InputMap | `input_map_add_action/erase_action/has_action`、`input_map_action_add_event/erase_event/erase_events/has_event/get_events`、`input_map_action_get/set_deadzone`、`input_map_get_actions`、`input_map_load_from_project_settings` |
| 焦点/快捷键/剪贴板 | `control_grab_focus/release_focus/has_focus`、`control_set/get_focus_mode`、`shortcut_new/add_event/event_count/matches`、`button_set/get_shortcut`、`clipboard_set/get` |
| 输入事件回调 | `ui_on_input(cb) -> int`、`ui_off_input(id)`、`ui_input_handler_count()`；`cb(event_handle: int)` 收到借用的 InputEvent Object 句柄 |

在 `ui_run` 中，引擎窗口输入会以 `UI_EVENT_INPUT`（5）事件进入 `ui_on_input` handler，顺序为 `INPUT → SIGNAL → FRAME`；内部 `window_input` relay 不会消费事件、不会抢占焦点，也不计入 `ui_subscription_count()`。真实窗口 smoke 已验证中文 Unicode、虚拟键、鼠标、CheckBox、Ctrl+S Shortcut、Clipboard 与合成手柄。

**关于 `just_pressed` / `just_released`：**

Godot 原生 `Input.is_action_just_pressed` / `is_action_just_released` 只在原生 `_process` 迭代内为 true；`ui_run` 的 `on_process` 在 `jadeer-vm` 的轮询返回后执行，恰好已越过这一帧。因此高层库采用纯 Jadeer 的 **一帧边沿检测**：

- `input_action_just_pressed` / `input_action_just_released` 只在 `ui_run` 的 `on_process` 回调（含同步子函数）中有效；
- 在 `on_ready`、`INPUT`/`SIGNAL`/`gui_input` 回调、`ui_run` 之前或之后调用恒返回 `false`；
- 每帧首次查询采样 `input_action_pressed`，随后同帧重复调用返回已保存的结果；下一 `on_process` 帧才重新采样；
- 未查询的帧不会后台采样；用户应每帧在 `on_process` 中查询；
- 底层 raw `Input.is_action_just_*` 的引擎语义不变；高层不伪造 raw 事件。

### UI transform / offset

高层 API 同时覆盖 Control 布局 offset 与 4.8 的 UI transform / `offset_transform_*`：

```text
offsets:
  control_set/get_offset(control, side, value)       # side 0..3
  control_set_offsets(control, left, top, right, bottom)
  control_get/set_offset_{left,top,right,bottom}
geometry:
  control_set/get_position
  control_set/get_global_position
  control_set/get_size
  control_get/set_custom_minimum_size
  control_set_min_size
transform:
  control_get/set_rotation
  control_get/set_rotation_degrees
  control_get/set_scale
  control_get/set_pivot_offset
  control_get/set_pivot_offset_ratio
  control_get_combined_pivot_offset
  control_get_transform
  control_get_global_transform
4.8 offset_transform:
  control_get/set_offset_transform_{enabled,position,position_ratio,
    rotation,scale,pivot,pivot_ratio,visual_only}
```

语义要点：

- Control 的 `offset_left/top/right/bottom` 与 `position` / `size` / `global_position` 会互相影响；放在 Container 中时布局排序会覆盖直接设置的 offset/几何值。
- `control_get_transform()` / `control_get_global_transform()` 返回六分量 `Transform2D`；Control **没有** `transform` 属性，也**没有** `control_set_transform`。
- `offset_transform_*` 是 4.8 新增的 8 个属性：
  - `visual_only=true`：offset transform 只进入视觉/命中画布，不进入 `get_transform()`；
  - `visual_only=false`：进入 `get_transform()`，命中随视觉变换；
  - `enabled=false`、`position_ratio` / `pivot_ratio` 等按引擎规则与控件尺寸联动。
- 子节点继承、`clip_contents`、容器布局稳定性与鼠标命中等均由 4.8 实测验证。

**限制：** 不做 IDE 应用；不提供 `control_set_transform`；不提供 `await signal`/`await frame`、通用资源加载器、完整 Godot API、多线程或跨平台。

## 低层 `std.godot`

高层库的每个函数都是对 `std.godot` 中一个函数的薄包装。只有写新绑定或调试时才需要直接导入它，例如 `from std.godot import node_create, node_set_property_string`。低层函数用类型编号区分属性：`node_create(class_name, parent)`、`node_set_property_f64(h, prop, value)`、`node_get_property_string(h, prop)`；通用调用是 `object_call_method0..4`（参数是 Variant 句柄）、`object_call_method_args`（ARRAY Variant 实参数组，最多 16 个）与 `object_call0` / `object_call_f64` 等类型化版本。完整列表见扩展目录下 `jadeer-extension.json` 的 `functions`。

## 0.5.0（Batch 1）：类型、数组与回调

0.5.0 保持既有函数签名不变（manifest 函数数由 62 增至 82；旧 62 个函数索引/签名不变，新增 20 个函数），在高层库补上应用开发最常用的 Variant 类型与调用能力；本轮**不**改变信号编号。

| 能力 | 高层 API |
|---|---|
| StringName / NodePath | `variant_from_string_name` / `variant_as_string_name`、`variant_from_node_path` / `variant_as_node_path`；属性侧 `object_get_string_name` / `object_set_string_name` |
| 9 种 `Packed*Array`（Byte/Int32/Int64/Float32/Float64/String/Vector2/Vector3/Color） | `variant_packed_new`、`variant_packed_from_array`、`variant_packed_size`、`variant_packed_get`/`set`、`variant_packed_append`、`variant_packed_resize`、`variant_packed_to_array`，以及 `variant_array_from_strings`、`variant_array_from_ints`、`packed_string_array_from_strings`、`packed_int32_array_from_ints` |
| Basis / Projection / RID | `Basis`、`Projection` 值类与 `variant_from_basis`/`as_basis`、`variant_from_projection`/`as_projection`、`variant_is_rid`；RID 只作为 Variant 传递与判型 |
| Callable（自定义回调） | `callback_register(fn)` / `callback_unregister(id)`、`callback_new(fn) -> int`（直接返回 Callable Variant）、`variant_from_callable_id(id)`、`variant_from_callable(cb_id)`；回调是 fire-and-forget（引擎始终观察到 `Nil`，返回值被忽略），最多 8 个参数；`callback_unregister` 后迟到的 CALLBACK 事件被静默忽略（payload 照常释放），已开始执行的回调不可取消 |
| Signal（只读识别） | `variant_signal_name(vh) -> String`、`variant_signal_object(vh) -> int`；Signal 不能从零构造，`variant_type_of` 返回 `VK_SIGNAL` |
| 可变参数调用 | `call_variant(h, method, args) -> int` 支持 0..16 个实参：0..4 走既有固定参数包装，5..16 走 `object_call_method_args`；超过 16 抛 `ValueError`（不静默截断）。底层 `object_call_method_args` 同样最多 16 个参数，17 个起返回 `HostBadArg` |
| Node ↔ Object 句柄 | `node_from_variant(vh)`（= `object_from_variant`）、`borrowed_node_from_variant(vh)`（= `borrowed_object_from_variant`）仍返回 **Object 命名空间**句柄：树内 Node 为 TREE-OWNED，脱离树 Node 为 SHIM-OWNED。`object_release` 与 `node_destroy` 对 TREE 只退句柄、对 SHIM 销毁子树；`node_free` 对所有这类句柄都立即销毁子树（TREE 节点也会从树中摘除）并退役子树内两套命名空间句柄；`node_queue_free` 入引擎删除队列，下一轮 `iteration()` / `ui_poll` 后两命名空间句柄一起失效；其它 `jg_node_*` API 仍只接受 Node 命名空间句柄 |
| 属性转换与类型化读写 | `set_property_variant_convert(h, prop, vh)` 支持 STRING↔STRING_NAME、NODE_PATH↔STRING/STRING_NAME、INT↔FLOAT（无损：INT→FLOAT 仅 `|i|≤2^53`，FLOAT→INT 仅有限整数值）、Vector2↔Vector2i / Vector3↔Vector3i / Vector4↔Vector4i / Rect2↔Rect2i；其余返回 `TYPE_MISMATCH`（`HostError`）。`object_get_*` / `object_set_*` 覆盖 bool/int/float/String/StringName/Vector2/3/4/Color/Rect2/Transform2D/3D/Quat/AABB |
| 变体键 Dictionary | `dict_get_variant`、`dict_set_variant`、`dict_has_variant` 接受任意 Variant 键（StringName、int、Object 等），不再限于 `String` |
| 扩展 singleton 与引擎设置 | `engine_set/get_max_fps`、`engine_set/get_time_scale`、`engine_set_low_processor_mode`、`engine_get_low_processor_mode`、`engine_get_low_processor_mode_sleep_usec`、`os_get_name`、`project_setting_*`（含 `has`/按类型读写）等 |
| 未知方法/参数校验 | 默认开启：类型化方法调用与 `object_call_method*`（含 `object_call_method_args`、`call_variant`）按引擎元数据校验参数个数与 Variant 类型。参数个数错配 → `HostBadArg`，类型不匹配 → `HostError`（消息带方法名与实参下标）；`JADEER_GODOT_STRICT_ARGS=0`（或 `off`）在进程首次校验前设置可关闭（之后缓存）；C 诊断导出 `jg_diag_validation_stats` 可读 memo/元数据缓存计数（不在 manifest，manifest 仍 82） |

### Callable 回调与 Signal（0.5.0）

`callback_register(fn)` 把 Jadeer `Callable` 注册成正整数 id；`variant_from_callable_id(id)` 取得可交给引擎的 owned Callable Variant（用完 `variant_destroy`）。把真实信号连到自定义 Callable 的最小写法：

```jadeer title="app/callback.jde"
from jadeer.godot import callback_register, callback_unregister
from jadeer.godot import variant_from_string_name, variant_from_callable_id
from jadeer.godot import call_variant, variant_destroy
from jadeer.godot import array_size, array_get, variant_as_i64

func on_pressed(args_vh: int) -> void:
    # args_vh 是借用的 ARRAY Variant；引擎实参最多 8 个
    if array_size(args_vh) == 0:
        print("pressed")
        return
    var a0: int = array_get(args_vh, 0)
    try:
        print("pressed: ", variant_as_i64(a0))
    finally:
        variant_destroy(a0)

func wire(button: int) -> int:
    var id: int = callback_register(on_pressed)
    var sn: int = variant_from_string_name("pressed")
    var cv: int = variant_from_callable_id(id)
    try:
        var rv: int = call_variant(button, "connect", [sn, cv])
        if rv != 0:
            variant_destroy(rv)
    finally:
        variant_destroy(cv)
        variant_destroy(sn)
    return id
```

- `ui_run` 收到 `UI_EVENT_CALLBACK`（6）时，把引擎传入的实参复制成一个 ARRAY Variant，并以单个 `args_vh: int`（借用的 Variant 句柄）调用注册的回调。用 `array_size` / `array_get` 读取；`array_get` 返回的 owned Variant 由调用者 `variant_destroy`。不要保存或销毁 `args_vh` 本身。
- 回调是 fire-and-forget：返回值被忽略，引擎侧始终观察到 `Nil`；最多 8 个引擎实参；事件队列上限 4096，溢出是 sticky fault。
- `callback_unregister(id)` 之后该回调不再执行；若引擎仍持有已连接的 Callable，迟到的 CALLBACK 事件被静默忽略（payload 仍释放、`ui_run` 不抛错）。已开始执行的回调不可取消。
- `callback_new(fn)` 是 `callback_register` + `variant_from_callable_id` 的便捷组合，失败时回滚注册；它返回的 Callable Variant 同样由调用者释放。
- Signal 不能从零构造：用 `variant_signal_name(vh)` / `variant_signal_object(vh)` 读取从引擎得到的 Signal Variant（例如 `Object.get_signal_connection_list()` 返回字典里的 `signal`）。`variant_signal_object` 返回的 Variant 句柄由调用者释放。

### 生成的类型化绑定（`jadeer.godot_app_bindings`）

`extensions/jadeer-godot/tools/gen_godot_bindings.py` 从 Godot 4.8-stable 的类文档 XML（与适配器同一 pin `6b1d9928…`）生成 `jadeer/godot_app_bindings.jde`：38 个常用应用类各有一个 `<Class>Bindings` 类，带 `ENGINE_CLASS`、`SIGNAL_*` 名字常量、`get_<prop>`/`set_<prop>` 属性访问器与静态方法包装。所有包装的第一个参数都是目标句柄 `h: int`：

```jadeer title="app/bindings.jde"
from jadeer.godot import init, start, shutdown, node_create, node_destroy
from jadeer.godot_app_bindings import ButtonBindings, ControlBindings, BaseButtonBindings

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var b: int = node_create("Button")
    ButtonBindings.set_text(b, "OK")
    BaseButtonBindings.set_disabled(b, true)
    ControlBindings.set_theme_type_variation(b, "PrimaryButton")
    print(ButtonBindings.get_text(b), BaseButtonBindings.get_disabled(b))
    node_destroy(b)
    shutdown()
```

使用时注意：

- 继承成员**不会**复制到子类绑定里（例如 `Button` 的 `disabled` 在 `BaseButtonBindings`，`visible` 在 `CanvasItemBindings`），对同一个句柄调用定义该成员的类即可。
- 只包装标量、`String`/`StringName`/`NodePath`、向量/颜色/矩形/变换/`Quat`/`AABB` 这些能按值传递的类型；Object/Resource 引用、容器、`Packed*` 与 `*i` 整数向量类型在 Batch 1 里不包装，用 `call_variant` 或低层接口。
- 方法包装目前要求写出全部参数（可选参数不提供默认值），参数超过 8 个的方法不生成。
- 生成是确定性的：输入是仓库内 pin 的 38 个 doc XML（`extensions/jadeer-godot/tools/godot_doc_classes/`）与 `godot_doc_classes.sha256` 清单；`python extensions/jadeer-godot/tools/gen_godot_bindings.py --check` 每次校验清单并逐字节比对生成结果，`sys/run-tests.ps1` 的第一道门禁也会跑它。

### 从 0.4.x 升级到 0.5.0

- 无破坏性 ABI/签名变更：旧 62 个 `std.godot` 函数索引与签名、33 个信号 code 与既有 opcode 不变；0.5.0 只在末尾追加 20 个函数（manifest 82 函数）。
- 类型化方法调用与 `object_call_method*` / `call_variant` 现在默认按引擎元数据校验参数个数与 Variant 类型（E-06 补偿）。过去依赖引擎宽松行为、少传/多传参数或传错类型的代码会得到 `HostBadArg` / `HostError`；补齐参数或修正 Variant 类型即可，临时兼容可设 `JADEER_GODOT_STRICT_ARGS=0`（须在进程首次校验前设置）。
- `call_variant` 原先只支持 0..4 个实参，0.5.0 扩到 0..16；仍最多 16（超过抛 `ValueError`，底层 `object_call_method_args` 17 个起 `HostBadArg`）。
- Node 句柄：`object_from_variant` / `borrowed_object_from_variant` 的语义不变（仍返回 Object 命名空间句柄）；`node_destroy` / `node_free` / `node_queue_free` 现在也接受这类句柄，旧的 `object_release` 用法继续可用。
- `set_property_variant` 的严格同类型行为不变；需要 STRING↔STRING_NAME、NODE_PATH、无损 INT↔FLOAT 或 int/float 向量转换时改用 `set_property_variant_convert`（INT→FLOAT 仅 `|i|≤2^53`，超界 `TYPE_MISMATCH`）。
- `jadeer run` 自 0.5.0 起默认 `--max-steps unlimited`（显式 `--max-steps <n|unlimited>` 可覆盖）；`jadeer-vm` 直接调用仍默认 10,000,000 步。

## 错误与限制

- 引擎与适配器的失败抛出**宿主异常**，消息以 `std.godot.<函数>:` 开头，**可以用 `try` / `except` 捕获**。可以按具体类型捕获 `HostBadArg`（参数个数错误、坏/过期句柄、找不到方法/资源）、`HostBadState`（生命周期或引擎状态不对）、`HostError`（引擎调用失败/类型不匹配，如属性或参数 Variant 类型不符）；适配器的 `JExtStatus` 只映射到这三类。也可以只写 `except HostError` 兜底。例如：

  ```jadeer
  try:
      var v: float = get_f64(label, "text")   # text 是 String，不是 float
  except HostError as e:
      print("caught: " + e.message)
  ```

  在 `shutdown` 之后再 `start()` 抛 `HostBadState`；对已释放或过期的句柄调用任何函数抛 `HostBadArg`。异常只终止当前调用栈，不会让 VM 或引擎状态损坏；捕获后可继续使用其他有效句柄。
- 高层库自己会抛出**可以捕获**的语言异常：`ValueError`（未知的信号编号、重复调用 `ui_run`、`call_variant` 超过 16 个参数等）与 `TypeError`（值类取值器拿到的 Variant 类型不对，例如对根窗口调用 `node2d_get_position`，或生成的绑定解码到意外的 Variant kind）。这两类语言异常与上面的宿主异常在同一条 `try` 里都能捕获。
- 句柄不归垃圾回收管理：丢失句柄变量不会释放原生资源。每次 `node_destroy` / `variant_destroy` / `object_release` 都要自己写。
- 目前使用 Windows x64 + **LibGodot 4.8-stable**（tag `4.8-stable`，commit `6b1d9928…`）；窗口模式使用 OpenGL 3（`gl_compatibility`）。`jadeer-godot` 构建需要应用仓库内的 4.8 Windows cleanup patch，窗口测试工程带 `accessibility_support=2` 作为防御配置。
- 没有 `await signal` 或 `await frame`：信号回调只在 `ui_run` 的轮询里执行，不能与事件循环组合。
- 自定义 Callable 回调是 fire-and-forget：引擎调用它时始终得到 `Nil`（没有协程等待，返回值被忽略），最多 8 个参数；`callback_unregister` 只移 Jadeer 注册表，引擎仍持有已连接 Callable 时迟到的 CALLBACK 事件被安全忽略（payload 仍释放），已开始执行的回调不可取消；事件队列满（4096）或超过 8 个参数是 sticky fault。Signal 不能从零构造（GDExtension 无构造入口），只能从 `Object.get_signal_connection_list()` 等引擎返回值识别类型并读取 `variant_signal_name` / `variant_signal_object`。
- 窗口模式在 `jg_init` 里调用 `DisableProcessWindowsGhosting()`：Godot 官方入口 `widechar_main()` 本来会调用它，但 LibGodot 嵌入路径不走该入口；不调用时，失焦几秒后 Windows 会把窗口替换成“（未响应）”幽灵窗口并吞掉点回来的点击。若使用旧版 `jadeer-godot-sys.dll` 出现该现象，重新构建适配器即可。
- 窗口模式的鼠标光标由适配器接管：Godot 4.8 的窗口类注册时 `hCursor = nullptr`，且 `cursor_set_shape()` 只在形状变化时调用 `SetCursor`（通过宿主 `HINSTANCE` 加载系统光标在 LibGodot 下还会失败置空）。适配器在 `jg_start` 里给 `Engine` 窗口类安装默认箭头光标、子类化窗口过程按引擎当前 `mouse_get_mode` / `cursor_get_shape` 设置光标，并在每帧迭代后把被引擎置空的可见光标补回来。旧版适配器可能表现为“鼠标移进客户区看不见光标”。
- 没有完整的 Godot API、通用资源加载器、多线程或 IDE 应用。Batch 1 的生成绑定只覆盖 38 个常用应用类且不含 Object/Resource 引用与容器参数；其余类与签名、Resource 加载器、完整信号 await、多线程等留待后续版本。
- 类型化方法调用与 `object_call_method*` / `call_variant` 都会按引擎元数据校验参数；若旧代码故意用少参/多参调用（依赖引擎默认参数），会得到 `HostBadArg`。可补齐参数，或设置 `JADEER_GODOT_STRICT_ARGS=0`（或 `off`）在进程首次校验前关闭校验。类型不匹配（例如给 OBJECT 参数传 STRING，或容器/Object 不同类型）得到 `HostError`（`TYPE_MISMATCH`）；INT↔FLOAT、STRING↔STRING_NAME、NODE_PATH↔STRING/STRING_NAME 与 OBJECT 参数接受 `NIL` 是保留的兼容转换。校验基于引擎 `get_method_list()` 元数据：取不到元数据或方法不在表中时回退到引擎旧行为；strict 开关在进程内首次校验时锁存，运行中改环境变量不生效。
- E-07：直接破坏性方法 `free` / `queue_free` 进入统一门户；`call` / `call_deferred` / `callv` / `propagate_call` 等间接分派会在适配器门户中扫描方法名参数里的破坏性名字（String / StringName / Variant Array，**任意长度**、含嵌套数组），并保护根对象。扫描是 fail-closed 的：每次调用最多扫描 4096 个数组元素、嵌套最多 6 层，超过预算或深度时**整次调用被拒**（`UNSUPPORTED`），不会因数组过大或过深而放行。运行时动态拼接的方法名不在扫描范围，排队后的二次分派仍有残余。

相关页面：[教程：用 jadeer.godot 写一个 TXT 编辑器](/docs/godot-txt-editor/)、[示例：设置中心](/docs/godot-settings-center/)、[示例：ECS 弹跳粒子池](/docs/tutorial-ecs/)、[jadeer godot CLI](/docs/godot-cli/)、[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[类与继承](/docs/classes/)、[路线图与限制](/docs/roadmap/)。
