---
title: VS Code 工具包与最小 LSP
description: 在 VS Code 中使用 Jadeer 0.11.0 扩展：默认启用的最小 LSP（补全、hover、跳转、文档符号、折叠、native 诊断）、配置、回退与已知限制。
section: 工程与参考
order: 7
updated: 2026-12-25
---

Jadeer 的 VS Code 扩展（`jadeer.jadeer-language`，**0.11.0**）默认启用**最小 LSP**（`jadeer.lsp.enabled=true`）：扩展自带一个零依赖的 Node.js stdio 语言服务器（`lsp/server.js`）和最小客户端（`lsp/client.js`），不需要 `npm install`，也不依赖 `vscode-languageclient`。语言功能（补全、hover、跳转定义、文档符号、折叠）在**当前文档**上工作；诊断只来自统一 native `jadeer` 的 `check --json`。

最小 LSP 批次**不改**编译器、VM、`.jbc` 格式或固定点；固定点仍是 `stage1 = stage2 = stage3` = 1,378,183 B / SHA-256 `225E678E81FE6BA4A57AAD63A0A34AAB6ABDE37E8CEB16062CB2A0E8C215E301`（validate 0）。TextMate 高亮、Snippets、本地安全格式化与旧工具箱继续保留。

## 安装与第一次使用

扩展的根目录就是仓库根（`package.json` 的 `main` 为 `./extension.js`，无构建步骤、无 npm 依赖）。

1. 在 VS Code（≥ 1.80）打开 Jadeer 仓库，按 **F5** 启动 Extension Development Host（`extensionHost` 配置：`args: ["--extensionDevelopmentPath=${workspaceFolder}"]`）；或把仓库目录拷贝到 `%USERPROFILE%\.vscode\extensions\jadeer.jadeer-language-0.11.0\` 后重启 VS Code。
2. 把 `jadeer.toolkit.cliPath` 设为统一 native `jadeer.exe` 的绝对路径（例如仓库的 `build\Release\jadeer.exe`，或你机器上的 Release 构建）；默认值 `"jadeer"` 从 `PATH` 查找。
3. 打开任意 `.jde` 文件。右下状态栏出现 `Jadeer: LSP 就绪` 即表示服务器已启动；试试 `std.`、`std.fs.`、`@` 补全，自动补全里的 `print` 会插入带占位符的 snippet。
4. 写一句语义错误（例如 `print(undefined_name)`）并保存：Problems 里出现 `UndefinedName`，`source` 为 `jadeer-cli`，范围精确覆盖标识符。改成合法代码后诊断消失。

手动 smoke 的完整步骤（含重启、禁用、失败回退、untitled、含空格/中文路径）见仓库的 `docs/JADEER_VSCODE_TOOLKIT_README.md`。

## 能做什么

| 功能 | 行为 |
|---|---|
| 补全 | `textDocument/completion`，触发字符 `.` 和 `@`；顶层关键字/类型/内建/std API/本地符号、`std.`/`std.fs.`/`self.` 接收者、`from ... import`、注解（`@export`/`@tool`）；带 Markdown 文档与 snippet 插入 |
| Hover | `textDocument/hover`：本地符号、内建、std API、注解、关键字的 Markdown 说明和 token 范围；字符串/注释内无结果 |
| 跳转定义 | `textDocument/definition`：只解析**当前文档**里的声明（包括声明名自身）；import 来的名字和跨模块目标返回空 |
| 文档符号 | `textDocument/documentSymbol`：层级大纲（类、trait、接口、枚举、方法、字段、变量、signal 等） |
| 折叠 | `textDocument/foldingRange`：缩进块、≥2 行注释块、多行三引号字符串、≥2 行 import 组 |
| 诊断 | `textDocument/publishDiagnostics`：来自 native `jadeer check` 的 lex/parse/sema/hir/lower/link/emit 诊断（`schemaVersion 1`）；精确覆盖 `span`；severity/code/message 原样 |
| 格式化 | 仍由本地旧 provider 提供（去行尾空白、行首 tab 归一、结尾换行）；LSP v1 不提供 `textDocument/formatting` |
| 命令 | `Jadeer: Restart LSP Server`（新增）、`Jadeer: Check Now`、`Jadeer: Show Toolkit Output`、`Jadeer: Reset Toolkit Service` |
| 输出 | 仍使用 **Jadeer Toolkit** 输出通道；服务器 stderr 以 `[lsp]` 前缀转发 |

不在 v1 之内：rename / references / codeAction / codeLens / semanticTokens / workspaceSymbol / signatureHelp / inlayHint / pull diagnostics（`textDocument/diagnostic`）/ LSP formatting / 跨文件或工作区符号索引。

## 设置

### `jadeer.lsp.*`

| 设置 | 默认 | 说明 |
|---|---|---|
| `jadeer.lsp.enabled` | `true` | LSP 总开关。`true` 时启动服务器；`false` 时不启动，回到旧工具箱（见下面的警示） |
| `jadeer.lsp.nodePath` | `""` | 运行服务器的 Node（≥ 16.17）。留空自动：先 `process.execPath` + `ELECTRON_RUN_AS_NODE=1`，失败再试 `PATH` 上的 `node`；非空则只用该路径 |
| `jadeer.lsp.serverPath` | `""` | 服务器脚本路径。留空 = 扩展根下的 `lsp/server.js`；相对路径相对扩展根 |
| `jadeer.lsp.enableDiagnostics` | `true` | `false` 时服务器不运行 native 检查、不发布诊断；补全等仍可用 |
| `jadeer.lsp.diagnosticDebounceMs` | `300` | `didChange` 后防抖毫秒数，整数 0–5000；`didOpen`/`didSave` 立即检查 |
| `jadeer.lsp.checkTimeoutMs` | `10000` | 单次 native 检查超时，整数 1000–120000 |
| `jadeer.lsp.maxDocumentChars` | `400000` | 文档长度上限（UTF-16 code unit），整数 1–10000000；超限时语言功能返回空、诊断不运行并清空 |

`jadeer.toolkit.cliPath` 被**复用**为诊断可执行文件路径（没有 `jadeer.lsp.cliPath`）；在 LSP 模式下修改它会重启服务器。修改 `jadeer.lsp.*` 后服务器会重启并重新同步所有已打开的 `.jde` 文档。

### 旧 `jadeer.toolkit.*` 在 LSP 模式下的作用

- `jadeer.toolkit.enableFormatting`、`jadeer.toolkit.maxAnalysisChars` 仍作用于本地格式化与 LSP 失败后的本地回退。
- `jadeer.toolkit.enableDiagnostics`、`jadeer.toolkit.debounceMs`、`jadeer.toolkit.checkTimeoutMs` **只在 `jadeer.lsp.enabled=false` 时生效**。
- `jadeer.toolkit.cliPath` 两种模式都使用（见上）。

## 诊断如何工作

LSP 服务器只调用统一 native CLI：

```text
jadeer check <entry.jde 绝对路径> [--sema-root <项目根绝对路径>] --json
```

- 只读 **stdout** 的 `schemaVersion 1` 诊断文档，只接受 exit `0`（`ok=true`）和 exit `4`（`ok=false`）；不传 `--diagnostics-json` / `-o`，不调用 `build`/`run`，不解析人类可读 stderr，**不写用户项目树**。exit 4 是正常诊断结果，不落盘任何文件。
- **项目模式**：从入口目录向上寻找能使入口所有绝对非 `std` import 都解析到 `<D>/<module>.jde` 的最近祖先，作为 `--sema-root`；找不到时回退到最近的含 `main.jde` 的目录；都没有则单文件模式（不传 `--sema-root`）。例如 `compiler/src/main.jde` 用 `compiler/src`，而 `compiler/fixtures/diagnostics_json/proj/app/main.jde` 用 `proj`（不是 `proj/app`）。
- **未保存缓冲**：`didOpen`/`didSave` 立即检查、`didChange` 防抖。干净时只读检查磁盘文件；只要触发文档或同一项目根下其它已打开文档有未保存修改，就在 `os.tmpdir()` 下创建 `jadeer-lsp-*` 影子工作区（仅复制普通 `.jde`、跳过符号链接/`.git`/`node_modules`、≤4000 文件且 ≤32 MiB、保留相对模块路径、overlay 打开的文档），检查后清理。untitled 文档或磁盘上不存在的新文件走隔离的临时单文件检查。
- **位置换算**：native `span` 的列是 1-based、按 Unicode 标量计数；LSP 是 0-based、按 UTF-16 code unit。服务器按被检查的快照文本逐码点换算（emoji / 非 BMP / CRLF / 跨行 span 均有测试）；不是简单 `列 - 1`。
- **归属**：v1 只发布**属于触发文档**的诊断（`file` 省略，或规范化后等于触发文档）。项目模式下 native 为依赖模块报告的诊断不会显示；打开那个模块时它成为触发文档，才会显示其自身诊断。
- **降级**：CLI 缺失、exit 2/3、超时、坏 JSON/坏 schema、超出大小等 → 清空该文档的诊断并写 stderr 日志（不展示旧结果）；新输入/保存会再次尝试。

## 启动、停止、重启与回退

- 扩展激活（打开 `.jde`）时启动服务器：`node <serverPath> --stdio`；发送 `initialize`（携带 `jadeer.toolkit.cliPath`、`jadeer.lsp.enableDiagnostics`、防抖、超时、文档上限）→ `initialized` → 对所有已打开 `.jde` 文档补发 `didOpen`。初始化超时 10 秒。
- 关闭文档 → `didClose` 并清空该文档诊断；保存 → `didSave` 立即重查；修改 → 全量 `didChange`。
- `jadeer.lsp.enabled=false`、配置变化或停用扩展时：`shutdown`（等响应 ≤2 秒）→ `exit` → 等进程退出 ≤1 秒 → 必要时 kill。
- 服务器意外退出：拒绝未决请求、清空诊断、约 1 秒后自动重启；滚动 60 秒内最多自动重启 3 次，仍失败则进入 `failed`。手动 `Jadeer: Restart LSP Server` 会重置预算、停旧起新并重新同步已打开文档。
- 启动失败（没有可用 Node、`serverPath` 缺失、初始化超时、自动重启预算耗尽）→ `failed`：本地补全/hover/跳转/符号/折叠回退可用（使用 `jadeer.toolkit.maxAnalysisChars` 等旧配置），格式化仍可用；**诊断为空，旧诊断路径仍不运行**。日志在 Jadeer Toolkit 输出通道，至多一次非模态提示。
- 无 Web 扩展宿主支持；不声称在 Web 上运行 LSP。

:::warning 旧诊断路径（只在 enabled=false 时存在）
0.10.0 的旧 `src/vscode/checkCli.js` 按旧协议调用 `jadeer check <source-root 目录>` 并解析 stderr。对当前统一 native CLI 已不兼容（传目录会 exit 3），而且它会把当前未保存缓冲写进真实项目树（t1 审计 F1/F2）。在默认的 `jadeer.lsp.enabled=true` 下，旧 `activeService.diagnostics.runCheck` 在所有状态（包括服务器失败）都**永不运行**；只有 `jadeer.lsp.enabled=false` 才会回到旧工具箱行为。不要为了“更保险”而关闭 LSP。
:::

## 手动运行服务器

调试或脚本化时可以直接运行（stdout 只出现 Content-Length 帧，日志只在 stderr）：

```text
node lsp/server.js --stdio      # 启动 LSP over stdin/stdout
node lsp/server.js --version    # jadeer-lsp 1.0.0
node lsp/server.js --help
```

无 `--stdio` 或未知参数会写用法到 stderr 并以 exit 2 退出。协议 v1 的消息清单、错误码、帧上限（正文 32 MiB、头 16 KiB）、取消与超时语义见 `docs/JADEER_LSP_CONTRACT.md` 与仓库的 `lsp/README.md`。

## 已知限制（v1）

- **语言功能只分析当前文档缓冲**：补全/hover/definition/documentSymbol/foldingRange 不做跨模块/工作区符号、引用、重命名、类型层次；跳转对 import 的名字返回空。
- **诊断只发布触发文档**（跨模块诊断不汇总）；项目根判定是启发式；无 import 的库文件单独打开或非常规布局可能退回单文件模式。
- **无 LSP 格式化**；格式化始终是本地安全空白操作。
- 影子工作区只复制 `.jde`，不复制其它资源；只读预扫描没有访问条目/时间硬上限（安全边界内，可被新输入/关闭/shutdown 取消）；`jadeer.lsp.nodePath` / `serverPath` / `cliPath` 带首尾空格不会被 trim（会 fail-soft 失败并记日志）；含 UTF-8 BOM 的文件每次检查都走影子（结果正确，仅性能）。
- 同一 stdin 块里紧邻发送 `shutdown` 和 `exit` 时，契约把请求延后处理，`exit` 可能先被分发 → 退出码 1 且无 shutdown 响应；内置客户端总是先等 shutdown 响应再发 `exit`，正常使用不受影响。
- 真实 VS Code GUI 的手动 smoke 未包含在自动化里（自动化用 mock vscode + 真实 client/server/native 端到端）；UNC 共享未实跑；无网络、无遥测、无 shell。
- 完整 IDE / 跨文件 LSP（references、rename、workspaceSymbol、codeAction、semanticTokens 等）仍为后续路线。

## 验证与测试

```powershell
node lsp/tests/run.js                  # 13 files / 178 tests / 178 pass
node tests/vscode-toolkit/run.js       # 137 tests / 137 pass（旧 109 + 新 28）
node tests/lsp-independent/run.js      # 171 checks / 171 pass（独立验证）
```

- 契约：主仓库的 `docs/JADEER_LSP_CONTRACT.md`（v1.0；协议/UTF-16/诊断映射/五功能/配置/回退/安全/测试矩阵）；集成报告：`docs/JADEER_LSP_INTEGRATION_REPORT_2026-12-25.md`；完整使用说明：`docs/JADEER_VSCODE_TOOLKIT_README.md`。
- 独立验证 PASS（t5 attempt 2，171/171）；GLM 5.4 最终审核 PASS（无阻塞；R6-1..R6-7 non-blocking，记录在契约 §15.3 与集成报告 §7）。全量回归（CLI 844、diagnostics JSON 25、ctest 38/38、旧 fixtures/旧 `.jbc` 抽样）与固定点复核见集成报告。
- 测试覆盖：LSP-A（生命周期/帧/取消）、LSP-P（五功能正向）、LSP-N（边界）、DIAG（真实 native 诊断/项目/影子/降级，含“用户树零写入”快照）、POS（emoji/非 BMP/CRLF/行尾）、COMPAT（旧 109 测试、enabled=false 原行为、enabled=true 旧 runCheck 恒 0 次）、BOOT/RESTART（无 Node、启动失败、崩溃预算、手动重启）、EXT（VS Code provider/诊断映射）、PERF/SEC。

相关页面：[工具与诊断](/docs/cli-diagnostics/)、[项目结构](/docs/project-structure/)、[路线图与限制](/docs/roadmap/)、[快速开始](/docs/getting-started/)。
