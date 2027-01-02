---
title: 离线包管理
description: Jadeer 离线 vendored 包管理：vendor 目录布局、jadeer.json 包清单、sourceRoot 自动模块映射、jadeer.lock.json 与 jadeer deps 命令。
section: 工程与参考
order: 2
updated: 2027-01-02
---

Jadeer 当前提供 **纯本地、离线的源码包管理**：用户自行下载/解压依赖，依赖必须放在项目目录的 `vendor/` 中并随项目提交。包管理器不访问网络，不提供 registry、publish、search 或自动下载。

## 1. 目录布局

```text
my-project/
├── jadeer.json
├── jadeer.lock.json
├── .jadeer/
│   └── modules.json            # 生成文件，不提交
├── vendor/
│   └── jadeer-collections/
│       ├── jadeer.json          # 本地包清单
│       └── src/
│           ├── graph.jde
│           └── symbol_graph.jde
└── main.jde
```

`vendor/` 必须纳入版本控制；`.jadeer/` 是生成目录，应加入 `.gitignore`。

## 2. 项目清单 `jadeer.json`

```json
{
  "name": "jadeer-rag",
  "version": "0.1.0",
  "entry": "main.jde",
  "semaRoot": ".",
  "dependencies": {
    "jadeer-collections": {
      "version": "0.1.0"
    }
  }
}
```

这个清单来自 `jadeer-rag`——一个用 `jadeer-collections` 的图结构做符号关系检索的项目，它自己的用法见 [jadeer-rag：本地检索索引](/docs/jadeer-rag/)。

第一版只支持项目内 vendored 依赖：

- 依赖目录固定为 `vendor/<package-name>/`
- `dependencies.<name>.version` 必须与包清单的 `version` 精确一致
- 不支持 `path`、`git`、`registry` 等远程/外部路径依赖

## 3. 包清单 `vendor/<name>/jadeer.json`

```json
{
  "name": "jadeer-collections",
  "version": "0.1.0",
  "semaRoot": ".",
  "sourceRoot": "src",
  "dependencies": {
    "jadeer-utils": {
      "version": "0.2.0"
    }
  }
}
```

字段：

| 字段 | 说明 |
|---|---|
| `name` | 可选；省略时使用 `vendor/` 目录名（若填写则必须一致） |
| `version` | 可选；省略时使用依赖声明中的精确版本（若填写则必须一致） |
| `semaRoot` | 包独立开发时的项目源码根（供包自己运行测试） |
| `sourceRoot` | 对外暴露的模块源码子目录，如 `src`；省略时为 `.`（整个包根）；该目录下所有 `.jde` 自动可导入 |
| `exports` | 可选：额外模块名 → 包内相对文件路径别名；不需要逐文件列出时留空即可 |
| `dependencies` | 传递依赖，同样必须 vendored 在根项目 `vendor/` |

包名中的 `-` 在 import 命名空间中转换为 `_`：

```text
jadeer-collections → jadeer_collections
```

当 `sourceRoot` 为 `src` 时，`src/` 下所有 `.jde` 自动出现在包命名空间中：

```text
src/graph.jde        → jadeer_collections.graph
src/symbol_graph.jde → jadeer_collections.symbol_graph
src/foo/bar.jde      → jadeer_collections.foo.bar
```

不需要把每个文件写进 `exports`。包内模块之间的导入建议使用相对导入或完整包名导入：

```jadeer
from .graph import Graph
```

或：

```jadeer
from jadeer_collections.graph import Graph
```

兼容已有库：包内旧式的根路径导入（例如 `from src.graph import Graph`）会自动重新映射到当前包命名空间，vendored 库不需要修改源码。包清单中 `name`、`version`、`sourceRoot`、`exports` 都可以省略按约定推断，因此只带 `entry`/`semaRoot` 的已有 `jadeer.json` 也可以直接 vendoring 使用。

## 4. 编译器 module map

包管理器根据根项目与 vendored 包的清单生成：

```text
.jadeer/modules.json
```

格式：

```json
{
  "schemaVersion": 1,
  "packages": {
    "jadeer_collections": {
      "root": "vendor/jadeer-collections",
      "sourceRoot": "src",
      "exports": {}
    }
  }
}
```

编译器在项目模式加载源码时自动读取 `<semaRoot>/.jadeer/modules.json`：

- `from jadeer_collections.graph import SymbolGraph` 解析到 `sourceRoot` 下的 `graph.jde`
- `sourceRoot` 下所有文件都能自动导入，`exports` 只用于额外别名
- 包内相对导入通过完整的包模块名解析
- `vendor/` 和 `.jadeer/` 不参与 CLI 的“项目全量模块”扫描
- 包源码位于项目内，不依赖外部绝对路径

## 5. 命令

```powershell
jadeer deps install [--project <dir>]
jadeer deps check [--project <dir>] [--locked]
jadeer deps tree [--project <dir>]
jadeer deps list [--project <dir>]
jadeer deps why <package> [--project <dir>]
jadeer deps --help
```

说明：

- `install`：递归解析 vendored 包及其传递依赖，写出 `.jadeer/modules.json` 和 `jadeer.lock.json`
- `check`：不联网地重新校验包清单、解析结果、module map 和 lockfile
- `tree`：打印本地依赖树
- `list`：列出已解析包
- `why`：打印某个包的引入链

## 6. lockfile

```json
{
  "lockVersion": 1,
  "packages": {
    "jadeer-collections": {
      "name": "jadeer-collections",
      "version": "0.1.0",
      "source": "vendored",
      "path": "vendor/jadeer-collections",
      "manifestHash": "fnv1a64:...",
      "sourceHash": "fnv1a64:...",
      "dependencies": []
    }
  }
}
```

- 只记录项目内相对路径和内容哈希
- 可用于检测 vendored 源码是否被修改
- 应用项目应提交 `jadeer.lock.json`；`.jadeer/modules.json` 由 `deps install` 重新生成

## 7. 添加/更新依赖

1. 用户自行下载或解压包到 `vendor/<name>/`
2. 确认 `vendor/<name>/jadeer.json` 存在且字段合法
3. 在项目 `jadeer.json` 的 `dependencies` 中声明包名与精确版本
4. 运行：

```powershell
jadeer deps install
jadeer deps check --locked
```

更新包时替换 `vendor/<name>/`，再运行 `jadeer deps install` 更新 lockfile。

## 8. 当前范围与限制

当前实现仅支持：

- 项目内 vendored 包
- 精确版本匹配
- `sourceRoot` 全目录自动模块映射（`exports` 仅作可选别名）
- 无环/传递依赖解析
- 离线校验与锁定
- 本地依赖树展示

暂不支持：

- 远程 registry / 自动下载 / git clone
- semver 范围解析
- 多版本共存（一个包名在 vendor 中只有一个版本）
- 包签名、publish、search、yank
- native extension 包依赖管理
