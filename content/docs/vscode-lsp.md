---
title: VS Code 巩具包与最小 LSP
description: 在 VS Code 中使用 Jadeer 扩展：安装、默认启用的最小语言服务器（补全、hover、跳转、文档符号、折叠、来自 jadeer check 的诊断）、相关设置与已知限制。
section: 工程与参考
order: 7
updated: 2026-12-26
---

Jadeer 仓库自带一个 VS Code 扩展（`jadeer.jadeer-language`，版本 0.11.0）。它提供语法高亮、代码片段、本地格式化，以及一个默认开启的**最小语言服务器**：补全、悬停提示、单文件跳转、文档符号、折叠和来自 `jadeer check` 的诊断。扩展没有任何 npm 依赖，也不需要构建步骤。

语言服务器只调用统一命令 `jadeer check ... --json`，不修改编译器、虚拟机或 `.jbc` 格式；关掉扩展也不会影响命令行工具链。

## 安装

扩展的根目录就是仓库根目录（`package.json` 的 `main` 是 `./extension.js`）。两种装法：

1. **开发模式**：用 VS Code（1.80 或更高版本）打开 Jadeer 仓库，按 `F5` 启动 Extension Development Host。改扩展源码后在这个窗口里重新加载即可。
2. **装进 VS Code**：把仓库目录复制（或做符号链接）到 `%USERPROFILE%\.vscode\extensions\jadeer.jadeer-language-0.11.0\`，然后重启 VS Code。

装好后做两件事：

- 在设置里把 `jadeer.toolkit.cliPath` 指向统一命令 `jadeer.exe` 的绝对路径（例如仓库里的 `build\Release\jadeer.exe`）。默认值是 `"jadeer"`，表示从 `PATH` 上查找。
- 打开任意 `.jde` 文件。右下角状态栏出现 `Jadeer: LSP 就绪` 表示语言服务器已经启动。

试着输入 `std.` 或在类里输入 `self.`，会看到补全；写一句 `print(undefined_name)` 并保存，Problems 面板会出现 `UndefinedName`，来源显示为 `jadeer-cli`，范围精确覆盖标识符；改对之后诊断消失。

语言服务器需要 Node.js 16.17 或更高版本。默认先用 VS Code 自带的 Node（以 `ELECTRON_RUN_AS_NODE` 运行），失败再用 `PATH` 上的 `node`；也可以用 `jadeer.lsp.nodePath` 直接指定。

## 能做什么

| 功能 | 说明 |
|---|---|
| 补全 | 输入 `.` 或 `@` 触发；覆盖关键字、类型、内建、标准库 API、当前文件里的符号、`std.`、`std.fs.`、`self.` 成员、`from ... import` 与注解；带说明，部分是可跳转占位符的片段 |
| 悬停 | 本地符号、内建、标准库 API、注解与关键字的说明；字符串和注释里没有 |
| 跳转到定义 | 只解析**当前文件**里的声明；`import` 进来的名字与跨文件目标不跳转 |
| 文档符号 | 类、trait、接口、枚举、方法、字段、变量、signal 等的大纲 |
| 折叠 | 缩进块、两行以上的注释块、多行字符串、两行以上的 `import` 组 |
| 诊断 | 来自统一 `jadeer check` 的词法、语法、语义与发射阶段诊断，位置、级别、代码和消息原样保留 |
| 格式化 | 本地完成：去掉行尾空白、行首制表符统一为空格、补齐结尾换行 |
| 命令 | `Jadeer: Restart LSP Server`、`Jadeer: Check Now`、`Jadeer: Show Toolkit Output`、`Jadeer: Reset Toolkit Service` |
| 输出 | 扩展的输出通道叫 **Jadeer Toolkit**，语言服务器的日志以 `[lsp]` 开头 |

语言功能都只看**当前打开的文件**。重命名、查找引用、代码操作、语义高亮、工作区符号、签名帮助、LSP 格式化与调试器都不在这一版里；跨文件与工作区级的索引是后续方向。

## 设置

### `jadeer.lsp.*`

| 设置 | 默认值 | 说明 |
|---|---|---|
| `jadeer.lsp.enabled` | `true` | 语言服务器总开关。`false` 时不启动服务器，回到没有语言服务器的旧工具箱 |
| `jadeer.lsp.nodePath` | `""` | 运行服务器用的 Node.js 可执行文件。留空自动选择 |
| `jadeer.lsp.serverPath` | `""` | 服务器脚本路径。留空是扩展目录下的 `lsp/server.js` |
| `jadeer.lsp.enableDiagnostics` | `true` | `false` 时不运行 `jadeer check`，也不发布诊断；其它功能照常 |
| `jadeer.lsp.diagnosticDebounceMs` | `300` | 输入后隔多久再检查（0–5000 毫秒）；打开与保存时立即检查 |
| `jadeer.lsp.checkTimeoutMs` | `10000` | 单次 `jadeer check` 的超时（1000–120000 毫秒） |
| `jadeer.lsp.maxDocumentChars` | `400000` | 文件大小上限；超过后语言功能返回空、诊断不运行 |

修改任何 `jadeer.lsp.*` 设置都会重启语言服务器，并重新同步所有已打开的 `.jde` 文件。

### `jadeer.toolkit.*` 在默认模式下还管什么

- `jadeer.toolkit.cliPath`：诊断用的 `jadeer.exe` 路径，默认 `"jadeer"`。
- `jadeer.toolkit.enableFormatting`、`jadeer.toolkit.maxAnalysisChars`：仍然作用于本地格式化，以及语言服务器启动失败后的本地回退。
- `jadeer.toolkit.enableDiagnostics`、`jadeer.toolkit.debounceMs`、`jadeer.toolkit.checkTimeoutMs`：只在 `jadeer.lsp.enabled=false` 时才有效。

## 诊断是怎么来的

语言服务器只执行这一条命令，并且只读它的标准输出：

```text
jadeer check <入口文件的绝对路径> [--sema-root <项目根的绝对路径>] --json
```

- 退出码 0（`ok=true`）和 4（`ok=false`）都是正常结果，后者就是编译错误。服务器不传 `--diagnostics-json` 或 `-o`，不调用 `build` / `run`，不解析人类可读的错误输出，也**不往项目目录写任何文件**。
- **项目根**：从入口文件所在目录向上找，直到所有 `import` 都能解析成 `<根>/<模块>.jde` 的那一级，作为 `--sema-root`；找不到时退回最近的有 `main.jde` 的目录；再没有就按单文件检查。
- **未保存的修改**：文件干净时直接检查磁盘文件；只要有未保存的修改，就在系统临时目录下建一个 `jadeer-lsp-*` 影子工作区（只复制 `.jde`，把未保存的内容覆盖进去），检查完即删。
- **位置换算**：`jadeer check` 的列从 1 开始、按 Unicode 码点计数；VS Code 的位置从 0 开始、按 UTF-16 代码单元计数。服务器按文件内容逐码点换算，emoji 和代理对也能对齐。
- **只报当前文件的诊断**：项目模式下，依赖模块里的错误不会显示在入口文件里；打开那个模块时才会看到它自己的诊断。
- **失败时**：找不到 `jadeer.exe`、超时、输出不是合法的诊断文档等情况下，该文件的诊断被清空，并在输出通道写一条日志；下一次输入或保存会再试。

## 启动、重启与回退

- 打开第一个 `.jde` 文件时启动服务器（`node lsp/server.js --stdio`），初始化超时是 10 秒。关闭文件时清掉它的诊断；保存时立即重新检查；输入时全量同步。
- 服务器意外退出时会清空诊断、约 1 秒后自动重启；60 秒内最多自动重启 3 次，仍失败则进入失败状态。
- 失败状态下，补全、悬停、跳转、文档符号和折叠改由扩展内置的本地分析提供，格式化仍可用，但**诊断为空**。日志在 Jadeer Toolkit 输出通道里；执行 `Jadeer: Restart LSP Server` 可以重置重试计数并重新启动。
- 扩展不支持 VS Code 的 Web 版（`vscode.dev`）。

:::warning 不要为了“更保险”而关闭语言服务器
把 `jadeer.lsp.enabled` 设为 `false` 会退回 0.10.0 时代的旧诊断方式：它按早已变更的协议调用 `jadeer check <目录>`（现在会以退出码 3 失败），而且可能把未保存的缓冲写回真实项目目录。这个开关只为兼容保留。
:::

## 直接运行服务器

调试或写脚本时可以绕过 VS Code 直接运行。标准输出上只有协议帧，日志在标准错误：

```text
node lsp/server.js --stdio      # 通过 stdin/stdout 提供 LSP
node lsp/server.js --version    # jadeer-lsp 1.0.0
node lsp/server.js --help
```

不带 `--stdio`、或给了未知参数时，服务器把用法写到标准错误并以退出码 2 结束。协议细节（支持的方法、错误码、帧的大小上限、取消与超时）见仓库里的 [`lsp/README.md`](https://github.com/DeerLuuu/jadeer/blob/main/lsp/README.md)。

## 已知限制

- 语言功能不做跨文件分析：没有工作区符号、引用、重命名或类型层次；对 `import` 的名字跳转返回空。
- 诊断只针对触发检查的文件；项目根的判定是启发式的，不常见的目录布局可能退回单文件模式。
- 没有 LSP 格式化；格式化只是本地空白整理。
- 影子工作区只复制 `.jde` 文件，不复制数据文件（诊断不需要它们）。
- 带 UTF-8 BOM 的文件每次检查都会走影子工作区：结果正确，只是稍慢。
- 服务器路径或 Node 路径设置带首尾空格时不会自动去掉，会导致启动失败并记入日志。
- 完整的 IDE 体验（跨文件导航、引用与重命名、代码动作、调试器）仍在路线图上，见[路线图与限制](/docs/roadmap/)。

## 测试

扩展与服务器自带测试，都在仓库根目录用 Node 运行：

```powershell
node lsp/tests/run.js               # 语言服务器：协议、功能、诊断桥
node tests/vscode-toolkit/run.js    # VS Code 扩展：provider、设置、命令
node tests/lsp-independent/run.js   # 不依赖扩展宿主的独立检查
```

相关页面：[工具与诊断](/docs/cli-diagnostics/)、[项目结构](/docs/project-structure/)、[路线图与限制](/docs/roadmap/)、[快速开始](/docs/getting-started/)。
