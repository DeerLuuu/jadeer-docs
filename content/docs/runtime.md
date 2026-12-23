---
title: 编译器内部
description: 跟随一个真实程序走完编译的每个阶段，看源码如何一步步变成字节码。
section: 工程与参考
order: 2
updated: 2026-12-21
---

本页用一个具体的程序，展示 Jadeer 编译器在六个阶段中分别做了什么。读完之后，你会知道如何查看每个阶段的输出，并在程序表现不符合预期时找到问题所在。

## 示例程序

```jadeer title="point.jde"
class Point:
    var x: int = 0
    var y: int = 0

    func _init(x0: int, y0: int) -> void:
        self.x = x0
        self.y = y0

    func sum() -> int:
        return self.x + self.y

func main() -> void:
    var p: Point = Point.new(3, 4)
    print(p.sum())
```

它定义了一个有两个字段的类，然后在 `main` 中创建实例并输出两个字段之和。运行结果是 `7`。

下面逐个阶段查看编译器对它的处理。

## 阶段一：词法分析

编译器先把源码切分成一个个**记号**。关键字、标识符、数字、字符串、运算符各自成为一个记号，空白与换行用来划分记号的边界，缩进则被记录下来。

对示例程序运行 `--parse`：

```text
chars: 264 tokens: 102 errors: 0
comments: 0
AST: imports 0 decls 2 parse_errors 0
```

- `tokens: 102` 表示切分出了 102 个记号。
- `decls 2` 表示识别出两个顶层声明：类 `Point` 与函数 `main`。

词法分析器同时负责处理字符串里的转义序列。为此它要加载一张 Unicode 标量表：

```text
compiler/src/lexer/unicode_scalars.txt
```

:::note 为什么要在仓库根目录运行
这张表是按相对路径加载的。如果换到别的目录运行编译器，含 `\u` 或 `\U` 转义的源码就无法编译。
:::

## 阶段二：语法分析

编译器按照语法规则，把记号组织成一棵**语法树**。树的每个节点对应源码中的一个结构：类声明、字段、方法、语句、表达式。

用 `--dump` 可以看到完整的语法树。下面是 `main` 函数对应的部分：

```text
FuncDecl(name=Ident("main"), static=false, async=false, params=0, type_params=0)
ty:
NamedType(void)
body:
VarDecl(name=Ident("p"), static=false)
ty:
NamedType(Point)
init:
CallExpr
callee:
MemberExpr
object:
Ident("Point")
member:
Ident("new")
args:
IntLiteralExpr(radix=Decimal, digits="3", raw="3")
IntLiteralExpr(radix=Decimal, digits="4", raw="4")
```

可以看出，`Point.new(3, 4)` 在语法树里是一个“调用表达式”，被调用的东西是 `Point` 的成员 `new`。语法分析只关心**结构是否合法**，还不管 `Point` 是否存在、`3` 的类型对不对。

如果源码有语法错误，这一步会报告出来。之后的所有阶段都会被跳过。

## 阶段三：语义分析

编译器检查程序**是否有意义**：名字是否已定义、类型是否匹配、函数调用的参数个数与类型是否正确。

用 `--sema` 可以看到这一阶段的结果：

```text
SEMA: diagnostics 0
```

`diagnostics 0` 表示没有发现问题。

### 诊断从哪里来

把示例程序改错一处，就能看到语义分析的作用：

```jadeer
var p: Point = Point.new("三", 4)
```

```text
SEMA ERROR: CallArgumentType argument 1 has type String but the parameter expects int 13 30
```

诊断给出了出错的模块、代码、说明与位置。所有语义错误的说明见[工具与诊断](/docs/cli-diagnostics/#常见诊断速查)。

### 这一步决定了什么

语义分析为每个表达式确定了类型，并把每个名字关联到它的定义。这些信息会随语法树一起交给下一个阶段。

## 阶段四：中间表示

编译器把语法树转换成**中间表示**（HIR）。它比语法树更规整，更适合生成指令：没有嵌套的控制流，每个值都有明确的编号与类型。

用 `--hir` 可以查看：

```text
HIR: functions 3 globals 0 classes 1 enums 0 main_index 2
Class[0](name="Point", base="", base_index=-1, own_field_base=0, total_fields=2, fields=2, methods=2, line=1, offset=0)
Field(name="x", slot=0, type="int", static=false, const=false)
Field(name="y", slot=1, type="int", static=false, const=false)
Method(name="_init", function_index=0, arity=3, declared_params=2, self_index=0, self_type="Point", static=false, unsupported="")
Method(name="sum", function_index=1, arity=1, declared_params=0, self_index=0, self_type="Point", static=false, unsupported="")
Function[1](name="Point.sum", is_method=true, owner="Point", method="sum", self_type="Point", self_index=0, params=1, locals=1, return="int", unsupported_params=false)
```

从 `Field(name="x", slot=0, ...)` 可以看到，每个字段已经分配了一个固定的编号 `slot`。`Point` 有两个字段，所以 `total_fields=2`。

:::tip 字段布局
字段的编号是从基类继承下来的字段排在前面，子类自己的字段排在后面。这个布局决定了对象在内存中的样子。
:::

## 阶段五：模块链接

如果程序由多个文件组成，编译器需要把它们合并成一个整体。这一步解析所有 `import`，把被导入的函数、类与常量并入同一个程序，并重新编号。

单文件程序没有导入，这一步几乎不做任何事情。项目模式下的链接过程见[项目结构](/docs/project-structure/#多文件项目)。

## 阶段六：字节码发射

最后，编译器把中间表示翻译成虚拟机指令，并把所有函数、类与常量打包进一个 `.jbc` 镜像。

```text
JBC: wrote .\point.jbc bytes 668 functions 3 classes 0
```

### 镜像里有什么

用 `jadeer-jbc info` 查看概要：

```text
size: 668 bytes
format: JADEERBC v2
flags: checksum
pool: 22 records
module: "main" functions=3 globals=0
counts: bigint=4 string=11 class=1 fn=3 builtin=2
```

- `functions=3`：`Point._init`、`Point.sum` 与 `main`。
- `class=1`：`Point`。
- `builtin=2`：程序用到了两个内建函数。
- `string=11`：用到的名称与文本，如 `"Point"`、`"sum"`。

### 指令长什么样

用 `jadeer-jbc dump` 可以看到每个函数的反汇编。下面是 `main`：

```text
fn #2 "main" arity=0 locals=1 consts=10 code=25
  consts:
    const[0] -> #3 class("Point")
    const[3] -> #8 "_init"
    const[4] -> #9 bigint(3)
    const[5] -> #10 bigint(4)
    const[6] -> #12 builtin("stdout.write")
    const[7] -> #14 builtin("str.from_int")
    const[8] -> #15 "sum"
    const[9] -> #16 "\x0a"
  code:
    0: JO_NEW_OBJECT 0     ; 创建一个 Point 实例
    1: JO_DUP 0
    2: JO_LOAD_CONST 1     ; 字段 x 的初始值 0
    3: JO_SET_FIELD 0      ; 写入字段 x
    4: JO_DUP 0
    5: JO_LOAD_CONST 2     ; 字段 y 的初始值 0
    6: JO_SET_FIELD 1      ; 写入字段 y
    7: JO_DUP 0
    8: JO_LOAD_METHOD 3    ; 取出方法 _init
    9: JO_LOAD_CONST 4     ; 实参 3
   10: JO_LOAD_CONST 5     ; 实参 4
   11: JO_CALL 2           ; 调用 _init(3, 4)
   12: JO_POP 0
   13: JO_STORE_LOCAL 0    ; 保存到变量 p
```

这段指令清楚地显示了 `Point.new(3, 4)` 的完整过程：

1. **创建对象**（`JO_NEW_OBJECT`）。
2. **初始化每个字段**（`JO_SET_FIELD`）。这就是为什么字段必须写初始值。
3. **调用构造器**（`JO_CALL`）。

### print 做了什么

`main` 的后半部分是 `print(p.sum())`：

```text
   14: JO_LOAD_CONST 6     ; 内建函数 stdout.write
   15: JO_LOAD_CONST 7     ; 内建函数 str.from_int
   16: JO_LOAD_LOCAL 0     ; 变量 p
   17: JO_LOAD_METHOD 8    ; 取出方法 sum
   18: JO_CALL 0           ; 调用 p.sum()
   19: JO_CALL 1           ; 调用 str.from_int(结果)
   20: JO_LOAD_CONST 9     ; 换行符
   21: JO_STR_CONCAT 0     ; 拼接
   22: JO_CALL 1           ; 调用 stdout.write(...)
```

`print` 并不是一条指令。编译器把它展开成了三步：

1. 用 `str.from_int` 把整数转换成字符串。
2. 用 `JO_STR_CONCAT` 在末尾接上换行符。
3. 用 `stdout.write` 输出。

:::note 为什么 print 不能输出 float 与容器
`print` 的展开需要为每种类型找到对应的转换函数。目前只有 `String`、`int` 与 `bool` 有转换函数，所以其他类型无法直接 `print`。
:::

## 运行

镜像生成后，就可以交给虚拟机执行：

```powershell
.\build\Release\jadeer-vm.exe .\point.jbc
```

```text
7
```

## 各阶段的命令速查

| 想看什么 | 命令 |
|---|---|
| 词法统计 | `--parse` |
| 语义诊断 | `--sema` |
| 完整语法树 | `--dump` |
| 可交互的语法树页面 | `--dump-view out.html`（成功时输出 `AST view written: …`） |
| 中间表示 | `--hir` |
| 生成镜像 | `--emit-jbc out.jbc` |
| 结构化诊断 | `--diagnostics-json diag.json`（与 `--emit-jbc` 组合；schemaVersion 1） |
| 镜像概要 | `jadeer-jbc info out.jbc` |
| 函数反汇编 | `jadeer-jbc dump out.jbc` |

:::tip 分步排查
程序的结果不符合预期时，按顺序检查：先用 `--sema` 确认类型正确，再用 `--hir` 确认编译器理解的逻辑，最后用 `jadeer-jbc dump` 确认生成的指令。
:::

## 延伸阅读

- [自举编译器](/docs/selfhost-compiler/)：编译器如何编译它自己。
- [原生运行时](/docs/native-runtime/)：这些指令如何被执行。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的完整参考。

## 泛型与抽象类型在编译器中的处理（2026-12-22 批次）

- **Parser/AST**：类型参数列表与上界、类型应用（`Box[int]`）、泛型类头子句（`uses`/`implements`）、`abstract class` 的无体方法、块式 `trait`、接口的 `extends` 与成员、显式实现 `func I.m` 都进入 AST（`compiler/src/ast/`）。
- **Sema**：类型参数作用域/重名/上界循环、类型应用/实参数量/上界/不变量、不推断的显式实参、上界视图、继承与重写替换；abstract 具体化检查、trait 成员复制/冲突/视图、interface 闭包/满足性/显式实现；诊断 26 个新码（`docs/JADEER_GENERICS_ABSTRACT_CONTRACT.md` §7）。
- **HIR/lowering**：类型实参擦除后写入 HIR；trait 复制成员成为使用类成员；接口方法/属性访问带槽信息；显式实现不在公开方法表。
- **Emitter**：填充既有 class record 的 `flags`(abstract/interface)/`traits`/`interfaces` 字段与增强的方法表（接口槽 + 属性访问器合成）；**不新增 opcode/格式**；旧程序字节码不变。
- **探针语料**：`docs/probes/generics_abstract/`（277 条 oracle 实测）；**回归 fixtures**：`gen_t2_*`、`gen_t3_*`、`oop_*`。详见[泛型与抽象类型](/docs/generics-abstractions/)。
