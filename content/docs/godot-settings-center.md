---
title: 示例：用 jadeer.godot 写一个设置中心
description: 用 M5 UI 平台与 Batch1 0.5.0 写一个完整的设置中心示例：TabContainer 分页、CheckButton/OptionButton/SpinBox、ProgressBar、RichTextLabel、ColorRect、浅色 Theme、生成绑定 jadeer.godot_app_bindings、类型化信号、Callable pressed 桥与 jadeer run 默认 unlimited。
section: 工程与参考
order: 14
updated: 2026-12-29
---

这是继 [TXT 编辑器](/docs/godot-txt-editor/) 与 [ECS 弹跳粒子池](/docs/tutorial-ecs/) 之后的新完整示例：**Settings Center（设置中心）**。它专注于展示本轮更新带来的 UI 组合与工程化能力，而不是再重复一个文本编辑器。

![Jadeer Settings Center 真实窗口：720×480，浅色薄荷主题，外观/通知/关于三个 Tab，强调色、最大帧率、紧凑模式、实时预览卡片与底部保存/恢复默认按钮](/assets/settings-center.png)

*真实窗口截图（720×480，DPI-aware）：`examples/godot_settings_center/` 的初始界面。*

## 运行

```powershell
# 1. 创建/刷新 720×480 的 Godot 工程 fixture
.\build\Release\jadeer.exe godot init examples\godot_settings_center_project --name "Jadeer Settings Center" --width 720 --height 480 --force
.\build\Release\jadeer.exe godot doctor --project examples\godot_settings_center_project

# 2. 用示例脚本组装 sema root 并通过 jadeer run 启动（默认 unlimited）
powershell -NoProfile -ExecutionPolicy Bypass -File examples\godot_settings_center\run.ps1
```

也可以手动组装 sema root：

```powershell
New-Item -ItemType Directory -Force -Path build\settings-center-sema\jadeer,build\settings-center-sema\app | Out-Null
Copy-Item extensions\jadeer-godot\lib\jadeer\godot.jde build\settings-center-sema\jadeer\godot.jde
Copy-Item extensions\jadeer-godot\lib\jadeer\godot_app_bindings.jde build\settings-center-sema\jadeer\godot_app_bindings.jde
Copy-Item examples\godot_settings_center\main.jde build\settings-center-sema\main.jde
Copy-Item examples\godot_settings_center\app\*.jde build\settings-center-sema\app\
.\build\Release\jadeer.exe run build\settings-center-sema\main.jde --sema-root build\settings-center-sema
```

真实窗口 smoke（会抓图并验证保存/恢复默认）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\godot_settings_center_smoke.ps1
```

预期最后几行：

```text
settings-center: ready demo=true
settings-center: saved ...\settings_center.cfg
settings-center: demo save ok
settings-center: reset defaults
settings-center: demo reset ok
settings-center: live-before-shutdown=0 subs=0 input_handlers=0
godot_settings_center: ok
GODOT_SETTINGS_CENTER_SMOKE_PASS; exit=0; screenshotColours=103
```

---

## 它用到了哪些新能力

| 新能力 | 在示例里的用法 |
|---|---|
| `TabContainer` | 外观 / 通知 / 关于三个页面；页面是普通 `Control`，子控件用绝对布局 |
| `OptionButton` | 选择强调色、通知位置 |
| `CheckBox` / `CheckButton` | 启用桌面通知、声音提示、紧凑模式、记住设置 |
| `SpinBox` | 最大帧率（30..120）、通知音量（0..100） |
| `ProgressBar` | 与 SpinBox 音量联动 |
| `RichTextLabel` | 通知预览、关于页的 BBCode 富文本 |
| `ColorRect` | 强调色实时预览卡片 |
| `LineEdit` | 显示名称输入，`ui_on_line_edit_changed` 回调 |
| Theme / StyleBoxFlat | 浅色薄荷主题，额外覆盖 TabContainer / CheckButton / OptionButton / ProgressBar / RichTextLabel |
| 生成绑定 `jadeer.godot_app_bindings` | `LabelBindings` / `ButtonBindings` / `BaseButtonBindings` / `RangeBindings` / `CanvasItemBindings` / `ColorRectBindings` |
| 类型化信号 | `ui_on_toggled`、`ui_on_value_changed`、`ui_on_option_button_selected`、`ui_on_line_edit_changed` |
| Callable 桥（0.5.0） | 保存设置 / 恢复默认按钮：`callback_register` + `variant_from_string_name("pressed")` + `call_variant(connect)` |
| `engine_set_max_fps` | 最大帧率 SpinBox 立即作用到 Engine |
| `jadeer run` 默认 unlimited | 运行脚本/手动命令都直接 `jadeer run`，不再需要手动 `--max-steps unlimited` |

---

## 文件结构

```text
examples/godot_settings_center/
├── jadeer.json                       {"entry": "main.jde", "semaRoot": "."}
├── main.jde                          组合根：解析 --demo / 生命周期
├── run.ps1                           组装 sema root 并用 jadeer run 启动
├── screenshot.png                    真实窗口截图
└── app/
    ├── settings_model.jde            SettingsModel：偏好字段 / 摘要 / reset / 保存文本
    ├── settings_theme.jde            SettingsTheme：Theme + StyleBoxFlat 资源
    └── settings_window.jde           SettingsWindow：控件、信号、Callable、demo
examples/godot_settings_center_project/
├── project.godot                     jadeer godot init 生成（720×480）
└── main.tscn
scripts/godot_settings_center_smoke.ps1
```

源码：

- [main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_settings_center/main.jde)
- [app/settings_model.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_settings_center/app/settings_model.jde)
- [app/settings_theme.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_settings_center/app/settings_theme.jde)
- [app/settings_window.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_settings_center/app/settings_window.jde)
- [run.ps1](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/godot_settings_center/run.ps1)

---

## 关键实现讲解

### 1. 模型与 UI 分离

`SettingsModel` 是纯数据类，只依赖 `Color` 和一个 `write_text`：

```jadeer
class SettingsModel:
    var display_name: String = "Jadeer User"
    var accent_id: int = 0
    var compact: bool = false
    var notifications: bool = true
    var sound: bool = true
    var position_id: int = 0
    var volume: float = 60.0
    var max_fps: int = 60
    var remember: bool = false
    var dirty: bool = false
```

它提供：

- `accent_name()/accent_color()`、`position_name()`
- `summary()`、`to_save_text()`
- `reset()`：恢复全部默认值
- `save_to(path)`：写 `<name>=<value>` 文本并清 `dirty`

窗口只负责“把控件状态读进模型”和“把模型渲染回控件”，不把业务状态散落在节点里。

### 2. TabContainer 分页 + 绝对布局页面

每个 Tab 的页面是一个普通 `Control`，用 `tab_container_add_page` 加入并命名；页面内部继续用 `control_set_position/size` 精确布局：

```jadeer
func _page() -> int:
    return self._n(control_create())

func _build_appearance_tab() -> void:
    self.page_appearance = self._page()
    tab_container_add_page(self.tabs, self.page_appearance, "外观")

    self._label(self.page_appearance, "强调色", 24.0, 20.0, 100.0, 26.0)
    self.accent_opt = self._n(option_button_create())
    self._place(self.accent_opt, 140.0, 16.0, 190.0, 34.0)
    add_child(self.page_appearance, self.accent_opt)
    option_button_add_item(self.accent_opt, "薄荷", 1)
    option_button_add_item(self.accent_opt, "蜜桃", 2)
    option_button_add_item(self.accent_opt, "晴空", 3)
```

三个页面分别为：

- **外观**：强调色、最大帧率、紧凑模式、ColorRect 实时预览
- **通知**：通知/声音开关、通知位置、音量 SpinBox + ProgressBar、RichTextLabel 预览
- **关于**：显示名称 LineEdit、记住设置、BBCode 介绍

### 3. 类型化信号：每个回调都有明确签名

```jadeer
ui_on_option_button_selected(self.accent_opt, self.on_accent_selected) # cb(index:int)
ui_on_value_changed(self.fps_spin, self.on_fps_changed)                 # cb(value:float)
ui_on_toggled(self.compact_check, self.on_compact_toggled)              # cb(on:bool)
ui_on_line_edit_changed(self.name_edit, self.on_name_changed)           # cb(text:String)
```

回调中更新模型、预览与状态栏：

```jadeer
func on_accent_selected(index: int) -> void:
    self.model.accent_id = index
    self.model.dirty = true
    self._refresh_preview()
    self._update_status()

func on_fps_changed(value: float) -> void:
    self.model.max_fps = int(value)
    engine_set_max_fps(self.model.max_fps)
    self.model.dirty = true
    self._refresh_preview()
    self._update_status()
```

### 4. 生成绑定：不再是“字符串拼属性名”

0.5.0 的 `jadeer.godot_app_bindings` 为 38 个常用类生成了类型化属性/方法。这个示例大量使用：

```jadeer
from jadeer.godot_app_bindings import ButtonBindings, LabelBindings
from jadeer.godot_app_bindings import BaseButtonBindings, RangeBindings
from jadeer.godot_app_bindings import CanvasItemBindings, ColorRectBindings

LabelBindings.set_text(self.status_label, "已保存")
ButtonBindings.set_text(self.save_btn, "保存设置")
BaseButtonBindings.set_pressed_no_signal(self.notify_check, true)
RangeBindings.set_value_no_signal(self.fps_spin, 60.0)
CanvasItemBindings.set_visible(self.preview_desc, not self.model.compact)
ColorRectBindings.set_color(self.swatch, self.model.accent_color())
```

好处：

- 参数类型在编译期校验（例如 Color、float、bool）
- 属性名拼写错误更早发现
- 编辑器/LSP 可以索引方法
- 继承成员需调用定义它的类（如 `BaseButtonBindings` / `CanvasItemBindings`）

> 注意：`set_pressed_no_signal` / `set_value_no_signal` 用于程序化同步控件而不再次发射信号；`Range` 的 `min/max/step/value` 在 `RangeBindings`，ProgressBar 的运行值使用 `progress_bar_set_value`。

### 5. Callable 桥：把底部按钮接到 Godot pressed 信号

保存设置 / 恢复默认两个按钮没有用老的 `ui_on_pressed`，而是演示 0.5.0 的自定义 Callable：

```jadeer
func _connect_pressed(button: int, cb: Callable) -> void:
    var cid: int = callback_register(cb)
    self.callbacks.append(cid)
    var sn: int = variant_from_string_name("pressed")
    var cv: int = variant_from_callable_id(cid)
    try:
        var rv: int = call_variant(button, "connect", [sn, cv])
        if rv != 0:
            variant_destroy(rv)
    finally:
        variant_destroy(cv)
        variant_destroy(sn)
```

```jadeer
self._connect_pressed(self.save_btn, self.on_save_callback)
self._connect_pressed(self.reset_btn, self.on_reset_callback)
```

回调签名必须是单参：

```jadeer
func on_save_callback(args_vh: int) -> void:
    self.on_save_pressed()
```

`args_vh` 是借用的 ARRAY Variant；`pressed` 没有负载时是空数组。返回值被忽略（fire-and-forget）；`callback_unregister` 后迟到的 token 会被忽略且 payload 正常释放。

底部按钮的演示状态机通过真实 `ui_emit_signal(save_btn, UI_SIGNAL_BUTTON_PRESSED)` 触发，验证：

1. 引擎 `pressed` → Callable → `on_save_pressed()` → 写 `settings_center.cfg`；
2. 引擎 `pressed` → Callable → `on_reset_pressed()` → 恢复默认值；
3. 退出前 `callback_unregister`，`live-before-shutdown=0 subs=0 input_handlers=0`。

### 6. Theme：不只改按钮，还把新控件一起带上

`SettingsTheme` 在浅色薄荷主题的基础上额外覆盖了：

- `CheckBox` / `CheckButton` / `OptionButton` 的 normal/hover/pressed/focus/disabled 与字体颜色
- `TabContainer` 的 `panel`、`tab_selected`、`tab_unselected`、`tab_hovered` 与字体色
- `ProgressBar` 的 `background` / `fill`
- `RichTextLabel` 的 `default_color` / `normal_font_size`

Theme 与 StyleBoxFlat 句柄都在 `release()` 中释放。

### 7. 保存与恢复

- 正常模式：保存到工作目录下的 `settings_center.cfg`
- demo 模式：保存到 `<demo-dir>\settings_center.cfg`，便于 smoke 隔离
- 保存内容：

```text
name=Jadeer User
accent=0
compact=false
notifications=true
sound=true
position=0
volume=60.0
max_fps=60
remember=false
```

- 快捷键：`Ctrl+S` 保存、`Ctrl+R` 恢复默认（`ui_on_input` + InputEventKey）
- 恢复默认会同步所有控件（no-signal setters）并重新渲染预览

### 8. 事件顺序与 demo

`ui_run(window.on_ready, window.on_process)` 中：

```text
每帧: INPUT → SIGNAL/CALLBACK → FRAME(on_process)
```

demo 等待 `<demo-dir>/go.txt`；之后在 `on_process` 中发出保存/恢复按钮的真实信号，等待 Callable 与回调处理完成，检查模型默认值与文件内容，最后 `ui_request_quit()` 并让 smoke 核对全部 marker。

---

## 你可以继续扩展它

- 将 `SettingsModel.save_to` 改为 JSON（`std.json`）并实现启动加载
- 把「通知位置」变成可拖动的预览卡片
- 用 `FileDialog` 选择设置保存位置
- 新增主题切换页面（`SettingsTheme` 支持多套 palette）
- 把 `CheckBox` 的图标换成自己的纹理（需要后续批次的图片加载）
- 使用 `ui_on_tab_changed` 在切换 Tab 时自动保存/校验

---

## 当前限制

这个示例覆盖的是当前已经交付的能力；以下仍**未**支持：

- 真实图片/图标加载（ColorRect 为纯色预览；TextureRect 只有占位纹理）
- SystemFont / FontVariation
- `await signal/frame`、Timer/Tween、每节点 process
- 原生/模态 FileDialog 验证、AcceptDialog/ConfirmationDialog 高层封装
- 窗口管理（全屏、最小尺寸、置顶、多窗口）、IME、i18n、输入重绑定持久化
- 后台线程/异步 IO

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[TXT 编辑器教程](/docs/godot-txt-editor/)、[ECS 教程](/docs/tutorial-ecs/)、[jadeer godot CLI](/docs/godot-cli/)、[CLI 命令扩展](/docs/cli-extensions/)、[扩展与可选库](/docs/extensions/)
