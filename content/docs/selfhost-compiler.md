---
title: 自举编译器
description: Jadeer 的编译器由 Jadeer 自己写成。本页介绍它的工作流程、什么是自举固定点，以及如何亲自验证它。
section: 工程与参考
order: 4
updated: 2026-12-25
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

`build/selfhost/stage1.jbc` 就是这份编译器编译后的样子。它已经包含在仓库里，可以直接运行。统一 `jadeer` 默认把它作为编译器镜像；`JADEER_STAGE1` 可以临时指向另一份镜像。

## 什么是固定点

既然编译器能编译任何 Jadeer 程序，它当然也能编译**编译器自己**。把编译器编译一遍，得到一个新的编译器；再用新的编译器去编译同一份源码，又得到一个：

```text
stage1.jbc ──编译 compiler/src──► stage2.jbc ──编译 compiler/src──► stage3.jbc
```

如果 `stage2` 与 `stage3` **逐字节相同**，就说明编译已经稳定下来：用这份编译器再编译同一份源码，结果不再变化。这个稳定点称为**固定点**。仓库里的三份自举镜像当前逐字节相同；在已构建原生工具的文档仓库中，`npm --prefix docs-site run verify:toolchain` 会核对三者是否逐字节一致。

:::tip 固定点意味着什么
它不是形式化的正确性证明，但它是很强的自洽性证据：同一份源码经过两次自举得到完全相同的镜像，说明后续继续自举不会突然产生不同的输出，也说明镜像生成过程不依赖内存地址、时间或编译器运行环境的偶然细节。
:::

## 亲自验证固定点

你不需要相信文档，可以自己验证。下面的命令在仓库根目录执行，使用 Release 构建的工具，并且只把中间产物写到 `$env:TEMP` 下的独立目录，不会覆盖 `build/selfhost/stage*.jbc`。

```powershell
$out = Join-Path $env:TEMP 'jadeer-bootstrap'
New-Item -ItemType Directory -Force $out | Out-Null

# 第一步：用仓库自带的 stage1 编译当前编译器源码，得到 stage2
.\build\Release\jadeer.exe build .\compiler\src\main.jde --sema-root .\compiler\src -o "$out\stage2-check.jbc" --diagnostics-json "$out\stage2-check.json"

# 第二步：把刚得到的 stage2 作为编译器镜像，再编译同一份源码，得到 stage3
$env:JADEER_STAGE1 = (Resolve-Path "$out\stage2-check.jbc").Path
.\build\Release\jadeer.exe build .\compiler\src\main.jde --sema-root .\compiler\src -o "$out\stage3-check.jbc" --diagnostics-json "$out\stage3-check.json"
Remove-Item Env:JADEER_STAGE1

# 第三步：比较哈希并校验镜像
Get-FileHash .\build\selfhost\stage1.jbc, "$out\stage2-check.jbc", "$out\stage3-check.jbc" -Algorithm SHA256
.\build\Release\jadeer-jbc.exe validate "$out\stage2-check.jbc"
.\build\Release\jadeer-jbc.exe validate "$out\stage3-check.jbc"
```

成功时：

- `jadeer build` 的两个步骤都打印 `jadeer: built <输出路径>` 并以 0 退出；两次输出的诊断 JSON 中 `ok` 为 `true`、`summary.errors` 为 0。
- `Get-FileHash` 列出的三条记录，`Hash` 完全相同。
- 两条 `validate` 命令都输出 `valid <镜像路径>` 并以 0 退出。

如果三点都符合，就说明当前编译器源码能由仓库里的种子构建，并且构建出的镜像在自举下已经稳定。要核对仓库随附的三份产物，也可以直接运行：

```powershell
Get-FileHash .\build\selfhost\stage1.jbc, .\build\selfhost\stage2.jbc, .\build\selfhost\stage3.jbc -Algorithm SHA256
```

:::warning 不要覆盖种子
`stage1.jbc` 是统一 `jadeer` 默认使用的种子。验证固定点、试验编译器改动时，请把输出写到仓库外的独立目录或临时副本，不要用 `-o` 指到 `build/selfhost/stage*.jbc`。每一步都要让虚拟机完整运行一遍编译器，耗时以本机为准；Release 构建明显快于 Debug。
:::

`jadeer build` 内部使用 `jadeer-vm` 执行 `build/selfhost/stage1.jbc`，并自动传入编译器所需的三个 `unlimited` 上限。如果你绕过统一命令、直接用 `jadeer-vm` 运行编译器，就需要自己加上 `--entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited --`，再在 `--` 之后给出入口文件与 `--emit-jbc` 等选项。

`--sema-root` 与输出路径按当前工作目录解析；只有编译器的 Unicode 标量表读取有内建回退：真实文件 `compiler/src/lexer/unicode_scalars.txt` 不存在时，`jadeer-vm` 会按 Unicode 标量范围合成它。所以直接运行 `stage1.jbc` 或统一 `jadeer` 都不要求源码树，也不要求把工作目录切到仓库根；但本页的命令为了引用仓库内的源码，默认在仓库根目录执行。

验证完成后可以删除临时目录：

```powershell
Remove-Item -Recurse -Force $out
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
语法树（检查通过）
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
| 语法分析 | `compiler/src/parser/`、`compiler/src/ast/` | 按语法规则构建语法树 |
| 语义分析 | `compiler/src/sema/` | 检查类型是否匹配、名称是否存在、控制流与确定赋值 |
| 中间表示 | `compiler/src/hir/` | 把语法树转换为绑定好名字、槽位与类型的 HIR |
| 模块链接 | `compiler/src/hir/link.jde` | 项目模式下按导入顺序合并各模块的 HIR 并重定位索引 |
| 字节码发射 | `compiler/src/bytecode/` | 生成虚拟机指令与常量池 |

单文件模式下，编译器直接对入口模块做 lowering，再交给发射器，不经过模块链接；项目模式（`--sema-root`）才把各模块的 HIR 合并成一个程序。每个阶段的输出怎么看，见[编译器内部](/docs/runtime/)的“各阶段的命令速查”。

## 为什么镜像是一样的

编译器的输出必须是**确定**的，固定点才有可能成立。也就是说，同一份源码在相同选项下无论编译多少次，都要得到逐字节相同的结果。

要做到这一点，编译器在几个地方做了专门的约束：

- 常量池中的条目按固定顺序排列，不依赖内存地址或哈希表的遍历顺序。
- 函数与类的编号由源码中的出现顺序决定；项目模式下，模块顺序来自依赖在前的导入图。
- 镜像写入时使用固定的小端字节序，并附带 FNV-1a 64 位校验和。
- 镜像只记录代码与元数据，不写入时间戳或本机路径等运行环境信息。

## 编译器本身也是一个 Jadeer 程序

因为编译器是用 Jadeer 写的，它只能使用**语言当前已经支持的功能**。每增加一项语言能力，编译器自己也多了一个可以使用的工具。比如，镜像最后的拼接与校验和计算直接调用标准库的 `std.bytes.concat` 与 `std.bytes.fnv1a64`：

```jadeer title="compiler/src/bytecode/emitter.jde（片段）"
from std.bytes import concat as bytes_concat, fnv1a64 as bytes_fnv1a64

var parts: Array[Array[int]] = []
parts.append(h.data)
for rec in self.pool.records:
    var rec_header: ByteBuffer = ByteBuffer.new(self.errors)
    rec_header.u8(rec.tag)
    rec_header.u32(len(rec.body.data))
    parts.append(rec_header.data)
    parts.append(rec.body.data)
var image: Array[int] = bytes_concat(parts)
# FNV-1a 64 由宿主内建批量计算；校验和按旧格式追加：
var checksum: int = bytes_fnv1a64(image)
```

这是从发射器源码中摘出的片段，不是完整程序；`ByteBuffer`、`self` 与 `h` 等定义在同一个文件的其他位置。它说明自举编译器本身依赖它正在使用的标准库，也说明“编译器能编译自己”是检验语言能力的一种方式。

## 回归测试

编译器附带一组回归用例，放在 `compiler/fixtures/`：正例检查编译成功与运行输出，反例检查错误的程序在正确的阶段被拒绝，另有多文件项目用例通过 `--sema-root` 检查跨模块的语义分析、链接与发射。用例的命名、期望输出与辅助脚本都在这个目录里；以源码和实际运行结果为准。

文档仓库的贡献者可以用下面的命令一次核对固定点和选定的代表用例：

```powershell
npm --prefix docs-site run verify:toolchain
```

它会检查 `build/selfhost` 下三份镜像是否逐字节相同，用 `stage1.jbc` 编译选定的一组代表性正例、经 `jadeer-jbc validate` 校验后再运行比对输出，并覆盖一个多文件项目。它不会遍历全部 `compiler/fixtures/`，也不执行反例的诊断断言；具体覆盖哪些文件由脚本中的列表决定，输出会给出逐项结果。

也可以手动运行单个用例：

```powershell
.\build\Release\jadeer.exe run .\compiler\fixtures\jbc_container_dict.jde
.\build\Release\jadeer.exe check .\compiler\fixtures\jbc_container_dict.jde --json
```

第一条命令输出 `dict ok`；第二条输出包含 `"ok":true` 的紧凑 JSON，并以 0 退出。需要传入 `--sema-root` 的项目用例应把项目根目录作为值，入口文件放在该根目录下。

## 下一步

- 想从零建一个多文件项目，用标准库与统一命令把它跑起来，继续阅读[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。
- [编译器内部](/docs/runtime/)：逐阶段的输出与命令。
- [项目结构](/docs/project-structure/)：仓库的目录布局与多文件项目。
- [原生运行时](/docs/native-runtime/)：`.jbc` 镜像的格式与执行方式。
- [路线图与限制](/docs/roadmap/)：编译器目前还不支持哪些功能。
