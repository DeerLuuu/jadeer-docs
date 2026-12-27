---
title: 你的第一个 Jadeer 桌面应用：TXT 编辑器
description: 像 Godot 的“你的第一个 2D 游戏”一样，一步一步用 jadeer.godot 做出一个可运行的 TXT 编辑器：先打开窗口，再加编辑器与文件按钮，然后逐步加入快捷键、历史版本、最近访问、可隐藏侧栏和浅色主题，最后用真实窗口烟雾测试验证成品。
section: 工程与参考
order: 11
updated: 2026-12-28
---

本篇是渐进式实战教程：我们不会一开始就贴出全部源码，而是**每一步只加一小块，运行并看到效果，再进入下一步**。读完并照做后，你会得到一个真正可运行的 TXT 编辑器。

> 最终成品：多文件、按职责分成 `Document`、`HistoryStore`、`RecentFiles`、`EditorTheme`、`TxtEditorWindow` 五个类。教程会随着功能需要逐个引入它们，而不是一次写完全部。

## 完成后的样子

![Jadeer TXT 编辑器最终界面：720×480 浅色薄荷主题，左侧最近访问/历史版本侧栏，右侧编辑区](/assets/txt-editor-light-history.png)

最终功能：

| 功能 | 使用到的能力 |
|---|---|
| 新建/打开/保存 TXT | `std.fs`、`LineEdit`、`Button` |
| 编辑、撤销、重做 | `TextEdit`、`call0(editor, "undo"/"redo")` |
| 历史版本预览与恢复 | `HistoryStore` + 侧栏 `ItemList` |
| 最近访问文件 | `RecentFiles` + 侧栏 `ItemList` |
| 可隐藏侧栏 | `Control.visible` + `control_set_position/size` |
| 快捷键 Ctrl+S/O/N/B | `ui_on_input` + `InputEventKey` |
| 浅色薄荷主题与中文字体 | `Theme` + `StyleBoxFlat` + `FontFile` |
| 自动演示自测 | `_demo_step()` + 真实按钮信号 |

## 怎么读这篇教程

每一步都有同样的结构：

```text
🎯 目标：这一步要完成什么
🧩 新增/修改：只列出这一步需要写的代码
▶ 运行检查：应该看到什么日志或窗口效果
✅ 检查点：确认完成后再进入下一步
```

先读完整篇也没问题；不过建议跟着动手，每一步都能运行。若某一步卡住，可对照最终文件：

- [main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/main.jde)
- [app/document.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/document.jde)
- [app/history_store.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/history_store.jde)
- [app/recent_files.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/recent_files.jde)
- [app/editor_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/editor_theme.jde)
- [app/txt_editor_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/txt_editor_window.jde)

---

## 准备：建一个空工程

### 🎯 目标

把窗口 fixture 和一个最小的 sema root 准备好，后面每一步都往这个工程里加代码。

### 🧩 准备文件

目录长这样：

```text
examples/godot_txt_editor/
├── jadeer.json                {"semaRoot":"."}
├── main.jde
└── app/                       后面逐步加入的类
examples/godot_txt_editor_project/
├── project.godot              720×480、gl_compatibility、accessibility_support=2
└── main.tscn                  [node name="Main" type="Node"]
```

`examples/godot_txt_editor_project/project.godot` 最小内容：

```ini
config_version=5

[application]
config/name="Jadeer TXT Editor"
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.8")

[display]
window/size/viewport_width=720
window/size/viewport_height=480

[accessibility]
general/accessibility_support=2

[rendering]
renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
```

组装一个可编译的 sema root（把示例目录、`jadeer/godot.jde` 高层库放到同一源码根）：

```powershell
# 在仓库根执行；<sema> 可任意，比如 build\txt-editor-sema
New-Item -ItemType Directory -Force -Path <sema>\jadeer,<sema>\app | Out-Null
Copy-Item extensions\jadeer-godot\lib\jadeer\godot.jde <sema>\jadeer\godot.jde
Copy-Item examples\godot_txt_editor\main.jde <sema>\main.jde
Copy-Item examples\godot_txt_editor\app\*.jde <sema>\app\
```

后面每一步修改仓库中的示例文件后，再同步到 `<sema>` 并编译：

```powershell
Copy-Item examples\godot_txt_editor\main.jde <sema>\main.jde -Force
Copy-Item examples\godot_txt_editor\app\*.jde <sema>\app\ -Force
build\Release\jadeer.exe build <sema>\main.jde --sema-root <sema> -o build\txt_editor.jbc
build\Release\jadeer-vm.exe build\txt_editor.jbc
```

> 需要构建好的 4.8 adapter；正常运行时工作目录是包含 `examples/godot_txt_editor_project/` 的仓库根。

✅ **检查点**：暂时还没有可运行代码；下一步会打开第一个窗口。

---

## 第 1 步：打开第一个窗口

### 🎯 目标

让 Jadeer 启动 Godot 4.8 windowed 模式，创建一个 720×480 的窗口，打印 `txt-editor: ready`，然后干净退出。

### 🧩 写最小 `main.jde`

先只写入口和窗口生命周期，**不要加编辑器控件**：

```jadeer
from std.io import flush as flush_stdout
from jadeer.godot import ui_init, start, shutdown, ui_run, ui_request_quit

const PROJECT: String = "examples/godot_txt_editor_project"

var root: int = 0


func on_ready() -> void:
    print("txt-editor: ready")
    flush_stdout()


func on_process() -> void:
    ui_request_quit()


func main() -> void:
    ui_init(PROJECT)
    start()
    root = get_root()
    window_set_title(root, "Jadeer TXT Editor — Godot 4.8")
    window_set_size(root, 720, 480)
    ui_run(on_ready, on_process)
    shutdown()
    print("godot_txt_editor: ok")
    flush_stdout()
```

别忘了导入 `get_root`、`window_set_title`、`window_set_size`（从 `jadeer.godot`）。第一次运行只需要一次 `on_process` 就退出，所以窗口会很快关闭。

### ▶ 运行检查

```text
Godot Engine v4.8.stable.custom_build.6b1d9928d ...
OpenGL API 3.3.0 ... Compatibility ...
txt-editor: ready
godot_txt_editor: ok
```

✅ **检查点**：能看到一条 Godot 4.8 启动横幅、`txt-editor: ready`，进程自然 exit 0。  
这一步学会了：`ui_init` → `start` → `ui_run` → `shutdown`，以及 `ui_run(on_ready, on_process)` 的回调节奏。

> 从现在开始，为了不让 `main.jde` 越写越乱，我们会把窗口逻辑移到 `TxtEditorWindow` 类，`main.jde` 只负责组装（组合根）。

---

## 第 2 步：把窗口逻辑放进 `TxtEditorWindow` 类

### 🎯 目标

把上一步的窗口代码搬进 `app/txt_editor_window.jde`，让 `main.jde` 变得只有十行左右的“组装代码”。这是后面加入所有功能的基础。

### 🧩 新增 `app/txt_editor_window.jde`

```jadeer
from std.io import flush as flush_stdout
from jadeer.godot import window_set_title, window_set_size, get_root
from jadeer.godot import ui_request_quit

const WIN_W: float = 720.0
const WIN_H: float = 480.0


class TxtEditorWindow:
    var root: int = 0
    var demo_completed: bool = false

    func _say(line: String) -> void:
        print(line)
        flush_stdout()

    func on_ready() -> void:
        self._say("txt-editor: ready")

    func on_process() -> void:
        ui_request_quit()

    func build() -> void:
        self.root = get_root()
        window_set_title(self.root, "Jadeer TXT Editor — Godot 4.8")
        window_set_size(self.root, WIN_W, WIN_H)

    func cleanup() -> void:
        self._say("txt-editor: clean")
```

### 🧩 精简 `main.jde`

```jadeer
from std.io import flush as flush_stdout
from jadeer.godot import ui_init, start, shutdown, ui_run
from app.txt_editor_window import TxtEditorWindow

const PROJECT: String = "examples/godot_txt_editor_project"


func main() -> void:
    var window: TxtEditorWindow = TxtEditorWindow.new()
    ui_init(PROJECT)
    start()
    window.build()
    ui_run(window.on_ready, window.on_process)
    window.cleanup()
    shutdown()
    print("godot_txt_editor: ok")
    flush_stdout()
```

这里 `ui_run(window.on_ready, window.on_process)` 传入的是**绑定方法**（bound method）Callable；以后每个按钮、每个列表信号也会用 `self.on_*` 这样的绑定方法注册。

### ▶ 运行检查

```text
txt-editor: ready
txt-editor: clean
godot_txt_editor: ok
```

✅ **检查点**：功能与第 1 步一样，但 `main.jde` 已变成组合根，`TxtEditorWindow` 成为以后扩展的唯一窗口类。  
这一步学会了：**类 + 绑定方法作为 Callable**，以及把生命周期交给类管理。

---

## 第 3 步：搭出编辑器的“壳”

### 🎯 目标

在 `TxtEditorWindow.build()` 里创建并摆放所有控件：工具栏、路径框、状态栏、左侧可隐藏的侧栏面板、历史/最近列表与右侧 `TextEdit`；这一阶段先不接业务逻辑。

### 🧩 `TxtEditorWindow` 增加字段和 `_n/_place` 辅助方法

```jadeer
from jadeer.godot import Vector2, control_create, button_create, label_create
from jadeer.godot import line_edit_create, text_edit_create, item_list_create, panel_create
from jadeer.godot import add_child, control_set_position, control_set_size

class TxtEditorWindow:
    var nodes: Array[int] = []
    var stage: int = 0
    var sidebar: int = 0
    var path_edit: int = 0
    var new_btn: int = 0
    var open_btn: int = 0
    var save_btn: int = 0
    var sidebar_btn: int = 0
    var editor: int = 0
    var status_label: int = 0
    var recent_list: int = 0
    var history_list: int = 0
    var preview_label: int = 0

    func _n(h: int) -> int:
        self.nodes.append(h)
        return h

    func _place(h: int, x: float, y: float, w: float, hgt: float) -> void:
        control_set_position(h, Vector2.new(x, y))
        control_set_size(h, Vector2.new(w, hgt))
```

`_n` 把每个 shim 句柄记下来，退出时统一 `node_destroy`；`_place` 统一设置绝对位置与大小。布局数字来自最终 720×480 设计：工具栏 y=8、状态栏 y=44、内容 y=74、编辑区 h=398，侧栏 x=8/w=206，有侧栏时编辑区 x=222/w=490、隐藏时 x=8/w=704。

### 🧩 在 `build()` 中创建控件树

逐步加入以下几组（完整代码见 `app/txt_editor_window.jde` 的 `build()`）：

```jadeer
func build() -> void:
    self.root = get_root()
    window_set_title(self.root, "Jadeer TXT Editor — Godot 4.8")
    window_set_size(self.root, 720, 480)
    self.stage = self._n(control_create())
    self._place(self.stage, 0.0, 0.0, 720.0, 480.0)
    add_child(self.root, self.stage)

    # 工具栏：6 个按钮 + 路径框
    self.new_btn = self._n(button_create("新建"))
    self._place(self.new_btn, 8.0, 8.0, 52.0, 30.0)
    add_child(self.stage, self.new_btn)
    self.open_btn = self._n(button_create("打开"))
    self._place(self.open_btn, 64.0, 8.0, 52.0, 30.0)
    add_child(self.stage, self.open_btn)
    # ...保存/撤销/重做/隐藏侧栏按钮同样三行...
    self.path_edit = self._n(line_edit_create("notes.txt"))
    self._place(self.path_edit, 390.0, 8.0, 322.0, 30.0)
    add_child(self.stage, self.path_edit)

    # 状态栏
    self.status_label = self._n(label_create("准备就绪"))
    self._place(self.status_label, 8.0, 44.0, 704.0, 22.0)
    add_child(self.stage, self.status_label)

    # 侧栏：Panel + 最近/历史 ItemList + 预览 Label
    self.sidebar = self._n(panel_create())
    self._place(self.sidebar, 8.0, 74.0, 206.0, 398.0)
    add_child(self.stage, self.sidebar)
    # ...在 sidebar 内按 (8, 6, 190, 22) 等位置放置标题/列表...

    # 编辑区
    self.editor = self._n(text_edit_create(""))
    self._place(self.editor, 222.0, 74.0, 490.0, 398.0)
    add_child(self.stage, self.editor)

    self._update_status()
```

本步先只创建控件；信号和按钮回调会在接下来两步逐个接入。

### ▶ 运行检查

窗口不再一闪而过，而是显示 720×480 的编辑器外壳：顶部工具栏、路径框、空白编辑区与左侧两个空列表。关闭窗口后输出 `godot_txt_editor: ok`。

✅ **检查点**：能看到完整布局、中文标题与“新建/打开/保存/撤销/重做/隐藏侧栏”按钮。  
这一步学会了：`Control` 显式布局、`Panel` 嵌套、`TextEdit/ItemList/LineEdit` 的创建与挂接。

---

## 第 4 步：让文本编辑“有状态”并加上 `Document`

### 🎯 目标

把文档数据从 UI 分离到 `Document` 类，并让按钮与状态栏开始工作：编辑文本、撤销/重做、New/Open/Save 的基本流程。

### 🧩 新增 `app/document.jde`（先写基础部分）

```jadeer
from std.fs import exists as file_exists, is_file, read_text, write_text

class Document:
    var path: String = "notes.txt"
    var text: String = ""
    var dirty: bool = false

    func _init(initial_path: String) -> void:
        self.path = initial_path

    func set_text(new_text: String) -> void:
        self.text = new_text
        self.dirty = true

    func chars() -> int:
        return len(self.text)

    func lines() -> int:
        return self.text.split("\n").size()

    func words() -> int:
        var count: int = 0
        var lines_arr: Array[String] = self.text.split("\n")
        for line in lines_arr:
            var tokens: Array[String] = line.trim().split(" ")
            for tok in tokens:
                if len(tok) > 0:
                    count = count + 1
        return count
```

`Document` 完全不知道 Godot 控件；`set_text` 是“用户改了编辑器内容”的唯一入口。

### 🧩 `TxtEditorWindow` 持有 `Document` 并接上 `text_changed`

```jadeer
from app.document import Document
from jadeer.godot import ui_on_pressed, ui_on_text_changed, set_string, get_string
from jadeer.godot import call0

class TxtEditorWindow:
    var document: Document = Document.new("notes.txt")

    func _init(doc: Document) -> void:
        self.document = doc

    func _update_status() -> void:
        var p: String = get_string(self.path_edit, "text").trim()
        var mark: String = ""
        if self.document.dirty:
            mark = " *"
        var msg: String = "文件: " + p + mark + "  |  行: " + String(self.document.lines()) + "  字符: " + String(self.document.chars()) + "  词: " + String(self.document.words()) + "  |  历史版本: " + String(self.document.history_count())
        set_string(self.status_label, "text", msg)

    func on_editor_changed() -> void:
        var current: String = get_string(self.editor, "text")
        if current != self.document.text:
            self.document.set_text(current)
        self._update_status()

    func on_new_pressed() -> void:
        self.document.new_document()
        set_string(self.path_edit, "text", "notes.txt")
        set_string(self.editor, "text", "")
        self._update_status()

    func on_undo_pressed() -> void:
        call0(self.editor, "undo")
        self._update_status()

    func on_redo_pressed() -> void:
        call0(self.editor, "redo")
        self._update_status()
```

在 `build()` 末尾注册：

```jadeer
ui_on_text_changed(self.editor, self.on_editor_changed)
ui_on_pressed(self.new_btn, self.on_new_pressed)
ui_on_pressed(self.undo_btn, self.on_undo_pressed)
ui_on_pressed(self.redo_btn, self.on_redo_pressed)
```

`main.jde` 改为：

```jadeer
var document: Document = Document.new("notes.txt")
var window: TxtEditorWindow = TxtEditorWindow.new(document)
```

### ▶ 运行检查

- 点击 `TextEdit` 输入 `hello`：状态栏 `*` 出现、字符数/行数/词数变化。
- 点击「撤销」/「重做」：文本恢复/重做，状态同步。
- 点击「新建」：编辑器清空，状态栏归零。

✅ **检查点**：文本编辑、撤销/重做、New 按钮与状态栏联动正常。  
这一步学会了：**模型（Document）与视图（TxtEditorWindow）分离**，以及 `ui_on_text_changed`/`ui_on_pressed` 绑定方法。

---

## 第 5 步：打开与保存 TXT 文件

### 🎯 目标

让「打开」「保存」按钮真正读写磁盘，并显示成功/失败状态。

### 🧩 给 `Document` 加文件读写（先不接历史快照）

```jadeer
func new_document() -> void:
    self.path = "notes.txt"
    self.text = ""
    self.dirty = false

func open_file(disk_path: String) -> bool:
    if len(disk_path) == 0:
        return false
    if not file_exists(disk_path) or not is_file(disk_path):
        return false
    self.path = disk_path
    self.text = read_text(disk_path)
    self.dirty = false
    return true

func save_file(disk_path: String) -> String:
    if len(disk_path) == 0:
        return ""
    write_text(disk_path, self.text)
    self.path = disk_path
    self.dirty = false
    return "ok"
```

### 🧩 给 `TxtEditorWindow` 加打开/保存回调

```jadeer
func on_open_pressed() -> void:
    var path: String = get_string(self.path_edit, "text").trim()
    if not self.document.open_file(path):
        set_string(self.status_label, "text", "无法打开：文件不存在 " + path)
        self._say("txt-editor: open-missing " + path)
        return
    set_string(self.editor, "text", self.document.text)
    self._update_status()
    self._say("txt-editor: loaded " + path + " chars=" + String(len(self.document.text)))

func on_save_pressed() -> void:
    var path: String = get_string(self.path_edit, "text").trim()
    if len(path) == 0:
        set_string(self.status_label, "text", "无法保存：路径为空")
        return
    self.document.set_text(get_string(self.editor, "text"))
    self.document.save_file(path)
    self._update_status()
    self._say("txt-editor: saved " + path + " chars=" + String(len(self.document.text)))
```

在 `build()` 注册：

```jadeer
ui_on_pressed(self.open_btn, self.on_open_pressed)
ui_on_pressed(self.save_btn, self.on_save_pressed)
```

### ▶ 运行检查

1. 在路径框输入 `notes.txt`（或绝对路径 `C:\temp\note.txt`），编辑区写 `Hello TXT`。
2. 点击「保存」→ 状态栏 `*` 消失，日志出现 `txt-editor: saved ...`。
3. 用记事本/编辑器确认文件存在；修改编辑器内容后点「打开」→ 恢复磁盘内容，日志 `txt-editor: loaded ...`。
4. 输入不存在的路径点「打开」→ 状态栏显示无法打开，不崩溃。

✅ **检查点**：可以新建/编辑/保存/重新加载一个 TXT 文件。  
这一步学会了：`std.fs` 的 `read_text/write_text`、`get_string/set_string` 与 `LineEdit` 路径输入。

---

## 第 6 步：加上快捷键

### 🎯 目标

不点按钮也能操作：Ctrl+S 保存、Ctrl+O 打开、Ctrl+N 新建、Ctrl+B 隐藏/显示侧栏。

### 🧩 给 `TxtEditorWindow` 加输入回调

```jadeer
from jadeer.godot import ui_on_input
from jadeer.godot import input_event_get_class, input_event_is_pressed, input_event_is_echo
from jadeer.godot import input_event_keycode, input_event_physical_keycode, input_event_ctrl_pressed

func on_input(event: int) -> void:
    if input_event_get_class(event) != "InputEventKey":
        return
    if not input_event_is_pressed(event) or input_event_is_echo(event):
        return
    if not input_event_ctrl_pressed(event):
        return
    var kc: int = input_event_keycode(event)
    var pkc: int = input_event_physical_keycode(event)
    if kc == 83 or pkc == 83:      # S
        self.on_save_pressed()
    elif kc == 79 or pkc == 79:    # O
        self.on_open_pressed()
    elif kc == 78 or pkc == 78:    # N
        self.on_new_pressed()
    # Ctrl+B 切换侧栏会在第 8 步加入
```

在 `build()` 注册一行：

```jadeer
ui_on_input(self.on_input)
```

### ▶ 运行检查

- 打开文件后按 `Ctrl+S`，日志出现 `txt-editor: saved ...`。
- 修改内容后按 `Ctrl+O`，内容恢复为磁盘上的内容。
- 按 `Ctrl+N` 清空到新文档。
- 按住 Ctrl 再按 S 只触发一次（`echo` 过滤）；普通输入文字不会被当成快捷键。

✅ **检查点**：按钮和快捷键调用的是同一个 `on_save_pressed`/`on_open_pressed`，没有重复逻辑。  
这一步学会了：`ui_on_input`、`InputEventKey` 属性读取、修饰键判断与 `keycode/physical_keycode` 双匹配。

---

## 第 7 步：保存时自动留下历史版本

### 🎯 目标

每次保存都给文件留下一个版本；侧栏能看到历史列表、单击预览、双击/按钮恢复旧版本。

### 🧩 新增 `app/history_store.jde`

```jadeer
from std.fs import exists as file_exists, is_dir, read_text, write_text, mkdir, list_dir

const HISTORY_SUFFIX: String = ".history"

class HistoryStore:
    var names: Array[String] = []

    func history_dir(path: String) -> String:
        return path + HISTORY_SUFFIX

    func refresh(path: String) -> void:
        self.names = []
        var hdir: String = self.history_dir(path)
        if file_exists(hdir) and is_dir(hdir):
            var raw: Array[String] = list_dir(hdir)
            raw.sort()
            for name in raw:
                if name.ends_with(".txt"):
                    self.names.append(name)

    func count() -> int:
        return self.names.size()

    func name_at(index: int) -> String:
        if index < 0 or index >= self.names.size():
            return ""
        return self.names[index]

    func has_index(index: int) -> bool:
        return index >= 0 and index < self.names.size()

    func read_at(path: String, index: int) -> String:
        if not self.has_index(index):
            return ""
        var hfile: String = self.history_dir(path) + "\\" + self.names[index]
        if not file_exists(hfile):
            return ""
        return read_text(hfile)

    func snapshot(path: String, text: String) -> String:
        self.refresh(path)
        var hdir: String = self.history_dir(path)
        mkdir(hdir, true)
        var next: int = self.names.size() + 1
        var name: String = "v" + String(100000 + next).substr(1) + ".txt"
        write_text(hdir + "\\" + name, text)
        self.refresh(path)
        return name
```

### 🧩 让 `Document` 拥有 `HistoryStore`

```jadeer
from app.history_store import HistoryStore

class Document:
    # ...已有 path/text/dirty ...
    var history: HistoryStore = HistoryStore.new()

    func _init(initial_path: String) -> void:
        self.path = initial_path
        self.history.refresh(self.path)

    func history_count() -> int:
        return self.history.count()

    func history_name(index: int) -> String:
        return self.history.name_at(index)

    func save_file(disk_path: String) -> String:
        if len(disk_path) == 0:
            return ""
        write_text(disk_path, self.text)
        self.path = disk_path
        self.dirty = false
        return self.history.snapshot(disk_path, self.text)

    func restore_history(index: int) -> bool:
        if not self.history.has_index(index):
            return false
        self.text = self.history.read_at(self.path, index)
        self.dirty = true
        return true

    func preview_history(index: int) -> String:
        if not self.history.has_index(index):
            return ""
        var t: String = self.history.read_at(self.path, index)
        if len(t) > 500:
            return t.substr(0, 500) + "\n…"
        return t
```

### 🧩 侧栏历史列表：刷新、预览、恢复

```jadeer
from jadeer.godot import ui_on_item_list_selected, ui_on_item_list_activated
from jadeer.godot import item_list_add_item

func _refresh_history() -> void:
    call0(self.history_list, "clear")
    self.selected_history = -1
    self.document.refresh_history()
    for i in range(self.document.history_count()):
        var name: String = self.document.history_name(i)
        var idx: int = item_list_add_item(self.history_list, name)
    set_string(self.preview_label, "text", "（选择历史版本以预览）")
    self._update_status()

func on_history_selected(index: int) -> void:
    self.selected_history = index
    set_string(self.preview_label, "text", self.document.preview_history(index))

func on_history_activated(index: int) -> void:
    if self.document.restore_history(index):
        set_string(self.editor, "text", self.document.text)
        self.selected_history = index
        self._update_status()
        self._say("txt-editor: restored " + self.document.history_name(index))

func on_restore_pressed() -> void:
    self.on_history_activated(self.selected_history)
```

在 `build()` 末尾注册：

```jadeer
ui_on_item_list_selected(self.history_list, self.on_history_selected)
ui_on_item_list_activated(self.history_list, self.on_history_activated)
ui_on_pressed(self.restore_btn, self.on_restore_pressed)
self._refresh_history()
```

保存/打开成功后调用 `self._refresh_history()`，让列表跟当前文件同步。

### ▶ 运行检查

1. 打开 `notes.txt`，写 `版本 1`，保存 → 侧栏历史出现 `v00001.txt`。
2. 改成 `版本 2`，保存 → 出现 `v00002.txt`。
3. 单击 `v00001.txt` → 下方预览显示 `版本 1`；双击或点「恢复所选版本」→ 编辑区变成 `版本 1`（状态栏出现 `*`）。
4. 再次保存 → 产生 `v00003.txt`；磁盘文件是 `版本 1`。

✅ **检查点**：历史目录 `<file>.history/vNNNNN.txt` 自动产生；预览不修改编辑区；恢复后只有保存才产生新版本。  
这一步学会了：**持久化格式独立为 HistoryStore**、`call0(list,"clear")`、`ItemList` 的信号区别（单击选中 vs 双击激活）。

---

## 第 8 步：最近访问文件与可隐藏侧栏

### 🎯 目标

侧栏显示最近打开/保存过的文件；按「隐藏侧栏」或 Ctrl+B 时侧栏消失，编辑器变宽；再按一次恢复。

### 🧩 新增 `app/recent_files.jde`

```jadeer
class RecentFiles:
    var entries: Array[String] = []

    func remember(path: String) -> void:
        if len(path) == 0:
            return
        var next: Array[String] = []
        next.append(path)
        for item in self.entries:
            if item != path:
                next.append(item)
        self.entries = next

    func count() -> int:
        return self.entries.size()

    func get(index: int) -> String:
        if index < 0 or index >= self.entries.size():
            return ""
        return self.entries[index]
```

在 `TxtEditorWindow` 增加 `var recent: RecentFiles = RecentFiles.new()` 和 `_init(doc, recent_files)`；`Document.open_file`/`save_file` 成功后：

```jadeer
self.recent.remember(path)
self._refresh_recent_list()
```

刷新和回调：

```jadeer
func _refresh_recent_list() -> void:
    call0(self.recent_list, "clear")
    for i in range(self.recent.count()):
        var idx: int = item_list_add_item(self.recent_list, self.recent.get(i))

func on_recent_activated(index: int) -> void:
    var path: String = self.recent.get(index)
    if len(path) > 0:
        set_string(self.path_edit, "text", path)
        self.on_open_pressed()
```

在 `build()` 注册：

```jadeer
ui_on_item_list_activated(self.recent_list, self.on_recent_activated)
self._refresh_recent_list()
```

### 🧩 可隐藏侧栏

```jadeer
func _toggle_sidebar() -> void:
    self.sidebar_visible = not self.sidebar_visible
    object_set_bool(self.sidebar, "visible", self.sidebar_visible)
    if self.sidebar_visible:
        self._place(self.editor, 222.0, 74.0, 490.0, 398.0)
        set_string(self.sidebar_btn, "text", "隐藏侧栏")
    else:
        self._place(self.editor, 8.0, 74.0, 704.0, 398.0)
        set_string(self.sidebar_btn, "text", "显示侧栏")
    self._update_status()

func on_sidebar_pressed() -> void:
    self._toggle_sidebar()
```

在 `build()` 注册 `ui_on_pressed(self.sidebar_btn, self.on_sidebar_pressed)`；在 `on_input` 的 `elif` 链中加入：

```jadeer
elif kc == 66 or pkc == 66:   # B
    self._toggle_sidebar()
```

### ▶ 运行检查

- 打开不同文件后，最近访问列表按最近使用排序并去重；双击列表项可重新打开。
- 点「隐藏侧栏」：侧栏消失，编辑区从 x=222/w=490 扩到 x=8/w=704，按钮文字变为「显示侧栏」。
- 再点一次恢复；Ctrl+B 效果相同。

✅ **检查点**：侧栏可隐藏、最近文件可双击打开；没有重新创建控件，只是修改 `visible` 与编辑器几何。  
这一步学会了：`Control.visible`、`control_set_position/size` 的显式布局与 MRU 数据分离。

---

## 第 9 步：换上小清新浅色主题

### 🎯 目标

不再使用 Godot 默认深色配色：加入 `EditorTheme`，统一背景、按钮、输入框、编辑区、列表、焦点环与中文字体。

### 🧩 新增 `app/editor_theme.jde`

先定义配色常量（完整的 `COL_*` 与 `_box` 辅助函数见最终文件）：

```jadeer
from jadeer.godot import theme_new, font_load_dynamic, theme_set_default_font
from jadeer.godot import theme_set_default_font_size, theme_set_color, theme_set_font_size
from jadeer.godot import theme_set_stylebox, stylebox_flat_new
from jadeer.godot import stylebox_flat_set_bg_color, stylebox_flat_set_border_color
from jadeer.godot import stylebox_flat_set_corner_radius_all, stylebox_flat_set_border_width_all
from jadeer.godot import stylebox_flat_set_content_margin_all, control_set_theme
from jadeer.godot import control_add_theme_stylebox_override, object_release, Color

const COL_BG: Color = Color.new(0.953, 0.973, 0.961, 1.0)
const COL_CARD: Color = Color.new(1.0, 1.0, 1.0, 1.0)
const COL_TEXT: Color = Color.new(0.18, 0.25, 0.27, 1.0)
const COL_ACCENT: Color = Color.new(0.86, 0.95, 0.92, 1.0)
const COL_BORDER: Color = Color.new(0.74, 0.85, 0.81, 1.0)
const COL_FOCUS: Color = Color.new(0.35, 0.65, 0.59, 1.0)

class EditorTheme:
    var theme_handle: int = 0
    var font_handle: int = 0
    var styleboxes: Array[int] = []

    func install(stage: int) -> void:
        self.theme_handle = theme_new()
        if file_exists("C:\\Windows\\Fonts\\msyh.ttc"):
            self.font_handle = font_load_dynamic("C:\\Windows\\Fonts\\msyh.ttc")
            theme_set_default_font(self.theme_handle, self.font_handle)
        theme_set_default_font_size(self.theme_handle, 14)
        # ...用 _box(...) 创建 Button/LineEdit/TextEdit/ItemList 的 StyleBoxFlat...
        control_set_theme(stage, self.theme_handle)
```

接着在 `build()` 里：

```jadeer
self.theme.install(self.stage)
var background: int = self._n(panel_create())
self._place(background, 0.0, 0.0, 720.0, 480.0)
add_child(self.stage, background)
self.theme.style_background(background)
# ...创建 sidebar 后：
self.theme.style_sidebar(self.sidebar)
```

`EditorTheme` 负责释放全部资源；`cleanup()` 中在销毁节点后调用 `self.theme.release()`。完整实现（包含按钮五态、LineEdit/TextEdit/ItemList 样式、焦点环、侧栏卡片）见 [app/editor_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/editor_theme.jde)。

### ▶ 运行检查

窗口变为浅薄荷色背景、白色卡片侧栏、薄荷绿按钮与白色编辑区，中文按钮和文本清晰显示。

![浅色薄荷主题：白色侧栏、薄荷按钮、近白编辑区](/assets/txt-editor-light-history.png)

✅ **检查点**：主题颜色生效、按钮 hover/pressed/focus 有层次、侧栏与背景区分明显、中文正常显示。  
这一步学会了：用 `StyleBoxFlat` + Theme 统一整套 UI，而不是逐控件改颜色；主题/字体资源集中释放。

---

## 第 10 步：加入自动演示与真实窗口测试

### 🎯 目标

让成品可以自动验收（不依赖人工点鼠标），并确认没有句柄/订阅泄漏。

### 🧩 给 `TxtEditorWindow` 加 demo 状态机

关键思路：`on_process` 每帧推进一个很短的演示；它通过 `ui_emit_signal(按钮, UI_SIGNAL_BUTTON_PRESSED)` 触发**真实按钮回调**，而不是直接调用内部方法。脚本通过 `go.txt`、`go2.txt` 控制节奏并抓图。

```jadeer
func on_process() -> void:
    if not self.demo_mode:
        return
    self._demo_step()

func _demo_step() -> void:
    if not self.demo_started:
        if not file_exists(self.demo_dir + "\\go.txt"):
            return
        self.demo_started = true
    # ...按帧执行：
    # 设置路径与第一版内容 → ui_emit_signal(save_btn, UI_SIGNAL_BUTTON_PRESSED)
    # 检查磁盘/历史 → 保存第二版 → 打印 demo save2 ok
    # 等待 go2.txt → 触发 open_btn → 隐藏/显示侧栏 → _restore_history(0)
    # → 打印 demo ok → ui_request_quit()
```

完整状态机见 [app/txt_editor_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/app/txt_editor_window.jde) 的 `_demo_step`。`main.jde` 解析 `--demo <dir>`，成功退出前打印 `godot_txt_editor: ok`。

### 🧩 清理资源

`ui_run` 返回后按相反顺序释放全部 shim 节点句柄：

```jadeer
func cleanup() -> void:
    var i: int = self.nodes.size() - 1
    while i >= 0:
        node_destroy(self.nodes[i])
        i = i - 1
    node_destroy(self.root)
    self.theme.release()
    self._say("txt-editor: live-before-shutdown=" + String(live_handle_count()) + " subs=" + String(ui_subscription_count()) + " input_handlers=" + String(ui_input_handler_count()))
```

### ▶ 运行真实窗口烟雾测试

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_txt_editor_smoke.ps1
```

预期结果：

```text
built ...txt_editor.jbc (161867 bytes)
window title confirmed; screenshot colours=80
godot_txt_editor_smoke: ok; exit=0; history=2; screenshotColours=80
GODOT_TXT_EDITOR_SMOKE_PASS
```

测试会抓两张真实截图：

- [screenshot-window.png](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/screenshot-window.png) — 初始窗口
- [screenshot-history.png](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_txt_editor/screenshot-history.png) — 保存两版后的历史界面

✅ **检查点**：`GODOT_TXT_EDITOR_SMOKE_PASS`，退出码 0，`live-before-shutdown=0`，历史文件 `v00001.txt` / `v00002.txt` 内容正确。

---

## 完成！你做出了什么

你现在完成了一个真正可用的 TXT 编辑器，并且理解了这些关键模式：

```text
main.jde                     组合根：只解析参数、组装对象、生命周期
app/document.jde             Document：路径/文本/dirty/打开保存/历史操作
app/history_store.jde        HistoryStore：<file>.history/vNNNNN.txt 快照
app/recent_files.jde         RecentFiles：MRU 去重列表
app/editor_theme.jde         EditorTheme：浅色薄荷 Theme + 字体 + StyleBox 资源释放
app/txt_editor_window.jde    TxtEditorWindow：控件、绑定方法 Callback、输入、demo
```

每加一个功能只动一个类或一个方法：加历史只改 `HistoryStore` + `Document`，加主题只改 `EditorTheme`，加新按钮只在 `TxtEditorWindow.build()` 里创建并绑定 `self.on_*`。这比把所有逻辑堆在一个文件里更容易测试和扩展。

## 继续挑战

- 把 `RecentFiles` 写入 `recent_files.txt`，重启后仍显示最近文件
- 增加「另存为」按钮与 `FileDialog`（`file_dialog_create`、`ui_on_file_selected`）
- 在 `HistoryStore.snapshot` 中只保留最近 10 个版本
- 用 `TabContainer` 支持同时编辑多个 `Document`
- 增加未保存关闭提醒（`on_close_requested` 中检查 `document.dirty`）
- 使用 `RichTextLabel` 显示当前选中历史版本的差异

## 常见问题

**窗口一闪而过？**  
第 1 步的 `on_process` 会调用 `ui_request_quit()`；到第 3 步后就不应再自动退出，除非 demo 模式完成。

**为什么最后不把完整源码一次性贴出来？**  
因为这篇教程的重点是逐步搭建；最终文件在仓库里，每一步新增的代码已经覆盖全部关键逻辑。遇到不一致时对照[示例目录](https://github.com/DeerLuuu/jadeer-godot/tree/main/examples/godot_txt_editor) 或本地 `examples/godot_txt_editor/`。

**`ui_run` 可以调用两次吗？**  
不能。每个进程只调用一次 `ui_run`；需要重新开始请重启进程。

**为什么用绝对布局而不是容器？**  
为了隐藏侧栏时直接修改编辑器位置与宽度，并精确演示 `control_set_position/size`。真实应用可改用 `HBoxContainer` / `SplitContainer`，但逻辑层（Document/HistoryStore/RecentFiles）不需要改变。

**为什么状态栏有时右侧被截断？**  
状态标签宽度固定为 704px；长路径会超出。可把状态栏改成省略号或缩短路径显示，作为界面练习。

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[工具与诊断](/docs/cli-diagnostics/)。
