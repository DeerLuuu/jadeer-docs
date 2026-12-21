---
title: 快速开始
description: 构建 Jadeer 原生工具链，编译并运行第一个程序，然后了解编译、运行与检查镜像的基本命令。
section: 入门
order: 1
updated: 2026-12-21
---

本页带你从零开始：构建工具链、编译第一个 Jadeer 程序、运行它，并学会检查生成的字节码镜像。整个过程只需要一个 C++ 编译器，大约需要 10 分钟。

## 环境要求

| 项目 | 要求 |
|---|---|
| 操作系统 | Windows x64 |
| 编译器 | Visual Studio 2022（安装"使用 C++ 的桌面开发"工作负载） |
| 构建工具 | CMake（Visual Studio 已内置） |
| 终端 | PowerShell |

:::note 其他平台
CMake 工程包含非 MSVC 分支，但目前只在 Windows x64 上系统验证过。
:::

## 获取源码

```powershell
git clone https://github.com/DeerLuuu/jadeer.git
cd jadeer
```

仓库自带一份已经编译好的 Jadeer 编译器镜像 `build/selfhost/stage1.jbc`。你不需要先有别的工具就能运行它——它由原生虚拟机直接执行。

## 构建工具链

在仓库根目录执行：

```powershell
cmake -S runtime-native -B build -G "Visual Studio 17 2022" -A x64
cmake --build build --config Release --target jadeer-vm jadeer-jbc
```

构建完成后会得到两个可执行文件：

| 工具 | 作用 |
|---|---|
| `build\Release\jadeer-vm.exe` | 编译并运行 `.jbc` 镜像 |
| `build\Release\jadeer-jbc.exe` | 检查 `.jbc` 镜像（不执行） |

:::tip 使用 Ninja
如果使用 "x64 Native Tools Command Prompt for VS 2022"，也可以改用 Ninja，产物会直接位于 `build\`：

```powershell
cmake -S runtime-native -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --target jadeer-vm jadeer-jbc
```
:::

## 第一个程序

新建文件 `hello.jde`：

```jadeer title="hello.jde"
func greet(name: String) -> String:
    return "你好, " + name

func main() -> void:
    var who: String = "Jadeer"
    print(greet(who))
    print("len:", len(who))
```

Jadeer 使用缩进划分代码块，用 `#` 书写注释。程序从 `main` 函数开始执行。

## 编译

在**仓库根目录**执行下面的命令，用自带的编译器镜像把 `hello.jde` 编译为字节码：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
```

输出：

```text
file: .\hello.jde
chars: 164 tokens: 54 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 459 functions 2 classes 0
```

最后一行 `JBC: wrote` 表示镜像已成功写出。

:::warning 以 `JBC: wrote` 为准
编译器遇到错误时**仍会以退出码 0 结束**，只是不写出 `.jbc` 文件。在脚本中判断编译结果时，请检查是否出现 `JBC: wrote` 行，或输出文件是否存在。
:::

## 运行

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

输出：

```text
你好, Jadeer
len: 6
```

## 这条编译命令的各个部分

```text
jadeer-vm  <stage1.jbc>  [VM 选项]  --  <源文件>  [编译器选项]
```

虚拟机的选项放在 `--` **之前**，编译器的选项放在 `--` **之后**。

| 选项 | 说明 |
|---|---|
| `--entry main` | 指定入口函数，默认即 `main` |
| `--max-steps unlimited` | 解除步数限制（默认 10,000,000） |
| `--max-depth unlimited` | 解除调用深度限制（默认 256） |
| `--max-stack-slots unlimited` | 解除栈槽限制（默认 1,048,576） |
| `--emit-jbc <文件>` | 写出 `.jbc` 镜像 |

编译器本身是一个较大的程序，运行它时需要解除默认限制。运行你自己编译出的小程序时可以省略这些选项。

:::note 为什么要在仓库根目录运行
编译器按相对路径 `compiler/src/lexer/unicode_scalars.txt` 加载 Unicode 标量表。离开仓库根目录后，源码中的 `\u` / `\U` 转义将无法解析。
:::

## 检查镜像

`jadeer-jbc` 是一个只读工具，它只检查镜像、从不执行代码。

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc    # 输出 valid
.\build\Release\jadeer-jbc.exe info .\hello.jbc        # 查看大小、格式与统计
.\build\Release\jadeer-jbc.exe dump .\hello.jbc        # 反汇编常量池与函数
```

对编译器镜像本身执行 `info`：

```text
image: .\build\selfhost\stage1.jbc
size: 666804 bytes
format: JADEERBC v2
flags: checksum
checksum: present
pool: 11438 records
root: #11437 module "main"
module: "main" functions=513 globals=5
```

## 退出码

`jadeer-vm` 用退出码表示运行结果：

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败（文件不存在、镜像无效、缺少内建函数） |
| 4 | 入口函数不存在，或带参数 |
| 5 | 运行时错误（栈溢出、步数耗尽、除零、越界等） |

## 下一步

- [基础语法](/docs/syntax-basics/)：缩进、变量、运算符与控制流。
- [类型与容器](/docs/types-collections/)：`Array`、`Dictionary`、`Set` 与 `Tuple`。
- [类与继承](/docs/classes/)：字段、构造器与动态分派。
- [项目结构](/docs/project-structure/)：多文件项目与模块导入。
