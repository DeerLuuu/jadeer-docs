---
title: 项目结构
description: Jadeer 仓库的目录布局，以及如何用多个源文件组织一个项目。
section: 入门
order: 2
updated: 2026-12-21
---

本页介绍 Jadeer 仓库里有什么，以及如何把程序拆分成多个文件。

## 仓库布局

```text
jadeer/
├── LICENSE
├── README.md
├── build/selfhost/        自举编译器镜像
│   ├── stage1.jbc
│   ├── stage2.jbc
│   ├── stage3.jbc
│   └── fixpoint.txt
├── compiler/
│   ├── src/               用 Jadeer 编写的编译器
│   │   └── diagnostics/   结构化诊断 JSON 输出（--diagnostics-json）
│   └── fixtures/          回归测试用例
├── scripts/               命令行工具的验收脚本
├── tests/                 结构化诊断的回归用例
└── runtime-native/
    ├── include/           公开 C API
    ├── src/               运行时、虚拟机与内建函数
    ├── tools/             jadeer（统一 CLI）、jadeer-vm 与 jadeer-jbc
    └── tests/             单元测试
```

| 目录 | 内容 |
|---|---|
| `compiler/src` | 编译器本身，全部由 Jadeer 源码写成 |
| `compiler/fixtures` | 编译器的回归用例。文件名以 `jbc_`、`batch1_`、`exc_` 开头的是应当编译通过的用例，以 `neg_` 开头的是应当被拒绝的用例 |
| `runtime-native` | C11 实现的运行时库与三个命令行工具（统一 `jadeer`、`jadeer-vm`、`jadeer-jbc`） |
| `build/selfhost` | 编译器镜像。`stage1.jbc` 可直接使用 |
| `scripts` | `test-jadeer-cli.ps1`，统一命令行的验收脚本 |
| `tests` | `diagnostics_json/`，结构化诊断的回归用例 |

`build/selfhost` 下的三个镜像大小与内容完全相同：`stage1` 编译出 `stage2`，`stage2` 再编译出 `stage3`，而 `stage3` 与 `stage2` 逐字节一致。这称为**自举固定点**，它证明编译器已经能够稳定地编译自身。详见[自举编译器](/docs/selfhost-compiler/)。

## 编译器如何工作

```text
.jde 源文件
   │  jadeer build/check/run（内部由 jadeer-vm 运行 stage1.jbc）
   ▼
词法分析 → 语法分析 → 语义分析 → 中间表示 → 模块链接 → 字节码发射
   │
   ▼
.jbc 镜像  ──►  jadeer-jbc 检查（或 jadeer check --json 看结构化诊断）
   │
   ▼
jadeer run（内部 jadeer-vm 执行）／jadeer-vm 直接执行
```

编译器是用 Jadeer 自己写的，因此运行它也就是在运行一个 Jadeer 程序。

## 多文件项目

不指定 `--sema-root` 时为**单文件模式**，编译器只编译入口文件，不能使用 `import`。指定 `--sema-root <目录>` 后为**项目模式**，编译器会把整个目录当作一个项目，加载其中所有的 `import`，并把它们链接成一个 `.jbc` 镜像。

假设有这样一个项目：

```text
hello/
├── main.jde
└── util/
    └── greet.jde
```

```jadeer title="hello/util/greet.jde"
func greet(name: String) -> String:
    return "你好, " + name
```

```jadeer title="hello/main.jde"
from util.greet import greet

func main() -> void:
    print(greet("Jadeer"))
```

用统一 `jadeer` 命令把 `hello` 目录作为 `--sema-root`：

```powershell
.\build\Release\jadeer.exe run .\hello\main.jde --sema-root .\hello
.\build\Release\jadeer.exe build .\hello\main.jde --sema-root .\hello -o .\hello\app.jbc --diagnostics-json .\hello\diag.json
.\build\Release\jadeer.exe check .\hello\main.jde --sema-root .\hello --json
```

输出：

```text
你好, Jadeer
```

底层 `JBC: wrote ... modules 2 ...` 中的 `modules 2` 表示两个文件已被链接进同一个镜像；结构化文档中则体现为 `mode="project"`、`module` 为入口模块名、`diagnostics` 为空。

## 导入的写法

| 写法 | 含义 |
|---|---|
| `from util.greet import greet` | 从 `util/greet.jde` 导入 `greet` |
| `from util.greet import greet as hello` | 导入并起别名 |
| `from ..sibling.mod import x` | 相对导入，`..` 表示上一级目录 |
| `from mod import *` | 导入模块的全部公开名称 |

模块路径以 `.` 分隔，并与目录结构一一对应。

:::warning 循环导入
两个模块互相导入会产生 `ImportCycle` 诊断，镜像不会被写出。请把共用的定义放到一个被双方导入的第三个模块中。
:::

## 查看编译器的中间结果

编译器可以把各个阶段的结果打印出来，便于调试：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc -- .\hello.jde --parse
```

直接经 `jadeer-vm` 运行 stage1 时，请在仓库根目录执行（编译器按相对路径加载 Unicode 标量表）。日常编译/检查推荐直接用上面的统一 `jadeer` 命令。

| 选项 | 输出 |
|---|---|
| `--parse` | 语法树摘要与语法错误 |
| `--sema` | 语义分析的诊断 |
| `--hir` | 中间表示 |
| `--dump` | 完整的语法树文本 |
| `--dump-view <文件>` | 可交互的语法树 HTML 页面 |

运行 `-- --help` 可以查看全部选项。

## 泛型 / 抽象类型批次的 fixtures（2026-12-22）

除旧 fixtures 外，`compiler/fixtures/` 还包含本批新增的回归用例：`gen_t2_*`（泛型前端，45 个顶层 `.jde` + `gen_t2_project`）、`gen_t3_*`（泛型 emitter/runtime，9 个顶层 `.jde` + `gen_t3_project`）、`oop_*`（abstract/trait/interface，46 个顶层 `.jde` + `oop_project_iface`/`oop_project_trait`）及 runner/README；可重放的 oracle 探针语料在 `docs/probes/generics_abstract/`（277 条）。运行方式见 [泛型与抽象类型](/docs/generics-abstractions/) 与 [自举编译器](/docs/selfhost-compiler/#回归测试)。
