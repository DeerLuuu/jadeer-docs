# Jadeer 官方文档站

Jadeer 语言的中文官方文档网站，采用类似 Godot 文档的三栏式布局：固定顶栏、左侧章节导航、中间正文、右侧本页目录，并带有离线全文搜索、明暗主题、移动端抽屉目录、代码复制与示例切换。

站点完全静态化，不引用外部 CDN、字体、脚本或图片，可部署到 GitHub Pages、本地或局域网。当前内容基线为 **2026-12-21**，只描述公开仓库实际存在的**纯 native VM + 自举固定点**版本：Jadeer 自写编译器、C11 原生运行时 / VM / 26 项 Host Builtins、`.jbc` v2 与三级自举种子。**公开仓库没有 Rust 实现**；文档不再引用 Rust 参考实现、Rust CLI、Cargo 测试或 VS Code 工具包作为当前能力。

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

`.cmd` 包装器会绕过当前进程的 PowerShell 脚本执行策略。也可以直接运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\start-lan.ps1`。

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

构建时会把所有根绝对链接（`href="/..."`、`src="/..."`）加上基路径，并把搜索索引 URL 改为 `/jadeer-docs/...`；客户端通过 `<meta name="docs-base">` 读取同一基路径来加载 `search-index.json`。不设置该变量时基路径为 `/`。

> `dist/` 不提交到仓库，由 GitHub Actions 现场构建。

## 仓库结构

```text
.
├── LICENSE                MIT 许可证
├── content/docs/          20 篇 Markdown 文档（入门 4 / 语言指南 10 / 工程与参考 6）
├── examples/              9 个纯 native 自举链路可编译运行的示例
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
│   ├── verify-examples.mjs 用自举 stage1 + native VM 编译/校验/运行 9 个示例
│   └── verify-toolchain.mjs 验证纯 native 固定点种子与 4 个 fixture 的工具链
├── .github/workflows/     GitHub Pages 自动部署
├── build.mjs              静态站点生成器（支持 DOCS_BASE_PATH，输出到 dist/）
├── server.mjs             零依赖静态 HTTP 服务（/healthz、404、缓存、基路径）
├── start-lan.ps1 / .cmd   局域网后台启动
├── stop-lan.ps1 / .cmd    安全停止
├── setup-firewall.ps1 / .cmd 添加仅限本地子网的 Windows 防火墙规则
├── preview/               验收截图
└── .gitignore             node_modules / dist / .run / qa 临时目录
```

## 当前内容重点

- **快速开始 / 自举编译器**：只用 C11 原生工具与 `stage1.jbc` 种子构建、编译和运行；固定点 `stage1 == stage2 == stage3`（585,048 B，SHA-256 相同）、跨模块 HIR/链接、项目级发射、当前子集与限制。
- **语言概览 / 语法 / 函数 / 类型 / 类**：只写当前自举编译器可编译的子集（类、单继承、枚举、Array/String、模块、UTF-8/float、基础可空性），并明确列出未实现能力。
- **原生运行时**：C11 GC、VM、26 项 Host Builtins / 34 slots（含 `bytes.concat`、`bytes.fnv1a64`）、`.jbc` v1/v2、`jadeer-vm` / `jadeer-jbc` 与 native 测试基线。
- **标准库**：`std.fs` 文本与字节、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat/fnv1a64` 的实际 API。
- **事件/容器/高阶/异步/注解/VS Code 页面**：已用标题与正文明确标记“未实现 / 不在仓库范围”，不再展示成可用功能。
- **路线图**：纯 native 验证基线、下一阶段容器/标准库/错误处理/Sema/CLI 与 CI 优先级，以及明确后置项。

## 内容维护

### 新增或修改文档

在 `content/docs/` 新增 `.md` 文件，使用 front matter：

```yaml
---
title: 页面标题
navTitle: 侧栏标题        # 可选
description: 页面摘要
section: 语言指南          # 入门 / 语言指南 / 工程与参考
order: 20                 # 同组排序
navKey: docs               # 可选
updated: 2026-12-21       # 可选
---
```

`content/docs/index.md` 渲染为 `/docs/`，其他文件按文件名生成 `/docs/<slug>/`。修改后重新 `npm run build`。

### 内容事实原则

- 公开 Jadeer 仓库**没有 Rust 实现**：不得再写入 Rust 参考实现、`jadeer` Rust CLI、`cargo`/`rustc` 构建、Rust 测试数量或 Rust oracle 作为当前能力。
- 语言示例必须使用当前自举编译器可编译、并在 native VM 上运行通过的子集；未实现特性必须明确写“未实现”。
- 标准事实来源：公开主仓库 `README.md`、`compiler/src`、`compiler/fixtures`、`runtime-native/`、`build/selfhost/`，以及本地验证运行的 native 输出。
- 示例验证必须经 `stage1.jbc` 在 `jadeer-vm` 上编译 → `jadeer-jbc validate` → `jadeer-vm` 运行；不调用 Rust CLI。

### Markdown 扩展

- 代码块可在 info 中附标题：```` ```jadeer title="main.jde" ````；构建时用 highlight.js 着色。
- 提示块 `:::note|tip|warning|danger|status|info 标题 ... :::`，内部支持 Markdown。
- 标题自动生成中文锚点与右侧“本页目录”。
- `src/markdown.mjs` 在解析前补齐代码围栏、标题、表格和提示块两侧的空行。

## 质量检查

先构建并检查链接：

```powershell
npm run build
npm run check
```

`check` 遍历 `dist/` 下所有 HTML，检查内部链接、锚点、重复 id、必需产物、搜索索引与静态资源；非 `/` 基路径时还会验证内部绝对 URL 带正确基路径。当前基线：**22 个 HTML 页面**（首页 + 20 篇文档 + 自定义 404）、**1,333 个内部链接/资源**全部解析成功，搜索索引 20 条；基路径 `/` 与 `/jadeer-docs/` 均通过。

### 示例与工具链验证（纯 native，需要本地 Jadeer 克隆）

示例验证需要一份本地公开 Jadeer 仓库构建物：`runtime-native` 的 `jadeer-vm` 与 `jadeer-jbc`、`build/selfhost/stage1.jbc` 与 `compiler/fixtures`。**不需要 Rust / Cargo**。脚本会探测 `$env:JADEER_ROOT`、父目录、同级 `jadeer/` 目录与当前目录；也可以显式设置：

```powershell
$env:JADEER_ROOT = 'S:\jadeer'

# 在 Jadeer 仓库构建 native 工具（不需要 Rust）
cmake -S "$env:JADEER_ROOT\runtime-native" -B "$env:JADEER_ROOT\build" -G "Visual Studio 17 2022" -A x64
cmake --build "$env:JADEER_ROOT\build" --config Release --target jadeer-vm jadeer-jbc

# 回到文档仓库根目录
npm run verify
npm run verify:toolchain
```

- `npm run verify`：用自举 `stage1.jbc`（由 `jadeer-vm` 执行）编译 `examples/` 下每个示例 → `jadeer-jbc validate` → `jadeer-vm` 运行，逐字匹配输出。当前 **9 / 9** 通过，不调用 Rust。
- `npm run verify:toolchain`：核对 `stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均 585,048 B 且 SHA-256 相同；校验 `stage1.jbc` 合法；用 `stage1.jbc` + `jadeer-vm` 发射 `jbc_smoke`、`jbc_class_inherit`、`jbc_phase2_bytes`、`jbc_phase2_float_rounding` 四个 fixture 为 `.jbc` v2，`jadeer-jbc validate` 后由 `jadeer-vm` 执行并匹配 `add ok`、`inherit ok`、`std bytes ok`、`float rounding ok`。全程不调用 Rust。

## 当前验证结果（2026-12-21 更新）

- `npm run build`：21 个内容页面（首页 + 20 篇文档）与 1 个 404 页面构建成功，搜索索引 20 条。
- `npm run check`：22 个 HTML 页面、1,333 个内部链接/资源全部解析成功；基路径 `/` 与 `/jadeer-docs/` 均通过。
- `npm run verify`：**9 / 9** 示例由自举 stage1（native VM）编译、通过 `jadeer-jbc validate` 并匹配 `jadeer-vm` 输出，**未使用 Rust**。
- `npm run verify:toolchain`：纯 native 固定点种子一致；4 个 fixture 的发射、校验与 native VM 输出全部匹配，**未使用 Rust**。
- 浏览器实测（2026-12-21，`/jadeer-docs/` 线上 Pages）：21 条路由 × 桌面/移动端全部返回 200、每页一个 `h1`、无横向溢出、无控制台/页面/请求错误；搜索、Tab、代码复制、主题记忆、移动端导航与侧栏跳转均通过。

## 部署说明

- `server.mjs` 仅支持 GET/HEAD，拒绝路径穿越，返回正确的 `Content-Type`、缓存头与安全响应头，并为未知路径返回自定义 `404.html`；支持 `DOCS_BASE_PATH` 子路径预览。
- `/healthz` 返回 `{"ok":true,"service":"jadeer-docs",...}`。
- 站点是普通 HTTP 静态站点，不含账户、表单或任意代码执行入口。
- 页面内代码块由构建时静态着色，浏览器端不加载任何第三方脚本。
