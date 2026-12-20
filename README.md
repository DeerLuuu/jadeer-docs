# Jadeer 官方文档站

Jadeer 语言的中文官方文档网站，采用类似 Godot 文档的三栏式布局：固定顶栏、左侧章节导航、中间正文、右侧本页目录，并带有离线全文搜索、明暗主题、移动端抽屉目录、代码复制与示例切换。

站点完全静态化，不引用外部 CDN、字体、脚本或图片，可部署到 GitHub Pages、本地或局域网。当前内容基线为 **2026-12-21**，覆盖 Rust 参考实现、已达成固定点的自举编译器、C11 原生运行时 / VM / 26 项 Host Builtins、`.jbc` v2、VS Code 工具包 0.9.0 与路线图。

- **文档仓库**：<https://github.com/DeerLuuu/jadeer-docs>
- **在线文档（GitHub Pages）**：<https://deerluuu.github.io/jadeer-docs/>
- **Jadeer 主仓库**：<https://github.com/DeerLuuu/jadeer>
- **许可证**：[LICENSE](LICENSE)（MIT，Copyright (c) 2026 DeerLuuu）

文档站是独立仓库，不放在 Jadeer 主仓库中；GitHub Actions 在每次推送到 `main` 时自动构建并部署到 GitHub Pages。

## 本地运行

需要 Node.js 20+：

```powershell
cd S:\jadeer-docs
npm ci
npm run build
npm run preview
```

`preview` 只监听 `127.0.0.1:8088`，适合本机验收。要启动局域网服务：

```powershell
.\start-lan.cmd
```

脚本会以隐藏的后台 Node 进程启动 `server.mjs`，绑定 `0.0.0.0:8088`，并把 PID 与运行日志放在 `.run/`。关闭服务：

```powershell
.\stop-lan.cmd
```

`.cmd` 包装器会绕过本机 PowerShell 的脚本执行策略（仅对本次进程生效）。也可以直接运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\start-lan.ps1`。

## GitHub Pages 部署

本仓库的 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) 在 push 到 `main` 或手动 `workflow_dispatch` 时执行：

1. `actions/checkout` 拉取仓库；
2. `actions/setup-node` 安装 Node.js 22，并执行 `npm ci`；
3. 设置 `DOCS_BASE_PATH=/jadeer-docs/` 运行 `npm run build` 与 `npm run check`；
4. 上传 `dist/` 为 Pages artifact，由 `actions/deploy-pages` 部署到 `github-pages` 环境。

仓库 Settings → Pages 的 Source 为 **GitHub Actions**。文档站地址是 **<https://deerluuu.github.io/jadeer-docs/>**（项目页，基路径 `/jadeer-docs/`）。

### 本地模拟 Pages 子路径

`build.mjs`、`scripts/check.mjs`、`server.mjs` 与客户端搜索都支持 `DOCS_BASE_PATH`：

```powershell
$env:DOCS_BASE_PATH = '/jadeer-docs/'
npm run build
npm run check
node server.mjs --host 127.0.0.1 --port 8099
# 访问 http://127.0.0.1:8099/jadeer-docs/（访问 / 会 302 到 /jadeer-docs/）
```

构建时会把所有根绝对链接（`href="/..."`、`src="/..."`）加上基路径，并把搜索索引 URL 改为 `/jadeer-docs/...`；客户端通过 `<meta name="docs-base">` 读取同一基路径来加载 `search-index.json`。不设置该变量时基路径为 `/`，本地 / 局域网访问方式不变。

> `dist/` 不提交到仓库，由 GitHub Actions 现场构建；请勿把根路径构建产物直接推送到 Pages 子路径。

## 仓库结构

```text
.
├── LICENSE                MIT 许可证
├── content/docs/          20 篇 Markdown 文档（入门 4 / 语言指南 10 / 工程与参考 6）
├── examples/              22 个可被当前 jadeer CLI 检查运行的示例
├── src/
│   ├── assets/            styles.css / app.js / favicon.svg（无外部依赖）
│   ├── docs.mjs           文档页模板（侧栏、TOC、翻页）
│   ├── home.mjs           官网首页模板
│   ├── highlight.mjs      highlight.js + 自定义 Jadeer 语法高亮
│   ├── icons.mjs          内联 SVG 图标与 Jadeer 品牌标识
│   ├── layout.mjs         页头、页脚、搜索弹层、文档外壳
│   └── markdown.mjs       Front matter、Markdown、提示块、代码块、TOC
├── scripts/
│   ├── check.mjs          内部链接、锚点、资源与搜索索引检查（支持基路径）
│   ├── verify-examples.mjs 用真实 jadeer-cli 检查/运行 22 个示例并比对输出
│   └── verify-toolchain.mjs 验证自举编译器 → jadeer-jbc → jadeer-vm 原生链路
├── .github/workflows/     GitHub Pages 自动部署
├── build.mjs              静态站点生成器（支持 DOCS_BASE_PATH，输出到 dist/）
├── server.mjs             零依赖静态 HTTP 服务（/healthz、404、缓存、基路径）
├── start-lan.ps1 / .cmd   局域网后台启动
├── stop-lan.ps1 / .cmd    安全停止
├── setup-firewall.ps1 / .cmd 添加仅限本地子网的 Windows 防火墙规则
├── preview/               首页、自举编译器文档页等验收截图
└── .gitignore             node_modules / dist / .run / qa 临时目录
```

## 当前内容重点

- **自举编译器**（`/docs/selfhost-compiler/`）：自举固定点 stage1 == stage2 == stage3（585,048 B，SHA-256 一致）、跨模块 HIR/链接、项目级发射、驱动脚本、当前语言子集、18/18 正例与 8/8 负例、Rust 独立性边界与下一阶段优先级。
- **原生运行时**（`/docs/native-runtime/`）：RN-A 至 RN-J、26 项 Host Builtins / 34 slots（含 `bytes.concat`、`bytes.fnv1a64`）、A1/A2 工具链、`.jbc` v1/v2 与测试基线。
- **语言概览**（`/docs/language-overview/`）：三条实现路径能力矩阵、2026-12-21 最新基线；各语言页开头的“实现路径”提示区分 Rust oracle 与自举编译器。
- **标准库**（`/docs/stdlib/`）：`std.fs` 文本与字节、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat/fnv1a64`、Host Builtin 映射与限制。
- **VS Code 工具包**（`/docs/vscode-toolkit/`）：0.9.0 功能、设置、命令、诊断降级、109 + 153 项测试与 pre-LSP 边界。
- **路线图**（`/docs/roadmap/`）：固定点之后的优先级——容器、基础标准库/转换、错误处理、Sema 一致性、简化 CLI 与 CI。

## 内容维护

### 新增或修改文档

在 `content/docs/` 新增 `.md` 文件，使用以下 front matter：

```yaml
---
title: 页面标题
navTitle: 侧栏标题        # 可选
description: 页面摘要，用于 SEO、首页卡片与搜索
section: 语言指南          # 入门 / 语言指南 / 工程与参考
order: 20                 # 同组排序
navKey: docs               # 可选：docs/language/runtime/selfhost/roadmap
updated: 2026-12-21       # 可选：内容基线日期
---
```

`content/docs/index.md` 渲染为 `/docs/`，其他文件按文件名生成 `/docs/<slug>/`。修改后重新 `npm run build`。

### Markdown 扩展

- 代码块可在 info 中附标题：```` ```jadeer title="main.jde" ````；构建时用 highlight.js 着色。
- 提示块：

  ```markdown
  :::tip 可选标题
  提示内容，支持 **Markdown**。
  :::
  ```

  类型有 `note`、`tip`、`warning`、`danger`、`status`、`info`。
- 标题自动生成稳定的中文锚点与右侧“本页目录”。
- 页面内可用原始 HTML 书写小型卡片；`content/docs/index.md` 中的 `doc-entry-grid` 是示例。
- `src/markdown.mjs` 在解析前补齐代码围栏、标题、表格和提示块两侧的空行，避免稠密 Markdown 被错误解析。

### 更新首页与事实来源

首页特性、统计数字、路线图和文案在 `src/home.mjs`；导航、状态标签、日期与基路径在 `site.config.mjs`。项目事实来自独立的 Jadeer 主仓库（<https://github.com/DeerLuuu/jadeer>），更新内容时优先核对：

- `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`（固定点、阶段 1–4、验证与限制）
- `docs/JADEER_RUST_INDEPENDENCE_2026-12-21.md`（脱离 Rust 的边界）
- `docs/JADEER_NEXT_STEPS_2026-12-21.md`（下一阶段优先级）
- `docs/JADEER_STD_BYTES.md`、`docs/JADEER_STD_TEXT_NUM.md`、`docs/JADEER_HOST_BUILTINS_CONTRACT.md`
- `runtime-native/README.md`、`scripts/README.md`、`docs/JADEER_VSCODE_TOOLKIT_SUMMARY.md`

主仓库中一些旧文档开头保留历史阶段名/旧数字，不要仅凭标题更新站点。

## 质量检查

先构建并检查链接：

```powershell
npm run build
npm run check
```

`check` 会遍历 `dist/` 下所有 HTML，检查内部链接、页内锚点、重复 id、必需产物、搜索索引与静态资源；在 `DOCS_BASE_PATH` 非 `/` 时会验证所有内部绝对 URL 都带正确基路径。当前基线：**22 个 HTML 页面**（首页 + 20 篇文档 + 自定义 404）、**1,467 个内部链接/资源**全部解析成功，搜索索引 20 条；基路径 `/` 与 `/jadeer-docs/` 均验证通过。

### 示例与工具链验证（需要本地 Jadeer 主仓库）

22 个示例与 4 个自举 fixture 验证需要 Jadeer 主仓库的本地构建物（Rust CLI、`jadeer-vm`、`jadeer-jbc` 与自举编译器源码）。脚本会依次自动探测 `$env:JADEER_ROOT`、当前目录的父目录、同级的 `jadeer/` 目录和当前目录；也可以显式设置：

```powershell
$env:JADEER_ROOT = 'S:\jadeer'

# 在 Jadeer 主仓库：构建 Rust CLI 及 native 工具（如尚未构建）
cargo build --manifest-path "$env:JADEER_ROOT\runtime\Cargo.toml" -p jadeer-cli

# 回到文档仓库根目录
npm run verify
npm run verify:toolchain
```

- `verify`：逐个运行 `examples/` 下 **22 个示例**，要求 `jadeer check` 通过且 `jadeer run` 输出逐字匹配预期。
- `verify:toolchain`：验证 `jadeer check compiler/src` exit 0，并把 `jbc_smoke`、`jbc_class_inherit`、`jbc_phase2_bytes`、`jbc_phase2_float_rounding` 经“自举编译器发射 `.jbc` v2 → `jadeer-jbc validate` → `jadeer-vm` 执行”全链路，输出分别为 `add ok`、`inherit ok`、`std bytes ok`、`float rounding ok`。

## 当前验证结果（2026-12-21 更新）

- `npm run build`：21 个内容页面（首页 + 20 篇文档）与 1 个 404 页面构建成功，搜索索引 20 条。
- `npm run check`：两种基路径均通过，22 个 HTML 页面、1,467 个内部链接/资源全部解析成功。
- `npm run verify`：**22 / 22** 示例的 `check` 与 `run` 均通过并逐字匹配输出。
- `npm run verify:toolchain`：自举源码检查通过；4 个 fixture 的发射、校验与原生 VM 输出全部匹配。
- 子路径浏览器实测（`/jadeer-docs/`）：21 条路由 × 桌面/移动端全部返回 200、每页一个 `h1`、无横向溢出、无控制台/页面/请求错误；搜索、Tab、代码复制、主题记忆、移动端导航与侧栏跳转均通过，`/` 正常跳转至基路径。

## 部署说明

- `server.mjs` 仅支持 GET/HEAD，拒绝路径穿越，返回正确的 `Content-Type`、缓存头与安全响应头，并为未知路径返回自定义 `404.html`；支持 `DOCS_BASE_PATH` 子路径预览。
- `/healthz` 返回 `{"ok":true,"service":"jadeer-docs",...}`，可用于探活。
- 站点是普通 HTTP 静态站点，不含账户、表单或任意代码执行入口。
- 页面内代码块由构建时静态着色，浏览器端不加载任何第三方脚本。
