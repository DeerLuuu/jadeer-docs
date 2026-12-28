---
title: CLI 命令扩展（jadeer-cli-extension.json）
description: 通用 jadeer CLI 扩展机制：独立清单 schema v1、发现顺序（JADEER_EXTENSION_PATH 与 cwd/extensions）、帮助、子进程分发、退出码与信任边界；以及首个扩展命令 jadeer godot init/doctor/info/help。
section: 工程与参考
order: 12
updated: 2026-12-28
---

`jadeer` 除了内置的 `new`/`init`/`build`/`check`/`run`，还支持**通用 CLI 命令扩展**：在扩展目录根部放一份独立的 `jadeer-cli-extension.json`，即可注册 `jadeer <name> ...` 命令。它与运行时扩展清单 `jadeer-extension.json`（`std.<模块>` 动态库 ABI）**完全分离**，互不读取。core 只认识清单/命令/可执行文件等通用概念，不含任何 Godot/LibGodot 名称或分支。最常见的使用者是 `jadeer-godot` 扩展的 `godot` 命令（CLI 0.1.0）。

冻结契约：[docs/JADEER_CLI_EXTENSION_CONTRACT_2026-12-28.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_CLI_EXTENSION_CONTRACT_2026-12-28.md)（v1.0 + append-only errata E-01/E-02）。

## 清单（schema v1）

`<扩展目录>/jadeer-cli-extension.json`，UTF-8（无 BOM）、严格 JSON、≤ 256 KiB；未知字段、重复 key、超过限制都使整个清单无效。

```json
{
  "manifest_version": 1,
  "name": "jadeer-godot",
  "version": "0.1.0",
  "description": "Godot project tooling for the Jadeer toolchain: init, doctor, info and help.",
  "commands": [
    {
      "name": "godot",
      "summary": "Godot project tooling: init, doctor, info, help",
      "usage": "jadeer godot <init|doctor|info|help> [args...]",
      "executable": "sys/build/jadeer-godot-cli.exe",
      "subcommands": [
        { "name": "init", "summary": "Create a Godot project (project.godot and main.tscn)." },
        { "name": "doctor", "summary": "Diagnose platform, manifest, adapter, LibGodot and project." },
        { "name": "info", "summary": "Print CLI/extension versions, LibGodot pin, paths and SHA-256 hashes." },
        { "name": "help", "summary": "Show the Godot command help." }
      ]
    }
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `manifest_version` | 是 | 必须为整数 `1`（当前只有 v1） |
| `name` / `version` | 是 | 扩展标识（`[A-Za-z0-9_-]{1,64}`）与版本（1..64 可打印 ASCII） |
| `description` | 是 | 1..1024 字节元数据（顶层帮助不展示） |
| `commands[]` | 是 | 1..64 个命令。`name` 匹配 `[a-z][a-z0-9-]{0,31}`（全清单唯一）；`summary`（≤160 B 单行）、`usage`（≤240 B 单行）用于帮助；`executable` 是**相对清单所在目录**的路径（1..260 B；拒绝绝对路径、盘符/UNC、任何 `..` 段、控制字符；`/` 与 `\` 在两种平台都接受）；可选 `subcommands[]`（只作帮助元数据，core 不据此解析参数） |

`executable` 的字符串在发现时校验，但文件**是否存在/可执行只在真正分发时检查**：缺失的可执行文件仍会出现在帮助里，调用时才 exit 3。

## 发现规则

发现根（按顺序，去重后保留首次出现）：

1. 环境变量 `JADEER_EXTENSION_PATH`：**所有平台都按英文分号 `;` 拆分**（空段忽略；相对项相对调用方 cwd）；
2. `<cwd>/extensions`。

每个根只枚举**直接子目录**，只看 `<root>/<dir>/jadeer-cli-extension.json`（普通文件），按目录名升序处理。**不向上搜索**、不自动找仓库根、不看可执行文件旁、不查 `PATH`；也没有 `JADEER_CLI_EXTENSION_PATH`。

只有两类入口会做只读发现：顶层 `jadeer --help` / `jadeer -h`，以及 `argv[1]` 不是内置命令/顶层选项的候选命令解析。内置 `new/init/build/check/run` 与 `--version` **永不读取** CLI 清单。发现/帮助不 stat、不打开、不执行 `executable`，不加载 DLL、不启动进程。

- **内置命令优先**：清单里声明 `new/init/build/check/run` 的条目会被静默遮蔽（不进帮助、不分发）。
- **跨清单重名**：同名命令被两个清单声明 → 该名字禁用（调用 exit 3 并列出清单；帮助省略），同一清单的其它命令仍可用。
- 单清单内重名、无效 JSON、未知字段、重复 key、超 256 KiB、BOM、非法 `executable` → 整个清单无效，stderr 给出 `jadeer: warning: ignoring CLI extension manifest '<路径>': <原因>`；其它清单继续生效。
- 没有 `jadeer help` 子命令；扩展命令帮助由扩展实现，`jadeer <name> --help` 只是被原样转发。

从仓库根运行即可发现仓库的 `extensions/jadeer-godot`；在其它 cwd 请显式指定：

```powershell
$env:JADEER_EXTENSION_PATH = 'S:\jadeer\extensions'   # 所有平台都用分号分隔多个根
jadeer --help                                          # 末尾 Extension commands 节列出 godot 及来源
```

## 分发与退出码

`jadeer <name> <rest...>` 会启动清单声明的可执行文件：

- 子进程 argv = `[<解析后的绝对 executable>, <rest...> 原样]`；core 不拦截 `--help`/`-h`/`--`，不做 shell 展开。
- cwd 继承调用方；环境继承调用方并覆盖 `JADEER_CLI_EXTENSION_ROOT`（清单目录）、`JADEER_CLI_EXTENSION_MANIFEST`（清单绝对路径）、`JADEER_CLI_EXTENSION_COMMAND`（命令名）。
- stdin/stdout/stderr 直接继承（不捕获、不重定向）。成功分发时 core **不输出任何文本**，子进程输出逐字节到达。
- 子进程退出码**原样透传**（0/1/2/3/7/42/125… 不重映射；POSIX 被信号 s 终止 → `128+s`；Windows `0xC000013A` → 130）。
- 缺可执行文件 / 不是普通文件 / 启动失败 → exit 3，stderr 一行 `jadeer: error: ...`（含命令名、可执行文件绝对路径、清单绝对路径），不回退其它命令；跨清单冲突 → exit 3。
- 未知扩展命令保持既有两行 usage error / exit 2（`unknown subcommand (expected build, run, check, new or init)`）。
- 核心退出码：`0` 成功（或子进程码）；`1` 既有 run 未捕获异常（或子进程 1）；`2` 用法错误；`3` 环境/配置/启动错误（及子进程 3）；`4` 编译失败；`5` run 运行期失败。

### 帮助

- `jadeer --help` / `-h`：既有帮助文本逐字节不变；当且仅当有可运行扩展命令时在末尾追加一个空行和固定格式的 `Extension commands:` 节：
  `  <name> - <summary>`、6 空格缩进的 `usage:`/`source:`/`subcommands:` 行、8 空格缩进的子命令行。`source:` 给出清单绝对路径与 `(<扩展 name> <version>)`。
- 无扩展命令时输出与改版前逐字节相同。`--version` 仍是两行 `jadeer 1.0.0\nVM 0.3.0\n`，不列扩展。
- 发现告警只走 stderr；未知命令路径先打印本次发现告警，再打印两行 usage error；成功分发时 core 零诊断。

## 信任边界（重要）

:::warning 没有沙箱
CLI 扩展清单与 `executable` 是**本地可信配置**。运行扩展命令 = 以当前用户权限执行任意本地代码，**没有沙箱**。core 不经 shell、不查 `PATH`、不自动补 `.exe`；`executable` 必须相对清单目录、禁止 `..` 等词法规则只是**卫生与确定性规则，不是安全边界**。扩展目录里的**符号链接被允许**，可能把执行目标带到扩展目录之外。只运行来自可信来源的 CLI 清单与可执行文件。
:::

## 首个示例：`jadeer godot`（`jadeer-godot` CLI 0.1.0）

`godot` 子命令的完整参数、输出、模板与示例已独立成页：[jadeer godot CLI：项目初始化、诊断与信息](/docs/godot-cli/)。

扩展清单在仓库的 `extensions/jadeer-godot/jadeer-cli-extension.json`，`executable` 为 `sys/build/jadeer-godot-cli.exe`（C11 单文件 CLI，源码 `sys/cli/jadeer_godot_cli.c`）。它不加载 adapter/LibGodot DLL、不启动子进程、不联网，只做 init/doctor/info/help。

**洁净 clone 先构建 CLI**（`sys/build/` 是 gitignored 本地产物；只编 CLI，不重建 adapter/LibGodot）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File extensions\jadeer-godot\sys\cli\build.ps1
```

未构建时 `jadeer --help` 仍列出 `godot`（发现只读清单），真实调用按契约 exit 3（`executable not found`，预期）。**不要**为此运行会重建 adapter 的 `sys/build.ps1`。

```powershell
# 从仓库根 cwd（或设置 JADEER_EXTENSION_PATH=<repo>\extensions）
.\build\Release\jadeer.exe godot help
.\build\Release\jadeer.exe godot --version            # jadeer-godot-cli 0.1.0
.\build\Release\jadeer.exe godot init .\my-game       # 默认 project.godot + main.tscn
.\build\Release\jadeer.exe godot init .\my-game --name "My Game" --width 1024 --height 600 --force
.\build\Release\jadeer.exe godot doctor --project .\my-game
.\build\Release\jadeer.exe godot info
```

- `init <dir> [--name <name>] [--width <n>] [--height <n>] [--force]`：目标不存在则连同缺失父目录创建；空目录可初始化；非空目录无 `--force` → exit 3 且零改动；`--force` 只覆盖 `project.godot`/`main.tscn` 两个受管普通文件（受管路径非普通文件时无论是否 `--force` 都 exit 3）。生成模板默认 **720x480**、`gl_compatibility`（含 `.mobile`）、`accessibility_support=2`、`config/features=PackedStringArray("4.8")`；`main.tscn` 为 51 字节、无尾换行。`--width`/`--height` 取 1..16384，`--name` 1..128 字节（不得含 `"`、`\` 或控制字符）。成功时 stdout 一行 `jadeer godot: initialized <绝对目录>\n`。
- `doctor [--project <dir>]`：固定顺序 5 项**只读**检查 `platform` / `manifest` / `adapter` / `libgodot` / `project`，每行 `<ok|warn|fail> <check>: <detail>`，末行 `doctor: N ok, N warn, N fail`。exit 0 = 无 fail，1 = ≥1 fail，2 = 用法错误，3 = 无法确定扩展根。`--project` 缺省时从 cwd 向上找 `project.godot`（找不到为 `warn`）；显式 `--project` 找不到为 `fail`。manifest 期望 `jadeer-godot-sys` 0.5.0 / `std.godot` / ABI 1 / 82 functions；adapter 为 `sys/build/jadeer-godot-sys.dll`；LibGodot override 先找 adapter 旁的 `godot.windows.template_release.x86_64.dll`，否则回退到 `<repo>/build/godot-m0/godot-src-4.8-override/bin/` 同名文件（`warn`），都没有则 `fail`。
- `info`：12 行固定 `key: value`（`cli-extension`、`runtime-extension`、`libgodot-pin: 6b1d9928daae3867beddb1110a99468b4b09cf34 (4.8-stable)`、`extension-root`、`cli-extension-manifest`、`runtime-manifest`、`adapter-dll/bytes/sha256`、`libgodot-dll/bytes/sha256`）；缺失值用 `missing`/`0`，exit 0。SHA-256 为文件全字节小写十六进制。
- 退出码：0 成功（doctor 无 fail）；1 仅 doctor 有 fail；2 用法错误；3 init 冲突/I/O 或无法确定扩展根。帮助/错误格式：`jadeer godot: usage error: ...`（两行，exit 2）与 `jadeer godot: error: ...`（一行，exit 3）。

`jadeer godot` 的运行时依赖仍是 `jadeer-extension.json` 的 `std.godot` adapter（0.5.0 / 82 函数 / 74 exports）；CLI 扩展不改变它，也不改变 `std.godot`。adapter 的字节数与 SHA-256 随构建变化，以本机 `jadeer godot info` 的输出为准。相关说明：[扩展与可选库](/docs/extensions/)、[jadeer.godot：接入 Godot](/docs/jadeer-godot/)、[工具与诊断](/docs/cli-diagnostics/)。

## 后续阶段边界

本页描述的是 2026-12-28 的第一阶段：一个通用扩展机制 + 一个 `godot` 命令（init/doctor/info/help）。`jadeer help` 内置别名、扩展启用/禁用配置、更多 godot 子命令、IDE 应用、自动安装/更新均不在本阶段；新增能力需另立契约并保持既有 `jadeer-cli-extension.json` v1 与 `jadeer godot` 行为兼容。
