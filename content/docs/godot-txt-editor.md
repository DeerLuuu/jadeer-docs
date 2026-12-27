---
title: 示例教程：用 jadeer.godot 写一个 TXT 编辑器
description: 从零实现一个运行在 LibGodot 4.8 窗口中的 Jadeer TXT 编辑器：可保存/加载文件、自动保留历史版本、隐藏侧边栏、最近访问列表、版本预览、撤销重做与输入快捷键。包含完整源码、界面布局、信号与 Input System 用法、历史版本格式与真实窗口自测。
section: 工程与参考
order: 11
updated: 2026-12-28
---

本篇是一个**完整可运行的示例教程**：用 `jadeer.godot` 的低层/高层 UI 能力做一个真正的 TXT 编辑器。示例源码位于 `examples/godot_txt_editor.jde`，窗口 fixture 在 `examples/godot_txt_editor_project/`，自测脚本是 `scripts/godot_txt_editor_smoke.ps1`。

如果你还没有安装扩展，请先阅读 [jadeer.godot：接入 Godot](/docs/jadeer-godot/) 与 [扩展与可选库](/docs/extensions/)。

## 目标功能

| 功能 | 实现方式 |
|---|---|
| 新建 / 打开 / 保存 TXT | 工具栏按钮 + `std.fs` 的 `read_text` / `write_text` |
| 编辑文本 | `TextEdit`，读取/写入 `text` 属性 |
| 撤销 / 重做 | 按钮调用 `TextEdit.undo()` / `redo()`，同时保留 TextEdit 自带快捷键 |
| 历史版本 | 每次保存写入 `<文件路径>.history/vNNNNN.txt` |
| 查看历史版本 | 侧边栏历史版本 `ItemList`：单击预览、双击或按钮恢复 |
| 最近访问文件 | 侧边栏最近访问 `ItemList`：双击打开 |
| 可隐藏侧边栏 | `sidebar` 节点的 `visible` 属性 + 动态调整编辑器位置/宽度 |
| 状态栏 | 显示文件路径、未保存标记、行数/字符数/词数/历史版本数 |
| 输入快捷键 | `ui_on_input` + `InputEventKey`：Ctrl+S/O/N/B |
| 中文界面/内容 | 自动加载 `msyh.ttc` 并设置 Theme 默认字体 |
| 演示自测 | `--demo <目录>` + `go.txt` 握手，自动完成保存/加载/历史/侧栏测试 |

> 示例有意不实现完整 IDE；它是一个单文件 TXT 编辑器，展示如何组合 M4.5/M5 的 UI 节点、Theme、Input System 与 transform/offset 能力。FileDialog、语法高亮、多标签等可以作为扩展练习。

## 软件结构

```text
examples/
├── godot_txt_editor.jde             示例源码（本篇完整收录）
└── godot_txt_editor_project/
    ├── project.godot                960×640 / gl_compatibility / 4.8
    └── main.tscn                    空 Node 主场景（由示例自行创建 UI 树）
scripts/
└── godot_txt_editor_smoke.ps1       真实窗口 demo 自测
```

运行时高层库仍然来自 `extensions/jadeer-godot/lib/jadeer/godot.jde`（纯 Jadeer，不是 core 标准库）。

### 窗口布局

```text
960×640
┌────────────────────────────────────────────────────────────┐
│ [新建][打开][保存][撤销][重做][隐藏侧栏] [路径 LineEdit] │  y=8..44
│ 状态：文件 | 行/字符/词 | 历史版本                         │  y=52..76
├──────────────┬─────────────────────────────────────────────┤
│ 最近访问     │                                             │
│ ItemList     │          TextEdit 编辑区                    │
│              │          x=274（有侧栏）或 12（无侧栏）     │
│ 历史版本     │          width=674 或 936                   │
│ ItemList     │                                             │
│ 版本预览     │                                             │
│ 恢复按钮     │                                             │
└──────────────┴─────────────────────────────────────────────┘
```

所有控件都放在一个 `Control` 舞台（`stage`）内，使用 `control_set_position` / `control_set_size` 进行显式布局。这样隐藏侧栏时只需要移动/扩展 `editor`，不依赖 Container 的自动排序，也让 offset/transform API 的使用更直观。

## 从零实现：关键步骤

### 1. 导入与状态

源码从 `std.io`、`std.env`、`std.fs`、`std.time` 与 `jadeer.godot` 导入所需 API。没有直接导入 `std.godot`，高层开关 `ui_run`、`ui_on_*` 与 Input helper 就足够完成整个编辑器。

```jadeer
from std.io import flush as flush_stdout
from std.env import args as program_args
from std.fs import exists as file_exists, is_file, is_dir, read_text, write_text, mkdir, list_dir
from std.time import unix_ms

from jadeer.godot import ui_init, start, shutdown, ui_run, ui_request_quit
from jadeer.godot import text_edit_create, button_create, label_create, line_edit_create
from jadeer.godot import item_list_create, panel_create
```

全局状态分成四类：

1. **句柄**：`root`、`stage`、`editor`、路径框、按钮、侧栏和列表；
2. **文档状态**：`recent_files`、`history_names`、`version_seq`、`dirty`；
3. **选择状态**：`selected_history`、`sidebar_visible`；
4. **demo 状态机**：仅 `--demo <目录>` 时启用，用于真实窗口自动验收。

Jadeer 的 GC 不管理 Godot 句柄；每个创建的节点都记录到 `nodes`，退出前倒序 `node_destroy`，主题/字体句柄用 `object_release`，最后 `shutdown()`。

### 2. 主题与中文字体

示例尝试加载 `C:\Windows\Fonts\msyh.ttc`，创建 `Theme`，设置默认字体与字号，再应用到 `stage`，子控件继承主题。若系统字体不存在，程序仍使用 Godot 默认主题运行：

```jadeer
if file_exists(FONT_PATH):
    theme_handle = theme_new()
    font_handle = font_load_dynamic(FONT_PATH)
    theme_set_default_font(theme_handle, font_handle)
    theme_set_default_font_size(theme_handle, 15)
    control_set_theme(stage, theme_handle)
```

注意 `font_load_dynamic` 对不存在的路径仍可能由引擎返回 OK；高层 facade 通过空字体检测抛出 `HostError`（见 [jadeer.godot](/docs/jadeer-godot/) 的 E-M5-01 说明），所以正常路径下可安全调用。

### 3. 构建 UI 与信号连接

`_build_ui()` 的顺序是：

1. 设置窗口标题与 960×640 尺寸；
2. 创建 `stage` 并加入 `root`；
3. 创建工具栏按钮与路径 `LineEdit`；
4. 创建状态 `Label`；
5. 创建侧栏 `Panel`，内部依次放置：最近访问标题、`ItemList`、历史版本标题、历史 `ItemList`、预览标题、预览 `Label`、恢复按钮；
6. 创建主编`TextEdit`；
7. 用 `ui_on_pressed` / `ui_on_text_changed` / `ui_on_item_list_selected` / `ui_on_item_list_activated` / `ui_on_close_requested` / `ui_on_input` 注册回调。

示例：

```jadeer
ui_on_pressed(save_btn, on_save_pressed)
ui_on_pressed(sidebar_btn, on_sidebar_pressed)
ui_on_text_changed(editor, on_editor_changed)
ui_on_item_list_selected(history_list, on_history_selected)
ui_on_item_list_activated(history_list, on_history_activated)
ui_on_close_requested(root, on_close_requested)
ui_on_input(on_input)
```

回调函数都是顶层 `Callable`，无需 native 代码。`ui_run(on_ready, on_process)` 初始化状态并进入事件循环；`on_process` 每帧调用一次，demo 状态机即挂在这里。

### 4. 文件保存与加载

路径直接来自路径 `LineEdit` 的 `text` 属性。保存前检查空路径，然后用 `std.fs.write_text` 写 UTF-8 文本；加载时用 `exists` / `is_file` 做存在性检查，再 `read_text` 后写入编辑器的 `text`：

```jadeer
func _open_current() -> void:
    var path: String = get_string(path_edit, "text").trim()
    if not file_exists(path) or not is_file(path):
        set_string(status_label, "text", "无法打开：文件不存在 " + path)
        return
    var text: String = read_text(path)
    set_string(editor, "text", text)
    dirty = false
    _remember_recent(path)
    _refresh_history()
    _update_status()
```

打开成功后会更新最近访问列表，并从该路径的历史目录重新扫描版本。

### 5. 历史版本格式

每个 TXT 文件旁边建立同名历史目录：

```text
notes.txt
notes.txt.history/
├── v00001.txt
├── v00002.txt
└── ...
```

每次保存：

1. `write_text(path, text)` 保存当前文档；
2. `mkdir(path + ".history", true)` 确保历史目录存在（已存在是 no-op）；
3. 用递增序号生成 `vNNNNN.txt`（5 位零填充，字典序即时间序）；
4. `_refresh_history()` 用 `list_dir` 读取目录、筛选 `.txt`、排序并填充 `ItemList`。

```jadeer
version_seq = version_seq + 1
var name: String = "v" + _pad5(version_seq) + ".txt"
write_text(hdir + "\" + name, text)
```

> 历史版本是普通文件，不占用 Godot 对象句柄；重新打开同一路径时仍可看到之前的版本。示例保留所有版本、不自动清理；可把「保留最近 N 个版本」作为练习。

### 6. 最近访问、版本预览与恢复

- **最近访问**：`recent_files` 是 `Array[String]`，`_remember_recent` 把路径放到最前并去重；列表通过 `item_list_add_item` 填充，`call0(recent_list, "clear")` 清空。
- **单击预览**：`ui_on_item_list_selected` 回调拿到 index，调用 `_preview_history(index)`，从历史文件读取文本并截断到 500 字符显示在 `preview_label`。
- **双击/按钮恢复**：`ui_on_item_list_activated` 或「恢复所选版本」按钮调用 `_restore_history(selected_history)`，把历史内容写回 `editor` 并标记为未保存（`dirty=true`）；真正保存时再生成新版本。
- **注意**：`ItemList.select()` 程序化设置选中项不会发射 `item_selected`；真实点击/双击才会。示例用真实点击回调，并在 demo 中直接调用 `_restore_history`。`Tree.set_selected()` 则会发射 `item_selected`（E-M5-08），不要混淆。

### 7. 可隐藏侧栏

侧栏是一个 `Panel` 节点，`sidebar_visible` 控制它：

```jadeer
func _toggle_sidebar() -> void:
    sidebar_visible = not sidebar_visible
    object_set_bool(sidebar, "visible", sidebar_visible)
    if sidebar_visible:
        _place(editor, EDITOR_X_WITH_SIDEBAR, EDITOR_Y, EDITOR_W_WITH_SIDEBAR, EDITOR_H)
    else:
        _place(editor, EDITOR_X_NO_SIDEBAR, EDITOR_Y, EDITOR_W_NO_SIDEBAR, EDITOR_H)
    _update_sidebar_button()
    _update_status()
```

隐藏时 `sidebar` 及其全部子控件不可见，编辑器从 x=274 / 宽 674 扩展到 x=12 / 宽 936。按钮文字在「隐藏侧栏」与「显示侧栏」间切换。

### 8. 撤销/重做与状态栏

`TextEdit` 自带撤销/重做功能。示例提供按钮，通过通用单参调用：

```jadeer
call0(editor, "undo")
call0(editor, "redo")
```

状态栏 `_update_status()` 使用 `get_string(editor, "text")` 读取全文，`split("\n")` 计算行数，再逐行 `trim().split(" ")` 统计词数：

```jadeer
var lines_arr: Array[String] = text.split("\n")
var words: int = 0
for line in lines_arr:
    var tokens: Array[String] = line.trim().split(" ")
    for tok in tokens:
        if len(tok) > 0:
            words = words + 1
```

任何 `text_changed` 回调都会更新 `dirty=true` 并刷新状态栏。

### 9. 输入快捷键

`ui_on_input(on_input)` 收到真实窗口输入事件（借用 InputEvent 句柄）。示例只处理按下、非重复、Ctrl 按着的 `InputEventKey`，用 `input_event_keycode` / `input_event_physical_keycode` 判断字母键码：

```jadeer
func on_input(event: int) -> void:
    if input_event_get_class(event) != "InputEventKey":
        return
    if not input_event_is_pressed(event) or input_event_is_echo(event):
        return
    if not input_event_ctrl_pressed(event):
        return
    var kc: int = input_event_keycode(event)
    var pkc: int = input_event_physical_keycode(event)
    if kc == 83 or pkc == 83:          # S
        _save_current()
    elif kc == 79 or pkc == 79:        # O
        _open_current()
    elif kc == 78 or pkc == 78:        # N
        _new_document()
    elif kc == 66 or pkc == 66:        # B
        _toggle_sidebar()
```

真实按键测试在 `scripts/godot_txt_editor_smoke.ps1` 的 demo 里主要走按钮/信号；`godot_input_m5_smoke.ps1` 单独验证真实 SendInput 的 Ctrl+S 等输入系统路径。示例同时支持按钮与快捷键，方便鼠标用户与键盘用户。

> 如果使用 InputMap action，可以用 `input_map_add_action` / `input_map_action_add_event` 或 `project.godot` 的 `[input]`，再调用 `input_action_pressed` / `input_action_just_pressed`。注意高层 `input_action_just_pressed` 只在 `ui_run` 的 `on_process` 内有效（E-M5-02）。

### 10. 清理与退出

`ui_run` 返回后，示例按创建顺序的逆序释放全部 shim 句柄：

```jadeer
var i: int = nodes.size() - 1
while i >= 0:
    node_destroy(nodes[i])
    i = i - 1
node_destroy(root)
if theme_handle != 0:
    object_release(theme_handle)
if font_handle != 0:
    object_release(font_handle)
shutdown()
```

输出 `live-before-shutdown=0 subs=0 input_handlers=0` 后再 `shutdown()`，最后一行打印 `godot_txt_editor: ok`。

### 11. 演示自测握手

示例正常启动时打开 `notes.txt`；用 `--demo <目录>` 启动时进入自测模式：

1. 程序创建窗口、打印 `txt-editor: ready demo=true`，等待 `<目录>/go.txt`；
2. `go.txt` 出现后，`on_process` 逐帧推进：
   - 设置路径与第一版内容，`ui_emit_signal(save_btn, UI_SIGNAL_BUTTON_PRESSED)` 触发保存；
   - 检查磁盘文件与历史版本，再保存第二版（含中文）；
   - 触发打开按钮，检查编辑器内容被磁盘版本覆盖；
   - 触发侧栏按钮两次，检查隐藏/显示及 `editor.x` 为 12 / 274；
   - 调用 `_restore_history(0)`，检查恢复到第一版；
   - 打印 `txt-editor: demo ok` 并 `ui_request_quit()`。
3. 退出后自测脚本检查所有 marker、文件内容、历史目录与退出码，末行输出 `GODOT_TXT_EDITOR_SMOKE_PASS`。

这种「文件握手 + 分帧状态机」让真实窗口测试不依赖猜测交互坐标，也避免在 `ui_run` 外调用回调。

## 完整源码

以下是 `examples/godot_txt_editor.jde` 的完整实现（与仓库文件逐字节一致）：

```jadeer title="examples/godot_txt_editor.jde"
# examples/godot_txt_editor.jde — Jadeer TXT Editor (Godot 4.8 / M5 UI platform)
#
# A small, complete desktop TXT editor built with the optional jadeer.godot
# facade. It demonstrates:
#   * TextEdit editing with Save / Load / New / Undo / Redo
#   * a hideable sidebar with Recent files, Version history, and a preview
#   * automatic history snapshots next to every saved file (<file>.history/)
#   * Ctrl+S / Ctrl+O / Ctrl+N / Ctrl+B shortcuts through the Input System
#   * Chinese-capable UI via a programmatic Theme + FontFile
#
# Normal use (from a Jadeer repository root, with the 4.8 adapter available):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_txt_editor_smoke.ps1
#   (or build a staged sema root and run jadeer-vm on the produced .jbc)
#
# Demo/self-test mode:
#   jadeer-vm ... -- --demo <work-directory>
# writes a note, saves two versions, loads, explores history, toggles the
# sidebar, then closes cleanly. Default file path in normal mode: notes.txt.

from std.io import flush as flush_stdout
from std.env import args as program_args
from std.fs import exists as file_exists, is_file, is_dir, read_text, write_text, mkdir, list_dir
from std.time import unix_ms

from jadeer.godot import ui_init, start, shutdown, ui_run, ui_request_quit
from jadeer.godot import window_set_title, window_set_size, get_root, add_child
from jadeer.godot import node_destroy, live_handle_count
from jadeer.godot import object_release, control_set_theme, theme_new, font_load_dynamic
from jadeer.godot import theme_set_default_font, theme_set_default_font_size
from jadeer.godot import Vector2, Color

from jadeer.godot import control_create, button_create, label_create, line_edit_create, text_edit_create
from jadeer.godot import item_list_create, panel_create
from jadeer.godot import control_set_position, control_set_size, control_set_custom_minimum_size
from jadeer.godot import control_get_size, control_get_position, object_set_bool, object_get_bool, set_string, get_string
from jadeer.godot import call0, ui_emit_signal, UI_SIGNAL_BUTTON_PRESSED
from jadeer.godot import ui_on_pressed, ui_on_text_changed, ui_on_close_requested
from jadeer.godot import ui_on_item_list_selected, ui_on_item_list_activated
from jadeer.godot import ui_on_input, ui_subscription_count, ui_input_handler_count
from jadeer.godot import item_list_add_item, item_list_select, item_list_deselect_all, item_list_get_item_count
from jadeer.godot import input_event_get_class, input_event_is_pressed, input_event_is_echo
from jadeer.godot import input_event_keycode, input_event_physical_keycode, input_event_ctrl_pressed

const PROJECT: String = "examples/godot_txt_editor_project"
const WINDOW_TITLE: String = "Jadeer TXT Editor — Godot 4.8"
const FONT_PATH: String = "C:\\Windows\\Fonts\\msyh.ttc"
const WIN_W: float = 960.0
const WIN_H: float = 640.0
const SIDEBAR_X: float = 12.0
const SIDEBAR_W: float = 250.0
const EDITOR_X_WITH_SIDEBAR: float = 274.0
const EDITOR_W_WITH_SIDEBAR: float = 674.0
const EDITOR_X_NO_SIDEBAR: float = 12.0
const EDITOR_W_NO_SIDEBAR: float = 936.0
const EDITOR_Y: float = 84.0
const EDITOR_H: float = 540.0

# ---------------------------------------------------------------------------
# handles / state
# ---------------------------------------------------------------------------
var nodes: Array[int] = []
var root: int = 0
var stage: int = 0
var theme_handle: int = 0
var font_handle: int = 0
var sidebar: int = 0
var sidebar_visible: bool = true

var path_edit: int = 0
var new_btn: int = 0
var open_btn: int = 0
var save_btn: int = 0
var undo_btn: int = 0
var redo_btn: int = 0
var sidebar_btn: int = 0
var restore_btn: int = 0

var editor: int = 0
var status_label: int = 0
var recent_list: int = 0
var history_list: int = 0
var preview_label: int = 0

var recent_files: Array[String] = []
var history_names: Array[String] = []
var version_seq: int = 0
var selected_history: int = -1
var dirty: bool = false
var demo_mode: bool = false
var demo_dir: String = ""
var demo_path: String = ""
var demo_frame: int = 0
var demo_started: bool = false
var demo_emitted_save1: bool = false
var demo_emitted_save2: bool = false
var demo_emitted_load: bool = false
var demo_emitted_side1: bool = false
var demo_emitted_side2: bool = false
var demo_restored: bool = false
var demo_checked_save1: bool = false
var demo_checked_save2: bool = false
var demo_checked_load: bool = false
var demo_checked_side1: bool = false
var demo_checked_side2: bool = false
var quit_requested: bool = false


func _say(line: String) -> void:
    print(line)
    flush_stdout()


func _n(h: int) -> int:
    nodes.append(h)
    return h


func _place(h: int, x: float, y: float, w: float, hgt: float) -> void:
    control_set_position(h, Vector2.new(x, y))
    control_set_size(h, Vector2.new(w, hgt))


func _history_dir(path: String) -> String:
    return path + ".history"


func _pad5(n: int) -> String:
    return String(100000 + n).substr(1)


func _dirty_mark() -> String:
    if dirty:
        return " *"
    return ""


# ---------------------------------------------------------------------------
# status / file/history helpers
# ---------------------------------------------------------------------------
func _update_status() -> void:
    var text: String = get_string(editor, "text")
    var chars: int = len(text)
    var lines_arr: Array[String] = text.split("\n")
    var words: int = 0
    for line in lines_arr:
        var tokens: Array[String] = line.trim().split(" ")
        for tok in tokens:
            if len(tok) > 0:
                words = words + 1
    var p: String = get_string(path_edit, "text").trim()
    var msg: String = "文件: " + p + _dirty_mark() + "  |  行: " + String(lines_arr.size()) + "  字符: " + String(chars) + "  词: " + String(words) + "  |  历史版本: " + String(history_names.size())
    set_string(status_label, "text", msg)


func _update_sidebar_button() -> void:
    if sidebar_visible:
        set_string(sidebar_btn, "text", "隐藏侧栏")
    else:
        set_string(sidebar_btn, "text", "显示侧栏")


func _remember_recent(path: String) -> void:
    var next: Array[String] = []
    next.append(path)
    for item in recent_files:
        if item != path:
            next.append(item)
    recent_files = next
    _refresh_recent_list()


func _refresh_recent_list() -> void:
    call0(recent_list, "clear")
    for item in recent_files:
        var idx: int = item_list_add_item(recent_list, item)
        # idx is returned for API completeness; the list displays its items in order.


func _refresh_history() -> void:
    call0(history_list, "clear")
    history_names = []
    selected_history = -1
    var path: String = get_string(path_edit, "text").trim()
    if len(path) == 0:
        _update_status()
        return
    var hdir: String = _history_dir(path)
    if file_exists(hdir) and is_dir(hdir):
        var raw: Array[String] = list_dir(hdir)
        raw.sort()
        for name in raw:
            if name.ends_with(".txt"):
                history_names.append(name)
                var hname: String = name
                var idx: int = item_list_add_item(history_list, hname)
    version_seq = history_names.size()
    set_string(preview_label, "text", "（选择历史版本以预览）")
    _update_status()


func _new_document() -> void:
    set_string(path_edit, "text", "notes.txt")
    set_string(editor, "text", "")
    dirty = false
    _refresh_history()
    _update_status()
    _say("txt-editor: new")


func _open_current() -> void:
    var path: String = get_string(path_edit, "text").trim()
    if len(path) == 0:
        set_string(status_label, "text", "无法打开：路径为空")
        return
    if not file_exists(path) or not is_file(path):
        set_string(status_label, "text", "无法打开：文件不存在 " + path)
        _say("txt-editor: open-missing " + path)
        return
    var text: String = read_text(path)
    set_string(editor, "text", text)
    dirty = false
    _remember_recent(path)
    _refresh_history()
    _update_status()
    _say("txt-editor: loaded " + path + " chars=" + String(len(text)))


func _save_current() -> void:
    var path: String = get_string(path_edit, "text").trim()
    if len(path) == 0:
        set_string(status_label, "text", "无法保存：路径为空")
        return
    var text: String = get_string(editor, "text")
    write_text(path, text)

    var hdir: String = _history_dir(path)
    mkdir(hdir, true)
    version_seq = version_seq + 1
    var name: String = "v" + _pad5(version_seq) + ".txt"
    write_text(hdir + "\\" + name, text)
    dirty = false
    _remember_recent(path)
    _refresh_history()
    _update_status()
    _say("txt-editor: saved " + path + " chars=" + String(len(text)) + " history=" + name)


func _restore_history(index: int) -> void:
    if index < 0 or index >= history_names.size():
        return
    var path: String = get_string(path_edit, "text").trim()
    if len(path) == 0:
        return
    var hfile: String = _history_dir(path) + "\\" + history_names[index]
    if not file_exists(hfile):
        set_string(status_label, "text", "历史版本不存在: " + history_names[index])
        return
    var text: String = read_text(hfile)
    set_string(editor, "text", text)
    dirty = true
    selected_history = index
    _update_status()
    _say("txt-editor: restored " + history_names[index] + " chars=" + String(len(text)))


func _preview_history(index: int) -> void:
    if index < 0 or index >= history_names.size():
        return
    var path: String = get_string(path_edit, "text").trim()
    if len(path) == 0:
        return
    var hfile: String = _history_dir(path) + "\\" + history_names[index]
    if not file_exists(hfile):
        return
    var text: String = read_text(hfile)
    var preview: String = text
    if len(preview) > 500:
        preview = preview.substr(0, 500) + "\n…"
    set_string(preview_label, "text", preview)


func _toggle_sidebar() -> void:
    sidebar_visible = not sidebar_visible
    object_set_bool(sidebar, "visible", sidebar_visible)
    if sidebar_visible:
        _place(editor, EDITOR_X_WITH_SIDEBAR, EDITOR_Y, EDITOR_W_WITH_SIDEBAR, EDITOR_H)
    else:
        _place(editor, EDITOR_X_NO_SIDEBAR, EDITOR_Y, EDITOR_W_NO_SIDEBAR, EDITOR_H)
    _update_sidebar_button()
    _update_status()
    _say("txt-editor: sidebar=" + String(sidebar_visible))


# ---------------------------------------------------------------------------
# callbacks
# ---------------------------------------------------------------------------
func on_new_pressed() -> void:
    _new_document()

func on_open_pressed() -> void:
    _open_current()

func on_save_pressed() -> void:
    _save_current()

func on_undo_pressed() -> void:
    call0(editor, "undo")
    _update_status()

func on_redo_pressed() -> void:
    call0(editor, "redo")
    _update_status()

func on_sidebar_pressed() -> void:
    _toggle_sidebar()

func on_restore_pressed() -> void:
    _restore_history(selected_history)

func on_editor_changed() -> void:
    dirty = true
    _update_status()

func on_path_changed(new_text: String) -> void:
    # LineEdit text_changed carries the new text; keep the path field itself as
    # the single source of truth and just refresh the current file's history.
    _refresh_history()

func on_history_selected(index: int) -> void:
    selected_history = index
    _preview_history(index)

func on_history_activated(index: int) -> void:
    _restore_history(index)

func on_recent_selected(index: int) -> void:
    if index >= 0 and index < recent_files.size():
        set_string(preview_label, "text", "最近访问: " + recent_files[index])

func on_recent_activated(index: int) -> void:
    if index >= 0 and index < recent_files.size():
        set_string(path_edit, "text", recent_files[index])
        _open_current()

func on_close_requested() -> void:
    _say("txt-editor: close-requested")
    if not quit_requested:
        quit_requested = true
        ui_request_quit()

func on_input(event: int) -> void:
    var cls: String = input_event_get_class(event)
    if cls != "InputEventKey":
        return
    if not input_event_is_pressed(event) or input_event_is_echo(event):
        return
    if not input_event_ctrl_pressed(event):
        return
    var kc: int = input_event_keycode(event)
    var pkc: int = input_event_physical_keycode(event)
    if kc == 83 or pkc == 83:
        _save_current()
    elif kc == 79 or pkc == 79:
        _open_current()
    elif kc == 78 or pkc == 78:
        _new_document()
    elif kc == 66 or pkc == 66:
        _toggle_sidebar()


# ---------------------------------------------------------------------------
# demo / self-test state machine (only when invoked with --demo <dir>)
# ---------------------------------------------------------------------------
func _demo_step() -> void:
    if not demo_mode:
        return
    if not demo_started:
        if not file_exists(demo_dir + "\\go.txt"):
            return
        demo_started = true
    demo_frame = demo_frame + 1
    if demo_frame == 2 and not demo_emitted_save1:
        demo_emitted_save1 = true
        set_string(path_edit, "text", demo_path)
        set_string(editor, "text", "Hello, Jadeer TXT!\nLine 2\n")
        ui_emit_signal(save_btn, UI_SIGNAL_BUTTON_PRESSED)
    elif demo_frame == 5 and not demo_checked_save1:
        demo_checked_save1 = true
        if not file_exists(demo_path):
            _fail_demo("save1 file missing")
            return
        var t: String = read_text(demo_path)
        if t != "Hello, Jadeer TXT!\nLine 2\n":
            _fail_demo("save1 content mismatch")
            return
        _say("txt-editor: demo save1 ok history=" + String(history_names.size()))
        set_string(editor, "text", "Second version 中文\n")
        demo_emitted_save2 = true
        ui_emit_signal(save_btn, UI_SIGNAL_BUTTON_PRESSED)
    elif demo_frame == 8 and not demo_checked_save2:
        demo_checked_save2 = true
        if not file_exists(demo_path) or read_text(demo_path) != "Second version 中文\n":
            _fail_demo("save2 content mismatch")
            return
        if history_names.size() != 2:
            _fail_demo("expected 2 history versions, got " + String(history_names.size()))
            return
        _say("txt-editor: demo save2 ok history=2")
        set_string(editor, "text", "changed in memory")
        demo_emitted_load = true
        ui_emit_signal(open_btn, UI_SIGNAL_BUTTON_PRESSED)
    elif demo_frame == 11 and not demo_checked_load:
        demo_checked_load = true
        if get_string(editor, "text") != "Second version 中文\n":
            _fail_demo("load did not restore file content")
            return
        _say("txt-editor: demo load ok")
        demo_emitted_side1 = true
        ui_emit_signal(sidebar_btn, UI_SIGNAL_BUTTON_PRESSED)
    elif demo_frame == 14 and not demo_checked_side1:
        demo_checked_side1 = true
        if object_get_bool(sidebar, "visible"):
            _fail_demo("sidebar did not hide")
            return
        _say("txt-editor: demo sidebar hidden editor_x=" + String(control_get_position(editor).x))
        demo_emitted_side2 = true
        ui_emit_signal(sidebar_btn, UI_SIGNAL_BUTTON_PRESSED)
    elif demo_frame == 17 and not demo_checked_side2:
        demo_checked_side2 = true
        if not object_get_bool(sidebar, "visible"):
            _fail_demo("sidebar did not show")
            return
        _say("txt-editor: demo sidebar shown editor_x=" + String(control_get_position(editor).x))
        if history_names.size() >= 1:
            _restore_history(0)
            demo_restored = true
            if get_string(editor, "text") != "Hello, Jadeer TXT!\nLine 2\n":
                _fail_demo("history restore content mismatch")
                return
            _say("txt-editor: demo history restore ok version=" + history_names[0])
        else:
            _fail_demo("no history available to restore")
            return
    elif demo_frame == 20 and demo_restored:
        _say("txt-editor: demo ok")
        if not quit_requested:
            quit_requested = true
            ui_request_quit()


func _fail_demo(message: String) -> void:
    _say("txt-editor: FAIL " + message)
    raise ValueError.new("txt-editor: FAIL " + message)


# ---------------------------------------------------------------------------
# UI construction
# ---------------------------------------------------------------------------
func _build_ui() -> void:
    root = get_root()
    window_set_title(root, WINDOW_TITLE)
    window_set_size(root, 960, 640)
    stage = _n(control_create())
    _place(stage, 0.0, 0.0, WIN_W, WIN_H)
    add_child(root, stage)

    # Optional Chinese-capable theme. If the system font is not present the
    # editor still runs with Godot's default theme.
    if file_exists(FONT_PATH):
        theme_handle = theme_new()
        font_handle = font_load_dynamic(FONT_PATH)
        theme_set_default_font(theme_handle, font_handle)
        theme_set_default_font_size(theme_handle, 15)
        control_set_theme(stage, theme_handle)

    # Top toolbar: New / Open / Save / Undo / Redo / Sidebar toggle + path.
    new_btn = _n(button_create("新建"))
    _place(new_btn, 12.0, 8.0, 68.0, 36.0)
    add_child(stage, new_btn)
    open_btn = _n(button_create("打开"))
    _place(open_btn, 86.0, 8.0, 68.0, 36.0)
    add_child(stage, open_btn)
    save_btn = _n(button_create("保存"))
    _place(save_btn, 160.0, 8.0, 68.0, 36.0)
    add_child(stage, save_btn)
    undo_btn = _n(button_create("撤销"))
    _place(undo_btn, 234.0, 8.0, 68.0, 36.0)
    add_child(stage, undo_btn)
    redo_btn = _n(button_create("重做"))
    _place(redo_btn, 308.0, 8.0, 68.0, 36.0)
    add_child(stage, redo_btn)
    sidebar_btn = _n(button_create("隐藏侧栏"))
    _place(sidebar_btn, 382.0, 8.0, 116.0, 36.0)
    add_child(stage, sidebar_btn)
    path_edit = _n(line_edit_create("notes.txt"))
    _place(path_edit, 510.0, 8.0, 438.0, 36.0)
    add_child(stage, path_edit)

    status_label = _n(label_create("准备就绪"))
    _place(status_label, 12.0, 52.0, 936.0, 24.0)
    add_child(stage, status_label)

    # Sidebar (Panel + children; manually laid out so hiding it is explicit).
    sidebar = _n(panel_create())
    _place(sidebar, SIDEBAR_X, EDITOR_Y, SIDEBAR_W, EDITOR_H)
    add_child(stage, sidebar)
    var recent_caption: int = _n(label_create("最近访问文件"))
    _place(recent_caption, 10.0, 8.0, 230.0, 24.0)
    add_child(sidebar, recent_caption)
    recent_list = _n(item_list_create())
    _place(recent_list, 10.0, 34.0, 230.0, 116.0)
    add_child(sidebar, recent_list)
    var history_caption: int = _n(label_create("历史版本（双击恢复）"))
    _place(history_caption, 10.0, 158.0, 230.0, 24.0)
    add_child(sidebar, history_caption)
    history_list = _n(item_list_create())
    _place(history_list, 10.0, 184.0, 230.0, 140.0)
    add_child(sidebar, history_list)
    var preview_caption: int = _n(label_create("版本预览"))
    _place(preview_caption, 10.0, 332.0, 230.0, 24.0)
    add_child(sidebar, preview_caption)
    preview_label = _n(label_create("（选择历史版本以预览）"))
    _place(preview_label, 10.0, 360.0, 230.0, 128.0)
    add_child(sidebar, preview_label)
    restore_btn = _n(button_create("恢复所选版本"))
    _place(restore_btn, 10.0, 496.0, 230.0, 34.0)
    add_child(sidebar, restore_btn)

    editor = _n(text_edit_create(""))
    _place(editor, EDITOR_X_WITH_SIDEBAR, EDITOR_Y, EDITOR_W_WITH_SIDEBAR, EDITOR_H)
    add_child(stage, editor)

    ui_on_pressed(new_btn, on_new_pressed)
    ui_on_pressed(open_btn, on_open_pressed)
    ui_on_pressed(save_btn, on_save_pressed)
    ui_on_pressed(undo_btn, on_undo_pressed)
    ui_on_pressed(redo_btn, on_redo_pressed)
    ui_on_pressed(sidebar_btn, on_sidebar_pressed)
    ui_on_pressed(restore_btn, on_restore_pressed)
    ui_on_text_changed(editor, on_editor_changed)
    ui_on_item_list_selected(recent_list, on_recent_selected)
    ui_on_item_list_activated(recent_list, on_recent_activated)
    ui_on_item_list_selected(history_list, on_history_selected)
    ui_on_item_list_activated(history_list, on_history_activated)
    ui_on_close_requested(root, on_close_requested)
    ui_on_input(on_input)
    _refresh_recent_list()
    _refresh_history()
    _update_sidebar_button()
    _update_status()


func on_ready() -> void:
    _say("txt-editor: ready demo=" + String(demo_mode))
    if demo_mode:
        set_string(path_edit, "text", demo_path)
        _refresh_history()
        _update_status()


func on_process() -> void:
    _demo_step()


func main() -> void:
    var argv: Array[String] = program_args()
    if len(argv) >= 2 and argv[0] == "--demo":
        demo_mode = true
        demo_dir = argv[1]
        demo_path = demo_dir + "\\demo_note.txt"
    ui_init(PROJECT)
    start()
    _build_ui()
    ui_run(on_ready, on_process)
    _say("txt-editor: ui-run done")
    # Release owned handles before the terminal shutdown.
    var i: int = nodes.size() - 1
    while i >= 0:
        node_destroy(nodes[i])
        i = i - 1
    node_destroy(root)
    if theme_handle != 0:
        object_release(theme_handle)
        theme_handle = 0
    if font_handle != 0:
        object_release(font_handle)
        font_handle = 0
    _say("txt-editor: live-before-shutdown=" + String(live_handle_count()) + " subs=" + String(ui_subscription_count()) + " input_handlers=" + String(ui_input_handler_count()))
    shutdown()
    if demo_mode and not demo_restored:
        _fail_demo("demo did not complete")
    _say("godot_txt_editor: ok")
```

## 运行与验证

### 先准备

需要：

- Jadeer 工具链（`build/Release/jadeer.exe`、`build/Release/jadeer-vm.exe`）
- `jadeer.godot` 高层库
- Godot 4.8-stable 的 `jadeer-godot-sys.dll`（adapter 0.4.0 / 62 函数 / 54 exports）与对应 4.8 override DLL
- fixture：`examples/godot_txt_editor_project/`

### 真实窗口自测

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_txt_editor_smoke.ps1
```

成功时末行：

```text
GODOT_TXT_EDITOR_SMOKE_PASS
```

证据默认写入 `build/godot-m5/txt-editor-smoke/evidence/`：

```text
run.stdout.log
run.stderr.log
txt-editor-window.png
summary.json
```

stdout 关键 marker：

```text
txt-editor: ready demo=true
txt-editor: saved ... chars=26 history=v00001.txt
txt-editor: demo save1 ok history=1
txt-editor: saved ... chars=18 history=v00002.txt
txt-editor: demo save2 ok history=2
txt-editor: loaded ... chars=18
txt-editor: demo load ok
txt-editor: demo sidebar hidden editor_x=12.0
txt-editor: demo sidebar shown editor_x=274.0
txt-editor: restored v00001.txt chars=26
txt-editor: demo history restore ok version=v00001.txt
txt-editor: demo ok
txt-editor: live-before-shutdown=0 subs=0 input_handlers=0
godot_txt_editor: ok
```

实际运行示例（2026-12-28）：

```text
window title confirmed; screenshot colours=146
godot_txt_editor_smoke: ok; exit=0; history=2; screenshotColours=146
GODOT_TXT_EDITOR_SMOKE_PASS
```

证据摘要：`txt-editor-window.png`（真实窗口 960×640），`demo_note.txt` 最终内容为 `Second version 中文\n`，`demo_note.txt.history/` 下有两个版本 `v00001.txt` / `v00002.txt`，历史 v00001 内容为 `Hello, Jadeer TXT!\nLine 2\n`。

### 正常窗口模式运行

1. 把 `examples/godot_txt_editor.jde` 与 `jadeer/godot.jde` 放入一个 sema root；
2. 编译：

   ```powershell
   build\Release\jadeer.exe build .\editor_sema\main.jde --sema-root .\editor_sema -o .\txt_editor.jbc
   ```

3. 从包含 `examples/godot_txt_editor_project/` 的仓库根启动：

   ```powershell
   build\Release\jadeer-vm.exe .\txt_editor.jbc
   ```

正常模式默认路径 `notes.txt`；在工具栏路径框输入相对/绝对 TXT 路径，点击「打开」或「保存」。窗口标题为 `Jadeer TXT Editor — Godot 4.8`。

> 示例使用项目路径 `examples/godot_txt_editor_project`，所以正常运行时工作目录必须是包含 `examples/` 的仓库根；自测脚本会自动从仓库根启动并准备 sema root。

## 可扩展练习

- 增加「另存为」与 FileDialog（`file_dialog_create` / `ui_on_file_selected`）
- 自动保存定时器（用 `on_process` 帧计数或真实时间判断）
- 历史版本保留策略（仅保留最近 N 个版本）
- 多标签编辑（`TabContainer` / `tab_container_add_page`）
- 查找/替换（`TextEdit` 搜索/高亮 API + 输入框）
- 新建文件时使用 `std.fs.mkdir` 创建父目录、错误状态展示
- 将最近访问列表持久化到 `recent_files.txt`
- 使用 `control_set_scale` / `rotation` 做小动画提示保存成功

## 注意事项与限制

- 当前运行组合：**Windows x64 + Godot 4.8-stable + jadeer-godot adapter 0.4.0**；窗口使用 OpenGL 3 `gl_compatibility`。
- 示例不包含完整 IDE、LSP、语法高亮或文件对话框；它是 TXT 编辑器的教学实现。
- 每次保存都写入一个新历史文件，不自动清理；历史目录 `<file>.history/` 与源文件在同一目录。
- `TextEdit` 的 `text_changed` 回调可能在每次文本变化时触发，状态栏统计是简单近似（按空格分词）。
- 没有 `await signal` / `await frame`；全部逻辑通过 `ui_run` 的 `on_process`、信号回调与 `ui_on_input` 驱动。
- 没有直接访问 `std.godot`；如需扩展低层能力，请先阅读 [jadeer.godot：接入 Godot](/docs/jadeer-godot/) 与 [扩展与可选库](/docs/extensions/)。
- 示例源码与 fixture 在 Jadeer 主仓库的 `examples/` 与独立 `jadeer-godot` 仓库的 `examples/` 中同步维护。

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[工具与诊断](/docs/cli-diagnostics/)。
