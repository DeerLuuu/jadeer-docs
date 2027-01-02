---
title: 文档总览
navTitle: 文档总览
description: 从哪里开始阅读 Jadeer 文档，以及七篇项目驱动教程（六篇主线加一篇异步进阶）的入口。
section: 入门
order: 0
updated: 2027-01-02
---

这里是 Jadeer 的官方文档。Jadeer 是一门静态类型编程语言：源码编译为字节码，再由原生虚拟机执行。

## 从哪里开始

| 你想要…… | 从这里开始 |
|---|---|
| 尽快跑起第一个程序 | [快速开始](/docs/getting-started/) |
| 跟着七篇教程从零做到多文件项目与异步任务 | [教程 1：词频统计](/docs/tutorial-wordcount/)（[系列说明](#教程系列从入门到完整项目)） |
| 用 `jadeer new` / `init` 创建项目 | [项目命令 new / init](/docs/project-commands/) |
| 了解语言全貌 | [语言概览](/docs/language-overview/) |
| 学习语言的语法 | [基础语法](/docs/syntax-basics/) |
| 学函数与可空安全 | [函数与可空安全](/docs/functions-null-safety/) |
| 了解类型与容器 | [类型与容器](/docs/types-collections/) |
| 学异常处理 | [异常处理](/docs/exceptions/) |
| 学类与继承 | [类与继承](/docs/classes/) |
| 学泛型、抽象类、trait 与接口 | [泛型与抽象类型](/docs/generics-abstractions/) |
| 学默认参数、关键字实参、varargs、out 与实参展开 | [调用语法](/docs/call-syntax/) |
| 用模式给值分类：match / case、守卫、穷尽性 | [模式匹配 match / case](/docs/match-case/) |
| 学 `with` 与资源清理 | [上下文管理 with](/docs/with/) |
| 学函数值、lambda 与闭包 | [函数值、lambda 与闭包](/docs/closures/) |
| 学 signal 声明、连接与同步发射 | [signal 信号（同步 v1）](/docs/signal/) |
| 学协程、`await`、`spawn` 与事件循环 | [异步：Task、await 与事件循环](/docs/async/) |
| 查标准库函数 | [标准库](/docs/stdlib/) |
| 知道某个功能能不能用 | [路线图与限制](/docs/roadmap/) |
| 理解编译器 | [编译器内部](/docs/runtime/) |
| 查命令行选项 | [工具与诊断](/docs/cli-diagnostics/) |
| 在 VS Code 中使用补全、跳转与诊断 | [VS Code 工具包与最小 LSP](/docs/vscode-lsp/) |
| 安装或编写原生扩展、使用 jadeer.godot / jadeer-collections / jadeer-ecs | [扩展与可选库](/docs/extensions/) |
| 给代码与文档建一个可模糊查询的本地索引 | [jadeer-rag：本地检索索引](/docs/jadeer-rag/) |
| 跟着完整应用或扩展库教程动手做 | [示例](#示例) |

## 教程系列：从入门到完整项目

七篇教程围绕同一个逐步长大的命令行文本分析工具展开：从 `wordcount` 到多文件的 `wordlab`，再到并发运行多个作业的异步版本。前六篇是主线，第七篇是异步进阶。建议按顺序阅读；每篇开头列出前置条件和完成后的效果。

1. [教程 1：词频统计](/docs/tutorial-wordcount/)——从 `jadeer new` 和第一个程序开始，读文件、切词，用 `Array` 与 `Dictionary` 统计词频并支持阈值筛选。
2. [教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)——系统练习标量、运算符、控制流与 `String`/`Array`/`Dictionary`/`Set`/`Tuple`/`Range`，并掌握可空类型和流敏感收窄，做出排序报告。
3. [教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)——学默认参数、关键字实参、`*args`/`**kwargs`、`out` 与实参展开，以及 `Callable`、lambda 与闭包。
4. [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)——学类、继承、枚举、泛型、抽象类、trait/接口、异常处理与 `with`，把报告器对象化。
5. [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)——学 `match`/`case` 的模式、守卫与穷尽性，以及 `signal` 的声明、连接与同步发射，完成事件驱动的分析器。
6. [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)——学多文件项目与导入、完整工具链、诊断 JSON、退出码与标准库，完成多文件的 `wordlab`。
7. [教程 7：异步任务与事件循环](/docs/tutorial-async/)——学协程、`await`、`spawn`、虚拟时钟与任务失败处理，让三个章节的统计作业并发完成。

每篇教程都有可运行的完整程序、运行命令和实际输出。先按[快速开始](/docs/getting-started/)准备好工具链，再从教程 1 开始。

## 第一个程序

```jadeer title="hello.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

```text
Hello, Jadeer!
```

Jadeer 用缩进划分代码块，每条语句占一行。程序从 `main` 函数开始执行。完整的编译与运行步骤见[快速开始](/docs/getting-started/)。

## 文档的结构

### 入门

从头开始把 Jadeer 用起来。本页是总览，下面是入门组的其余页面：

- [快速开始](/docs/getting-started/)——只拿三个文件或用源码构建工具链，编译并运行第一个程序
- [项目结构](/docs/project-structure/)——仓库的布局、最小运行集合，以及多文件项目
- 七篇项目驱动教程（按学习顺序）：
  - [教程 1：词频统计](/docs/tutorial-wordcount/)
  - [教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)
  - [教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)
  - [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)
  - [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)
  - [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)
  - [教程 7：异步任务与事件循环](/docs/tutorial-async/)

### 语言指南

按主题讲解语言的每个部分。每一页都有可以运行的示例。

- [语言概览](/docs/language-overview/)——Jadeer 的设计思路与整体样貌
- [基础语法](/docs/syntax-basics/)——缩进、变量、运算符、控制流、函数
- [函数与可空安全](/docs/functions-null-safety/)——函数声明，以及用 `T?` 表示“可能没有值”、流敏感收窄与类型测试
- [类型与容器](/docs/types-collections/)——`Array`、`Dictionary`、`Set`、`Tuple` 与 `Range`
- [异常处理](/docs/exceptions/)——`try` / `except` / `else` / `finally`、`raise`、内置与用户异常类
- [类与继承](/docs/classes/)——字段、构造器、继承与方法覆写
- [泛型与抽象类型](/docs/generics-abstractions/)——类型参数、abstract、trait 与 interface
- [调用语法](/docs/call-syntax/)——默认参数、关键字实参、varargs、`out` 与实参展开
- [模式匹配 match / case](/docs/match-case/)——`match`/`case` 语句、模式、守卫、穷尽性与绑定
- [上下文管理 with](/docs/with/)——`_enter` / `_exit` 协议、多管理器、异常抑制与替换、控制流清理
- [标准库](/docs/stdlib/)——文件与目录、环境、I/O、时间、文本、数字、字节、JSON、路径、子进程、日志与随机数
- [函数值、lambda 与闭包](/docs/closures/)——`Callable`、方法引用、动态调用、lambda 与捕获
- [signal 信号（同步 v1）](/docs/signal/)——`signal` 声明、`emit`/`connect`/`disconnect`/`is_connected`、同步发射与组合
- [异步：Task、await 与事件循环](/docs/async/)——协程、`Task[T]`、`await`、`spawn`、`sleep`、`yield_now`、事件循环与退出码

### 示例

完整应用与可选扩展库的渐进教程。每个示例都有可运行源码、真实截图或验证输出；适合在掌握入门语法后挑一个方向深入学习。

- [示例教程：用 jadeer.godot 写一个 TXT 编辑器](/docs/godot-txt-editor/)——渐进式第一个桌面应用：保存/加载、历史版本、可隐藏侧栏、输入快捷键与浅色主题
- [示例教程：用 jadeer-ecs 与 jadeer.godot 写弹跳粒子池](/docs/tutorial-ecs/)——多文件桌面应用：ECS 组件、系统、浅色主题与真实窗口截图
- [示例：用 jadeer.godot 写一个设置中心](/docs/godot-settings-center/)——M5 新控件、生成绑定、Callable 按钮桥、Theme 与 `jadeer run`
- [扩展教程：用 jadeer.godot_app_bindings 操作控件](/docs/tutorial-godot-bindings/)——38 类生成绑定的 headless 可运行教程（`examples/jadeer_bindings_tour`）
- [扩展教程：jadeer-ecs 最小 ECS（控制台）](/docs/tutorial-ecs-tour/)——不打开窗口，学 Entity/ComponentStore/World/System（`examples/jadeer_ecs_tour`）
- [扩展教程：jadeer-collections 常用容器速览](/docs/tutorial-collections-tour/)——Queue/Deque/RingBuffer/LRU/Graph/BitSet/UnionFind（`examples/jadeer_collections_tour`）
- [扩展教程：jadeer-pathfinding 算法与平滑](/docs/tutorial-pathfinding-tour/)——BFS/DFS/Dijkstra/A*/Greedy/Bidirectional、启发式与 string pulling（`examples/jadeer_pathfinding_tour`）
- [扩展教程：jadeer-navigation 四种导航方案](/docs/tutorial-navigation-tour/)——GridNavigator、FlowField、WaypointNavigator、PathFollower（`examples/jadeer_navigation_tour`）
- [示例教程：遗迹寻宝——用 jadeer-navigation 做一个小游戏](/docs/tutorial-godot-navigation-demo/)——9 步渐进式游戏教程：开始/地图/HUD/状态机 → A* 寻路 → PathFollower 行走 → 收集 → 倒计时 → 胜负结算与重开；导航只是其中一步，含真实截图与玩法 GIF
- [示例教程：状态机实验室——FSM、HFSM 与并行状态机](/docs/tutorial-state-machine-tour/)——地牢之门 FSM / 冒险者 HFSM（嵌套、冒泡、浅深历史）/ 门+冒险者+音乐并行；独立可运行示例 `examples/jadeer_state_machine_tour`
- [示例教程：黑板实验室——事实、规则与状态机守卫 AI](/docs/tutorial-blackboard-tour/)——类型化黑板、Scope、watcher、上升沿规则、快照，以及与 `jadeer-state-manager` 组合的守卫 AI；独立可运行示例 `examples/jadeer_blackboard_tour`

### 工程与参考

适合想深入了解或参与开发的人。

- [工具与诊断](/docs/cli-diagnostics/)——统一 `jadeer` 命令、结构化诊断 JSON、`jadeer-vm`/`jadeer-jbc` 参考，以及常见错误
- [离线包管理](/docs/package-management/)——`jadeer deps`：vendored 依赖、`jadeer.lock.json` 与模块映射
- [编译器内部](/docs/runtime/)——跟随一个程序走完编译的六个阶段
- [原生运行时](/docs/native-runtime/)——垃圾回收、虚拟机与字节码格式
- [自举编译器](/docs/selfhost-compiler/)——编译器如何编译它自己
- [项目命令 new / init](/docs/project-commands/)——项目创建规则、三个文件的最小运行集合、Unicode 资源与退出码
- [路线图与限制](/docs/roadmap/)——完整的能力清单、标准库各模块的边界与开发计划
- [VS Code 工具包与最小 LSP](/docs/vscode-lsp/)——安装、补全、悬停、跳转、诊断与相关设置
- [扩展与可选库](/docs/extensions/)——原生扩展的清单、发现规则与诊断；可选库一览
- [jadeer.godot：接入 Godot](/docs/jadeer-godot/)——句柄、场景树、属性、方法调用、Variant 与窗口模式
- [jadeer godot CLI](/docs/godot-cli/)——用 `jadeer godot init` 创建 Godot 工程，`doctor` 诊断、`info` 查看版本与哈希
- [jadeer-collections：数据结构库](/docs/jadeer-collections/)——队列、双端队列、环形缓冲、优先队列、LRU 缓存、前缀树、图、位集合、稀疏集合、并查集
- [jadeer-ecs：实体组件系统](/docs/jadeer-ecs/)——Entity、ComponentStore[T]、Query、System 与 ResourceStore[T]
- [jadeer-pathfinding：寻路算法库](/docs/jadeer-pathfinding/)——Grid 障碍/地形权重、BFS/DFS/Dijkstra/A*/Greedy/Bidirectional、平滑与加权图
- [jadeer-navigation：导航与路径规划](/docs/jadeer-navigation/)——GridNavigator、FlowField、WaypointNavigator、PathFollower；依赖 jadeer-pathfinding
- [jadeer-state-manager：FSM、分层状态机与并行状态机](/docs/jadeer-state-manager/)——StateMachine、HierarchicalStateMachine、ParallelStateMachine、守卫/动作/条件、事件冒泡、浅/深历史与并行区域
- [jadeer-blackboard：类型化共享黑板](/docs/jadeer-blackboard/)——String/int/float/bool/object 事实、Scope、精确/前缀/全量 watcher、上升沿规则、snapshot/restore 与状态机组合
- [jadeer-rag：本地检索索引](/docs/jadeer-rag/)——扫描 Jadeer 项目、Markdown 与 JSON，建立 BM25 + 模糊 + RRF 索引；`index` / `incremental` / `search` / `serve`

## 文档约定

- 代码块标注 `jadeer` 的是源码，标注 `text` 的是输出。
- 示例中的输出都是实际运行的结果；错误示例会给出实际诊断码。
- 命令以 PowerShell 给出。参考页的示例默认在仓库根目录执行；教程会在各自的练习目录执行，每段命令前会说明当前目录。
- 每篇教程开头列出前置条件；语言指南页面可以独立查阅，遇到新概念会链接到对应页面。

:::tip 使用搜索
按 `Ctrl + K` 可以搜索全部文档。
:::
