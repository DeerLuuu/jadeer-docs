---
title: 示例教程：用 jadeer.godot 写一个 TXT 编辑器
description: 用类分层组织一个真实 LibGodot 4.8 窗口应用：Document、HistoryStore、RecentFiles、EditorTheme 与 TxtEditorWindow 各司其职；实现保存/加载、自动历史版本、可隐藏侧边栏、最近访问、版本预览、撤销重做与快捷键，并使用浅色薄荷主题。包含界面截图、类设计图、逐类讲解与全部源码。
section: 工程与参考
order: 11
updated: 2026-12-28
---

本篇是一个**完整、多文件、按职责分层的可运行示例**：用 `jadeer.godot` 的 UI、Theme、Input System 与 stdlib 写一个真正的 TXT 编辑器。源码在 `examples/godot_txt_editor/`，窗口 fixture 在 `examples/godot_txt_editor_project/`，真实窗口自测是 `scripts/godot_txt_editor_smoke.ps1`。

如果你还没有安装扩展，请先阅读 [jadeer.godot：接入 Godot](/docs/jadeer-godot/) 与 [扩展与可选库](/docs/extensions/)。

## 界面截图

![Jadeer TXT 编辑器：720×480 窗口，左侧可隐藏侧栏显示最近访问文件与历史版本 v00001/v00002，右侧编辑区显示 Second version 中文](/assets/txt-editor-light-history.png)

*图 1：真实运行窗口（720×480，DPI-aware 抓图，浅色薄荷主题）。演示自测保存两版后，侧栏历史列表出现 `v00001.txt` / `v00002.txt`，最近访问列表记录当前文件；编辑区显示第二版中文内容。*

![Jadeer TXT 编辑器初始窗口：工具栏、路径框、状态栏、侧栏与编辑区](/assets/txt-editor-light-window.png)

*图 2：刚打开窗口时的布局：顶部工具栏（新建/打开/保存/撤销/重做/隐藏侧栏 + 路径框）、状态栏、左侧最近访问/历史版本/版本预览/恢复按钮与右侧 TextEdit 编辑区。两张截图均来自 `scripts/godot_txt_editor_smoke.ps1` 的真实窗口运行。*

## 功能清单

| 功能 | 负责类 / 实现 |
|---|---|
| 新建 / 打开 / 保存 TXT | `TxtEditorWindow` 调用 `Document`，`Document` 用 `std.fs.read_text/write_text` |
| 文本编辑、撤销 / 重做 | `TxtEditorWindow` 持有 `TextEdit`；按钮调用 `TextEdit.undo()/redo()` |
| 自动历史版本 | `HistoryStore`：每次 `Document.save_file` 写入 `<file>.history/vNNNNN.txt` |
| 历史版本预览 / 恢复 | `TxtEditorWindow` 的 `HistoryStore` 列表回调调用 `Document.preview_history/restore_history` |
| 最近访问文件 | `RecentFiles`：MRU 去重列表，`TxtEditorWindow` 侧栏 `ItemList` 展示 |
| 可隐藏侧栏 | `TxtEditorWindow._toggle_sidebar()` 改 `visible`，隐藏时编辑器从 x=222/宽 490 扩展到 x=8/宽 704 |
| 状态栏统计 | `Document.lines/chars/words` + `TxtEditorWindow._update_status()` |
| 输入快捷键 | `TxtEditorWindow.on_input(InputEvent)`：Ctrl+S/O/N/B 调绑定方法 |
| 中文界面与浅色主题 | `EditorTheme`：浅色薄荷 `Theme`（StyleBoxFlat/颜色/圆角/焦点环）+ `FontFile.load_dynamic_font(msyh.ttc)` |
| 演示自测 | `TxtEditorWindow` 的 `_demo_step()`：`go.txt` → 保存两版 → `go2.txt` → 加载/侧栏/恢复/退出 |

## 类设计：不再是一整块脚本

示例刻意把**纯模型逻辑**、**持久化格式**、**主题资源**和**Godot UI/控制器**拆成五个类加一个入口文件：

```text
examples/godot_txt_editor/
├── main.jde                       composition root：解析参数、组装对象、ui_run、shutdown
├── jadeer.json                    {"semaRoot":"."}，项目模式入口
└── app/
    ├── history_store.jde          HistoryStore    版本目录格式与快照
    ├── document.jde               Document        文档状态与文件/历史用例
    ├── recent_files.jde           RecentFiles     MRU 最近访问列表
    ├── editor_theme.jde           EditorTheme     程序化主题/中文字体资源
    └── txt_editor_window.jde      TxtEditorWindow UI 节点、控件、信号、demo 状态机
```

依赖方向（无环）：

```text
main.jde
  ├── Document ───────────────► HistoryStore
  ├── RecentFiles
  └── TxtEditorWindow ────────► Document, RecentFiles, EditorTheme
                                  │
                                  └── jadeer.godot（高层 UI/Theme/Input 门面）
```

### 为什么这样分

- **Document** 不知道 Godot 控件，也不依赖 `jadeer.godot`；它只描述“当前文件路径、文本、是否未保存、历史版本操作”。可以单独写 headless 测试。
- **HistoryStore** 不知道编辑器窗口，只管理 `<file>.history` 目录布局、枚举、快照和读取；文件 I/O 全用 `std.fs`。
- **RecentFiles** 是纯内存 MRU（本次会话）；不接触 UI，也不碰磁盘。
- **EditorTheme** 把 Godot Theme/Font 句柄和释放责任集中在一个类中；若系统缺少 `msyh.ttc` 则 install 自动降级为默认主题。
- **TxtEditorWindow** 只做**视图 + 控制器**：创建/布局全部节点、注册信号与 `ui_on_input`、把请求转给模型，并在 demo 中驱动真实按钮信号。
- **main.jde** 是组合根：解析 `--demo <dir>`，`Document.new`、`RecentFiles.new`、`TxtEditorWindow.new(doc, recent, demo_mode, demo_dir)`，然后 `window.build()` → `ui_run(window.on_ready, window.on_process)` → `window.cleanup()` → `shutdown()`。

入口文件只剩 20 行左右的组装逻辑；每个类都可在教程下方“完整源码”里看到完整实现。

## 界面结构与布局

示例使用显式绝对布局（不用 Container 自动排序），这样隐藏侧栏时只需移动/改宽编辑器，不依赖容器重排，也方便讲解 transform/offset 语义。

```text
窗口 720×480（viewport 720×480，gl_compatibility，Godot 4.8）
┌──────────────────────────────────────────────────────────────────────┐
│ [新建][打开][保存][撤销][重做][隐藏侧栏] [路径 LineEdit 390..712]  y=8│
│ 状态栏：文件 / 行 / 字符 / 词 / 历史版本                           y=44│
├───────────────┬──────────────────────────────────────────────────────┤
│ 最近访问      │                                                      │
│ ItemList      │                TextEdit 编辑区                       │
│               │                x=222,w=490（有侧栏）                 │
│ 历史版本      │                或 x=8,w=704（隐藏侧栏）              │
│ ItemList      │                y=74,h=398                            │
│ 版本预览      │                                                      │
│ Label         │                                                      │
│ [恢复所选版本]│                                                      │
└───────────────┴──────────────────────────────────────────────────────┘
侧栏：x=8,y=74,w=206,h=398；子控件相对侧栏放置
```

节点树（在构建阶段创建并加入 `root Window → stage Control`）：

```text
Window (root)
└── stage Control (720×480)
    ├── Panel (background, theme.style_background)
    ├── Button ×6 + LineEdit (toolbar)
    ├── Label (status)
    ├── Panel (sidebar, theme.style_sidebar)
    │   ├── Label / ItemList (recent)
    │   ├── Label / ItemList (history)
    │   ├── Label (preview caption) / Label (preview)
    │   └── Button (restore)
    └── TextEdit (editor)
```

## 逐类实现讲解

### 1. HistoryStore：历史版本的所有权

`app/history_store.jde` 只依赖 `std.fs`：

```jadeer
from std.fs import exists as file_exists, is_dir, read_text, write_text, mkdir, list_dir

const HISTORY_SUFFIX: String = ".history"

class HistoryStore:
    var names: Array[String] = []
```

方法职责：

- `refresh(path)`：若 `<path>.history` 存在，`list_dir` 后筛选 `.txt`、排序存入 `names`；每次刷新是权威视图。
- `snapshot(path, text)`：确保目录（`mkdir(..., true)`），按 `names.size()+1` 生成 `v00001.txt` 形式名字，`write_text` 写入快照后刷新。
- `read_at(path, index)` / `name_at(index)` / `has_index(index)`：受限索引访问，供预览/恢复使用。
- `history_dir(path)`：唯一的路径规则入口，避免目录命名散落在 UI 里。

```jadeer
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

`String(100000 + next).substr(1)` 得到 5 位补零序号，因此字典序即版本序；保存失败时 `std.fs` 抛出错误，不产生半份状态更新。

### 2. Document：文档状态与用例

`app/document.jde` 导入 `HistoryStore`，拥有文档全部状态：

```jadeer
class Document:
    var path: String = "notes.txt"
    var text: String = ""
    var dirty: bool = false
    var history: HistoryStore = HistoryStore.new()
```

关键方法：

- `set_text(new_text)`：改文本并标脏（用户编辑）。
- `open_file(path) -> bool`：检查存在且是文件 → `read_text` → 更新路径/文本 → `dirty=false` → 刷新历史。失败返回 `false`，让视图显示状态栏错误。
- `save_file(path) -> String`：`write_text` → 更新路径/清脏 → `history.snapshot(path,text)` → 返回新版本文件名。
- `restore_history(index) -> bool`：从 `HistoryStore.read_at` 读回版本写入 `text` 并标脏；只有再次保存才产生新版本。
- `preview_history(index) -> String`：读取并可截断到 500 字符，专供侧栏预览；不改变文档状态/不标脏。
- `lines()/chars()/words()`：状态栏统计，按换行和空格做简单近似。

> `Document` 不含任何 Godot 导入；`Document.open_file`/`save_file` 是 headless 可测的逻辑。`restore_history` 读空版本也合法（空 TXT 是有效历史），所以不做“长度 0 即失败”的错误判断。

### 3. RecentFiles：MRU 去重

`app/recent_files.jde`：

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
```

每次打开或保存都会 `remember`；`TxtEditorWindow._refresh_recent_list()` 用 `call0(recent_list,"clear")` 清空 `ItemList`，再逐个 `item_list_add_item`。双击列表项触发 `on_recent_activated`，将路径写回路径框并调用 `_open_current()`。为了不让“最近访问”依赖原生对话框，示例使用工具栏路径 `LineEdit`。

### 4. EditorTheme：把浅色主题和资源句柄关在类里

`app/editor_theme.jde` 负责两件事：**一套统一的小清新浅色配色**与两个 Godot 资源句柄（`theme_handle`、`font_handle`）的生命周期。

配色集中定义为模块常量：

```jadeer
const COL_BG: Color = Color.new(0.953, 0.973, 0.961, 1.0)        # F3F8F5 背景
const COL_CARD: Color = Color.new(1.0, 1.0, 1.0, 1.0)            # FFFFFF 卡片
const COL_EDITOR: Color = Color.new(0.992, 0.998, 0.995, 1.0)    # FDFFFE 编辑区
const COL_TEXT: Color = Color.new(0.18, 0.25, 0.27, 1.0)         # 2E4045 文字
const COL_ACCENT: Color = Color.new(0.86, 0.95, 0.92, 1.0)       # DBF2EB 按钮
const COL_ACCENT_HOVER: Color = Color.new(0.77, 0.92, 0.88, 1.0) # C4EBE0
const COL_ACCENT_PRESS: Color = Color.new(0.66, 0.86, 0.81, 1.0) # A8DBD0
const COL_BORDER: Color = Color.new(0.74, 0.85, 0.81, 1.0)       # BCD9CF 边框
const COL_FOCUS: Color = Color.new(0.35, 0.65, 0.59, 1.0)        # 59A697 焦点
```

`install(stage)` 创建 `Theme`，加载 `msyh.ttc`（失败则退回默认字体），然后用 `StyleBoxFlat` 和 Theme API 设置各控件：

- `Panel` / `PanelContainer`：背景 `F3F8F5`；
- `Button`：normal / hover / pressed / focus / disabled 五套圆角 8 的 StyleBox，薄荷绿底、深石板色字、2px 焦点环；
- `LineEdit`：白色圆角输入框 + 焦点描边；
- `TextEdit`：近白编辑区、深色文字、浅绿色选区与焦点描边；
- `ItemList`：白色圆角列表、薄荷色选中行、深色文字；
- `Label`：深石板色文字；
- 侧栏与背景通过 `control_add_theme_stylebox_override` 分别覆盖为白色卡片 / 浅薄荷底。

```jadeer
func install(stage: int) -> void:
    self.theme_handle = theme_new()
    if file_exists(FONT_PATH):
        self.font_handle = font_load_dynamic(FONT_PATH)
        theme_set_default_font(self.theme_handle, self.font_handle)
    theme_set_default_font_size(self.theme_handle, FONT_SIZE)
    self.background_sb = self._box(COL_BG, COL_BG, 0, 0, 0.0)
    self.sidebar_sb = self._box(COL_CARD, COL_BORDER, 10, 1, 8.0)
    # ... Button / LineEdit / TextEdit / ItemList 的 stylebox 与颜色 ...
    control_set_theme(stage, self.theme_handle)

func style_background(panel: int) -> void:
    if self.theme_handle != 0 and self.background_sb != 0:
        control_add_theme_stylebox_override(panel, "panel", self.background_sb)

func style_sidebar(panel: int) -> void:
    if self.theme_handle != 0 and self.sidebar_sb != 0:
        control_add_theme_stylebox_override(panel, "panel", self.sidebar_sb)
```

`_box(bg, border, radius, border_width, margin)` 封装 `stylebox_flat_new()` + 四个 setter，并把每个 StyleBoxFlat 句柄记录到 `styleboxes` 数组。`release()` 在所有节点销毁后依次释放 `theme_handle`、`font_handle` 和全部 stylebox。`TxtEditorWindow.build()` 调用 `theme.install(stage)`、加入背景 `Panel` 后调用 `theme.style_background(background)`，并在创建侧栏 `Panel` 后调用 `theme.style_sidebar(sidebar)`；其余控件通过 Theme 继承自动得到样式。

这样 UI 不再使用 Godot 默认深色配色，整体呈现清爽的薄荷浅色主题；同时资源的创建/赋值/释放全部集中在 `EditorTheme` 类里。

### 5. TxtEditorWindow：视图 + 控制器

这是最大的类，但每段方法只做一件事：

- **构建** `build()`：创建 `stage`、`EditorTheme.install`、工具栏、路径框、状态栏、侧栏（Panel + 两个 ItemList + 预览 Label + 恢复按钮）和 `TextEdit`；使用 `_place()` 统一设置位置/尺寸。
- **绑定 Callable**：通过 `ui_on_pressed(self.on_*_pressed)`、`ui_on_text_changed(self.editor, self.on_editor_changed)`、`ui_on_item_list_selected/activated(self.history_list, self.on_* )`、`ui_on_close_requested(self.root, self.on_close_requested)`、`ui_on_input(self.on_input)` 注册，**用的是绑定方法 `self.method`，不是全局函数**。
- **文件操作**：`_open_current` 调 `Document.open_file`，成功才同步编辑器文本与列表；`_save_current` 先把编辑器文本交给 `Document.set_text` 再 `save_file`，因此保存内容永远来自当前编辑器。
- **历史与最近**：`_refresh_history` 从 `Document.refresh_history` 获取列表并填入 `ItemList`；`on_history_selected` 只预览；`on_history_activated`/恢复按钮才写回编辑器。
- **侧栏**：`_toggle_sidebar` 改 `visible` 并在 x=222/w=490 与 x=8/w=704 两套几何间切换；按钮文字与状态同步。
- **输入**：`on_input` 只处理 `InputEventKey` 的按下、非重复、Ctrl 按着的 S/O/N/B，并调用已经存在的私有方法，不重复实现保存逻辑。
- **demo**：`_demo_step` 通过 `ui_emit_signal(self.save_btn, UI_SIGNAL_BUTTON_PRESSED)` 等真实信号驱动自己，不直接绕过控件；保存第一版/第二版后检查磁盘与历史，再等待 `go2.txt` 让测试脚本抓图。

`ui_on_*` 回调只存在于 `ui_run` 内；`on_close_requested` 调 `ui_request_quit()`；`cleanup()` 倒序 `node_destroy` 自己的全部节点与 root，再 `theme.release()`，最后打印：

```text
txt-editor: live-before-shutdown=0 subs=0 input_handlers=0
```

### 6. main.jde：组合根与生命周期

`main.jde` 不包含任何 UI 代码，只负责：

1. 读取 `std.env.args()`：识别 `--demo <dir>`；
2. `Document.new("notes.txt")`、`RecentFiles.new()`、`TxtEditorWindow.new(document, recent, demo_mode, demo_dir)`；
3. `ui_init("examples/godot_txt_editor_project")` → `start()`；
4. `window.build()` → `ui_run(window.on_ready, window.on_process)`；
5. `window.cleanup()` → `shutdown()`；
6. demo 模式下确认 `window.demo_completed` 否则抛错；正常/成功都输出末行 `godot_txt_editor: ok`。

```jadeer
var document: Document = Document.new("notes.txt")
var recent: RecentFiles = RecentFiles.new()
var window: TxtEditorWindow = TxtEditorWindow.new(document, recent, demo_mode, demo_dir)
ui_init(PROJECT)
start()
window.build()
ui_run(window.on_ready, window.on_process)
window.cleanup()
shutdown()
```

把句柄释放放在 `ui_run` 之后、`shutdown` 之前，保证 `ui_subscription_count()` 和 `ui_input_handler_count()` 已归零，且 `live_handle_count()` 为 0。

## 关键流程

### 保存

```text
用户点「保存」/ Ctrl+S
→ ui_on_pressed / ui_on_input 回调 TxtEditorWindow.on_save_pressed / on_input
→ _save_current
   → Document.set_text(编辑器当前 text)
   → Document.save_file(路径)
       → std.fs.write_text
       → HistoryStore.snapshot → <path>.history/vNNNNN.txt
   → RecentFiles.remember
   → _refresh_recent_list / _refresh_history / _update_status
```

### 打开

```text
路径 LineEdit → 打开按钮 / Ctrl+O
→ Document.open_file(path) → read_text → 更新 path/text/dirty
→ 编辑器 set_string(editor,"text", document.text)
→ RecentFiles.remember → 刷新侧栏/状态栏
```

### 预览与恢复历史

```text
单击历史 ItemList → on_history_selected(index)
→ Document.preview_history(index) → 读取快照并截断 → preview_label

双击 / 「恢复所选版本」/ on_restore_pressed
→ Document.restore_history(index) → document.text = 快照, dirty=true
→ 编辑器 text = document.text → 下次保存产生新版本
```

### 隐藏侧栏

```text
「隐藏侧栏」按钮 / Ctrl+B
→ TxtEditorWindow._toggle_sidebar()
→ object_set_bool(sidebar,"visible", sidebar_visible)
→ control_set_position/size(editor, 222,74,490,398) 或 (8,74,704,398)
→ 按钮文字切到「显示侧栏」/「隐藏侧栏」
```

## 完整源码

以下六段分别对应示例目录中的六个源码文件，均与仓库文件一致；第一段是入口，其余为 `app/` 下的类。

```jadeer title="examples/godot_txt_editor/main.jde"
# examples/godot_txt_editor/main.jde — Jadeer TXT Editor entry point.
#
# AppKit-style separation (all pure Jadeer):
#   app/history_store.jde    HistoryStore   — <file>.history/vNNNNN.txt snapshots
#   app/document.jde         Document       — path/text/dirty + open/save/restore
#   app/recent_files.jde     RecentFiles    — MRU list for the sidebar
#   app/editor_theme.jde     EditorTheme    — optional Chinese font Theme
#   app/txt_editor_window.jde TxtEditorWindow — UI nodes, callbacks, demo state
#
# Normal mode: opens notes.txt. In the UI type a path in the toolbar, then use
# the buttons or Ctrl+S (save), Ctrl+O (open), Ctrl+N (new), Ctrl+B (sidebar).
#
# Demo/self-test mode (used by scripts/godot_txt_editor_smoke.ps1):
#   jadeer-vm <built.jbc> -- --demo <work-directory>
# waits for <work-directory>/go.txt, then saves two versions, loads the file,
# hides/shows the sidebar, restores v00001, and exits cleanly.

from std.env import args as program_args
from std.io import flush as flush_stdout

from jadeer.godot import ui_init, start, shutdown, ui_run

from app.document import Document
from app.recent_files import RecentFiles
from app.txt_editor_window import TxtEditorWindow

const PROJECT: String = "examples/godot_txt_editor_project"


func main() -> void:
    var argv: Array[String] = program_args()
    var demo_mode: bool = false
    var demo_dir: String = ""
    if len(argv) >= 2 and argv[0] == "--demo":
        demo_mode = true
        demo_dir = argv[1]

    var document: Document = Document.new("notes.txt")
    var recent: RecentFiles = RecentFiles.new()
    var window: TxtEditorWindow = TxtEditorWindow.new(document, recent, demo_mode, demo_dir)

    ui_init(PROJECT)
    start()
    window.build()
    ui_run(window.on_ready, window.on_process)
    window.cleanup()
    shutdown()
    if demo_mode and not window.demo_completed:
        print("txt-editor: FAIL demo did not complete")
        flush_stdout()
        raise ValueError.new("txt-editor: demo did not complete")
    print("godot_txt_editor: ok")
    flush_stdout()
```

```jadeer title="examples/godot_txt_editor/app/history_store.jde"
# HistoryStore — owns automatic version snapshots for one TXT file history.
#
# Layout: <file>.history/v00001.txt, v00002.txt, ...
# All public methods are pure Jadeer + std.fs; no Godot handles are stored.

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

```jadeer title="examples/godot_txt_editor/app/document.jde"
# Document — the text document model and its persistence/history rules.
#
# The UI never touches std.fs directly for document I/O: it asks Document to
# open, save, create a new document, or restore a snapshot. HistoryStore owns
# the <file>.history directory format; Document owns path/text/dirty state.

from std.fs import exists as file_exists, is_file, read_text, write_text
from app.history_store import HistoryStore


class Document:
    var path: String = "notes.txt"
    var text: String = ""
    var dirty: bool = false
    var history: HistoryStore = HistoryStore.new()

    func _init(initial_path: String) -> void:
        self.path = initial_path
        self.history.refresh(self.path)

    func set_text(new_text: String) -> void:
        self.text = new_text
        self.dirty = true

    func history_count() -> int:
        return self.history.count()

    func refresh_history() -> void:
        self.history.refresh(self.path)

    func history_name(index: int) -> String:
        return self.history.name_at(index)

    func new_document() -> void:
        self.path = "notes.txt"
        self.text = ""
        self.dirty = false
        self.history.refresh(self.path)

    func open_file(disk_path: String) -> bool:
        if len(disk_path) == 0:
            return false
        if not file_exists(disk_path) or not is_file(disk_path):
            return false
        self.path = disk_path
        self.text = read_text(disk_path)
        self.dirty = false
        self.history.refresh(self.path)
        return true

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
        var version_text: String = self.history.read_at(self.path, index)
        if len(version_text) == 0 and not self.history.has_index(index):
            return false
        self.text = version_text
        self.dirty = true
        return true

    func has_history(index: int) -> bool:
        return self.history.has_index(index)

    func preview_history(index: int) -> String:
        if not self.history.has_index(index):
            return ""
        var version_text: String = self.history.read_at(self.path, index)
        if len(version_text) > 500:
            return version_text.substr(0, 500) + "\n…"
        return version_text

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

```jadeer title="examples/godot_txt_editor/app/recent_files.jde"
# RecentFiles — session-scoped most-recently-used list of opened/saved paths.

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

```jadeer title="examples/godot_txt_editor/app/editor_theme.jde"
# EditorTheme — fresh light mint Theme for the TXT editor.
#
# All styling lives here: a light mint background, white cards/inputs, soft
# mint buttons, dark slate text, rounded corners and a visible focus ring.
# Theme uses only the high-level jadeer.godot Theme/StyleBoxFlat/Font API.
# If msyh.ttc is absent, the palette still applies and Godot's default font is
# used.

from std.fs import exists as file_exists
from jadeer.godot import theme_new, font_load_dynamic, theme_set_default_font
from jadeer.godot import theme_set_default_font_size, theme_set_color, theme_set_font_size
from jadeer.godot import theme_set_stylebox, stylebox_flat_new
from jadeer.godot import stylebox_flat_set_bg_color, stylebox_flat_set_border_color
from jadeer.godot import stylebox_flat_set_corner_radius_all, stylebox_flat_set_border_width_all
from jadeer.godot import stylebox_flat_set_content_margin_all, control_set_theme
from jadeer.godot import control_add_theme_stylebox_override, object_release, Color

const FONT_PATH: String = "C:\\Windows\\Fonts\\msyh.ttc"
const FONT_SIZE: int = 14

# Fresh light palette (soft mint / ivory / slate)
const COL_BG: Color = Color.new(0.953, 0.973, 0.961, 1.0)             # F3F8F5
const COL_CARD: Color = Color.new(1.0, 1.0, 1.0, 1.0)                 # FFFFFF
const COL_EDITOR: Color = Color.new(0.992, 0.998, 0.995, 1.0)        # FDFFFE
const COL_TEXT: Color = Color.new(0.18, 0.25, 0.27, 1.0)             # 2E4045
const COL_MUTED: Color = Color.new(0.40, 0.50, 0.52, 1.0)            # 667F85
const COL_ACCENT: Color = Color.new(0.86, 0.95, 0.92, 1.0)           # DBF2EB
const COL_ACCENT_HOVER: Color = Color.new(0.77, 0.92, 0.88, 1.0)     # C4EBE0
const COL_ACCENT_PRESS: Color = Color.new(0.66, 0.86, 0.81, 1.0)     # A8DBD0
const COL_BORDER: Color = Color.new(0.74, 0.85, 0.81, 1.0)           # BCD9CF
const COL_FOCUS: Color = Color.new(0.35, 0.65, 0.59, 1.0)            # 59A697
const COL_SELECTED: Color = Color.new(0.82, 0.94, 0.90, 1.0)         # D1F0E6
const COL_DISABLED: Color = Color.new(0.92, 0.94, 0.93, 1.0)         # EBEFED
const COL_TRANSPARENT: Color = Color.new(0.0, 0.0, 0.0, 0.0)


class EditorTheme:
    var theme_handle: int = 0
    var font_handle: int = 0
    var styleboxes: Array[int] = []
    var background_sb: int = 0
    var sidebar_sb: int = 0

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
        theme_set_default_font_size(self.theme_handle, FONT_SIZE)

        # ---- background / cards -------------------------------------------
        self.background_sb = self._box(COL_BG, COL_BG, 0, 0, 0.0)
        self.sidebar_sb = self._box(COL_CARD, COL_BORDER, 10, 1, 8.0)
        var panel_sb: int = self._box(COL_BG, COL_BG, 0, 0, 0.0)
        theme_set_stylebox(self.theme_handle, "panel", "Panel", panel_sb)
        theme_set_stylebox(self.theme_handle, "panel", "PanelContainer", panel_sb)

        # ---- buttons ------------------------------------------------------
        var btn_normal: int = self._box(COL_ACCENT, COL_BORDER, 8, 1, 5.0)
        var btn_hover: int = self._box(COL_ACCENT_HOVER, COL_BORDER, 8, 1, 5.0)
        var btn_press: int = self._box(COL_ACCENT_PRESS, COL_FOCUS, 8, 1, 5.0)
        var btn_focus: int = self._box(COL_TRANSPARENT, COL_FOCUS, 8, 2, 4.0)
        var btn_disabled: int = self._box(COL_DISABLED, COL_BORDER, 8, 1, 5.0)
        theme_set_stylebox(self.theme_handle, "normal", "Button", btn_normal)
        theme_set_stylebox(self.theme_handle, "hover", "Button", btn_hover)
        theme_set_stylebox(self.theme_handle, "pressed", "Button", btn_press)
        theme_set_stylebox(self.theme_handle, "focus", "Button", btn_focus)
        theme_set_stylebox(self.theme_handle, "disabled", "Button", btn_disabled)
        theme_set_color(self.theme_handle, "font_color", "Button", COL_TEXT)
        theme_set_color(self.theme_handle, "font_hover_color", "Button", COL_TEXT)
        theme_set_color(self.theme_handle, "font_pressed_color", "Button", COL_TEXT)
        theme_set_color(self.theme_handle, "font_focus_color", "Button", COL_TEXT)
        theme_set_color(self.theme_handle, "font_disabled_color", "Button", COL_MUTED)
        theme_set_font_size(self.theme_handle, "font_size", "Button", 14)

        # ---- labels -------------------------------------------------------
        theme_set_color(self.theme_handle, "font_color", "Label", COL_TEXT)
        theme_set_font_size(self.theme_handle, "font_size", "Label", 14)

        # ---- LineEdit -----------------------------------------------------
        var le_normal: int = self._box(COL_CARD, COL_BORDER, 6, 1, 6.0)
        var le_focus: int = self._box(COL_CARD, COL_FOCUS, 6, 2, 5.0)
        theme_set_stylebox(self.theme_handle, "normal", "LineEdit", le_normal)
        theme_set_stylebox(self.theme_handle, "focus", "LineEdit", le_focus)
        theme_set_color(self.theme_handle, "font_color", "LineEdit", COL_TEXT)
        theme_set_color(self.theme_handle, "font_placeholder_color", "LineEdit", COL_MUTED)
        theme_set_color(self.theme_handle, "caret_color", "LineEdit", COL_FOCUS)
        theme_set_font_size(self.theme_handle, "font_size", "LineEdit", 14)

        # ---- TextEdit -----------------------------------------------------
        var te_normal: int = self._box(COL_EDITOR, COL_BORDER, 8, 1, 8.0)
        var te_focus: int = self._box(COL_EDITOR, COL_FOCUS, 8, 2, 7.0)
        theme_set_stylebox(self.theme_handle, "normal", "TextEdit", te_normal)
        theme_set_stylebox(self.theme_handle, "focus", "TextEdit", te_focus)
        theme_set_color(self.theme_handle, "font_color", "TextEdit", COL_TEXT)
        theme_set_color(self.theme_handle, "font_selected_color", "TextEdit", COL_TEXT)
        theme_set_color(self.theme_handle, "caret_color", "TextEdit", COL_FOCUS)
        theme_set_color(self.theme_handle, "selection_color", "TextEdit", Color.new(0.75, 0.90, 0.86, 0.75))
        theme_set_font_size(self.theme_handle, "font_size", "TextEdit", 15)

        # ---- ItemList (recent files / history versions) -------------------
        var il_panel: int = self._box(COL_CARD, COL_BORDER, 8, 1, 4.0)
        var il_focus: int = self._box(COL_CARD, COL_FOCUS, 8, 2, 3.0)
        var il_selected: int = self._box(COL_SELECTED, COL_BORDER, 5, 0, 3.0)
        theme_set_stylebox(self.theme_handle, "panel", "ItemList", il_panel)
        theme_set_stylebox(self.theme_handle, "focus", "ItemList", il_focus)
        theme_set_stylebox(self.theme_handle, "selected", "ItemList", il_selected)
        theme_set_stylebox(self.theme_handle, "selected_focus", "ItemList", il_selected)
        theme_set_color(self.theme_handle, "font_color", "ItemList", COL_TEXT)
        theme_set_color(self.theme_handle, "font_selected_color", "ItemList", COL_TEXT)
        theme_set_color(self.theme_handle, "guide_color", "ItemList", COL_BORDER)
        theme_set_font_size(self.theme_handle, "font_size", "ItemList", 13)

        control_set_theme(stage, self.theme_handle)

    func style_background(panel: int) -> void:
        if self.theme_handle != 0 and self.background_sb != 0:
            control_add_theme_stylebox_override(panel, "panel", self.background_sb)

    func style_sidebar(panel: int) -> void:
        if self.theme_handle != 0 and self.sidebar_sb != 0:
            control_add_theme_stylebox_override(panel, "panel", self.sidebar_sb)

    func release() -> void:
        if self.theme_handle != 0:
            object_release(self.theme_handle)
            self.theme_handle = 0
        if self.font_handle != 0:
            object_release(self.font_handle)
            self.font_handle = 0
        var i: int = self.styleboxes.size() - 1
        while i >= 0:
            object_release(self.styleboxes[i])
            i = i - 1
        self.styleboxes = []
        self.background_sb = 0
        self.sidebar_sb = 0
```

```jadeer title="examples/godot_txt_editor/app/txt_editor_window.jde"
# TxtEditorWindow — view + controller for the Jadeer TXT Editor.
#
# Owns all Godot UI node handles and translates signals/input into calls on the
# pure model classes (Document / HistoryStore / RecentFiles) and EditorTheme.
# The UI is laid out explicitly; hiding the sidebar moves and widens the editor.

from std.io import flush as flush_stdout
from std.fs import exists as file_exists, read_text
from jadeer.godot import window_set_title, window_set_size, get_root, add_child
from jadeer.godot import node_destroy, live_handle_count, control_set_theme
from jadeer.godot import Vector2
from jadeer.godot import control_create, button_create, label_create, line_edit_create, text_edit_create
from jadeer.godot import item_list_create, panel_create
from jadeer.godot import control_set_position, control_set_size, control_set_custom_minimum_size
from jadeer.godot import control_get_position, object_set_bool, object_get_bool, set_string, get_string
from jadeer.godot import object_set_i64
from jadeer.godot import call0, ui_emit_signal, UI_SIGNAL_BUTTON_PRESSED
from jadeer.godot import ui_on_pressed, ui_on_text_changed, ui_on_close_requested
from jadeer.godot import ui_on_item_list_selected, ui_on_item_list_activated, ui_on_input
from jadeer.godot import ui_request_quit, ui_subscription_count, ui_input_handler_count
from jadeer.godot import item_list_add_item
from jadeer.godot import input_event_get_class, input_event_is_pressed, input_event_is_echo
from jadeer.godot import input_event_keycode, input_event_physical_keycode, input_event_ctrl_pressed

from app.document import Document
from app.recent_files import RecentFiles
from app.editor_theme import EditorTheme

const WIN_W: float = 720.0
const WIN_H: float = 480.0
const SIDEBAR_X: float = 8.0
const SIDEBAR_W: float = 206.0
const EDITOR_X_WITH_SIDEBAR: float = 222.0
const EDITOR_W_WITH_SIDEBAR: float = 490.0
const EDITOR_X_NO_SIDEBAR: float = 8.0
const EDITOR_W_NO_SIDEBAR: float = 704.0
const EDITOR_Y: float = 74.0
const EDITOR_H: float = 398.0


class TxtEditorWindow:
    var document: Document = Document.new("notes.txt")
    var recent: RecentFiles = RecentFiles.new()
    var theme: EditorTheme = EditorTheme.new()

    var nodes: Array[int] = []
    var root: int = 0
    var stage: int = 0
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

    var selected_history: int = -1
    var quit_requested: bool = false

    var demo_mode: bool = false
    var demo_dir: String = ""
    var demo_path: String = ""
    var demo_frame: int = 0
    var demo_started: bool = false
    var demo_await_go2: bool = false
    var demo_completed: bool = false
    var demo_emitted_save1: bool = false
    var demo_emitted_save2: bool = false
    var demo_emitted_load: bool = false
    var demo_emitted_side1: bool = false
    var demo_emitted_side2: bool = false
    var demo_checked_save1: bool = false
    var demo_checked_save2: bool = false
    var demo_checked_load: bool = false
    var demo_checked_side1: bool = false
    var demo_checked_side2: bool = false
    var demo_restored: bool = false

    func _init(doc: Document, recent_files: RecentFiles, demo: bool, demo_work_dir: String) -> void:
        self.document = doc
        self.recent = recent_files
        self.theme = EditorTheme.new()
        self.demo_mode = demo
        self.demo_dir = demo_work_dir
        if self.demo_mode:
            self.demo_path = self.demo_dir + "\\demo_note.txt"

    func _say(line: String) -> void:
        print(line)
        flush_stdout()

    func _n(h: int) -> int:
        self.nodes.append(h)
        return h

    func _place(h: int, x: float, y: float, w: float, hgt: float) -> void:
        control_set_position(h, Vector2.new(x, y))
        control_set_size(h, Vector2.new(w, hgt))

    func _dirty_mark() -> String:
        if self.document.dirty:
            return " *"
        return ""

    func _update_status() -> void:
        var p: String = get_string(self.path_edit, "text").trim()
        var msg: String = "文件: " + p + self._dirty_mark() + "  |  行: " + String(self.document.lines()) + "  字符: " + String(self.document.chars()) + "  词: " + String(self.document.words()) + "  |  历史版本: " + String(self.document.history_count())
        set_string(self.status_label, "text", msg)

    func _update_sidebar_button() -> void:
        if self.sidebar_visible:
            set_string(self.sidebar_btn, "text", "隐藏侧栏")
        else:
            set_string(self.sidebar_btn, "text", "显示侧栏")

    func _refresh_recent_list() -> void:
        call0(self.recent_list, "clear")
        for i in range(self.recent.count()):
            var path: String = self.recent.get(i)
            var idx: int = item_list_add_item(self.recent_list, path)

    func _refresh_history() -> void:
        call0(self.history_list, "clear")
        self.selected_history = -1
        self.document.refresh_history()
        for i in range(self.document.history_count()):
            var name: String = self.document.history_name(i)
            var idx: int = item_list_add_item(self.history_list, name)
        set_string(self.preview_label, "text", "（选择历史版本以预览）")
        self._update_status()

    func _new_document() -> void:
        self.document.new_document()
        set_string(self.path_edit, "text", "notes.txt")
        set_string(self.editor, "text", "")
        self._refresh_history()
        self._update_status()
        self._say("txt-editor: new")

    func _open_current() -> void:
        var path: String = get_string(self.path_edit, "text").trim()
        if len(path) == 0:
            set_string(self.status_label, "text", "无法打开：路径为空")
            return
        if not self.document.open_file(path):
            set_string(self.status_label, "text", "无法打开：文件不存在 " + path)
            self._say("txt-editor: open-missing " + path)
            return
        set_string(self.editor, "text", self.document.text)
        self.recent.remember(path)
        self._refresh_recent_list()
        self._refresh_history()
        self._update_status()
        self._say("txt-editor: loaded " + path + " chars=" + String(len(self.document.text)))

    func _save_current() -> void:
        var path: String = get_string(self.path_edit, "text").trim()
        if len(path) == 0:
            set_string(self.status_label, "text", "无法保存：路径为空")
            return
        self.document.set_text(get_string(self.editor, "text"))
        var version: String = self.document.save_file(path)
        self.recent.remember(path)
        self._refresh_recent_list()
        self._refresh_history()
        self._update_status()
        self._say("txt-editor: saved " + path + " chars=" + String(len(self.document.text)) + " history=" + version)

    func _restore_history(index: int) -> void:
        if not self.document.restore_history(index):
            return
        var name: String = self.document.history_name(index)
        set_string(self.editor, "text", self.document.text)
        self.selected_history = index
        self._update_status()
        self._say("txt-editor: restored " + name + " chars=" + String(len(self.document.text)))

    func _preview_history(index: int) -> void:
        if not self.document.has_history(index):
            return
        set_string(self.preview_label, "text", self.document.preview_history(index))

    func _toggle_sidebar() -> void:
        self.sidebar_visible = not self.sidebar_visible
        object_set_bool(self.sidebar, "visible", self.sidebar_visible)
        if self.sidebar_visible:
            self._place(self.editor, EDITOR_X_WITH_SIDEBAR, EDITOR_Y, EDITOR_W_WITH_SIDEBAR, EDITOR_H)
        else:
            self._place(self.editor, EDITOR_X_NO_SIDEBAR, EDITOR_Y, EDITOR_W_NO_SIDEBAR, EDITOR_H)
        self._update_sidebar_button()
        self._update_status()
        self._say("txt-editor: sidebar=" + String(self.sidebar_visible))

    # -----------------------------------------------------------------------
    # bound callbacks (passed to ui_on_* as Callables)
    # -----------------------------------------------------------------------
    func on_new_pressed() -> void:
        self._new_document()

    func on_open_pressed() -> void:
        self._open_current()

    func on_save_pressed() -> void:
        self._save_current()

    func on_undo_pressed() -> void:
        call0(self.editor, "undo")
        self._update_status()

    func on_redo_pressed() -> void:
        call0(self.editor, "redo")
        self._update_status()

    func on_sidebar_pressed() -> void:
        self._toggle_sidebar()

    func on_restore_pressed() -> void:
        self._restore_history(self.selected_history)

    func on_editor_changed() -> void:
        var current: String = get_string(self.editor, "text")
        if current != self.document.text:
            self.document.set_text(current)
        self._update_status()

    func on_history_selected(index: int) -> void:
        self.selected_history = index
        self._preview_history(index)

    func on_history_activated(index: int) -> void:
        self._restore_history(index)

    func on_recent_selected(index: int) -> void:
        var path: String = self.recent.get(index)
        if len(path) > 0:
            set_string(self.preview_label, "text", "最近访问: " + path)

    func on_recent_activated(index: int) -> void:
        var path: String = self.recent.get(index)
        if len(path) > 0:
            set_string(self.path_edit, "text", path)
            self._open_current()

    func on_close_requested() -> void:
        self._say("txt-editor: close-requested")
        if not self.quit_requested:
            self.quit_requested = true
            ui_request_quit()

    func on_input(event: int) -> void:
        if input_event_get_class(event) != "InputEventKey":
            return
        if not input_event_is_pressed(event) or input_event_is_echo(event):
            return
        if not input_event_ctrl_pressed(event):
            return
        var kc: int = input_event_keycode(event)
        var pkc: int = input_event_physical_keycode(event)
        if kc == 83 or pkc == 83:
            self._save_current()
        elif kc == 79 or pkc == 79:
            self._open_current()
        elif kc == 78 or pkc == 78:
            self._new_document()
        elif kc == 66 or pkc == 66:
            self._toggle_sidebar()

    # -----------------------------------------------------------------------
    # ui_run / demo
    # -----------------------------------------------------------------------
    func on_ready() -> void:
        self._say("txt-editor: ready demo=" + String(self.demo_mode))
        if self.demo_mode:
            set_string(self.path_edit, "text", self.demo_path)
            self._refresh_history()
            self._update_status()

    func on_process() -> void:
        if not self.demo_mode:
            return
        self._demo_step()

    func _fail_demo(message: String) -> void:
        self._say("txt-editor: FAIL " + message)
        raise ValueError.new("txt-editor: FAIL " + message)

    func _demo_step() -> void:
        if not self.demo_started:
            if not file_exists(self.demo_dir + "\\go.txt"):
                return
            self.demo_started = true
        if self.demo_await_go2:
            if not file_exists(self.demo_dir + "\\go2.txt"):
                return
            self.demo_await_go2 = false
            set_string(self.editor, "text", "changed in memory")
            self.demo_frame = 9
            self.demo_emitted_load = true
            ui_emit_signal(self.open_btn, UI_SIGNAL_BUTTON_PRESSED)
            return
        self.demo_frame = self.demo_frame + 1
        if self.demo_frame == 2 and not self.demo_emitted_save1:
            self.demo_emitted_save1 = true
            set_string(self.path_edit, "text", self.demo_path)
            set_string(self.editor, "text", "Hello, Jadeer TXT!\nLine 2\n")
            ui_emit_signal(self.save_btn, UI_SIGNAL_BUTTON_PRESSED)
        elif self.demo_frame == 5 and not self.demo_checked_save1:
            self.demo_checked_save1 = true
            if not file_exists(self.demo_path) or read_text(self.demo_path) != "Hello, Jadeer TXT!\nLine 2\n":
                self._fail_demo("save1 content mismatch")
                return
            self._say("txt-editor: demo save1 ok history=" + String(self.document.history_count()))
            set_string(self.editor, "text", "Second version 中文\n")
            self.demo_emitted_save2 = true
            ui_emit_signal(self.save_btn, UI_SIGNAL_BUTTON_PRESSED)
        elif self.demo_frame == 8 and not self.demo_checked_save2:
            self.demo_checked_save2 = true
            if not file_exists(self.demo_path) or read_text(self.demo_path) != "Second version 中文\n":
                self._fail_demo("save2 content mismatch")
                return
            if self.document.history_count() != 2:
                self._fail_demo("expected 2 history versions, got " + String(self.document.history_count()))
                return
            self._say("txt-editor: demo save2 ok history=2")
            self.demo_await_go2 = true
            return
        elif self.demo_frame == 11 and not self.demo_checked_load:
            self.demo_checked_load = true
            if get_string(self.editor, "text") != "Second version 中文\n":
                self._fail_demo("load did not restore file content")
                return
            self._say("txt-editor: demo load ok")
            self.demo_emitted_side1 = true
            ui_emit_signal(self.sidebar_btn, UI_SIGNAL_BUTTON_PRESSED)
        elif self.demo_frame == 14 and not self.demo_checked_side1:
            self.demo_checked_side1 = true
            if object_get_bool(self.sidebar, "visible"):
                self._fail_demo("sidebar did not hide")
                return
            self._say("txt-editor: demo sidebar hidden editor_x=" + String(control_get_position(self.editor).x))
            self.demo_emitted_side2 = true
            ui_emit_signal(self.sidebar_btn, UI_SIGNAL_BUTTON_PRESSED)
        elif self.demo_frame == 17 and not self.demo_checked_side2:
            self.demo_checked_side2 = true
            if not object_get_bool(self.sidebar, "visible"):
                self._fail_demo("sidebar did not show")
                return
            self._say("txt-editor: demo sidebar shown editor_x=" + String(control_get_position(self.editor).x))
            if self.document.history_count() >= 1:
                self._restore_history(0)
                self.demo_restored = true
                if get_string(self.editor, "text") != "Hello, Jadeer TXT!\nLine 2\n":
                    self._fail_demo("history restore content mismatch")
                    return
                self._say("txt-editor: demo history restore ok version=" + self.document.history_name(0))
            else:
                self._fail_demo("no history available to restore")
                return
        elif self.demo_frame == 20 and self.demo_restored:
            self._say("txt-editor: demo ok")
            self.demo_completed = true
            if not self.quit_requested:
                self.quit_requested = true
                ui_request_quit()

    # -----------------------------------------------------------------------
    # building and cleanup
    # -----------------------------------------------------------------------
    func build() -> void:
        self.root = get_root()
        window_set_title(self.root, "Jadeer TXT Editor — Godot 4.8")
        window_set_size(self.root, 720, 480)
        self.stage = self._n(control_create())
        self._place(self.stage, 0.0, 0.0, WIN_W, WIN_H)
        add_child(self.root, self.stage)
        self.theme.install(self.stage)
        var background: int = self._n(panel_create())
        self._place(background, 0.0, 0.0, WIN_W, WIN_H)
        add_child(self.stage, background)
        self.theme.style_background(background)

        self.new_btn = self._n(button_create("新建"))
        self._place(self.new_btn, 8.0, 8.0, 52.0, 30.0)
        add_child(self.stage, self.new_btn)
        self.open_btn = self._n(button_create("打开"))
        self._place(self.open_btn, 64.0, 8.0, 52.0, 30.0)
        add_child(self.stage, self.open_btn)
        self.save_btn = self._n(button_create("保存"))
        self._place(self.save_btn, 120.0, 8.0, 52.0, 30.0)
        add_child(self.stage, self.save_btn)
        self.undo_btn = self._n(button_create("撤销"))
        self._place(self.undo_btn, 176.0, 8.0, 52.0, 30.0)
        add_child(self.stage, self.undo_btn)
        self.redo_btn = self._n(button_create("重做"))
        self._place(self.redo_btn, 232.0, 8.0, 52.0, 30.0)
        add_child(self.stage, self.redo_btn)
        self.sidebar_btn = self._n(button_create("隐藏侧栏"))
        self._place(self.sidebar_btn, 288.0, 8.0, 94.0, 30.0)
        add_child(self.stage, self.sidebar_btn)
        self.path_edit = self._n(line_edit_create("notes.txt"))
        self._place(self.path_edit, 390.0, 8.0, 322.0, 30.0)
        add_child(self.stage, self.path_edit)

        self.status_label = self._n(label_create("准备就绪"))
        self._place(self.status_label, 8.0, 44.0, 704.0, 22.0)
        add_child(self.stage, self.status_label)

        self.sidebar = self._n(panel_create())
        self._place(self.sidebar, SIDEBAR_X, EDITOR_Y, SIDEBAR_W, EDITOR_H)
        add_child(self.stage, self.sidebar)
        self.theme.style_sidebar(self.sidebar)
        var recent_caption: int = self._n(label_create("最近访问文件"))
        self._place(recent_caption, 8.0, 6.0, 190.0, 22.0)
        add_child(self.sidebar, recent_caption)
        self.recent_list = self._n(item_list_create())
        self._place(self.recent_list, 8.0, 28.0, 190.0, 98.0)
        add_child(self.sidebar, self.recent_list)
        var history_caption: int = self._n(label_create("历史版本（双击恢复）"))
        self._place(history_caption, 8.0, 132.0, 190.0, 22.0)
        add_child(self.sidebar, history_caption)
        self.history_list = self._n(item_list_create())
        self._place(self.history_list, 8.0, 154.0, 190.0, 112.0)
        add_child(self.sidebar, self.history_list)
        var preview_caption: int = self._n(label_create("版本预览"))
        self._place(preview_caption, 8.0, 272.0, 190.0, 22.0)
        add_child(self.sidebar, preview_caption)
        self.preview_label = self._n(label_create("（选择历史版本以预览）"))
        self._place(self.preview_label, 8.0, 294.0, 190.0, 58.0)
        object_set_i64(self.preview_label, "autowrap_mode", 3)
        add_child(self.sidebar, self.preview_label)
        self.restore_btn = self._n(button_create("恢复所选版本"))
        self._place(self.restore_btn, 8.0, 358.0, 190.0, 32.0)
        add_child(self.sidebar, self.restore_btn)

        self.editor = self._n(text_edit_create(""))
        self._place(self.editor, EDITOR_X_WITH_SIDEBAR, EDITOR_Y, EDITOR_W_WITH_SIDEBAR, EDITOR_H)
        add_child(self.stage, self.editor)

        ui_on_pressed(self.new_btn, self.on_new_pressed)
        ui_on_pressed(self.open_btn, self.on_open_pressed)
        ui_on_pressed(self.save_btn, self.on_save_pressed)
        ui_on_pressed(self.undo_btn, self.on_undo_pressed)
        ui_on_pressed(self.redo_btn, self.on_redo_pressed)
        ui_on_pressed(self.sidebar_btn, self.on_sidebar_pressed)
        ui_on_pressed(self.restore_btn, self.on_restore_pressed)
        ui_on_text_changed(self.editor, self.on_editor_changed)
        ui_on_item_list_selected(self.recent_list, self.on_recent_selected)
        ui_on_item_list_activated(self.recent_list, self.on_recent_activated)
        ui_on_item_list_selected(self.history_list, self.on_history_selected)
        ui_on_item_list_activated(self.history_list, self.on_history_activated)
        ui_on_close_requested(self.root, self.on_close_requested)
        ui_on_input(self.on_input)
        self._refresh_recent_list()
        self._refresh_history()
        self._update_sidebar_button()
        self._update_status()

    func cleanup() -> void:
        self._say("txt-editor: ui-run done")
        var i: int = self.nodes.size() - 1
        while i >= 0:
            node_destroy(self.nodes[i])
            i = i - 1
        node_destroy(self.root)
        self.theme.release()
        self._say("txt-editor: live-before-shutdown=" + String(live_handle_count()) + " subs=" + String(ui_subscription_count()) + " input_handlers=" + String(ui_input_handler_count()))
```

## 运行与自测

### 前置条件

- Jadeer 工具链：`build/Release/jadeer.exe`、`build/Release/jadeer-vm.exe`
- `extensions/jadeer-godot/lib/jadeer/godot.jde` 高层库
- Godot 4.8-stable 的 `jadeer-godot-sys.dll`（adapter 0.4.0 / 62 函数 / 54 exports）和 4.8 override DLL
- window fixture：`examples/godot_txt_editor_project/`，以及示例目录中的 `jadeer.json`、`main.jde` 和 `app/`

### 真实窗口 smoke

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_txt_editor_smoke.ps1
```

脚本会：

1. 把示例入口、`app/` 与高层库组装成一个 sema root；
2. `jadeer build` 生成 `build/godot-m5/txt-editor-smoke/txt_editor.jbc`；
3. 启动 `jadeer-vm <jbc> -- --demo <workdir>`；
4. 等窗口可见、标题正确、`txt-editor: ready demo=true`；截图初始界面 `txt-editor-window.png`；
5. 写 `go.txt`，demo 保存两版 → 等 `txt-editor: demo save2 ok history=2` → 截图 `txt-editor-history.png` → 写 `go2.txt`；
6. demo 加载/隐藏侧栏/显示侧栏/恢复 v00001/退出；
7. 校验 exit 0、markers、最终文件与 `demo_note.txt.history/v00001.txt`、`v00002.txt` 内容；末行 `GODOT_TXT_EDITOR_SMOKE_PASS`。

实际结果（2026-12-28）：

```text
built ...txt_editor.jbc (151756 bytes)
started jadeer-vm pid=...
window title confirmed; screenshot colours=74
godot_txt_editor_smoke: ok; exit=0; history=2; screenshotColours=74
GODOT_TXT_EDITOR_SMOKE_PASS
```

两张截图保存在：

```text
build/godot-m5/txt-editor-smoke/evidence/txt-editor-window.png
build/godot-m5/txt-editor-smoke/evidence/txt-editor-history.png
```

截图尺寸 720×480（`EnableDpiAwareness()` + `Save-M5ClientShot`）；图 1 是保存两版后的历史界面，图 2 是初始窗口。

stdout 关键 marker（顺序）：

```text
txt-editor: ready demo=true
txt-editor: saved ... chars=26 history=v00001.txt
txt-editor: demo save1 ok history=1
txt-editor: saved ... chars=18 history=v00002.txt
txt-editor: demo save2 ok history=2
txt-editor: loaded ... chars=18
txt-editor: demo load ok
txt-editor: demo sidebar hidden editor_x=8.0
txt-editor: demo sidebar shown editor_x=222.0
txt-editor: restored v00001.txt chars=26
txt-editor: demo history restore ok version=v00001.txt
txt-editor: demo ok
txt-editor: live-before-shutdown=0 subs=0 input_handlers=0
godot_txt_editor: ok
```

### 正常模式运行

1. 把 `examples/godot_txt_editor/` 复制到项目/或直接以某 sema root 组装：`main.jde`、`app/`、`jadeer/godot.jde` 位于同一源码根；
2. 编译：

   ```powershell
   build\Release\jadeer.exe build .\sema\main.jde --sema-root .\sema -o .\txt_editor.jbc
   ```

3. 从包含 `examples/godot_txt_editor_project/` 的仓库根运行：

   ```powershell
   build\Release\jadeer-vm.exe .\txt_editor.jbc
   ```

正常模式默认路径 `notes.txt`；在工具栏路径框输入相对/绝对 TXT 路径后点击「打开」或「保存」。支持 Ctrl+S 保存、Ctrl+O 打开、Ctrl+N 新建、Ctrl+B 切换侧栏。

## 可以继续练习的方向

- 给 `Document` 增加 `mark_dirty()/is_dirty()` 和“关闭未保存提示”状态机
- 增加「另存为」与 FileDialog（`file_dialog_create` / `ui_on_file_selected`）
- 把 `RecentFiles` 持久化到 `recent_files.txt`
- 历史保留策略（只保留最近 N 个版本），在 `HistoryStore.snapshot` 内实现
- 多标签编辑：`TabContainer` + 多个 `Document` 实例
- 将状态栏统计类 `DocumentStats` 独立出来，便于单元测试

## 注意事项与限制

- 真实验证环境：**Windows x64 + Godot 4.8-stable + jadeer-godot adapter 0.4.0**；OpenGL 3 `gl_compatibility`。
- 示例是 TXT 编辑器教学实现，不含完整 IDE/LSP/语法高亮/文件对话框/语法检查。
- `RecentFiles` 为本次会话的内存列表；历史版本写入磁盘，因此重开同一路径仍能看到历史。
- 每次保存都新增历史文件，不自动清理；历史目录位于 `<file>.history/`。
- 路径由文本输入提供，支持中文路径；若目录不存在，`write_text` 会失败——示例状态栏会记录打开错误，保存前请确保父目录存在（可练习用 `std.fs.mkdir` 增加父目录创建）。
- 回调中 `on_editor_changed` 只在文本与 `Document.text` 不同时标脏，避免程序化加载/恢复被误判为用户编辑。
- `ui_run` 每个进程只调用一次；`input_action_just_pressed` 一类高层边沿语义只在 `on_process` 中有效；示例的快捷键直接使用 `ui_on_input` 的 `InputEventKey`，不依赖 `just_*`。
- `TxtEditorWindow.cleanup()` 必须在 `shutdown()` 之前调用，且倒序释放节点和主题/字体句柄。

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[扩展与可选库](/docs/extensions/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[工具与诊断](/docs/cli-diagnostics/)。
