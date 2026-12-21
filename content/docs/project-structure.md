---
title: 项目结构
description: Jadeer 仓库的目录布局，以及如何用多个源文件组织一个项目。
section: 入门
order: 2
updated: 2026-12-21
---

本页介绍 Jadeer 仓库里有什么，以及如何把程序拆分成多个文件。

## 仓库布局

```text
jadeer/
├── LICENSE
├── README.md
├── build/selfhost/        自举编译器镜像
│   ├── stage1.jbc
│   ├── stage2.jbc
│   ├── stage3.jbc
│   └── fixpoint.txt
├── compiler/
│   ├── src/               用 Jadeer 编写的编译器
│   └── fixtures/          回归测试用例
└── runtime-native/
    ├── include/           公开 C API
    ├── src/               运行时、虚拟机与内建函数
    ├── tools/             jadeer-vm 与 jadeer-jbc
    └── tests/             单元测试
```

| 目录 | 内容 |
|---|---|
| `compiler/src` | 编译器本身，全部由 Jadeer 源码写成 |
| `compiler/fixtures` | 编译器的回归用例；正例以 `jbc_` 开头，反例以 `neg_` 开头 |
| `runtime-native` | C11 实现的运行时库与两个命令行工具 |
| `build/selfhost` | 编译器镜像。`stage1.jbc` 可直接使用 |

`build/selfhost` 下的三个镜像大小与内容完全相同：`stage1` 编译出 `stage2`，`stage2` 再编译出 `stage3`，而 `stage3` 与 `stage2` 逐字节一致。这称为**自举固定点**，它证明编译器已经能够稳定地编译自身。详见[自举编译器](/docs/selfhost-compiler/)。

## 编译器如何工作

```text
.jde 源文件
   │  jadeer-vm 运行 stage1.jbc
   ▼
词法分析 → 语法分析 → 语义分析 → 中间表示 → 模块链接 → 字节码发射
   │
   ▼
.jbc 镜像  ──►  jadeer-jbc 检查
   │
   ▼
jadeer-vm 执行
```

编译器是用 Jadeer 自己写的，因此运行它也就是在运行一个 Jadeer 程序。

## 多文件项目

不指定 `--sema-root` 时为**单文件模式**，编译器只编译入口文件，不能使用 `import`。指定 `--sema-root <目录>` 后为**项目模式**，编译器会把整个目录当作一个项目，加载其中所有的 `import`，并把它们链接成一个 `.jbc` 镜像。

假设有这样一个项目：

```text
hello/
├── main.jde
└── util/
    └── greet.jde
```

```jadeer title="hello/util/greet.jde"
func greet(name: String) -> String:
    return "你好, " + name
```

```jadeer title="hello/main.jde"
from util.greet import greet

func main() -> void:
    print(greet("Jadeer"))
```

编译时把 `hello` 目录作为 `--sema-root`：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello\main.jde --emit-jbc .\hello\app.jbc --sema-root .\hello
.\build\Release\jadeer-vm.exe .\hello\app.jbc
```

输出：

```text
你好, Jadeer
```

编译器输出中的 `modules 2` 表示两个文件已被链接进同一个镜像。

## 导入的写法

| 写法 | 含义 |
|---|---|
| `from util.greet import greet` | 从 `util/greet.jde` 导入 `greet` |
| `from util.greet import greet as hello` | 导入并起别名 |
| `from ..sibling.mod import x` | 相对导入，`..` 表示上一级目录 |
| `from mod import *` | 导入模块的全部公开名称 |

模块路径以 `.` 分隔，并与目录结构一一对应。

:::warning 循环导入
两个模块互相导入会产生 `ImportCycle` 诊断，镜像不会被写出。请把共用的定义放到一个被双方导入的第三个模块中。
:::

## 查看编译器的中间结果

编译器可以把各个阶段的结果打印出来，便于调试：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc -- .\hello.jde --parse
```

| 选项 | 输出 |
|---|---|
| `--parse` | 语法树摘要与语法错误 |
| `--sema` | 语义分析的诊断 |
| `--hir` | 中间表示 |
| `--dump` | 完整的语法树文本 |
| `--dump-view <文件>` | 可交互的语法树 HTML 页面 |

运行 `-- --help` 可以查看全部选项。
