---
title: 项目结构
description: Jadeer 仓库的目录布局、最小运行集合、编译器的工作方式，以及用 --sema-root 组织多文件项目和查看中间结果的方法。
section: 入门
order: 2
updated: 2026-12-27
---

本页介绍 Jadeer 仓库里有什么，以及如何把程序拆分成多个文件、用 `--sema-root` 把它们链接进同一个镜像。

## 仓库布局

```text
jadeer/
├── README.md / LICENSE
├── build/selfhost/         自举镜像 stage1.jbc、stage2.jbc、stage3.jbc 与 fixpoint.txt
├── compiler/
│   ├── src/                用 Jadeer 编写的编译器源码
│   │   ├── lexer/ parser/ ast/
│   │   ├── sema/           语义分析与项目加载
│   │   ├── hir/            中间表示、降级与链接
│   │   ├── bytecode/       .jbc 发射
│   │   └── diagnostics/    结构化诊断 JSON
│   └── fixtures/           回归用例（正例、应拒绝的反例与多模块项目）
├── runtime-native/
│   ├── include/            原生运行时公开 C API（jadeer_rt.h）
│   ├── src/                运行时、虚拟机与宿主内建
│   ├── tools/              jadeer、jadeer-vm、jadeer-jbc 的 C 源码
│   └── tests/              原生运行时与工具的测试
├── extensions/            可选的原生扩展（例如 jadeer-godot）与随附的高层库
├── tests/                  诊断文档与项目命令的测试
└── scripts/                构建、自举与验证辅助脚本
```

| 目录 | 内容 |
|---|---|
| `compiler/src` | 编译器本身，全部由 Jadeer 源码写成；按词法、语法、AST、语义、HIR、字节码与诊断分为子目录 |
| `compiler/fixtures` | 编译器的回归用例：既有应当编译通过的正例，也有应被拒绝的反例与多模块项目 |
| `runtime-native` | C11 实现的运行时库与三个命令行工具（统一 `jadeer`、`jadeer-vm`、`jadeer-jbc`） |
| `build/selfhost` | 自举编译器的三个镜像与固定点记录；`stage1.jbc` 可以直接使用 |
| `extensions` | 可选的原生扩展：每个子目录一份 `jadeer-extension.json` 与它的动态库，运行时在启动目录的 `extensions/` 下自动发现（见[扩展与可选库](/docs/extensions/)） |
| `tests` | 结构化诊断文档与项目命令的测试 |
| `scripts` | 构建、自举与验证用的辅助脚本 |

仓库里另外还有 `runtime/`（Rust 实现的源码，当前的 native 工具链与发布产物不依赖它）与 `benchmark/`（跨语言基准，与学习和使用语言本身无关）等目录，都不是运行 Jadeer 所必需的。从源码构建后，`build/Release/` 下会出现 `jadeer.exe`、`jadeer-vm.exe`、`jadeer-jbc.exe` 等产物。

`build/selfhost` 下的三个镜像逐字节一致：`stage1` 编译出 `stage2`，`stage2` 再编译出 `stage3`，而 `stage3` 与 `stage2` 相同。这称为**自举固定点**，说明编译器已经能够稳定地编译自身。详见[自举编译器](/docs/selfhost-compiler/)。

### 最小运行集合（不需要仓库）

如果只是使用 Jadeer，而不是从源码构建，**只需要三个文件**：`jadeer.exe`、`jadeer-vm.exe`、`stage1.jbc`（放同一目录）。不需要 `compiler/src/`、`unicode_scalars.txt` 或整个仓库；`jadeer new` / `jadeer init` 只依赖 `jadeer.exe` 本身。编译与运行时，`jadeer-vm.exe` 会提供 Unicode 标量资源（真实文件存在时优先；否则按算法合成）。用法见[项目命令](/docs/project-commands/)。

## 编译器如何工作

```text
.jde 源文件
   │  jadeer build / check / run（内部由 jadeer-vm 运行 stage1.jbc）
   ▼
词法分析 → 语法分析 → 语义分析 → HIR 降级 → 模块链接 → 字节码发射
   │
   ▼
.jbc 镜像  ──►  jadeer-jbc 检查（或 jadeer check --json 看结构化诊断）
   │
   ▼
jadeer run（内部由 jadeer-vm 执行）／jadeer-vm 直接执行
```

编译器是用 Jadeer 自己写的，因此运行它也就是在运行一个 Jadeer 程序。三个统一命令对应流水线的不同落点：

- `jadeer check` 走完整条流水线直到字节码发射，报告诊断，但不发布 `.jbc`。
- `jadeer build` 走同一条流水线，成功时把镜像原子地发布到 `-o` 指定的路径（缺省为入口旁的 `.jbc`）。
- `jadeer run` 先编译到一个私有临时镜像，成功后从调用者的 cwd 启动程序。

命令、选项与退出码的完整说明见[工具与诊断](/docs/cli-diagnostics/)。

## 用 jadeer new / init 创建项目

单文件的小项目可以一键创建：

```powershell
.\jadeer.exe new demo        # demo\main.jde（自动补齐缺失父目录）
cd demo
..\jadeer.exe run main.jde   # Hello, Jadeer!
```

如果 `jadeer.exe` 位于源码仓库的 `build\Release` 下，把上面的 `.\jadeer.exe` 换成 `.\build\Release\jadeer.exe`（先回到仓库根，再按同样的顺序执行）。

已有目录用 `jadeer init [path]` 补上同一个 `main.jde` 与缺失的 `jadeer.json`（默认当前目录；不创建目录；不覆盖内容不同的 `main.jde` 或已有 `jadeer.json`）。两者生成 `main.jde` 与 `jadeer.json` 两个文件，不生成 `.git`、`.gitignore`、README 或包管理器清单；完整规则、输出、退出码与幂等/冲突行为见[项目命令](/docs/project-commands/)。

## 多文件项目

不指定 `--sema-root` 时为**单文件模式**：编译器只编译入口文件。`from std.fs import read_text` 这样的标准库导入仍然可用，但**本地 `.jde` 模块不会被加载**；如果入口引用了本地导入的函数，实测会在发射阶段以 `EmitError` 失败（例如 `error[emit:EmitError]: call has unsupported keyword/spread/out/default argument in minimal emitter`），`jadeer check` 退出码为 4。

指定 `--sema-root <目录>` 后为**项目模式**：编译器沿入口的 import 图加载项目模块，并把它们链接成一个 `.jbc` 镜像。入口必须位于 root 之下。统一 `jadeer` 会先把入口与 root 规范化成绝对路径；直接驱动编译器时，两者的路径拼写还要能按前缀匹配（见下面的提示）。

下面是一个可运行的五模块示例。把五个文件放进 `hello/`：

```text
hello/
├── app/
│   └── main.jde
└── lib/
    ├── greet.jde
    ├── text.jde
    ├── stats.jde
    └── report.jde
```

```jadeer title="hello/app/main.jde"
from lib.greet import greet
from lib.text import shout as loud
from lib.report import *

func main() -> void:
    print(greet("Jadeer"))
    print(loud("hi"))
    print(banner())
```

```jadeer title="hello/lib/greet.jde"
func greet(name: String) -> String:
    return "你好, " + name
```

```jadeer title="hello/lib/text.jde"
func shout(s: String) -> String:
    return s.to_upper() + "!"
```

```jadeer title="hello/lib/stats.jde"
func total(xs: Array[int]) -> int:
    var n: int = 0
    for x in xs:
        n = n + x
    return n
```

```jadeer title="hello/lib/report.jde"
from ..lib.stats import total
from ..lib.text import shout

func banner() -> String:
    return shout("total " + String(total([1, 2, 3])))
```

在 `hello/` 的上一级目录执行（下面的路径按仓库根、从 `build\Release\jadeer.exe` 开始的写法；如果三个工具文件就在当前目录，把 `.\build\Release\jadeer.exe` 换成 `.\jadeer.exe`）：

```powershell
.\build\Release\jadeer.exe check .\hello\app\main.jde --sema-root .\hello
.\build\Release\jadeer.exe run .\hello\app\main.jde --sema-root .\hello
.\build\Release\jadeer.exe build .\hello\app\main.jde --sema-root .\hello -o .\hello\app\main.jbc
```

前两条的 stdout 分别是 `jadeer: check ok: .\hello\app\main.jde` 与：

```text
你好, Jadeer
HI!
TOTAL 6!
```

`build` 输出 `jadeer: built .\hello\app\main.jbc`。用 `.\build\Release\jadeer-jbc.exe validate .\hello\app\main.jbc` 校验，会打印 `valid .\hello\app\main.jbc`。

要看链接了多少个模块，可以直接驱动编译器并观察 `JBC: wrote` 行（同样在 `hello/` 的上一级目录）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello\app\main.jde --emit-jbc .\hello\app\main_direct.jbc --sema-root .\hello
```

```text
file: .\hello\app\main.jde
chars: 179 tokens: 57 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello\app\main_direct.jbc bytes 1102 modules 5 functions 5 classes 0 enums 0 entry app.main
```

`modules 5` 表示五个模块被链接进同一个镜像，`entry app.main` 是入口模块名。统一 `jadeer check --json` 的结构化文档中，对应的是 `mode` 为 `project`、`module` 为 `app.main`、`semaRoot` 与 `entry` 为绝对路径。

:::warning 项目根里只放项目源码
统一 `jadeer` 在项目模式下会把 `--sema-root` 下**所有** `.jde` 文件都登记为项目模块。实测在根目录多放一个未被任何模块导入、但含 `TypeMismatch` 的 `.jde`，`check app/main.jde --sema-root .` 也会因它退出 4；多放一个导入不存在模块的 `.jde`，编译子进程会以 1 退出，`jadeer` 报 `compiler failed (jadeer-vm exit 1)`（退出码 3）。请把草稿、坏例和其它项目放到 root 之外。
:::

:::note 直接驱动编译器时的路径拼写
统一 `jadeer` 会把入口与 `--sema-root` 规范化成绝对路径，所以 `jadeer check app/main.jde --sema-root .` 可以直接用。直接驱动编译器时两者按字符串前缀比较：在项目根下，`app/main.jde --sema-root .` 会报 `JBC: skipped: entry file is not under --sema-root: app/main.jde`；写成 `.\app\main.jde --sema-root .` 或两边都用绝对路径则成功。示例里直接驱动编译器的命令因此都使用带 `.\` 的相对拼写。
:::

## 导入的写法

示例项目用到了四种导入形式：

| 写法 | 含义 |
|---|---|
| `from lib.greet import greet` | 从 `lib/greet.jde` 导入 `greet`（在 `app/main.jde` 中使用） |
| `from lib.text import shout as loud` | 导入并起别名；之后用 `loud(...)` 调用 |
| `from lib.report import *` | 导入模块导出的全部名称（示例里是 `banner`） |
| `from ..lib.stats import total` | 相对导入；在 `lib/report.jde` 中，`..` 先回到项目根，再指向完整模块路径 `lib.stats` |

模块路径以 `.` 分隔，并与目录结构一一对应：`lib/stats.jde` 对应模块 `lib.stats`，`app/main.jde` 对应 `app.main`。标准库仍然用显式的 `from std.fs import read_text` 这样的写法；`from std.fs import *` 的通配符形式会被拒绝（`UnresolvedImportName`，实测消息为 `wildcard import from standard module 'std.fs' is not supported`）。

:::warning 循环导入
两个模块互相导入会产生 `ImportCycle` 诊断（`phase="sema"`，带 `file`、不带 `span`），`jadeer check` 退出 4，镜像不会被写出。请把共用的定义放到一个被双方导入的第三个模块中。
:::

:::note 缺失模块与缺失名字不同
- 模块存在但没有导出所导入的名字：报 `UnresolvedImportName`，退出 4。实测 `from lib.greet import nope` 的消息是 `module 'lib.greet' does not export 'nope'`，`file` 与 `span` 都指向被导入的名字。
- 被导入的模块文件根本不存在：当前不会形成 schema 诊断。直接驱动编译器时 stderr 是 `Uncaught HostNotFound: fs.read_text: not-found`（`at sema.project::ProjectSema.parse_module:0`），VM 退出码为 1；统一 `jadeer` 只打印 `jadeer: error: compiler failed (jadeer-vm exit 1)` 并退出 3。请先确认模块路径拼写与文件位置。
:::

## 项目清单 jadeer.json

项目模式除了用 `--sema-root` 指定，还可以在项目根放一个 `jadeer.json`：

```json
{
  "semaRoot": "."
}
```

没有给 `--sema-root` 时，`jadeer build` / `check` / `run` 从入口文件所在目录逐级向上查找最近的 `jadeer.json`，用它的 `semaRoot`（相对清单所在目录）作为源码根；省略 `semaRoot` 时清单所在的目录就是源码根。显式的 `--sema-root` 优先于清单；清单无法解析或 `semaRoot` 不是非空字符串时以退出码 3 失败。`jadeer new` / `init` 会自动生成这份 `{ "semaRoot": "." }` 模板；`init` 只补写缺失的清单，不覆盖已有配置。它当前只记录源码根，不是包清单。

```text
myapp\
  jadeer.json
  app\main.jde
  lib\text.jde
```

```powershell
jadeer run .\app\main.jde       # 自动发现 jadeer.json，以 myapp 为源码根
```

这让“把第三方库的源码复制到项目根下”的做法不需要每次都写 `--sema-root`，例如[扩展与可选库](/docs/extensions/)里介绍的库。

## 查看编译器的中间结果

编译器可以把各个阶段的结果打印出来，便于调试。直接经 `jadeer-vm` 运行 stage1 时，把编译器选项放在 `--` 之后，并带齐 VM 的 `--entry` 与 `--max-*` 参数：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --parse
```

输出（假设当前目录的 `hello.jde` 是[快速开始](/docs/getting-started/)里的两行程序）：

```text
file: .\hello.jde
chars: 49 tokens: 16 errors: 0
comments: 0
AST: imports 0 decls 1 parse_errors 0
```

| 选项 | 输出 |
|---|---|
| `--parse` | 词法统计、`AST: imports … decls … parse_errors …` 摘要与语法错误 |
| `--sema` | `SEMA: diagnostics N` 与语义诊断 |
| `--hir` | Sema 之后的 HIR 摘要与转储（项目模式下是各模块的 HIR） |
| `--dump` | 完整的 AST 文本 |
| `--dump-view <文件>` | 把交互式 AST HTML 写到该文件，并打印 `AST view written: <文件>` 与 AST 摘要 |
| `--values` / `--no-eof` | 仅在词法查看模式（没有 `--parse`/`--sema`/`--emit-jbc` 等）生效：`--values` 增加 token 的 `value` 列，`--no-eof` 隐藏末尾的 `Eof` 行 |

运行 `... -- --help` 可以查看编译器的全部选项（包括 `--diagnostics-json` 只在同时给出 `--emit-jbc` 时才生效等说明）。这些阶段输出是给人看的文本，不是稳定的 JSON；脚本请用 `jadeer check --json`。直接驱动编译器不必把 cwd 设在仓库根：`jadeer-vm.exe` 会按[项目命令](/docs/project-commands/)中的规则合成或读取 Unicode 表；日常编译、检查与运行仍推荐统一 `jadeer` 命令。

## 下一步

- 跟着[教程 1：词频统计](/docs/tutorial-wordcount/)完成第一个完整程序，再用本页的多文件写法把它拆成几个模块。
- 需要多文件项目、标准库与完整工具链时，继续[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。
- 命令、选项、退出码与全部诊断码的速查见[工具与诊断](/docs/cli-diagnostics/)；创建项目的细节见[项目命令](/docs/project-commands/)。
