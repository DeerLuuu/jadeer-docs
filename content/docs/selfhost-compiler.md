---
title: 自举编译器
description: Jadeer 自写编译器已达成自举固定点：stage1 == stage2 == stage3。了解链路、当前子集、验证结果与后续限制。
section: 工程与参考
order: 4
navKey: selfhost
updated: 2026-12-21
---

`compiler/src/` 是用 **Jadeer 自己编写**的编译器前端与字节码发射器。2026-12-21，自举阶段 3 的跨模块 lowering、项目级链接与整图发射完成，并验证了 **stage1 == stage2 == stage3** 的固定点。
:::status 当前进度 · 2026-12-21
- **自举固定点已达成**：`stage1.jbc`、`stage2.jbc`、`stage3.jbc` 均为 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`；`fixed_point: TRUE`。
- **完整链路**：Jadeer 源码 → Jadeer 自写前端（Lexer → Parser/AST → Sema → HIR → 跨模块链接 → emitter）→ `.jbc` v2 → `jadeer-jbc validate` → `jadeer-vm` 执行。
- **当前阶段**：自举成功不等于语言完整；编译器覆盖固定子集，下一阶段优先补齐容器、基础标准库、错误处理与工具链可用性。
:::
## 固定点意味着什么
```text
Rust stage0 解释执行 compiler/src
        ↓
stage1.jbc  585,048 bytes
        ↓  native jadeer-vm 执行 stage1，编译 compiler/src/main.jde
stage2.jbc  585,048 bytes
        ↓  native jadeer-vm 执行 stage2，编译 compiler/src/main.jde
stage3.jbc  585,048 bytes
```
第二阶段之后的两代镜像不再经过 Rust：`jadeer-vm` 运行上一阶段的自举编译器产出下一代编译器。stage2 与 stage3 逐字节相同，说明编译器已经达到固定点。`build/selfhost/fixpoint.txt` 记录：

```text
stage2.jbc bytes: 585048
stage2.jbc sha256: d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3
stage3.jbc bytes: 585048
stage3.jbc sha256: d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3
fixed_point: TRUE
```
公开仓库 `DeerLuuu/jadeer` 已附带 `build/selfhost/stage1.jbc`、`stage2.jbc`、`stage3.jbc` 作为可复现种子；具体以公开仓库的 LICENSE（MIT）与 README 为准。
## 它在哪里
编译器按前端阶段分目录，每个部分都是 `.jde` 源码：
```text
compiler/
├── src/
│   ├── main.jde            驱动入口：解析参数、运行前端、项目模式发射、诊断
│   ├── lexer/              词法、Unicode 标量、token 与视图
│   ├── ast/                AST 节点、视图与 dump
│   ├── parser/             递归下降解析；import / 类 / enum / 泛型声明节点等
│   ├── sema/               名称、类型、跨模块项目分析、nullable 与调用检查
│   ├── hir/                HIR 节点、lower、跨模块项目、链接与 dump
│   ├── bytecode/           .jbc v2 字节码发射器（批量拼接 + FNV-1a 64）
│   ├── builtins/           前端已知的宿主内建映射
│   └── diagnostics/        诊断结构
├── fixtures/               18 个正例 + 8 个负例 fixture，另含 sample.jde
└── TODO.md                 设计决策与阶段验收清单
```
## 阶段 1–3 的交付
### 阶段 1：类、构造器、枚举与 String helpers
- `.jbc` v2 发射与 FNV-1a 64 校验和；`std.fs.read_bytes` / `write_bytes`。
- 普通实例类：字段默认初始化、单继承 `extends`、继承字段前缀布局、继承方法查找与覆写动态分派。
- `_init` 构造器与带参 `C.new(args...)`；无 `_init` 的类支持零参构造，并沿基类链查找祖先构造器。
- 顶层 enum：隐式/显式整数值、负值、同值别名、相等与比较，以及 enum 类型名被局部/字段遮蔽时的名称解析。
- String helpers 前端映射：`str.len`、`str.at`、`str.starts_with`、`str.ends_with`、`str.from_int`、`str.from_bool`。
### 阶段 2：操作符、内建、动态 print、UTF-8 与 float
- `and` / `or` 短路；类/枚举目标的 `is` / `is not` / `as`；nullable 数值比较与类 nullable 成员访问 lowering。
- String：`len`（Unicode 标量数）、`s[i]`、`starts_with`、`ends_with`、`+` 拼接、`in` / `not in` 子串测试。
- Array：`append`、`pop`（空数组运行期检查、接收者只求值一次）、数组下标赋值（不支持元素复合赋值）。
- 动态 `print`：String、int、bool、Null 及其可空形式；多参数空格分隔；`print(float)`、容器与对象尚不支持。
- UTF-8 字符串字面量（CJK、emoji、四字节标量、嵌入 NUL）与正确舍入的二进制浮点字面量（含 ±0、次正规、±Inf）。
- `range(n)` / `range(a, b)`（物化为 `Array[int]`，步长 +1）；`std.fs` 文本、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`。
- 修复 t4 验证发现的 F1–F6：float 舍入、负零、`print(null)`、`len(String?)`、`import std.*` 与空数组 `pop` 边界。
### 阶段 3 与性能优化：跨模块、固定点
- **跨模块 HIR lowering**：`HirProject`、`HirModuleUnit`、`HirImportBinding` 与 `hir/project.jde`；跨模块符号解析与规范名。
- **模块合并与链接**：`hir/link.jde` 的 `ProjectLinker` / `link_project`；对跨模块 globals、functions/calls/constructors、classes/base classes 与 enums 做重定位；保持模块初始化顺序与入口 `main`。
- **项目级发射**：`--emit-jbc <out> --sema-root <project-root>` 按项目根与 import 图一次编译并产出合并 `.jbc`。
- **标准模块 `std.bytes`**：`concat(Array[Array[int]]) -> Array[int]`、`fnv1a64(Array[int]) -> int`；前端与 Rust oracle、native Host Builtins 同步实现。
- **性能优化**：emitter 使用 `parts` 列表与一次 `bytes.concat`，校验和改为一次 `bytes.fnv1a64`，移除逐字节 append 与手写 FNV 循环；保留字符串/常量桶式哈希缓存。
- **阻塞修复**：完整项目发射中的 nullable 类成员 lowering；`owner: Symbol?` 在 `owner != null` 后访问 `owner.type`，统一读路径、赋值目标与方法 receiver。
- **驱动脚本**：`scripts/selfhost-bootstrap.ps1` / `.cmd` 与 `scripts/README.md`，一键跑 stage0→stage1→stage2→stage3 并比较固定点。
## 固定点流水线怎么运行
需要 Rust 参考 CLI 的默认冷启动方式（在仓库根目录，PowerShell）：
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -Jadeer runtime\target\release\jadeer.exe
```
只生成 stage1：
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -StopAfter Stage1
```
复用已有的可信 `stage1.jbc` 继续到 stage3（**不再调用 Rust**）：
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -Stage1Jbc build\selfhost\stage1.jbc
```
只比较已有 stage2/stage3：
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -StopAfter Compare
```
项目模式单步发射：
```powershell
jadeer run compiler/src -- compiler/src/main.jde --emit-jbc C:\temp\stage1.jbc --sema-root compiler/src
```
公开仓库自带 `stage1.jbc` 时，可以直接用原生 VM 编译用户项目，无需 Rust：
```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-vm.exe .\hello.jbc
```
脚本退出码：0 表示所请求阶段完成（到 Stage3 时还要求固定点成立）；1 表示某一步失败、产物缺失或比较不一致。自动生成流程的 stage0 步骤较慢（当前仓库实测约 7 分钟量级），run/eval 均可能分段打印进度。
:::warning 编译器失败时的退出码
当前自举编译器在编译失败时仍可能以 0 退出，只在 stdout 打印 `JBC: errors` / `JBC: skipped`。因此驱动脚本与 CI 不能只看退出码，必须检查 `JBC: wrote` 行与输出文件是否存在且非空。自举编译器编译失败返回非 0 是下一阶段计划改进项之一。
:::
## 当前可编译子集与限制
| 领域 | 自举编译器当前情况 |
|---|---|
| 值与类型 | `int`、`float`、`bool`、`String`、`void`；默认非空，可空 `T?` 与 `null`（可空值部分支持相等比较） |
| 运算符 | 算术、位运算、比较、逻辑短路、字符串成员测试、条件表达式、复合赋值（局部/全局/字段；Array 元素不支持复合赋值） |
| 控制流与函数 | `if/elif/else`、`while`、`for x in Array`、`break`、`continue`、`pass`；顶层函数、递归、顶层变量/常量 |
| 类、继承、枚举 | 普通非泛型类；带初始值实例字段、实例方法、`self`、`extends`、`_init`/`C.new(args)`、字段前缀布局、继承方法、覆写动态分派；顶层 enum（显式/负值/别名）与 `is`/`as` |
| 模块 | `from a.b import name as alias`、相对导入、用户模块 `from mod import *`；项目模式整图链接；循环导入仅诊断不参与正常链接；模块别名成员访问未支持 |
| 标准库 | `std.fs` 文本与字节读写、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits`、`std.bytes.concat` / `fnv1a64` |
| 尚未覆盖 | 泛型类/函数/方法、`interface`/`trait`/`implements`/`abstract`、`static` 成员、类内 `const`、`super`（含 `super._init`）、`match`、`try/except/finally`、`raise`、`with`、`await`/async、`Callable`、默认参数、varargs、`out`、关键字实参与展开实参 |
| 明确拒绝 | 字段没有初始化器、派生类覆写基类构造器、派生字段遮蔽继承字段、`print(float)`、超出一致边界的 `is`/`as`、三参 `range` 等会被 Sema 或 emitter 拒绝且不写 `.jbc` |
自举固定点只证明“当前编译器能稳定编译自身”，不证明它已覆盖 Rust 参考实现的全部 Stage 8 语言特性。完整语言语义仍以 Rust oracle 为准；泛型、interface、async 等属于后续路线。
## Fixtures 与验证基线（2026-12-21）
| 类别 | 数量/结果 |
|---|---|
| 正例 fixture | **18 / 18 通过**：全部 `jadeer-jbc validate` 0 且 `jadeer-vm` 输出与 Rust oracle 一致 |
| 负例 fixture | **8 / 8 拒绝且不写 `.jbc`** |
| 已有正例哈希 | 除正确修复导致的预期变化外，既有正例哈希保持 |
| `jadeer check compiler/src` | exit 0 |
| 自举固定点 | stage1 == stage2 == stage3（585,048 B，SHA-256 `d8222570…`） |
| Rust 全量测试 | 183 test binaries / **2,987 passed**；`std_bytes` 14/14、`std_text_num` 9/9、`fs_bytes` 3/3 |
| Native 主 ctest / 独立套件 | 17/17；65/65；`test_host_builtins` **1,054,249 checks**、`test_hbi_gc` 26,574 checks |
| 工具与宿主独立套件 | host-builtins 4/4；vm-runner 5/5；jbc-tool 5/5 |
| GLM 5.4 审核 | native bytes 两项、Rust std.bytes、前端 bytes 映射与序列化、nullable 类成员 lowering 均 PASS；无 blocker/high/medium |
代表性新增 fixture：`jbc_phase2_bytes.jde`（字节 API 与 bytes 标准模块）；负例 `neg_phase2_bytes_arity.jde`、`neg_phase2_bytes_types.jde`。另有 `jbc_phase2_ops`、`jbc_phase2_std`、`jbc_phase2_utf8_float`、`jbc_phase2_float_rounding` 等阶段 2 回归。
## 还需要 Rust 吗？
| 场景 | 是否需要 Rust |
|---|---|
| 用已有 `stage1.jbc` 编译或运行 Jadeer 项目 | 不需要；`jadeer-vm` + Host Builtins 即可 |
| 用 `stage1.jbc` 更新 `compiler/src` 并再自举 | 不需要 Rust（`-Stage1Jbc` 模式） |
| 从只有源码、没有可信种子的环境冷启动 | 当前脚本默认需要 Rust stage0（或提供可信 `-Stage0Jbc`） |
| 运行 Rust oracle 差分测试、修改 `runtime/crates` | 需要 Rust |
| 修改 native runtime | 不需要 Rust，但需要 C/CMake 工具链 |
公开仓库已包含可信种子 `build/selfhost/stage1.jbc`、`stage2.jbc`、`stage3.jbc`。在仅有源码且不信任任何外部种子的场景，仍需 Rust stage0 或预先分发的种子来生成第一个镜像；Rust 参考实现也继续作为语义 oracle 与回归测试工具。
## 下一阶段：语言可用性收口
`docs/JADEER_NEXT_STEPS_2026-12-21.md` 建议优先把 Jadeer 从“能自举”推进到“能写真实小项目”，而不是立即扩展泛型或 async：
1. **容器类型**：Dictionary、Set、Tuple 的字面量、下标、len、迭代、比较/打印、Sema/HIR/emitter；native 底层已有部分容器支持。
2. **基础标准库与转换**：`std.fs` 目录/删除、`std.time`、`std.env` 环境变量、`std.io` 封装；`int()/float()/bool()/String()`、`abs/min/max`、`print(float)`。
3. **错误处理与反馈**：`try/except/finally`、`raise`；自举编译器失败返回非 0；诊断带文件名、行列号、模块名、期望/实际类型。
4. **Sema 一致性**：完整 nullable 流敏感收窄、确定赋值、`MissingReturn`、泛型基本检查与 oracle 对齐。
5. **工程化**：统一的 `jadeer new/build/run/test` 入口；fixtures、check、native ctest 与固定点回归的 CI；跨平台构建。
泛型、interface/trait、static/const、默认参数/varargs/out、闭包、`match`、async 等排在这些基础能力之后。
## 配套文档
- `docs/JADEER_PROJECT_SUMMARY_2026-12-21.md`：最新固定点、阶段 1–4 与验证总结。
- `docs/JADEER_RUST_INDEPENDENCE_2026-12-21.md`：脱离 Rust 的准确边界。
- `docs/JADEER_NEXT_STEPS_2026-12-21.md`：下一阶段优先级。
- `docs/JADEER_CURRENT_CAPABILITIES.md`、`docs/JADEER_FINAL_LANGUAGE_SUMMARY.md`：语言与自举前端细粒度说明。
- `scripts/README.md`：自举驱动脚本参数、各步命令、限制与退出码。
继续阅读[原生运行时](/docs/native-runtime/)了解 VM、26 项 Host Builtins 与 `.jbc` v2，或查看[路线图与限制](/docs/roadmap/)了解下一阶段优先级。
