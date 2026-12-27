---
title: 编译器内部
description: 跟随一个真实程序走完编译的每个阶段，看源码如何一步步变成字节码。
section: 工程与参考
order: 2
updated: 2026-12-27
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

它定义了一个有两个字段的类，然后在 `main` 中创建实例并输出两个字段之和。把代码保存为当前目录下的 `point.jde`，运行结果是 `7`。

下面的命令通过原生虚拟机运行自举编译器镜像。先加载一组共用的变量：

```powershell
$vm = '.\build\Release\jadeer-vm.exe'
$stage1 = '.\build\selfhost\stage1.jbc'
$compiler = @(
    '--entry', 'main',
    '--max-steps', 'unlimited',
    '--max-depth', 'unlimited',
    '--max-stack-slots', 'unlimited',
    '--'
)
```

:::warning 这是编译器的查看选项
`--parse`、`--dump`、`--sema`、`--hir`、`--emit-jbc` 等是自举编译器（`compiler/src`）的选项，不是统一 `jadeer` 命令的子命令。它们必须经 `jadeer-vm` 运行 `stage1.jbc` 时写在 `--` 之后。编译器本身的步数与栈需求远超虚拟机的默认限制，所以这里始终带上三个 `unlimited`；普通的小程序通常不需要。
:::

## 阶段一：词法分析

编译器先把源码切分成一个个**记号**。关键字、标识符、数字、字符串、运算符各自成为一个记号；换行与缩进会生成 `Newline`、`Indent`、`Dedent` 记号，空白用来划分记号的边界。

运行 `--parse`，同时打印词法统计和语法分析摘要：

```powershell
& $vm $stage1 @compiler .\point.jde --parse
```

```text
file: .\point.jde
chars: 264 tokens: 102 errors: 0
comments: 0
AST: imports 0 decls 2 parse_errors 0
```

- `tokens: 102` 表示切分出了 102 个记号。
- `decls 2` 表示识别出两个顶层声明：类 `Point` 与函数 `main`。

字符串里的 `\x`、`\u`、`\U` 转义需要查 Unicode 标量表。词法器在第一次遇到这类转义时惰性读取 `compiler/src/lexer/unicode_scalars.txt`。

:::note Unicode 标量表的回退
`jadeer-vm` 把 `compiler/src/lexer/unicode_scalars.txt` 当作一个只读虚拟资源：真实文件不存在时，它按 Unicode 标量范围合成内容并作为普通 `String` 返回；真实文件存在时优先读取真实文件。因此直接运行 `stage1.jbc` 或使用统一 `jadeer` 都不要求源码树存在。回退只作用于这条精确路径上的 `std.fs.read_text`，其它缺失路径和 I/O 错误不受影响。
:::

## 阶段二：语法分析

编译器按照语法规则，把记号组织成一棵**语法树**。树的每个节点对应源码中的一个结构：类声明、字段、方法、语句、表达式。

用 `--dump` 可以看到完整的语法树文本。下面是 `main` 函数对应的部分：

```powershell
& $vm $stage1 @compiler .\point.jde --dump
```

```text
  FuncDecl(name=Ident("main"), static=false, async=false, params=0, type_params=0)
    ret_ty:
      NamedType(void)
    Block(stmts=2)
      VarStmt
        VarDecl(name=Ident("p"), static=false)
          ty:
            NamedType(Point)
          init:
            CallExpr(args=2)
              callee:
                MemberExpr(member=Ident("new"))
                  object:
                    NameExpr(name=Ident("Point"))
              CallArg(positional)
                IntLiteralExpr(radix=Decimal, digits="3", raw="3")
              CallArg(positional)
                IntLiteralExpr(radix=Decimal, digits="4", raw="4")
      ExprStmt
        CallExpr(args=1)
          callee:
            NameExpr(name=Ident("print"))
          CallArg(positional)
            CallExpr(args=0)
              callee:
                MemberExpr(member=Ident("sum"))
                  object:
                    NameExpr(name=Ident("p"))
```

（节选：上面只保留 `main` 对应的树，省略了前面 `Point` 类的部分。）

可以看出，`Point.new(3, 4)` 在语法树里是一个“调用表达式”，被调用的东西是 `Point` 的成员 `new`。语法分析只关心**结构是否合法**，还不管 `Point` 是否存在、`3` 的类型对不对。如果源码有词法或语法错误，编译器会报告出来，并跳过后续的语义分析、HIR 与发射阶段。

## 阶段三：语义分析

编译器检查程序**是否有意义**：名字是否已定义、类型是否匹配、函数调用的参数个数与类型是否正确、非 `void` 函数的路径是否都有返回值、局部变量读取前是否已经赋值。

用 `--sema` 可以看到这一阶段的结果：

```powershell
& $vm $stage1 @compiler .\point.jde --sema
```

```text
SEMA: diagnostics 0
```

（这里只列 `SEMA` 部分；实际输出还会先打印文件、字符数、记号和注释数。）

把示例中的 `Point.new(3, 4)` 改成 `Point.new("三", 4)` 再运行，就能看到语义分析的作用：

```text
SEMA: diagnostics 1
  SEMA ERROR: CallArgumentType argument 1 has type String but the parameter expects int 13 30
```

最后两个数字是诊断的起始行与列。`jadeer check --json` 对同一份源码会给出 `code: "CallArgumentType"`，并以退出码 4 结束；诊断码的完整说明见[工具与诊断](/docs/cli-diagnostics/)。

语义分析负责发现问题；`--hir` 和 `--emit-jbc` 在运行 Sema 检查之后，会由 lowering 重新遍历语法树，建立局部槽位、字段槽位与 HIR 类型信息。走 `--emit-jbc` 路径时，只要 Sema 报告了诊断，编译器就不会写出镜像。

## 阶段四：中间表示

编译器把语法树转换成**中间表示**（HIR）。HIR 已经完成名字解析、类型确定与槽位分配，发射器可以直接按节点生成指令。它仍按函数、语句块和表达式组织，但比语法树少了纯语法细节。

用 `--hir` 可以查看：

```powershell
& $vm $stage1 @compiler .\point.jde --hir
```

```text
HIR: functions 3 globals 0 classes 1 enums 0 main_index 2
HirProgram(functions=3, globals=0, classes=1, enums=0, main_index=2, uses_exceptions=false)
Class[0](name="Point", base="", base_index=-1, own_field_base=0, total_fields=2, fields=2, methods=2, is_exception_class=false, line=1, offset=0)
  Field(name="x", slot=0, type="int", static=false, const=false)
    init:
      IntLiteral(radix=Decimal, digits="0")
  Field(name="y", slot=1, type="int", static=false, const=false)
    init:
      IntLiteral(radix=Decimal, digits="0")
  Method(name="_init", function_index=0, arity=3, declared_params=2, self_index=0, self_type="Point", static=false, unsupported="")
  Method(name="sum", function_index=1, arity=1, declared_params=0, self_index=0, self_type="Point", static=false, unsupported="")
```

（节选：后面还有 `Function[0]`、`Function[1]`、`Function[2]` 的完整 HIR 树，这里省略。）

从 `Field(name="x", slot=0, ...)` 可以看到，每个字段已经分配了一个固定的编号 `slot`。`Point` 有两个字段，所以 `total_fields=2`。三个函数按 `Point._init`、`Point.sum`、`main` 的顺序编号为 0、1、2。实例方法的 `arity` 把 `self` 算作第 0 个局部槽：`_init` 的 `arity=3`，而源码声明的形参个数是 `declared_params=2`。

:::tip 字段布局
字段的编号从基类继承下来的字段排在前面，子类自己的字段排在后面；`own_field_base` 标出子类自有字段的起始槽位。这个布局决定了对象在内存中的样子。
:::

## 阶段五：模块链接

只有项目模式（给编译器传入 `--sema-root <dir>`）才执行这一步。`ProjectSema` 按依赖在前的顺序加载导入图，每个模块分别 lowering 成一个 `HirProgram`；随后 `compiler/src/hir/link.jde` 的 `link_project` 把这些模块合并成一个 `HirProgram`，把函数、类、枚举与全局变量的下标重定位到合并后的数组，并保留确定的模块顺序。

合并完成后，字节码发射器只看到一个完整的程序，输出一个 `.jbc`。项目模式下 `--hir` 会打印 `HIR PROJECT` 与每个模块的 `HIR MODULE`；`--emit-jbc` 的成功行还会带上 `modules` 数。

单文件模式不调用 `link_project`：编译器直接对入口模块的语法树做 lowering，再把得到的 HIR 交给发射器。跨模块链接过程见[项目结构](/docs/project-structure/)。

## 阶段六：字节码发射

最后，编译器把中间表示翻译成虚拟机指令，并把所有函数、类与常量打包进一个 `.jbc` 镜像。

```powershell
& $vm $stage1 @compiler .\point.jde --emit-jbc .\point.jbc
```

```text
JBC: wrote .\point.jbc bytes 660 functions 3 classes 1
```

实际运行时，这一行前面还会打印文件、字符数、记号数、注释数与 `SEMA: diagnostics 0`。

### 镜像里有什么

用 `jadeer-jbc info` 查看概要：

```powershell
.\build\Release\jadeer-jbc.exe info .\point.jbc
```

```text
image: .\point.jbc
size: 660 bytes
format: JADEERBC v3
flags: checksum
checksum: present
pool: 22 records
root: #21 module "main"
module: "main" functions=3 globals=0
counts: null=0 bool=0 float=0 bigint=4 string=11 array=0 tuple=0 dict=0 set=0 class=1 throwable=0 object=0 fn=3 builtin=2 hostclass=0
functions:
  #0 "Point._init" arity=3 locals=5 consts=0 code=11 ex=0 flags=-
  #1 "Point.sum" arity=1 locals=1 consts=0 code=7 ex=0 flags=-
  #2 "main" arity=0 locals=1 consts=10 code=23 ex=0 flags=-
classes:
  #3 "Point" base=none fields=2+0=2 methods=2 statics=0 traits=0 interfaces=0 flags=-
globals:
```

- `functions=3`：`Point._init`、`Point.sum` 与 `main`。
- `class=1`：`Point`。
- `builtin=2`：这段程序用到了两个宿主内建函数：`stdout.write` 与 `str.from_int`。
- `string=11`：用到的名称与文本，如 `"Point"`、`"sum"`、`"\x0a"`。
- `root: #21 module "main"`：模块记录位于常量池的 21 号位置。

镜像格式与各字段的完整说明见[原生运行时](/docs/native-runtime/#jbc-文件格式)。

### 指令长什么样

用 `jadeer-jbc dump` 可以看到每个函数的反汇编。下面是 `main`：

```powershell
.\build\Release\jadeer-jbc.exe dump .\point.jbc
```

```text
  fn #2 "main" arity=0 locals=1 consts=10 code=23 ex=0 flags=-
    consts:
      const[0] -> #3 class("Point")
      const[1] -> #6 bigint(0)
      const[2] -> #7 bigint(0)
      const[3] -> #8 "_init"
      const[4] -> #9 bigint(3)
      const[5] -> #10 bigint(4)
      const[6] -> #12 builtin("stdout.write")
      const[7] -> #14 builtin("str.from_int")
      const[8] -> #15 "sum"
      const[9] -> #16 "\x0a"
    code:
      0: JO_NEW_OBJECT 0 ; #3 class("Point")
      1: JO_DUP 0
      2: JO_LOAD_CONST 1 ; #6 bigint(0)
      3: JO_SET_FIELD 0 ; field[0]
      4: JO_DUP 0
      5: JO_LOAD_CONST 2 ; #7 bigint(0)
      6: JO_SET_FIELD 1 ; field[1]
      7: JO_DUP 0
      8: JO_LOAD_CONST 4 ; #9 bigint(3)
      9: JO_LOAD_CONST 5 ; #10 bigint(4)
      10: JO_CALL_METHOD 131075 ; argc=2 name=#8 "_init"
      11: JO_POP 0
      12: JO_STORE_LOCAL 0 ; local0
      13: JO_LOAD_CONST 6 ; #12 builtin("stdout.write")
      14: JO_LOAD_CONST 7 ; #14 builtin("str.from_int")
      15: JO_LOAD_LOCAL 0 ; local0
      16: JO_CALL_METHOD 8 ; argc=0 name=#15 "sum"
      17: JO_CALL 1 ; argc=1
      18: JO_LOAD_CONST 9 ; #16 "\x0a"
      19: JO_STR_CONCAT 0
      20: JO_CALL 1 ; argc=1
      21: JO_POP 0
      22: JO_RET 0
    lines: none
    ex: none
```

（节选：只保留 `main` 函数这一块。）

这段指令清楚地显示了 `Point.new(3, 4)` 的完整过程：

1. **创建对象**（`JO_NEW_OBJECT`）。
2. **写入字段默认值**（`JO_LOAD_CONST` + `JO_SET_FIELD`）。字段的初始值由编译器生成代码直接写入，所以字段声明必须带初始值。
3. **调用构造器**（`JO_CALL_METHOD`）。这条指令一次完成“按名字查方法”和“调用”：操作数的高位是显式实参个数（这里是 2），低位是方法名在常量池里的下标（`#8 "_init"`）。调用约定把接收者 `self` 放在参数之前。
4. **保存实例**（`JO_STORE_LOCAL 0`）到局部变量 `p`。

### print 做了什么

`main` 的后半部分是 `print(p.sum())`：

```text
      13: JO_LOAD_CONST 6 ; #12 builtin("stdout.write")
      14: JO_LOAD_CONST 7 ; #14 builtin("str.from_int")
      15: JO_LOAD_LOCAL 0 ; local0
      16: JO_CALL_METHOD 8 ; argc=0 name=#15 "sum"
      17: JO_CALL 1 ; argc=1
      18: JO_LOAD_CONST 9 ; #16 "\x0a"
      19: JO_STR_CONCAT 0
      20: JO_CALL 1 ; argc=1
```

`print` 不是一条指令。对 `p.sum()` 这种静态类型为 `int` 的实参，编译器把它展开成三步：用 `str.from_int` 把整数转换成字符串、用 `JO_STR_CONCAT` 在末尾接上换行符、用 `stdout.write` 输出。

当前的 `print` 比这条简单路径支持得更广：

- `String` 原样输出；`int` 用 `str.from_int`，`bool` 用 `str.from_bool`，`null` 用字符串 `"null"`。`String?`、`int?`、`bool?` 先判空，再按内层类型转换或输出 `"null"`。
- `float`、`Range`、`Callable`、`any`、异常值，以及 `Array`/`Tuple`/`Dictionary`/`Set` 及其可空、嵌套形式，走宿主的 `print.render`。
- 所有实参都是编译期字面量时，整行文本会在编译期折叠成一个字符串常量，直接交给 `stdout.write`。
- 多个实参按源码顺序用一个空格连接，最后追加换行。

:::note 仍然不能直接 print 的类型
枚举值与普通类实例没有进入动态 `print` 的静态允许集合，编译器会以 `EmitError` 拒绝。异常值可以打印（显示为 `ValueError: boom` 这样的形式）。完整规则见[标准库](/docs/stdlib/)与[路线图与限制](/docs/roadmap/#输出转换与内建)。
:::

## 语言特性在编译器中的落点

前面的六个阶段是主干。较新的语言特性会落在这些阶段中的不同位置，下面只记录当前实现的结构性事实。

### 泛型与抽象类型

- **Parser/AST**：类型参数列表与上界、类型应用（如 `Box[int]`）、`abstract class` 的无体方法、块式 `trait`、`interface` 的成员，以及显式实现，都会进入 AST。
- **Sema**：检查类型参数的作用域与上界、类型应用的实参数量、继承与重写替换；对 `abstract`、`trait` 与 `interface` 做具体化、成员冲突与满足性检查。详见[泛型与抽象类型](/docs/generics-abstractions/)。
- **HIR/lowering**：类型实参在 lowering 时擦除；trait 成员会复制进使用它的类；接口方法与属性访问带着槽位信息进入 HIR。运行期类不携带类型实参。
- **Emitter**：类记录中的 `flags`、`traits`、`interfaces` 字段以及方法表承载这些信息；不为此新增 opcode 或 `.jbc` 记录类型。运行期表示见[原生运行时](/docs/native-runtime/#泛型trait-与接口的运行期表示)。

### lambda、函数值与闭包

- **Parser/AST**：`func (参数) -> 返回类型:` 形式的 lambda 是表达式节点；函数体可以是单行表达式或缩进代码块。编译器为每个 lambda 合成一个名字，如 `<module>$lambda$0`。
- **Sema**：`Callable` 是不透明的函数值类型；函数引用、静态方法引用与绑定方法引用在编译期解析目标。`Callable` 动态调用目前只接受纯位置实参，目标只支持普通必填位置形参；捕获分析检查被捕获变量的确定赋值。`any` 上的函数/方法调用不可用：即使只传位置实参，发射阶段也会报 `EmitError`。
- **HIR/lowering**：lambda 被降成带捕获槽的合成函数；捕获的局部变量被装箱成单元素 `Array` 单元，闭包与捕获按引用共享。方法引用节点记录目标函数与接收者。
- **Emitter**：lambda 求值时用 `JO_MAKE_CLOSURE` 创建闭包，绑定方法引用用 `JO_BIND_METHOD`，动态调用先用 `JO_CALLABLE_ARITY` 查参数个数再用 `JO_CALL` 调用。`JO_IS_CALLABLE`、`JO_IS_TAG` 与 `print.render` 分别支撑运行期判断、类型检查与打印。完整规则见[函数值、lambda 与闭包](/docs/closures/)。

### 同步 signal

- **Parser/AST 与 Sema**：类、抽象类、trait 与 interface 中可以声明 `signal` 成员；Sema 解析 `emit`、`connect`、`disconnect`、`is_connected` 四种操作，并检查 handler 的静态签名、继承/实现/泛型替换与值位置使用。
- **HIR 与 Emitter**：每个操作被降为 `HirSignalOpExpr`，接收者只求值一次；发射器用已有 opcode 与 `signal.snapshot`、`signal.connect`、`signal.disconnect`、`signal.is_connected` 内联展开，不新增 opcode 或 `.jbc` 记录 tag。运行期的连接表与回收见[原生运行时](/docs/native-runtime/#signal-的运行时表示)。
- 语言层面的同步语义与边界见 [signal 信号](/docs/signal/)。

### 异步

- **Sema**：函数或方法体里出现合法的 `await`，它就被判定为协程，调用它的表达式的静态类型是 `Task[T]`（`T` 是声明的返回类型）。`await` 的位置与操作数类型在这里检查；`spawn[T](...)` 按泛型内建检查类型实参与实参。
- **HIR/lowering 与 Emitter**：每个协程被编译成两个函数。一个是与源码同名的**包装函数**，参数和返回类型与源码声明一致，它只调用内建 `async.new_task` 创建一个待处理（PENDING）的 `Task` 并返回；另一个是名字带 `$async` 后缀的**协程体**（例如 `main$async`），包含原来的函数体，`await` 在其中发射为 `JO_AWAIT`。`jadeer-jbc info` 与 `dump` 只列出包装函数，协程体不在可见的模块函数表里（上面 `async_hello.jde` 的镜像里 `module` 报 2 个函数，而常量池计数 `fn=4`）。
- `spawn[void](t)` 发射为先加载内建 `async.try_start`、压入任务、调用 `CALL 1`，再用返回的 `bool` 做一次守卫：不是 `true` 就抛出可捕获的 `TypeError`。
- 运行期错误的位置使用协程体的名字，例如 `main$async:0`。语言层面的规则见[异步：Task、await 与事件循环](/docs/async/)，事件循环的运行期结构见[原生运行时](/docs/native-runtime/#任务与事件循环)。

## 运行

镜像生成后，就可以交给虚拟机执行：

```powershell
.\build\Release\jadeer-vm.exe .\point.jbc
```

```text
7
```

## 各阶段的命令速查

在已加载本页开头 `$vm`、`$stage1`、`$compiler` 三个变量的会话里，命令末尾的选项按需替换：

| 想看什么 | 命令 |
|---|---|
| 词法统计与语法摘要 | `--parse` |
| 完整语法树文本 | `--dump` |
| 可交互的语法树页面 | `--dump-view .\point-view.html`（成功时输出 `AST view written: .\point-view.html`） |
| 语义诊断 | `--sema` |
| 中间表示 | `--hir` |
| 生成镜像 | `--emit-jbc .\point.jbc` |
| 结构化诊断 | `--emit-jbc .\point.jbc --diagnostics-json .\point-diag.json`（必须与 `--emit-jbc` 组合；`schemaVersion` 为 1） |
| 镜像概要 | `jadeer-jbc info .\point.jbc` |
| 函数反汇编 | `jadeer-jbc dump .\point.jbc` |
| 校验镜像 | `jadeer-jbc validate .\point.jbc`（输出 `valid .\point.jbc`） |

项目模式下，在入口文件后面再加 `--sema-root <dir>`（入口文件必须位于该目录下），`--sema`、`--hir`、`--emit-jbc` 会分析或合并整个导入图。

:::tip 分步排查
程序的结果不符合预期时，按顺序检查：先用 `--sema` 确认类型正确，再用 `--hir` 确认编译器理解的逻辑，最后用 `jadeer-jbc dump` 确认生成的指令。
:::

## 下一步

- 想亲手跑一遍编译器与工具链，继续阅读[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。
- [自举编译器](/docs/selfhost-compiler/)：编译器如何编译它自己，以及怎样验证固定点。
- [原生运行时](/docs/native-runtime/)：这些指令如何被执行。
- [工具与诊断](/docs/cli-diagnostics/)：统一 `jadeer`、`jadeer-vm` 与 `jadeer-jbc` 的完整参考。
