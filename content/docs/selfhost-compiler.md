---
title: 自举编译器
description: Jadeer 的编译器由 Jadeer 自己写成。本页介绍它的工作流程、什么是自举固定点，以及如何亲自验证它。
section: 工程与参考
order: 4
navKey: selfhost
updated: 2026-12-21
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
| `stage1.jbc` | 678,869 字节 | `0113a6181edbdc185379ba0c9cec4346e6ce55356da96f26bdd9d22f2ef3eade` |
| `stage2.jbc` | 678,869 字节 | 同上 |
| `stage3.jbc` | 678,869 字节 | 同上 |

`build/selfhost/fixpoint.txt` 记录了这一结果：

```text
stage2.jbc bytes: 678869
stage2.jbc sha256: 0113a6181edbdc185379ba0c9cec4346e6ce55356da96f26bdd9d22f2ef3eade
stage3.jbc bytes: 678869
stage3.jbc sha256: 0113a6181edbdc185379ba0c9cec4346e6ce55356da96f26bdd9d22f2ef3eade
fixed_point: True
```

:::tip 固定点意味着什么
它意味着编译器的输出只取决于源码，而不取决于“是哪一份编译器编译了它”。这是编译器正确性的一个很强的证据，也是 Jadeer 可以完全靠自身持续发展的基础。
:::

## 亲自验证固定点

你不需要相信文档，可以自己验证。推荐用统一 `jadeer` 命令（成功退出 0、编译失败退出 4；每一步约 5 分钟）：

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

也可以用底层 `jadeer-vm` 命令完成同样的事（在仓库根目录执行）：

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
每一步都要让虚拟机完整运行一遍编译器，编译器本身是个不小的程序。用 Release 构建的 `jadeer-vm` 需要几分钟；用 Debug 构建则可能需要十几分钟。命令结束时不会有额外的提示，请耐心等待它返回。
:::

:::note 必须在仓库根目录执行
直接经 `jadeer-vm` 运行 stage1 时必须在仓库根目录执行：编译器按相对路径加载 `compiler/src/lexer/unicode_scalars.txt`。统一 `jadeer` 会自动定位源码根并设置编译器的 cwd，因此可在任意 cwd 使用。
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
| 正例 | `jbc_*.jde` 25 个 + `sample.jde` | 26 | 编译成功，运行输出符合预期 |
| 反例 | `neg_*.jde` | 16 | 编译失败，不生成镜像 |

正例覆盖了语言的各个方面：类与继承、枚举、运算符、字符串、浮点数、模块导入、容器。反例则检查编译器能否正确拒绝错误的程序，例如类型不匹配、元组下标越界、用元组作字典的键。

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
