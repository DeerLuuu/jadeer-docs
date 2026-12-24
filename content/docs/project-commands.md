---
title: 项目命令 new / init
description: 用 jadeer new 创建新项目、用 jadeer init 初始化已有目录，并了解三个文件的最小运行集合与内置 Unicode 标量资源。
section: 工程与参考
order: 5
updated: 2026-12-23
---

从 2026-12-23 起，统一命令 `jadeer` 提供两个轻量的项目创建命令：`jadeer new <path>` 与 `jadeer init [path]`。它们只生成一个固定的 `main.jde` 模板，不引入包清单、依赖管理或版本控制。

## 只需三个文件

运行 Jadeer 不需要克隆整个仓库。最小运行集合是：

| 文件 | 作用 |
|---|---|
| `jadeer.exe` | 统一命令：`new` / `init` / `build` / `run` / `check` |
| `jadeer-vm.exe` | 运行 `.jbc` 镜像（也是 `jadeer` 的底层执行器）；**内置 Unicode 标量资源** |
| `stage1.jbc` | 自举编译器镜像（当前 1,279,731 字节） |

把这三个文件放在同一目录即可，**不需要** `compiler/src/`、`unicode_scalars.txt`、Rust 或 Node。在任意工作目录下都可以：

```powershell
.\jadeer.exe new demo
cd demo
..\jadeer.exe run main.jde
```

输出 `Hello, Jadeer!`。也可以直接运行编译器镜像（不再要求仓库根目录）：

```powershell
.\jadeer-vm.exe .\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\uni.jde --emit-jbc .\uni.jbc --diagnostics-json .\uni.json
```

### Unicode 标量资源（C′ 方案）

编译器的字符串转义（`\xHH` / `\uHHHH` / `\UHHHHHHHH`）需要“码点 → 字符”的 Unicode 标量表。过去这张表是仓库里的 `compiler/src/lexer/unicode_scalars.txt`（4,382,592 字节），需要源码根作为编译器的 cwd。现在：

- `jadeer-vm.exe` 在 `std.fs.read_text` 读取**精确路径** `compiler/src/lexer/unicode_scalars.txt` 时，若真实文件不存在（not found），会按 Unicode 标量范围（U+0000–U+D7FF、U+E000–U+10FFFF，跳过代理项）即时合成 UTF-8 表（4,382,592 字节，SHA-256 `e0a7693f…6847e`）；真实文件存在时**优先读取真实文件**，其它读取错误（权限、目录、非法 UTF-8 等）照旧报错。
- `jadeer.exe` 不再要求源码根：优先使用显式/祖先发现的旧源码根（旧行为），找不到时编译器子进程使用调用方 cwd。`JADEER_SOURCE_ROOT` 显式设置且无效时仍退出 3。
- `stage1.jbc` 的字节、`.jbc` 格式、旧镜像与旧种子兼容性都不变；旧的“仓库根/源码根 + 外部 `unicode_scalars.txt`”布局继续可用。

完整决策、对比与兼容矩阵见仓库的 `docs/JADEER_UNICODE_RESOURCE_ADR.md`。

## `jadeer new <path>`

`<path>` 是必选的位置参数：

```powershell
.\jadeer.exe new .\my-app
.\jadeer.exe new ".\中文 项目\子目录"   # 自动补齐缺失父目录；支持空格与 Unicode
```

| 目标目录的状态 | 行为 |
|---|---|
| 不存在 | 创建目标及缺失的父目录，写入 `main.jde` |
| 已存在且为空 | 接受，只写入 `main.jde` |
| 已存在且非空（含隐藏文件、`.git`、空子目录） | 拒绝：exit 3，`project directory is not empty: <路径>`；不修改任何内容 |
| 已存在但不是目录 | 拒绝：exit 3；不修改 |
| 是文件系统根（如 `C:\`） | 拒绝：exit 3，`refusing to initialize a filesystem root: <路径>` |

- 没有 `--force`、`--name`、`--template`、`--quiet`、`--no-git` 等选项；v1 只支持 `-h` / `--help`。以 `-` 开头的路径需写成 `.\-name` 这类不会被当作选项的形式。
- 不自动 `git init`，不生成 `.git`、`.gitignore`、README、LICENSE 或任何项目清单。
- 成功时 stdout 是固定 5 行（第一行 + 空行 + `Next steps:` + `cd "<path>"` + `jadeer run main.jde`）；`<path>` 原样回显调用者给的文本。
- 对已有项目的目录再次 `new` 会因目录非空而 exit 3，绝不覆盖。

## `jadeer init [path]`

`<path>` 可省略，默认当前目录；给出时必须**已经存在**：

```powershell
cd .\existing-dir
..\jadeer.exe init          # 默认当前目录
..\jadeer.exe init .\other # 或指定已有目录
```

| `main.jde` 的状态 | 行为 |
|---|---|
| 不存在 | 写入 90 字节模板；成功块与 `init` 相同格式 |
| 已存在且字节**完全等于**模板 | 幂等成功（exit 0，no-op）；输出单行 `jadeer: project already initialized: <path>` |
| 已存在但内容不同（包括被编辑器改成 CRLF 或多了空行） | 拒绝：exit 3，`main.jde already exists with different content: …`；不改动 |
| 无法读取（例如 `main.jde` 是目录） | 拒绝：exit 3，`cannot read main.jde: …` |

- `init` **绝不创建目录**（目标不存在 → exit 3 `project directory not found: <path>`），但允许目录中已有任意普通文件/子目录（`.git`、README 等一律保持原样）。
- 重复执行是安全的：只要 `main.jde` 没被改动就成功且不写盘；被改动后报告冲突，绝不覆盖。

## 生成的文件与模板

`new` / `init` 只生成一个 90 字节的 `main.jde`（UTF-8 无 BOM、LF、4 空格缩进、末尾恰一个 LF）：

```jadeer title="main.jde"
# Jadeer project created by jadeer new.

func main() -> void:
    print("Hello, Jadeer!")
```

- SHA-256：`b86d0ea4b5f0c9ccb85512b9b19e536584b8a7ae374f46941399f51f0f16bc2d`
- 在项目目录内 `jadeer check main.jde` → exit 0，stdout `jadeer: check ok: main.jde`；`jadeer run main.jde` → exit 0，stdout 精确 `Hello, Jadeer!\n`（15 字节），stderr 为空。
- 模板不导入任何模块，不依赖额外语法，因此在新旧种子下都能直接编译运行。

## 退出码与错误输出

| 情形 | 退出码 | stdout | stderr |
|---|---:|---|---|
| `new` 成功、`init` 成功（新建） | 0 | 5 行成功块 | 空 |
| `init` 已初始化（no-op） | 0 | 单行 `jadeer: project already initialized: <path>` | 空 |
| 帮助、`--version` | 0 | 帮助 / `jadeer 1.0.0` | 空 |
| 用法错误（`new` 缺路径、空路径、多余参数、未知选项、`--`） | 2 | 空 | 两行 `jadeer: usage error: …` + `Try 'jadeer --help' for more information.` |
| 路径/冲突/权限/I/O 等运行期失败 | 3 | 空 | 一行 `jadeer: error: …` |

`new` / `init` 永远不需要编译器、VM 或源码根（只需要 `jadeer.exe` 本身），也不会启动子进程或访问网络。它们只产生退出码 0/2/3。

## 帮助与调试

```powershell
.\jadeer.exe --help
.\jadeer.exe new --help
.\jadeer.exe init --help
```

三份帮助都会列出新命令；`new --help` 与 `init --help` 的文本在契约中逐字节冻结。`-h` / `--help` 优先于其它用法错误，且不会产生任何文件系统副作用。

## 已知边界与测试

- 已在 Windows x64 上完成独立验证与 GLM 5.4 审核；Linux/WSL 上已有矩阵和权限用例的交叉验证。macOS 未验证。
- 契约允许的一处人工审查项：`F-05`（独占新建 / 不覆盖已有文件的并发不变量）由代码审查与白盒测试覆盖，不属于黑盒并发注入用例。
- 新增 CLI 测试：`scripts/test-jadeer-project-commands.ps1`（690 项断言通过，1 项代码审查 SKIP）、`scripts/test-jadeer-unicode-resource.ps1`（144 项通过）、`scripts/test-jadeer-t5-independent.ps1`（独立验证 285 项通过，1 项 SKIP），以及 `tests/test_jadeer_project_commands.c` 白盒回归。全部测试的原始证据见仓库 `scripts/` 与集成报告。
- 仍不做：`jadeer test`、包管理/依赖解析、模板市场、自动 git、网络下载、`--force` 覆盖、项目清单。

相关阅读：[工具与诊断](/docs/cli-diagnostics/) · [快速开始](/docs/getting-started/) · [项目结构](/docs/project-structure/) · [路线图与限制](/docs/roadmap/)
