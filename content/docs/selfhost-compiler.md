---
title: 自举编译器
description: Jadeer 自写编译器在纯 native VM 上运行并达到 stage1 == stage2 == stage3 固定点；了解链路、用法、当前子集与限制。
section: 工程与参考
order: 4
navKey: selfhost
updated: 2026-12-21
---

`compiler/src/` 是用 **Jadeer 自己编写**的编译器前端与字节码发射器。它不依赖 Rust 或任何其他语言实现：**仓库附带的 `stage1.jbc` 是一个可直接由 `jadeer-vm` 执行的镜像**，运行它即可编译用户程序、编译整个 `compiler/src` 项目，并生成下一代镜像。

:::status 纯 native 自举固定点已达成 · 2026-12-21
- **固定点**：`stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均为 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`build/selfhost/fixpoint.txt` 记录 `fixed_point: TRUE`。
- **无需 Rust**：从编译 hello、跨模块项目到重新生成 stage2/stage3，全程只需要 C11 构建的 `jadeer-vm` 与仓库自带的种子；公开仓库没有 Rust 实现、Rust CLI 或 Cargo 构建步骤。
- **边界**：自举成功不等于语言功能完整；公开自举编译器覆盖固定语言子集，泛型、interface/trait、异常、`match`/`with`、async 等尚未纳入。
:::

## 固定点链路

```text
.jde 用户源码 ───────────────┐
compiler/src（Jadeer 源码）──┤
                            ▼
              jadeer-vm 执行 stage1.jbc
              ┌──────────────────────────────┐
              │ Lexer → Parser/AST → Sema     │
              │ → HIR/lower → ProjectLinker   │
              │ → .jbc v2 emitter + FNV-1a 64 │
              └──────────────────────────────┘
                            │
                            ▼
                   .jbc v2 字节码镜像
                            │
               jadeer-jbc validate（只读检查）
                            │
                            ▼
       jadeer-vm + runtime-native（C11 GC、VM、26 项 Host Builtins）

固定点：
stage1.jbc（585,048 B）── 编译 compiler/src ──▶ stage2.jbc（585,048 B）
stage2.jbc（585,048 B）── 编译 compiler/src ──▶ stage3.jbc（585,048 B）
stage2 == stage3 逐字节一致，fixed_point: TRUE
```

`jadeer-vm` 运行上一代自举编译器来编译 `compiler/src/main.jde`：`stage1` 生成 `stage2`，`stage2` 再生成 `stage3`。并不存在“Rust stage0”步骤；仓库附带的三个种子本身就是自举镜像，`jadeer-vm` 可以直接消费。`build/selfhost/fixpoint.txt` 记录：

```text
stage2.jbc bytes: 585048
stage2.jbc sha256: d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3
stage3.jbc bytes: 585048
stage3.jbc sha256: d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3
fixed_point: TRUE
```

## 源码结构

`compiler/src/` 每个前端阶段都是 `.jde` 源码：

```text
compiler/
├── src/
│   ├── main.jde            驱动入口：参数解析、前端执行、项目模式发射、诊断
│   ├── lexer/              词法、Unicode 标量、token 与视图（含 unicode_scalars.txt）
│   ├── ast/                AST 节点定义、文本 dump 与交互式 HTML 视图
│   ├── parser/             Parser
│   ├── sema/               名称、类型、跨模块项目分析与调用检查
│   ├── hir/                HIR 节点、lower、跨模块项目、链接与 dump
│   └── bytecode/           .jbc v2 发射器（批量拼接 + FNV-1a 64）
├── fixtures/               回归 fixture：jbc_*.jde / sample.jde，反例 neg_*.jde
└── TODO.md（若存在）       设计决策与待办
```

公开仓库 README 将自写编译器概括为 17 个模块；目录中可直接看到 `ast`、`bytecode`、`hir`、`lexer`、`parser`、`sema` 六个实现阶段与对应 `.jde` 文件。`runtime-native/` 则是纯 C11 的 GC、VM、`.jbc` 加载/校验、Host Builtins 与两个工具。

## 阶段 1–3 的已实现内容

### 阶段 1：类、构造器、枚举与字符串内建
- `.jbc` v2 发射与 FNV-1a 64 校验和；原始字节读写 Host API。
- 普通实例类：字段默认初始化、单继承 `extends`、继承字段前缀布局、继承方法查找与覆写动态分派。
- `_init` 构造器与带参 `C.new(args...)`；无 `_init` 的类支持零参构造，并沿基类链查找祖先构造器。
- 顶层 enum：隐式/显式整数值、负值与同值别名；`Color.Red` 访问；相等与比较；enum 类型名被局部/字段遮蔽时的解析。
- String 前端映射：`len`、标量索引、`starts_with`、`ends_with` 等。

### 阶段 2：操作符、内建、动态 print、UTF-8 与 float
- `and` / `or` 短路；类/枚举目标 `is` / `is not` / `as`；nullable 数值比较与 nullable 类成员访问 lowering。
- String：UTF-8 字面量（CJK、emoji、四字节标量、嵌入 NUL）、按 Unicode 标量 `len` 与 `s[i]`、`+`、`starts_with`/`ends_with`、`in`/`not in`。
- Array：`append`、`pop`（空数组运行期检查、接收者只求值一次）、数组下标赋值（不支持元素复合赋值）。
- 动态 `print`：`String`、`int`、`bool`、`null` 及其可空形式；多参数空格分隔；`print(float)`、容器与对象尚不支持。
- 正确舍入的二进制浮点字面量（含 ±0、次正规、±Inf）；`range(n)` / `range(a, b)`（步长 +1，物化为 `Array[int]`）。
- 标准模块 `std.fs`、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits` 的已支持映射。

### 阶段 3 与性能优化：跨模块、项目整图、固定点
- **跨模块 HIR lowering**：`HirProject`、`HirModuleUnit`、`HirImportBinding` 与 `hir/project.jde`；跨模块符号解析与规范名。
- **模块合并与链接**：`hir/link.jde` 的 `ProjectLinker` / `link_project`；重定位跨模块 globals、functions/calls/constructors、classes/base classes 与 enums；保持模块初始化顺序与入口 `main`。
- **项目级发射**：`--emit-jbc <out> --sema-root <project-root>` 递归加载 import 图，lower + link 后写出单个 `.jbc` 镜像。
- **标准模块 `std.bytes`**：`concat(Array[Array[int]]) -> Array[int]`、`fnv1a64(Array[int]) -> int`；自举前端与 native Host Builtins 同步实现。
- **性能优化**：emitter 使用 `parts` 列表 + 一次 `bytes.concat`，校验和改为一次 `bytes.fnv1a64`，移除逐字节 append 与手写 FNV 循环。
- **nullable 修复**：完整项目发射中 `owner: Symbol?` 在 `owner != null` 后访问 `owner.type`，统一读路径、赋值目标与方法 receiver。
- **驱动入口**：没有额外脚本依赖；直接在仓库根目录用 `jadeer-vm stage1.jbc -- ...` 调用即可；`--help` 文本中的 `jadeer run compiler/src -- ...` 是历史调用写法，在公开仓库中的等价写法是 `jadeer-vm <stage>.jbc -- ...`。

## 用起来

### 编译第一个程序

在仓库根目录运行（`--` 之后属于编译器的参数）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-vm.exe .\hello.jbc
```

### 项目模式：一次链接多个模块

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello\main.jde --emit-jbc .\hello\app.jbc --sema-root .\hello
.\build\Release\jadeer-vm.exe .\hello\app.jbc
```

### 查看编译器选项与中间结果

编译器自己的参数通过 `--` 传入；`-- --help` 列出全部选项。除 `--emit-jbc` 外，还有 `--parse`（AST 摘要与语法错误）、`--sema`（语义诊断）、`--hir`（HIR dump）、`--dump`（完整 AST 文本）、`--dump-view <out.html>`（交互式 AST 视图）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc -- .\hello.jde --parse
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc -- .\hello.jde --sema
```

### 重新生成 stage2/stage3 并比较

```powershell
# stage1 编译自身 → 新 stage2
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage2-rebuilt.jbc --sema-root .\compiler\src

# 新 stage2 编译自身 → 新 stage3
.\build\Release\jadeer-vm.exe .\stage2-rebuilt.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage3-rebuilt.jbc --sema-root .\compiler\src

Get-FileHash .\stage2-rebuilt.jbc,.\stage3-rebuilt.jbc -Algorithm SHA256
```

两次 SHA-256 都应为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`。每代需要运行整个自举编译器，当前是分钟级任务。必须从仓库根目录运行，因为词法分析器按相对路径读取 `compiler/src/lexer/unicode_scalars.txt`。

:::warning 编译器失败时的退出码
当前自举编译器在词法/语法/语义/发射阶段报错时仍可能以 0 退出，只在 stdout 输出诊断（例如 `JBC: errors` / `JBC: skipped`），且不会写 `.jbc`。自动化必须检查 `JBC: wrote` 行与输出文件是否存在且非空。编译失败返回非 0 是后续计划改进项。
:::

## 当前可编译子集与限制

| 领域 | 自举编译器当前情况 |
|---|---|
| 值与类型 | `int`、`float`、`bool`、`String`、`void`；默认非空，可空 `T?` 与 `null`（可空值目前只支持相等比较） |
| 运算符 | 算术、位运算、比较、逻辑短路、字符串成员测试、条件表达式、复合赋值（局部/全局/字段） |
| 控制流与函数 | `if/elif/else`、`while`、`for x in Array`、`break`、`continue`、`pass`；顶层函数、递归、顶层变量/常量 |
| 类、继承、枚举 | 普通非泛型类；带初始值实例字段、实例方法、`self`、`extends`、`_init`/`C.new(args)`、字段前缀布局、继承方法、覆写动态分派；顶层 enum（显式/负值/别名）与 `is`/`as` |
| 模块 | `from a.b import name as alias`、相对导入、用户模块 `from mod import *`；项目模式整图链接；循环导入仅诊断；模块别名成员访问未支持 |
| 标准库 | `std.fs` 文本与字节读写、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat/fnv1a64` |
| 尚未覆盖 | 泛型、`interface`/`implements`/`trait`/`abstract`、`static` 成员、类内 `const`、`super`（含 `super._init`）、`match`、`try/except/finally`、`raise`、`with`、`await`/async、`Callable`、闭包、默认参数、varargs、`out`、关键字实参与展开实参 |
| 明确拒绝 | 字段没有初始化器、派生类覆写基类构造器、派生字段遮蔽继承字段、`print(float)`、超出边界的 `is`/`as`、三参 `range` 等会被 Sema 或 emitter 拒绝且不写 `.jbc` |

自举固定点只证明“当前编译器能稳定编译自身”，不证明它已覆盖完整语言设计。公开仓库没有 Rust 参考实现可作 oracle；语言能力边界以本页、[语言概览](/docs/language-overview/)与公开 README 为准。

## Fixtures 与验证基线（2026-12-21）

| 类别 | 数量/结果 |
|---|---|
| 正例 fixture | **18 / 18 通过**（另有 `sample.jde`）：`jadeer-jbc validate` 通过，`jadeer-vm` 输出符合预期 |
| 负例 fixture | **8 / 8 拒绝且不写 `.jbc`** |
| 已有正例哈希 | 除正确修复导致的预期变化外，既有正例哈希保持 |
| 自举固定点 | stage1 == stage2 == stage3（585,048 B，SHA-256 `d8222570…f1c3`），`fixed_point: TRUE` |
| 原生主 ctest | **17 / 17** |
| 原生独立套件 | `tests/independent` **65 / 65**；host-builtins **4 / 4**；vm-runner **5 / 5**；jbc-tool **5 / 5** |
| Host Builtins / GC 检查 | `test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks** |
| 原生 VM 与工具 | `jadeer-vm 0.2.0` / `jadeer-jbc 0.2.0`；`.jbc` v1/v2；26 项核心 Host Builtins / 34 slots |

代表性新增 fixture：`jbc_phase2_bytes.jde`（`std.bytes` 与字节 API）；负例 `neg_phase2_bytes_arity.jde`、`neg_phase2_bytes_types.jde`。另有 `jbc_phase2_ops`、`jbc_phase2_std`、`jbc_phase2_utf8_float`、`jbc_phase2_float_rounding` 等回归。

## 重新构建原生工具与测试

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer-vm jadeer-jbc
ctest --test-dir build -C Release --output-on-failure
```

全部目标与测试的独立构建方式见公开 README；`runtime-native/` 不含 `.jde` 前端，自举编译器在 `compiler/src/`。公开仓库没有 Rust 源码、Rust 构建目标或 Rust 测试步骤，文档站也不再以 Rust 实现作为功能基线。

## 下一阶段：语言可用性收口

1. **容器类型**：Dictionary、Set、Tuple 的字面量、下标/成员访问、`len`、迭代、比较与打印、Sema 类型检查、HIR lowering 与 emitter 发射。
2. **基础标准库与转换**：`std.fs` 的 exists/is_dir/list_dir/mkdir/remove、`std.time`、`std.env` 环境变量、`std.io`；`int()`/`float()`/`bool()`/`String()`、`abs/min/max`、`print(float)`。
3. **错误处理与编译器反馈**：`try/except/finally`、`raise`；编译失败返回非 0；诊断带文件名、行列号、模块名与期望/实际类型。
4. **Sema 收窄与安全网**：nullable 流敏感收窄、确定赋值、`MissingReturn`、泛型基本检查与更完整类型诊断。
5. **工程化**：统一的 `jadeer` 风格 CLI/构建入口（底层仍是 `jadeer-vm` + stage1 种子）、fixtures、ctest 与固定点回归的 CI、跨平台验证。

泛型、interface/trait、static/const、默认参数/varargs/`out`、闭包、`match`、async 等有价值但排在这些基础能力之后。详见[路线图与限制](/docs/roadmap/)。
