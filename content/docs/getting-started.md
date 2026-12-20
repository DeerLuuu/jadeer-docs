---
title: 快速开始
description: 从源码构建 jadeer CLI，运行第一个程序，并试用字节标准库、自举固定点与原生工具链。
section: 入门
order: 1
updated: 2026-12-21
---

这一页带你从仓库源码开始，构建 `jadeer` 命令行工具，运行第一个 Jadeer 程序，并看到它在当前实现下真实的行为。

## 你需要什么

- **Rust 工具链**（`rustc` 与 `cargo`）。构建与测试命令以仓库中的 `runtime/Cargo.toml` 为准。
- 如果想构建 C11 原生运行时、`jadeer-vm` 与 `jadeer-jbc`，还需要 **Visual Studio 2022**（含 C++ 桌面工作负载）与 **CMake**；仅运行语言示例不需要它们。
- 如果想使用编辑器工具包，需要 **VS Code 1.80+**；工具包源码在仓库根目录，详见 [VS Code 工具包](/docs/vscode-toolkit/)。
- 如果想重新构建本站，需要 **Node.js 20+**；仅阅读已经部署的网站不需要。

可以先确认工具链可用：

```powershell
rustc --version
cargo --version
```

## 1. 构建 jadeer CLI

在 Jadeer 仓库根目录执行：

```powershell
cargo build --manifest-path runtime/Cargo.toml -p jadeer-cli
```

构建完成后，调试版可执行文件位于 `runtime\target\debug\jadeer.exe`（Linux/macOS 下没有 `.exe`）。后续示例为了方便阅读，会把它简写为 `jadeer`。

也可以让 Cargo 直接运行：

```powershell
cargo run --manifest-path runtime/Cargo.toml -p jadeer-cli -- check .\hello-jadeer
```

## 2. 写第一个程序

创建目录和 `main.jde`：

```powershell
New-Item -ItemType Directory -Force hello-jadeer | Out-Null
@'
func main() -> void:
    print("Hello, Jadeer!")
'@ | Set-Content -Encoding utf8 hello-jadeer\main.jde
```

文件内容应该只有两行：

```jadeer title="hello-jadeer/main.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

先做静态检查，再运行：

```powershell
.\runtime\target\debug\jadeer.exe check .\hello-jadeer
.\runtime\target\debug\jadeer.exe run .\hello-jadeer
```

`check` 成功时静默并以退出码 `0` 结束。`run` 会输出：

```text
Hello, Jadeer!
```

:::tip 两个命令的分工
`check` 只做词法、语法、语义与 HIR 分析，不执行程序；`run` 在分析通过后进入解释器执行 `main()`。遇到错误时，先让 `check` 通过通常比直接反复运行更快。
:::

## 3. 传入命令行参数

`--` 之后的参数不会交给 `jadeer` 自己解析，而是通过 `std.env.args()` 交给你的程序。创建目录 `args-demo`，写入下面的 `main.jde`：

```jadeer title="args-demo/main.jde"
from std.env import args

func main() -> void:
    var argv: Array[String] = args()
    print("收到", len(argv), "个参数")
    for item in argv:
        print(item)
```

运行并传入两个参数：

```powershell
.\runtime\target\debug\jadeer.exe run .\args-demo -- alpha beta
```

输出：

```text
收到 2 个参数
alpha
beta
```

每次调用 `args()` 都会返回一个新的 `Array[String]`，修改这个数组不会影响下一次调用。

## 4. 读写字节与查看浮点位模式

标准库在 12 月 20 日新增/扩充了字节与位视图能力。`std.text.utf8_bytes` 把 `String` 编码为 `Array[int]`；`std.fs.write_bytes` / `read_bytes` 读写原始字节；`std.num.float_bits` 返回 IEEE-754 binary64 的 8 字节小端位模式。下面这个完整示例已在当前 Rust CLI 上运行通过：

```jadeer title="std-bytes-bits/main.jde"
from std.fs import read_bytes, write_bytes
from std.text import utf8_bytes
from std.num import float_bits

func main() -> void:
    var data: Array[int] = utf8_bytes("A中")
    write_bytes("bytes.bin", data)
    var raw: Array[int] = read_bytes("bytes.bin")
    print(len(data), len(raw), raw[0], raw[1], raw[2], raw[3])
    var bits: Array[int] = float_bits(1.0)
    print(len(bits), bits[0], bits[7])
```

输出：

```text
4 4 65 228 184 173
8 0 63
```

注意在哪个目录运行：`write_bytes("bytes.bin", ...)` 会在**当前工作目录**写入文件；`read_bytes` 读回原始字节。更多 API 规则见[标准库](/docs/stdlib/)。

## 5. 理解一次报错

当源码不符合语义规则时，CLI 会给出文件位置、分类、诊断码以及带 caret 的源码片段。例如把字符串赋给 `int` 变量会产生类似下面的输出：

```text
path:line:col: semantic[TypeMismatch]: ...
    source text
    ^^^^^^
```

诊断分类有四种：`parse`、`semantic`、`lower`、`runtime`。常见诊断码与处理方式集中在 [CLI 与诊断](/docs/cli-diagnostics/)。

:::warning 路径与文件权限
`std.fs` 的路径相对于**当前进程的工作目录**，不是相对于 `.jde` 文件。`write_text` / `write_bytes` 会创建或截断文件，但不会自动创建父目录。运行程序前先确认当前目录。
:::

## 6. 可选：构建原生运行时与原生工具

原生运行时的构建方式与 Rust CLI 不同。打开 **Visual Studio 2022 开发者命令行**（`VsDevCmd -arch=x64`），在仓库根目录执行：

```powershell
cmake -S runtime-native -B runtime-native/out/build/x64-Debug
cmake --build runtime-native/out/build/x64-Debug --clean-first
ctest --test-dir runtime-native/out/build/x64-Debug --output-on-failure
```

构建完成后，`runtime-native\out\build\x64-Debug\` 下会有 `jadeer-vm.exe`（`.jbc` 运行器）与 `jadeer-jbc.exe`（info / validate / dump 检查工具）。2026-12-21 项目验证记录：主 ctest **17 / 17**、`tests/independent` **65 / 65**、`vm-runner-independent` **5 / 5**、`jbc-tool-independent` **5 / 5**、`host-builtins-independent` **4 / 4**。这些测试验证 C 运行时、VM、工具和 Host Builtin 层，而不是 `jadeer run`。

:::status 自举固定点已达成；Rust oracle 与原生 VM 仍并行存在
`jadeer` CLI 目前仍由 Rust 解释器路线实现，作为最完整语义 oracle 与冷启动工具。Jadeer 自写前端（`compiler/src`）已完成跨模块 HIR、项目级链接、整图发射与自举固定点：stage1 == stage2 == stage3，均为 585,048 字节且 SHA-256 相同。原生 VM 已能运行这些 `.jbc` 并驱动后续自举，但还不是 `jadeer` 的默认执行后端；自举编译器仍只覆盖固定语言子集。详见[自举编译器](/docs/selfhost-compiler/)与[原生运行时](/docs/native-runtime/)。
:::

## 7. 试一次：从自举前端到原生 VM

在仓库根目录依次执行（`C:\temp` 可按需改成其他目录）：

```powershell
.\runtime\target\debug\jadeer.exe check .\compiler\src
.\runtime\target\debug\jadeer.exe run .\compiler\src -- .\compiler\fixtures\jbc_smoke.jde --emit-jbc C:\temp\jadeer_smoke.jbc
.\runtime-native\out\build\x64-Debug\jadeer-jbc.exe validate C:\temp\jadeer_smoke.jbc
.\runtime-native\out\build\x64-Debug\jadeer-vm.exe C:\temp\jadeer_smoke.jbc
```

输出应包含：

```text
valid C:\temp\jadeer_smoke.jbc
add ok
```

其中 `check compiler/src` 验证自举编译器的 Jadeer 源码通过 Rust 参考实现的语义检查；`--emit-jbc` 由自写前端发射 v2 镜像；`jadeer-jbc` 校验镜像；`jadeer-vm` 在原生 VM 上执行。更完整的测试还会覆盖跨模块链接与整图发射：

```powershell
.\runtime\target\debug\jadeer.exe run .\compiler\src -- .\compiler\src\main.jde --emit-jbc C:\temp\jadeer_selfhost.jbc --sema-root .\compiler\src
```

自举编译器仍只支持固定语言子集（不含泛型、interface/trait、异常、`match`/`with`、async 等），并且编译失败时退出码可能仍为 0，需要检查 `JBC: wrote` 输出与文件是否存在。

### 复现固定点
若已构建 Rust CLI 与原生 VM，可在仓库根目录运行驱动脚本；它会编译 stage1、用原生 VM 运行 stage1/stage2 得到 stage2/stage3、并比较 SHA-256：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -Jadeer runtime\target\release\jadeer.exe
```

该流程包含较慢的 stage0 编译，可能需要十几分钟。只想验证已有种子时运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\selfhost-bootstrap.ps1 -StopAfter Compare
```

成功时 `build\selfhost\fixpoint.txt` 显示 `stage2.jbc bytes: 585048`、`stage3.jbc bytes: 585048`、相同 SHA-256 与 `fixed_point: TRUE`。只想复用已有 `stage1.jbc`（不调用 Rust）可传 `-Stage1Jbc build\selfhost\stage1.jbc`。公开仓库自带的种子可直接配合 `jadeer-vm` 使用。

## 下一步

- 用一个完整的小工具巩固语法：[词频统计 CLI](/docs/tutorial-wordcount/)。
- 系统了解类型、空值与函数：[函数与可空安全](/docs/functions-null-safety/)。
- 查看仓库全貌与三条实现路径：[项目结构](/docs/project-structure/)。
- 了解固定点、当前子集与后续优先级：[自举编译器](/docs/selfhost-compiler/)。
- 配置编辑器补全、跳转与诊断：[VS Code 工具包](/docs/vscode-toolkit/)。
