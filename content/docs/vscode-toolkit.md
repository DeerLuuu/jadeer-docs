---
title: VS Code 工具包
description: 使用 Jadeer 0.9.0 的 pre-LSP VS Code 工具包：高亮、补全、Hover、大纲、折叠、安全格式化和参考编译器诊断。
section: 工程与参考
order: 5
updated: 2026-12-20
---

在正式 LSP 尚未实现之前，仓库根目录本身就是一个无第三方 npm 依赖的 Jadeer VS Code 扩展。版本 **0.9.0**（`jadeer.jadeer-language`）从只有静态补全与悬停的原型，升级成了可日常使用的**临时开发工具包**。

它的设计目标是解决空窗期问题：高亮、Snippets、补全、Hover、同文档跳转、大纲、折叠、安全格式化，以及由真实 Rust 参考编译器驱动的诊断。分析层被隔离在 `service.js` 门面后，未来 LSP 到位时可以整体替换。

## 使用方式

1. 用 VS Code 打开仓库根目录 `S:\jadeer`。
2. 按 `F5`，选择 **Run Jadeer Extension (Dev Host)**，在扩展开发窗口中打开 `.jde` 文件。
3. 先构建参考 CLI，以便启用诊断：

```powershell
cargo build --manifest-path runtime/Cargo.toml -p jadeer-cli
```

4. 把设置 `jadeer.toolkit.cliPath` 指向 `jadeer.exe` 的绝对路径（默认值 `"jadeer"` 会在 PATH 中查找）。

扩展没有运行时 npm 依赖，也不需要构建步骤；核心分析模块 `src/vscode/*.js` 可直接在 Node 下测试。

## 功能一览

| 功能 | 说明 |
|---|---|
| 语法高亮 | TextMate grammar 绑定 `.jde`；覆盖注释、文档注释、注解、`prompt` 模板、字符串、数字、声明、关键字、类型、异常类、内建函数/标准库/方法等 |
| Snippets | 14 条：`main`、`func`、`asyncfunc`、`class`、`classext`、`trait`、`interface`、`try`、`await`、`for`、`import-fs`、`import-env`、`toolfunc`、`exportfield` |
| 补全 | 关键字、类型、异常、内建函数、已实现 std API、容器/String 方法、本地符号、`self.` 成员、`std.` 命名空间、`@export`/`@tool` 注解；字符串与注释中的内容会先被 mask |
| Hover | 关键字/类型/内建/方法说明，以及本地符号签名与 `##` 文档注释摘要 |
| 跳转定义（F12） | 同文档内本地声明跳转，按“容器内成员 > 模块级 > 首个声明”的确定性优先级；import 名不跳转 |
| 大纲 | `func`、`class`、`trait`、`interface`、`enum`、成员、字段、常量与 `signal` 的层级符号 |
| 折叠 | 缩进块、两行以上注释、跨行字符串、连续 import 组 |
| 安全格式化 | 只做三件事：去行尾空白（跳过多行字符串行）、行首 tab → 4 空格、保证文件末尾单个换行 |
| 诊断 | 调用 `jadeer check`，把 stderr 中的人类可读诊断解析为 Problems；保存立即检查，输入后按 debounce 延迟 |
| 状态栏与输出 | 6 态状态栏；`Jadeer Toolkit` 输出通道（环形缓冲 500 行） |

:::note 工具包不是完整 LSP
补全基于词法/行级识别，没有类型推断；任意接收者的成员补全是“全部已知方法”的候选。把它当作编写 Jadeer 的临时助力，而不是完整 IDE 语义服务。
:::

## 设置项

| 设置 | 默认 | 说明 |
|---|---|---|
| `jadeer.toolkit.cliPath` | `"jadeer"` | 参考编译器路径，推荐绝对路径；Windows 下裸名 `jadeer` 会自动重试 `jadeer.exe` |
| `jadeer.toolkit.enableDiagnostics` | `true` | 是否运行 `jadeer check`；关闭不影响其他功能 |
| `jadeer.toolkit.debounceMs` | `300` | 输入后延迟毫秒数，钳制 0–5000；保存立即检查 |
| `jadeer.toolkit.checkTimeoutMs` | `10000` | 单次检查超时毫秒数，钳制 1000–120000；超时会终止子进程 |
| `jadeer.toolkit.enableFormatting` | `true` | 是否注册安全格式化 provider |
| `jadeer.toolkit.maxAnalysisChars` | `400000` | 超过该字符数的文档跳过轻量分析；CLI 诊断仍运行 |

## 命令

- `Jadeer: Check Now`：立即对活动 `.jde` 编辑器运行参考检查。
- `Jadeer: Show Toolkit Output`：打开 `Jadeer Toolkit` 输出通道。
- `Jadeer: Reset Toolkit Service`：重建分析服务，清空诊断与缓存。

## 诊断的可靠性与降级

诊断的唯一来源是 Rust 参考编译器 `jadeer check <source-root>`。扩展会处理未保存文件与无工作区文件：把它们放到临时源根中检查，用后清理。

- 每次检查带 `runId` 与文档版本，丢弃陈旧结果；取消或超时会终止子进程。
- 每文档单飞，并限制全局并发；默认 10 秒超时。
- CLI 缺失、崩溃、usage 错误或输出不可解析时采用降级路径：清空该文档诊断、在状态栏提示、一次性提示 `CLI 不可用`，不弹出崩溃对话框。
- 状态栏区分 `ok`、`N 问题`、`check…`、`CLI 不可用`、`check 超时`、`文件过大，已跳过分析`。

## 测试与验证记录

以下是 2026-12-18 工具包交付时的记录：

| 项目 | 结果 |
|---|---|
| `extension.js` 与 11 个 `src/vscode/*.js` 语法检查 | 12 个文件通过 |
| 主仓测试 `node tests/vscode-toolkit/run.js` | **109 / 109** |
| 独立测试 `node tests/vscode-toolkit-independent/run.js` | **153 / 153** |
| 超过 10 万字符文档的全流程性能测试 | 35 ms（上限 500 ms） |
| 真实 `jadeer.exe` 集成 | 正常检查 exit 0；错误映射到 `semantic[TypeMismatch]`；Windows 裸名 `.exe` 重试成功 |
| 契约矩阵 | `T-VSC-P01–P15` / `N01–N13` / `GC01–GC08` 覆盖 |

独立验证与评审记录均为通过，无 blocker/high 缺陷。源码入口是根目录 `extension.js`、`src/vscode/`，测试在 `tests/vscode-toolkit/` 与 `tests/vscode-toolkit-independent/`。

## 已知边界

- **无类型推断**：不按接收者真实类型过滤补全；`self.` 不包含继承或 trait 复制来的成员。
- **行级符号识别**：声明头只识别单行；复杂签名与跨行声明不结构化。
- **跳转仅同文档**：导入的名字不能跳转，也没有跨文件引用、重命名与重构。
- **诊断列近似**：CLI 使用 Unicode 标量列，VS Code 使用 UTF-16 列；少数非 ASCII 行可能偏移 1 列。
- **格式化很保守**：不做块重缩进、运算符空格或引号归一化，以免破坏语义。
- **超大文档**：超过 `maxAnalysisChars` 时轻量功能返回空，只保留 CLI 诊断。
- **非目标**：真正的 LSP server/client、完整解析器/类型检查器、调试器与断点、代码动作、运行/调试集成、LibGodot IDE 集成。

## 与未来 LSP 的关系

TextMate grammar、Snippets 与 `language-configuration.json` 会长期保留；`src/vscode/` 中的临时分析模块、两套临时测试及扩展适配层中的 provider/诊断/命令/状态栏逻辑会在 LSP 到位后被替换。`service.js` 的方法与 LSP 请求基本一一对应，切换时只需替换适配实现。

要了解它在整个工具链中的位置，请阅读[自举编译器](/docs/selfhost-compiler/)与[路线图与限制](/docs/roadmap/)。
