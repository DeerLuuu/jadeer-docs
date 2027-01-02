---
title: 工具与诊断
description: 统一 jadeer 命令、结构化诊断 JSON、jadeer-vm 与 jadeer-jbc 的命令行参考，以及诊断码与运行期错误速查。
section: 工程与参考
order: 1
updated: 2027-01-02
---

Jadeer 提供三个命令行工具：

- **`jadeer`**：统一入口，包含 `new` / `init` / `build` / `run` / `check` / `symbols` / `deps`；负责创建项目、定位工具链、编译、报告退出码与结构化诊断，以及离线 vendored 包管理；
- **`jadeer-vm`**：加载并运行 `.jbc` 镜像（编译器本身也是一个 `.jbc` 镜像）；
- **`jadeer-jbc`**：只读地检查字节码镜像。

日常使用推荐 `jadeer`；另外两个是底层工具，在排查编译问题、查看镜像内容或直接驱动自举编译器时使用。想从零搭一个多文件项目，请看[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)；本页是速查与语义参考。

## 统一 jadeer 命令

```text
jadeer new <path>            # 新建项目目录 + main.jde + jadeer.json（仅 -h/--help）
jadeer init [path]           # 初始化已有目录 + 缺失的 jadeer.json（默认当前目录；仅 -h/--help）
jadeer build <entry.jde> [-o <out.jbc>] [--sema-root <dir>] [--diagnostics-json <path>]
jadeer check <entry.jde> [--sema-root <dir>] [--json] [--diagnostics-json <path>]
jadeer run   <entry.jde> [--sema-root <dir>] [--diagnostics-json <path>] [--max-steps <n|unlimited>] [-- <program args>...]
jadeer deps <install|check|tree|list|why> [--project <dir>]
jadeer symbols [<entry.jde>] [--sema-root <dir>] (-o <out.json> | --stdout)

jadeer --help | -h
jadeer --version            # jadeer 1.0.0
```

`jadeer` 是用 C11 编写的原生可执行文件（源码在 `runtime-native/tools/jadeer.c`，构建产物是 `build\Release\jadeer.exe`），不依赖 Rust、Node 或任何第三方库。它可以在**任意 cwd** 下工作：默认从可执行文件所在目录及其祖先目录定位 `stage1.jbc` 与 `jadeer-vm`。

`jadeer deps` 是纯离线的 vendored 包管理命令：解析项目 `vendor/<name>/` 中的本地包清单，生成 `jadeer.lock.json` 与 `.jadeer/modules.json`；编译器项目模式自动读取 module map，支持 `from <package>.<module> import ...`。详见[离线包管理](/docs/package-management/)。

`new` / `init` 是最小、非交互的项目创建命令：生成固定的 `main.jde` 与 `jadeer.json` 模板，不生成 `.git` 或依赖清单，不联网，不启动编译器或 VM，只接受 `-h`/`--help`。参数与错误文案见[项目命令](/docs/project-commands/)。

### 常用示例

```powershell
# 创建并运行一个新项目（只需要 jadeer.exe）
.\build\Release\jadeer.exe new .\demo
cd .\demo; ..\build\Release\jadeer.exe run main.jde; cd ..

# 在已有目录初始化（默认当前目录；已有内容不会被改动）
.\build\Release\jadeer.exe init .\existing-dir

# 编译并运行
.\build\Release\jadeer.exe run .\hello.jde

# 编译为镜像（默认输出 hello.jbc，位于入口同目录）
.\build\Release\jadeer.exe build .\hello.jde
.\build\Release\jadeer.exe build .\hello.jde -o .\out\hello.jbc --diagnostics-json .\out\diag.json

# 只检查（跑到字节码发射阶段，但不写 .jbc）
.\build\Release\jadeer.exe check .\hello.jde
.\build\Release\jadeer.exe check .\hello.jde --json

# 多文件项目：入口必须在 --sema-root 之下
.\build\Release\jadeer.exe run .\app\main.jde --sema-root .\app -- arg1 arg2
.\build\Release\jadeer.exe check .\app\main.jde --sema-root .\app --json
```

### 统一命令选项

| 选项 | 适用 | 说明 |
|---|---|---|
| `-o <out.jbc>` | `build` | 输出路径；缺省为入口路径末尾的 `.jde` 换成 `.jbc`（没有该后缀则直接追加 `.jbc`）。输出路径的父目录必须已存在；它不能等于入口、`--sema-root` 目录或 `--diagnostics-json` 路径（用法错误，退出码 2） |
| `--sema-root <dir>` | `build` / `check` / `run` | 项目模式：把 `<dir>` 作为模块根加载并链接整个导入图。入口必须位于 `<dir>` 之下，否则报 `EntryOutsideSemaRoot`（退出码 4）。省略时从入口所在目录向上查找最近的 `jadeer.json`（见下方「项目清单」）；都没有则按单文件模式编译 |
| `--json` | `check` | 把编译器的原始诊断 JSON 文档写到 stdout，除文档外不打印其它内容；`ok=true` 时退出 0，`ok=false` 时退出 4 |
| `--diagnostics-json <path>` | `build` / `check` / `run` | 在编译得出结论时把 schemaVersion 1 诊断文档写到 `<path>`：`ok=true` 写成功文档，`ok=false` 写失败文档。退出码 2/3 不写。父目录必须存在，路径不能是目录，也不能等于入口文件；`run` 编译成功后即使程序随即失败（退出 1/5），文档也已经写出 |
| `--max-steps <n\|unlimited>` | `run` | VM 的步数预算，**缺省为 `unlimited`**（与编译阶段一致）。显式给 `n` 可限制长循环（超出时以 `step-limit` 退出 5）；`0` 等同 `jadeer-vm` 的默认值 10,000,000。只接受十进制非负数或 `unlimited`；缺值、重复、非法值或用于其它子命令是用法错误（退出码 2）。直接调用 `jadeer-vm` 不带此选项时仍默认 10,000,000 |
| `-- <program args>...` | `run` | `--` 之后的参数原样、按顺序交给程序（可以为 0 个，也可以包含空字符串、选项或另一个 `--`）；`jadeer` 与 VM 不再解释它们 |
| `--help` / `-h` | 全部子命令 | 打印对应子命令的帮助并退出 0 |
| `--version` | 仅顶层 | 打印 `jadeer 1.0.0` 并退出 0；`jadeer new --version` 是未知选项（退出码 2） |

选项可以出现在入口之前或之后。选项值必须是独立的参数（写 `--opt value`，不支持 `--opt=value`，后者会被当成未知选项）；同一个选项重复出现是用法错误；一次只能给一个入口。`-o` 只能用于 `build`，`--json` 只能用于 `check`，`--max-steps` 与 `--` 只能用于 `run`。选项值可以是 `-`：它是一个普通文件名，不是标准输入/输出（实测 `build hello.jde -o -` 会生成名为 `-` 的文件）。

`new` / `init` 没有其它选项：`--name`、`--template`、`--force`、`--no-git`、`--quiet`、`--json`、`--sema-root` 等均不识别；`--` 也不是它们的选项终止符。只要在 `run` 的 `--` 之前（或其它子命令的任意位置）出现 `-h` / `--help`，它就优先于其它用法错误：例如 `check --bogus --help` 仍打印帮助并退出 0；而 `run ... -- --help` 中的 `--help` 属于程序参数。

:::warning 项目根里只放项目源码
统一 `jadeer` 在项目模式下会把 `--sema-root` 目录下**所有** `.jde` 文件都登记为项目模块（trait 的全局命名空间需要它们）。与入口没有导入关系的 `.jde` 也会被分析：实测在根目录多放一个含 `TypeMismatch` 的 `bad_type.jde`，`check hello.jde --sema-root .` 会因此以 4 退出；多放一个导入不存在模块的 `.jde` 会让编译子进程以 1 退出，`jadeer` 报 `compiler failed (jadeer-vm exit 1)`（退出码 3）。草稿、坏例和其它程序请放到项目根之外。
:::

:::note 入口与 --sema-root 的拼写
直接驱动编译器时，入口路径与 root 按字符串前缀比较（`\` 会先换成 `/`）。在项目根下，`jadeer-vm ... -- app/main.jde --emit-jbc ... --sema-root .` 会得到 `JBC: skipped: entry file is not under --sema-root: app/main.jde`；改成 `.\app\main.jde --sema-root .`，或入口与 root 都用绝对路径，就能成功（实测 `modules 5`、`entry app.main`）。统一 `jadeer` 会先把入口与 root 规范化成绝对路径，所以 `jadeer check app/main.jde --sema-root .` 可以直接用。
:::

### 项目清单 jadeer.json

没有给 `--sema-root` 时，`build` / `check` / `run` / `symbols` 从入口文件所在目录开始逐级向上查找名为 `jadeer.json` 的文件，**最近的一份生效**；未给入口参数时从当前目录向上查找：

```json
{
  "semaRoot": "."
}
```

- `semaRoot` 是相对清单所在目录（或绝对）的源码根路径；省略或为 `null` 时，清单所在的目录就是源码根。
- 找到清单就进入项目模式，诊断文档里的 `mode` 是 `project`、`semaRoot` 是解析后的绝对路径。显式给出 `--sema-root` 且给出入口时以选项为准并绕过清单；没有入口时需要清单提供 `entry`，`--sema-root` 覆盖 `semaRoot`。
- 清单读取失败、不是合法 JSON、顶层不是对象，或字段类型/取值不合法，都以退出码 3 失败，stderr 是 `jadeer: error: invalid jadeer.json: <路径>: <原因>`（读不到时是 `cannot read jadeer.json: …`）。文件开头的 UTF-8 BOM 会被忽略，未知字段不影响。
- 支持的字段：`$schema`、`name`、`description`、`semaRoot`、`entry`、`build.outDir`、`build.artifactName`、`run.maxSteps`。`entry` 在未给入口参数时作为默认入口；`build` 字段决定未给 `-o` 时的默认输出；`run.maxSteps` 是未给 `--max-steps` 时的默认步数预算。完整类型、优先级与错误规则见[项目结构：项目清单](/docs/project-structure/#项目清单-jadeerjson)。
- `jadeer new` / `init` 会生成完整默认清单（`name` 取目标目录名；`description`、`semaRoot`、`entry`、`build.outDir`、`build.artifactName`、`run.maxSteps` 均有默认值）；`init` 只补写缺失的 `jadeer.json`，不覆盖已有配置。它不是包清单：没有依赖、版本或远程下载。

典型用法是把第三方库的源码放在项目根下，在根目录放一份 `jadeer.json`，之后在项目里的任何子目录运行 `jadeer run <入口>` 都不需要再写 `--sema-root`：

```text
myapp\
  jadeer.json          ← { "semaRoot": "." }
  app\main.jde
  src\queue.jde        ← 例如复制进来的库源码
```

```powershell
jadeer check .\app\main.jde --json     # "mode": "project"，自动以 myapp 为源码根
```

### 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（`build` 已发布产物；`check` 无 error 诊断；`run` 程序正常结束） |
| 1 | `run`：程序以未捕获异常结束——包括语言异常和宿主异常（VM 退出码 1，原样传播） |
| 2 | 用法/参数错误（stderr 两行：`jadeer: usage error: …` 与 `Try 'jadeer --help' for more information.`） |
| 3 | 环境/工具链/输入/内部 I/O 错误（工具链缺失或无效、入口缺失或不可读、`--sema-root` 不是可读目录、写盘失败、编译器没有产出合法诊断文档等） |
| 4 | 编译失败：编译器给出了合法的 schemaVersion 1 文档且 `ok=false`（lex / parse / sema / hir / link / emit） |
| 5 | `run`：运行期失败（VM 退出 3/4/5、异常终止等映射为 5） |

- `run` 的**编译失败固定为 4**，运行期失败为 **1 或 5**，二者不重叠。`run` 把 VM 的 0 保持为 0、1 保持为 1、3/4/5 映射为 5。
- 退出码 4 时**不会**创建或修改 `.jbc` 输出：目标原本不存在则仍不存在，原本存在则字节不变（`build` 先在同一目录写临时文件，成功后再原子替换发布）。退出码 3 也不会发布 `.jbc`。
- `build` 成功时 stdout 仅一行 `jadeer: built <输出路径>`（路径按调用时给出的拼写回显）；`check` 人类模式成功时为 `jadeer: check ok: <入口>`；`run` 只透传程序输出。编译器的阶段日志、`SEMA: diagnostics …` 等不会混入这些输出。
- 带 `--diagnostics-json` 时，`build` 会先发布诊断文档，再发布镜像；任何失败都不会动已有的输出镜像。诊断文档写失败本身也是退出码 3。

### 工具链定位

| 环境变量 | 覆盖对象 |
|---|---|
| `JADEER_STAGE1` | `stage1.jbc` 路径 |
| `JADEER_VM` | `jadeer-vm` 可执行文件路径 |
| `JADEER_SOURCE_ROOT` | 可选：旧布局的源码根（必须含可读的 `compiler/src/lexer/unicode_scalars.txt`） |

未设置时，`jadeer` 从可执行文件所在目录及其祖先目录查找：`jadeer-vm.exe` 先看同目录，再看各级的 `build/Release` 与 `build`；`stage1.jbc` 先看同目录与 `selfhost`，再看各级的 `build/selfhost`（例如 `build\Release\jadeer.exe` 会找到 `build\selfhost\stage1.jbc`）。显式覆盖一旦设置就必须有效，无效会退出 3，**不会**静默回退；空字符串视为未设置。多个显式变量都无效时，每个都会各打印一行 `jadeer: error: …`。

**Unicode 标量资源与源码根**。`jadeer-vm.exe` 在 `std.fs.read_text` 读取**精确路径** `compiler/src/lexer/unicode_scalars.txt` 时，若真实文件不存在（not found），会按 Unicode 标量范围（U+0000–U+D7FF、U+E000–U+10FFFF，跳过代理项）即时合成 UTF-8 表；真实文件存在时**优先读取真实文件**，其它读取错误（权限、目录、非法 UTF-8 等）照旧传播。只有 `std.fs.read_text` 有这个回退，`read_bytes` / `write_text` / `write_bytes` 等其它 API 没有。`std.fs` 的 `exists`、`is_dir`、`is_file`、`list_dir`、`mkdir`、`remove`、`rename` 等函数与其它 `std.fs` API 一样，都可以直接从用户代码导入（见[标准库](/docs/stdlib/)）。因此：

- `jadeer` 找不到源码根时**不报错**：以调用方 cwd 作为编译器子进程的 cwd（`run` 的程序子进程仍是调用方 cwd）。
- 若 `JADEER_SOURCE_ROOT` 显式有效，或可执行文件祖先中存在含可读表的旧源码根，则把编译器 cwd 设为该根并优先读真实文件（旧布局继续可用）。
- `jadeer-vm.exe` 可在任意 cwd 直接运行 stage1，编译含 `\x` / `\u` / `\U` 转义的源码，不需要 `compiler/src`。
- 若没有源码根却使用了不认识合成表的旧 `jadeer-vm.exe`，编译会失败并以退出码 3 结束；stderr 会提示换用配套的 `jadeer-vm.exe`，或设置 `JADEER_SOURCE_ROOT`。

### 扩展查找路径

| 环境变量 | 作用 |
|---|---|
| `JADEER_EXTENSION_PATH` | 用分号分隔的目录列表；每个目录的**直接子目录**里若有 `jadeer-extension.json`，就登记为一个原生扩展 |

运行时总是额外查看启动目录下的 `extensions/`。`jadeer` 在编译时以调用者所在的目录为准，所以从含 `extensions/` 的目录启动就能找到扩展；在别处启动时设置这个变量。源码导入了没有扩展提供的 `std.<模块>` 时在编译期报 `MissingExtension`（退出码 4）；扩展清单损坏时报 `InvalidExtensionManifest`。详见[扩展与可选库](/docs/extensions/)。

### 运行时垃圾回收环境变量

以下变量由原生运行时 `jadeer_rt` 在创建每个运行时实例时读取，同时作用于 `jadeer build/check/run` 启动的编译器子进程与程序子进程。它们与工具链定位变量不同：**无效取值静默回退默认值**。

| 环境变量 | 取值 | 作用 |
|---|---|---|
| `JADEER_GC_DISABLE` | `1` / `true` / `on` / `yes`（不区分大小写） | 关闭自动 GC；其它取值（含未设置）保持自动 GC 开启 |
| `JADEER_GC_THRESHOLD` | 十进制整数，可带 `K` / `M` / `G` 后缀（1024 进制） | 自动回收的对象数下限；默认 53,000。取值须 ≥ 1，否则沿用默认 |
| `JADEER_GC_BYTES` | 同上 | 自动回收的记账字节下限；默认 256 MiB（268,435,456 字节）。取值须 ≥ 1，否则沿用默认 |
| `JADEER_GC_DEBUG` | `1` 或 `stats` | 每个运行时实例销毁时向 stderr 打印一行 `jadeer_rt: gc …` 统计；仅用于诊断，其它取值不生效 |

统计行里的 `threshold=` 与 `threshold_bytes=` 反映当前生效的阈值。实测未设置时是 `threshold=53000 threshold_bytes=268435456`；设置 `JADEER_GC_THRESHOLD=100`、`JADEER_GC_BYTES=1M` 后是 `threshold=100 threshold_bytes=1048576`。统计中的回收次数、对象数等随程序与 GC 时机变化，不要把具体数值写进脚本的固定期望。这些变量同样会被编译器子进程继承，但 `jadeer run` 会捕获编译器子进程的输出：实测设置 `JADEER_GC_DEBUG=1` 后 stderr 只出现用户程序自己的一行 `jadeer_rt: gc …`，`jadeer check` / `build` 不输出统计行。

### 结构化诊断 JSON（schemaVersion 1）

`jadeer check <entry.jde> --json` 把文档原样写到 stdout；`--diagnostics-json <path>` 在编译得出结论时把同一份文档写到文件（`ok` 为 true 或 false 都会写；`run` 的编译阶段通过后，即使程序随后以 1/5 失败，文档也已写出）。`build` / `run` 也接受 `--diagnostics-json`。文件内容总是**紧凑单行 UTF-8 JSON + 一个 LF**，键序固定；下面的代码块为便于阅读而折行，实际文件没有这些空白。

**顶层字段**

| 字段 | 含义 |
|---|---|
| `schemaVersion` | 固定为整数 `1` |
| `ok` | `true` 当且仅当 `summary.errors == 0` |
| `entry` | 入口路径。统一 `jadeer` 传的是规范化后的绝对路径；直接驱动编译器时保留你给的拼写 |
| `mode` | `single`（未给 `--sema-root`）或 `project`（给了 `--sema-root`） |
| `semaRoot` | 单文件模式为 `null`；项目模式为传给编译器的 `--sema-root` 字符串（统一 `jadeer` 下为绝对路径） |
| `module` | 入口模块名：单文件模式为入口文件名去掉末尾 `.jde`；项目模式为相对 root 的点分模块名（如 `app.main`） |
| `summary` | `{"errors":N,"warnings":N,"notes":N,"total":N}`；`total` 等于 `diagnostics` 数组长度，且三项之和等于 `total` |
| `diagnostics` | 诊断条目数组；成功时是空数组 |

**诊断条目**

- 必有：`severity`（`error` / `warning` / `note`）、`phase`（`lex` / `parse` / `sema` / `hir` / `lower` / `link` / `emit`）、`code`、`message`、`module`。当前编译器产出的 `severity` 都是 `error`，`warnings` 与 `notes` 目前恒为 0。
- 可选：`file`（字符串）与 `span`（`{startLine,startColumn,endLine,endColumn}`）。行列是 1 基、按 Unicode 标量计列；`span` 的结束位置是开区间终点（例如 12 个字符宽的名字 `missing_name` 从第 11 列到第 23 列）。有 `span` 就一定有 `file`；只有 `file` 而没有 `span` 也是合法形态。
- **不伪造位置**：只有持有真实源码位置的诊断才带 `span`。例如 `ImportCycle` 带 `file`、不带 `span`；`EntryOutsideSemaRoot` 不带 `file`、`span`，`module` 为 `""`。
- `code` 是编译器给出的原始代码。多数是裸名（如 `UndefinedName`、`TypeMismatch`）；字符串型的 link/emit 错误统一用 `LinkError` / `EmitError`，没有 `file`、`span`，`module` 为 `""`；部分不支持的特性会带括号后缀，例如元组遍历的 `UnsupportedSemanticFeature(TupleIteration)`。
- 项目模式入口不在 `--sema-root` 下时只有一条诊断：`phase="hir"`、`code="EntryOutsideSemaRoot"`、`module=""`、无 `file`/`span`，`message` 为 `entry file is not under --sema-root: <entry>`，退出码 4。

**排序**（稳定升序）：先按 `module`（非空在前，其次字符串字节序）；再有 `span` 的在前；再按源码字节起点（`MatchNotExhaustive` 与 `UnreachableMatchArm` 用它们所属 `match` 语句的末尾参与这一步，而不是其 `span` 的起点）；再按 `startLine`、`startColumn`、`endLine`、`endColumn`；再按 phase 顺序 `lex,parse,sema,hir,lower,link,emit`；再按 `code`、`message`。键完全相同的诊断保持生成顺序。同一输入重复运行，输出逐字节相同。

**转义**：`"` 写作 `\"`、`\` 写作 `\\`；退格、换页、换行、回车、制表分别为 `\b`、`\f`、`\n`、`\r`、`\t`；其它 U+0000–U+001F 控制字符写作小写十六进制 `\u00xx`；非 ASCII 字符按 UTF-8 原样输出。

**成功文档**。下面是在示例目录直接驱动编译器、读取 `--diagnostics-json` 文件得到的实际内容（入口用相对拼写，所以字符串里带 `\\`）：

```json
{"schemaVersion":1,"ok":true,"entry":".\\hello.jde","mode":"single","semaRoot":null,"module":"hello","summary":{"errors":0,"warnings":0,"notes":0,"total":0},"diagnostics":[]}
```

**失败文档**。把同一目录的 `bad_undef.jde`（函数体只有一行 `print(missing_name)`）交给编译器：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\bad_undef.jde --emit-jbc .\bad_undef.jbc --diagnostics-json .\bad_undef.json
```

`bad_undef.json` 的实际内容：

```json
{"schemaVersion":1,"ok":false,"entry":".\\bad_undef.jde","mode":"single","semaRoot":null,"module":"bad_undef","summary":{"errors":1,"warnings":0,"notes":0,"total":1},"diagnostics":[{"severity":"error","phase":"sema","code":"UndefinedName","message":"undefined name 'missing_name'","module":"bad_undef","file":".\\bad_undef.jde","span":{"startLine":2,"startColumn":11,"endLine":2,"endColumn":23}}]}
```

`jadeer check .\bad_undef.jde --json` 会把同样的文档打印到 stdout（`entry` 与 `file` 变成绝对路径），退出码为 4、stderr 为空。

:::tip 在 PowerShell 中读取诊断
下面的片段按诊断实际拥有的字段取位置；`ImportCycle` 没有 `span`、`EntryOutsideSemaRoot` 没有 `file` 时也不会报错：

```powershell
$doc = & .\build\Release\jadeer.exe check .\bad_undef.jde --json | ConvertFrom-Json
if (-not $doc.ok) {
    foreach ($d in $doc.diagnostics) {
        $place = if ($d.file -and $d.span) {
            "$($d.file):$($d.span.startLine):$($d.span.startColumn)"
        } elseif ($d.file) {
            $d.file
        } else {
            "(no location)"
        }
        "{0}: [{1}:{2}] {3}" -f $place, $d.phase, $d.code, $d.message
    }
}
```

对上面的例子，它会打印一行 `<file>:2:11: [sema:UndefinedName] undefined name 'missing_name'`，其中 `<file>` 是 `$d.file` 的值（本次实测为绝对路径）。脚本已用 `bad_undef`、`tupleloop`、`ImportCycle` 与 `EntryOutsideSemaRoot` 四种诊断验证过，不会因为缺少 `file` 或 `span` 而报错。
:::

### 人类可读输出

统一 `jadeer` 在编译失败（退出码 4）的人类模式下，把 JSON 文档中的诊断**按文档顺序**渲染到 stderr，每条一行：

```text
<file>:<startLine>:<startColumn>: error[<phase>:<code>]: <message>
```

没有 `file` 时省略位置前缀；有 `file` 而没有 `span` 时只显示 `<file>: `。末尾追加：

```text
jadeer: compilation failed: <E> error(s), <W> warning(s)
```

stdout 为空。以下是一条实际输出（为便于阅读，这里把本次运行临时目录的绝对路径写作 `C:\work\hello`；你的机器上会显示实际的绝对路径）：

```text
C:\work\hello\bad_undef.jde:2:11: error[sema:UndefinedName]: undefined name 'missing_name'
jadeer: compilation failed: 1 error(s), 0 warning(s)
```

`check --json` 时不再输出这些人类文本；编译失败也只在 stdout 输出 JSON 文档（退出码 4）。

### 符号导出 `jadeer symbols`

`jadeer symbols` 跑完编译器前端（词法、语法、语义与 HIR 降级），把一个入口文件或一个项目的**符号与关系**导出为确定性的 JSON 文档（`format` 为 `jadeer-symbols`，`schemaVersion` 1）。它不写 `.jbc`，也不运行任何用户程序。工具链、IDE 插件与 [`jadeer-rag`](/docs/jadeer-rag/) 这样的检索工具都用它来理解代码结构。

```powershell
jadeer symbols main.jde --stdout          # 文档写到 stdout，其它什么都不打印
jadeer symbols main.jde -o symbols.json    # 原子地写到文件；stdout 保持为空
jadeer symbols --stdout                    # 入口取自最近的 jadeer.json 的 entry 字段
```

- `-o` 与 `--stdout` 必须且只能给一个；诊断一律写到 stderr。失败时 `-o` 的目标文件保持原样，也不会留下临时文件。
- `--sema-root` 与自动发现 `jadeer.json` 的规则和 `build` / `check` 相同：没有清单时按单文件模式导出。
- 退出码：0 成功；2 用法错误（例如没有给入口、清单里也没有 `entry`：`jadeer: usage error: missing entry file (no 'entry' in jadeer.json)`）；3 环境、工具链、输入或输出错误；4 编译失败。

文档是紧凑的单行 JSON，顶层字段：

| 字段 | 内容 |
|---|---|
| `schemaVersion` / `format` / `mode` / `entry` | 固定为 `1`、`jadeer-symbols`；`mode` 是 `project` 或 `single`；`entry` 是入口模块名 |
| `files` | 每个源文件的 `path` 与 `module` 名 |
| `modules` | 每个模块的 `name`、`file`、`doc` 与 `imports` |
| `symbols` | 每个符号一条记录：`name`、`qualifiedName`（如 `main::Bot._init`）、`kind`（`class`、`method`、`field`、`function`、`const` 等）、`module`、`container`、`span`（1 起始的行列与偏移）、`doc`、`signature`、`type` |
| `edges` | 符号之间的关系：`kind` 为 `calls`、`imports` 或 `references`，`source` 与 `target` 是限定名（`imports` 的两端是模块名），并带出现位置的 `span` |

对一个含 `class Bot` 与 `from lib.greeter import greet` 的小项目，导出里有 `main::Bot`、`main::Bot._init`、`lib.greeter::greet` 这样的符号，以及 `main::Bot.talk → lib.greeter::greet`（`calls`）、`main → lib.greeter`（`imports`）、`main::Bot._init → main::Bot.name`（`references`）这样的边。

### 统一命令的边界

:::note 退出码与 I/O 的边界
- 编译相关的子命令只有 `new` / `init` / `build` / `run` / `check` / `symbols`，加上离线的 `deps`（外加顶层 `--help`/`--version` 与 CLI 扩展提供的命令）。没有 `jadeer compile`：产出镜像用 `jadeer build`；`jadeer test`、watch 不在范围内，LSP 由独立的 VS Code 扩展提供。
- `jadeer build` 没有 `--emit-jbc` 选项（实测报 `unknown option '--emit-jbc'`，退出码 2）；要直接控制 `--emit-jbc` 与 `--diagnostics-json` 的组合，请使用底层编译器。
- `new` / `init` 生成固定的 `main.jde` 与缺失的 `jadeer.json`，不覆盖已有文件（`init` 对 `main.jde` 仅在字节完全等于模板时幂等成功；已有 `jadeer.json` 保持不变），不生成 git 仓库，不联网，且不需要编译器/VM/源码根。
- 缺失/不可读的入口、无效的 `--sema-root`、输出父目录不存在、诊断文件写失败等 I/O 问题**不产生 schema 诊断**，由 `jadeer` 以退出码 3 报告（`jadeer: error: …`）。
- 缺失的**被导入本地模块**与非法 UTF-8 源码同样不产生 schema 诊断：编译器在加载/读入阶段就失败，编译子进程以 1 退出，`jadeer` 报 `jadeer: error: compiler failed (jadeer-vm exit 1)` 并退出 3。直接驱动编译器时可以看到底层原因，分别是 `Uncaught HostNotFound: fs.read_text: not-found` 与 `Uncaught HostInvalidUtf8: fs.read_text: invalid-utf8`。
- 以 `--diagnostics-json` 写文档时，退出码 3 的失败路径不写；`check --json` 在退出码 3 时也不会向 stdout 输出文档。
- `--sema-root` 的入口判定是词法路径比较：入口与 root 的拼写不一致（符号链接、大小写别名、少了 `.\` 前缀）可能得到 `EntryOutsideSemaRoot`，请保持同一拼写前缀；统一 `jadeer` 会先把两者规范化成绝对路径。
- 当前版本不产生 warning 与 note；v1 的 `severity` 只有 `error`。`lower` 是 schema 中保留的 phase 值。
:::

## jadeer-vm

```text
jadeer-vm <module.jbc> [options] [-- <args>...]
```

`jadeer-vm` 加载一个 `.jbc` 镜像并执行它的入口函数。编译器本身也是一个 `.jbc` 镜像，所以用它运行 stage1 就是在编译程序。统一 `jadeer` 内部正是以这种方式驱动编译器和用户程序。

### jadeer-vm 的选项

| 选项 | 说明 |
|---|---|
| `--entry <名称>` | 入口函数，默认 `main` |
| `--max-steps <n\|unlimited>` | 步数上限；`0` 表示默认值 10,000,000 |
| `--max-depth <n\|unlimited>` | 调用深度上限；`0` 表示默认值 256 |
| `--max-stack-slots <n\|unlimited>` | 栈槽上限；`0` 表示默认值 1,048,576 |
| `--no-builtins` | 注入空的宿主内建表；引用内建的 v3 镜像会加载失败（`missing builtin`，退出 3） |
| `--profile` | 退出时向 stderr 打印一行 `VM-PROFILE ...` 性能计数；与设置 `JADEER_VM_PROFILE=1` 等价，不影响 stdout |
| `--help` | 打印帮助并退出 0 |
| `--version` | 打印 `jadeer-vm 0.3.0` 并退出 0 |

`--max-*` 的取值是十进制数字或字面量 `unlimited`，不接受负数、十六进制或其它写法；同一个选项不能重复；未知选项、缺少值、多余的模块参数都会以退出码 2 报用法错误。`--` 之后的所有 token 都属于程序，VM 自己的选项对程序不可见。

### 运行程序与编译源文件

**运行一个程序：**

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

**编译一个源文件**（运行编译器镜像，把源文件和编译器选项交给它）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
```

`--` 之前是 `jadeer-vm` 自己的选项，之后的内容会原样交给被运行的程序。编译器的参数里，`--emit-jbc` 与 `--sema-root` 在 `--` 之后；直接这样运行 stage1 **不必在仓库根目录执行**（VM 会提供 Unicode 标量表，详见[项目命令](/docs/project-commands/)）。

### 传给程序的参数

程序用 `std.env.args()` 读取 `--` 之后的参数（`Array[String]`，不含程序名，也不含 VM 选项）：

```powershell
.\build\Release\jadeer-vm.exe .\args.jbc -- hello world
```

程序的 `args()` 是 `["hello", "world"]`。`--` 之后的 `--help`、`--entry`、甚至另一个 `--` 都只是普通参数。没有 `--` 或 `--` 后没有参数时，`args()` 为空数组。

### 编译器的选项

下表是 stage1 编译器（也就是 `jadeer-vm` 在 `--` 之后运行的那个程序）接受的选项。它们不是 `jadeer-vm` 的选项；统一 `jadeer` 会在内部把其中需要的选项传给它。

| 选项 | 说明 |
|---|---|
| `<文件.jde>` | 要编译/查看的源文件；位置参数 |
| `--emit-jbc <文件>` | 走完编译流程并写出 `.jbc` 镜像（**仅在完全成功时**写出） |
| `--sema-root <目录>` | 项目模式：把目录作为模块根，加载并链接导入图 |
| `--diagnostics-json <路径>` | 结构化诊断：产出 schemaVersion 1 的 JSON 文档（**仅与 `--emit-jbc` 组合生效**；成功与失败都写） |
| `--parse` | 做语法分析并打印 AST 摘要与语法错误 |
| `--sema` | 做语义分析并打印诊断 |
| `--hir` | 在 Sema 之后降级并打印 HIR |
| `--dump` | 打印完整 AST 文本 |
| `--dump-view <文件>` | 把交互式 AST HTML 写到文件 |
| `--values` | 词法查看模式下额外显示 token 的 `TokenValue` 摘要 |
| `--no-eof` | 词法查看模式下隐藏 `Eof` token |
| `--help` / `-h` | 打印编译器的用法文本并返回（VM 退出码 0） |

- `--diagnostics-json` 是纯追加开关：不配 `--emit-jbc` 时先打印 `--diagnostics-json requires --emit-jbc`，然后继续既有的查看流程，不写 JSON 文件（实测）。
- 直接驱动编译器时，`--sema-root` 只沿入口的 import 图加载模块（实测根目录下另放一个未导入的 `bad_type.jde` 不影响 `hello.jde` 的编译）；统一 `jadeer` 会把 root 下全部 `.jde` 都登记为项目模块（见上方提示），所以两者能看到的诊断范围不同。
- `--parse` 等查看选项不写镜像；只看语法是否通过不能替代 `jadeer check`（完整流水线还包含 Sema、HIR、link 与发射）。

### jadeer-vm 退出码与编译结果

| 退出码 | 含义 |
|---|---|
| 0 | 成功（被运行的程序正常结束，**包括以编译失败结束的 stage1**） |
| 1 | 未捕获的异常（语言异常与宿主异常都在此列） |
| 2 | 用法错误（未知选项、缺值、无效的数字、重复选项、没有模块参数等） |
| 3 | 模块加载失败（文件不存在、版本不支持——加载器只接受 v3、镜像损坏、`--no-builtins` 下缺内建、缺少扩展等） |
| 4 | 入口解析失败（找不到入口函数，或入口函数带参数） |
| 5 | 运行时错误（`range`、`not-found`、`div-zero`、`vm-stack-overflow`、`step-limit`、`deadlock` 等） |

:::warning 直接经 jadeer-vm 运行 stage1 时，编译失败不改变退出码
编译器作为普通 Jadeer 程序运行：它完成编译（成功或失败）后正常返回，因此 VM 退出码仍是 0；编译失败只是不写出 `.jbc`。编译器自己的参数写错也一样，VM 仍以 0 结束。直接调用时可以用 `--diagnostics-json <路径>` 读取文档的 `ok` 字段判断成败，或检查 stdout 中是否出现 `JBC: wrote`：

```powershell
$out = & .\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\app.jde --emit-jbc .\app.jbc --diagnostics-json .\app.json 2>&1
if ($out -notmatch 'JBC: wrote') { throw "编译失败" }
```

**推荐用统一 `jadeer build/check/run`**：它会校验诊断文档并返回明确的退出码（编译失败 = 4），且不会把旧 `.jbc` 当作本次成功产物。
:::

## jadeer-jbc

```text
jadeer-jbc <subcommand> <module.jbc> [options]
```

`jadeer-jbc` 只检查镜像，**从不执行**其中的代码。退出码表里有一个保留的空位（1），不要把它当成“镜像无效”。

### jadeer-jbc 的子命令

| 子命令 | 输出 |
|---|---|
| `info` | 镜像头（`image`、`size`、`format`、`flags`、`checksum`）、`pool`、`root`、`module` 行，`counts:` 行，以及 `functions:` / `classes:` / `globals:` 清单 |
| `validate` | 权威校验：加载整个镜像并检查结构，合法时输出 `valid <镜像路径>`，退出 0 |
| `dump` | 完整的常量池、函数反汇编与全部元数据；接受下面的显示上限选项 |

`--help` 写在子命令之后（例如 `jadeer-jbc validate --help`）打印的仍是**整份通用帮助**，并没有单独的子命令帮助。

### jadeer-jbc 的选项

| 选项 | 适用 | 说明 |
|---|---|---|
| `--max-depth <n>` | 仅 `dump` | 值的内联显示深度，`0`–`1024`，默认 4 |
| `--max-items <n>` | 仅 `dump` | 容器内联显示的元素个数，`0`–`1048576`，默认 8 |
| `--max-string <n\|unlimited>` | 仅 `dump` | 字符串的显示长度（字节），默认 64；`unlimited` 不截断 |
| `--help` | 全部 | 打印通用帮助并退出 0 |
| `--version` | 全部 | 打印 `jadeer-jbc 0.3.0` 并退出 0 |

只读子命令 `info` / `validate` 不接受 `dump` 的三个显示选项；`info hello.jbc --max-string 5` 会报 `jadeer-jbc: option '--max-string' is not valid for subcommand 'info'`（退出码 2）。

### jadeer-jbc 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（`validate` 表示镜像合法） |
| 1 | 保留，当前未使用 |
| 2 | 用法错误（未知子命令、未知/重复选项、缺值、越界或非数字的取值等） |
| 3 | 文件或加载错误：读不到文件，或不支持的 `.jbc` 版本（工具只读 v3；v1/v2 镜像报 `unsupported .jbc version N (this tool reads .jbc v3 only)`）、`missing builtin`、`missing extension` 等加载层拒绝 |
| 4 | 镜像无效（版本头可识别，但字节码内容校验失败） |
| 5 | 工具内部错误（输出失败或内存不足） |

### jadeer-jbc 示例

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-jbc.exe info .\hello.jbc
.\build\Release\jadeer-jbc.exe dump .\hello.jbc --max-string unlimited
```

`validate` 实际输出：

```text
valid .\hello.jbc
```

`info` 对一个最小 hello 镜像的完整输出（大小、计数随程序而变）：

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

`dump .\hello.jbc` 对这个最小镜像的完整输出（`--max-string` / `--max-items` / `--max-depth` 只影响显示上限，不改写镜像）：

```text
image: .\hello.jbc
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

对 `stage1.jbc` 运行 `info` 会列出全部函数、类与全局变量，输出很长；需要时只截取开头即可，不要把它当成固定不变的统计表。

## 直接驱动编译器时的输出

### 编译阶段日志

用 `jadeer-vm` 运行 stage1 编译源文件时，编译器会在 stdout 依次报告每个阶段的结果。以下是一条实际的成功输出（`hello.jde` 的内容是 `func main() -> void:` 与 `    print("Hello, Jadeer!")`）：

```text
file: .\hello.jde
chars: 49 tokens: 16 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 187 functions 1 classes 0
```

| 行 | 含义 |
|---|---|
| `file:` | 正在编译的文件（按传入的拼写） |
| `chars:` … `errors:` | 词法分析的字符数、token 数、词法错误数 |
| `comments:` | 注释的数量 |
| `SEMA: diagnostics` | 语义分析发现的诊断数 |
| `JBC: wrote` | 镜像已写出，以及它的大小与内容统计。项目模式这一行还会带有 `modules N`、`enums N` 与 `entry <入口模块>`，例如 `JBC: wrote .\hello\app\main_direct.jbc bytes 1102 modules 5 functions 5 classes 0 enums 0 entry app.main` |

失败时这一行会变成阶段对应的提示并且不写出镜像，例如 `JBC: skipped due to Sema diagnostics`、`SEMA/HIR/JBC: skipped due to lex/parse errors`、`JBC: skipped due to link errors`，或项目模式下入口不在 root 内时的 `JBC: skipped: entry file is not under --sema-root: <入口>`。统一 `jadeer` 在成功时不会把这些日志混入程序输出；失败时只输出下面“人类可读输出”一节的规范诊断行。

### 编译器自带的人类可读诊断

直接驱动编译器时，词法、语法、语义与发射错误都打印在 **stdout**（不是 stderr），每条诊断前面有两个空格。统一 `jadeer` 则把它们转换成上面的规范格式并写到 stderr。常见形态：

```text
  LEX ERROR: UnclosedDelimiter unclosed delimiter 2 10
  PARSE ERROR: ExpectedToken expected token 3 1
  SEMA ERROR: TypeMismatch cannot assign String to int 2 5
  SEMA ERROR: bad_type TypeMismatch cannot assign String to int 2 5
  JBC ERROR: print argument type '' is not supported by dynamic print (supported: String, int, bool, Null and their nullable String?/int?/bool? forms)
```

- 词法/语法：`LEX ERROR:` / `PARSE ERROR:` 后依次是代码、说明、行、列（1 基）。有语法错误时会打印 `SEMA/HIR/JBC: skipped due to lex/parse errors` 并跳过后续阶段。
- 语义：单文件模式是 `SEMA ERROR: <代码> <说明> <行> <列>`；项目模式在代码前多一个**模块名**（上例中的 `bad_type`）。有语义错误时打印 `JBC: skipped due to Sema diagnostics`，不生成镜像。
- 发射：`JBC: errors <N>` 之后每条是 `  JBC ERROR: <说明>`。在 JSON 文档里它们是 `phase="emit"`、`code="EmitError"`、`module=""`，没有 `file`/`span`。
- 链接：`LINK: errors <N>` 之后每条是 `  LINK ERROR: <说明>`；JSON 里对应 `phase="link"`、`code="LinkError"`。

这些阶段诊断和统一 `jadeer` / `--diagnostics-json` 使用的是同一批诊断；脚本消费请优先用结构化 JSON。

## 运行时错误

编译通过之后，问题会在程序运行时出现。它们不再输出诊断，而是直接终止程序。错误信息显示在 stderr 上，最后一行指出发生错误的函数与行号。

### 虚拟机 runtime error

由虚拟机本身检查出的问题，`jadeer-vm` 退出码为 **5**（经统一 `jadeer run` 后仍为 **5**），格式为 `jadeer-vm: runtime error <名称> at <函数>:<行>`：

| 名称 | 常见原因 |
|---|---|
| `range` | 数组下标越界等（如长度为 1 的 `xs` 取 `xs[5]`） |
| `bad-value` | 数组的负下标越界（如 `xs[-1]`）等 |
| `not-found` | 读取字典中不存在的键 |
| `div-zero` | 整数除以零，或对零取余 |
| `vm-stack-overflow` | 递归太深，超出调用深度上限 |
| `step-limit` | 超出步数上限（例如无限循环；使用事件循环时所有任务的指令合计计入同一个预算） |
| `deadlock` | 事件循环里没有任务能推进：等待关系成环，例如任务等待它自己（`at main$async:0`） |

实测例子：`xs[5]`（当 `xs` 长度为 1）输出 `jadeer-vm: runtime error range at main:0`；`xs[-1]`（`xs` 为 `Array[int]`）输出 `jadeer-vm: runtime error bad-value at main:0`；`1 // 0` 输出 `jadeer-vm: runtime error div-zero at main:0`；从字典读取不存在的键输出 `jadeer-vm: runtime error not-found at main:0`；无限递归输出 `jadeer-vm: runtime error vm-stack-overflow at down:0`。这里的 `:0` 是错误记录里的行号，当前实现中可能为 0。

:::warning 字符串下标越界是宿主异常，不是 VM 的 range
字符串的 `[]` 越界不走虚拟机错误通道。实测 `var s: String = "abc"` 时，`s[5]` 与 `s[-1]` 都输出：

```text
Uncaught HostRange: str.at: range
  at main:0
```

并以 **1** 退出（`jadeer-vm` 与统一 `jadeer run` 结果相同）。这是字符串内建抛出的宿主异常：可用 `except HostRange` / `except HostError` 捕获（`finally` 仍会执行）；未捕获时退出码 1。详见下方「宿主异常」。
:::

### 未捕获的语言异常

程序显式 `raise` 的语言异常未被捕获时，输出 `Uncaught <Class>[: <message>]`、下一行 `  at <fn>:<line>`，如果有 cause 链还会逐级输出 `Caused by:`。`jadeer-vm` 与统一 `jadeer run` 都以 **1** 退出。实测（第 2 行 `raise ValueError.new("boom")`）：

```text
Uncaught ValueError: boom
  at main:2
```

详见[异常处理](/docs/exceptions/)。

### 宿主异常

内建函数与字符串等宿主操作的失败是另一类通道：它们抛出**宿主异常**（`HostBadArg`、`HostRange`、`HostNotFound`、`HostIO`、`HostInvalidUtf8` 等），基类是 `HostError`。它们**可以**被 `except Host*` / `except HostError` 捕获；若未被捕获，`jadeer-vm` 与统一 `jadeer run` 都以 **1** 退出。格式为 `Uncaught Host<类别>: <来源>: <原因>`，下一行同样是 `  at <fn>:<line>`：

```text
Uncaught HostBadArg: conv.int: bad-arg
  at main:2

Uncaught HostRange: str.at: range
  at main:0

Uncaught HostRange: arr.pop_at: range
  at main:0

Uncaught HostNotFound: fs.read_text: not-found
  at main:0
```

| 类别 | 实测来源示例 |
|---|---|
| `HostBadArg` | `int("abc")` → `conv.int: bad-arg` |
| `HostRange` | 字符串下标越界 `s[5]` / `s[-1]` → `str.at: range`；对只有一个元素的数组调用 `pop_at(5)` → `arr.pop_at: range` |
| `HostNotFound` | 读取不存在的文件 → `fs.read_text: not-found` |
| `HostInvalidUtf8` | 读取内容不是合法 UTF-8 的文件 → `fs.read_text: invalid-utf8` |

宿主异常进入 `try` 时同样执行 `finally`，并可由 `except Host*`（如 `except HostBadArg`）或基类 `except HostError` 接住；`except ValueError` / `except Exception` 接不住它们。例如把 `int("abc")` 放进 `try`、`except ValueError` 并在 `finally` 打印，实测 stdout 只有 `finally`，随后仍以 `Uncaught HostBadArg: conv.int: bad-arg` 和退出码 1 结束；把它换成 `except HostError as e` 就会进入处理器（打印 `宿主异常: conv.int: bad-arg`），`finally` 后程序继续执行、退出码 0。字符串下标越界放进 `try`、`except Exception` 也同样跳过 `except`（stdout 只有 `finally`），写 `except HostRange` 才能接住。详见[异常处理](/docs/exceptions/)。

:::tip 两种格式的区别
看到 `jadeer-vm: runtime error …` 说明是虚拟机检查出的问题（`jadeer-vm` 退出码 5）；看到 `Uncaught …` 说明是程序抛出的语言异常或内建抛出的宿主异常（退出码 1）。两者的原因名称可能相同（例如 `range` 与 `not-found`）：数组越界是 VM 的 `range`（退出 5），字符串下标越界是宿主 `HostRange`（退出 1）；字典缺键是 VM 的 `not-found`（退出 5），读不到文件是宿主 `HostNotFound`（退出 1）。经统一 `jadeer run` 运行时，编译失败是 4，这两类运行期失败仍是 5 与 1。
:::

:::note 缺少返回值会在编译期报错
声明了返回值却存在某条可达路径没有 `return` 时，编译器以 `MissingReturn` 拒绝（不生成镜像）。实测消息为 `function 'sign' may fall through without returning a value`，`span` 落在函数名上；读取未确定赋值的局部变量则报 `UnassignedLocal`。

```jadeer
func sign(n: int) -> String:
    if n > 0:
        return "正"
    # 缺少其他情况的返回值：Sema 报 MissingReturn
```
:::

## 诊断码速查

以下代码都可以在 `jadeer check <文件> --json` 的 `diagnostics[].code` 中搜索到。诊断的完整语义与可运行示例见各特性页。

### 通用诊断

| 代码 | 常见原因 | 解决方法 |
|---|---|---|
| `TypeMismatch` | 两个类型不兼容 | 检查赋值两侧、实参与形参、返回值的类型 |
| `CallArgumentCount` | 实参个数或关键字绑定不对 | 补齐或删去参数，检查省略的必填参数 |
| `CallArgumentType` | 实参类型不对 | 转换为形参要求的类型 |
| `InvalidParameterList` | 参数表形状不对（默认值、`out`、`*args`、`**kwargs` 的顺序或重复） | 按普通/`out` 参数、默认参数、`*args`、`**kwargs` 的顺序排列 |
| `NotConstantExpression` | 默认参数值不是允许的常量表达式 | 改用字面量、`const`、枚举成员或常量运算 |
| `DuplicateArgument` | 同一个参数被绑定多次 / `out` 位置重复 | 删除重复实参，或换一个可写变量 |
| `UnknownKeywordArgument` | 关键字实参的名字不在形参表中 | 检查参数名拼写；内建函数不接受关键字实参 |
| `InvalidSpreadArgument` | `*` / `**` 展开的操作数类型不对，或目标不接受展开 | 只对 Array/Tuple 用 `*`、对 `Dictionary[String, T]` 用 `**`；内建不接受展开 |
| `InvalidOutArgument` | `out` 实参不是可写左值、目标没有 `out` 形参，或 `out` 与展开混用 | 传可写变量/字段/下标，并确认形参声明为 `out` |
| `OutParameterUnassigned` | `out` 形参在某个正常返回路径没有赋值 | 每条返回路径都先给 `out` 形参赋值 |
| `UndefinedName` | 找不到这个名字 | 检查拼写，或确认已经导入 |
| `UninitializedField` | 类的字段缺少初始值 | 为每个字段写上初始值 |
| `AssignToTuple` | 给元组元素赋值 | 改用数组 |
| `TupleIndexNotConstant` | 元组下标不是常量 | 用字面量或 `const` 作为下标 |
| `TupleIndexOutOfBounds` | 元组下标越界 | 检查元组的长度 |
| `NotIndexable` | 对不能索引的类型使用下标 | 集合请遍历，不要用下标 |
| `NullableAccess` | 对可空值取下标或调用方法 | 先判断是否为 `null` |
| `InvalidOperator` | 运算符不适用于该类型（例如对可空值做算术） | 先收窄可空值，或换用支持该类型的运算 |
| `UnsupportedSemanticFeature(TupleIteration)` | 用 `for` 遍历元组 | 用下标或索引循环逐个访问 |
| `ConstTypeNotAllowed` | 用容器作为 `const` | 改用 `var` |
| `MixedBraceLiteral` | 花括号里混用了键值对与单个值 | 字典全部写 `键: 值`，集合全部写单个值 |
| `MissingReturn` | 非 `void` 函数有可达路径没有返回值 | 为每条路径补上 `return` |
| `UnassignedLocal` | 读取了尚未确定赋值的局部变量 | 在读取前给变量赋值 |
| `UnresolvedImportName` | 被导入的模块没有导出这个名字 | 检查模块路径与导出的名称（实测消息：`module 'lib.greet' does not export 'nope'`） |
| `ImportCycle` | 模块循环导入 | 把共用的定义移到第三个模块 |
| `EntryOutsideSemaRoot` | 入口不在 `--sema-root` 下（`phase="hir"`，无 `file`/`span`） | 让入口与 root 使用同一拼写前缀，或把入口放进 root |

`MissingReturn` 的实测消息是 `function 'sign' may fall through without returning a value`；`UndefinedName`、`TypeMismatch`、`MixedBraceLiteral`、`UnsupportedSemanticFeature(TupleIteration)`、`UnresolvedImportName`、`ImportCycle`、`EntryOutsideSemaRoot` 的代码与位置都在本页的 JSON / 输出示例中出现过。

### 泛型、抽象类与 trait / interface

- 泛型：`TypeArgumentCount`、`TypeArgumentBoundMismatch`、`TypeParamNameConflict`、`TypeParamBoundCycle`、`InvalidTypeParamBound`、`ClassTypeParamInStaticMember`、`TypeParamNotAllowed`、`InvalidTypeParamUse`。
- 抽象类、trait 与 interface：`InstantiateAbstractClass`、`UnimplementedAbstractMethod`、`AbstractMethodNotAllowed`、`InvalidAbstractMethod`、`TraitMemberConflict`、`TraitUseCycle`、`DuplicateTraitUse`、`UnknownTrait`、`InvalidTraitUse`、`InterfaceNotSatisfied`、`InterfaceImplementationMismatch`、`InvalidExplicitInterfaceImplementation`、`InstantiateInterface`、`DuplicateInterface`、`InterfaceMemberConflict`、`InvalidInterfaceParent`、`InvalidImplementedType`、`InvalidInterfaceMember`。

含义与例子见[泛型与抽象类型](/docs/generics-abstractions/)。

### 模式匹配

`MatchNotExhaustive`（match 不穷尽）、`UnreachableMatchArm`（不可达臂）、`PatternTypeMismatch`（模式或子模式与静态类型不符）、`PatternBindingMismatch`（OR 分支绑定了不同名字/类型）、`DuplicatePatternBinding`（同一臂重复绑定）、`GuardMustBeBool`（守卫不是非可空 `bool`）、`InvalidClassPatternType`（类模式头非法）、`InvalidClassPatternField`（指定字段不是实例字段）。

其余情况复用既有码，例如 `UndefinedName`、`UnknownMember`、`UnknownType`、`ReservedName`、`TypeArgumentCount`、`InvalidOperator`、`MissingReturn`、`UnassignedLocal`、`BreakOutsideLoop`。规则见[模式匹配](/docs/match-case/)。

### 上下文管理 with

| 诊断码 | 触发条件 |
|---|---|
| `InvalidContextManager` | 管理器表达式的静态类型不是带 `_enter` / `_exit` 的用户类（如标量、容器、接口、未收窄的可空值、`any`） |
| `InvalidEnterHook` | `_enter` 不是零显式参数的实例方法 |
| `InvalidExitHook` | `_exit` 不是恰好接受一个 `BaseException?` 参数、返回 `bool` 的实例方法 |

其余情况复用 `ReservedName`（别名叫 `_`）、`DuplicateDeclaration`（同名别名）、`TypeMismatch`、`UndefinedName`、`MissingReturn`；给 `with` 的别名赋值、做 `+=` 或把它作为 `out` 实参，会报 `AssignToConst`。规则见[上下文管理 with](/docs/with/)。

### 闭包、lambda 与 Callable

| 诊断码 | 触发条件 |
|---|---|
| `CaptureNotInitialized` | lambda 捕获的局部变量/参数在 lambda 字面量求值点不是确定赋值 |
| `CaptureOutParameter` | lambda 捕获了外层 `out` 形参 |
| `UnsupportedCallableSignature` | 被引用的函数/方法带默认值、`*args`、`**kwargs` 或 `out` 形参（只允许普通必填位置形参目标） |

其余情况复用既有码，例如 `InvalidCallableTarget`、`NullableAccess`、`InvalidOutArgument`、`TypeArgumentCount`、`NotConstantExpression`、`InvalidClassPatternType`、`InvalidOperator`、`ConditionMustBeBool`、`UnhashableDictionaryKey`、`UnhashableSetElement`、`TypeMismatch`、`NullLiteralNotAllowed`、`PatternTypeMismatch`、`InvalidTypeTest`、`UndefinedName`、`ReturnTypeMismatch`、`InvalidRaiseOperand`。说明见[闭包与函数值](/docs/closures/)。

### signal 信号

| 诊断码 | 触发条件 | span |
|---|---|---|
| `SignalHandlerMismatch` | 静态可解析 handler 的签名与 signal 参数不符（参数个数、逐位类型、含 `out`、返回非 `void`、非普通参数） | handler 实参表达式 |
| `InvalidSignalUse` | signal 成员用于值位置，或四个操作名出现在非直接调用位置 | signal 名 |

其余情况复用既有码，例如 `InvalidParameterList`（signal 形参带默认值、`out`、`*args`、`**kwargs`）、`MissingType`（signal 形参缺显式类型）、`DuplicateMember`、`TraitMemberConflict`、`InterfaceMemberConflict`、`InterfaceNotSatisfied`、`InterfaceImplementationMismatch`、`CallArgumentCount`、`CallArgumentType`、`InvalidSpreadArgument`、`UnknownKeywordArgument`、`InvalidOutArgument`、`NullableAccess`、`UnknownMember`、`UnknownType`、`UnsupportedCallableSignature`、`InvalidCallableTarget`。规则见[signal 信号](/docs/signal/)。

### 异步

| 诊断码 | 触发条件 | span |
|---|---|---|
| `TaskDiscarded` | `Task[...]` 类型的表达式被当作独立的表达式语句丢掉（`job();`、`sleep(1);`） | 该表达式 |
| `InvalidAwaitTarget` | `await` 的操作数不是非空的 `Task[T]`（`await 5`、`await sig`、`await` 一个 `Callable` 或 `any`） | `await` 的操作数 |
| `NullableAccess` | `await` 一个未收窄的 `Task[T]?` | `await` 的操作数 |
| `InvalidAwaitPlacement` | `await` 出现在 `_init`、字段或模块级初始化器、参数默认值或 lambda 体中 | `await` |
| `AsyncModifierNotAllowed` | 有函数体的函数或普通类的方法写了 `async` | `async` |
| `OverrideCoroutineMismatch` | 覆写方法、接口实现或 trait 复制的方法改变了原方法的协程性 | 方法名 |
| `CoroutineOutParameter` / `CoroutineVariadicUnsupported` | 协程声明了 `out` 形参 / `*args`、`**kwargs` | 形参 |

`spawn[T](...)` 是泛型内建：类型实参缺失或与任务类型不符时报 `TypeArgumentCount` / `CallArgType`，实参个数、关键字、展开与 `out` 的错误沿用调用诊断（`CallArity`、`UnknownKeywordArgument`、`InvalidSpreadArgument`、`InvalidOutArgument`）。把 `Task` 当条件、字典键、做 `is` / `as` 或访问成员，分别得到 `InvalidCondition`、`UnhashableDictionaryKey`、`InvalidTypeTest`、`UnknownMember`。写成 `import std.async` 报 `UnsupportedSemanticFeature(StdNamespace)`；导入不存在的名字报 `UnresolvedImportName`。

### 扩展

| 诊断码 | 触发条件 | span |
|---|---|---|
| `MissingExtension` | 源码导入了没有已安装扩展声明的 `std.<模块>`；消息列出查找过的目录 | 导入语句 |
| `InvalidExtensionManifest` | 查找路径上的某个 `jadeer-extension.json` 无法解析、`manifest_version` / `abi_version` 不是 1，或缺字段 | 与导入位置无关，任何编译都会报 |
| `UnresolvedImportName` | 导入了扩展模块里不存在的函数 | 导入语句 |

## 编辑器里的诊断（最小 LSP）

VS Code 工具包 **0.11.0**（默认 `jadeer.lsp.enabled=true`）内置的最小 LSP 把本页的 `jadeer check <entry> [--sema-root <root>] --json` 作为唯一诊断来源：只读 stdout 的 `schemaVersion 1` 文档（仅 exit 0/4），不传 `--diagnostics-json` / `-o`，不解析 stderr，不写用户项目树；未保存缓冲在临时影子工作区检查。native 的 `span` 是 1-based Unicode 标量列，编辑器位置是 0-based UTF-16，由服务器按快照文本精确换算（emoji / 非 BMP / CRLF / 跨行 span 均有测试）。诊断只发布给触发文档（跨模块诊断 v1 不汇总）；服务器不改 CLI，CLI 本身的命令、退出码、`schemaVersion 1` 字段、排序与人类输出**不变**。详见 [VS Code 工具包与最小 LSP](/docs/vscode-lsp/)。

## 调试建议

1. **先看第一条诊断。** 后面的错误常常是第一条引起的。
2. **用 `jadeer check <entry.jde> --json` 看结构化诊断。** `phase`、`code`、`file`、`span` 可以直接被脚本或编辑器消费；需要文件时加 `--diagnostics-json <路径>`。
3. **需要分阶段查看时用编译器的 `--parse` / `--sema` / `--hir`。** 它们只运行到指定阶段；直接经 `jadeer-vm` 运行 stage1（任意 cwd 均可）并把这些选项放在 `--` 之后，别忘了带上 `--entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited`。这些阶段输出是给人看的文本，不是稳定 JSON。
4. **运行时错误时，缩小输入。** 用最小的数据复现问题；需要区分是 VM 错误还是未捕获异常时，看 stderr 是否以 `jadeer-vm: runtime error` 开头（退出码 5）还是 `Uncaught` 开头（退出码 1）。
5. **想看字节码实现**时用 `jadeer-jbc dump <镜像>`；想验证镜像是否合法用 `jadeer-jbc validate <镜像>`。

相关阅读：[项目命令 new / init](/docs/project-commands/) · [项目结构](/docs/project-structure/) · [标准库](/docs/stdlib/) · [异常处理](/docs/exceptions/) · [VS Code 工具包与最小 LSP](/docs/vscode-lsp/) · [路线图与限制](/docs/roadmap/) · [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)
