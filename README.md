# Jadeer 文档

Jadeer 官方中文文档的源码。在线地址：<https://deerluuu.github.io/jadeer-docs/>

文档使用自研的静态站点生成器，输出纯 HTML/CSS/JS，不依赖任何外部资源。

- **文档仓库**：<https://github.com/DeerLuuu/jadeer-docs>
- **Jadeer 主仓库**：<https://github.com/DeerLuuu/jadeer>
- **许可证**：[LICENSE](LICENSE)（MIT，Copyright (c) 2026 DeerLuuu）

## 内容结构

```text
content/docs/
├── 入门
│   ├── index.md                                   文档总览
│   ├── getting-started.md                         快速开始
│   ├── project-structure.md                       项目结构
│   ├── tutorial-wordcount.md                      教程 1：词频统计
│   ├── tutorial-collections-and-null-safety.md     教程 2：类型、容器与可空安全
│   ├── tutorial-functions-and-calls.md             教程 3：函数、调用语法与闭包
│   ├── tutorial-objects-and-errors.md              教程 4：类、抽象与异常处理
│   ├── tutorial-match-and-signals.md               教程 5：模式匹配与 signal 信号
│   ├── tutorial-project-and-tooling.md             教程 6：多文件项目、标准库与工具链
│   └── tutorial-async.md                          教程 7：异步任务与事件循环
├── 语言指南
│   ├── language-overview.md                       语言概览
│   ├── syntax-basics.md                           基础语法
│   ├── functions-null-safety.md                   函数与可空安全
│   ├── types-collections.md                       类型与容器
│   ├── exceptions.md                              异常处理
│   ├── classes.md                                 类与继承
│   ├── generics-abstractions.md                   泛型与抽象类型
│   ├── call-syntax.md                             调用语法
│   ├── match-case.md                              模式匹配 match / case
│   ├── with.md                                    上下文管理 with
│   ├── stdlib.md                                  标准库
│   ├── closures.md                                函数值、lambda 与闭包
│   ├── signal.md                                  signal 信号（同步 v1）
│   └── async.md                                   异步：Task、await 与事件循环
├── 示例
│   ├── godot-txt-editor.md                        教程：第一个桌面应用——TXT 编辑器
│   ├── tutorial-ecs.md                            教程：jadeer-ecs 与 jadeer.godot 弹跳粒子池
│   ├── godot-settings-center.md                  示例：用 jadeer.godot 写一个设置中心
│   ├── tutorial-godot-bindings.md                扩展教程：jadeer.godot_app_bindings 生成绑定
│   ├── tutorial-ecs-tour.md                      扩展教程：jadeer-ecs 最小 ECS（控制台）
│   ├── tutorial-collections-tour.md              扩展教程：jadeer-collections 常用容器速览
│   ├── tutorial-pathfinding-tour.md              扩展教程：jadeer-pathfinding 算法与平滑
│   ├── tutorial-navigation-tour.md               扩展教程：jadeer-navigation 四种导航方案
│   ├── tutorial-godot-navigation-demo.md          示例教程：遗迹寻宝——用 jadeer-navigation 做一个小游戏
│   ├── tutorial-state-machine-tour.md             示例教程：状态机实验室——FSM、HFSM 与并行状态机
│   └── tutorial-blackboard-tour.md                示例教程：黑板实验室——事实、规则与状态机守卫 AI
└── 工程与参考
    ├── cli-diagnostics.md                         工具与诊断
    ├── package-management.md                      离线包管理（vendor 依赖与 jadeer.lock.json）
    ├── runtime.md                                 编译器内部
    ├── native-runtime.md                          原生运行时
    ├── selfhost-compiler.md                       自举编译器
    ├── project-commands.md                        项目命令 new / init
    ├── roadmap.md                                 路线图与限制
    ├── vscode-lsp.md                              VS Code 工具包与最小 LSP
    ├── extensions.md                              扩展与可选库
    ├── jadeer-godot.md                            jadeer.godot：接入 Godot
    ├── jadeer-collections.md                      jadeer-collections：数据结构库
    ├── jadeer-ecs.md                              jadeer-ecs：实体组件系统
    ├── cli-extensions.md                          CLI 命令扩展（jadeer-cli-extension.json）
    ├── godot-cli.md                               jadeer godot CLI：项目初始化、诊断与信息
    ├── jadeer-pathfinding.md                      jadeer-pathfinding：寻路算法库
    ├── jadeer-navigation.md                       jadeer-navigation：导航与路径规划
    ├── jadeer-state-manager.md                    jadeer-state-manager：FSM、分层状态机与并行状态机
    ├── jadeer-blackboard.md                       jadeer-blackboard：类型化共享黑板
    └── jadeer-rag.md                              jadeer-rag：本地检索索引
```

共 54 篇：入门 10 篇（总览、快速开始、项目结构与七篇教程）、语言指南 14 篇、示例 11 篇、工程与参考 19 篇。树中的顺序与各篇 front matter 的 `section` / `order` 一致。

每篇文档顶部的 front matter 决定它属于哪个分组、如何排序：

```yaml
---
title: 页面标题
description: 页面摘要，用于搜索与分享
section: 语言指南        # 入门 / 语言指南 / 工程与参考
order: 4                 # 同组内的顺序
navKey: language         # 可选，指定高亮的顶部导航项
---
```

## 教程体系与示例约定

六篇主线教程按顺序讲同一个逐步长大的文本分析工具：`wordcount` → `wordreport` → `wordfilter` → 对象化报告器 → 事件驱动分析器 → 多文件 `wordlab`；教程 7 是异步进阶篇，让多个统计作业并发运行。

| # | 教程文件（同时是 slug） | 主要内容 | 贯穿程序 |
|---:|---|---|---|
| 1 | [tutorial-wordcount.md](content/docs/tutorial-wordcount.md) | 读文件、切词、数组与字典、命令行参数 | `wordcount` |
| 2 | [tutorial-collections-and-null-safety.md](content/docs/tutorial-collections-and-null-safety.md) | 标量、运算符、控制流、全部常用容器、可空与收窄 | `wordreport` |
| 3 | [tutorial-functions-and-calls.md](content/docs/tutorial-functions-and-calls.md) | 默认/关键字参数、varargs、`out`、实参展开、`Callable`、lambda、闭包 | `wordfilter` |
| 4 | [tutorial-objects-and-errors.md](content/docs/tutorial-objects-and-errors.md) | 类、继承、枚举、泛型、抽象类、trait/接口、异常与 `with` | 对象化报告器 |
| 5 | [tutorial-match-and-signals.md](content/docs/tutorial-match-and-signals.md) | `match` 模式、守卫与穷尽性，`signal` 声明、连接与同步发射 | 事件驱动分析器 |
| 6 | [tutorial-project-and-tooling.md](content/docs/tutorial-project-and-tooling.md) | 多文件项目与导入、统一命令与底层工具、诊断 JSON、退出码、标准库 | `wordlab` |
| 7 | [tutorial-async.md](content/docs/tutorial-async.md) | 协程、`Task[T]`、`await`、`spawn`、`sleep`、`yield_now`、惰性任务、虚拟时钟、任务失败处理 | 并发统计三个章节 |

- 教程按编号顺序阅读。每篇开头列出前置条件，正文给出学习目标、最终效果、完整程序、运行命令与预期输出，结尾给出小结、练习和下一篇的入口（教程 6 指向教程 7，教程 7 指向参考页与路线图）。
- 教程里的完整程序必须自足，必须是能通过当前 `build/selfhost/stage1.jbc` 编译并实际运行的程序；运行命令后的 `text` 块就是它的期望输出，不能凭推测填写。只展示函数或局部语句时，正文要明确说明它是片段以及接续在哪份完整程序上。
- 单文件示例的目录约定是 `docs-site/examples/<名称>/main.jde`；教程相关示例使用 `tutorial-<主题>` 命名：教程 1 的示例在 `examples/tutorial-wordcount/`，教程 7 的六个示例在 `examples/tutorial-async-*/`；异步参考页的两个示例在 `examples/async-hello/` 与 `examples/async-event-loop/`。教程 2–6 的步骤程序在各自的正文里逐段实测，尚未登记为示例目录。需要输入文件时，把输入文件放在示例目录里，并在验证用例中复制到运行目录。
- 新增或修改可自动验证的示例时，必须登记到 `scripts/verify-examples.mjs` 的 `cases`（或新增、并由 npm script 调用的等价验证脚本）；`verify-examples` 会把 `examples/` 下未登记的顶层目录报告为问题。
- 负例不要放进 `examples/`。应放到 `examples/` 之外的独立负例目录（例如 `docs-site/negatives/`），由专门的验证脚本断言 `jadeer check --json` 的退出码和 `diagnostics[].code`；运行期反例还要断言退出码与 stderr。教程 4–6 的多文件项目、标准输入、期望 stderr/退出码等用例，同样要先在验证脚本里增加相应能力并登记。
- 当前的 `scripts/verify-examples.mjs` 依据自己的 `cases` 表检查单文件示例（程序参数、复制输入文件、`cwd`、stdout 比较）；`scripts/verify-toolchain.mjs` 负责三份自举镜像的一致性，并运行脚本中登记的代表性 fixture 与一个项目模式用例。具体支持的字段与当前覆盖范围以这两个脚本和 npm 命令的实际输出为准。
- `docs-site/.run/review/` 是本地内部审阅草稿（git ignored），不要提交、不要发布，也不要在站点正文中链接。

## 写作约定

文档面向读者，而不是面向项目的开发历史。写新内容时请遵循：

- **先说是什么，再说怎么用。** 每个概念配一个可以运行的最小示例，并给出实际输出。
- **输出必须是真实的。** 示例的输出要来自实际的编译与运行，不能凭推测填写。
- **边界写进提示块。** 用 `:::note`、`:::tip`、`:::warning`、`:::danger` 承载注意事项，不要在正文里反复声明。
- **给出可搜索的错误关键词。** 提到编译失败时，写明诊断的代码或信息，方便读者对照。
- **不写开发过程的叙事。** 阶段编号、内部代号、模型名、日期标题、与其他实现的对比、固定点哈希/字节数等都不属于读者页面。
- **完整程序要自足，片段要说明。** 带 `main` 的代码块必须是可直接编译运行的完整程序；只展示片段时写明接续关系。
- **先核对事实再落笔。** 语言行为、标准库签名、命令选项与输出都要按本 README 末尾的“事实来源”核对；不确定就先写最小探针实测或删掉断言。
- **站内链接用 `/docs/<slug>/`**，锚点写在 `#` 之后；不要链接未发布的内部文档、私有仓库资料或 `.run/` 下的草稿。修改后运行 `npm run build` 与 `npm run check`。
- 正文从 `##` 开始，标题由站点根据 front matter 生成；front matter 的 `updated` 是唯一的日期元数据，正文与标题不写日期标签。

可用的 Markdown 扩展：

| 写法 | 作用 |
|---|---|
| ```` ```jadeer title="hello.jde" ```` | 带文件名标题的代码块 |
| ```` ```text ```` | 输出或普通文本 |
| ```` ```powershell ```` | 命令 |
| `:::note 标题 … :::` | 提示块，类型有 `note`、`tip`、`warning`、`danger` |
| GFM 表格 | 自动带横向滚动容器 |

## 本地预览

需要 Node.js 20 或更新。在 `docs-site/` 目录执行：

```powershell
npm ci
npm run build
npm run preview        # http://127.0.0.1:8088/
```

## 检查

```powershell
npm run build
npm run check          # 检查内部链接、锚点、重复 id 与必需产物
```

`check` 会遍历 `dist/` 下的所有 HTML，确保每个内部链接与页内锚点都能解析。

### 验证示例

文档里的示例必须能在真实的 Jadeer 上运行。验证需要一份本地 Jadeer 仓库，包含 `compiler/`、`build/selfhost/stage1.jbc` 以及构建好的原生工具。把 `docs-site` 放在 Jadeer 仓库内时，脚本会自动定位仓库；也可以显式设置 `JADEER_ROOT`：

```powershell
$env:JADEER_ROOT = 'C:\path\to\jadeer'
cmake -S "$env:JADEER_ROOT\runtime-native" -B "$env:JADEER_ROOT\build" -G "Visual Studio 17 2022" -A x64
cmake --build "$env:JADEER_ROOT\build" --config Release --target jadeer jadeer-vm jadeer-jbc

npm run verify            # 编译并运行 examples/ 下已登记的示例
npm run verify:toolchain  # 核对三份镜像一致，并运行脚本登记的工具链用例
```

如果 `cmake` 不在 `PATH` 中，请使用 Visual Studio 的 Developer PowerShell，或把随 VS 安装的 CMake 目录加入 `PATH`。脚本不读取 `JADEER_STAGE1`：编译器种子始终是 `$env:JADEER_ROOT\build\selfhost\stage1.jbc`。

两个验证脚本选择原生工具的顺序相同：先找 `runtime-native/out/build/x64-Debug` 下的对应可执行文件（如果存在），再找 `build/Release`，最后找 `build`。`JADEER_VM` 与 `JADEER_JBC` 可以覆盖这两个选择，且优先于自动查找。验收或记录证据时，请像下面这样显式指向一份新的 Release 构建，并在报告中写明所用工具：

```powershell
$env:JADEER_VM  = "$env:JADEER_ROOT\build\Release\jadeer-vm.exe"
$env:JADEER_JBC = "$env:JADEER_ROOT\build\Release\jadeer-jbc.exe"
npm run verify
npm run verify:toolchain
```

- `verify` 用 `stage1.jbc` 经 `jadeer-vm` 编译每个已登记示例，经 `jadeer-jbc validate` 校验镜像，再在隔离的临时目录中运行并比对 stdout。当前脚本对 stdout 做 CRLF→LF、去行尾空白与整段 trim 后比较；stderr 与退出码需要由专门的断言（或扩展后的脚本）检查。
- `verify:toolchain` 检查 `build/selfhost/stage1.jbc`、`stage2.jbc`、`stage3.jbc` 三份镜像逐字节一致，并运行脚本中登记的 fixture 代表用例（编译、validate、info、运行）与 `containers_project` 项目用例。登记的范围覆盖语言的各个特性与标准库的每个模块（含 `compiler/fixtures/runtime_foundations/` 下 JSON、路径、文件系统扩展、日志与随机数的自检用例，以及 `compiler/fixtures/async_t1_tests/` 下协程、`await` 与 `spawn` 的正例）。它**不是**遍历 `compiler/fixtures/` 的全部文件；fixture 清单以 `scripts/verify-toolchain.mjs` 里的 `cases` 表为准，每条带 `expect` 的用例都会逐字比对 stdout。
- `examples/` 中新增目录或教程示例时，要同步更新 `scripts/verify-examples.mjs` 的用例表（以及必要的验证脚本或 npm script），再更新本 README。未登记的顶层示例目录会让 `verify` 报错。

### 部署

推送到 `main` 后，GitHub Actions 会自动构建并发布到 GitHub Pages，见 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)。站点部署在项目路径 `/jadeer-docs/` 下，构建时通过 `DOCS_BASE_PATH` 指定。

本地模拟线上路径：

```powershell
$env:DOCS_BASE_PATH = '/jadeer-docs/'
npm run build
npm run check
node server.mjs --host 127.0.0.1 --port 8099
```

## 事实来源

修改文档内容时，以下列内容为准，不要凭记忆：

| 内容 | 依据 |
|---|---|
| 语言行为与示例输出 | `compiler/fixtures/` 中的正例与反例，以及用 `build/selfhost/stage1.jbc` 实际编译、校验、运行的结果 |
| 内建函数、内建方法与标准库签名 | `compiler/src/sema/sema.jde` 中的内建/标准库签名表，并与 fixtures 和实际运行对照 |
| 命令行选项与退出码 | `jadeer --help`、`jadeer-vm --help`、`jadeer-jbc --help`、编译器的 `--help`，以及 `runtime-native/tools/*.c` 的实现 |
| 诊断 JSON 的结构与诊断码 | `jadeer check <入口> --json` 的实际输出、`runtime-native/tools/jadeer.c` 与 `runtime-native/src/` |
| 固定点数据 | `build/selfhost/fixpoint.txt` 与三份镜像的实际哈希；只用于内部核对，不写进读者页 |
| 运行时细节 | `runtime-native/src/`、`runtime-native/include/` 与相关测试 |
| 能力边界 | [路线图与限制](content/docs/roadmap.md)，每一条都应经过实际验证 |

修改后至少运行 `npm run build` 与 `npm run check`；如果改了示例、验证脚本或工具链相关描述，再按上面的方式运行 `npm run verify` 和 `npm run verify:toolchain`。
