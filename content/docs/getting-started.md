---
title: 快速开始
description: 构建 Jadeer 原生工具链，编译并运行第一个程序，然后了解统一 jadeer 命令、诊断与镜像检查的基本用法。
section: 入门
order: 1
updated: 2026-12-23
---

本页带你从零开始：构建工具链、编译第一个 Jadeer 程序、运行它，并学会检查生成的字节码镜像。整个过程只需要一个 C++ 编译器，大约需要 10 分钟。

## 最快路径：三个文件，不需要构建

如果拿到的是发布产物，把 **`jadeer.exe`、`jadeer-vm.exe`、`stage1.jbc`** 放在同一目录即可。不需要克隆仓库、`compiler/src/`、`unicode_scalars.txt`、Rust 或 Node——Unicode 标量资源由 `jadeer-vm.exe` 内置（真实文件存在时优先；详见[项目命令](/docs/project-commands/)）。

```powershell
.\jadeer.exe new demo
cd demo
..\jadeer.exe run main.jde
```

输出 `Hello, Jadeer!`。`jadeer new <path>` 创建新目录并写入 90 字节的 `main.jde`（目标可不存在或为已存在空目录；自动补齐缺失父目录；不覆盖、不生成 git/清单、不联网）；`jadeer init [path]` 在已有目录补上同一个 `main.jde`（默认当前目录；绝不创建目录；已有 `main.jde` 仅在字节完全等于模板时幂等成功）。完整规则见[项目命令](/docs/project-commands/)。以下内容是从源码构建与更完整的命令参考。

## 环境要求

| 项目 | 要求 |
|---|---|
| 操作系统 | Windows x64 |
| 编译器 | Visual Studio 2022（安装"使用 C++ 的桌面开发"工作负载） |
| 构建工具 | CMake（Visual Studio 已内置） |
| 终端 | PowerShell |

:::note 其他平台
CMake 工程包含非 MSVC 分支，但目前只在 Windows x64 上系统验证过。
:::

## 获取源码

:::tip 不想构建？三个文件就够了
运行 Jadeer 只需要 `jadeer.exe`、`jadeer-vm.exe` 和 `stage1.jbc` 放在同一目录，不需要克隆仓库，也不需要 Visual Studio。详见[项目命令 new / init](/docs/project-commands/#只需三个文件)。下面是从源码构建工具链的步骤。
:::

```powershell
git clone https://github.com/DeerLuuu/jadeer.git
cd jadeer
```

仓库自带一份已经编译好的 Jadeer 编译器镜像 `build/selfhost/stage1.jbc`（固定点镜像，1,378,183 字节；2026-12-25 signal 系统批次）。你不需要先有别的工具就能运行它——它由原生虚拟机直接执行。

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
如果使用 "x64 Native Tools Command Prompt for VS 2022"，也可以改用 Ninja，产物会直接位于 `build\`：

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

`jadeer` 按可执行文件所在位置自动找到 `stage1.jbc` 与 `jadeer-vm`；Unicode 标量资源由 `jadeer-vm.exe` 内置（真实 `compiler/src/lexer/unicode_scalars.txt` 存在时优先，否则按算法合成），因此**可以在任意 cwd 使用，也不需要源码根**：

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
.\build\Release\jadeer.exe build .\hello.jde -o .\out\hello.jbc
.\build\Release\jadeer.exe check .\hello.jde                  # 只检查，不写 .jbc
.\build\Release\jadeer.exe check .\hello.jde --json           # 结构化诊断文档到 stdout
.\build\Release\jadeer.exe build .\hello.jde -o .\out\hello.jbc --diagnostics-json .\out\diag.json
```

- `run` 先编译到私有临时镜像再执行；stdout/stderr 只包含程序自己的输出。
- `check` 会跑到字节码发射阶段（能发现 emitter 错误），但从不发布 `.jbc`。
- 编译失败时退出码为 **4**，`.jbc` 目标不会被创建或修改（已有旧文件保持原样）；成功时目标才被原子替换。
- `check --json` 与 `--diagnostics-json <路径>` 产出 **schemaVersion 1** 的紧凑 JSON 文档：`ok`、`summary`、`diagnostics[]`（`severity`/`phase`/`code`/`message`/`module` 与可选的 `file`/`span`）等；成功时是合法的空诊断文档。完整字段说明见[工具与诊断](/docs/cli-diagnostics/#结构化诊断-jsonschemaversion-1)。
- 多模块项目加 `--sema-root <目录>`（入口必须位于该目录下）：`jadeer run .\app\main.jde --sema-root .\app`。
- `JADEER_STAGE1` / `JADEER_VM` 可覆盖工具链定位（显式覆盖无效即退出 3，不回退）。`JADEER_SOURCE_ROOT` 是可选的旧布局覆盖：显式设置且无效仍退出 3；未设置时不会因为没有源码根而失败。
- 项目创建：`jadeer new <path>` / `jadeer init [path]` 只生成 90 字节的 `main.jde`（无 `.git`、无清单、不覆盖、不联网），只接受 `-h`/`--help`；详见[项目命令](/docs/project-commands/)。

### 底层等效命令（`jadeer-vm` + `stage1.jbc`）

`jadeer` 内部就是这样调用编译器的；你也可以手动执行：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc --diagnostics-json .\diag.json
```

编译器输出：

```text
file: .\hello.jde
chars: 164 tokens: 54 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 459 functions 2 classes 0
```

最后一行 `JBC: wrote` 表示镜像已成功写出。

:::warning 直接经 `jadeer-vm` 运行编译器时，编译失败退出码仍为 0
编译器是一个普通 Jadeer 程序：编译失败时它只是不写出 `.jbc` 而正常返回，所以 VM 退出码仍是 0。直接调用时请用 `--diagnostics-json <路径>` 读取文档的 `ok` 字段，或检查是否出现 `JBC: wrote`。**推荐用统一 `jadeer build/check/run`**：成功 0、编译失败 4、用法 2、环境/工具链/输入 3、运行期 1/5。
:::

## 运行镜像

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

输出 `Hello, Jadeer!`。或者用统一命令 `.\build\Release\jadeer.exe run .\hello.jde`。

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

编译器本身是一个较大的程序，运行它时需要解除默认限制。运行你自己编译出的小程序时可以省略这些选项。统一 `jadeer` 会自动带上 `unlimited` 参数。

:::note 关于工作目录
自 2026-12-23 起，直接用 `jadeer-vm` 运行 stage1 **不再要求仓库根目录**：当真实文件 `compiler/src/lexer/unicode_scalars.txt` 不存在时，`jadeer-vm.exe` 会按算法合成 Unicode 标量表（4,382,592 字节）并返回给编译器的 `read_text`；真实文件存在时优先读取它。详见[项目命令 new / init](/docs/project-commands/#unicode-标量资源c-方案)。
:::

## 检查镜像

`jadeer-jbc` 是一个只读工具，它只检查镜像、从不执行代码。

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc    # 输出 valid
.\build\Release\jadeer-jbc.exe info .\hello.jbc        # 查看大小、格式与统计
.\build\Release\jadeer-jbc.exe dump .\hello.jbc        # 反汇编常量池与函数
```

对当前固定点镜像执行 `info`：

```text
image: .\build\selfhost\stage1.jbc
size: 1235294 bytes
format: JADEERBC v2
flags: checksum
checksum: present
pool: 19392 records
root: #19391 module "main"
module: "main" functions=892 globals=5
```

## 退出码

统一 `jadeer`：

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | `run`：程序未捕获异常（VM 退出码 1） |
| 2 | 用法/参数错误 |
| 3 | 环境/工具链/输入/内部 I/O 错误（含工具链缺失、入口缺失、编译器未产出合法诊断文档） |
| 4 | 编译失败（合法诊断文档 `ok=false`） |
| 5 | `run`：运行期失败（VM 退出 3/4/5 等） |

`jadeer-vm` 自身的退出码（直接运行 `.jbc` 时）：

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败（文件不存在、镜像无效、缺少内建函数） |
| 4 | 入口函数不存在，或带参数 |
| 5 | 运行时错误（栈溢出、步数耗尽、除零、越界等） |

:::note 两套数字含义不同
`jadeer-vm` 退出 4 表示入口解析失败，而统一 `jadeer run` 的退出 4 表示**编译失败**；VM 的 3/4/5 在 `jadeer run` 中统一映射为 5（未捕获异常 1 原样传播）。`jadeer` 的 3 表示工具链/输入/内部错误。脚本判断请以所用命令的退出码表为准。
:::

## 下一步

- [基础语法](/docs/syntax-basics/)：缩进、变量、运算符与控制流。
- [类型与容器](/docs/types-collections/)：`Array`、`Dictionary`、`Set` 与 `Tuple`。
- [类与继承](/docs/classes/)：字段、构造器与动态分派。
- [泛型与抽象类型](/docs/generics-abstractions/)：泛型、抽象类、trait 混入与接口。
- [项目结构](/docs/project-structure/)：多文件项目与模块导入。
- [项目命令](/docs/project-commands/)：`jadeer new` / `jadeer init`、三个文件的最小运行集合与内置 Unicode 资源。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、诊断 JSON 与 `jadeer-vm`/`jadeer-jbc` 的完整参考。
