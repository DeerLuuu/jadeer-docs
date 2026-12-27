---
title: jadeer.godot：接入 Godot
description: 可选的 Jadeer × LibGodot 接入：安装 jadeer-godot 扩展与高层库 jadeer.godot，用句柄操作场景树、属性、方法调用与 Variant；窗口模式下用 ui_run、控件与信号搭建界面。完整 API 表与实测示例。
section: 工程与参考
order: 9
updated: 2026-12-27
---

`jadeer.godot` 让 Jadeer 程序驱动 [Godot](https://godotengine.org/) 引擎：创建节点、读写属性、调用引擎方法、响应控件信号。它由两部分组成：

- **原生扩展 `jadeer-godot`**（适配器 `jadeer-godot-sys.dll`）：把 LibGodot 的 C 接口暴露成模块 `std.godot` 下的 62 个函数。需要 LibGodot 4.6 与 Visual Studio 2022，目前只在 Windows x64 上验证。
- **高层库 `jadeer.godot`**：一个纯 Jadeer 文件 `jadeer/godot.jde`，把 `std.godot` 的句柄包装成值类、树操作、类型化方法调用和 UI 辅助函数。它不含任何 native 代码，本身也不是扩展——只是一个普通项目模块。

:::warning 可选组件
两者都不在核心里，`jadeer.exe`、`jadeer-vm.exe` 与标准库不依赖它们。没有安装扩展时，任何导入 `std.godot` 或 `jadeer.godot` 的程序都会在编译期得到 `MissingExtension`。扩展的发现规则见[扩展与可选库](/docs/extensions/)。
:::

## 安装

1. **取得仓库**：扩展与高层库都在 Jadeer 仓库的 `extensions/jadeer-godot/` 下；独立仓库是 [DeerLuuu/jadeer-godot](https://github.com/DeerLuuu/jadeer-godot)。
2. **构建适配器**（需要 VS 2022 与一份按 `disable_path_overrides=no` 构建的 LibGodot 4.6-stable）：

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File extensions\jadeer-godot\sys\build.ps1
   ```

   产物是 `extensions/jadeer-godot/sys/build/jadeer-godot-sys.dll`；清单 `extensions/jadeer-godot/jadeer-extension.json` 把它登记为模块 `std.godot`。
3. **让运行时找到扩展**：从 Jadeer 仓库根运行 `jadeer run`（它会查找当前目录下的 `extensions/`），或者设置 `JADEER_EXTENSION_PATH` 指向仓库的 `extensions` 目录。
4. **把高层库放进项目**：把 `extensions/jadeer-godot/lib/jadeer/` 复制到项目的源码根下，使它成为 `<源码根>/jadeer/godot.jde`，然后用 `from jadeer.godot import ...` 导入。

仓库自带的测试工程可以直接用来试跑：`examples/godot_headless_project`（无窗口）与 `examples/godot_ui_project`（带窗口）。下面所有示例都从仓库根运行，因此工程路径写成相对仓库根的形式。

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
Godot Engine v4.6.stable.custom_build.89cea1439 (2026-01-25 12:41:41 UTC) - https://godotengine.org

10.0 20.0
true
0
```

第一行是引擎启动时打印的版本横幅（后面跟一个空行），之后才是程序自己的输出。测试工程没有脚本缓存，引擎还会在标准错误里打印一条 `Could not load global script cache`，可以忽略。

这段程序体现了高层库的基本模型：

- **一切都是句柄**。节点、Variant、Object 都是普通的 `int`；`get_root()`、`node2d_create()` 返回句柄，`add_child`、`set_string` 等接收句柄。
- **值类只是数据**。`Vector2`、`Color`、`Transform3D` 等是纯 Jadeer 类，字段全是 `float`；传给引擎时按值复制，取回时得到新的实例。使用时记得把类名一起导入；它们是类实例，不能直接 `print`，要打印具体的字段。
- **名字会被缓存**。`get_node(root, "Player")` 返回的句柄与 `n` 相等：同一个引擎对象对应同一个句柄。
- **句柄要显式释放**。Jadeer 的垃圾回收不跟踪 Godot 对象。`node_destroy(n)` 销毁节点并释放句柄；根节点的 `node_destroy(root)` 只释放句柄，引擎的根仍然存在。退出前用 `live_handle_count()` 确认它是 0，再 `shutdown()`。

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
Godot Engine v4.6.stable.custom_build.89cea1439 (2026-01-25 12:41:41 UTC) - https://godotengine.org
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
| `node_destroy(h)` | 销毁节点并释放句柄；对根节点只释放句柄 |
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
| `object_from_variant(variant) -> int` / `object_to_variant(object) -> int` / `object_release(object)` | Object 句柄与 Variant 互转；每个 Object 句柄持有一个强引用 |
| `resource_new(class_name) -> int` | 创建资源（如 `"Theme"`、`"FontFile"`） |

缺键、越界与类型不符分别抛 `HostBadArg` 与 `HostError`。

## 常量

可以直接从 `jadeer.godot` 导入：

- 事件：`UI_EVENT_READY`（1）、`UI_EVENT_FRAME`（2）、`UI_EVENT_SIGNAL`（3）、`UI_EVENT_QUIT`（4）。
- 信号：`UI_SIGNAL_BUTTON_PRESSED`（1）、`UI_SIGNAL_TEXT_CHANGED`（2）、`UI_SIGNAL_LINE_EDIT_TEXT_CHANGED`（3）、`UI_SIGNAL_WINDOW_CLOSE_REQUESTED`（4）、`UI_SIGNAL_GUI_INPUT`（5）。
- `UI_OP_*`：22 个底层操作码，只在直接使用 `std.godot.ui_op` 时需要。

## 低层 `std.godot`

高层库的每个函数都是对 `std.godot` 中一个函数的薄包装。只有写新绑定或调试时才需要直接导入它，例如 `from std.godot import node_create, node_set_property_string`。低层函数用类型编号区分属性：`node_create(class_name, parent)`、`node_set_property_f64(h, prop, value)`、`node_get_property_string(h, prop)`；通用调用是 `object_call_method0..4`（参数是 Variant 句柄）与 `object_call0` / `object_call_f64` 等类型化版本。完整列表见扩展目录下 `jadeer-extension.json` 的 `functions`。

## 错误与限制

- 引擎与适配器的失败抛出宿主异常 `HostBadArg`、`HostBadState`、`HostIO`、`HostError` 等，消息以 `std.godot.<函数>:` 开头，不能用 `except` 捕获。例如对字符串属性调用 `get_f64` 得到 `HostError`，在 `shutdown` 之后再 `start()` 得到 `HostBadState`。
- 高层库自己会抛出**可以捕获**的语言异常：`ValueError`（未知的信号编号、重复调用 `ui_run` 等）与 `TypeError`（值类取值器拿到的 Variant 类型不对，例如对根窗口调用 `node2d_get_position`）。
- 句柄不归垃圾回收管理：丢失句柄变量不会释放原生资源。每次 `node_destroy` / `variant_destroy` / `object_release` 都要自己写。
- 目前只有 Windows x64 与 LibGodot 4.6-stable 一个组合经过验证；窗口模式使用 OpenGL 3（`gl_compatibility`）。
- 没有 `await signal` 或 `await frame`：信号回调只在 `ui_run` 的轮询里执行，不能与事件循环组合。
- 没有完整的 Godot API、资源加载器、多线程或 Packed 数组的高级封装；Packed*/NodePath 等只能作为 Variant 的 `type_of` / `clone` / `destroy` 对象。

相关页面：[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[类与继承](/docs/classes/)、[路线图与限制](/docs/roadmap/)。
