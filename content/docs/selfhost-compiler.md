---
title: 自举编译器
description: Jadeer 的编译器由 Jadeer 自己写成。本页介绍它的工作流程、什么是自举固定点，以及如何亲自验证它。
section: 工程与参考
order: 4
navKey: selfhost
updated: 2026-12-24
---

Jadeer 的编译器是用 Jadeer 自己编写的。这件事本身有一个很有意思的推论：**编译器可以编译它自己**。

## 什么是自举

大多数语言的第一个编译器是用另一种语言写的。Jadeer 走得更远：仓库里的 `compiler/src` 全部是 `.jde` 源码，由虚拟机直接运行。

```text
compiler/src（用 Jadeer 写的编译器）
        │
        │  编译
        ▼
stage1.jbc ──运行──► 编译 hello.jde ──► hello.jbc ──运行──► 输出
```

 `build/selfhost/stage1.jbc` 就是这份编译器编译后的样子。它已经包含在仓库里，可以直接运行。

## 什么是固定点

既然编译器能编译任何 Jadeer 程序，它当然也能编译**编译器自己**。把编译器编译一遍，得到一个新的编译器；再用新的编译器去编译编译器，又得到一个：

```text
stage1.jbc ──编译 compiler/src──► stage2.jbc ──编译 compiler/src──► stage3.jbc
```

如果 `stage2` 与 `stage3` **逐字节相同**，就说明编译已经稳定下来：再用它编译多少遍，得到的都是同一个结果。这个稳定点称为**固定点**。

Jadeer 已经达到了固定点。仓库里的三个镜像完全相同：

| 文件 | 大小 | SHA-256 |
|---|---|---|
| `stage1.jbc` | 1,310,181 字节 | `510117eb27f7e0626a40e6c350928180d1346e9e1c90b868573d2f74ddf44ec3` |
| `stage2.jbc` | 1,310,181 字节 | 同上 |
| `stage3.jbc` | 1,310,181 字节 | 同上 |

`build/selfhost/fixpoint.txt` 记录了这一结果（2026-12-24 性能/标准库批次 t10 重建（此前：闭包 / lambda / 函数值 / Callable 批次 t9 重建 1,279,731 B / `596a433d…7073c`）；此前固定点为 with 上下文管理批次 1,235,294 B / `52d22269…ed1d9`、模式匹配批次 1,206,895 B / `4fdd979a…ca8a`、调用语法增强批次 1,101,498 B / `cc5973cf…1941`、泛型 / 抽象类型批次 991,862 B / `fe6c7e6b…e686`、异常批次 834,366 B / `27e8dd81…779a`、批次 1 761,509 B / `742a8c21…985f`）：

```text
stage1.jbc bytes: 1310181
stage1.jbc sha256: 510117eb27f7e0626a40e6c350928180d1346e9e1c90b868573d2f74ddf44ec3
stage2.jbc bytes: 1310181
stage2.jbc sha256: 510117eb27f7e0626a40e6c350928180d1346e9e1c90b868573d2f74ddf44ec3
stage3.jbc bytes: 1310181
stage3.jbc sha256: 510117eb27f7e0626a40e6c350928180d1346e9e1c90b868573d2f74ddf44ec3
fixed_point: True
validate: stage1=valid stage2=valid stage3=valid (exit 0)
build_seconds: stage1(previous-seed->stage1)=45.58 stage1->stage2=44.41 stage2->stage3=42.61
```

:::tip 固定点意味着什么
它意味着编译器的输出只取决于源码，而不取决于“是哪一份编译器编译了它”。这是编译器正确性的一个很强的证据，也是 Jadeer 可以完全靠自身持续发展的基础。
:::

## 亲自验证固定点

你不需要相信文档，可以自己验证。推荐用统一 `jadeer` 命令（成功退出 0、编译失败退出 4；当前源码规模下每一步约 **72–78 秒**，请用 Release 构建的 `jadeer`/`jadeer-vm`，并在 header/VM 布局变化后清理并重新 configure/build）：

```powershell
# 第一步：用 stage1 编译器编译自己，得到新的 stage2
.\build\Release\jadeer.exe build .\compiler\src\main.jde --sema-root .\compiler\src -o .\stage2-check.jbc --diagnostics-json .\stage2-check.json

# 第二步：把 stage2 作为 stage1 种子再编译一遍，得到新的 stage3
$env:JADEER_STAGE1 = (Resolve-Path .\stage2-check.jbc).Path
.\build\Release\jadeer.exe build .\compiler\src\main.jde --sema-root .\compiler\src -o .\stage3-check.jbc --diagnostics-json .\stage3-check.json
Remove-Item Env:JADEER_STAGE1

# 第三步：比较三者的哈希与 validate
Get-FileHash .\build\selfhost\stage1.jbc, .\stage2-check.jbc, .\stage3-check.jbc -Algorithm SHA256
.\build\Release\jadeer-jbc.exe validate .\stage2-check.jbc
.\build\Release\jadeer-jbc.exe validate .\stage3-check.jbc
```

也可以用底层 `jadeer-vm` 命令完成同样的事（无需在仓库根目录执行；`jadeer-vm` 自带 Unicode 标量资源回退，见[项目命令](/docs/project-commands/)）：

```powershell
# 第一步：用 stage1 编译器编译器，得到新的 stage2
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage2-check.jbc --sema-root .\compiler\src

# 第二步：用新的 stage2 再编译一遍，得到新的 stage3
.\build\Release\jadeer-vm.exe .\stage2-check.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage3-check.jbc --sema-root .\compiler\src

# 第三步：比较三者的哈希
Get-FileHash .\build\selfhost\stage1.jbc, .\stage2-check.jbc, .\stage3-check.jbc -Algorithm SHA256
```

三个哈希应该完全一致。

:::note 需要等待一会儿
每一步都要让虚拟机完整运行一遍编译器，编译器本身是个不小的程序。用 Release 构建的工具链，当前每一步约需 **72–78 秒**（2026-12-24 实测 78.04 / 75.84 / 76.85 秒，自动 GC 默认开启）；Debug 构建会慢一个数量级。命令结束时不会有额外的提示，请耐心等待它返回。

:::note 内存占用
自举编译的存活对象很多。开启自动垃圾回收时峰值工作集约 **653 MiB**，关闭则约为 **11.3 GB**——代价是墙钟慢 6–10%。回收默认开启，不需要手动设置。
:::
:::

:::note 不需要在仓库根目录执行
自 2026-12-23 起，直接经 `jadeer-vm` 运行 stage1 **不必在仓库根目录执行**：编译器读取 `compiler/src/lexer/unicode_scalars.txt` 时，若真实文件不存在，`jadeer-vm.exe` 会按 Unicode 标量范围即时合成表（4,382,592 字节，SHA-256 `e0a7693f…6847e`）；真实文件存在时优先读取。`jadeer.exe` 也不再要求源码根：能找到旧源码根（显式 `JADEER_SOURCE_ROOT` 或可执行文件祖先）时仍把编译器 cwd 设为它，否则用调用方 cwd。`stage1.jbc`、`.jbc` 格式与旧种子兼容性均未改变。
:::

验证完成后可以删除生成的文件：

```powershell
Remove-Item .\stage2-check.jbc, .\stage3-check.jbc
```

## 编译器的工作流程

编译器把一个 `.jde` 文件变成 `.jbc` 镜像，中间经过六个阶段：

```text
源码
 │ 词法分析      把字符切分成记号
 ▼
记号流
 │ 语法分析      把记号组织成语法树
 ▼
语法树
 │ 语义分析      检查类型、名称与调用
 ▼
带类型的语法树
 │ 中间表示      转换成更接近机器的形式
 ▼
中间表示
 │ 模块链接      把多个文件合并为一个程序
 ▼
完整的程序
 │ 字节码发射    生成指令与常量池
 ▼
.jbc 镜像
```

| 阶段 | 目录 | 作用 |
|---|---|---|
| 词法分析 | `compiler/src/lexer/` | 识别关键字、标识符、字面量与运算符 |
| 语法分析 | `compiler/src/parser/`、`ast/` | 按语法规则构建语法树 |
| 语义分析 | `compiler/src/sema/` | 检查类型是否匹配、名称是否存在 |
| 中间表示 | `compiler/src/hir/` | 把语法树转换为更规整的形式 |
| 模块链接 | `compiler/src/hir/link.jde` | 解析导入，合并多个模块 |
| 字节码发射 | `compiler/src/bytecode/` | 生成虚拟机指令 |

每个阶段都可以单独运行，详见[工具与诊断](/docs/cli-diagnostics/#编译器的选项)。

## 为什么镜像是一样的

编译器的输出必须是**确定**的，固定点才有可能成立。也就是说，同一份源码无论编译多少次、由哪一份编译器编译，都必须得到逐字节相同的结果。

要做到这一点，编译器在几个地方做了专门的约束：

- 常量池中的条目按固定的顺序排列，不依赖内存地址或哈希表的遍历顺序。
- 函数与类的编号由源码中的出现顺序决定。
- 镜像写入时使用固定的小端字节序，并附带 FNV-1a 64 位校验和。

## 编译器本身也是一个 Jadeer 程序

因为编译器是用 Jadeer 写的，它只能使用**语言当前已经支持的功能**。每给语言增加一项新能力，编译器也能从中受益。

例如，编译器在拼接字节码时需要把许多小段字节合并成一个大数组。在语言支持 `Dictionary`、`Set` 与 `Tuple` 之前，它只能逐个字节地追加；支持之后，就可以把各段放进数组，再调用 `std.bytes.concat` 一次拼接完成。

```jadeer
var parts: Array[Array[int]] = []
parts.append(header)
parts.append(body)
var image: Array[int] = concat(parts)        # 一次拼接
var checksum: int = fnv1a64(image)           # 一次计算校验和
```

这也是为什么“编译器能编译自己”是检验语言能力的一种方式。

## 回归测试

编译器附带一组回归用例，放在 `compiler/fixtures/`。每当代码有改动，都要保证这些用例的结果不变。

| 类型 | 命名 | 数量 | 期望 |
|---|---|---|---|
| 旧正例 | `jbc_*.jde` 25 个 + `sample.jde` | 26 | 编译成功，运行输出符合预期 |
| 旧反例 | `neg_*.jde` | 16 | 编译失败，不生成镜像 |
| 批次 1（2026-12-22） | `batch1_t2_*`、`batch1_t3_*`、`batch1_t4_*`（含项目模式目录 `batch1_t*_project*`） | 43 个顶层文件 | 正例/负例/运行期失败；期望见 `compiler/fixtures/batch1_t*_README.md` |
| 项目模式 | `containers_project`、`batch1_t2_project`、`batch1_t2_project_neg`、`batch1_t3_project`、`batch1_t4_project`、`exc_t2_project`、`exc_t2_project_same_name`、`exc_t3_project`、`exc_t3_project_uncaught`、`gen_t2_project`、`gen_t3_project`、`oop_project_iface`、`oop_project_trait` | 13 个目录 | `jadeer build/check/run --sema-root <dir>` |
| 异常处理批次（2026-12-22） | `exc_t2_*`（前端 26 项：正例/负例/诊断/流分析）、`exc_t3_*`（运行期 6 项 + 2 个项目目录）、`exc_t10_*`（finally 体内嵌套 try 2 项） | 31 个顶层 `.jde` 文件 + 4 个项目目录 | 正例/负例/运行期输出/未捕获输出/退出码；期望见 `compiler/fixtures/exc_t*_README.md`；runner：`exc_t2_run_frontend_tests.py`、`exc_t3_run_runtime_tests.py` |
| 泛型前端 | `gen_t2_*`（正例矩阵/上界视图/擦除运行期/旧下标/遮蔽/负例） | 45 个顶层 `.jde` + `gen_t2_project` | runner `gen_t2_run_tests.py`：46 checks 全过 |
| 泛型 emitter / runtime（2026-12-22） | `gen_t3_*`（擦除身份/泛型方法 print/运行期相等/print/负例） | 9 个顶层 `.jde` + `gen_t3_project` | runner `gen_t3_run_tests.py`：42 checks 全过（validate 通过、两次 dump 一致、旧种子回归不变） |
| abstract / trait / interface（2026-12-22） | `oop_*`（abstract/trait/interface/泛型组合/项目/负例） | 46 个顶层 `.jde` + `oop_project_iface`、`oop_project_trait` | runner `oop_run_tests.py`：192 checks 全过 |

旧正例覆盖了语言的各个方面：类与继承、枚举、运算符、字符串、浮点数、模块导入、容器。此后各批次新增的 fixtures 分别覆盖：可空收窄、`super`、静态成员与类常量、缺失返回值与确定赋值、`print` 浮点与容器、类型转换、数学函数与 `assert`；异常处理；泛型与抽象类型；调用语法；模式匹配；`with`。反例则检查编译器能否正确拒绝错误的程序。

可以用下面的方式运行一个用例：

```powershell
.\build\Release\jadeer.exe run .\compiler\fixtures\jbc_container_dict.jde
.\build\Release\jadeer.exe check .\compiler\fixtures\jbc_container_dict.jde --json
```

```text
dict ok
```

## 延伸阅读

- [项目结构](/docs/project-structure/)：仓库的目录布局与多文件项目。
- [原生运行时](/docs/native-runtime/)：`.jbc` 镜像的格式与执行方式。
- [路线图与限制](/docs/roadmap/)：编译器目前还不支持哪些功能。

## 闭包 / lambda / 函数值 / Callable 批次（2026-12-24）

自举编译器（`compiler/src`）新增 lambda 字面量与闭包捕获的前端/发射支持：`Callable` 类型与函数值（函数/静态/绑定方法引用，静态解析目标 + 绑定接收者）、动态调用（`kind="callable"`；编号检查可捕获 `TypeError`）、`is Callable` / `as Callable` / `as Callable?`、Callable 的 `==` 与 print、Callable/`Callable?` 的 `print.render` 门禁；`HirLambdaExpr`/`HirMethodRefExpr`、`HirFunction.is_lambda/capture_count`、`HirLocal.is_boxed`；box-aware local（参数/self 入口、var 初始化、for 每轮、match 绑定、with 别名、except 绑定处新建 cell）；lambda 每次求值新建闭包（`JO_MAKE_CLOSURE`）。

- 编译器代码本身仍是 bootstrap-safe（不使用 lambda 等本批新语法）；旧 seed（with 批次）可编译新 `compiler/src` 得到 stage1。
- 固定点：stage1 = stage2 = stage3 = **1,279,731 B**，SHA-256 `596a433d9de0a0737c43210f24ef7e6b8b19d95ac81adaaa38b5220b7067073c`；旧种子 1,235,294 B / `52d22269…ed1d9` → stage1 71.95 s → stage2 73.53 s → stage3 70.22 s（fresh Release，三件套 iso）；validate 0。
- 验证：回归 fixtures 202/202（前端）与 127/127（运行期），旧 fixtures 467/467（161 正例 `.jbc` 逐字节相同），`ctest` 31/31，CLI 脚本 846 项断言，诊断 JSON 25/25。
- 新 fixtures 前缀：`closures_t2_*`（前端，202 项，`compiler/fixtures/closures_t2_tests/`）、`closures_t3_*`（运行期，127 项，`compiler/fixtures/closures_t3_tests/`）。

## 自动垃圾回收批次（2026-12-24）

这一批只改原生运行时（`runtime-native/`），**不改 `compiler/src`**：VM 默认在分配安全点按阈值自动做 mark-sweep。因此重建出来的固定点与之前**逐字节相同**——这本身也是验收的一部分（自动 GC 不能改变编译器的输出）。

- 固定点：stage1 = stage2 = stage3 = **1,279,731 B**，SHA-256 `596a433d9de0a0737c43210f24ef7e6b8b19d95ac81adaaa38b5220b7067073c`（previous_seed 同哈希）；fresh Release 三件套 iso、`JADEER_*` 清空、自动 GC 默认开启：78.04 / 75.84 / 76.85 s；validate 0。
- 自举过程的内存：峰值工作集从 11.3 GB（不回收）降到 **653 MiB**（76 次自动回收，最长一次暂停 0.69 s），墙钟只慢 6–10%。
- 验证：ctest 31/31 × {Release, Debug} × {默认, 激进, 禁用}；独立套件 65/65 × 6 配置；ASan 0 报告；CLI 846；diagnostics 25/25；旧 fixtures 796/796 编译相同 + 369/369 运行相同；旧镜像 9 个 validate 0。

## 性能/标准库批次（2026-12-24 t10 集成）

这一批同时改 compiler/src 与 untime-native：小整数 unboxed i64 immediate（JV_INT，溢出提升 BigInt；cpu_loop 对象 2,500,020→13、collections 38→0）；Range 值类型 + or String/or Range（懒、不物化）；String v1 19 方法；std.fs 目录/变更 API、std.env.get/has/get_or、新 std.io、新 std.time；Array 12 + Dictionary 7 新方法。**Host builtin 表最终 96 行**（1..38 不变 + 39..96 appendix A 顺序；J_HOST_BUILTIN_COUNT=96、Host class 9、slots 105、J_HOST_ABI_VERSION=1）；无新 opcode、.jbc 格式/版本不变、既有 opcode 语义不变。GC 默认对象阈值 65,536→53,000（t8 性能修复），Array 初始 cap 4→1、Dictionary 初始 index bucket 8→4。

- 固定点：stage1 = stage2 = stage3 = **1,310,181 B**，SHA-256 510117eb27f7e0626a40e6c350928180d1346e9e1c90b868573d2f74ddf44ec3；previous seed 1,279,731 B / 596a433d…7073c → stage1 45.58 s → stage2 44.41 s → stage3 42.61 s（fresh out-of-tree Release uild/t10-integration/release，JADEER_* 清空、repo root cwd）；jadeer-jbc validate previous seed 与 stage1/2/3 均 alid（exit 0）。
- fresh Release ctest **37/37**、fresh Debug ctest **37/37**、fresh ASan ctest **37/37（0 ASan 报告）**；t4/t5/t6/t7 fixture 脚本全 PASS；scripts/test-jadeer-cli.ps1 **846 assertions**；	est-jadeer-project-commands.ps1 **690/0/1**。
- 独立验证 t8 PASS（attempt 2；73/73 性能硬门、功能 123/123、host ABI 96/96、旧镜像/诊断/CLI/ctest/独立/bootstrap 全过）；t9/t14 GLM 5.4 审核/复审 PASS（t13 修复 F-1..F-5 后无阻塞项；非阻塞 F-6/F-7 及 t14 的 emitter 注释残留已登记）。
- benchmark enchmark_20261224-221744（n=500000/live=30000/repeats=5）：Jadeer 默认 GC wall 降至基线 0.20×–0.58×；cpu_loop 629.6→126.0 ms、objects 2,500,020→13、collections 38→0；default peak WS 4.6–14.1 MiB、disabled 为基线 2.4%–48.6%；全 BigInt/溢出混合不回归。详见 enchmark/REPORT.md §5、docs/JADEER_PERF_STDLIB_INTEGRATION_REPORT_2026-12-24.md。
- 契约/非目标见仓库 `docs/JADEER_SMALL_INT_FASTPATH_CONTRACT.md` 与 `docs/JADEER_RANGE_STDLIB_CONTRACT.md`；残余：旧 ange() 仍物化 Array（与 oracle ange()->Range 分歧保留；懒用 Range(...)）、String 大小写仅 ASCII/trim 仅 ASCII 空白、Host* 异常不可被 except 捕获（仅 Range step ValueError 可捕获）、无 close()/find(from)/slice(step)/duplicate(deep)/sort_custom、POSIX 新 std 分支本机未实跑。