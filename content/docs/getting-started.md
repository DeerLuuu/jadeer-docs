---
title: 快速开始
description: 使用纯 native VM 与附带的自举 stage1 种子构建并运行第一个 Jadeer 程序；无需 Rust 工具链。
section: 入门
order: 1
updated: 2026-12-21
---

这一页带你从公开仓库开始，**只用 C11 原生运行时与随仓库附带的固定点种子**构建工具、编译并运行第一个 Jadeer 程序。公开的 `DeerLuuu/jadeer` 仓库是一套**纯 native VM + 自举固定点**发布：没有 Rust 参考实现，也不需要 `cargo`、`rustc` 或任何 Rust 实现。

## 你需要什么

- **Windows x64**（当前主要在 Windows x64 上验证）
- **Visual Studio 2022** 与包含“使用 C++ 的桌面开发”工作负载的 MSVC v143 / Windows SDK / CMake（公开 README 给出 Visual Studio 生成器命令）
- 不需要 Rust；不需要 Node（只有想本地构建或修改这个文档站时才需要 Node.js 20+）

## 1. 获取源码并构建 native 工具

```powershell
git clone https://github.com/DeerLuuu/jadeer.git
cd jadeer

cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer-vm jadeer-jbc
```

产物为 `build\Release\jadeer-vm.exe`（`.jbc` 加载与运行器）和 `build\Release\jadeer-jbc.exe`（只读镜像检查器）。公开仓库自带 `build\selfhost\stage1.jbc`，它就是可执行的 Jadeer 自举编译器镜像，由 `jadeer-vm` 直接运行，不需要先有 Rust 或任何其他语言实现。

验证种子：

```powershell
.\build\Release\jadeer-jbc.exe validate .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
```

## 2. 写第一个程序

在仓库根目录创建 `hello.jde`：

```jadeer title="hello.jde"
func main() -> void:
    print("Hello, Jadeer!")
```

用随仓库附带的 `stage1.jbc` 编译它（**在仓库根目录执行**）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
```

成功时输出末尾会出现类似：

```text
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 187 functions 1 classes 0
```

然后运行生成的镜像：

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

输出：

```text
Hello, Jadeer!
```

:::warning 成功判据是 `JBC: wrote`
当前自举编译器在词法/语法/语义/发射阶段报错时仍可能以状态码 0 退出，只打印诊断而不写 `.jbc`。自动化脚本必须检查 `JBC: wrote` 行或输出文件是否存在；不要只检查退出码。
:::

## 3. 关键命令参数

```text
jadeer-vm <module.jbc> [--entry <name>] [--max-steps <n|unlimited>] [--max-depth <n|unlimited>] [--max-stack-slots <n|unlimited>] [--no-builtins] [-- <args>...]
jadeer-jbc <info|validate|dump> <module.jbc> [options]
```

- VM 选项放在第一个 `--` 之前；`--` 之后的参数交给被执行的程序。因此自举编译器的参数（`.jde` 文件、`--emit-jbc`、`--sema-root`）要放在 `--` 之后。
- `--max-steps / --max-depth / --max-stack-slots unlimited` 解除 VM 默认预算。自举编译器自身运行时需要远超默认值的步数、深度与栈槽预算；运行普通小程序时可以省略。
- **必须从仓库根目录运行自举编译器**：它的词法分析器按相对路径 `compiler/src/lexer/unicode_scalars.txt` 加载 Unicode 标量表。
- `jadeer-vm` 退出码：0 成功、1 未捕获异常、2 用法错误、3 模块加载失败（含缺少 builtin）、4 入口不存在或参数个数不为 0、5 运行时错误（栈溢出、步数耗尽、除零等）。

## 4. 传入命令行参数

`--` 之后的参数通过 `std.env.args()` 交给你的程序。创建 `args-demo/main.jde`：

```jadeer title="args-demo/main.jde"
from std.env import args

func main() -> void:
    var argv: Array[String] = args()
    print("收到", len(argv), "个参数")
    for item in argv:
        print(item)
```

先编译（与 hello 相同的自举编译命令，仅替换输入文件与输出路径），再运行并传入参数：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\args-demo\main.jde --emit-jbc .\args-demo.jbc
.\build\Release\jadeer-vm.exe .\args-demo.jbc --alpha beta
```

输出：

```text
收到 2 个参数
alpha
beta
```

## 5. 项目模式：一次链接多个模块

- **单文件模式**（不传 `--sema-root`）：只编译入口文件，不能 import 其它用户模块。
- **项目模式**（传 `--sema-root <dir>`）：入口模块名由入口文件相对 `<dir>` 的路径推出；编译器递归加载整张 import 图，lower + link 后写出**单个** `.jbc` 镜像。`from util.greet import greet` 映射到 `<dir>/util/greet.jde`，`..` 表示上一级目录。

多文件示例：

```text
hello/
├── main.jde            from util.greet import greet
└── util/greet.jde      func greet(name: String) -> String: ...
```

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello\main.jde --emit-jbc .\hello\app.jbc --sema-root .\hello
.\build\Release\jadeer-vm.exe .\hello\app.jbc
```

编译器输出中的 `modules 2 ... entry main` 表示两个模块已链接进一个镜像。自举编译器自身就是用这条项目模式编译 `compiler/src` 的。

## 6. 标准库与字节 API

当前公开实现提供 `std.fs`（文本与字节读写）、`std.env.args`、`std.text.utf8_bytes`、`std.num.float_bits` 与 `std.bytes.concat/fnv1a64`。例如：

```jadeer title="bytes.jde"
from std.bytes import concat, fnv1a64
from std.text import utf8_bytes

func main() -> void:
    var parts: Array[Array[int]] = [utf8_bytes("AB"), utf8_bytes("C")]
    var image: Array[int] = concat(parts)
    print(len(image), fnv1a64(image))
```

把它用 `stage1.jbc` 编译为 `.jbc` 后交给 `jadeer-vm` 运行，输出应为 `3 18027876433081418475`。`std.fs` 的文件路径相对于**当前工作目录**，不会自动创建父目录。完整 API、签名与限制见[标准库](/docs/stdlib/)。

## 7. 检查 `.jbc` 镜像

`jadeer-jbc` 是只读工具，从不执行字节码；子命令有 `info` / `validate` / `dump`：

```powershell
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-jbc.exe dump .\hello.jbc --max-string unlimited
```

`info` 对 stage1 的输出开头如下（格式 `JADEERBC v2`，带校验和）：

```text
size: 585048 bytes
format: JADEERBC v2
flags: checksum
checksum: present
pool: 10305 records
root: #10304 module "main"
module: "main" functions=468 globals=5
```

`jadeer-jbc` 退出码：0 成功、2 用法错误、3 文件或加载错误、4 镜像无效。

## 8. 复现纯 native 自举固定点

公开仓库附带 `build\selfhost\stage1.jbc`、`stage2.jbc`、`stage3.jbc`，均为 **585,048 字节**，SHA-256 均为 `d8222570327e0a8d423c9a303336b57b1c2fc8863a9f6e63a2f6116ffa9ef1c3`。不需要 Rust，直接用 native VM 从 stage1 重新生成并比较：

```powershell
# stage1 编译编译器自身 → 新的 stage2
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage2-rebuilt.jbc --sema-root .\compiler\src

# 新的 stage2 编译编译器自身 → 新的 stage3
.\build\Release\jadeer-vm.exe .\stage2-rebuilt.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\compiler\src\main.jde --emit-jbc .\stage3-rebuilt.jbc --sema-root .\compiler\src

Get-FileHash .\stage2-rebuilt.jbc,.\stage3-rebuilt.jbc -Algorithm SHA256
```

两次生成各需要读完整项目并发射约 58 万字节，当前实测是分钟级任务；完成后两个 SHA-256 都应与上面的值相同。仓库中的 `build\selfhost\fixpoint.txt` 记录相同结论：`fixed_point: TRUE`。

自举编译器当前只覆盖固定语言子集（不含泛型、interface/trait、异常、`match`/`with`、async 等）；它能稳定编译自身并不等于语言功能完整。

## 下一步

- 了解编译器、native VM 与固定点的全貌：[语言概览](/docs/language-overview/)。
- 查看固定点链路、实现结构、fixtures 与当前限制：[自举编译器](/docs/selfhost-compiler/)。
- 查看 GC、Host Builtins、`.jbc` v2 与工具行为：[原生运行时](/docs/native-runtime/)。
- 了解工具输出与退出码：[CLI 与诊断](/docs/cli-diagnostics/)。
