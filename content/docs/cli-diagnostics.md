---
title: 工具与诊断
description: 使用 native 的 jadeer-vm 与 jadeer-jbc：构建、运行、校验 .jbc、退出码、编译与运行期诊断，以及公开仓库的验证方式。
section: 工程与参考
order: 1
updated: 2026-12-21
---

公开仓库只有两个原生命令行工具：`jadeer-vm`（加载并执行 `.jbc`）与 `jadeer-jbc`（只读检查 `.jbc`）。没有名为 `jadeer` 的 Rust CLI，也没有 `jadeer check` / `jadeer run` 命令；编译本身由 `jadeer-vm` 运行仓库附带的 `stage1.jbc` 来完成。

## 构建

在公开仓库根目录（需要 Visual Studio 2022 / MSVC 与 CMake，不需要 Rust）：

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer-vm jadeer-jbc
```

产物为 `build\Release\jadeer-vm.exe` 与 `build\Release\jadeer-jbc.exe`。

## jadeer-vm

```text
jadeer-vm <module.jbc> [--entry <name>] [--max-steps <n|unlimited>] [--max-depth <n|unlimited>] [--max-stack-slots <n|unlimited>] [--no-builtins] [-- <args>...]
```

- 加载 `.jbc` 并执行入口函数（默认 `main`，必须无参）；`--help` / `--version` 可用（当前版本 0.2.0）。
- `--max-steps`、`--max-depth`、`--max-stack-slots` 可设为整数或 `unlimited`；默认分别为 10,000,000、256、1,048,576。自举编译器需要 `unlimited`。
- 默认注入 26 项核心 Host Builtins；`--no-builtins` 关闭注入，此时引用 builtin 的镜像会加载失败。
- VM 选项放在 `--` 之前；`--` 之后的参数经进程参数注册表提供，编译器/程序通过 `std.env.args()` 读取。

### 用 VM 运行编译器

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-vm.exe .\hello.jbc
```

第一条命令用 `stage1.jbc` 编译 `hello.jde`；第二条校验镜像；第三条执行结果。`--` 之后还可使用 `--sema-root <dir>` 进入项目模式。

### jadeer-vm 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（含 `--help` / `--version`） |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败（文件不存在、镜像无效、缺少 builtin） |
| 4 | 入口函数不存在，或参数个数不为 0 |
| 5 | 运行时错误（栈溢出、步数耗尽、除零等） |

## 自举编译器的参数

编译器自己的参数位于 `--` 之后：

```text
jadeer-vm <stage>.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- <input.jde> [--parse|--sema|--hir|--dump] [--emit-jbc <out.jbc>] [--sema-root <dir>] [--dump-view <out.html>]
```

- `--help`：列出编译器选项；帮助文本中的 `jadeer run compiler/src -- ...` 是历史调用写法，在公开仓库中的等价写法是 `jadeer-vm <stage>.jbc -- ...`。
- `--parse`：AST 摘要与语法错误；`--sema`：语义诊断；`--hir`：HIR dump；`--dump`：完整 AST 文本；`--dump-view <out.html>`：交互式 AST 视图。
- `--emit-jbc <out.jbc>`：写出 `.jbc` v2 镜像；输出目录需已存在。
- `--sema-root <dir>`：项目模式，按 import 图加载、lower、link 后写出单个镜像。单文件模式不传该参数，且不能 import 其它用户模块。
- 编译 `compiler/src` 自身时需要 `--sema-root compiler/src`，**必须从仓库根目录运行**，因为词法分析器按相对路径加载 `compiler/src/lexer/unicode_scalars.txt`。

### 成功判据与编译器退出码

:::warning 编译失败时编译器仍可能以 0 退出
当前自举编译器在词法/语法/语义/发射阶段报错时只打印诊断，**不会写出 `.jbc`**，但退出码仍可能为 `0`。请以是否出现 `JBC: wrote` 行与输出文件是否存在为准；不要只判断 `$LASTEXITCODE`。
:::

成功输出会包含阶段汇总，例如：

```text
file: .\hello.jde
chars: 164 tokens: 54 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 459 functions 2 classes 0
```

`chars` / `tokens` / `bytes` 随源码与编译器版本可能略有变化；关键是 `errors: 0`、`SEMA: diagnostics 0` 与 `JBC: wrote`。有错误时会看到 `JBC: errors` / `JBC: skipped` 等行，且镜像未写出。诊断中的阶段包括词法/语法、`Sema`、HIR 与 emitter；编译失败返回非 0 是后续计划改进项。

## jadeer-jbc

只读检查工具，**从不执行字节码**；当前版本 0.2.0：

```text
jadeer-jbc <info|validate|dump> <module.jbc> [options]
```

- `info`：打印大小、格式、校验和、常量池与模块/函数/全局数量。对 `stage1.jbc` 开头为 `size: 585048 bytes`、`format: JADEERBC v2`、`flags: checksum`、`module: "main" functions=468 globals=5` 等。
- `validate`：校验合法镜像，输出 `valid <path>`。
- `dump`：输出常量池、函数反汇编与元数据；可按 `--max-string` 等选项控制输出限制。

```powershell
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe validate .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe dump .\hello.jbc --max-string unlimited
```

`jadeer-jbc` 退出码：0 成功、2 用法错误、3 文件或加载错误、4 镜像无效。

## 原生测试与验证

```powershell
# 全部目标（含测试程序）与 ctest
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
```

- 主 ctest：**17 / 17**（GC、值、BigInt、容器、对象、可调用、VM、异常、任务、挂起、平台层、语言语义、字节码格式、runner、jbc 工具、Host Builtins）。
- 独立套件：`tests/independent` **65 / 65**；`host-builtins-independent` **4 / 4**；`vm-runner-independent` **5 / 5**；`jbc-tool-independent` **5 / 5**。
- Host Builtins / GC 检查：`test_host_builtins` **1,054,249 checks**；`test_hbi_gc` **26,574 checks**。
- 自举 fixtures：正例 **18 / 18**、负例 **8 / 8**；固定点 stage1 == stage2 == stage3（585,048 B，SHA-256 相同）。
- 本站 `npm run verify:toolchain`（需要本地 Jadeer 仓库构建物）实际验证：`jbc_smoke`、`jbc_class_inherit`、`jbc_phase2_bytes`、`jbc_phase2_float_rounding` 经“自举编译器发射 `.jbc` v2 → `jadeer-jbc validate` → `jadeer-vm`”后分别输出 `add ok`、`inherit ok`、`std bytes ok`、`float rounding ok`。

公开仓库不包含 Rust 实现，因此没有 `cargo test`、Rust CLI 测试或 Rust oracle 差分项；验证以上述 C11 ctest、独立套件与自举固定点/fixtures 为准。

## 运行期错误会怎样出现

- 未捕获的宿主/运行时异常使 `jadeer-vm` 以退出码 1 报告；运行时错误（栈溢出、步数耗尽、除零等）为退出码 5。
- 原生 Host Builtins 异常族包括 `HostError`、`HostNotFound`、`HostIO`、`HostBadArg`、`HostRange`、`HostInvalidUtf8`、`HostBadState` 与 `HostUnserializable`；当前自举语言子集尚未支持语言级 `try/except/finally` 与 `raise`。
- `.jbc` 加载问题（版本损坏、校验和错误、缺少 builtin）在运行程序前报告，退出码 3 或 jbc 工具的 3/4。

更多细节见[原生运行时](/docs/native-runtime/)、[自举编译器](/docs/selfhost-compiler/)与[标准库](/docs/stdlib/)。
