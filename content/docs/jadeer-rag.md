---
title: jadeer-rag：本地检索索引
description: 用 Jadeer 写的本地 RAG 检索基础：把 Jadeer 项目、Markdown 与 JSON 切分成统一的 Chunk，建立 BM25、字段化模糊搜索与 RRF 融合索引；支持 index / incremental / search / serve 四种命令，含可照做的小语料演练。
section: 工程与参考
order: 19
updated: 2027-01-02
---

`jadeer-rag` 是一个用 Jadeer 实现的**本地检索索引**：你告诉它几个目录，它把其中的 Jadeer 项目、Markdown 文档和 JSON 文件切分成统一的检索单元（Chunk），再为这些 Chunk 建立可以模糊匹配的全文索引。之后用一个命令就能查询，也可以把它当成常驻的搜索服务。

它解决的是 RAG 流程里“**把资料可靠地切分、索引、召回**”这一段：给定一个查询，找出最相关的几段原文。向量嵌入、LLM 生成与语义重排不在它的范围内——索引结构已经为这些扩展留好了位置，但目前它是一个纯词法的检索器，不需要模型，也不联网。

- 源码仓库：[DeerLuuu/jadeer-rag](https://github.com/DeerLuuu/jadeer-rag)
- 纯 Jadeer 实现，只依赖核心语言、标准库与 [`jadeer-collections`](/docs/jadeer-collections/)（通过离线包管理以 vendored 方式引入）。
- 它本身也是一个 Jadeer 项目：根目录有 `jadeer.json`、`main.jde`，以及 `search/`、`store/`、`parser/`、`scanner/`、`importer/` 几个模块目录。

## 它能做什么

| 能力 | 说明 |
|---|---|
| 多根目录扫描 | 在 `rag.json` 里配置任意多个根目录，每个根指定类型（Jadeer 项目、Markdown、JSON）与排除规则 |
| 三种数据源统一成 Chunk | Jadeer 项目经 `jadeer symbols` 导出符号与关系；Markdown 按标题层级切成章节；JSON 按叶子值展开 |
| 混合检索 | 英文与标识符查询同时走 BM25 全文检索与字段化模糊匹配，再用 RRF 融合；中文查询走带二字、三字片段的 BM25 |
| 容错 | 拼错的标识符会被候选扩展纠正（`gretr` 也能找到 `greet`） |
| 过滤 | 查询里可以写 `kind:symbol`、`root:bot`、`path:greeter` 这样的过滤条件 |
| 增量更新 | 根据文件指纹只重新解析变化过的文件；没有变化时立即返回 |
| 常驻服务 | `serve` 把索引加载一次，然后从标准输入逐行读取查询 |

## 安装

1. 取得仓库（它不随 Jadeer 主仓库分发）：

   ```powershell
   git clone https://github.com/DeerLuuu/jadeer-rag.git
   cd jadeer-rag
   ```

2. 准备一份 Jadeer 工具链（`jadeer.exe`、`jadeer-vm.exe`、`stage1.jbc` 在同一目录，见[快速开始](/docs/getting-started/)）。`jadeer-rag` 在导入 Jadeer 项目时会调用 `jadeer symbols`，所以 `rag.json` 里的 `jadeerPath` 要指向一个可用的 `jadeer.exe`。

3. 安装依赖并检查项目。`jadeer-rag` 依赖 `jadeer-collections`，仓库里已经带着一份 vendored 副本：

   ```powershell
   jadeer deps install
   jadeer deps check --locked
   jadeer check
   ```

   前两条命令写出 `jadeer.lock.json` 与 `.jadeer/modules.json`，详见[包管理](/docs/package-management/)。

4. 复制配置模板：

   ```powershell
   Copy-Item rag.example.json rag.json
   ```

   然后按下面的说明编辑 `rag.json`。

## 配置 rag.json

`rag.json` 位于项目根目录，告诉索引器到哪里找资料：

```json
{
  "jadeerPath": "C:/jadeer/build/Release/jadeer.exe",
  "roots": [
    { "id": "notes", "kind": "markdown", "path": "C:/work/rag-demo/docs" },
    { "id": "bot", "kind": "jade", "path": "C:/work/rag-demo/bot" }
  ],
  "exclude": [".jadeer-rag", "runtime", "build", ".git", "node_modules", "vendor"]
}
```

| 字段 | 说明 |
|---|---|
| `jadeerPath` | `jadeer.exe` 的路径；导入 Jadeer 项目时用它执行 `jadeer symbols` |
| `roots` | 要索引的根目录。`id` 是根的名字，会出现在结果的 `chunk_id` 里；`kind` 是 `jade`、`markdown` 或 `json`；`path` 是目录 |
| `exclude` | 在所有根下都跳过的目录名 |

:::warning 根目录请写绝对路径
`kind` 为 `jade` 的根如果写成相对路径，导入项目时会以 `Uncaught HostBadArg: path.relative` 失败（`markdown` 根不受影响）。`path` 请写成绝对路径。
:::

`rag.json` 是本地文件（含本机路径），仓库的 `.gitignore` 已经忽略它。

## 动手：给一个小语料建索引

下面用一个可以照着做的小例子走完全部流程。先准备两份资料：一份 Markdown 笔记，和一个很小的 Jadeer 项目。

`C:\work\rag-demo\docs\alarm.md`（中文内容用来演示中文检索）：

```markdown
# 报警系统

报警系统在夜间自动布防。

## 传感器

门被打开时，门传感器会触发报警。

## 排障

如果报警系统没有布防，请先检查电池，再检查传感器是否在线。
```

`C:\work\rag-demo\bot\` 是一个带清单的 Jadeer 项目：

```text
bot\
  jadeer.json
  main.jde
  lib\greeter.jde
```

`jadeer.json`：

```json
{ "name": "greeter-bot", "semaRoot": "." }
```

`main.jde`：

```jadeer
from lib.greeter import greet

func main() -> void:
    print(greet("jadeer"))
```

`lib\greeter.jde`：

```jadeer
func greet(name: String) -> String:
    return "hello " + name
```

把 `rag.json` 写成上面示例的内容（两个根分别指向 `C:/work/rag-demo/docs` 与 `C:/work/rag-demo/bot`），然后在 `jadeer-rag` 的根目录运行：

```powershell
jadeer run -- index
```

```text
roots: 2
notes: 1 files
bot: 3 files
total: 4
projects: 1
project root=bot | status=project | project_dir=C:\work\rag-demo\bot | sema_root=C:\work\rag-demo\bot | entry=C:\work\rag-demo\bot\main.jde | files=2
imported projects: 1 | failed: 0
symbols: 2 | edges: 2
symbol chunks: 2
markdown: 1 indexed, 0 failed
json: 1 indexed, 0 failed
chunks: 7
search targets: 23
bm25: docs=7 | vocab=93 | avg_len=19.142857142857142
indexed files: 4 | failed files: 0
wrote index: .jadeer-rag
index state generation: 1
```

读一遍这些数字：

- `notes` 根下扫描到 1 个 Markdown 文件；`bot` 根下有 `main.jde`、`lib\greeter.jde` 与 `jadeer.json` 三个文件。
- `bot` 被识别为一个 Jadeer 项目，`jadeer symbols` 从它导出了 2 个符号（`greet` 与 `main`）与 2 条关系。
- 最后得到 7 个 Chunk：2 个符号、3 个 Markdown 章节（报警系统、传感器、排障——每个有正文的标题各一个）与 2 个 JSON 叶子（`jadeer.json` 的 `/name` 与 `/semaRoot`）。

## 查询

```powershell
jadeer run -- search greet
```

```text
loaded index: chunks=7 | targets=23
expanded terms: []
bm25 query: greet
bm25 hits: 1
2.2405823047306646 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet
fuzzy query: greet
fuzzy hits: 1
465.0 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | field=title
rrf hits: 1
0.03278688524590164 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | bm25_rank=1 | fuzzy_rank=1
```

一次查询依次打印五段：

1. **`loaded index`**：加载了多少 Chunk 与模糊搜索目标。
2. **`expanded terms`**：候选扩展为拼错的词补出的词项（没有拼错时是空列表）。
3. **`bm25`**：全文检索的命中，每行是「分数 | chunk_id | 类型 | 相对路径 | 标题」。
4. **`fuzzy`**：在字段化目标上的模糊匹配，多出一列 `field=`，说明匹配的是哪个字段（`title`、`qualified_name`、`heading_path`、`rel_path`、`json_pointer`、`module`、`container`）。
5. **`rrf`**：两路结果融合后的最终排序，多出 `bm25_rank=` 与 `fuzzy_rank=`（只在一路出现的 Chunk 另一路为 0）。

### 拼错的标识符也能找到

```powershell
jadeer run -- search gretr
```

```text
loaded index: chunks=7 | targets=23
expanded terms: [greet, greeter]
bm25 query: gretr greet greeter
bm25 hits: 2
2.4186998540573486 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet
1.0654485512088496 | chunk:json:bot:jadeer.json:/name | json | jadeer.json | /name
fuzzy query: gretr
fuzzy hits: 1
67.5 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | field=qualified_name
rrf hits: 2
0.03278688524590164 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | bm25_rank=1 | fuzzy_rank=1
0.016129032258064516 | chunk:json:bot:jadeer.json:/name | json | jadeer.json | /name | bm25_rank=2 | fuzzy_rank=0
```

`expanded terms` 把 `gretr` 扩展成了 `greet` 与 `greeter`（都来自索引里的字段文本），于是 BM25 找到了 `greet` 符号，也找到了 `jadeer.json` 里值为 `"greeter-bot"` 的 `/name`；模糊那一路用带编辑距离的匹配直接命中了 `greet` 的 `qualified_name`。

### 中文查询

```powershell
jadeer run -- search 报警
```

```text
loaded index: chunks=7 | targets=23
expanded terms: []
bm25 query: 报警
bm25 hits: 3
1.0609701496507666 | chunk:markdown:notes:alarm.md:0 | markdown | alarm.md | 报警系统
0.7347146318202625 | chunk:markdown:notes:alarm.md:1 | markdown | alarm.md | 传感器
0.5398866711891473 | chunk:markdown:notes:alarm.md:2 | markdown | alarm.md | 排障
fuzzy: skipped (Chinese query uses BM25 primary)
rrf hits: 3
0.01639344262295082 | chunk:markdown:notes:alarm.md:0 | markdown | alarm.md | 报警系统 | bm25_rank=1 | fuzzy_rank=0
0.016129032258064516 | chunk:markdown:notes:alarm.md:1 | markdown | alarm.md | 传感器 | bm25_rank=2 | fuzzy_rank=0
0.015873015873015872 | chunk:markdown:notes:alarm.md:2 | markdown | alarm.md | 排障 | bm25_rank=3 | fuzzy_rank=0
```

中文查询只走 BM25（分词时对连续中文同时生成二字与三字的片段），所以显示 `fuzzy: skipped`。三个章节都包含“报警”，按相关度排序。

### 过滤

查询里的 `字段:值` 是过滤条件，其余的词才是检索词：

| 写法 | 作用 |
|---|---|
| `kind:symbol` / `kind:markdown` / `kind:json` | 只保留某种 Chunk |
| `root:bot` | 只在 id 为 `bot` 的根里找 |
| `path:greeter` | 只保留相对路径包含 `greeter` 的 Chunk |
| `lang:jade` | 等价于 `kind:symbol` |
| `field:title` | 只让模糊匹配看 `title` 字段 |

```powershell
jadeer run -- search kind:json gretr
```

```text
loaded index: chunks=7 | targets=23
expanded terms: [greet, greeter]
bm25 query: gretr greet greeter
bm25 hits: 1
1.0654485512088496 | chunk:json:bot:jadeer.json:/name | json | jadeer.json | /name
fuzzy query: gretr
fuzzy hits: 0
rrf hits: 1
0.01639344262295082 | chunk:json:bot:jadeer.json:/name | json | jadeer.json | /name | bm25_rank=1 | fuzzy_rank=0
```

过滤条件对 BM25 一路应用 `root`、`kind`、`lang`、`path`；对模糊一路主要约束 `field`（所以上面的模糊一路没有命中：`greet` 是符号，不是 JSON）。用双引号可以括起一个短语。

## 增量更新

修改、新增或删除文件之后运行 `incremental`。比如把 `alarm.md` 的“排障”一节改成“……再检查传感器是否在线，并确认传感器已经复位。”：

```powershell
jadeer run -- incremental
```

```text
roots: 2
notes: 1 files
bot: 3 files
total: 4
projects: 1
project root=bot | status=project | project_dir=C:\work\rag-demo\bot | sema_root=C:\work\rag-demo\bot | entry=C:\work\rag-demo\bot\main.jde | files=2
incremental: changed=1 | deleted=0 | unchanged=3
reimported projects: 0 | failed: 0
markdown files: 1 indexed, 0 failed
json files: 0 indexed, 0 failed
symbols: 2 | edges: 2
chunks: 7
search targets: 23
bm25: docs=7 | vocab=107 | avg_len=21.571428571428573
indexed files: 4 | failed files: 0
wrote index: .jadeer-rag
index state generation: 2
```

- 每个文件按大小与 FNV-1a 64 指纹判断 `changed` / `deleted` / `unchanged`；Jadeer 项目里只要有 `.jde` 变化，整个项目就重新导入。
- 没有变化时输出 `incremental: no changes` 并直接退出；第一次在没有索引的目录里运行会自动做一次完整构建。
- 增量只发生在“解析源文件与导入符号”这一层：只要有变化，`search_targets`、BM25 与 `index_state.json` 仍会从合并后的完整 Chunk 集合重建（所以 Chunk 数不变，词表却从 93 变成了 107）。

## 常驻搜索服务

每次 `search` 都要先把索引加载一遍。查询很多时用 `serve`：加载一次，然后从标准输入逐行读取查询。

```powershell
jadeer run -- serve
```

启动信息写到标准错误：`search service ready: chunks=7 | targets=23`。之后每行一个查询，输出格式与 `search` 相同（不含 `loaded index` 行），每个查询结束后追加一行 `---END---` 并立即刷新；输入 `quit`、`exit` 或关闭标准输入即退出。输入一行 `greet`：

```text
expanded terms: []
bm25 query: greet
bm25 hits: 1
2.3189948758653434 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet
fuzzy query: greet
fuzzy hits: 1
465.0 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | field=title
rrf hits: 1
0.03278688524590164 | chunk:symbol:sym:bot:lib.greeter::greet | symbol | lib/greeter.jde | greet | bm25_rank=1 | fuzzy_rank=1
---END---
```

:::note 输入编码与并发
`serve` 的输入应当是 UTF-8 无 BOM 的文本行；PowerShell 的文本管道可能给首行加 BOM，建议用明确按 UTF-8 写入的脚本或客户端发送。Jadeer 的异步是单线程协作式的，所以一个 `serve` 进程串行处理查询；需要并发时启动多个进程，由外部调度器分发。
:::

## 索引里有什么

所有产物都写在项目根目录的 `.jadeer-rag/` 下（已被 `.gitignore` 忽略），全部是 UTF-8 的 JSON 文件：

| 文件 | 内容 |
|---|---|
| `files.json` | 扫描到的文件、指纹与状态 |
| `projects.json` | 识别出的 Jadeer 项目 |
| `symbols.json` / `edges.json` | 从 Jadeer 项目导出的符号与关系 |
| `chunks.json` | 全部检索单元（一个 JSON 数组） |
| `search_targets.json` | 字段化的模糊搜索目标 |
| `index_state.json` | 增量状态：`generation`、`chunkCount` 与每个文件对应的 Chunk |
| `bm25_stats.json` | BM25 参数与统计 |
| `bm25_manifest.json`、`bm25_postings_0.json` … `bm25_postings_15.json` | 词项到分片的映射，以及 16 个分片的倒排表 |

想在别的程序里直接使用这些数据，可以用 [`std.json`](/docs/stdlib/#stdjson) 读取。`chunks.json` 里的一条 Markdown 记录长这样：

```json
{
  "id": "chunk:markdown:notes:alarm.md:0",
  "kind": "markdown",
  "root_id": "notes",
  "rel_path": "alarm.md",
  "title": "报警系统",
  "heading_path": ["报警系统"],
  "json_pointer": "",
  "start_line": 1,
  "end_line": 3,
  "text": "# 报警系统\n\n报警系统在夜间自动布防。",
  "status": "current",
  "symbol_id": "",
  "metadata": { "source_kind": "markdown", "has_heading": true }
}
```

符号 Chunk 的 `id` 形如 `chunk:symbol:sym:bot:lib.greeter::greet`，`title` 是符号名，`symbol_id` 指向 `symbols.json` 里的记录，`text` 是一段“限定名 / 种类 / 模块 / 签名 / 文件位置”的摘要，`metadata` 里带 `qualified_name`、`module` 与 `container`。JSON Chunk 的 `title` 与 `json_pointer` 是同一个 JSON Pointer，`text` 形如 `/name = "greeter-bot"`，没有行号（`start_line` 与 `end_line` 为 0）。

## 工作原理

### Chunk 是怎么切出来的

| 数据源 | 切分规则 |
|---|---|
| Jadeer 项目（`kind: "jade"`） | 对每个识别出的项目执行 `jadeer symbols <entry> --stdout`（见[符号导出](/docs/cli-diagnostics/#符号导出-jadeer-symbols)），每个符号生成一个 `kind = "symbol"` 的 Chunk；符号之间的调用、导入与引用关系保存为边 |
| Markdown（`kind: "markdown"`） | 按标题层级切分：跳过 YAML frontmatter 并从其中读取 `title`；每个**有正文**的标题生成一个 Chunk，记录标题路径与起止行号（1 起始，包含端点）；第一个标题之前的正文生成一个 preamble Chunk；代码块里的标题不算 |
| JSON（`kind: "json"`） | 递归展开，每个叶子值生成一个 Chunk，用 JSON Pointer（如 `/roots/0/path`）作标识；空对象与空数组也会生成 `{}` / `[]` |

### 检索

- **分词**：ASCII 按标识符与单词切分；连续中文同时生成二字与三字片段。
- **BM25**：`k1 = 1.2`、`b = 0.75`，对全文词项打分。中文片段的权重：单字 1.0、二字 1.0、三字 0.65；候选扩展词 0.6。
- **候选扩展**：只对 ASCII 词项，从索引的字段文本里找编辑距离相近的词（长度不超过 4 的最多距离 1，更长的最多距离 2；每个词最多 3 个候选，整条查询最多 12 个）。
- **模糊匹配**：不扫描正文，只扫描字段化目标——每个 Chunk 的 `title`、`rel_path`，符号的 `qualified_name`、`module`、`container`，Markdown 的每一层标题路径，JSON 的 `json_pointer`。字段权重分别是 3.0 / 2.5 / 2.0 / 1.5 / 1.0；同一个 Chunk 的多个字段只保留最高分的一条。
- **融合**：`RRF = 1 / (60 + bm25_rank) + 1 / (60 + fuzzy_rank)`，按分数降序、`chunk_id` 升序排列；只出现在一路的 Chunk 另一路贡献为 0。

### 查询语法

| 写法 | 说明 |
|---|---|
| 普通词 | 多个词分别检索、分数相加：命中其中任何一个词的 Chunk 都会返回，同时命中多个词的排得更前（例如 `greet 报警` 会同时返回 `greet` 符号与三个 Markdown 章节） |
| `"..."` | 引号括起的短语 |
| `root:<id>`、`kind:<类型>`、`lang:jade`、`path:<子串>` | 过滤条件，不会当作检索词 |
| `field:<字段>` | 限制模糊匹配只看某个字段 |

## 边界

- 没有向量嵌入、语义召回、重排或 LLM 生成；也没有别名、拼音与匹配位置高亮。
- 中文查询只走 BM25，不做模糊匹配；BM25 一路尚无按字段过滤正文的能力。
- 模糊匹配的候选词表只来自字段文本，不是全部正文。
- 增量更新只到“解析与导入”这一层，派生索引每次全量重建。
- 一个 `serve` 进程是单线程串行的；并行需要多个进程。
- `kind: "jade"` 的根目前需要绝对路径（见上文提示）。

相关页面：[扩展与可选库](/docs/extensions/)、[包管理](/docs/package-management/)、[jadeer-collections：数据结构库](/docs/jadeer-collections/)、[工具与诊断](/docs/cli-diagnostics/)。
