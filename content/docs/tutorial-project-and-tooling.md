---
title: 教程 6：多文件项目、标准库与工具链
description: 把 WordLab 拆成多文件项目，系统使用标准库函数族，并掌握 jadeer 命令、底层工具、诊断 JSON 与退出码。
section: 入门
order: 8
navKey: docs
updated: 2026-12-27
---

这是「从词频统计到 WordLab」六篇主线教程的最后一篇（之后还有一篇异步进阶的[教程 7](/docs/tutorial-async/)）。前五篇的程序都在一个 `main.jde` 里；这一篇把它变成可持续的多文件项目 `wordlab6`：入口、文本处理、统计、报告和事件各在一个模块里；同时把标准库的每个函数族与工具链的常用命令系统过一遍。完成后，你会用 `jadeer new` / `init` 起项目，用 `from ... import ...` 组织模块，用 `jadeer check` / `build` / `run` 完成日常流程，并能读人类可读诊断、结构化诊断 JSON 与各类退出码。

本篇把单文件标准库练习放在上一篇的 `wordlab` 目录里，把新建的演示项目叫 `hello6`，把最终的多文件项目叫 `wordlab6`。`wordlab6` 的项目根只放项目自己的源码和数据——带 `--sema-root` 的统一命令会把根下所有 `.jde` 纳入项目，草稿和反例要放到根外。

## 你将学到什么

完成本篇后，你可以：

- 用 `jadeer new` / `jadeer init` 创建与初始化项目，知道模板只生成一个 `main.jde`，以及最小三件套是什么。
- 写多文件项目：绝对模块路径、别名导入、通配符导入、相对导入、`--sema-root` 项目模式与循环导入诊断。
- 使用统一 `jadeer` 的 `build` / `run` / `check` 及其选项、退出码与工具链定位环境变量；知道没有 `jadeer compile`。
- 用底层 `jadeer-vm` + `stage1.jbc` 与 `--emit-jbc` 编译，用 `jadeer-jbc validate` / `info` / `dump` 检查镜像，并读懂编译器的分阶段调试选项。
- 系统使用内建函数和 `std.fs`、`std.env`、`std.io`、`std.time`、`std.text`、`std.num`、`std.bytes`，分清宿主异常与语言异常。
- 用 `std.json` 保存与读取配置，用 `std.path` 拼接路径，用 `std.log` 写日志，用 `std.random` 生成可复现的随机数，并用 `std.process` 调用命令行工具。
- 把前五篇的 WordLab 拆成多文件、含跨模块 signal 的最终项目，并按发布前检查清单验证。

可以配合这些参考页阅读：[项目命令 new / init](/docs/project-commands/)、[项目结构](/docs/project-structure/)、[工具与诊断](/docs/cli-diagnostics/)、[标准库](/docs/stdlib/)、[类与继承](/docs/classes/)、[signal 信号（同步 v1）](/docs/signal/)。

## 前置条件

先完成本系列的前五篇，尤其是[教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)与[教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)。你需要已经能写类、接口、`try` / `except`、`with`、`match` 与 signal，并会用 `jadeer run` 运行单文件程序。

本篇命令中的 `jadeer` 指统一命令。如果你没有把它所在的 `build\Release` 加进 PATH，请换成可执行文件的完整路径；T6-4 起还会用 `$root` 表示 Jadeer 仓库根（例如 `S:\jadeer`），请替换成你自己的实际路径。`jadeer-vm`、`jadeer-jbc` 和 `build\selfhost\stage1.jbc` 都在这个仓库布局里；只拿三个文件部署时，按[快速开始](/docs/getting-started/)或[项目命令](/docs/project-commands/)的说明定位它们。

## 最终效果

在这一篇里，程序变成下面的多文件项目（入口 `app/main.jde`，库模块在 `lib/` 下）：

```text
wordlab6/
├── app/
│   └── main.jde
├── lib/
│   ├── events.jde
│   ├── report.jde
│   ├── stats.jde
│   └── text.jde
└── sample.txt
```

在项目根目录执行：

```powershell
jadeer run .\app\main.jde --sema-root .
```

会得到：

```text
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
words 9
progress 1
progress 2
```

（这段输出在 T6-12 / T6-13 会再次出现，并解释每一行从哪里来。）下面从项目结构开始。

---

## T6-1 项目结构与 jadeer new / init

**目标**：会创建空白项目；知道一个 Jadeer 项目最小需要什么，以及 `new` 与 `init` 各自在什么时候使用。

**用户项目与工具链。** 你的项目只包含源码和数据：`main.jde`（或 `app/main.jde`）、若干库模块和输入文件。Jadeer 工具链是另一回事：运行程序和编译所需的**最小三件套**是：

| 文件 | 作用 |
|---|---|
| `jadeer.exe` | 统一命令：`new` / `init` / `build` / `run` / `check` |
| `jadeer-vm.exe` | 运行 `.jbc` 镜像；统一命令也靠它运行编译器和用户程序；内置 Unicode 标量资源回退 |
| `stage1.jbc` | 自举编译器镜像；统一命令靠它编译源码 |
| `jadeer-jbc.exe` | 可选：只读地校验、查看和反汇编 `.jbc` 镜像（T6-4） |

把 `jadeer.exe`、`jadeer-vm.exe` 与 `stage1.jbc` 放到同一目录即可在任意 cwd 使用，不需要编译器源码树或外部 Unicode 标量表；`jadeer` 默认从可执行文件目录及其祖先目录定位后两者。`jadeer new` / `init` 本身不需要编译器或 VM，也不联网。

**用 new 创建项目。** 在你想放项目的父目录中运行：

```powershell
jadeer new hello6
```

预期输出（成功块恰好是 5 行：第一行、空行、`Next steps:`、两行缩进命令）：

```text
jadeer: created project: hello6

Next steps:
  cd "hello6"
  jadeer run main.jde
```

进入项目后，唯一的源码文件是模板 `main.jde`：

```jadeer title="main.jde"
# Jadeer project created by jadeer new.

func main() -> void:
    print("Hello, Jadeer!")
```

```powershell
cd hello6
jadeer check main.jde
jadeer run main.jde
```

```text
jadeer: check ok: main.jde
Hello, Jadeer!
```

`new` 的规则：

- 目标目录不存在（含缺失的父目录）或存在且为空：创建目录并写入 `main.jde`。它**不会**创建 `.git`、`.gitignore`、README、项目清单或任何其他文件；也没有依赖管理、网络访问或模板选择。
- 目标目录已存在且非空（包括只有隐藏文件或空子目录）：拒绝，退出码 3，stderr 为 `jadeer: error: project directory is not empty: hello6`；不改动任何内容。例如紧接着再运行一次 `jadeer new hello6`。
- 目标是文件系统根时拒绝；以 `-` 开头的路径要写成 `.\-name` 之类，否则会被当作选项。没有 `--force`、`--template`、`--name`、`--no-git` 等选项；只接受 `-h` / `--help`。
- 成功时路径按你传入的文本回显；`jadeer new` 不接受 `--json`、`--diagnostics-json` 等选项（退出码 2）。

**用 init 初始化已有目录。** `jadeer init [path]` 不创建目录，默认作用于当前目录；它可以补上模板，或确认模板还在：

```powershell
New-Item -ItemType Directory init-demo | Out-Null
jadeer init .\init-demo
```

```text
jadeer: initialized project: .\init-demo

Next steps:
  cd ".\init-demo"
  jadeer run main.jde
```

它只写同样的 `main.jde` 模板，目录里已有的其他文件原样保留。再次运行：

```powershell
jadeer init .\init-demo
```

输出变为单行 `jadeer: project already initialized: .\init-demo`，退出码 0。`init` 的规则：

- 只有 `main.jde` 的字节**完全等于模板**时才幂等成功。编辑它、改换行（例如被编辑器存成 CRLF）或增加空行后，`jadeer init` 会以退出码 3 拒绝并提示 `jadeer: error: main.jde already exists with different content: .\init-demo\main.jde`；它不会覆盖你的文件。
- 目录不存在时退出码 3：`jadeer: error: project directory not found: missing`；`main.jde` 不可读或不是普通文件时也会拒绝。允许目录里已有 `.git`、README 等。
- `init` 和 `new` 共用同一个固定模板。重复执行 `init` 是安全的；`new` 则不会进入已有非空目录。

`new` / `init` 的退出码只有三种：0 成功（包括 `init` 的幂等成功）、2 用法错误（缺少路径、路径多余参数、未知选项）、3 路径/冲突/权限/I/O 错误。用法错误在 stderr 有两行：`jadeer: usage error: …` 与 `Try 'jadeer --help' for more information.`；例如不带路径的 `jadeer new` 会打印 `jadeer: usage error: missing project path`。`-h` / `--help` 优先于其他用法错误。

:::tip 模板不是约定
模板只是固定文本：它只调用 `print`，不导入任何模块，所以始终能作为一个最小 `main.jde` 使用。不要依赖模板的哈希或字节数；如果你编辑了 `main.jde`，`jadeer init` 会把它当作不同内容拒绝，这是有意的保护。
:::

**检查点**：在 `hello6` 中，`jadeer check main.jde` 应打印 `jadeer: check ok: main.jde`，`jadeer run main.jde` 应打印 `Hello, Jadeer!`；再次运行 `jadeer new hello6` 应是退出码 3；再次运行 `jadeer init .\init-demo` 应是单行“已初始化”。

---

## T6-2 多文件项目与导入

**目标**：把代码拆到多个模块中，用项目模式编译；会写绝对导入、别名导入、通配符导入和相对导入，知道模块根的限制。

**单文件模式与项目模式。** 不带 `--sema-root` 时，只想编译一个入口 `.jde` 文件；本地模块不会被当作项目图解析（`std.*` 导入仍然可用）。带 `--sema-root <dir>` 时进入项目模式：入口必须位于这个源码根下，编译器从入口出发解析本地 `from ... import ...`，把整个导入图链接进同一个 `.jbc` 镜像。统一 `jadeer` 会对 `--sema-root` 做路径规范化；直接运行编译器镜像时，见下面的拼写提醒。

**项目根的卫生。** 用 `--sema-root` 的统一命令会把根目录下所有 `.jde` 纳入项目模块（而不只是入口导入到的文件）。因此：

- `wordlab6` 只放项目源码和 `sample.txt`；草稿、单文件练习、反例、旧备份都放到根外（例如单独的反例目录）。
- 如果根里混进一个语义错误的 `.jde`，`jadeer check .\app\main.jde --sema-root .` 会因为那个无关文件而失败；如果混进一个导入不存在模块的文件，耗时更早，可能直接报工具错误（退出码 3）。不要用“反正是没导入的文件”来纵容它。

**一个最小的相对导入项目。** 新建 `relative-demo` 目录，放入下面两个文件（这个项目和 `wordlab6` 分开）：

```jadeer title="relative-demo/app/main.jde"
from ..lib.text import shout

func main() -> void:
    print(shout("relative"))
```

```jadeer title="relative-demo/lib/text.jde"
func shout(text: String) -> String:
    return text + "!"
```

在 `relative-demo` 目录里运行：

```powershell
jadeer run .\app\main.jde --sema-root .
```

```text
relative!
```

这里 `app/main.jde` 的模块名是 `app.main`，`lib/text.jde` 的模块名是 `lib.text`。`from ..lib.text import shout` 是相对导入：从当前模块所在的包向外退一级到项目根，再进入 `lib.text`。相对层级写错、名字不存在或模块路径拼错时，会得到对应的导入诊断（T6-14）。

支持的导入写法（本篇实际使用了前四种）：

- 绝对路径：`from lib.text import shout`；
- 别名：`from lib.text import shout as loud`；
- 通配符：`from lib.report import *`（把该模块导出的顶层名字带进当前作用域；大项目里优先写显式名字）；
- 相对路径：`from ..lib.text import shout`、`from .helper import thing`；
- 标准库始终用 `from std.<模块> import <函数>`；`from std.fs import *` 不是当前支持的写法，标准库请按名字导入（T6-7 起会反复看到）。

当前教程统一使用 `from ... import ...`，够覆盖全部示例；不要从其他语言带入“模块对象”“命名空间对象”的写法——Jadeer 里导入的是名字，不是模块值。

**模块数量与镜像。** 项目模式成功时，编译输出会带 `modules N` 与入口的模块名。比如后面的 `wordlab6` 有 `app.main`、`lib.text`、`lib.stats`、`lib.report`、`lib.events` 五个模块，输出 `modules 5 … entry app.main`。单文件模式没有 `modules` 字段。

:::warning 入口路径拼写（直接驱动编译器时）
统一 `jadeer check/build/run` 会规范化路径，所以从项目根写 `jadeer check app/main.jde --sema-root .` 或 `jadeer check .\app\main.jde --sema-root .` 都可以。直接驱动编译器镜像时，入口的字符串和根的前缀要一致：在 `wordlab6` 根目录下，`jadeer-vm … -- .\app\main.jde --emit-jbc … --sema-root .` 成功；`… -- app/main.jde … --sema-root .` 实测失败，输出 `JBC: skipped: entry file is not under --sema-root: app/main.jde`。本篇的底层命令因此统一写 `.\app\main.jde`，或入口与根都用绝对路径。统一命令的 `--sema-root` 选项写在 `jadeer` 的参数里；直接驱动编译器时，`--sema-root` 是 `--` 之后传给编译器的参数。
:::

**项目模式的入口检查。** `--sema-root` 必须是可读目录（否则 `jadeer` 退出码 3，例如 `jadeer: error: sema root is not a readable directory: missingdir`）；入口不在该目录的词法路径下时，编译器报告 `EntryOutsideSemaRoot`（退出码 4，诊断 `phase` 为 `hir`，无 `file` / `span`）。在项目根里混放坏文件、`sema-root` 拼写不一致和真的循环导入是三种不同的失败，要按诊断的 `code` 和退出码区分。

**检查点**：`relative-demo` 应打印 `relative!`。把 `app/main.jde` 里的 `from ..lib.text import shout` 改成 `from lib.text import shout` 仍应成功（这是绝对路径写法）；故意把 `shout` 写成 `shout2` 应在 `diagnostics[].code` 里看到 `UnresolvedImportName`（T6-14 有完整说明）。不要把这个小项目放进 `wordlab6` 的根里；它们应该各自有独立的 `--sema-root`。

---

## T6-3 统一 jadeer 命令：build、run、check

**目标**：用统一命令完成日常的检查、构建与运行；知道每个子命令做什么、选项放在哪里、退出码表示什么。

统一命令的五个子命令与常用选项：

```text
jadeer new <path>
jadeer init [path]
jadeer build <entry.jde> [-o <out.jbc>] [--sema-root <dir>] [--diagnostics-json <path>]
jadeer check <entry.jde> [--sema-root <dir>] [--json] [--diagnostics-json <path>]
jadeer run   <entry.jde> [--sema-root <dir>] [--diagnostics-json <path>] [-- <program args>...]
jadeer --help | -h
jadeer --version
```

**没有 `jadeer compile`。** 编译并产出镜像是 `jadeer build`； `--emit-jbc` 是底层编译器（T6-4）的选项，不是 `jadeer build` 的选项。误写时统一命令会以退出码 2 给出用法错误：

```powershell
jadeer compile hello.jde
```

```text
jadeer: usage error: unknown subcommand (expected build, run, check, new or init)
Try 'jadeer --help' for more information.
```

**在 `hello6` 中练习。** 进入 `hello6`，运行下面的命令并观察输出：

```powershell
jadeer check main.jde
jadeer run main.jde
jadeer build main.jde
jadeer build main.jde -o app.jbc
```

```text
jadeer: check ok: main.jde
Hello, Jadeer!
jadeer: built main.jbc
jadeer: built app.jbc
```

- `jadeer check` 跑完整编译管线（词法、语法、语义、HIR lowering、link、字节码发射），成功时 stdout 是 `jadeer: check ok: <入口>`；它**不发布** `.jbc`。`--json` 把这个编译过程的结构化诊断 JSON 原样写到 stdout（只有 JSON，没有“check ok”行）。
- `jadeer build` 编译成功后**原子地发布** `.jbc`：默认把入口的 `.jde` 后缀换成 `.jbc`（同目录），`-o` 可以指定输出。`build` 失败时退出码 4，目标 `.jbc` 不创建也不覆盖（T6-14 有一个保留旧文件的验证方法）。
- `jadeer run` 编译到一个私有临时镜像，然后以**调用者的当前目录**运行程序；程序自己的 stdout/stderr 原样透传，不夹杂编译日志。`--` 之后的 token 全部作为程序参数，例如 T6-8 的 `jadeer run .\t6-08-fs-env.jde -- alpha beta`。`--` 之前的选项只属于 `jadeer`。
- 选项可以出现在入口之前或之后；选项值必须单独作为下一个 token（`--opt value`），**不支持** `--opt=value`。未知选项、重复选项、缺少选项值都会退出码 2。例如 `jadeer check hello.jde --sema-root=.` 会打印 `jadeer: usage error: unknown option '--sema-root=.'`。
- `--diagnostics-json <path>` 适用于 `build` / `check` / `run`：编译成功或失败（退出码 0 或 4）时把 schemaVersion 1 诊断文档写入该路径。它不适用于 `new` / `init`（会把 `--diagnostics-json` 当未知选项，退出码 2）；`--json` 只属于 `check`。
- `jadeer` 顶层与各子命令的 `-h` / `--help` 会显示帮助并以 0 退出；`jadeer --version` 输出 `jadeer 1.0.0`。`--version` 只支持在顶层使用。

**工具链定位。** 统一 `jadeer` 默认按可执行文件所在目录及其祖先目录查找 `stage1.jbc` 与 `jadeer-vm`。这三个环境变量可以覆盖：

| 环境变量 | 覆盖对象 | 显式无效时 |
|---|---|---|
| `JADEER_STAGE1` | `stage1.jbc` 的路径 | 退出码 3；例如 `jadeer: error: JADEER_STAGE1 does not name a readable file: …` |
| `JADEER_VM` | `jadeer-vm` 可执行文件 | 退出码 3；例如 `jadeer: error: JADEER_VM does not name an executable file: …` |
| `JADEER_SOURCE_ROOT` | 可选的旧布局源码根（含 Unicode 标量表） | 退出码 3 |

变量为空字符串时等同于未设置；显式设置了无效路径时会失败而不会静默回退。**不要**把这三个工具链定位变量与 GC 调优变量（T6-6）混淆：前者影响 `jadeer` 找工具，后者影响运行时回收。

**统一命令的退出码。**

| 退出码 | 含义 |
|---:|---|
| 0 | 成功（build 已发布产物、check 无 error、run 程序正常结束） |
| 1 | `run`：程序以未捕获的语言异常或宿主异常结束 |
| 2 | 用法 / 参数错误 |
| 3 | 环境、工具链、输入或内部 I/O 错误（入口缺失、工具链无效、`--sema-root` 非目录、写盘失败等） |
| 4 | 编译失败（编译器给出了合法诊断文档且 `ok=false`） |
| 5 | `run`：运行期失败（虚拟机错误等） |

:::tip 日常用统一命令
日常开发用 `jadeer check` / `build` / `run`；它们把工具链定位、临时文件、诊断文档和退出码映射都处理好了。T6-4 的底层工具适合排查“编译器到底看到了什么”、复现问题或检查字节码，不需要每次都用。
:::

**检查点**：在 `hello6` 中，`check` 应输出 `jadeer: check ok: main.jde`，`build main.jde` 应把 `main.jbc` 写到入口同目录并输出 `jadeer: built main.jbc`，`run main.jde` 只打印 `Hello, Jadeer!`。`jadeer compile` 应返回 2 并提示未知子命令；`jadeer build main.jde --emit-jbc x.jbc` 也应返回 2（未知选项 `--emit-jbc`），正确做法是使用 `-o`。

---

## T6-4 底层工具：stage1、--emit-jbc、jadeer-jbc 与 jadeer-vm

**目标**：知道统一命令背后发生了什么；会用 `stage1.jbc` 经 `jadeer-vm` 编译、用 `jadeer-jbc` 检查镜像、用底层选项读编译日志。

这一节在 `hello6` 项目目录中操作。先在 PowerShell 中设置工具路径变量（换成你的实际仓库根）：

```powershell
$root = 'S:\jadeer'
$vm = "$root\build\Release\jadeer-vm.exe"
$stage = "$root\build\selfhost\stage1.jbc"
```

**用编译器镜像编译。** 编译器本身就是一个 `.jbc` 程序，所以用 `jadeer-vm` 运行 `stage1.jbc`，再把源码和编译选项放在 `--` 之后：

```powershell
& $vm $stage `
  --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- `
  main.jde --emit-jbc main.jbc
```

```text
file: main.jde
chars: 90 tokens: 16 errors: 0
comments: 1
SEMA: diagnostics 0
JBC: wrote main.jbc bytes 187 functions 1 classes 0
```

- `--` 之前是给 `jadeer-vm` 的选项。`--entry main` 指定编译器程序的入口（不是你的程序的入口；你的 `main` 函数由编译器自己找到）。`--max-steps unlimited`、`--max-depth unlimited`、`--max-stack-slots unlimited` 给编译器足够大的预算；编译真实项目时尤其重要。普通运行用户程序时可以省略它们（T6-6 的默认值）。`--entry` 的默认值是 `main`，这里写出来是为了清晰。
- `--` 之后是传给编译器的参数：源码路径、`--emit-jbc <out.jbc>`，以及可选的 `--sema-root <dir>`（项目模式）和 `--diagnostics-json <path>`（需与 `--emit-jbc` 组合）。直接用编译器时 `--sema-root` 属于**编译器**参数，写在 `--` 之后；统一 `jadeer` 的 `--sema-root` 是 `jadeer` 的选项。两者的位置不要混。
- `JBC: wrote … bytes … functions … classes …` 表示镜像已写出；如果编译失败，最后一行会是 `JBC: skipped due to Sema diagnostics` 或 `JBC: errors N`，并且不会写（或覆盖）`--emit-jbc` 指定的文件。单文件模式的编译日志不显示 `modules`；项目模式会显示 `modules N … entry …`。
- `--emit-jbc` 只在完全成功时写镜像。`--diagnostics-json` 在底层是纯追加开关：**只与 `--emit-jbc` 组合生效**；单独写会打印 `--diagnostics-json requires --emit-jbc` 且不写 JSON 文件。要用它读 `ok` 判断编译结果，必须同时给出 `--emit-jbc`。

**直接驱动编译器时，编译器失败不等于 VM 失败。** 编译器是一个普通的 Jadeer 程序，它报告完错误后正常返回；所以即使源码有语义错误，`jadeer-vm` 的退出码仍可能是 0。例如（`bad.jde` 的源码见 T6-5）用上述命令编译一个语义错误的文件，会看到 `SEMA: diagnostics 1`、`JBC: skipped due to Sema diagnostics`，但没有 `JBC: wrote`。判断成败时要看 stdout 里有没有 `JBC: wrote`，或读 `--diagnostics-json` 的 `ok`；不要只看 VM 的退出码。统一 `jadeer build/check/run` 已经替你做了这个判断并返回退出码 4。

**检查镜像。** `jadeer-jbc` 只读地加载镜像，从不执行其中的代码：

```powershell
& "$root\build\Release\jadeer-jbc.exe" validate main.jbc
& "$root\build\Release\jadeer-jbc.exe" info main.jbc
& "$root\build\Release\jadeer-jbc.exe" dump main.jbc --max-string unlimited
```

`validate` 的输出是 `valid main.jbc`（通常原样回显你传入的路径），退出码 0。`info` 对 `hello6` 的镜像输出：

```text
image: main.jbc
size: 187 bytes
format: JADEERBC v3
flags: checksum
checksum: present
pool: 6 records
root: #5 module "main"
module: "main" functions=1 globals=0
counts: null=0 bool=0 float=0 bigint=0 string=3 array=0 tuple=0 dict=0 set=0 class=0 throwable=0 object=0 fn=1 builtin=1 hostclass=0
functions:
  #0 "main" arity=0 locals=0 consts=2 code=5 ex=0 flags=-
classes:
globals:
```

这些数字只属于这份 90 字节的模板源码；不要拿它们当其他镜像的预期。`info` 只读不执行，`dump` 会把常量池和服务函数反汇编输出；上面的 `dump` 输出（节选）：

```text
image: main.jbc
size: 187 bytes
module: "main"
pool: 6 records
  #0 fn name="main" arity=0 locals=0 consts=2 code=5 ex=0 flags=-
  #1 string "Hello, Jadeer!\x0a"
  #2 string "stdout.write"
  #3 builtin "stdout.write"
  #4 string "main"
  #5 module name="main" fns=1 globals=0 [root]
functions: 1
  fn #0 "main" arity=0 locals=0 consts=2 code=5 ex=0 flags=-
    consts:
      const[0] -> #3 builtin("stdout.write")
      const[1] -> #1 "Hello, Jadeer!\x0a"
    code:
      0: JO_LOAD_CONST 0 ; #3 builtin("stdout.write")
      1: JO_LOAD_CONST 1 ; #1 "Hello, Jadeer!\x0a"
      2: JO_CALL 1 ; argc=1
      3: JO_POP 0
      4: JO_RET 0
    lines: none
    ex: none
classes: 0
globals: 0
```

- `jadeer-jbc` 的 `--max-depth`、`--max-items`、`--max-string` 只对 `dump` 生效（帮助文本里标了 dump only），并且有范围：`--max-depth` 0–1024、`--max-items` 0–1048576、`--max-string <n|unlimited>`。`validate` 与 `info` 不接受这些选项（用法错误）。
- `validate` 做完整加载校验：被截断或改动内容的镜像会以退出码 4 返回 `jadeer-jbc: invalid bytecode image 'main.jbc'`；文件缺失会是退出码 3（`cannot read ...: file not found`）；连版本头都不对的文本文件会是退出码 3（`unsupported .jbc version ...`）。`jadeer-jbc` 的退出码是 0/1/2/3/4/5，其中 1 是保留未使用，2 用法错误，3 文件或加载错误，4 无效字节码镜像，5 工具内部错误。
- `jadeer-jbc --help` / `--version`（当前版本输出 `jadeer-jbc 0.3.0`）可用；`jadeer-vm --version` 输出 `jadeer-vm 0.3.0`。

**`jadeer-vm` 的选项。** 直接运行镜像：

```powershell
& $vm main.jbc
```

```text
Hello, Jadeer!
```

`jadeer-vm` 的选项是：`--entry <名称>`（默认 `main`）、`--max-steps <n|unlimited>`（0 表示默认 10,000,000；`unlimited` 关闭限制）、`--max-depth <n|unlimited>`（0 默认 256）、`--max-stack-slots <n|unlimited>`（0 默认 1,048,576）、`--no-builtins`、`--help`、`--version`。`--` 之后的参数属于被运行的程序（`std.env.args()` 可见）。

`jadeer-vm` 的退出码：

| 退出码 | 含义 | 例子 |
|---:|---|---|
| 0 | 成功 | 正常跑完 |
| 1 | 未捕获的异常（语言或宿主） | `Uncaught ValueError: boom` |
| 2 | 用法错误 | 不给镜像路径：`jadeer-vm: no module path given` |
| 3 | 模块加载失败 | 缺文件；`--no-builtins` 的镜像缺少所引用的 builtin |
| 4 | 找不到入口函数，或入口带参数 | `jadeer-vm: no function named 'nope' in 'main.jbc'` |
| 5 | 运行期错误 | 越界、缺键、除零、步数耗尽等 |

`--no-builtins` 在 `hello6` 这样的程序上会因 `print` 依赖的 builtin 不在而退出码 3；它会关闭全部宿主内建函数（文件、标准输出、proc、时间等），不是普通用户程序的常用模式。`--max-steps` 等既可以限制恶意/失控循环，也会在超限时给出退出码 5（`step-limit`）；调试长循环时可临时用 `unlimited`，但不要把它当作生产保护。

:::note 统一命令与底层工具的分工
日常 `jadeer check/build/run`；需要看编译阶段的原始输出、检查 `.jbc` 或复现具体选项时再用 `jadeer-vm`、`jadeer-jbc`。`jadeer` 本身在成功时不会把 `file:`、`JBC: wrote` 这些日志混进程序输出。
:::

**检查点**：`& $vm main.jbc` 应打印 `Hello, Jadeer!`；`& "$root\build\Release\jadeer-jbc.exe" validate main.jbc` 输出 `valid main.jbc`；`--entry nope` 是退出码 4；`--no-builtins` 是退出码 3；用 `--emit-jbc` 重新编译后，若源码有错，输出的末尾应是 `JBC: skipped due to Sema diagnostics` 而不是 `JBC: wrote`。

---

## T6-5 人类可读诊断与结构化诊断 JSON

**目标**：看得懂统一命令的错误输出；会读 schemaVersion 1 的诊断 JSON，并在脚本中用 `code` 而不是消息文本判断问题。

**人类可读模式。** 在 `wordlab` 目录里保存下面的单文件 `bad.jde`（不要放进 `wordlab6`）：

```jadeer title="bad.jde"
func f(x: int) -> String:
    match x:
        case _:
            return "any"
        case 0:
            return "zero"
```

运行：

```powershell
jadeer check .\bad.jde
```

退出码为 4，stdout 为空，stderr 是：

```text
C:\work\wordlab\bad.jde:5:9: error[sema:UnreachableMatchArm]: match arm is unreachable
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

（这里把入口的绝对路径写成了 `C:\work\wordlab\bad.jde` 以便阅读；你的机器上会显示你实际的绝对路径。）格式是 `<file>:<startLine>:<startColumn>: error[<phase>:<code>]: <message>`，最后一行是 `jadeer: compilation failed: E error(s), W warning(s)`。没有 `file` 的诊断省略路径位置前缀；有 `file` 但没有 `span` 时只显示 `<file>: `（`ImportCycle` 就是这种）。

**同一份文档的 JSON 形式。** 运行：

```powershell
jadeer check .\bad.jde --json
```

退出码仍为 4，stdout 只有一行紧凑 JSON（这里为了便于阅读才缩进；实际输出没有空格和换行，末尾有 LF），stderr 为空：

```json
{
  "schemaVersion": 1,
  "ok": false,
  "entry": "C:\\work\\wordlab\\bad.jde",
  "mode": "single",
  "semaRoot": null,
  "module": "bad",
  "summary": {"errors": 1, "warnings": 0, "notes": 0, "total": 1},
  "diagnostics": [
    {
      "severity": "error",
      "phase": "sema",
      "code": "UnreachableMatchArm",
      "message": "match arm is unreachable",
      "module": "bad",
      "file": "C:\\work\\wordlab\\bad.jde",
      "span": {"startLine": 5, "startColumn": 9, "endLine": 6, "endColumn": 26}
    }
  ]
}
```

**字段。** 顶层：

| 字段 | 含义 |
|---|---|
| `schemaVersion` | 固定为 `1` |
| `ok` | 等价于 `summary.errors == 0`；不是“进程是否成功”的同义词 |
| `entry` | 入口路径（统一命令解析后的绝对路径） |
| `mode` | `single`（单文件）或 `project`（项目模式） |
| `semaRoot` | 单文件模式为 `null`；项目模式为源码根 |
| `module` | 入口模块名；项目模式是点分名（如 `app.main`） |
| `summary` | `{ errors, warnings, notes, total }` |
| `diagnostics[]` | 诊断数组，可为空（成功时的合法“空诊断文档”） |

每条诊断有 `severity`（`error` / `warning` / `note`；当前实际产生的是 `error`）、`phase`（`lex` / `parse` / `sema` / `hir` / `lower` / `link` / `emit` 之一）、`code`、`message`、`module`（无法归属时为空串），以及可选的 `file` 和 `span`：

- `span` 的 `startLine`、`startColumn`、`endLine`、`endColumn` 都是 1 起始，列按 Unicode 标量计，区间是左闭右开（`[start, end)`）。只有持有真实源码位置的诊断才有 `span`；没有的地方不会伪造一个。
- `ImportCycle` 有 `file` 但没有 `span`（人类模式只显示文件路径，没有行列）。`EntryOutsideSemaRoot` 是唯一常见诊断：`phase` 为 `hir`、`module` 为空串、没有 `file` / `span`，`message` 形如 `entry file is not under --sema-root: <入口绝对路径>`。
- 诊断按 `module`（非空在前，UTF-8 字节序）→ 有 `span` 在前 → 起止行列 → phase 顺序 → `code` → `message` 稳定排序；同一输入重复运行得到逐字节相同的文档。`"`、`\` 与控制字符按 JSON 规则转义，非 ASCII 字符原样以 UTF-8 输出。
- v1 的诊断文档里 warnings / notes 的结构保留，但当前实际只产生 error。不要把未来可能出现的 warning 当作 error 来判失败；判断编译失败请看 `ok`。

**在脚本里读。** 在 `wordlab` 目录中运行：

```powershell
$doc = jadeer check .\bad.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics | ForEach-Object { $_.phase + ":" + $_.code }
```

```text
False
sema:UnreachableMatchArm
```

注意 `jadeer check` 这时以退出码 4 结束；PowerShell 仍会把它的 stdout 交给管道，所以能解析出文档。如果你在 CI 里使用 `$ErrorActionPreference = 'Stop'` 或类似设置，请把原生命令的非零退出码当作需要检查的状态单独处理，不要因为管道里没抛异常就认为编译通过。

**`--diagnostics-json <path>`。** 这个选项对 `build` / `check` / `run` 可用，把同一份 schemaVersion 1 文档写到文件；编译成功时也写（`ok: true` 的空诊断文档），退出码 4 时也写。它在退出码 2 / 3 的用法或 I/O 错误时不写文档。例如：

```powershell
jadeer check .\bad.jde --diagnostics-json .\bad-diag.json
```

人类模式的错误仍会打印在 stderr，同时 `bad-diag.json` 里是完整 JSON。`run` 的 `--diagnostics-json` 只描述**编译阶段**；程序随后运行失败与否看 `jadeer run` 的退出码与 stderr，不在诊断文档的 `ok` 里。`--json` 只属于 `check`；它把 JSON 原样写到 stdout，不能再同时要求人类文本。

**项目模式的 JSON。** `jadeer check .\app\main.jde --sema-root . --json` 成功时给出 `mode: "project"`、`semaRoot` 为项目源码根、`module: "app.main"`、空的 `diagnostics`；项目根下所有 `.jde` 都参与，所以出现 T6-2 所说的“无关文件也影响结果”的情况。失败时每条诊断的 `module` 会指向它所属的模块（比如循环导入中的 `lib.a`）。

:::warning 文本不是约定
`message` 的具体措辞和行列位置可能随版本改进；脚本和教程里的断言应使用 `diagnostics[].code`（和 `phase`）。比如判断“是不是不可达臂”看 `UnreachableMatchArm`，不要匹配 `match arm is unreachable` 这个英文句子。缺少入口、无效的 UTF-8 源码、写盘失败等 I/O 问题不会产生 schema 文档，而是由 `jadeer` 以退出码 3 和 `jadeer: error: …` 报告。
:::

**检查点**：`jadeer check .\bad.jde` 的退出码是 4，stderr 末尾有 `jadeer: compilation failed: 1 error(s), 0 warning(s)`；加 `--json` 后 stderr 为空、stdout 是 JSON，且 `$doc.ok` 为 `False`、`$doc.diagnostics[0].code` 为 `UnreachableMatchArm`、`span.startLine` 为 5、`span.startColumn` 为 9。把 `bad.jde` 改成正确的 match 后，`--json` 文档的 `ok` 变为 `true`、`diagnostics` 为空数组。

---

## T6-6 退出码、诊断调试与运行期失败

**目标**：把不同工具的退出码区分开；会用编译器分阶段选项看“编译到哪一步”；知道为什么语言异常、宿主异常和虚拟机错误不能用同一种 `except` 处理。

**统一命令、VM、jbc 的退出码不要混。** 统一命令的退出码已在 T6-3 列出。底层 `jadeer-vm` 与检查工具的退出码如下（来自 `--help` 并以当前版本实测）：

| 码 | `jadeer-vm` | `jadeer-jbc` |
|---:|---|---|
| 0 | 成功 | 成功 / `validate` 镜像合法 |
| 1 | 未捕获的 throwable | 保留（未使用） |
| 2 | 用法错误 | 用法错误 |
| 3 | 模块加载失败 | 文件或加载错误 |
| 4 | 入口解析失败 | 无效字节码镜像 |
| 5 | 运行期错误 | 工具内部错误 |

统一 `jadeer run` 的编译失败固定是 **4**；运行阶段的 VM 退出码 1 原样传播为 1，运行期失败映射为 5。`jadeer-vm` 的 4（入口找不到）与 `jadeer run` 的 4（编译失败）含义完全不同；`jadeer` 自己的 3（环境/工具/输入）也不是 `jadeer-vm` 的 3（模块加载失败）。记住“是谁的退出码”比背数字重要。直接经 `jadeer-vm` 运行 stage1 编译失败时，VM 仍可能退出 0（T6-4）。

**三类运行期失败。** 下面三个完整程序都在 `wordlab` 目录里，用统一 `jadeer run` 运行；它们的 stdout 都为空。

```jadeer title="t6-06-uncaught.jde"
func main() -> void:
    raise ValueError.new("boom")
```

```powershell
jadeer run .\t6-06-uncaught.jde
```

退出码 **1**，stderr：

```text
Uncaught ValueError: boom
  at main:2
```

```jadeer title="t6-06-host.jde"
func main() -> void:
    var n: int = int("abc")
    print(n)
```

```powershell
jadeer run .\t6-06-host.jde
```

退出码 **1**，stderr：

```text
Uncaught HostBadArg: conv.int: bad-arg
  at main:2
```

```jadeer title="t6-06-vm-range.jde"
func main() -> void:
    var xs: Array[int] = [1]
    print(xs[5])
```

```powershell
jadeer run .\t6-06-vm-range.jde
```

退出码 **5**，stderr：

```text
jadeer-vm: runtime error range at main:0
```

- 第一种是未捕获的语言异常：`Uncaught <类>: <message>` 加 `at` 行与（如果有）`Caused by:`，退出码 1。`except` 能接住。
- 第二种是宿主异常：`int("abc")` 抛 `HostBadArg`，格式是 `Uncaught Host<类别>: <来源>: <原因>`；可以用 `except Host*`（基类 `HostError`）捕获，未捕获时退出码仍是 1，`finally` 仍执行（T4-11）。`HostNotFound`、`HostRange`、`HostIO`、`HostInvalidUtf8` 等都属于这一类。`except ValueError` / `except Exception` 接不住它们。
- 第三种是虚拟机错误：`jadeer-vm: runtime error range at main:0`，退出码 5；`except` 接不住，`finally` 也不执行。`not-found`、`div-zero`、`step-limit`、`vm-stack-overflow` 等是同类。越界时当前实现可能显示 `main:0`，不要用行号定位。

**分阶段调试选项。** 这些选项属于编译器，不属于统一 `jadeer` 命令；只能在用 `jadeer-vm` 运行 stage1 时放在 `--` 之后。在 `hello6` 目录里：

```powershell
& $vm $stage --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- main.jde --parse
```

```text
file: main.jde
chars: 90 tokens: 16 errors: 0
comments: 1
AST: imports 0 decls 1 parse_errors 0
```

- `--parse`：只做词法与语法分析，打印 `AST: imports … decls … parse_errors …` 摘要。`--values` 会在 token 列表后打印每个 token 的 `kind`、`lexeme` 与值；`--no-eof` 在 token 列表中隐藏 `Eof` 行（对 `--values` 这种逐 token 输出最明显）。例如 `--values` 的表头是 `idx pos kind lexeme value`，模板 `main.jde` 的 token 从第 3 行（注释之后）开始。
- `--sema`：做语义分析，打印 `SEMA: diagnostics 0`（或错误诊断），不生成 `.jbc`。`--hir`：在语义分析后打印 HIR；`hello6` 会显示 `HIR: functions 1 globals 0 classes 0 enums 0 main_index 0` 与 `HirProgram(...)`、`Function[0](name="main", …)`、`Block(stmts=1)`、`ExprStmt`、`Call(kind="builtin", name="print", …)` 等结构。`--dump`：打印完整 AST 文本；`--dump-view <out.html>`：把可交互 AST 写入 HTML 文件（例如 `--dump-view ast.html`，stdout 会多一行 `AST view written: ast.html`）。
- 这些输出是给人看的调试信息，不是稳定 JSON，也不代表编译已通过（`--parse` 成功只说明语法分析没报错）。需要机器可读的结果时用统一 `jadeer check --json`。`--parse` 成功不代表镜像已产生；要产出镜像，请单独使用 `--emit-jbc`（或统一 `jadeer build`）。
- `--hir` 输出较长；可以只看开头的 `HIR:` 汇总与 `HirProgram(...)`、`Function[0](...)`、`ExprStmt` 等节点。`--dump-view` 生成的文件是否可打开与内容大小无关；不要引用它的具体字节数（会随版本变化）。
- `--no-eof` 是“隐藏结束 token”的显示选项，不是语法变化；它不改变编译结果。

**GC 的诊断环境变量。** 这些变量由运行时读取，与 `JADEER_STAGE1` 等工具链定位变量无关；无效取值会静默回退默认，不会改变程序的正常输出。当前默认值来自运行时源码：

| 变量 | 取值与作用 | 默认 |
|---|---|---|
| `JADEER_GC_DISABLE` | `1` / `true` / `on` / `yes`（大小写不敏感）关闭自动 GC；其它值、空串不关闭 | 自动 GC 开启 |
| `JADEER_GC_THRESHOLD` | 十进制整数，可带 `K` / `M` / `G`（1024 进制）后缀；自动回收的对象数下限 | 53000 |
| `JADEER_GC_BYTES` | 同上；自动回收的字节数下限 | 268435456（256 MiB） |
| `JADEER_GC_DEBUG` | `1` 或 `stats`：进程销毁时向 stderr 打印一行 `jadeer_rt: gc …` 统计 | 不打印 |

例如在 PowerShell 中设置 `$env:JADEER_GC_DEBUG = '1'` 再运行镜像，会在 stderr 末尾看到一行以 `jadeer_rt: gc collections=…` 开头的统计；其中的数字随程序、分配时序和版本变化，只是诊断，不是语言语义。用完可以 `Remove-Item Env:JADEER_GC_DEBUG`。不要把 GC 阈值、回收时刻或这行统计当作验证断言；当前默认 GC 是自动的，不要依赖它在某个语句后立刻发生。

**检查点**：三个运行期示例的退出码应分别是 1、1、5；`--parse` 应能看到 `AST: imports 0 decls 1 parse_errors 0`，`--sema` 应看到 `SEMA: diagnostics 0`；`jadeer-vm` 缺少镜像文件是退出码 3，找不到 `--entry` 是退出码 4；`jadeer-jbc validate` 对截断的镜像返回 4。`finally` 不改变这些分类；把 `int("abc")` 的 `except` 写成 `except HostError` 时只有宿主异常那一例变成“捕获后继续执行、退出码 0”，虚拟机错误仍是 5。

---

## T6-7 标准库总览、内置函数与转换

**目标**：分清“不需要导入的内建函数”和需要 `from std.* import ...` 的标准库；能正确转换数值与字符串，知道哪些失败可用 `except Host*` 捕获、哪些（虚拟机错误）不能。

内建函数不需要任何 `import`：`print`、`int`、`float`、`bool`、`String`、`abs`、`min`、`max`、`assert`、`len`、`range`。把下面的程序保存到 `wordlab` 目录的 `t6-07-builtins.jde`：

```jadeer title="t6-07-builtins.jde"
func noisy() -> String:
    print("noisy")
    return "boom"

func main() -> void:
    print("convert", int("42"), int(3.9), int(true), float("1.5"), float(2), bool(0), bool("x"), String(12), String(1.5), String(true))
    print("math", abs(-3), abs(-1.5), min(2, 1), max(2, 1), min(3.0, 2.5), max(1, 9, 4))
    print("len", len("你好, Jadeer"), len([1, 2, 3]), len({"a": 1}), len({1, 2, 2}), len((1, 2, 3)), len(Range(0, 10, 2)))
    print("range", range(3), range(2, 5), range(0))
    assert(1 + 1 == 2)
    assert(true, noisy())
    try:
        assert(false, "demo failure")
    except AssertionError as e:
        print("assert", e.message)
    try:
        assert(false)
    except AssertionError as e:
        print("assert2", e.message)
```

```powershell
jadeer run .\t6-07-builtins.jde
```

```text
convert 42 3 1 1.5 2.0 false true 12 1.5 true
math 3 1.5 1 2 2.5 9
len 10 3 1 2 3 5
range [0, 1, 2] [2, 3, 4] []
assert assertion failed: demo failure
assert2 assertion failed
```

- **`print`**：把一个或多个值转成文本，空格分隔，末尾换行；无参数时打印空行。它支持 `int` / `float` / `bool` / `String` / `null` 及它们的可空形式，支持 `Array` / `Tuple` / `Dictionary` / `Set` 及嵌套，也支持 `any` 里装的这些值、异常值、`Callable` 和 `Range`（例如 `range(0, 10, 2)`）。**类实例与枚举值不能直接 `print`**：会在 emit 阶段得到 `EmitError`（T4-1、T4-3 已看到）。`print` 属于内建，关键字实参、展开等调用语法对它不适用。
- **转换函数**都只接受一个位置实参：

| 调用 | 接受的实参 | 结果与边界 |
|---|---|---|
| `int(x)` | `int`、`bool`、`float`、`String` | `bool` → 0/1；`float` 向零截断（`int(3.9)` → 3）；`String` 按十进制整数解析（两端 ASCII 空白、可选符号） |
| `float(x)` | `float`、`int`、`bool`、`String` | `float("1.5")` → 1.5；`float(2)` → 2.0；字符串支持小数、科学记数法与 `inf` / `nan` 的大小写变体 |
| `bool(x)` | `bool`、`int`、`float`、`String` | 非零整数 / 非零浮点 → true，非空字符串 → true；`bool(0)` 与 `bool("")` 是 false |
| `String(x)` | `String`、`int`、`bool`、`float` | 转成文本；浮点文本与 `print(float)` 相同 |

字符串解析失败（`int("abc")`、`float("1e")`）是**宿主异常** `HostBadArg`：`except ValueError` 接不住，但 `except HostBadArg` / `except HostError` 可以捕获；未捕获时退出码 1。`int(3.9)` 这类已接受类型的转换则正常。转换函数不是类型转换魔法：类对象转字符串要自己写方法（T4-1 的 `intro()`），枚举要自己写映射（T4-3）。

- **数学函数**：`abs(x)` 接受一个 `int` 或 `float`，结果与实参同型（`abs(-3)` → 3，`abs(-1.5)` → 1.5）；`min(a, b, ...)` 与 `max(a, b, ...)` 接受至少 2 个**同为 `int` 或同为 `float`** 的实参（`min(2, 1)`、`max(1, 9, 4)`、`min(3.0, 2.5)` 都可以）。不混合 `int` 和 `float`，也不接受容器或字符串。
- **`assert(cond[, msg])`**：条件必须是 `bool`，可选消息必须是 `String`；条件为 true 时什么也不做，条件为 false 时抛出可捕获的 `AssertionError`，消息为 `assertion failed` 或 `assertion failed: <msg>`。`msg` 只在条件为假时才求值——程序里的 `assert(true, noisy())` 没有打印 `noisy`，证明它没有求值。`assert(false)` 之后的代码执行不到，但 `assert` 不被当作返回语句：非 `void` 函数末尾只写 `assert(false, …)` 仍会因为可能返回路径而报错。`assert(false, "demo failure")` 的 `except AssertionError as e` 得到消息 `assertion failed: demo failure`。
- **`len`** 适用于 `String`、`Array`、`Dictionary`、`Set`、`Tuple` 与 `Range`；`len("你好, Jadeer")` 按 Unicode 标量计为 10，`len(Range(0, 10, 2))` 是 5。`len` 不是方法，不能写 `xs.len()`。
- **`range(stop)` / `range(start, stop)`** 返回立刻构造好的 `Array[int]`（`range(3)` → `[0, 1, 2]`，`range(2, 5)` → `[2, 3, 4]`，`range(0)` → `[]`）；它没有第三个步长参数，三参数 `range` 会编译失败。大范围或需要步长时用惰性的 `Range(...)`（T2 学过：`Range(0, 10, 2)` 可迭代，也有 `len` 与下标）。

:::note 位置实参
内建函数与标准库函数都按位置接收实参，不能写参数名：`print("x", sep = ",")`、`range(stop = 3)` 会报 `UnknownKeywordArgument`；`int(text = "2")`、`abs(x = 1)` 这类只接受一个位置实参的函数则报 `CallArgumentCount`。自己写的函数可以有默认参数和关键字实参，但不要把这一套套到内建 / 标准库上。
:::

**检查点**：输出应为 `convert 42 3 1 1.5 2.0 false true 12 1.5 true`、`math 3 1.5 1 2 2.5 9`、`len 10 3 1 2 3 5`、`range [0, 1, 2] [2, 3, 4] []`、`assert assertion failed: demo failure`、`assert2 assertion failed`。没有 `noisy` 这一行，说明 `assert(true, noisy())` 没有求值消息；如果 `assert2` 的消息不是 `assertion failed`，检查是不是多传了参数。

---

## T6-8 std.fs 与 std.env

**目标**：用 `std.fs` 安全地读写文本与字节文件、查看目录和路径；用 `std.env` 读取程序参数与环境变量，并知道这些失败的边界。

把下面的程序保存到 `wordlab` 目录的 `t6-08-fs-env.jde`：

```jadeer title="t6-08-fs-env.jde"
from std.env import args, get, has, get_or
from std.fs import read_text, write_text, read_bytes, write_bytes, list_dir, exists, is_dir, is_file, mkdir, remove, rename

func main() -> void:
    mkdir("work", true)
    write_text("work/a.txt", "hello\n")
    var text: String = read_text("work/a.txt")
    print("text", len(text), text == "hello\n")
    write_bytes("work/b.bin", [0, 1, 255])
    var raw: Array[int] = read_bytes("work/b.bin")
    print("raw", raw)
    mkdir("work/sub")
    rename("work/a.txt", "work/sub/a.txt")
    var names: Array[String] = list_dir("work")
    names.sort()
    print("names", names)
    print("stat", exists("work/sub/a.txt"), is_file("work/sub/a.txt"), is_dir("work/sub"), exists("work/nope"))
    remove("work/sub/a.txt")
    remove("work/b.bin")
    remove("work/sub")
    remove("work")
    print("gone", exists("work"))
    var argv: Array[String] = args()
    print("args", len(argv))
    for a in argv:
        print("arg", a)
    print("env-missing", has("JADEER_TUTORIAL6_MISSING"), get("JADEER_TUTORIAL6_MISSING") == null, get_or("JADEER_TUTORIAL6_MISSING", "fallback"))
    print("env-path", has("PATH"), get_or("PATH", "fallback") != "fallback")
```

运行（带两个程序参数）：

```powershell
jadeer run .\t6-08-fs-env.jde -- alpha beta
```

```text
text 6 true
raw [0, 1, 255]
names ['b.bin', 'sub']
stat true true true false
gone false
args 2
arg alpha
arg beta
env-missing false true fallback
env-path true true
```

**`std.fs` 的公开函数。** 对应到程序里的调用：

| 函数 | 本节的用法与规则 |
|---|---|
| `read_text(path) -> String` | 读整个 UTF-8 文本文件；文件内容必须是合法 UTF-8 |
| `write_text(path, text)` | 覆盖写入文本；文件不存在会创建；**不会创建父目录** |
| `read_bytes(path) -> Array[int]` | 读原始字节，每项 0–255；示例读回 `[0, 1, 255]` |
| `write_bytes(path, data)` | 写入字节数组；每个元素必须在 0–255 之间 |
| `list_dir(path) -> Array[String]` | 目录条目名，不含路径前缀与 `.` / `..`；**顺序是操作系统枚举顺序，不保证有序**，所以程序先 `names.sort()` 再打印 |
| `exists(path) -> bool` | 路径存在（跟随符号链接）；不存在返回 false，不抛错 |
| `is_dir(path) -> bool` / `is_file(path) -> bool` | 是否存在且为目录 / 非目录文件；都跟随符号链接 |
| `mkdir(path, recursive=false)` | 建目录；`recursive=false` 时父目录必须存在、目标已存在则失败；`true` 时逐级创建，目标已是目录则成功 |
| `rename(from, to)` | 同卷移动/重命名；演示里 `work/a.txt` → `work/sub/a.txt`，再读目录看到 `['b.bin', 'sub']` |
| `remove(path)` | 删除文件、**空目录**或链接本身；不递归，非空目录会失败。程序最后依次删文件、子目录、空目录，`gone false` |

- 路径都相对于**运行程序时的当前目录**，不是源码文件所在目录。统一 `jadeer run` 用调用者的 cwd；`--sema-root` 不会改变运行时的 cwd。
- 读取不存在的路径、对非目录调用 `list_dir`、写入不可写位置、内容不是合法 UTF-8、字节越界、`mkdir` 的目标冲突、删除非空目录、跨卷 `rename` 等失败，都会以**宿主异常**（`HostNotFound`、`HostIO`、`HostBadArg`、`HostInvalidUtf8`、`HostRange` 等）报告；可用 `except Host*`（基类 `HostError`）捕获，未捕获时退出码 1（T4-11 的规则）。也可以调用前用 `exists`、`is_dir` 等检查预期。
- `std.fs` 没有 `read_line` / `write` / `flush` 这类标准流函数——它们在 `std.io`（T6-9）。上面这张表就是本篇覆盖的 `std.fs` 公开函数；不要假设还有未列出的文件系统 API。

**`std.env.args()`。** 程序参数是 `--` 之后的 token，原样按顺序传入；`args()` 不包含程序名。示例里的 `jadeer run ... -- alpha beta` 让 `args()` 得到 `["alpha", "beta"]`，所以打印 `args 2`、`arg alpha`、`arg beta`。没有 `--` 时 `args()` 是空数组；不带参数的 `jadeer run` 不会把 `jadeer` 自己的选项混进去。

**`std.env` 的环境变量读取。** 有三个只读函数：

| 函数 | 返回 | 规则 |
|---|---|---|
| `get(name)` | `String?` | 命中返回值（空串也是值）；缺失返回 `null` |
| `has(name)` | `bool` | 只判断是否存在；空值变量也算存在 |
| `get_or(name, default)` | `String` | 命中（含空串）返回值，只有缺失时才返回 `default` |

程序里的变量 `JADEER_TUTORIAL6_MISSING` 不存在，所以输出 `env-missing false true fallback`（`has` 为 false、`get == null` 为 true、`get_or` 用默认值）；`PATH` 存在且 `get_or("PATH", "fallback")` 不等于 `"fallback"`，所以 `env-path true true`。环境变量读取没有写入、删除或枚举全部变量的 API；名字为空、含 `=`、含 NUL、超过 4096 字节等非法名字会失败为宿主错误。Windows 上环境变量名不区分大小写。`get` 的返回类型是 `String?`，使用前要判断 `!= null`；`has` 为 true 时 `get` 仍可能返回空串，不要用 `if get(name) != null` 来区分“空值”与“缺失”以外的含义。

**检查点**：应看到 `text 6 true`、`raw [0, 1, 255]`、`names ['b.bin', 'sub']`、`stat true true true false`、`gone false`、`args 2`、`arg alpha`、`arg beta`、`env-missing false true fallback`、`env-path true true`。如果不带 `-- alpha beta` 运行，`args 2` 会变成 `args 0`，也没有两行 `arg`——程序本身没有错，是参数没有传进去。如果 `names` 的顺序不同，检查是否忘了 `names.sort()`。

---

## T6-9 std.io 与标准流

**目标**：写入 stdout / stderr，按行或一次性读取 stdin，理解 stdio 共享流、原始字节与窗口换行的边界。

`std.io` 有 11 个函数：三个读取（`read_line`、`read_all`、`read_all_bytes`），四个文本写入（`write`、`write_line`、`write_err`、`write_err_line`），两个字节写入（`write_bytes`、`write_err_bytes`），两个刷新（`flush`、`flush_err`）。标准流不归运行时所有，没有 close API。

**写入与刷新。** 保存为 `t6-09-io-out.jde`：

```jadeer title="t6-09-io-out.jde"
from std.io import write, write_line, write_err, write_err_line, write_bytes, write_err_bytes, flush, flush_err

func main() -> void:
    write("A")
    write("B")
    write_line("C")
    write_bytes([65, 10])
    flush()
    write_err("E1")
    write_err("E2")
    write_err_line("")
    write_err_bytes([69, 10])
    flush_err()
    write_line("done")
```

```powershell
jadeer run .\t6-09-io-out.jde
```

标准输出：

```text
ABC
A
done
```

标准错误：

```text
E1E2
E
```

- `write(text)` / `write_err(text)` 原样写 UTF-8 字节，不加换行；`write_line(text)` / `write_err_line(text)` 在文本后加 `\n`。程序里 `write("A")`、`write("B")`、`write_line("C")` 得到 `ABC` 加换行；`write_bytes([65, 10])` 再写 `A` 和 LF；最后 `write_line("done")` 得到 `done`。
- 错误流同理：`write_err("E1")`、`write_err("E2")`、`write_err_line("")` 产生 `E1E2` 后换行；`write_err_bytes([69, 10])` 追加 `E` 与 LF，所以标准错误是两行 `E1E2` 与 `E`。测试脚本若只看 stdout 会漏掉这一块；真实运行到终端时应在 stderr 看到它，重定向到文件也应得到这两行。
- `write_bytes(data)` / `write_err_bytes(data)` 的参数是 `Array[int]`，元素必须在 0–255 之间；与 `write(String)` 是不同类型，不要混用。原始字节写出**不会翻译 0x0A**；在 Windows 上首次二进制写会让本进程标准输出/错误流切到二进制模式，之后文本换行保持 `\n` 而不是 CRT 的 `\r\n`。这解释了为什么本程序中的 `\n` 在重定向输出里就是 LF。
- `flush()` / `flush_err()` 发起刷新；在交互式或混合缓冲的场景，写完后调用它们可确保输出在继续之前到达。上面的程序调用后输出完整。流没有 `close()`；不要关闭进程的标准流。

**读取与共享的 stdin。** 先准备精确字节的输入文件（不要用 `Set-Content`，它在 Windows PowerShell 5.1 会加 BOM/换行）：

```powershell
[IO.File]::WriteAllText("$PWD\stdin-text.txt", "one`ntwo`nthree", [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText("$PWD\stdin-bytes.txt", "first`nABC", [Text.UTF8Encoding]::new($false))
```

保存文本读取程序为 `t6-09-io-read-text.jde`：

```jadeer title="t6-09-io-read-text.jde"
from std.io import read_line, read_all, read_all_bytes

func main() -> void:
    var first: String? = read_line()
    if first != null:
        print("line", first)
    else:
        print("line", "null")
    var rest: String = read_all()
    print("rest", len(rest), rest == "two\nthree")
    var tail: Array[int] = read_all_bytes()
    print("tail", tail)
```

用输入重定向把它喂给程序（这里用 `cmd /c` 的 `<`，避免 PowerShell 管道追加换行）：

```powershell
cmd /c "jadeer run .\t6-09-io-read-text.jde < stdin-text.txt"
```

```text
line one
rest 9 true
tail []
```

再保存字节读取程序为 `t6-09-io-read-bytes.jde`：

```jadeer title="t6-09-io-read-bytes.jde"
from std.io import read_line, read_all_bytes

func main() -> void:
    var first: String? = read_line()
    if first != null:
        print("line", first)
    var rest: Array[int] = read_all_bytes()
    print("tail", rest)
```

```powershell
cmd /c "jadeer run .\t6-09-io-read-bytes.jde < stdin-bytes.txt"
```

```text
line first
tail [65, 66, 67]
```

- `read_line() -> String?` 读到换行或 EOF。返回值**不含**结尾的 `\n`，也会去掉 `\r\n` 中的 `\r`；立即遇到 EOF（没有任何字符可读）返回 `null`；最后一行没有换行时仍返回内容。文本输入 `one\ntwo\nthree` 的第一次 `read_line()` 得到 `one`（`line one`）。
- `read_all() -> String` 读取 stdin 的**剩余**全部内容，按 UTF-8 校验，**不转换换行**。第一次 `read_line()` 已经消费 `one\n`，剩下 `two\nthree` 长度 9，所以 `rest 9 true`；之后再 `read_all_bytes()` 已到 EOF，得到空数组 `tail []`。示例里的 `rest == "two\nthree"` 为 true 也说明换行未被转换。
- `read_all_bytes() -> Array[int]` 读取剩余原始字节，不校验 UTF-8；第二个程序读 `first\n` 这一行后剩余 `ABC`，得到 `[65, 66, 67]`（`tail [65, 66, 67]`）。
- 三个读取函数共享同一个 stdin 字节流：每次调用都从上次读到的位置继续，**不会各自从头开始**。所以同一段输入由不同组合读出的结果不同；这由调用顺序决定。
- 上限：一次读取超过 16 MiB 会得到宿主 `HostRange`；非法 UTF-8 文本读取得到 `HostInvalidUtf8`。这些是宿主异常（可用 `except HostRange` / `except HostInvalidUtf8` / `except HostError` 捕获），未捕获时退出码为 1；可以在调用前自己限制输入规模，或用字节读取后自行校验（当前没有“分段读取”的额外 API，别假设存在）。
- `cmd /c` 的 `<` 是 Windows 的输入重定向。在 PowerShell 里用 `Get-Content -Raw ... | ...` 可能在不同版本上多附加一个换行，进而改变长度与 `rest` 的结果；本教程用 `cmd /c` 精确喂入。其他 shell 用对应的输入重定向即可（`jadeer run ... < stdin-text.txt`）。如果 `jadeer` 不在 PATH，把 `cmd /c` 里的命令换成完整路径。

:::note 标准输入与标准错误是不同的
`std.io.read_line` 读的是 stdin；`write_err` / `write_err_line` 写的是 stderr；`write` 写的是 stdout。程序参数用 `std.env.args()`，不是 stdin。不要把 `--` 后的参数和输入重定向混为一谈。
:::

**检查点**：写入程序的 stdout 是 `ABC`、`A`、`done` 三行，stderr 是 `E1E2`、`E` 两行；文本读取程序输出 `line one`、`rest 9 true`、`tail []`；字节读取程序输出 `line first`、`tail [65, 66, 67]`。如果 `tail` 是 `[65, 66, 67, 10]`，说明输入文件末尾多了一个换行（重定向内容不是 `first\nABC`）。

---

## T6-10 std.time、std.text、std.num、std.bytes

**目标**：掌握时间、UTF-8 编码、浮点位模式和字节工具函数，知道每个函数返回什么、不该拿它做什么。

把下面的程序保存到 `wordlab` 目录的 `t6-10-data.jde`：

```jadeer title="t6-10-data.jde"
from std.time import unix_ms, monotonic_ms
from std.text import utf8_bytes
from std.num import float_bits
from std.bytes import concat, fnv1a64

func main() -> void:
    print("time", unix_ms() > 0, monotonic_ms() >= 0)
    var utf: Array[int] = utf8_bytes("A中")
    print("utf8", utf, len(utf))
    var bits: Array[int] = float_bits(1.0)
    print("bits", bits, len(bits))
    var a: Array[int] = [65, 66]
    var b: Array[int] = [67]
    var joined: Array[int] = concat([a, b])
    print("concat", joined, a, b)
    print("bytes", fnv1a64(joined), fnv1a64([]))
```

```powershell
jadeer run .\t6-10-data.jde
```

```text
time true true
utf8 [65, 228, 184, 173] 4
bits [0, 0, 0, 0, 0, 0, 240, 63] 8
concat [65, 66, 67] [65, 66] [67]
bytes 18027876433081418475 14695981039346656037
```

- **`std.time` 只有两个函数**：`unix_ms()` 返回从 Unix epoch（1970-01-01T00:00:00Z）起的毫秒数（wall clock，受系统时钟调整影响，**不适合用来测持续时间**）；`monotonic_ms()` 是单调时钟，适合比较两次调用的差来测持续时间，但不代表某个日历时间。两者都返回 `int`。示例只断言 `unix_ms() > 0` 与 `monotonic_ms() >= 0`，所以输出稳定为 `time true true`；不要打印具体时间戳作为验收。
- **`std.text.utf8_bytes(s) -> Array[int]`**：把字符串编码为 UTF-8 字节数组。`"A中"` 的字符数是 2，UTF-8 编码却是 `[65, 228, 184, 173]` 四个字节（`utf8 … 4`），因为“中”占 3 个字节。`len` 按 Unicode 标量计数，不等同于 UTF-8 字节数。
- **`std.num.float_bits(f) -> Array[int]`**：返回浮点数的 8 字节小端 IEEE 754 位模式。`float_bits(1.0)` 是 `[0, 0, 0, 0, 0, 0, 240, 63]`，长度恒为 8；示例打印完整数组并验证 `len(bits) == 8`。不要把它当成可移植的文本序列化格式；它只是位视图。
- **`std.bytes.concat(parts: Array[Array[int]]) -> Array[int]`**：把多个字节数组按顺序拼成一个**新数组**，不修改输入。示例传入 `[[65, 66], [], [67]]`，得到 `[65, 66, 67]`，同时原数组 `[65, 66]` 和 `[67]` 保持不变（输出里一并打印）。空片段合法；每个字节元素必须在 0–255 之间。
- **`std.bytes.fnv1a64(data) -> int`**：对字节数组计算 FNV-1a 64 位哈希，结果是 `int`。示例中 `[65, 66, 67]` 得到 `18027876433081418475`，空数组得到 `14695981039346656037`。同一内容总是同一结果，可用于内容校验，但它不是加密哈希，不适合安全用途。
- 这些函数都是只读或纯计算（`write_*` 只在 `std.fs` / `std.io`）；它们没有网络、进程或环境写入能力。调用错误（例如字节越界）仍是宿主异常 `HostRange`（可用 `except Host*` 捕获）。

**检查点**：应看到 `time true true`、`utf8 [65, 228, 184, 173] 4`、`bits [0, 0, 0, 0, 0, 0, 240, 63] 8`、`concat [65, 66, 67] [65, 66] [67]`、`bytes 18027876433081418475 14695981039346656037`。时间行只有 true/true，不含具体时间值；如果你打印了 `unix_ms()` 的返回值，它当然会随运行时刻变化，不能写进固定输出断言。

---

## T6-11 JSON、路径、日志、随机数、子进程与文件系统扩展

**目标**：会用标准库里剩下的五个模块——`std.json`、`std.path`、`std.log`、`std.random` 与 `std.process`——以及 `std.fs` 新增的临时目录、遍历与复制，把它们用到 WordLab 的配置、路径和工具调用上。每个函数的完整签名与边界见[标准库](/docs/stdlib/)。

### 用 JSON 保存配置

WordLab 到现在为止把阈值写死在代码里。真正的工具会把配置放在文件里，JSON 是最常见的选择。把下面的程序保存到 `wordlab` 目录的 `t6-11-config.jde`：

```jadeer title="t6-11-config.jde"
from std.json import stringify, stringify_pretty, parse, is_valid, as_object, as_array, as_string, as_int
from std.path import join, basename, extname
from std.fs import write_text, read_text

func main() -> void:
    var config: Dictionary[String, any] = {"min_len": 4, "output": join(["out", "report.json"]), "stop": ["the", "a"]}
    write_text("config.json", stringify_pretty(config, 2))
    var text: String = read_text("config.json")
    print(is_valid(text))
    var root: any = parse(text)
    var obj: Dictionary[String, any] = as_object(root)
    print(as_int(obj["min_len"]), obj["output"])
    var stop: Array[any] = as_array(obj["stop"])
    print(len(stop), as_string(stop[0]))
    print(basename(as_string(obj["output"])), extname(as_string(obj["output"])))
    print(stringify(root))
```

```powershell
jadeer run .\t6-11-config.jde
```

```text
true
4 out\report.json
2 the
report.json .json
{"min_len":4,"output":"out\\report.json","stop":["the","a"]}
```

- **写出**：`stringify_pretty(config, 2)` 把一个 `Dictionary[String, any]` 写成带缩进的 JSON，`stringify` 写紧凑形式。能放进去的只有标量、`null`、`Array[any]` 和 `Dictionary[String, any]`；路径用 `std.path.join` 拼出来，Windows 上得到 `out\report.json`。
- **读回**：`parse` 返回 `any`。顶层是对象，用 `as_object` 取成 `Dictionary[String, any]`，再按字段取值；数字用 `as_int`，数组用 `as_array`。数组元素仍然是 `any`，所以 `stop[0]` 还要再 `as_string` 一次。
- **类型是严格的**：`as_int` 只接受整数（`4.0` 不行），`as_string` 只接受字符串。取错类型会报宿主异常 `HostBadArg`。
- **先判断再解析**：`is_valid` 只返回 `true` / `false`；`parse` 遇到不合法的 JSON 会抛出宿主异常（`HostBadArg` / `HostRange`，可用 `except HostError` 捕获；`except ValueError` 接不住）。配置来自外部时，先 `is_valid(text)` 再 `parse(text)`。
- **`any` 要先取类型再用**：`obj["output"]` 的静态类型是 `any`，不能直接传给 `basename`，所以示例里写了 `as_string(obj["output"])`。
- JSON 文本会把 `\` 转义成 `\\`，所以最后一行输出 `out\\report.json`；读回内存之后它仍然是 `out\report.json`（第二行）。

生成的 `config.json` 是：

```text
{
  "min_len": 4,
  "output": "out\\report.json",
  "stop": [
    "the",
    "a"
  ]
}
```

`join` 会顺手归一化路径：`join(["a", ".."])` 是 `.`，`normalize("C:/a/b/")` 是 `C:\a\b`。`basename`、`dirname`、`extname`、`stem` 只做词法切片——`notes.tar.gz` 的扩展名是 `.gz`、主干是 `notes.tar`。

### 日志与随机数

日志写到标准错误，不会混进报告的标准输出；随机数在 `seed` 之后是确定的。保存为 `t6-11-log-random.jde`：

```jadeer title="t6-11-log-random.jde"
from std.log import default_logger, set_level, info, warn
from std.random import seed, next_int, next_range, shuffle

func main() -> void:
    var lg: int = default_logger()
    set_level(lg, "debug")
    info("wordlab", "开始")
    warn("wordlab", "跳过空行")
    seed(7)
    print(next_int(100), next_range(1, 7))
    var words: Array[any] = ["quick", "brown", "fox"]
    shuffle(words)
    print(words)
```

```powershell
jadeer run .\t6-11-log-random.jde
```

标准输出：

```text
94 3
['brown', 'fox', 'quick']
```

标准错误（时间戳随运行变化）：

```text
2026-12-26T01:01:53.723Z INFO wordlab: 开始
2026-12-26T01:01:53.723Z WARN wordlab: 跳过空行
```

- **日志器与阈值**：程序有一个默认日志器（句柄 `1`），写到 stderr，阈值是 `info`。`set_level(lg, "debug")` 把阈值降到 `debug`，之后 `debug` 也会输出；`"off"` 可以全部关掉。每条记录是「UTC 时间戳、级别、模块名、消息」。
- **日志不进 stdout**：报告仍然干净地写在标准输出上。想让日志进文件，用 `create("file", path, level)` 新建一个日志器，用完 `close`。
- **可复现的随机**：`seed(7)` 之后，`next_int(100)`、`next_range(1, 7)` 与 `shuffle` 在任何平台上都得到同样的结果，适合写测试与示例。需要每次不同时调用 `randomize()`，它会用操作系统的随机源播种并返回种子。
- **`shuffle` 与 `choice` 只接受 `Array[any]`**：`Array[String]` 不能直接传入，所以示例里的 `words` 声明成 `Array[any]`。
- 这个随机数生成器不是密码学安全的，不要用它生成密钥或令牌。

### 临时目录、遍历、复制与调用工具

最后把文件系统扩展和子进程放在一起：在系统临时目录里搭一个工作区，遍历并复制它，再调用 `jadeer check` 检查一个有错误的源文件，并用 JSON 读出诊断。保存为 `t6-11-tools.jde`（把 `S:\\jadeer` 换成你的 Jadeer 仓库根）：

```jadeer title="t6-11-tools.jde"
from std.fs import temp_directory, mkdir, write_text, walk, copy_tree, list_dir, exists
from std.path import join
from std.process import run
from std.json import parse, as_object, as_bool, as_array, as_string

func main() -> void:
    var root: String = temp_directory("wordlab-")
    mkdir(root + "\\out", true)
    write_text(root + "\\out\\report.json", "{}")
    for entry in walk(root):
        print(entry)
    copy_tree(root + "\\out", root + "\\backup")
    var names: Array[String] = list_dir(root + "\\backup")
    names.sort()
    print(exists(root + "\\backup\\report.json"), names)
    var jadeer: String = join(["S:\\jadeer", "build", "Release", "jadeer.exe"])
    write_text(root + "\\bad.jde", "func main() -> void:\n    print(no_such_name)\n")
    var r = run([jadeer, "check", root + "\\bad.jde", "--json"])
    var report: Dictionary[String, any] = as_object(parse(r[2]))
    var diags: Array[any] = as_array(report["diagnostics"])
    print(r[0], as_bool(report["ok"]), as_string(as_object(diags[0])["code"]))
```

```powershell
jadeer run .\t6-11-tools.jde
```

```text
out
out\report.json
true ['report.json']
4 false UndefinedName
```

- **临时目录**：`temp_directory("wordlab-")` 在系统临时目录里新建一个空目录并返回路径，名字带随机后缀，不会与已有目录冲突。`temp_file(prefix)` 创建的是空文件，`temp_dir()` 只返回系统临时目录的路径。
- **遍历**：`walk(root)` 返回相对 `root` 的路径，不包含 `root` 自己；每一层目录内按名字排序，所以输出顺序稳定。`walk(root, 1)` 只列直接子项。
- **复制**：`copy_tree` 递归复制整个目录，目标已存在时合并。`list_dir` 的顺序取决于操作系统，需要确定顺序就先 `sort`。
- **调用工具**：`run` 的第一个参数是 `Array[String]`，没有 shell，所以路径里的空格和特殊字符不需要转义。返回的四元组是「退出码、是否超时、stdout、stderr」；`check` 发现有错时退出码是 4，这是正常结果而不是异常。
- **读诊断**：`--json` 的输出是 T6-5 见过的诊断文档，用 `parse` 加访问器取出 `ok` 与第一条诊断的 `code`。程序不存在的 `HostNotFound`、参数不合法的 `HostBadArg` 是宿主异常，可用 `except Host*` / `except HostError` 捕获。
- `run` 之后的三个参数可以省略；它们依次是工作目录、环境变量字典与标准输入，`null` 表示继承或不提供。最后一个参数是超时毫秒数，`0` 表示一直等待。
- 这个程序会在系统临时目录里留下 `wordlab-` 开头的目录；用 `std.fs.remove` 可以删掉文件和空目录（没有递归删除）。

**检查点**：三个程序的输出应与上面的文本块逐字一致（日志的时间戳除外）。如果第三个程序报 `HostNotFound: proc.run`，检查 `S:\\jadeer` 是否已换成你的仓库根，以及 `build\Release\jadeer.exe` 是否存在。

---

## T6-12 把 WordLab 拆成多文件项目（含跨模块 signal）

**目标**：用真实的多文件布局重写 WordLab：入口 `app/main.jde`，库模块在 `lib/`，`sample.txt` 在项目根。每条命令都在项目根目录执行。

**建壳。** 从没有 `wordlab6` 的父目录开始：

```powershell
jadeer new wordlab6
cd wordlab6
New-Item -ItemType Directory app, lib | Out-Null
Move-Item .\main.jde .\app\main.jde
Copy-Item ..\wordlab\sample.txt .\sample.txt
```

`jadeer new` 只生成模板；接下来的文件需要手工替换或新建。`Move-Item` 把模板移进 `app`，这样项目根里不会另外留着一个带 `main` 函数的 `.jde` 文件。`sample.txt` 仍是教程 1 起一直使用的三行文本：

```text
the quick brown fox
the lazy dog
the end
```

**五个源码文件。** 把 `app/main.jde` 的内容整体替换为下面的程序，再创建 `lib/` 下的四个文件。

`app/main.jde`：

```jadeer title="wordlab6/app/main.jde"
from std.fs import read_text
from lib.events import Job
from lib.report import *
from lib.text import normalize_words as norm

func on_progress(n: int) -> void:
    print("progress", n)

func main() -> void:
    var text: String = read_text("sample.txt")
    for line in report_lines(text):
        print(line)
    var words: Array[String] = norm(text)
    print("words", len(words))
    var job: Job = Job.new()
    job.progress.connect(on_progress)
    job.run(2)
```

`lib/text.jde`：

```jadeer title="wordlab6/lib/text.jde"
func normalize_words(text: String) -> Array[String]:
    var words: Array[String] = []
    for line in text.split("\n"):
        var clean: String = line.trim()
        if len(clean) == 0:
            continue
        for word in clean.split(" "):
            if len(word) > 0:
                words.append(word)
    return words
```

`lib/stats.jde`：

```jadeer title="wordlab6/lib/stats.jde"
func count_words(words: Array[String]) -> Dictionary[String, int]:
    var counts: Dictionary[String, int] = {}
    for w in words:
        counts[w] = counts.get(w, 0) + 1
    return counts
```

`lib/report.jde`：

```jadeer title="wordlab6/lib/report.jde"
from ..lib.stats import count_words
from ..lib.text import normalize_words

func report_lines(text: String) -> Array[String]:
    var words: Array[String] = normalize_words(text)
    var counts: Dictionary[String, int] = count_words(words)
    var keys: Array[String] = counts.keys()
    keys.sort()
    var lines: Array[String] = []
    for key in keys:
        lines.append(key + " " + String(counts[key]))
    return lines
```

`lib/events.jde`：

```jadeer title="wordlab6/lib/events.jde"
class Job:
    signal progress(n: int)

    func run(total: int) -> void:
        var i: int = 0
        while i < total:
            i += 1
            self.progress.emit(i)
```

**这些文件各自负责什么。**

- `lib/text.normalize_words(text: String) -> Array[String]`：按 `\n` 切行、`trim` 掉行两端空白、跳过空行；每行按空格切词，跳过空段，返回词数组。这是教程 1 的 `split_words` 现在的模块化版本。`sample.txt` 的三行加末尾换行经过它得到 9 个词。
- `lib/stats.count_words(words) -> Dictionary[String, int]`：遍历词数组，用 `counts.get(w, 0) + 1` 累加；字典保持插入顺序，但 `report_lines` 会按词排序后再输出。
- `lib/report.report_lines(text) -> Array[String]`：它用**相对导入** `from ..lib.stats import count_words` 和 `from ..lib.text import normalize_words` 取得兄弟模块的函数（在当前 `lib.report` 的模块路径下，这两个写法指向 `lib.stats` 与 `lib.text`；等价的绝对写法 `from lib.stats import count_words` 也可用），把文本变成词、计数，`counts.keys()` 取键、`sort()` 排序，再拼成 `"word count"` 行。
- `lib/events.Job`：`signal progress(n: int)` 声明在 `Job` 类里，`run(total: int)` 做 `while` 循环并向 `self.progress.emit(i)` 发射。signal 是普通的类成员；它在**另一个模块**里被声明，在 `app/main.jde` 里被连接，跨模块与同模块的类型检查、连接表语义完全一样。
- `app/main.jde`：`from std.fs import read_text` 读当前目录的 `sample.txt`；`from lib.events import Job` 取类；`from lib.report import *` 通配导入 `report_lines`；`from lib.text import normalize_words as norm` 用**别名**导入并调用为 `norm(text)`。顶层 `on_progress(n: int)` 的签名是 `(int) -> void`，和 `Job.progress(int)` 逐位相符，所以 `job.progress.connect(on_progress)` 通过静态检查。`job.run(2)` 依次发出 `progress 1`、`progress 2`。

**运行、检查、构建。** 在 `wordlab6` 根目录：

```powershell
jadeer check .\app\main.jde --sema-root .
jadeer run .\app\main.jde --sema-root .
```

```text
jadeer: check ok: .\app\main.jde
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
words 9
progress 1
progress 2
```

这一行 `jadeer: check ok` 之后紧接的是 `run` 的 10 行程序输出（两次命令的输出放在一起展示）。`report_lines` 输出的词按字典序：`brown`、`dog`、`end`、`fox`、`lazy`、`quick`、`the`；`the` 出现 3 次；`norm(text)` 的长度是 9；最后两行来自 `Job` 的 signal。

`jadeer build` 同样在根目录执行：

```powershell
jadeer build .\app\main.jde --sema-root . -o .\app\main.jbc
```

```text
jadeer: built .\app\main.jbc
```

**底层编译看到的东西。** 在项目根目录，用 `$root`（T6-4 设置的仓库根）直接驱动编译器：

```powershell
& "$root\build\Release\jadeer-vm.exe" "$root\build\selfhost\stage1.jbc" `
  --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- `
  .\app\main.jde --emit-jbc .\app\main.jbc --sema-root .
```

```text
file: .\app\main.jde
chars: 466 tokens: 137 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\app\main.jbc bytes 4156 modules 5 functions 6 classes 1 enums 0 entry app.main
```

- `modules 5` 是链接到镜像里的模块数：`app.main`、`lib.text`、`lib.stats`、`lib.report`、`lib.events`；`entry app.main` 是入口模块。`functions`、`classes`、`bytes` 是本次镜像的计数，修改源码后会变，只用于确认“确实编译了这个项目”。
- 这里必须用 `.\app\main.jde` 这种带 `.\` 的写法（或入口与 `--sema-root` 都用绝对路径）；T6-2 已经解释过直接驱动编译器时的路径拼写。统一 `jadeer` 的 `check`/`run`/`build` 可以写 `app/main.jde`，因为它们会规范化。
- 编译完可以验证并直接运行镜像：

```powershell
& "$root\build\Release\jadeer-jbc.exe" validate .\app\main.jbc
& "$root\build\Release\jadeer-vm.exe" .\app\main.jbc
```

第一行输出 `valid .\app\main.jbc`；第二行是同样的 10 行程序输出。`jadeer-vm` 运行镜像时的 cwd 仍是调用者的 cwd，所以要在 `wordlab6` 根目录运行（`read_text("sample.txt")` 才能找到文件）。如果从别处运行，`sample.txt` 的相对路径会失败为 `HostNotFound`（退出码 1）——`--sema-root` 只影响编译期模块解析，不改变运行期的 cwd。

:::warning 项目根只放项目
不要把 `t6-07`…`t6-10` 这些单文件练习、`bad.jde` 例子或 `hello6` 的源码放进 `wordlab6`。统一 `jadeer` 的项目模式会把根下所有 `.jde` 都纳入项目模块；多出来的 `main` 或一个语义错误文件会改变编译结果。练习目录和项目目录分开，是本篇一直遵守的约定。
:::

**检查点**：`jadeer check .\app\main.jde --sema-root .` 输出 `jadeer: check ok: .\app\main.jde` 且退出码 0；`jadeer run .\app\main.jde --sema-root .` 的 10 行输出与 T6-13 的块一致；底层编译输出 `modules 5 functions 6 classes 1 enums 0 entry app.main`；`validate` 输出 `valid .\app\main.jbc`。如果 `words` 不是 9，先确认 `sample.txt` 在项目根且末尾恰好一个换行；如果 `progress` 只有 1 行，检查 `Job.run` 的 `while` 条件。

---

## T6-13 项目里程碑：wordlab v6 与发布前检查

**目标**：把 `wordlab6` 的完整验证走一遍，知道交付一个可运行项目需要保留哪些证据。

在 `wordlab6` 根目录，先做一次完整检查并确认没有遗留 `.jde` 文件；然后按顺序运行：

```powershell
jadeer check .\app\main.jde --sema-root .
jadeer build .\app\main.jde --sema-root . -o .\app\main.jbc --diagnostics-json .\diag.json
& "$root\build\Release\jadeer-jbc.exe" validate .\app\main.jbc
& "$root\build\Release\jadeer-vm.exe" .\app\main.jbc
```

预期（`build`、`validate` 与程序的 stdout 分开展示；`check` 的输出与 T6-12 相同）：

```text
jadeer: built .\app\main.jbc
valid .\app\main.jbc
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
words 9
progress 1
progress 2
```

检查生成的诊断文档：

```powershell
$doc = Get-Content -Raw .\diag.json | ConvertFrom-Json
$doc.ok
$doc.mode
$doc.module
$doc.summary.errors
```

```text
True
project
app.main
0
```

（`diag.json` 来自 `build --diagnostics-json`；它和 T6-5 的失败文档是同一 schema。`build` 的 `-o` 与 `--diagnostics-json` 请写成不同路径。）

**发布前检查清单。** 每一项都应该能由命令和文件独立确认，而不是“看代码觉得没问题”：

| 检查项 | 通过条件 | 怎么确认 |
|---|---|---|
| 源码与项目边界 | 项目根只有 `app/`、`lib/`、`sample.txt`（以及构建输出和诊断文件）；没有草稿 `.jde` | 在根目录列出文件检查；`jadeer check .\app\main.jde --sema-root .` |
| 静态检查 | `jadeer check` 退出码 0，输出 `jadeer: check ok: .\app\main.jde` | 命令退出码；`check --json` 的 `ok` 为 true、`diagnostics` 为空 |
| 构建 | `jadeer build … -o .\app\main.jbc --diagnostics-json .\diag.json` 退出码 0，输出 `jadeer: built .\app\main.jbc` | `diag.json` 的 `ok` true、`mode` project、`module` app.main |
| 镜像 | `jadeer-jbc validate .\app\main.jbc` 输出 `valid .\app\main.jbc` 并退出 0 | 命令输出与退出码 |
| 运行 | 从项目根运行镜像（或 `jadeer run`）输出上面的 10 行，退出码 0 | 逐字比较 stdout；确认 cwd 是项目根、`sample.txt` 存在 |
| 目录隔离 | `wordlab6` 之外的反例/单文件练习没有被纳入本项目 | 只有项目根内的 `.jde` 参与 `--sema-root`；反例放在独立目录 |
| 失败保护 | 再次 `jadeer build` 在源码出错时退出码 4，旧 `.\app\main.jbc` 字节不变 | T6-14 的验证方法；先用成功构建保存一份镜像，再制造错误重新构建 |
| 错误分类 | 你知道哪些错误是 `Host*`（可用 `except Host*` / `HostError` 捕获，未捕获 exit 1）、哪些是 VM 错误（不可捕获，exit 5）、哪些是编译失败（exit 4） | T6-6 的三个例子与 T4-11；不要用 `try` 捕获 VM 错误 |

**如何演示三种失败。** 这些已经在不同小节实测过，这里给出对应关系，方便发布前抽查：

- 环境/输入错误，退出码 3：`jadeer check .\missing.jde` → `jadeer: error: entry file not found: .\missing.jde`；`jadeer check main.jde --sema-root missingdir` → `jadeer: error: sema root is not a readable directory: missingdir`。
- 编译失败，退出码 4：T6-5 的 `bad.jde`；不会覆盖旧的 `.jbc`（T6-14）。
- 未捕获的语言异常 / 宿主异常，退出码 1：T6-6 的 `t6-06-uncaught.jde` 与 `t6-06-host.jde`。
- 虚拟机运行期错误，退出码 5：T6-6 的 `t6-06-vm-range.jde`。

**关于运行目录。** `jadeer run` 和 `jadeer-vm` 都以**调用者的 cwd** 运行程序；`--sema-root` 只用于编译期模块解析。`wordlab6` 的 `read_text("sample.txt")` 要求 cwd 是项目根。从别处调用时，要么先 `cd` 到项目根，要么使用绝对路径的 `sample.txt`；不要依赖“入口文件在哪里”来隐式决定 cwd。同样，`jadeer build`/`check` 的入口路径和 `--sema-root` 的相对路径是相对于调用者 cwd 解析的。

:::note 没有“发布”命令
本教程的“发布前检查”是对一个可运行项目做可复现的验收；Jadeer 当前没有 `jadeer publish`、包注册表或部署命令。镜像 `.jbc` 和源码就是本项目要交付的产物；工具链三件套 `jadeer.exe` / `jadeer-vm.exe` / `stage1.jbc` 是运行环境，不是项目源码的一部分。
:::

**检查点**：按上面的命令顺序执行，应依次看到 `jadeer: check ok: .\app\main.jde`、`jadeer: built .\app\main.jbc`、`valid .\app\main.jbc` 和 10 行程序输出；`$doc.ok` 应为 `True`，`$doc.mode` 应为 `project`，`$doc.module` 应为 `app.main`，`$doc.summary.errors` 应为 `0`。如果 `$doc` 解析失败，先看 `diag.json` 是否确实存在且不是空文件——只有在编译结束（退出码 0 或 4）且工具链有效时它才会被写出。

---

## T6-14 常见错误与诊断

**目标**：按“症状 → 实际退出码/输出 → 原因 → 修法”定位最常见的项目与工具链问题；知道哪些情况下没有 schema 诊断文档。

**1. 循环导入：`ImportCycle`。** 在一个独立目录 `bad-imports/cycle` 中创建下面三个文件（不要在 `wordlab6` 里做反例）：

```jadeer title="bad-imports/cycle/app/main.jde"
from lib.a import value

func main() -> void:
    print(value())
```

```jadeer title="bad-imports/cycle/lib/a.jde"
from lib.b import other

func value() -> int:
    return other()
```

```jadeer title="bad-imports/cycle/lib/b.jde"
from lib.a import value

func other() -> int:
    return value()
```

在 `bad-imports/cycle` 目录运行：

```powershell
jadeer check .\app\main.jde --sema-root .
```

退出码 4，stdout 为空，stderr 类似：

```text
C:/work/bad-imports/cycle/lib/a.jde: error[sema:ImportCycle]: circular import involving 'lib.a'
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

（实际显示你的绝对路径；`ImportCycle` 有 `file` 但没有 `span`，所以没有行列位置。）JSON 文档里对应诊断的 `phase` 是 `sema`、`code` 是 `ImportCycle`、`module` 是 `lib.a`。修法：把共用的定义移到第三个模块，或删掉不需要的相互导入，使导入图成为有向无环图。仅调整导入顺序不能解决循环。

**2. 模块存在但名字不存在：`UnresolvedImportName`。** 在另一个独立目录 `bad-imports/unresolved-name` 放两个文件：

```jadeer title="bad-imports/unresolved-name/app/main.jde"
from lib.util import missing

func main() -> void:
    print(missing)
```

```jadeer title="bad-imports/unresolved-name/lib/util.jde"
func present() -> int:
    return 1
```

运行：

```powershell
jadeer check .\app\main.jde --sema-root .
```

退出码 4，stderr：

```text
C:/work/bad-imports/unresolved-name/app/main.jde:1:22: error[sema:UnresolvedImportName]: module 'lib.util' does not export 'missing'
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

修法：确认模块路径指向存在的文件、名字的拼写正确，并且在目标模块顶层定义了该名字（大小写敏感）。`from lib.util import present` 可以成功；`missing` 不存在。

**3. 缺失被导入的模块：不是 schema 错误，而是工具错误。** 如果 `app/main.jde` 是 `from lib.nope import value`，而 `lib/nope.jde` 根本不存在：

```jadeer title="bad-imports/missing-module/app/main.jde"
from lib.nope import value

func main() -> void:
    print(value)
```

在对应项目根运行 `jadeer check .\app\main.jde --sema-root .`，当前实测是**退出码 3**、stderr：

```text
jadeer: error: compiler failed (jadeer-vm exit 1)
```

没有 schema 诊断文档（即使加 `--json` 也拿不到 `diagnostics`）。直接驱动编译器镜像时，编译器在读取缺失模块时失败，stderr 首行是 `Uncaught HostNotFound: fs.read_text: not-found`，VM 退出码 1。修法：创建对应的模块文件、修正导入路径，或删掉这条导入。不要把这种情况和 `UnresolvedImportName` 混为一谈：模块存在但名字不存在是退出码 4 的 schema 诊断；模块文件本身不存在会走工具错误。

**4. 入口不在 `--sema-root` 下：`EntryOutsideSemaRoot`。** 例如把 `lib` 误当作项目根：

```powershell
jadeer check .\app\main.jde --sema-root .\lib
```

退出码 4；stderr 的格式是无文件前缀的 `error[hir:EntryOutsideSemaRoot]: entry file is not under --sema-root: <入口绝对路径>` 和 `jadeer: compilation failed: 1 error(s), 0 warning(s)`。JSON 中该诊断 `phase` 为 `hir`、`code` 为 `EntryOutsideSemaRoot`、`module` 为空串，没有 `file` 与 `span`。修法：把 `--sema-root` 指向包含入口的项目根。注意，直接驱动编译器时入口字符串写法与根的拼写不一致也可能被误判为未在根下（T6-2 的提醒）。

**5. 路径与参数拼写。** 统一 `jadeer` 的选项必须用空格分隔：`--sema-root .`；`--sema-root=.` 报未知选项、退出码 2。`jadeer new` / `init` 不接受 `--json`、`--diagnostics-json`；`jadeer build` 不接受 `--emit-jbc`（那是底层编译器的选项）。`jadeer compile` 根本不存在，编译器会是 `build` 或底层 `--emit-jbc`。重复写同一选项（例如两个 `-o`）也是用法错误。缺少入口文件或 `--sema-root` 不是目录属于输入/环境错误，退出码 3，而不会产生 `diagnostics`。

**6. 构建失败时的旧镜像。** 这是 `jadeer build` 的原子发布行为，可以自己验证：

```powershell
jadeer build .\hello.jde -o .\hello.jbc   # 成功，记录 hello.jbc 的字节或哈希
# 把 hello.jde 改成有一个语法/语义错误的版本
jadeer build .\hello.jde -o .\hello.jbc   # 退出码 4，stderr 是诊断，hello.jbc 不应改变
```

实测在第二次失败构建后，`hello.jbc` 与第一次成功后逐字节相同（可比较 `Get-FileHash .\hello.jbc` 的结果）；目标文件不存在时失败也不会创建它。`--diagnostics-json` 的文档会反映这次失败（`ok:false`），但旧的镜像保留下来，直到下一次成功构建才被替换。不要把“构建失败后还保留旧产物”误判为没有失败——应以命令退出码 4 和诊断文档 `ok:false` 为准。

**7. 退出码与错误类别速查。**

| 症状 | 退出码 / 输出 | 修法 |
|---|---:|---|
| 入口文件不存在 | 3，`jadeer: error: entry file not found: …` | 检查路径与 cwd |
| `--sema-root` 不是目录 | 3，`jadeer: error: sema root is not a readable directory: …` | 指向项目根 |
| 显式环境变量无效 | 3，`jadeer: error: JADEER_STAGE1 …` / `JADEER_VM …` | 修正路径或取消变量 |
| 未知子命令/选项、缺值、重复选项、`--opt=value` | 2，`jadeer: usage error: …` + try 提示 | 对照 `jadeer <cmd> --help` |
| 编译诊断（`UnreachableMatchArm`、`UnresolvedImportName`、`ImportCycle` 等） | 4；JSON 有 `diagnostics` | 按 `code` 修源码 |
| 未捕获语言异常 | 1，stderr `Uncaught …` | `try` / `except` 或修正逻辑 |
| 宿主异常（`HostBadArg`、`HostNotFound` 等） | 未捕获时 1，stderr `Uncaught Host…`；`finally` 执行；`except Host*` / `HostError` 可捕获 | 调用前检查，或用 `except HostError` 处理 |
| 虚拟机错误（`range`、`not-found`、`div-zero`、`step-limit` 等） | 5，`jadeer-vm: runtime error …` | 修正越界/除零/预算；不能 `except` |
| `jadeer-jbc` 读不到文件 | 3，`cannot read …: file not found` | 检查镜像路径 |
| `jadeer-jbc validate` 发现截断或改坏的镜像 | 4，`invalid bytecode image '…'` | 重新构建镜像 |
| 直接运行编译器镜像时 `JBC: skipped` | `jadeer-vm` 可能仍是 0；stdout 没有 `JBC: wrote` | 看 `--diagnostics-json` 的 `ok` 或换统一命令 |
| 缺失本地模块 | 3（统一命令）；直接编译器 stderr 首行 `Uncaught HostNotFound: fs.read_text: not-found` | 创建/修正模块路径（不是 schema 诊断） |
| 运行目录不是项目根导致 `read_text` 找不到文件 | 1，`HostNotFound: fs.read_text` | 在项目根运行，或调整相对路径 |
| 项目根混入无关 `.jde` 导致失败 | 4（语义错）或 3（缺失模块等） | 把草稿/反例移出 `--sema-root` |

`jadeer-jbc` 的 3/4 与 `jadeer` 的 3/4 含义也不同；`jadeer-vm` 的 4 是入口解析失败。判断时要同时看**工具名**与**阶段**。

**8. 平台与工具边界。** 本篇命令与实测以 Windows x64 为准；其他平台不在这套教程的验证范围内。当前语言有协作式的 `async` / `await`（见[教程 7](/docs/tutorial-async/)），但没有网络或 FFI 相关 API；工具链也没有包管理/依赖解析或 `jadeer test`（编辑器支持由独立的 VS Code 扩展提供，见[VS Code 工具包与最小 LSP](/docs/vscode-lsp/)）。`jadeer` 只有 `new` / `init` / `build` / `run` / `check`，不要按其他语言的工具链去猜子命令。哪些能力属于当前版本、哪些还是未来方向，以[路线图与限制](/docs/roadmap/)为准；不要在本篇教程的范围内承诺未列出的功能。

**检查点**：对 `bad-imports/cycle` 运行 `jadeer check .\app\main.jde --sema-root .`，应得到退出码 4、`ImportCycle`（没有行列）；对 `bad-imports/unresolved-name` 应得到退出码 4、`UnresolvedImportName`（有行列）；对 `bad-imports/missing-module` 应得到退出码 3、`jadeer: error: compiler failed (jadeer-vm exit 1)`；对正确的 `wordlab6` 把 `--sema-root` 改成 `.\lib` 应得到退出码 4、`EntryOutsideSemaRoot`。把这三类错误放在同一个“common errors”目录里同时测试，仍然能分别得到正确的工具行为；但不要把它们放进 `wordlab6` 根里。

---

## 小结与练习

**要点回顾。**

- 用户项目只需要源码与数据；工具链最小三件套是 `jadeer.exe` / `jadeer-vm.exe` / `stage1.jbc`，`jadeer-jbc` 用来只读检查镜像。`jadeer new` 创建目录与模板，`init` 只初始化已有目录，两者都只写一个固定的 `main.jde`，不处理 git / 清单 / 网络。
- 单文件模式与 `--sema-root` 项目模式不同；统一 `jadeer` 会把项目根下所有 `.jde` 纳入。**项目根保持干净**；`from ... import ...` 支持绝对路径、别名、通配符与相对路径；缺失模块文件是退出码 3 的工具错误，而 `UnresolvedImportName` / `ImportCycle` 是退出码 4 的 schema 诊断。
- 统一命令是 `new` / `init` / `build` / `run` / `check`——没有 `jadeer compile` 或 `jadeer build --emit-jbc`。`check` 不写镜像；`build` 原子发布到默认路径或 `-o`；`run` 以调用者 cwd 运行并在 `--` 后透传程序参数；选项值用空格分隔。
- 底层编译是 `jadeer-vm stage1.jbc --entry main --max-* unlimited -- <entry> --emit-jbc <out> [--sema-root <root>] [--diagnostics-json <file>]`；编译失败不改变 VM 的退出码，要看 `JBC: wrote` 或诊断 `ok`。`jadeer-jbc validate/info/dump` 只读；`jadeer-vm` 与 `jadeer-jbc` 各自的 0–5 退出码不要与统一命令混用。
- 诊断人类模式是 `<file>:<line>:<col>: error[<phase>:<code>]: <message>` 加汇总；JSON 是 schemaVersion 1，`ok`/`summary`/`diagnostics[]`；判断用 `phase` 与 `code`。`ImportCycle` 无 span，`EntryOutsideSemaRoot` 无 file/span；I/O 错误没有 schema 文档，退出码 3。
- 内建 `int` / `float` / `bool` / `String` / `abs` / `min` / `max` / `assert` / `len` / `range` 与标准库 `std.fs` / `std.env` / `std.io` / `std.time` / `std.text` / `std.num` / `std.bytes` / `std.json` / `std.path` / `std.log` / `std.random` / `std.process` 的每个函数族都在本篇出现过。`std.json` 用 `any` 树加类型化访问器；`run` 返回「退出码、是否超时、stdout、stderr」；宿主异常（含 `parse`、`run`、`walk` 的失败）可用 `except Host*` / `except HostError` 捕获（`except Exception` 接不住），VM 错误不能捕获。
- `wordlab6` 用五个模块、相对/绝对/别名/通配导入和一个跨模块 signal 完成最终项目；构建前确认项目根、cwd、隔离与诊断文档。GC 调试变量只影响运行时，与工具链定位变量分开。

**练习**（都可以在 `wordlab6` 的独立副本上做，别污染最终项目）：

1. **让入口支持参数。** 修改 `app/main.jde`：如果 `args()` 有一个文件名参数，就 `read_text(argv[0])`，否则仍读 `sample.txt`；缺参数时打印用法。验收：`jadeer run .\app\main.jde --sema-root . -- sample.txt` 输出不变；传另一个文本文件时结果对应变化；无参数走 `sample.txt`。
2. **从 stdin 读。** 把报告输入改成 `std.io.read_all()`（或逐行 `read_line()`），用输入重定向喂 `sample.txt`。验收：`cmd /c "jadeer run .\app\main.jde --sema-root . < sample.txt"` 得到相同的词频报告；不要再用 `read_text("sample.txt")`。
3. **把报告写到文件。** 用 `std.fs.write_text(path, text)` 把 `report_lines` 拼成文本写出；路径来自 `args()`，默认 `report.txt`。验收：写出文件的行与打印内容一致；父目录不存在时会得到宿主异常 `HostNotFound`/`HostIO`（可用 `except HostError` 捕获，也可先在代码里用 `exists` 检查或使用已有目录）。
4. **给 Job 加计时。** 用 `std.time.monotonic_ms()` 在 `run` 前后取差，把耗时毫秒传给新的 signal 参数（或打印一个非负整数）。验收：输出中的耗时是非负整数，但不写死具体值；`unix_ms()` 不要拿来算持续时间。
5. **加第二个入口。** 新建 `tools/dump.jde`（独立目录，不要放进同一个 `wordlab6` 根），`from lib.report import report_lines` 并做一个小工具；为它单独 `jadeer build .\tools\dump.jde --sema-root . -o .\tools\dump.jbc`。验收：两个入口各自构建成功、各自成为镜像入口；不要把两个入口放在同一个 `--sema-root` 根里期望一个镜像。
6. **把错误检查变成用户可读的提示。** 在入口里先检查 `sample.txt` 是否存在（`std.fs.exists`），不存在就打印用法式提示并正常退出（退出码 0），不要让它走到未捕获的宿主异常。验收：删掉 `sample.txt` 后运行会看到你的提示；把文件放回后正常输出。这个练习帮助你记住“能预检就预检；忘了预检时，宿主异常可用 `except HostError` 捕获”。
7. **做一份验证记录。** 按 T6-13 的清单，把 `jadeer check`、`jadeer build`、`jadeer-jbc validate`、`jadeer-vm`、诊断 JSON 检查的输出收集到一个文本文件（格式自定）。验收：每个检查都有命令、退出码、关键输出；`jadeer build` 的失败保护能用两次构建演示。
8. **用 JSON 配置驱动 wordlab6。** 在项目根放一个 `config.json`（最少包含 `min_len` 与 `stop` 两个字段），让入口先 `is_valid` 再 `parse`，用 `min_len` 过滤短词、用 `stop` 里的词跳过停用词；日志用 `std.log` 写到 stderr。验收：改 `config.json` 里的数字后报告随之变化；把文件改成不合法的 JSON 时，程序打印一句可读的提示并以退出码 0 结束，而不是抛出宿主异常。

## 下一步

到这里六篇主线教程就结束了：你从词频统计一路做到了多文件、带事件和诊断的 `wordlab6`。想继续给 WordLab 加上并发执行的作业，进入[教程 7：异步任务与事件循环](/docs/tutorial-async/)；也可以回到[文档总览](/docs/)挑选参考页，从[语言概览](/docs/language-overview/)和[路线图](/docs/roadmap/)查看整体设计与当前边界；想更深入了解工具链，读[工具与诊断](/docs/cli-diagnostics/)与[自举编译器](/docs/selfhost-compiler/)；想了解运行时，读[原生运行时](/docs/native-runtime/)。教程中遇到的不确定行为，最可靠的求证方式仍是写一个最小 `.jde` 文件，用 `jadeer check --json` 和实际运行验证。
