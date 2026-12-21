# Jadeer 文档

Jadeer 官方中文文档的源码。在线地址：<https://deerluuu.github.io/jadeer-docs/>

文档使用自研的静态站点生成器，输出纯 HTML/CSS/JS，不依赖任何外部资源。

- **文档仓库**：<https://github.com/DeerLuuu/jadeer-docs>
- **Jadeer 主仓库**：<https://github.com/DeerLuuu/jadeer>
- **许可证**：[LICENSE](LICENSE)（MIT，Copyright (c) 2026 DeerLuuu）

## 内容结构

```text
content/docs/
├── 入门
│   ├── index.md                  文档总览
│   ├── getting-started.md        快速开始
│   ├── project-structure.md      项目结构
│   └── tutorial-wordcount.md     教程：词频统计
├── 语言指南
│   ├── language-overview.md      语言概览
│   ├── syntax-basics.md          基础语法
│   ├── functions-null-safety.md  函数与可空安全
│   ├── types-collections.md      类型与容器
│   ├── classes.md                类与继承
│   └── stdlib.md                 标准库
└── 工程与参考
    ├── cli-diagnostics.md        工具与诊断
    ├── runtime.md                编译器内部
    ├── native-runtime.md         原生运行时
    ├── selfhost-compiler.md      自举编译器
    └── roadmap.md                路线图与限制
```

每篇文档顶部的 front matter 决定它属于哪个分组、如何排序：

```yaml
---
title: 页面标题
description: 页面摘要，用于搜索与分享
section: 语言指南        # 入门 / 语言指南 / 工程与参考
order: 4                 # 同组内的顺序
navKey: language         # 可选，指定高亮的顶部导航项
---
```

## 写作约定

文档面向读者，而不是面向项目的开发历史。写新内容时请遵循：

- **先说是什么，再说怎么用。** 每个概念配一个可以运行的最小示例，并给出实际输出。
- **输出必须是真实的。** 示例的输出要来自实际的编译与运行，不能凭推测填写。
- **边界写进提示块。** 用 `:::note`、`:::tip`、`:::warning`、`:::danger` 承载注意事项，不要在正文里反复声明。
- **给出可搜索的错误关键词。** 提到编译失败时，写明诊断的代码或信息，方便读者对照。
- **不写开发过程的叙事。** 阶段编号、内部代号、与其他实现的对比都不属于文档内容。

可用的 Markdown 扩展：

| 写法 | 作用 |
|---|---|
| ```` ```jadeer title="hello.jde" ```` | 带文件名标题的代码块 |
| ```` ```text ```` | 输出或普通文本 |
| ```` ```powershell ```` | 命令 |
| `:::note 标题 … :::` | 提示块，类型有 `note`、`tip`、`warning`、`danger` |
| GFM 表格 | 自动带横向滚动容器 |

## 本地预览

需要 Node.js 20+。

```powershell
npm ci
npm run build
npm run preview        # http://127.0.0.1:8088/
```

## 检查

```powershell
npm run build
npm run check          # 检查内部链接、锚点、重复 id 与必需产物
```

`check` 会遍历 `dist/` 下的所有 HTML，确保每个内部链接与页内锚点都能解析。

### 验证示例

文档里的示例必须能在真实的 Jadeer 上运行。验证需要一份本地 Jadeer 仓库及其构建好的原生工具：

```powershell
$env:JADEER_ROOT = 'S:\jadeer'
cmake -S "$env:JADEER_ROOT\runtime-native" -B "$env:JADEER_ROOT\build" -G "Visual Studio 17 2022" -A x64
cmake --build "$env:JADEER_ROOT\build" --config Release --target jadeer-vm jadeer-jbc

npm run verify            # 编译并运行 examples/ 下的每个示例
npm run verify:toolchain  # 核对固定点，并运行 compiler/fixtures 中的回归用例
```

`verify` 用 `build/selfhost/stage1.jbc` 编译每个示例，经 `jadeer-jbc validate` 校验后运行，输出必须与期望逐字一致。

`verify:toolchain` 检查三份自举镜像的哈希是否一致，并逐一运行 `compiler/fixtures/` 中的正例与跨模块项目。

### 部署

推送到 `main` 后，GitHub Actions 会自动构建并发布到 GitHub Pages，见 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)。站点部署在项目路径 `/jadeer-docs/` 下，构建时通过 `DOCS_BASE_PATH` 指定。

本地模拟线上路径：

```powershell
$env:DOCS_BASE_PATH = '/jadeer-docs/'
npm run build
npm run check
node server.mjs --host 127.0.0.1 --port 8099
```

## 事实来源

修改文档内容时，以下列内容为准，不要凭记忆：

| 内容 | 依据 |
|---|---|
| 语言行为 | `compiler/fixtures/` 中的正例与反例，以及实际运行的结果 |
| 命令行选项 | `jadeer-vm --help`、`jadeer-jbc --help` 与 `compiler` 的 `--help` |
| 固定点数据 | `build/selfhost/fixpoint.txt` 与镜像的实际哈希 |
| 运行时细节 | `runtime-native/` 的源码与测试 |
| 能力边界 | [路线图与限制](content/docs/roadmap.md)，每一条都应经过实际验证 |
