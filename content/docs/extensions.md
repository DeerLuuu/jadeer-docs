---
title: 扩展与可选库
description: Jadeer 的 Native Extension 机制（jadeer-extension.json、发现规则、std.<模块> 绑定与 MissingExtension 诊断），以及 jadeer.godot、jadeer-collections 等可选库的概览与安装方式。
section: 工程与参考
order: 9
updated: 2027-01-02
---

Jadeer 的核心发行版很小：语言、标准库与三个命令行工具。其余能力分两类提供——**原生扩展**（一个 DLL 加一份清单，给语言增加一个 `std.<模块>`）和**可选库**（纯 Jadeer 源码，复制进项目即可使用）。它们都不进入核心，也不影响不使用它们的程序。

| 名称 | 类型 | 提供什么 | 详见 |
|---|---|---|---|
| `jadeer-godot` | 原生扩展 + 可选库 | 经 LibGodot 4.8 接入 Godot 引擎：低层 `std.godot` 模块（0.5.0：82 函数 / 74 exports），以及纯 Jadeer 高层门面 `jadeer.godot`（更多 UI 节点、Theme、Input System、transform/offset，Batch 1 类型桥与生成绑定） | [jadeer.godot：接入 Godot](/docs/jadeer-godot/) |
| `jadeer-collections` | 可选库 | 十一种数据结构：队列、双端队列、环形缓冲、优先队列、LRU 缓存、前缀树、图、位集合、稀疏集合、并查集 | [jadeer-collections：数据结构库](/docs/jadeer-collections/) |
| `jadeer-ecs` | 可选库 | Entity / ComponentStore[T] / Query / System / ResourceStore[T]，纯 Jadeer 实现 | [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/) |
| `jadeer-rag` | 可选应用 | 本地检索索引：扫描 Jadeer 项目、Markdown 与 JSON，建立 BM25 + 字段化模糊 + RRF 索引；`index` / `incremental` / `search` / `serve` | [jadeer-rag：本地检索索引](/docs/jadeer-rag/) |

下文各库页面与教程里的 `<libs>` 指你存放这些库源码的目录（例如把各仓库克隆到同一个 `libs\` 目录下）；`<sema>`、`$stage` 之类则是教程当前项目的源码根或暂存目录。

完整实战教程：[示例教程：用 jadeer.godot 写一个 TXT 编辑器](/docs/godot-txt-editor/)（保存/加载、历史版本、可隐藏侧栏、最近访问与 Input 快捷键）。

更多可选库：[jadeer-ecs](/docs/jadeer-ecs/)（实体组件系统）、[jadeer-pathfinding](/docs/jadeer-pathfinding/)（寻路算法：网格/加权图/A*/Dijkstra/平滑）、[jadeer-navigation](/docs/jadeer-navigation/)（导航方案：GridNavigator/FlowField/WaypointNavigator/PathFollower，依赖 jadeer-pathfinding）。

可视化游戏教程：[遗迹寻宝——用 jadeer-navigation 做一个小游戏](/docs/tutorial-godot-navigation-demo/)（渐进式 9 步：状态机、HUD、A* 寻路、收集、倒计时、胜负与重开；CC0 Kenney 素材与截图）。

状态机：[jadeer-state-manager](/docs/jadeer-state-manager/)（纯 Jadeer 的 FSM / 分层 HFSM / 并行状态机；Relic Rush 第 3 步用它的 `StateMachine` 管游戏循环）；独立渐进教程：[状态机实验室](/docs/tutorial-state-machine-tour/)。

共享事实：[jadeer-blackboard](/docs/jadeer-blackboard/)（类型化黑板、Scope、watcher、上升沿规则与快照）；与状态机组合的渐进教程：[黑板实验室——守卫 AI](/docs/tutorial-blackboard-tour/)。

本地检索：[jadeer-rag](/docs/jadeer-rag/)（给代码与文档建一个可模糊查询的本地索引；纯 Jadeer 实现，通过 `jadeer symbols` 读取项目符号，并用离线包管理引入 `jadeer-collections`）。

:::tip CLI 命令扩展
另一类扩展是**命令行扩展**：独立清单 `jadeer-cli-extension.json` 把 `jadeer <name> ...` 注册进统一 CLI（与本文的运行时清单 `jadeer-extension.json` 完全分离，互不读取）。见 [CLI 命令扩展](/docs/cli-extensions/)：通用发现/帮助/子进程分发/退出码/信任边界；`godot` 命令完整参考见 [jadeer godot CLI](/docs/godot-cli/)（`init/doctor/info/help`）。
:::

## 原生扩展怎样工作

一个扩展是一个目录，里面有一份 `jadeer-extension.json` 和它指向的动态库。运行时启动时读取所有清单，把清单里声明的函数登记到它指定的模块名下；编译器看到 `from std.<模块> import ...` 时，按清单里的签名做类型检查。

```text
extensions/
└── jadeer-godot/
    ├── jadeer-extension.json
    ├── sys/                      ← 适配器源码与构建脚本
    │   └── build/jadeer-godot-sys.dll
    └── lib/jadeer/godot.jde      ← 高层库（普通项目模块，不是扩展）
```

清单的格式：

```json
{
  "manifest_version": 1,
  "name": "jadeer-godot-sys",
  "version": "0.5.0",
  "abi_version": 1,
  "module": "std.godot",
  "library": "sys/build/jadeer-godot-sys.dll",
  "functions": [
    { "name": "init", "signature": "void(String,bool)" },
    { "name": "live_handle_count", "signature": "i64()" }
  ]
}
```

| 字段 | 含义 |
|---|---|
| `manifest_version` / `abi_version` | 目前都必须是 `1` |
| `name` / `version` | 扩展的名字与版本，出现在诊断里 |
| `module` | 这些函数所属的模块名，必须是 `std.` 开头 |
| `library` | 动态库路径，相对清单所在目录 |
| `functions` | 每个函数的名字与签名。签名写作 `返回类型(参数类型,...)`，类型只有 `void`、`bool`、`i64`、`f64`、`String` |

动态库需要导出一个名为 `jadeer_extension_v1` 的入口，返回描述符；描述符里的名字、版本与函数表必须与清单逐项一致。ABI 的 C 头文件是 `runtime-native/include/jadeer_ext.h`，参数与返回值统一用 `JExtValue`（标签加 `bool` / `int64` / `double` / UTF-8 字符串）。适配器的构建不在核心构建里，由各扩展自己提供脚本。

### 发现规则

运行时在两个地方查找扩展：

1. 环境变量 `JADEER_EXTENSION_PATH`：用分号分隔的多个目录；
2. 启动目录下的 `extensions/` 子目录。

每个根目录下的**直接子目录**里如果有 `jadeer-extension.json`，就被当作一个扩展。统一命令 `jadeer` 在编译时以调用者所在的目录为准，所以从仓库根运行 `jadeer run ...` 就能找到仓库里的 `extensions/`；在别的目录运行时，把仓库的 `extensions` 加进 `JADEER_EXTENSION_PATH`：

```powershell
$env:JADEER_EXTENSION_PATH = 'S:\jadeer\extensions'
jadeer run app\main.jde --sema-root .
```

CLI 命令扩展（`jadeer-cli-extension.json`）使用相同的根顺序与全平台 `;` 拆分，但读取的是自己的独立清单，且同样只找直接子目录、不向上搜索；详见 [CLI 命令扩展](/docs/cli-extensions/)。

### 诊断与退出码

| 情况 | 结果 |
|---|---|
| 源码导入了没有扩展声明的 `std.<模块>` | 编译失败，退出码 4，`MissingExtension`，消息里列出查找过的目录 |
| 导入了扩展模块里不存在的名字 | `UnresolvedImportName` |
| 某个清单无法解析、版本不符或字段缺失 | `InvalidExtensionManifest`，任何使用扩展的编译都会失败 |
| 清单正常，但动态库不存在或无法加载 | 编译照常通过；**运行时**加载镜像失败：`jadeer-vm` 退出码 3（经 `jadeer run` 映射为 5），标准错误是 `cannot load module ...: missing extension` 与 `missing extension: std.<模块>.<函数> (declared by extension '<名字>': <原因>)` |

```text
C:\work\demo\main.jde:1:23: error[sema:MissingExtension]: extension module 'std.godot' is not available: no installed extension manifest declares it (searched: C:\work\demo\extensions)
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

扩展函数在运行期失败时抛出的是宿主异常（`JExtStatus` 映射到 `HostBadArg`、`HostBadState`、`HostError` 三类），可以用 `except Host*`（或基类 `HostError`）捕获；适配器把 `JExtStatus` 映射到这些类。宿主异常不属于 `BaseException` 层级，`except BaseException` 接不住它们。

## 可选库怎样使用

可选库是普通的 Jadeer 源码，不需要清单或动态库。把库的源码目录放进项目的源码根，再用 `from <路径> import ...` 导入；项目根的 `jadeer.json`（`jadeer new` / `init` 自动生成，内容是 `{ "semaRoot": "." }`）可以让 `jadeer run` / `build` / `check` 自动进入项目模式，省掉 `--sema-root`。

`jadeer-collections` 的模块在 `src/` 下，所以写成 `from src.queue import Queue`；`jadeer.godot` 是单个文件 `jadeer/godot.jde`，所以写成 `from jadeer.godot import init`。它内部会 `from std.godot import ...`，因此同时需要对应的原生扩展在查找路径上。

相关页面：[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[教程：TXT 编辑器](/docs/godot-txt-editor/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)、[示例教程：用 jadeer-ecs 与 jadeer.godot 写弹跳粒子池](/docs/tutorial-ecs/)、[项目结构](/docs/project-structure/)、[工具与诊断](/docs/cli-diagnostics/)。
