---
title: 工具与诊断
description: jadeer-vm 与 jadeer-jbc 的命令行参考，以及常见诊断信息速查。
section: 工程与参考
order: 1
updated: 2026-12-21
---

Jadeer 提供两个命令行工具：`jadeer-vm` 用来编译和运行程序，`jadeer-jbc` 用来检查字节码镜像。

## jadeer-vm

```text
jadeer-vm <module.jbc> [选项] [-- <参数>...]
```

`jadeer-vm` 加载一个 `.jbc` 镜像并执行它的入口函数。编译器本身也是一个 `.jbc` 镜像，所以用它运行编译器就是在编译程序。

### 选项

| 选项 | 说明 |
|---|---|
| `--entry <名称>` | 入口函数，默认为 `main` |
| `--max-steps <n\|unlimited>` | 步数上限，`0` 表示默认值 10,000,000 |
| `--max-depth <n\|unlimited>` | 调用深度上限，`0` 表示默认值 256 |
| `--max-stack-slots <n\|unlimited>` | 栈槽上限，`0` 表示默认值 1,048,576 |
| `--no-builtins` | 不注入内建函数 |
| `--help` | 显示帮助 |
| `--version` | 显示版本号 |

### 两种用法

**运行一个程序：**

```powershell
.\build\Release\jadeer-vm.exe .\hello.jbc
```

**编译一个源文件**（运行编译器镜像，把源文件作为参数交给它）：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\hello.jde --emit-jbc .\hello.jbc
```

`--` 之前是 `jadeer-vm` 自己的选项，之后的内容会原样交给被运行的程序。编译器读取这些参数来完成工作。

### 传给程序的参数

程序可以用 `std.env.args()` 读取 `--` 之后的参数：

```powershell
.\build\Release\jadeer-vm.exe .\app.jbc -- hello world
```

### 编译器的选项

| 选项 | 说明 |
|---|---|
| `<文件.jde>` | 要编译的源文件 |
| `--emit-jbc <文件>` | 写出 `.jbc` 镜像 |
| `--sema-root <目录>` | 项目模式，把目录作为模块根 |
| `--parse` | 只做语法分析并打印摘要 |
| `--sema` | 只做语义分析并打印诊断 |
| `--hir` | 打印中间表示 |
| `--dump` | 打印完整的语法树 |
| `--dump-view <文件>` | 输出可交互的语法树 HTML |
| `--help` | 显示编译器的全部选项 |

### 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功 |
| 1 | 未捕获的异常 |
| 2 | 用法错误 |
| 3 | 模块加载失败 |
| 4 | 找不到入口函数，或入口函数带参数 |
| 5 | 运行时错误 |

:::warning 编译失败时退出码仍为 0
编译器遇到错误时**不会**改变退出码，它只是不写出 `.jbc`。在脚本里判断编译结果时，请检查是否出现 `JBC: wrote`，或者检查输出文件是否存在：

```powershell
$out = & .\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\app.jde --emit-jbc .\app.jbc 2>&1
if ($out -notmatch 'JBC: wrote') { throw "编译失败" }
```
:::

## jadeer-jbc

```text
jadeer-jbc <子命令> <module.jbc> [选项]
```

`jadeer-jbc` 只检查镜像，**从不执行**其中的代码。

### 子命令

| 子命令 | 输出 |
|---|---|
| `info` | 镜像头、常量池数量与模块信息 |
| `validate` | 完整校验镜像，合法时输出 `valid` |
| `dump` | 完整的常量池、函数反汇编与全部元数据 |

### 选项

| 选项 | 说明 |
|---|---|
| `--max-depth <n>` | 值的内联显示深度，`0`–`1024`，默认 4 |
| `--max-items <n>` | 容器内联显示的元素个数，默认 8 |
| `--max-string <n\|unlimited>` | 字符串的显示长度，默认 64 |
| `--help` | 显示帮助 |
| `--version` | 显示版本号 |

### 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 成功（`validate` 表示镜像合法） |
| 2 | 用法错误 |
| 3 | 文件或加载错误 |
| 4 | 镜像无效 |
| 5 | 工具内部错误 |

### 示例

```powershell
.\build\Release\jadeer-jbc.exe validate .\hello.jbc
.\build\Release\jadeer-jbc.exe info .\build\selfhost\stage1.jbc
.\build\Release\jadeer-jbc.exe dump .\hello.jbc --max-string unlimited
```

`info` 的输出开头：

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

## 编译器输出

编译一个文件时，编译器会依次报告每个阶段的结果：

```text
file: .\hello.jde
chars: 164 tokens: 54 errors: 0
comments: 0
SEMA: diagnostics 0
JBC: wrote .\hello.jbc bytes 459 functions 2 classes 0
```

| 行 | 含义 |
|---|---|
| `file:` | 正在编译的文件 |
| `chars:` … `errors:` | 词法分析的统计与错误数 |
| `comments:` | 注释的数量 |
| `SEMA: diagnostics` | 语义分析发现的错误数 |
| `JBC: wrote` | 镜像已写出，以及它的大小与内容统计 |

出错时，最后一行会变成 `JBC: errors N` 或 `JBC: skipped due to Sema diagnostics`。

## 诊断信息

诊断信息按报告它的阶段分为三类。每条信息都带有位置（行、列），大多数还有一个可用于搜索的代码。

### 语法错误

由词法与语法分析报告，格式为 `PARSE ERROR: <代码> <说明> <行> <列>`。

```text
PARSE ERROR: MixedBraceLiteral cannot mix key-value and bare value entries in a brace literal 2 22
```

有语法错误时，后续阶段都会被跳过。

### 语义错误

由语义分析报告，格式为 `SEMA ERROR: <代码> <说明> <行> <列>`。在项目模式下，代码之前还会带上出错文件所在的**模块名**：

```text
单文件：  SEMA ERROR: TypeMismatch cannot assign String to int 2 5
项目模式：SEMA ERROR: util.h TypeMismatch cannot assign String to int 2 5
```

有语义错误时不会生成镜像，输出 `JBC: skipped due to Sema diagnostics`。

### 发射错误

少数问题要到生成字节码时才能发现，格式为 `JBC ERROR: <说明>`。

```text
JBC ERROR: print argument type 'Tuple[int, int]' is not supported by dynamic print
```

发射错误同样会阻止镜像写出。

## 常见诊断速查

| 代码 | 原因 | 解决方法 |
|---|---|---|
| `TypeMismatch` | 两个类型不兼容 | 检查赋值两侧、实参与形参的类型 |
| `CallArity` | 实参个数不对 | 补齐或删去参数 |
| `CallArgType` | 实参类型不对 | 转换为形参要求的类型 |
| `UndefinedName` | 找不到这个名字 | 检查拼写，或确认已经导入 |
| `UnresolvedImportName` | 模块中没有这个名称 | 检查模块路径与导出的名称 |
| `ImportCycle` | 模块循环导入 | 把共用的定义移到第三个模块 |
| `UninitializedField` | 类的字段缺少初始值 | 为每个字段写上初始值 |
| `AssignToTuple` | 给元组元素赋值 | 改用数组 |
| `TupleIndexNotConstant` | 元组下标不是常量 | 用字面量或 `const` 作为下标 |
| `TupleIndexOutOfBounds` | 元组下标越界 | 检查元组的长度 |
| `NotIndexable` | 对不能索引的类型使用下标 | 集合请遍历，不要用下标 |
| `NullableAccess` | 对可空值取下标或调用方法 | 先判断是否为 `null` |
| `InvalidOperator` | 对可空值做运算 | 可空值不能参与算术 |
| `TupleIteration` | 用 `for` 遍历元组 | 用下标逐个访问 |
| `ConstTypeNotAllowed` | 用容器作为 `const` | 改用 `var` |
| `MixedBraceLiteral` | 花括号里混用了键值对与单个值 | 字典全部写 `键: 值`，集合全部写单个值 |

### 运行时错误

编译通过之后，问题会在程序运行时出现。它们不再输出诊断，而是直接终止程序。错误信息显示在 `stderr` 上，最后一行指出发生错误的函数。

#### 虚拟机错误

由虚拟机本身检查出的问题，退出码为 **5**，格式为 `jadeer-vm: runtime error <名称>`：

| 名称 | 常见原因 |
|---|---|
| `range` | 数组下标越界 |
| `not-found` | 读取字典中不存在的键 |
| `div-zero` | 整数除以零，或对零取余 |
| `bad-tag` | 值的类型与预期不符，例如函数在没有返回值的情况下结束 |
| `vm-stack-overflow` | 递归太深，超出调用深度上限 |
| `step-limit` | 超出步数上限，常见于无限循环 |

#### 未捕获的宿主异常

标准库与字符串操作遇到问题时会抛出异常。Jadeer 目前没有捕获异常的语法，所以这些异常会直接终止程序，退出码为 **1**，格式为 `Uncaught Host<类别>: <来源>: <原因>`：

```text
Uncaught HostRange: str.at: range
  at main:0

Uncaught HostNotFound: fs.read_text: not-found
  at main:0
```

| 类别 | 常见来源 |
|---|---|
| `HostRange` | 下标越界、字节值不在 `0`–`255` 之间 |
| `HostNotFound` | 文件不存在，或所在目录不存在 |

:::tip 两种格式的区别
看到 `runtime error …` 说明是虚拟机检查出的问题（退出码 5）；看到 `Uncaught Host…` 说明是内建函数抛出的异常（退出码 1）。两者的原因名称是共用的，例如 `range` 与 `not-found`。
:::

:::warning 函数可能忘记返回值
如果声明了返回值，却存在某条路径没有 `return`，编译器**不会**在编译期报告这一点。程序运行到那条路径时会以 `bad-tag` 终止。请确保每条路径都有返回值：

```jadeer
func sign(n: int) -> String:
    if n > 0:
        return "正"
    # 缺少其他情况的返回值，运行到这里会以 bad-tag 终止
```
:::

## 调试建议

1. **先看第一条诊断。** 后面的错误常常是第一条引起的。
2. **用 `--parse` 与 `--sema` 分步检查。** 它们只运行到指定阶段，输出更短。
3. **用 `--hir` 查看中间表示。** 当源码看起来正确、结果却不对时，可以看到编译器实际理解的内容。
4. **运行时错误时，缩小输入。** 用最小的数据复现问题。
