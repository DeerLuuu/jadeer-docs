---
title: 项目命令 new / init
description: 用 jadeer new 创建新项目、用 jadeer init 初始化已有目录：行为、生成的文件、输出、退出码，以及三个文件的最小运行集合。
section: 工程与参考
order: 5
updated: 2026-12-29
---

统一命令 `jadeer` 提供两个轻量的项目创建命令：`jadeer new <path>` 与 `jadeer init [path]`。它们生成固定的 `main.jde` 与 `jadeer.json` 模板，不引入依赖管理或版本控制。想先上手写程序，可以从[教程 1：词频统计](/docs/tutorial-wordcount/)开始；多文件项目与工具链见[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。

## 只需三个文件

运行 Jadeer 不需要克隆整个仓库。最小运行集合是：

| 文件 | 作用 |
|---|---|
| `jadeer.exe` | 统一命令：`new` / `init` / `build` / `run` / `check` |
| `jadeer-vm.exe` | 运行 `.jbc` 镜像（也是 `jadeer` 的底层执行器）；在真实 Unicode 标量表缺失时按算法合成 |
| `stage1.jbc` | 自举编译器镜像（仓库中位于 `build/selfhost/`） |

把这三个文件放在同一目录即可，**不需要** `compiler/src/`、`unicode_scalars.txt`、Rust 或 Node。`jadeer.exe` 会按自身所在位置寻找同目录的 `jadeer-vm.exe` 与 `stage1.jbc`，因此在任意工作目录下都可以：

```powershell
.\jadeer.exe new demo
cd demo
..\jadeer.exe run main.jde
```

输出 `Hello, Jadeer!`。也可以不经过统一命令，直接用 VM 运行编译器镜像（不再要求仓库根目录）：

```powershell
.\jadeer-vm.exe .\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\uni.jde --emit-jbc .\uni.jbc --diagnostics-json .\uni.json
```

### Unicode 标量资源与源码根

编译器的字符串转义（`\xHH` / `\uHHHH` / `\UHHHHHHHH`）需要“码点 → 字符”的 Unicode 标量表。`jadeer-vm.exe` 在 `std.fs.read_text` 读取**精确路径** `compiler/src/lexer/unicode_scalars.txt` 时，若真实文件不存在（not found），会按 Unicode 标量范围（U+0000–U+D7FF、U+E000–U+10FFFF，跳过代理项）即时合成 UTF-8 表；真实文件存在时**优先读取真实文件**，其它读取错误（权限、目录、非法 UTF-8 等）照旧报错。只有 `std.fs.read_text` 的这个精确路径有回退，`std.fs.read_bytes`、`write_text`、`write_bytes` 等其它 API 没有。`std.fs` 的 `exists`、`is_dir`、`is_file`、`list_dir`、`mkdir`、`remove`、`rename` 等函数仍可正常从用户代码导入。

- `jadeer.exe` 不要求源码根：若 `JADEER_SOURCE_ROOT` 未设置（或为空），也没有在可执行文件祖先目录中找到含可读表的旧源码根，编译器子进程就以调用方 cwd 运行，Unicode 表由 `jadeer-vm.exe` 合成。
- 若 `JADEER_SOURCE_ROOT` 显式有效，或在可执行文件祖先目录中找到旧源码根，则编译器 cwd 设为该根，并优先读其中的真实表。`JADEER_SOURCE_ROOT` 显式设置但无效时仍以退出码 3 失败。
- `jadeer-vm.exe` 可在任意 cwd 直接运行 stage1，编译含 `\x` / `\u` / `\U` 转义的源码不需要 `compiler/src`。

## `jadeer new <path>`

`<path>` 是必选的位置参数：

```powershell
.\jadeer.exe new .\my-app
.\jadeer.exe new ".\中文 项目\子目录"   # 自动补齐缺失父目录；支持空格与 Unicode
```

| 目标目录的状态 | 行为 |
|---|---|
| 不存在 | 创建目标及缺失的父目录，写入 `main.jde` 与 `jadeer.json` |
| 已存在且为空 | 接受，写入 `main.jde` 与 `jadeer.json` |
| 已存在且非空（含隐藏文件、`.git`、空子目录） | 拒绝：退出码 3，`project directory is not empty: <路径>`；不修改任何内容 |
| 已存在但不是目录 | 拒绝：退出码 3，`project path exists and is not a directory: <路径>`；不修改 |
| 是文件系统根（如 `C:\`） | 拒绝：退出码 3，`refusing to initialize a filesystem root: <路径>` |

- 没有 `--force`、`--name`、`--template`、`--quiet`、`--no-git` 等选项；只支持 `-h` / `--help`。以 `-` 开头的路径需写成 `.\-name` 这类不会被当作选项的形式；直接写 `-name` 会被当作未知选项并以退出码 2 拒绝。
- 不自动 `git init`，不生成 `.git`、`.gitignore`、README、LICENSE 或包管理器清单；写入 `main.jde` 与 `jadeer.json` 两个文件。
- 成功时 stdout 是固定 5 行：`jadeer: created project: <path>`、空行、`Next steps:`、`  cd "<path>"`、`  jadeer run main.jde`。`<path>` 原样回显调用者给的文本。用 `demo` 实测：

```text
jadeer: created project: demo

Next steps:
  cd "demo"
  jadeer run main.jde
```

- 对已有项目的目录再次 `new` 会因目录非空而退出 3，绝不覆盖已有文件。

## `jadeer init [path]`

`<path>` 可省略，默认当前目录（显示为 `.`）；给出时必须**已经存在**：

```powershell
cd .\existing-dir
..\jadeer.exe init          # 默认当前目录
..\jadeer.exe init .\other  # 或指定已有目录
```

| `main.jde` 的状态 | 行为 |
|---|---|
| 不存在 | 写入 `main.jde` 模板（以及缺失的 `jadeer.json`），退出码 0；成功块的首行是 `jadeer: initialized project: <path>` |
| 已存在且字节**完全等于**模板 | `main.jde` 保持不动；若 `jadeer.json` 不存在则补写模板，已存在则保持不动。退出码 0；stdout 单行 `jadeer: project already initialized: <path>` |
| 已存在但内容不同（包括被编辑器改成 CRLF、加了 BOM 或多了空行） | 拒绝：退出码 3，`main.jde already exists with different content: <path>\main.jde`；不改动 |
| 无法读取（例如 `main.jde` 是目录） | 拒绝：退出码 3，`cannot read main.jde: <path>\main.jde: <系统给出的原因>` |

- `init` **绝不创建目录**：目标不存在时退出 3，消息为 `project directory not found: <path>`；目标存在但不是目录时退出 3，消息为 `project path is not a directory: <path>`。目标是文件系统根时拒绝（与 `new` 相同的 `refusing to initialize a filesystem root: <path>`）。
- `init` 允许目录中已有任意其它文件/子目录（`.git`、README 等一律保持原样）。它只可能新建 `main.jde` 或缺失的 `jadeer.json`；已存在的 `jadeer.json`（包括自定义配置）绝不会被覆盖。
- 重复执行是安全的：`main.jde` 与 `jadeer.json` 都已存在且 `main.jde` 未被改动时成功且不写盘；`main.jde` 被改动后报告冲突，绝不覆盖；缺失的 `jadeer.json` 会被补写。
- 首次初始化成功块与 `new` 格式相同，只是首行动词不同。在空目录执行 `jadeer init`（默认当前目录）实测：

```text
jadeer: initialized project: .

Next steps:
  cd "."
  jadeer run main.jde
```

紧接着再执行一次，输出为：

```text
jadeer: project already initialized: .
```

## 生成的文件与模板

`new` 与 `init` 生成 90 字节的 `main.jde`（UTF-8 无 BOM、LF 换行、4 空格缩进、末尾恰一个 LF）：

```jadeer title="main.jde"
# Jadeer project created by jadeer new.

func main() -> void:
    print("Hello, Jadeer!")
```

并生成完整的默认项目清单 `jadeer.json`；其中 `name` 取目标目录名：

```json title="jadeer.json"
{
  "name": "<目标目录名>",
  "description": "",
  "semaRoot": ".",
  "entry": "main.jde",
  "build": {
    "outDir": "build",
    "artifactName": "main.jbc"
  },
  "run": {
    "maxSteps": "unlimited"
  }
}
```

- `init` 写入的 `main.jde` 模板与 `new` 完全相同（第一行注释仍是 `created by jadeer new.`）；`jadeer.json` 的 `name` 同样取目标目录名。已有 `jadeer.json` 不会被覆盖。
- `jadeer.json` 让项目进入项目模式；默认配置下 `jadeer run` / `jadeer check` 可以省略入口参数，`jadeer build` 默认输出到 `build/main.jbc`（目录自动创建）。
- `$schema` 默认不写入（当前没有发布的 JSON Schema URL）；需要编辑器提示时可手加。
- 当前支持的项目清单字段：`$schema`、`name`、`description`、`semaRoot`、`entry`、`build.outDir`、`build.artifactName`、`run.maxSteps`；未知字段会被忽略。字段类型、优先级与默认值见[项目结构：项目清单](/docs/project-structure/#项目清单-jadeerjson)。
- 在项目目录内 `jadeer check main.jde` → 退出码 0，stdout `jadeer: check ok: main.jde`；`jadeer run main.jde` → 退出码 0，stdout 精确为 `Hello, Jadeer!` 加一个换行，stderr 为空。
- 模板不导入任何模块，只用到最基本的函数声明与 `print`，可以直接编译运行。

## 退出码与错误输出

| 情形 | 退出码 | stdout | stderr |
|---|---:|---|---|
| `new` 成功 | 0 | 5 行成功块，首行 `jadeer: created project: <path>` | 空 |
| `init` 首次成功（新建 `main.jde`；必要时补写 `jadeer.json`） | 0 | 5 行成功块，首行 `jadeer: initialized project: <path>` | 空 |
| `init` 已初始化（必要时补写缺失的 `jadeer.json`） | 0 | 单行 `jadeer: project already initialized: <path>` | 空 |
| 顶层 `--help` / `--version`，或子命令 `-h` / `--help` | 0 | 帮助文本 / `jadeer 1.0.0` | 空 |
| 用法错误（`new` 缺路径、空路径、多余参数、未知选项、`--`；`init` 同类错误） | 2 | 空 | 两行：`jadeer: usage error: <细节>` 与 `Try 'jadeer --help' for more information.` |
| 路径/冲突/权限/I/O 等运行期失败 | 3 | 空 | 一行 `jadeer: error: <细节>` |

`new` / `init` 只会产生退出码 0、2、3。它们不需要编译器、VM 或源码根（只需要 `jadeer.exe` 本身），不会启动子进程，也不访问网络。用法错误只报告扫描参数时发现的**第一处**错误；例如 `jadeer new` 报 `missing project path`，`jadeer new a b` 报 `unexpected argument 'b': only one project path may be given`，`jadeer new --force` 报 `unknown option '--force'`，`jadeer new -- x` 报 `'--' is only supported by 'jadeer run'`。

## 帮助

```powershell
.\jadeer.exe --help
.\jadeer.exe new --help
.\jadeer.exe init --help
```

顶层帮助列出 `new` / `init` / `build` / `run` / `check` / `symbols` 等子命令并说明顶层选项；`new --help` 与 `init --help` 分别给出各自的用法与退出码。`-h` / `--help` 优先于其它用法错误：例如 `jadeer new --force --help` 仍打印 `new` 的帮助并退出 0，不会创建任何文件。`--version` 只在顶层识别，`jadeer new --version` 是未知选项（退出码 2）。

## 已知边界

:::note 平台与能力边界
- 本页列出的行为在当前 Windows x64 构建上实测；其它平台未在本页验证。
- 不提供 `jadeer test`、包管理器/依赖解析、项目模板选项、自动 git、网络下载、`--force` 覆盖或 `--quiet` 等能力。`jadeer.json` 由 `new` / `init` 生成，当前它只记录源码根 `semaRoot`；它不是依赖清单或构建脚本，未知字段会被忽略（见[项目结构](/docs/project-structure/#项目清单-jadeerjson)）。
- `init` 的幂等判断是**逐字节**比较：同一段代码若被编辑器转换为 CRLF 或带上 BOM，也会被视为与模板不同而拒绝。想重新初始化，请先自行处理已有的 `main.jde`。
- 创建的是项目骨架，不是可运行项目模板库；生成后如何组织多个文件见[项目结构](/docs/project-structure/)，如何编译、运行与诊断见[工具与诊断](/docs/cli-diagnostics/)。
:::

相关阅读：[快速开始](/docs/getting-started/) · [项目结构](/docs/project-structure/) · [工具与诊断](/docs/cli-diagnostics/) · [路线图与限制](/docs/roadmap/) · [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)
