---
title: 扩展教程：用 jadeer.godot_app_bindings 操作控件
description: 为 jadeer.godot 的生成绑定准备的独立可运行教程：从 jadeer.godot_app_bindings 导入 ButtonBindings / LabelBindings / LineEditBindings / TextEditBindings / OptionButtonBindings / RangeBindings / ColorRectBindings，以类型化 getter/setter 操作真实 Godot 节点；包含完整示例 examples/jadeer_bindings_tour、运行命令、输出与继承/限制讲解。
section: 示例
order: 4
updated: 2026-12-29
---

[Settings Center](/docs/godot-settings-center/) 与 [TXT 编辑器](/docs/godot-txt-editor/) 两个桌面示例都使用了 `jadeer.godot_app_bindings`。这一页把这个扩展库单独拎出来，用**无窗口、可快速运行**的最小代码学习它，不必先搭整个应用。

完整教程代码：

- [examples/jadeer_bindings_tour/main.jde](https://github.com/DeerLuuu/jadeer-godot/blob/main/examples/jadeer_bindings_tour/main.jde)

## 它是什么

`jadeer.godot_app_bindings` 是 `jadeer-godot` 扩展随附的一份 **纯 Jadeer 生成绑定**：

- 生成器：`extensions/jadeer-godot/tools/gen_godot_bindings.py`
- 输入：Godot 4.8-stable pin 的 38 个类文档 XML（入库于 `tools/godot_doc_classes/`）
- 输出：`extensions/jadeer-godot/lib/jadeer/godot_app_bindings.jde`
- 规模：38 类 / 485 属性 / 715 方法 / 105 信号名 / 1685 static 函数

与 `jadeer.godot` 的关系：

```text
jadeer.godot                手写高层门面（场景树、UI、Theme、Input、Variant 桥…）
jadeer.godot_app_bindings   按 Godot 类生成的类型化属性/方法/信号名常量
          ↓
std.godot / jadeer-godot-sys adapter
```

生成绑定**不包含**新的 native 函数；每个包装最终调用既有的 `object_get_*/object_set_*/call_variant` 等 API。

## 快速运行

在仓库根：

```powershell
$stage = 'build\jadeer-bindings-tour-sema'
New-Item -ItemType Directory -Force -Path "$stage\jadeer" | Out-Null
Copy-Item extensions\jadeer-godot\lib\jadeer\godot.jde "$stage\jadeer\godot.jde"
Copy-Item extensions\jadeer-godot\lib\jadeer\godot_app_bindings.jde "$stage\jadeer\godot_app_bindings.jde"
Copy-Item examples\jadeer_bindings_tour\main.jde "$stage\main.jde"
.\build\Release\jadeer.exe run "$stage\main.jde" --sema-root $stage
```

这是 headless 程序（使用 `examples/godot_headless_project`），**不会打开窗口**；预期最后一行：

```text
BINDINGS_TOUR_PASS checks=17 live=0
```

> 运行需要可用的 `jadeer-godot` adapter（0.5.0）和 `examples/godot_headless_project`。  
> `jadeer run` 自 0.5.0 起默认 `--max-steps unlimited`。

## 一个最小的绑定调用

```jadeer
from jadeer.godot import init, start, shutdown, node_create, node_destroy
from jadeer.godot_app_bindings import ButtonBindings, BaseButtonBindings

func main() -> void:
    init("examples/godot_headless_project")
    start()
    var b: int = node_create("Button")
    ButtonBindings.set_text(b, "Run")
    BaseButtonBindings.set_disabled(b, true)
    print(ButtonBindings.get_text(b), BaseButtonBindings.get_disabled(b))
    node_destroy(b)
    shutdown()
```

相比手写：

```jadeer
set_string(b, "text", "Run")
object_set_bool(b, "disabled", true)
```

绑定版会在编译期检查参数类型，并且属性/方法名由生成代码固定，IDE/LSP 也可以补全。

## 教程代码分段讲解

`examples/jadeer_bindings_tour/main.jde` 按控件类别做了 17 个断言。

### 1. Button 与 BaseButton：继承成员不在子类

```jadeer
from jadeer.godot_app_bindings import ButtonBindings, BaseButtonBindings

ButtonBindings.set_text(button, "Run")
BaseButtonBindings.set_disabled(button, true)
BaseButtonBindings.set_toggle_mode(button, true)
BaseButtonBindings.set_button_pressed(button, true)
```

- `text` 定义在 `Button` → `ButtonBindings`
- `disabled` / `toggle_mode` / `button_pressed` 定义在 `BaseButton` → `BaseButtonBindings`
- 对同一个句柄调用“定义该成员的那个类”的绑定即可
- `set_button_pressed` 对普通 Button 不会保持按下状态；先 `set_toggle_mode(button, true)`，再设置

> 生成器不会把父类成员复制到子类类里，避免重复和层级歧义。

### 2. Label

```jadeer
LabelBindings.set_text(label, "Settings Center")
LabelBindings.set_autowrap_mode(label, 3)
```

`autowrap_mode` 3 是 Godot 的 `AUTOWRAP_WORD_SMART`，与设置中心示例里的说明标签用法一致。

### 3. LineEdit

```jadeer
LineEditBindings.set_placeholder_text(edit, "Search...")
LineEditBindings.set_max_length(edit, 32)
LineEditBindings.set_text(edit, "hello")
print(LineEditBindings.get_text(edit))
```

### 4. TextEdit

```jadeer
TextEditBindings.set_text(editor, "line 1\nline 2")
TextEditBindings.set_editable(editor, false)
print(TextEditBindings.get_text(editor))
```

`TextEditBindings` 同时覆盖 229 个方法（包括 `undo` / `redo` / `clear` / `copy` / `paste` 等）；TXT 编辑器示例用 `TextEditBindings.undo(self.editor)` 和 `redo`。

### 5. OptionButton

```jadeer
OptionButtonBindings.add_item(option, "Mint", 1)
OptionButtonBindings.add_item(option, "Peach", 2)
OptionButtonBindings.select(option, 1)
print(OptionButtonBindings.get_selected(option))       # 1
print(OptionButtonBindings.get_item_text(option, 1))  # Peach
```

### 6. Range / SpinBox / ProgressBar

`SpinBox`、`ProgressBar` 都继承 `Range`，因此值操作使用 `RangeBindings`：

```jadeer
RangeBindings.set_min_value(spin, 30.0)
RangeBindings.set_max_value(spin, 120.0)
RangeBindings.set_step(spin, 10.0)
RangeBindings.set_value_no_signal(spin, 60.0)

RangeBindings.set_value_no_signal(bar, 75.0)
print(RangeBindings.get_value(bar))   # 75.0
```

- `set_value_no_signal`：程序化同步值但不再次发射 `value_changed`（适合从模型回填 UI）
- `set_value`：会像用户调值一样触发信号（如果需要）
- `ProgressBarBindings` 只有它自己新增的 `fill_mode` / `indeterminate` 等属性；`value` 来自 `RangeBindings`

### 7. ColorRect / Control / CanvasItem

```jadeer
ColorRectBindings.set_color(rect, Color.new(0.78, 0.94, 0.88, 1.0))

ControlBindings.set_size(ctrl, Vector2.new(120.0, 40.0))
CanvasItemBindings.set_visible(ctrl, false)
```

- `ControlBindings`：size / position / theme override / offset_transform 等
- `CanvasItemBindings`：visible / modulate / z_index / draw_* 等（Control 也继承 CanvasItem）

### 8. 清理与无泄漏

```jadeer
var i: int = nodes.size() - 1
while i >= 0:
    node_destroy(nodes[i])
    i = i - 1
var live: int = live_handle_count()
shutdown()
if live != 0:
    raise ValueError.new("bindings tour leaked handles")
```

`live_handle_count()` 在 `shutdown()` **之前** 调用；`shutdown()` 后生命周期结束，再调用会得到 `HostBadState`。教程输出 `live=0` 表示 shim 句柄全部归还。

## 如何生成/校验

```powershell
# 校验在库 doc XML 清单 + 重新生成结果逐字节一致
python extensions\jadeer-godot\tools\gen_godot_bindings.py --check
```

生成器的输入已入库（38 个 pin XML + sha256 清单），不依赖 Godot 工程目录或网络；完整单元/一致性测试由 `extensions/jadeer-godot/sys/run-tests.ps1` 的门禁覆盖。

## 边界与注意事项

- 仅包装可按值传递的 Variant：标量、`String`/`StringName`/`NodePath`、向量/颜色/矩形/变换/`Quat`/`AABB`
- **不包装**：Object/Resource 引用、容器、`Packed*Array`、`*i` 整数向量（用 `call_variant` 或手写 `jadeer.godot` API）
- 方法包装要求写出全部参数；可选参数不提供默认值；超过 8 个参数的函数不生成
- 信号只生成名字常量（`SIGNAL_*`），连接方式仍是 `ui_on_*`、`ui_on_signal` 或自定义 Callable
- 38 类之外的 Godot 类仍可用 `node_create` + `call_variant` 操作
- 生成绑定不会改变 `std.godot` manifest 或 ABI

## 接下来

- 回到 [Settings Center 示例](/docs/godot-settings-center/) 看这些绑定如何组成完整应用
- 回到 [TXT 编辑器](/docs/godot-txt-editor/) 看 `TextEditBindings.undo/redo` 与 `ItemListBindings.clear`
- 查阅 [jadeer.godot：接入 Godot](/docs/jadeer-godot/) 的“生成的类型化绑定”章节

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[Settings Center 示例](/docs/godot-settings-center/)、[TXT 编辑器](/docs/godot-txt-editor/)、[扩展与可选库](/docs/extensions/)
