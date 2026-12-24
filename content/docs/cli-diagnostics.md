---
title: 工具与诊断
description: 统一 jadeer 命令、结构化诊断 JSON、jadeer-vm 与 jadeer-jbc 的命令行参考，以及常见诊断信息速查。
section: 工程与参考
order: 1
updated: 2026-12-23
---

Jadeer 提供三个命令行工具：

- **`jadeer`**：统一入口，`new` / `init` / `build` / `run` / `check`；负责创建项目、定位工具链、编译、报告退出码与结构化诊断；
- **`jadeer-vm`**：加载并运行 `.jbc` 镜像（编译器本身也是一个 `.jbc` 镜像）；
- **`jadeer-jbc`**：只读地检查字节码镜像。

日常使用推荐 `jadeer`；后两者是底层工具，契约与行为保持不变。

## 统一 `jadeer` 命令

```text
jadeer new <path>            # 新建项目目录 + main.jde（仅 -h/--help）
jadeer init [path]           # 初始化已有目录（默认当前目录；仅 -h/--help）
jadeer build <entry.jde> [-o <out.jbc>] [--sema-root <dir>] [--diagnostics-json <path>]
jadeer check <entry.jde> [--sema-root <dir>] [--json] [--diagnostics-json <path>]
jadeer run   <entry.jde> [--sema-root <dir>] [--diagnostics-json <path>] [-- <program args>...]

jadeer --help | -h
jadeer --version            # jadeer 1.0.0
```

`jadeer` 是用 C11 编写的原生可执行文件（`runtime-native/tools/jadeer.c`，构建产物 `build\Release\jadeer.exe`），不依赖 Rust、Node 或任何第三方库。它会在**任意 cwd** 下工作：默认从可执行文件目录及其祖先目录定位 `stage1.jbc` 与 `jadeer-vm`；Unicode 标量资源由 `jadeer-vm.exe` 内置（真实 `compiler/src/lexer/unicode_scalars.txt` 存在时优先，否则按算法合成），**不再需要源码根**。`JADEER_STAGE1` / `JADEER_VM` 可显式覆盖；`JADEER_SOURCE_ROOT` 仅作旧布局覆盖。

`new` / `init` 是最小、非交互的项目创建命令：只生成 90 字节的 `main.jde` 模板，不生成 `.git`/清单、不联网、不启动编译器或 VM，只接受 `-h`/`--help`。参数解析见[项目命令](/docs/project-commands/)。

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

# 多模块项目：入口必须在 --sema-root 之下
.\build\Release\jadeer.exe run .\app\main.jde --sema-root .\app -- arg1 arg2
.\build\Release\jadeer.exe check .\app\main.jde --sema-root .\app --json
```

### 选项

| 选项 | 适用 | 说明 |
|---|---|---|
| `-o <out.jbc>` | `build` | 输出路径；缺省为入口 `.jde` → `.jbc`（同目录）。`-o` 不能等于入口或 `--diagnostics-json` 路径 |
| `--sema-root <dir>` | 全部 | 项目模式：把 `<dir>` 作为模块根加载整个导入图；入口必须按词法位于 `<dir>` 之下 |
| `--json` | `check` | 把诊断 JSON 文档原样写到 stdout（仅此内容；stderr 为空） |
| `--diagnostics-json <path>` | 全部 | 在编译结束（退出码 0 或 4）时把诊断 JSON 文档写到 `<path>`；退出码 2/3 不写 |
| `-- <program args>...` | `run` | `--` 之后的 token 原样作为程序参数（可为 0 个）；不再被 `jadeer`/VM 解释 |
| `--help` / `-h` | 全部 | 帮助；`--version` 仅顶层 |

选项可出现在入口之前或之后（GNU 风格可交错），但不支持 `--opt=value`；同一选项重复出现是用法错误。选项值可以是 `-`（它就是普通文件名，不是标准流）。

`new` / `init` 没有其它选项：`--name`、`--template`、`--force`、`--no-git`、`--quiet`、`--json` 等均不识别（用法错误，退出码 2）；`--` 也不是它们的选项终止符。具体诊断、退出码与 stdout/stderr 断言见[项目命令](/docs/project-commands/)。

### 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（`build` 已发布产物；`check` 无 error 诊断；`run` 程序正常结束） |
| 1 | `run`：程序以未捕获异常结束（VM 退出码 1，原样传播） |
| 2 | 用法/参数错误（两行 stderr：`jadeer: usage error: …` 与 try 提示） |
| 3 | 环境/工具链/输入/内部 I/O 错误（工具链缺失或无效、入口缺失、`--sema-root` 不是目录、写盘失败、编译器未产出合法诊断文档等） |
| 4 | 编译失败：编译器给出了合法诊断文档且 `ok=false`（lex/parse/sema/hir/link/emit） |
| 5 | `run`：运行期失败（VM 退出 3/4/5、异常终止等映射为 5） |

- `run` 的**编译失败固定为 4**，运行期失败为 **1 或 5**，二者不重叠。
- 退出码 4 时**不会**创建或修改 `.jbc` 输出：目标原本不存在则仍不存在，原本存在则字节不变（`build` 用同目录临时文件 + 原子替换发布）。退出码 3 也不会发布 `.jbc`。
- `build` 成功时 stdout 仅一行 `jadeer: built <输出路径>`；`check` 人类模式成功时为 `jadeer: check ok: <入口>`；`run` 只透传程序输出。

### 工具链定位

| 环境变量 | 覆盖对象 |
|---|---|
| `JADEER_STAGE1` | `stage1.jbc` 路径 |
| `JADEER_VM` | `jadeer-vm` 可执行文件路径 |
| `JADEER_SOURCE_ROOT` | 可选：旧布局源码根（含 `compiler/src/lexer/unicode_scalars.txt`） |

未设置时默认按可执行文件所在目录（`build\Release`）及其祖先目录搜索（如 `build\Release\jadeer.exe` → `build\selfhost\stage1.jbc`、同目录 `jadeer-vm.exe`）。显式覆盖一旦设置即必须有效，无效会退出 3，**不会**静默回退；空字符串视为未设置。

**运行时垃圾回收变量（2026-12-24 起，由 `jadeer_rt` 在创建运行时实例时读取；与上面的工具链定位变量不同，无效取值静默回退默认）**：

| 环境变量 | 取值 | 作用 |
|---|---|---|
| `JADEER_GC_DISABLE` | `1` / `true` / `on` / `yes` | 关闭自动 GC（回到旧行为：正常运行不回收；`j_gc_collect`/stress 仍可用） |
| `JADEER_GC_THRESHOLD` | 十进制整数，可带 `K` / `M` / `G` 后缀 | 自动回收的对象数下限（默认 53,000；t8 性能修复前为 65,536） |
| `JADEER_GC_BYTES` | 同上 | 自动回收的记账字节下限（默认 256 MiB） |
| `JADEER_GC_DEBUG` | `1` 或 `stats` | 运行时销毁时向 stderr 打印一行 GC 统计（仅诊断） |

这些变量会同时作用于 `jadeer build/run` 启动的编译器子进程与程序子进程；随仓库发布的脚本与 CI 不设置它们。

**Unicode 标量资源与源码根（2026-12-23 起）**：`jadeer-vm.exe` 在 `std.fs.read_text` 读取 `compiler/src/lexer/unicode_scalars.txt` 且真实文件不存在时，按算法合成 4,382,592 字节的标量表（SHA-256 `e0a7693f…6847e`）；真实文件存在时优先读取真实文件；真实路径为目录/非法 UTF-8/不可读等错误照旧传播，只有 not-found 才回退。只有 `std.fs.read_text` 有此回退（`std.fs.read_bytes` / `write_text` / `write_bytes` 没有；`std.fs` 不向用户源码导出 `exists`/`is_dir`/`list_dir`，它们只是宿主内建）。因此：

- `jadeer` 找不到源码根时**不再报错**：以调用方 cwd 作为编译器子进程 cwd（`run` 的程序子进程仍为调用方 cwd）。
- 若 `JADEER_SOURCE_ROOT` 显式有效，或可执行文件祖先中存在旧源码根，则仍像以前一样把编译器 cwd 设为该根并优先读真实文件（旧布局/旧种子兼容）。
- `jadeer-vm.exe` 可在任意 cwd 直接运行 stage1 编译含 `\x`/`\u`/`\U` 转义的源码，不需要 `compiler/src`。
- 新 `jadeer.exe` 配旧 `jadeer-vm.exe` 且没有源码根时：编译失败、退出码 3、`jadeer: error:`（并给出更新 `jadeer-vm.exe` 或设置 `JADEER_SOURCE_ROOT` 的提示）；不会静默成功。



### 结构化诊断 JSON（schemaVersion 1）

`jadeer check <entry.jde> --json` 把文档原样写到 stdout；`--diagnostics-json <path>` 在编译结束（退出码 0 或 4）时把同一份文档写到文件。成功时是合法的**空诊断文档**：

```json
{"schemaVersion":1,"ok":true,"entry":"C:\\work\\hello.jde","mode":"single","semaRoot":null,"module":"hello","summary":{"errors":0,"warnings":0,"notes":0,"total":0},"diagnostics":[]}
```

失败时 `ok=false` 且带诊断，例如：

```json
{
  "schemaVersion": 1,
  "ok": false,
  "entry": "C:\\work\\sema_err.jde",
  "mode": "single",
  "semaRoot": null,
  "module": "sema_err",
  "summary": {"errors": 1, "warnings": 0, "notes": 0, "total": 1},
  "diagnostics": [
    {
      "severity": "error",
      "phase": "sema",
      "code": "UndefinedName",
      "message": "undefined name 'undefined_name'",
      "module": "sema_err",
      "file": "C:\\work\\sema_err.jde",
      "span": {"startLine": 2, "startColumn": 11, "endLine": 2, "endColumn": 25}
    }
  ]
}
```

（实际输出是**紧凑单行 UTF-8 JSON + 末尾 LF**，键序固定；上面为便于阅读而缩进。）

- **顶层**：`schemaVersion`（固定 1）、`ok`（`true` ⇔ `summary.errors == 0`）、`entry`、`mode`（`single` / `project`）、`semaRoot`（单文件模式为 `null`）、`module`（入口模块名；项目模式为点分模块名）、`summary{errors,warnings,notes,total}`、`diagnostics`。
- **每条诊断**：`severity`（`error`/`warning`/`note`；v1 只产生 `error`）、`phase`（`lex`/`parse`/`sema`/`hir`/`lower`/`link`/`emit`）、`code`（原始 code，如 `UndefinedName`、`UnterminatedString`、`ExpectedToken`、`ImportCycle`；字符串型错误用 `EmitError`/`LinkError`）、`message`、`module`（无法归属时为 `""`），以及可选的 `file`、`span{startLine,startColumn,endLine,endColumn}`（1 基、按 Unicode 标量计列、左闭右开，原样取自编译器既有 Span）。
- **不伪造位置**：只有持有真实源码 Span 的诊断才输出 `span`；`ImportCycle` 的占位哨兵不输出；emitter/link 的字符串错误没有 `file`/`span`，`module=""`。项目模式依赖模块的 lex/parse 诊断保留原始 `phase` 与 `code`（不会出现笼统的 `"Lexical"`）。
- **项目模式入口不在 `--sema-root` 下** 时产生唯一诊断 `phase="hir"`、`code="EntryOutsideSemaRoot"`、`module=""`、无 `file`/`span`、`message="entry file is not under --sema-root: <entry>"`，退出码 4。
- **排序**：按 `module`（非空在前，UTF-8 字节序）→ 有 `span` 在前 → 起点/终点行列 → phase 顺序（lex,parse,sema,hir,lower,link,emit）→ `code` → `message` 稳定排序；同一输入重复运行逐字节相同。
- **转义**：`"`、`\` 与控制字符按 JSON 规则转义（`\n` 等短转义、其余 `\u00xx` 小写）；非 ASCII 按 UTF-8 原样输出。

:::tip 在脚本中使用
下面的 PowerShell 片段演示了如何用 `check --json` 判断编译结果并取出第一条错误的代码与位置：

```powershell
$doc = & .\build\Release\jadeer.exe check .\app.jde --json | ConvertFrom-Json
if (-not $doc.ok) {
    foreach ($d in $doc.diagnostics) {
        "{0}:{1}:{2}: [{3}:{4}] {5}" -f $d.file, $d.span.startLine, $d.span.startColumn, $d.phase, $d.code, $d.message
    }
    exit 4
}
```
:::

### 人类可读输出

统一 `jadeer` 在编译失败（退出码 4）的人类模式下，把 JSON 文档中的诊断按文档顺序渲染到 stderr，每条一行：

```text
<file>:<startLine>:<startColumn>: error[<phase>:<code>]: <message>
```

没有 `file` 时省略位置前缀；没有 `span` 但有 `file` 时只显示 `<file>: `。末尾追加：

```text
jadeer: compilation failed: <E> error(s), <W> warning(s)
```

stdout 为空。`check --json` 时则不输出这些人类文本；编译失败也只在 stdout 输出 JSON 文档（退出码 4）。

### 已知边界（统一命令）

- 子命令为 `new` / `init` / `build` / `run` / `check`（`--help`/`--version`）；`jadeer new` / `jadeer init` 自 2026-12-23 起提供（见[项目命令](/docs/project-commands/)），`jadeer test`、包管理、watch、LSP 仍不在范围内。
- `new` / `init` 只生成固定的 `main.jde`，不覆盖已有文件（`init` 仅在字节完全等于模板时幂等成功），不生成 git/清单，不联网，且不需要编译器/VM/源码根。
- 缺失/不可读的入口、缺失的被导入模块、无效 UTF-8 源码、写盘失败等 I/O 异常**不产生 schema 诊断**，由 `jadeer` 以退出码 3 报告（`jadeer: error: …`）。
- v1 不产生 warning/note；`link` 与 `lower` 是保留 phase，没有已知源码级合法触发点。
- Windows 上不支持超过 260 字符的路径；`entry` 与 `--sema-root` 应按同一拼写前缀给出（符号链接/大小写别名可能得到 `EntryOutsideSemaRoot`）；Ctrl+C 的临时文件清理为 best-effort（正常退出保证清理）。

## jadeer-vm

```text
jadeer-vm <module.jbc> [选项] [-- <参数>...]
```

`jadeer-vm` 加载一个 `.jbc` 镜像并执行它的入口函数。编译器本身也是一个 `.jbc` 镜像，所以用它运行编译器就是在编译程序。统一 `jadeer` 内部正是以这种方式驱动编译器和用户程序。

### 选项

| 选项 | 说明 |
|---|---|
| `--entry <名称>` | 入口函数，默认为 `main` |
| `--max-steps <n\|unlimited>` | 步数上限，`0` 表示默认值 10,000,000 |
| `--max-depth <n\|unlimited>` | 调用深度上限，`0` 表示默认值 256 |
| `--max-stack-slots <n\|unlimited>` | 栈槽上限，`0` 表示默认值 1,048,576 |
| `--no-builtins` | 不注入内建函数 |
| `--help` | 显示帮助 |
| `--version` | 显示版本号 |

### 两种用法

**运行一个程序：**

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

**编译一个源文件**（运行编译器镜像，把源文件作为参数交给它）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
```

`--` 之前是 `jadeer-vm` 自己的选项，之后的内容会原样交给被运行的程序。编译器读取这些参数来完成工作。直接这样运行 stage1 **不必在仓库根目录执行**：自 2026-12-23 起 `jadeer-vm.exe` 内置 Unicode 标量资源回退——真实 `compiler/src/lexer/unicode_scalars.txt` 缺失（not found）时由 VM 按算法合成标量表，真实文件存在时优先读取（详见[项目命令](/docs/project-commands/)与仓库 ADR）。

### 传给程序的参数

程序可以用 `std.env.args()` 读取 `--` 之后的参数：

```powershell
.\build\Release\jadeer-vm.exe .\app.jbc -- hello world
```

### 编译器的选项

| 选项 | 说明 |
|---|---|
| `<文件.jde>` | 要编译的源文件 |
| `--emit-jbc <文件>` | 写出 `.jbc` 镜像（仅在编译完全成功时写出） |
| `--sema-root <目录>` | 项目模式，把目录作为模块根 |
| `--diagnostics-json <路径>` | 结构化诊断：产出 schemaVersion 1 的 JSON 文档（**仅与 `--emit-jbc` 组合生效**；成功也写空诊断文档） |
| `--parse` | 只做语法分析并打印摘要 |
| `--sema` | 只做语义分析并打印诊断 |
| `--hir` | 打印中间表示 |
| `--dump` | 打印完整的语法树 |
| `--dump-view <文件>` | 输出可交互的语法树 HTML |
| `--help` | 显示编译器的全部选项 |

- `--diagnostics-json` 是纯追加开关：不改变既有 stdout 行与旧 flags。不配 `--emit-jbc` 时打印 `--diagnostics-json requires --emit-jbc` 并继续既有流程，不写 JSON 文件。

### 退出码（`jadeer-vm` 自身）

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败 |
| 4 | 找不到入口函数，或入口函数带参数 |
| 5 | 运行时错误 |

:::warning 直接经 `jadeer-vm` 运行 stage1 时，编译失败不改变退出码
编译器作为普通 Jadeer 程序运行：它完成编译（成功或失败）后正常返回，因此 VM 退出码仍是 0；编译失败只是不写出 `.jbc`。直接调用时可以用 `--diagnostics-json <路径>` 读取文档的 `ok` 字段判断成败，或检查 stdout 中是否出现 `JBC: wrote`：

```powershell
$out = & .\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\app.jde --emit-jbc .\app.jbc 2>&1
if ($out -notmatch 'JBC: wrote') { throw "编译失败" }
```

**推荐用统一 `jadeer build/check/run`**：它会校验诊断文档并返回明确的退出码（编译失败 = 4），且不会把旧 `.jbc` 当作本次成功产物。
:::

## jadeer-jbc

```text
jadeer-jbc <子命令> <module.jbc> [选项]
```

`jadeer-jbc` 只检查镜像，**从不执行**其中的代码。

### 子命令

| 子命令 | 输出 |
|---|---|
| `info` | 镜像头、常量池数量与模块信息 |
| `validate` | 完整校验镜像，合法时输出 `valid` |
| `dump` | 完整的常量池、函数反汇编与全部元数据 |

### 选项

| 选项 | 说明 |
|---|---|
| `--max-depth <n>` | 值的内联显示深度，`0`–`1024`，默认 4 |
| `--max-items <n>` | 容器内联显示的元素个数，默认 8 |
| `--max-string <n\|unlimited>` | 字符串的显示长度，默认 64 |
| `--help` | 显示帮助 |
| `--version` | 显示版本号 |

### 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（`validate` 表示镜像合法） |
| 2 | 用法错误 |
| 3 | 文件或加载错误 |
| 4 | 镜像无效 |
| 5 | 工具内部错误 |

### 示例

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe dump .\hello.jbc --max-string unlimited
```

`info` 的输出开头（当前固定点镜像）：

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

## 编译器输出

直接用 `jadeer-vm` 运行编译器时，它会依次报告每个阶段的结果：

```text
file: .\hello.jde
chars: 164 tokens: 54 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 459 functions 2 classes 0
```

| 行 | 含义 |
|---|---|
| `file:` | 正在编译的文件 |
| `chars:` … `errors:` | 词法分析的统计与错误数 |
| `comments:` | 注释的数量 |
| `SEMA: diagnostics` | 语义分析发现的错误数 |
| `JBC: wrote` | 镜像已写出，以及它的大小与内容统计 |

出错时，最后一行会变成 `JBC: errors N` 或 `JBC: skipped due to Sema diagnostics`。统一 `jadeer` 在成功时不会把这些日志混入程序输出；失败时输出上面“人类可读输出”一节的规范诊断行。

## 诊断信息（编译器的旧式人类输出）

直接运行编译器时，诊断信息按报告它的阶段分为三类，每条带有位置（行、列）或消息。统一 `jadeer` 与 `--diagnostics-json` 则把同一批诊断放进带 `phase`/`code`/`module`/`file`/`span` 的 JSON 文档（见上）。

### 语法错误

由词法与语法分析报告，格式为 `PARSE ERROR: <代码> <说明> <行> <列>`；词法错误为 `LEX ERROR: <代码> <说明> <行> <列>`。

```text
PARSE ERROR: MixedBraceLiteral cannot mix key-value and bare value entries in a brace literal 2 22
```

有语法错误时，后续阶段都会被跳过。

### 语义错误

由语义分析报告，格式为 `SEMA ERROR: <代码> <说明> <行> <列>`。在项目模式下，代码之前还会带上出错文件所在的**模块名**：

```text
单文件：  SEMA ERROR: TypeMismatch cannot assign String to int 2 5
项目模式：SEMA ERROR: util.h TypeMismatch cannot assign String to int 2 5
```

有语义错误时不会生成镜像，输出 `JBC: skipped due to Sema diagnostics`。

### 发射错误

少数问题要到生成字节码时才能发现，格式为 `JBC ERROR: <说明>`。

```text
JBC ERROR: print argument type 'Tuple[int, int]' is not supported by dynamic print
```

发射错误同样会阻止镜像写出。它们在 JSON 文档中是 `phase="emit"`、`code="EmitError"`、`module=""`，没有 `file`/`span`（不伪造位置）。

## 常见诊断速查

| 代码 | 原因 | 解决方法 |
|---|---|---|
| `TypeMismatch` | 两个类型不兼容 | 检查赋值两侧、实参与形参的类型 |
| `CallArgumentCount` | 实参个数/关键字绑定不对 | 补齐或删去参数，检查省略的必填参数 |
| `CallArgumentType` | 实参类型不对 | 转换为形参要求的类型 |
| `InvalidParameterList` | 参数表形状不对（默认/out/`*args`/`**kwargs` 顺序或重复） | 按 `(普通|out)* 默认* *args? **kwargs?` 排列 |
| `NotConstantExpression` | 默认参数值不是默认常量表达式 | 改用字面量、const、枚举成员或常量运算 |
| `DuplicateArgument` | 同一个参数被绑定多次 / out 位置重复 | 删除重复实参，或换一个可写变量 |
| `UnknownKeywordArgument` | 关键字实参的名字不在形参表中 | 检查参数名拼写；内建函数不接受关键字实参 |
| `InvalidSpreadArgument` | `*` / `**` 展开的操作数类型不对，或目标不接受展开 | 只对 Array/Tuple 用 `*`、Dictionary[String, T] 用 `**`；内建不接受展开 |
| `InvalidOutArgument` | `out` 实参不是可写左值、目标没有 out 形参，或 out 与 spread 混用 | 传可写变量/字段/下标，并确认形参声明为 `out` |
| `OutParameterUnassigned` | `out` 形参在某个正常返回路径没有赋值 | 每条返回路径都先给 `out` 形参赋值 |
| `UndefinedName` | 找不到这个名字 | 检查拼写，或确认已经导入 |
| `UnresolvedImportName` | 模块中没有这个名称 | 检查模块路径与导出的名称 |
| `ImportCycle` | 模块循环导入 | 把共用的定义移到第三个模块 |
| `UninitializedField` | 类的字段缺少初始值 | 为每个字段写上初始值 |
| `AssignToTuple` | 给元组元素赋值 | 改用数组 |
| `TupleIndexNotConstant` | 元组下标不是常量 | 用字面量或 `const` 作为下标 |
| `TupleIndexOutOfBounds` | 元组下标越界 | 检查元组的长度 |
| `NotIndexable` | 对不能索引的类型使用下标 | 集合请遍历，不要用下标 |
| `NullableAccess` | 对可空值取下标或调用方法 | 先判断是否为 `null` |
| `InvalidOperator` | 对可空值做运算 | 可空值不能参与算术 |
| `TupleIteration` | 用 `for` 遍历元组 | 用下标逐个访问 |
| `ConstTypeNotAllowed` | 用容器作为 `const` | 改用 `var` |
| `MixedBraceLiteral` | 花括号里混用了键值对与单个值 | 字典全部写 `键: 值`，集合全部写单个值 |

### 运行时错误

编译通过之后，问题会在程序运行时出现。它们不再输出诊断，而是直接终止程序。错误信息显示在 `stderr` 上，最后一行指出发生错误的函数。

#### 虚拟机错误

由虚拟机本身检查出的问题，`jadeer-vm` 退出码为 **5**（经统一 `jadeer run` 映射后仍为 **5**），格式为 `jadeer-vm: runtime error <名称>`：

| 名称 | 常见原因 |
|---|---|
| `range` | 数组下标越界 |
| `not-found` | 读取字典中不存在的键 |
| `div-zero` | 整数除以零，或对零取余 |
| `bad-tag` | 值的类型与预期不符，例如函数在没有返回值的情况下结束 |
| `vm-stack-overflow` | 递归太深，超出调用深度上限 |
| `step-limit` | 超出步数上限，常见于无限循环 |

#### 未捕获的异常

自 2026-12-22 异常处理批次起，Jadeer 有 `try` / `except` / `else` / `finally` 与 `raise`（见[异常处理](/docs/exceptions/)）。程序显式 `raise` 的语言异常未被捕获时输出 `Uncaught <Class>[: <message>]` + `  at <fn>:<line>` + 逐级 `Caused by:`，退出码 **1**。

内建函数与字符串操作的失败是另一类通道：`str.at` 越界、`fs.read_text` 缺文件等内建函数抛出的 **宿主异常** 不能被 `except` 接住（`assert(false)` 抛出的 `AssertionError` 是例外，它可以被 `except AssertionError` 捕获）。它们直接终止程序：`jadeer-vm` 退出码为 **1**（统一 `jadeer run` 也返回 **1**），格式为 `Uncaught Host<类别>: <来源>: <原因>`：

```text
Uncaught HostRange: str.at: range
  at main:0

Uncaught HostNotFound: fs.read_text: not-found
  at main:0
```

| 类别 | 常见来源 |
|---|---|
| `HostRange` | 下标越界、字节值不在 `0`–`255` 之间 |
| `HostNotFound` | 文件不存在，或所在目录不存在 |

除法/取模除以零、数组越界、字典缺键等虚拟机运行期故障不走异常表：不进入 handler、不执行 finally，`jadeer-vm` 退出码 5（统一 `jadeer run` 同样是 5）。详见[异常处理：两种运行期失败](/docs/exceptions/#两种运行期失败)。

:::tip 两种格式的区别
看到 `runtime error …` 说明是虚拟机检查出的问题（`jadeer-vm` 退出码 5）；看到 `Uncaught Host…` 说明是内建函数抛出的异常（退出码 1）。两者的原因名称是共用的，例如 `range` 与 `not-found`。经统一 `jadeer run` 运行时分别映射为退出码 5 与 1；编译失败则是退出码 4。
:::

:::note 缺少返回值会在编译期报错
如果声明了返回值，却存在某条可达路径没有 `return`，编译器会以 `MissingReturn: function '<name>' may fall through without returning a value` 拒绝（不生成镜像）；读取未确定赋值的局部则报 `UnassignedLocal`。两者自批次 1 起已在 Sema 中检查：

```jadeer
func sign(n: int) -> String:
    if n > 0:
        return "正"
    # 缺少其他情况的返回值：Sema 报 MissingReturn
```
:::

## 调试建议

1. **先看第一条诊断。** 后面的错误常常是第一条引起的。
2. **用 `jadeer check <entry.jde> --json` 看结构化诊断。** `phase`、`code`、`file`、`span` 可直接被脚本/编辑器消费。
3. **需要分阶段查看时用编译器的 `--parse` / `--sema` / `--hir`。** 它们只运行到指定阶段；直接经 `jadeer-vm` 运行 stage1（任意 cwd 均可，VM 自带 Unicode 标量资源回退）并把这些选项放在 `--` 之后。
4. **运行时错误时，缩小输入。** 用最小的数据复现问题。

## 模式匹配诊断（2026-12-23 批次）

自举编译器新增 8 个匹配语义诊断码，仍进入既有 `diagnostics[]`（`phase="sema"`），**schemaVersion 1、CLI 退出码与 JSON 格式不变**：

`MatchNotExhaustive`（match 不穷尽）、`UnreachableMatchArm`（不可达臂）、`PatternTypeMismatch`（模式/子模式与静态类型不符，含字面量、枚举成员、数组/Tuple、映射键、类/接口头、void 主体等固定文案）、`PatternBindingMismatch`（OR 分支绑定不同名/型）、`DuplicatePatternBinding`（同臂重复绑定）、`GuardMustBeBool`（守卫不是非可空 bool）、`InvalidClassPatternType`（类模式头非法）、`InvalidClassPatternField`（字段不是实例字段）。

其余情况复用既有的诊断码：`UndefinedName`（未解析的枚举名或绑定越界）、`UnknownMember`（未知的枚举成员或静态字段）、`UnknownType`（未知的类模式头）、`ReservedName`（`_` 作 `as` 名或 rest 名）、`TypeArgumentCount`（泛型类模式头未带实参）、`InvalidOperator`、`MissingReturn`、`UnassignedLocal`、`BreakOutsideLoop`。

## 泛型与抽象类型诊断（2026-12-22 批次）

自举编译器新增 26 个语义诊断码（泛型 7A 的 7 个 + abstract/trait/interface 7B 的 19 个），仍进入既有 `diagnostics[]`（`phase="sema"`），**schemaVersion 1、CLI 退出码与 JSON 格式不变**。常见的有：

- 泛型：`TypeArgumentCount`（省略/多写/少写实参、对非泛型目标写实参）、`TypeArgumentBoundMismatch`、`TypeParamNameConflict`、`TypeParamBoundCycle`、`InvalidTypeParamBound`、`ClassTypeParamInStaticMember`、`TypeParamNotAllowed`、`InvalidTypeParamUse`；
- 抽象/trait/interface：`InstantiateAbstractClass`、`UnimplementedAbstractMethod`、`AbstractMethodNotAllowed`、`InvalidAbstractMethod`、`TraitMemberConflict`、`TraitUseCycle`、`DuplicateTraitUse`、`UnknownTrait`、`InvalidTraitUse`、`InterfaceNotSatisfied`、`InterfaceImplementationMismatch`、`InvalidExplicitInterfaceImplementation`、`InstantiateInterface`、`DuplicateInterface`、`InterfaceMemberConflict`、`InvalidInterfaceParent`、`InvalidImplementedType`、`InvalidInterfaceMember`；
- 唯一新增 warning 码 `TraitMemberShadowedByBase`（可选；不会让 `ok` 变 false）。

每个诊断码的含义见[泛型与抽象类型](/docs/generics-abstractions/#常见诊断速查)与[模式匹配](/docs/match-case/#诊断)。要确认某段代码会产生哪个诊断，直接运行 `jadeer check <文件> --json`，然后查看 `diagnostics[].code`。

## with 上下文管理批次（2026-12-23）

`with` 不改变统一 `jadeer` 的 `build` / `run` / `check` 用法、退出码与 `schemaVersion 1` 诊断文档格式。它新增 3 个 `phase="sema"` 的诊断码，出现在 `check --json` 的 `diagnostics[].code` 中：

| 诊断码 | 触发条件 |
|---|---|
| `InvalidContextManager` | 管理器表达式的静态类型不是带 `_enter` / `_exit` 的用户类（如标量、容器、接口、未收窄的可空值、`any`） |
| `InvalidEnterHook` | `_enter` 不是零显式参数的实例方法 |
| `InvalidExitHook` | `_exit` 不是恰好接受一个 `BaseException?` 参数、返回 `bool` 的实例方法 |

其余情况复用既有诊断码：`ReservedName`（别名叫 `_`）、`DuplicateDeclaration`（同名别名）、`TypeMismatch`、`UndefinedName`、`MissingReturn`；给 `with` 的别名赋值、做 `+=` 或把它作为 `out` 实参，会报 `AssignToConst`。规则详见[上下文管理 with](/docs/with/)。

## 闭包 / lambda / 函数值 / Callable 批次（2026-12-24）

闭包批次不改变统一 `jadeer` 的 `build` / `run` / `check` 用法、退出码与 `schemaVersion 1` 诊断文档格式。新增 3 个 `phase="sema"` 的诊断码（均为 Error）：

| 诊断码 | 触发条件 |
|---|---|
| `CaptureNotInitialized` | lambda 捕获的局部/参数在 lambda 字面量求值点不是确定赋值 |
| `CaptureOutParameter` | lambda 捕获了外层 `out` 形参 |
| `UnsupportedCallableSignature` | 被引用的函数/方法带默认值、`*args`、`**kwargs` 或 `out` 形参（只允许普通必填位置形参目标） |

其余情况复用既有诊断码（`InvalidCallableTarget`、`NullableAccess`、`InvalidOutArgument`、`TypeArgumentCount`、`NotConstantExpression`、`InvalidClassPatternType`、`InvalidOperator`、`ConditionMustBeBool`、`UnhashableDictionaryKey`、`UnhashableSetElement`、`TypeMismatch`、`NullLiteralNotAllowed`、`PatternTypeMismatch`、`InvalidTypeTest`、`UndefinedName`、`ReturnTypeMismatch`、`InvalidRaiseOperand` 等）。

`jadeer check --json` 对 `Callable` / lambda 程序的诊断与旧程序字段一致。

## signal 系统批次（2026-12-25）

signal 批次不改变统一 `jadeer` 的 `build` / `run` / `check` 用法、退出码与 `schemaVersion 1` 诊断文档格式。新增 2 个 `phase="sema"` 的诊断码（均为 Error）：

| 诊断码 | 触发条件 | span |
|---|---|---|
| `SignalHandlerMismatch` | 静态可解析 handler 的签名与 signal 参数不符（参数个数 / 逐位类型 / 含 `out` / 返回非 `void` / 非普通参数） | handler 实参表达式 |
| `InvalidSignalUse` | signal 成员用于值位置，或四操作名出现在非直接调用位置 | signal 名 |

其余情况复用既有诊断码：`InvalidParameterList`（signal 形参带默认值/`out`/`*args`/`**kwargs`）、`MissingType`（signal 形参缺显式类型）、`DuplicateMember`（同名/继承重声明/interface 同体重复 signal）、`TraitMemberConflict`、`InterfaceMemberConflict`、`InterfaceNotSatisfied`、`InterfaceImplementationMismatch`、`CallArgumentCount`、`CallArgumentType`、`InvalidSpreadArgument`、`UnknownKeywordArgument`、`InvalidOutArgument`、`NullableAccess`、`UnknownMember`、`UnknownType`、`UnsupportedCallableSignature`、`InvalidCallableTarget` 等。

同一 interface 体内重复 `signal` 报 `DuplicateMember`（oracle 实测同）；`extends` 闭包重复报 `InterfaceMemberConflict`。编译失败仍是 exit 4 且不写 `.jbc`；`--diagnostics-json` 行为不变。旧诊断/文案/顺序不变；旧 fixtures 899 个诊断一致、diagnostics JSON 25/25（vm）、CLI 844/844。详见 [signal 信号（同步 v1）](/docs/signal/) 与仓库 `docs/JADEER_SIGNAL_CONTRACT.md` §9。
