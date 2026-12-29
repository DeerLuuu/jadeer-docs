---
title: 快速开始
description: 构建 Jadeer 原生工具链，编译并运行第一个程序，然后了解统一 jadeer 命令、诊断与镜像检查的基本用法。
section: 入门
order: 1
updated: 2026-12-27
---

本页带你从零开始：准备工具链、编译并运行第一个 Jadeer 程序，再学会用统一 `jadeer` 命令和底层工具检查结果。除特别说明外，命令都在 Jadeer 仓库根目录的 PowerShell 中执行。

## 最快路径：三个文件，不需要构建

如果手头已经有 **`jadeer.exe`、`jadeer-vm.exe`、`stage1.jbc`**，把它们放在同一目录即可。运行不需要克隆仓库，也不需要 `compiler/src/`、Rust 或 Node.js：Unicode 标量资源由 `jadeer-vm.exe` 提供（真实文件存在时优先读取，否则按算法合成），详见[项目命令 new / init](/docs/project-commands/#只需三个文件)。

```powershell
.\jadeer.exe new demo
cd demo
..\jadeer.exe run main.jde
```

最后一条命令输出 `Hello, Jadeer!`。`jadeer new <path>` 创建新目录并写入固定的 `main.jde` 模板与 `jadeer.json` 默认清单（`name` 取目标目录名）：目标是新目录或已存在的空目录，缺失的父目录会自动创建；不覆盖已有文件，不生成 git 仓库，不联网。`jadeer init [path]` 在已有目录中补上同一个 `main.jde` 与缺失的 `jadeer.json`：默认当前目录，绝不创建目录；已有 `main.jde` 只有与模板逐字节相同时才幂等成功，已有 `jadeer.json` 不会被覆盖。完整规则见[项目命令 new / init](/docs/project-commands/)。

:::tip 在 VS Code 里写 Jadeer
仓库根的 VS Code 扩展（0.11.0）默认启用**最小 LSP**：补全、hover、单文件跳转、文档符号、折叠与来自统一 native `jadeer` 的诊断，无需 `npm install`。安装、设置（`jadeer.lsp.*`，复用 `jadeer.toolkit.cliPath`）与已知限制见 [VS Code 工具包与最小 LSP](/docs/vscode-lsp/)。这不影响纯 native 运行链路：编译器、VM、固定点均未改变。
:::

## 环境要求

| 项目 | 要求 |
|---|---|
| 操作系统 | Windows x64 |
| 编译器 | Visual Studio 2022，安装“使用 C++ 的桌面开发”工作负载并包含 CMake 组件 |
| 构建工具 | CMake 3.20 或更新 |
| 终端 | PowerShell |

:::note cmake 不在 PATH 时
Visual Studio 的 CMake 组件位于其安装目录下的 `Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin`。可以在“Developer PowerShell for VS 2022”中执行下面的命令，或把该目录加入 `PATH`。
:::

:::note 其他平台
本页的命令和验证环境是 Windows x64。CMake 工程包含非 MSVC 分支，但其它平台没有在本文档中验证。
:::

## 获取源码

:::tip 不想构建？三个文件就够了
运行 Jadeer 只需要 `jadeer.exe`、`jadeer-vm.exe` 和 `stage1.jbc` 放在同一目录，不需要克隆仓库，也不需要 Visual Studio。详见[项目命令 new / init](/docs/project-commands/#只需三个文件)。下面是从源码构建工具链的步骤。
:::

```powershell
git clone https://github.com/DeerLuuu/jadeer.git
cd jadeer
```

仓库自带一份已经构建好的编译器镜像 `build/selfhost/stage1.jbc`。它由原生虚拟机直接执行，不需要先用别的编译器重新生成；原生工具构建完成后，统一 `jadeer` 会从可执行文件附近自动找到它。

## 构建工具链

在仓库根目录执行：

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer jadeer-vm jadeer-jbc
```

构建完成后会得到三个可执行文件：

| 工具 | 作用 |
|---|---|
| `build\Release\jadeer.exe` | 统一命令：`new` / `init` / `build` / `run` / `check`，自动定位工具链并给出明确退出码与诊断 |
| `build\Release\jadeer-vm.exe` | 运行 `.jbc` 镜像（也是 `jadeer` 的底层执行器） |
| `build\Release\jadeer-jbc.exe` | 检查 `.jbc` 镜像（不执行） |

:::tip 使用 Ninja
如果使用“x64 Native Tools Command Prompt for VS 2022”，也可以改用 Ninja，产物会直接位于 `build\`：

```powershell
cmake -S runtime-native -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --target jadeer jadeer-vm jadeer-jbc
```
:::

## 第一个程序

新建文件 `hello.jde`：

```jadeer title="hello.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

Jadeer 使用缩进划分代码块，用 `#` 书写注释。程序从 `main` 函数开始执行。

## 编译并运行（推荐：统一 `jadeer`）

`jadeer` 会按可执行文件所在位置自动找到 `stage1.jbc` 与 `jadeer-vm`，因此可以在任意当前目录使用，也不需要源码根；Unicode 标量资源由 `jadeer-vm.exe` 提供（见下方“关于工作目录”及[项目命令 new / init](/docs/project-commands/#unicode-标量资源与源码根)）。

```powershell
.\build\Release\jadeer.exe run .\hello.jde
```

输出：

```text
Hello, Jadeer!
```

编译为镜像并检查：

```powershell
.\build\Release\jadeer.exe build .\hello.jde                  # 默认写出 hello.jbc
New-Item -ItemType Directory -Path .\out -Force | Out-Null   # 后面的 out 输出目录
.\build\Release\jadeer.exe build .\hello.jde -o .\out\hello.jbc
.\build\Release\jadeer.exe check .\hello.jde                  # 只检查，不写 .jbc
.\build\Release\jadeer.exe check .\hello.jde --json           # 结构化诊断文档到 stdout
.\build\Release\jadeer.exe build .\hello.jde -o .\out\hello.jbc --diagnostics-json .\out\diag.json
```

成功时，`build` 打印 `jadeer: built .\hello.jbc`（`-o` 时会回显输出路径），`check` 打印 `jadeer: check ok: .\hello.jde`。

- `run` 先编译到私有临时镜像再执行；stdout/stderr 只包含程序自己的输出。
- `check` 会跑到字节码发射阶段（能发现 emitter 错误），但从不发布 `.jbc`。
- 编译失败时退出码为 **4**，`.jbc` 目标不会被创建或修改（已有旧文件保持原样）；成功时目标才被原子替换。
- `check --json` 与 `--diagnostics-json <路径>` 产出 **schemaVersion 1** 的紧凑 JSON 文档：`ok`、`summary`、`diagnostics[]`（`severity`/`phase`/`code`/`message`/`module` 与可选的 `file`/`span`）等；成功时是合法的空诊断文档。完整字段说明见[工具与诊断](/docs/cli-diagnostics/#结构化诊断-jsonschemaversion-1)。`--diagnostics-json` 只适用于 `build` / `check` / `run`，`new` / `init` 不接受它。
- 多模块项目要加 `--sema-root <项目根>`，入口必须位于该目录下：`jadeer run .\hello\app\main.jde --sema-root .\hello`。示例项目与导入规则见[项目结构](/docs/project-structure/)。
- `JADEER_STAGE1` / `JADEER_VM` 可覆盖工具链定位（显式覆盖无效即退出 3，不回退）。`JADEER_SOURCE_ROOT` 是旧布局的可选覆盖：显式设置但目录中没有可读的 `compiler/src/lexer/unicode_scalars.txt` 时仍退出 3；未设置时不需要源码根。
- 项目创建：`jadeer new <path>` / `jadeer init [path]` 生成固定的 `main.jde` 与 `jadeer.json` 默认清单，不生成 git 仓库或依赖清单；它们只接受 `-h` / `--help` 这类帮助选项，详见[项目命令 new / init](/docs/project-commands/)。

### 底层等效命令（`jadeer-vm` + `stage1.jbc`）

`jadeer` 内部就是这样调用编译器的；你也可以手动执行：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc --diagnostics-json .\diag.json
```

编译器输出：

```text
file: .\hello.jde
chars: 49 tokens: 16 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 187 functions 1 classes 0
```

最后一行 `JBC: wrote` 表示镜像已成功写出。`chars`、`tokens` 和镜像里的 `bytes` 等数字随源程序、路径写法和编译器版本而变，这里只用于说明输出格式。

:::warning 直接经 jadeer-vm 运行编译器时，编译失败退出码仍为 0
编译器是一个普通的 Jadeer 程序：编译失败时它只是不写出 `.jbc`，然后正常返回，所以 VM 退出码仍是 0。直接调用时，请让 `--diagnostics-json <路径>` 与 `--emit-jbc` 一起使用，再读取文档的 `ok` 字段；或者检查 stdout 中是否出现 `JBC: wrote`。**推荐用统一 `jadeer build/check/run`**：成功 0、编译失败 4、用法 2、环境/工具链/输入 3、运行期 1/5。
:::

## 运行镜像

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

输出 `Hello, Jadeer!`。也可以直接用统一命令 `.\build\Release\jadeer.exe run .\hello.jde`，它会先编译再运行。

## 这条底层编译命令的各个部分

```text
jadeer-vm  <stage1.jbc>  [VM 选项]  --  <源文件>  [编译器选项]
```

虚拟机的选项放在 `--` **之前**，编译器的选项放在 `--` **之后**。

| 选项 | 说明 |
|---|---|
| `--entry main` | 指定入口函数，默认即 `main` |
| `--max-steps unlimited` | 解除步数限制（默认 10,000,000） |
| `--max-depth unlimited` | 解除调用深度限制（默认 256） |
| `--max-stack-slots unlimited` | 解除栈槽限制（默认 1,048,576） |
| `--emit-jbc <文件>` | 写出 `.jbc` 镜像（失败时不写） |
| `--diagnostics-json <路径>` | 写出 schemaVersion 1 的诊断 JSON 文档（仅与 `--emit-jbc` 组合生效） |

编译器的资源消耗高于普通小程序，所以文档里的底层示例统一带 `--max-* unlimited`，避免在较大的项目或输入上撞到默认限制；小型 hello 程序可以不带这些选项，运行自己编译出来的小程序时也可以省略。统一 `jadeer` 会自动带上这些 `unlimited` 参数。

:::note 关于工作目录
直接用 `jadeer-vm` 运行 stage1 不要求仓库根目录。Unicode 标量资源由 `jadeer-vm.exe` 提供：真实文件 `compiler/src/lexer/unicode_scalars.txt` 存在时优先读取它，不存在时按 Unicode 标量范围即时合成。统一 `jadeer` 也使用同一机制。详见[项目命令 new / init](/docs/project-commands/#unicode-标量资源与源码根)。
:::

## 检查镜像

`jadeer-jbc` 是一个只读工具，它只检查镜像、从不执行代码。

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc    # 输出 valid .\hello.jbc
.\build\Release\jadeer-jbc.exe info .\hello.jbc        # 查看大小、格式与统计
.\build\Release\jadeer-jbc.exe dump .\hello.jbc        # 反汇编常量池与函数
```

对刚编译出的 `hello.jbc` 执行 `info`，输出为：

```text
image: .\hello.jbc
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

字段中的大小、pool 记录数和各类计数会随编译器版本与源程序变化，只用于说明输出格式。对 `stage1.jbc` 这类较大的镜像执行 `info` 时，后面还会列出所有函数、类与全局的逐项清单；`dump` 的输出还要长，按需截取即可。

## 退出码

统一 `jadeer`：

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | `run`：程序以未捕获异常结束（包括语言异常和宿主异常；VM 退出码 1 原样传播） |
| 2 | 用法/参数错误 |
| 3 | 环境/工具链/输入/内部 I/O 错误（含工具链缺失或无效、入口缺失、写盘失败、编译器未产出合法诊断文档等） |
| 4 | 编译失败（合法诊断文档 `ok=false`） |
| 5 | `run`：运行期失败（VM 退出 3/4/5 等） |

`jadeer-vm` 自身的退出码（直接运行 `.jbc` 时）：

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败（文件不存在、镜像无效、缺少内建函数） |
| 4 | 入口解析失败（入口函数不存在，或入口带参数） |
| 5 | 运行时错误（栈溢出、步数耗尽、除零、越界等） |

:::note 两套数字含义不同
`jadeer-vm` 退出 4 表示入口解析失败，而统一 `jadeer run` 的退出 4 表示**编译失败**；VM 的 3/4/5 在 `jadeer run` 中统一映射为 5（未捕获异常 1 原样传播）。`jadeer` 的 3 表示工具链/输入/内部错误。脚本判断请以所用命令的退出码表为准。
:::

## 下一步

现在你已经能编译并运行程序。建议按顺序完成七篇项目驱动教程（六篇主线加一篇异步进阶），它们围绕同一个逐步长大的文本分析工具展开：

1. [教程 1：词频统计](/docs/tutorial-wordcount/)——从 `jadeer new` 和第一个程序开始，读文件、切词，用 `Array` 与 `Dictionary` 统计词频并支持阈值。
2. [教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)——系统练习标量、运算符、控制流与容器，并掌握可空类型和流敏感收窄。
3. [教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)——学默认参数、关键字实参、`*args`/`**kwargs`、`out` 与实参展开，以及 `Callable`、lambda 与闭包。
4. [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)——学类、继承、枚举、泛型、抽象类、trait/接口、异常处理与 `with`，把报告器对象化。
5. [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)——学 `match`/`case` 的模式、守卫与穷尽性，以及 `signal` 的声明、连接与同步发射，完成事件驱动的分析器。
6. [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)——学多文件项目与导入、完整工具链、诊断 JSON、退出码与标准库，完成多文件的 `wordlab`。

想按主题查阅：

- [基础语法](/docs/syntax-basics/)：缩进、变量、运算符、控制流与函数。
- [类型与容器](/docs/types-collections/)：`Array`、`Dictionary`、`Set`、`Tuple` 与 `Range`。
- [项目结构](/docs/project-structure/)：多文件项目与模块导入。
- [项目命令 new / init](/docs/project-commands/)：`jadeer new` / `jadeer init`、三个文件的最小运行集合与 Unicode 资源。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、诊断 JSON 与 `jadeer-vm`/`jadeer-jbc` 的完整参考。
