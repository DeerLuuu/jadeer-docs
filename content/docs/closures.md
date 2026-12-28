---
title: 函数值、lambda 与闭包
description: 用 Callable 把函数当作值传递，用 lambda 写匿名函数，用闭包捕获局部变量：语法、动态调用、捕获语义与当前边界。
section: 语言指南
order: 12
updated: 2026-12-27
---

`Callable` 是可以被当作值存放和传递的函数句柄。Jadeer 的函数值来自具名函数、静态方法、绑定实例方法，也可以来自 **lambda 字面量**——一个没有名字、可以捕获外层局部变量的匿名函数。调用一个静态类型为 `Callable` 的值叫**动态调用**：结果类型是 `any`，参数在编译期不检查类型，运行期检查个数。

## 把函数当作值

```jadeer title="functions_as_values.jde"
func double(x: int) -> int:
    return x * 2

func apply(f: Callable, x: int) -> int:
    return f(x) as int

func main() -> void:
    var f: Callable = double
    print(f(3))
    print(apply(f, 4))
    var arr: Array[Callable] = [f]
    print(arr[0](5))
    print(f)
```

```text
6
8
10
<function double>
```

`Callable` 是一个**不透明类型**：没有类型参数、不携带签名、没有成员方法。它可以出现在变量、参数、返回类型、字段、`static var`、模块 `var`、`Array[Callable]` / `Tuple[...]` / `Dictionary[K, Callable]` 元素、泛型实参（`Box[Callable]`）、上界（`[T: Callable]`）和可空 `Callable?` 里。

### 函数值的来源

| 来源 | 写法 | `print` |
|---|---|---|
| 模块 / 导入的函数 | `double`、`from lib import add` 后的 `add`、`lib.add` | `<function add>` |
| 静态方法 | `C.helper`、`Sub.helper`、类内裸静态名 | `<static method 声明类.helper>` |
| 实例方法（绑定） | `p.hit`、`self.hit`、实例方法内的裸 `hit` | `<bound method 声明类.hit>` |
| trait 复制方法 | 经使用类实例 `c.greet` | `<bound method 使用类.greet>` |
| 泛型函数 / 泛型类方法 | `ident`、`b.get` | 按上面规则 |

```jadeer title="player_methods.jde"
class Player:
    var hp: int = 10
    func hit(n: int) -> int:
        self.hp = self.hp - n
        return self.hp
    static func make() -> String:
        return "ok"

func main() -> void:
    var p: Player = Player.new()
    var h: Callable = p.hit
    print(h(2), p.hp)
    var s: Callable = Player.make
    print(s())
    print(h)
```

```text
8 8
ok
<bound method Player.hit>
```

`print` 显示的类名是**声明该方法的类**：继承来的方法打印父类名，trait 复制的方法打印使用类名；静态方法也是同理（经子类名取得继承的静态方法时，仍显示声明它的类）。

**方法引用是静态解析 + 绑定接收者**：绑定哪一个方法由接收者的**静态类型**决定，不做运行期虚分派；而直接调用 `b.m()` 仍然按对象实际类型动态分派。

```jadeer title="static_resolution.jde"
class Base:
    func m() -> int:
        return 1

class Sub:
    extends Base
    func m() -> int:
        return 2

func main() -> void:
    var b: Base = Sub.new()
    var f: Callable = b.m
    print(f())
    print(b.m())
```

```text
1
2
```

以下不能作为 `Callable` 目标（编译期拒绝）：`C.new` / `_init` 等构造器、内建函数或方法、抽象方法、接口类型接收者的方法、显式接口实现、`T.m`（trait 名限定）、把 `super.m` 当作值、经类名取实例方法、经实例取静态成员、静态上下文里的裸实例方法。对应诊断码见文末“常见诊断”。

## 动态调用

静态类型为 `Callable` 的调用是动态调用：

- 结果静态类型是 `any`；实参在编译期不做类型检查；
- **全部实参先按源码顺序求值**，然后检查实参个数；个数与目标声明的参数个数不一致时，抛**可捕获**的 `TypeError`（不进入目标函数体，没有部分副作用）；
- 绑定方法 / 闭包的实参个数只数声明的参数（接收者和捕获变量不算参数）。

```jadeer title="dynamic_call.jde"
func one(a: int) -> int:
    return a

func main() -> void:
    var f: Callable = one
    try:
        var r: any = f(1, 2)
        print(r)
    except TypeError:
        print("too many arguments")
    print(f(3))
```

```text
too many arguments
3
```

当前版本的调用限制：

- 动态调用只接受**纯位置实参**。关键字实参、`*expr`、`**expr` 在编译期报 `UnknownKeywordArgument` / `InvalidSpreadArgument`；显式 `out x` 报 `InvalidOutArgument`。
- Callable 引用的目标必须只有**普通必填位置参数**。带默认值、`*args`、`**kwargs` 或 `out` 形参的函数/方法在引用点报 `UnsupportedCallableSignature`。
- 运行期**只检查实参个数**，不复查实参类型。类型不符时，目标函数会按声明的形参类型继续使用这个值，可能得到错误结果，也可能直接以虚拟机运行期错误（如 `jadeer-vm: runtime error bad-tag`，退出码 5）结束，`except` 接不住。不要依赖这种调用。
- 参数个数不符时抛出的 `TypeError` 的消息文本不保证稳定；只需要 `except TypeError` 捕获。个数检查在进入目标函数体之前、实参求值之后完成。

## lambda 字面量

lambda 是一个没有名字的函数表达式，静态类型恒为 `Callable`：

```jadeer title="lambda_forms.jde"
func main() -> void:
    var inc: Callable = func(x: int) -> int: x + 1          # 表达式体（同一行）
    var add: Callable = func(x: int, y: int) -> int:        # 块体（冒号后换行+缩进）
        var t: int = x + y
        return t
    print(inc(4), add(2, 3))
    print((func(a: int, b: int) -> int: a * b)(6, 7))
    var show: Callable = func(x: int) -> void: print(x)
    show(9)
```

```text
5 5
42
9
```

规则：

- 文法：`func ( [name: Type, ...] ) -> Type : body`。`body` 可以是 `:` 同一行上的**单个表达式**（等价于 `return expr`；`void` 目标要求表达式是 `void` 类型），也可以是 `:` 后换行缩进的 **block suite**。
- 块体 lambda 只能写在未处于未闭合括号内的位置；例如不能直接把它写成调用的实参（`apply(func(x: int) -> int:` 后换行块体会报解析错误 `UnexpectedToken`）。表达式体不受这个限制，还可以用括号跨行：`func(x: int) -> int: (` 换行 `x + 1` 换行 `)` 是合法的。
- 返回类型、参数类型**必填**；参数只能是普通的必填位置参数：没有默认值，没有 `*args`/`**kwargs`，没有 `out`，没有类型参数，没有 `async`；lambda 体里也不能写 `await`（`InvalidAwaitPlacement`），需要异步时写一个具名的协程函数再取它的函数值。
- `lambda` **不是**关键字，仍然可以作变量名。命名嵌套函数声明依然不支持。
- lambda 的体按普通函数体检查：返回值/缺失返回、`break`/`continue` 不能越过 lambda 边界（`BreakOutsideLoop` / `ContinueOutsideLoop`）、`return` 只从 lambda 返回。
- `const` 初始化器、默认参数表达式里不能出现 lambda（`NotConstantExpression`）。

## 捕获：按引用共享 cell

lambda 可以引用外层的局部变量、参数或 `self`——这就是**捕获**：

```jadeer title="counter.jde"
func make_counter(start: int) -> Callable:
    var n: int = start
    return func() -> int:
        n = n + 1
        return n

func main() -> void:
    var c: Callable = make_counter(10)
    print(c(), c(), c())
```

```text
11 12 13
```

- **按引用共享 cell，晚绑定**：被捕获的变量存放在共享格子（cell）里；外层函数和所有捕获它的 lambda 读写同一个格子。lambda 里的写对外层可见，外层之后的赋值 lambda 在下次调用时能看到。
- **新建绑定时得到新 cell**：进入函数时创建的参数与 `self`、每次执行 `var` 语句、`for` 循环变量每轮、`match` 绑定、`with ... as` 别名、`except ... as` 绑定都会得到新的 cell。普通的赋值、复合赋值和 `out` 写回修改的是原来的 cell，不会换一个新的。
- **`for` 循环变量每轮是一个新的 cell**——循环里创建的每个闭包看到各自那一轮的值：

```jadeer title="loop_cells.jde"
func main() -> void:
    var fs: Array[Callable] = []
    for i in range(3):
        fs.append(func() -> int: i)
    for f in fs:
        print(f())
```

```text
0
1
2
```

- 可捕获：局部 `var`、参数、`self`（隐式）、外层 lambda 的捕获（嵌套 / 传递捕获）、`for` 变量、`with ... as` 别名（只读）、`match` 绑定（只读）。
- **不可捕获 `out` 形参**（`CaptureOutParameter`）。
- 被捕获的变量必须在 lambda 字面量的**求值点确定赋值**（否则 `CaptureNotInitialized`）。
- 模块 `var` / 常量、类 `static var` / 常量不叫捕获：它们在调用时按全局/静态读取。
- lambda 参数可以遮蔽外层局部/参数（新函数作用域）；内层块也可以照常遮蔽。
- 闭包可以逃逸：作为返回值、存进数组/字典/字段，活得比创建它的栈帧更久。当前 native VM 默认自动回收不可达的闭包、cell 及它们构成的环（回收时机由运行时决定），见[原生运行时](/docs/native-runtime/#垃圾回收)。

### 嵌套与递归

```jadeer title="nested_recursion.jde"
func main() -> void:
    var x: int = 10
    var outer: Callable = func(y: int) -> Callable:
        return func(z: int) -> int: x + y + z
    var inner: Callable = outer(5) as Callable
    print(inner(1))

    var fact: Callable? = null
    fact = func(n: int) -> int:
        if n <= 1:
            return 1
        var f: Callable = fact as Callable
        return n * (f(n - 1) as int)
    print((fact as Callable)(5))
```

```text
16
120
```

lambda 没有名字，不能直接自递归；递归通过已声明的外层可空变量（被 cell 捕获）实现。

### self 与 super

在实例方法里写的 lambda（以及其中嵌套的 lambda）可以访问 `self`、`self.field` 和 `super.m(...)`——`self` 是隐式捕获的外层接收者，`super` 的目标是外层方法所属类的基类：

```jadeer title="self_capture.jde"
class Counter:
    var n: int = 0
    func make() -> Callable:
        return func() -> int:
            self.n = self.n + 1
            return self.n

func main() -> void:
    var c: Counter = Counter.new()
    var f: Callable = c.make()
    print(f(), f(), f(), c.n)
```

```text
1 2 3 3
```

```jadeer title="super_capture.jde"
class Base:
    func name() -> String:
        return "base"

class Sub:
    extends Base
    func name() -> String:
        return "sub"
    func make() -> Callable:
        return func() -> String:
            return super.name() + "!"

func main() -> void:
    var s: Sub = Sub.new()
    var f: Callable = s.make()
    print(f())
```

```text
base!
```

在模块级或静态方法里的 lambda 使用 `self` 会报 `InvalidSelfUse`。

## 相等、打印、is / as

- **`==` / `!=`** 只在两边都是 `Callable` / `Callable?` 时允许；`Callable?` 还可以与 `null` 比较。非可空的 `Callable` 与 `null` 比较会报 `InvalidOperator`。函数按身份比较；绑定方法按 `(fn, receiver 身份)` 比较（`p.m == p.m` 为 true，`p.m == q.m` 为 false）；闭包按对象身份比较——同一字面量两次求值得到两个不等的闭包。Array、Tuple、Dictionary 的相等按元素递归使用这一规则，Array 的 `in` 也使用它。
- `Callable` **不可哈希**（不能作 `Dictionary` 键或 `Set` 元素）、不能作 `bool` 条件、不能 `const`、不能 `raise`、不能作 `case Callable():` 的模式头。
- **`print`**：`<function NAME>`、`<static method 声明类.m>`、`<bound method 声明类.m>`、`<closure main$lambda$N>`（N 是该模块里 lambda 字面量的 0 起始顺序）；容器内和 `any` 里的 Callable 同样渲染。
- **`is Callable`** 对任意值合法（非 Callable 得到 false）；**`as Callable`** 的来源必须是 `any` / `Callable` / `Callable?`，失败抛可捕获 `TypeError`；**`as Callable?`** 失败得 `null`。`x is Callable?`（带 `?` 的 `is`）当前不支持，会报 `InvalidTypeTest`。

```jadeer title="callable_is_as.jde"
func double(x: int) -> int:
    return x * 2

func main() -> void:
    var f: Callable = double
    var a: any = f
    print(a is Callable)
    var g: Callable = a as Callable
    print(g(5))
    var bad: any = 1
    print(bad is Callable)
    var maybe: Callable? = bad as Callable?
    print(maybe == null)
```

```text
true
10
false
true
```

:::warning 不要把 class 的 as 失败当成 TypeError
`as Callable` 的失败抛可捕获 `TypeError`，标量转换（如 `any` 里的 `"42"` 不能 `as int`）也抛可捕获 `TypeError`；但把 `any` 里的对象 `as` 成不相关的类而失败时，当前会走宿主异常通道（`Uncaught HostRange: str.at: range`，退出码 1），不会被 `except TypeError` 捕获（可写 `except HostError` / `except HostRange` 接住）。类转换前先用 `is` 判断。
:::

可空 `Callable?` 和别的可空值一样：局部变量/参数的流收窄生效（`if f != null:` 之后可调用），字段/下标/模块变量不参与收窄；未收窄直接调用报 `NullableAccess`。

## 与其它特性的组合

- **泛型**：`Callable` 可作泛型实参（`Box[Callable]`）；泛型函数/方法可作 Callable 引用；`[T: Callable]` 上界可把 `T` 赋给 `Callable` 并动态调用。
- **abstract / trait / interface**：通过抽象类型接收者引用抽象方法（例如 `var s: Shape = Sq.new(); var f: Callable = s.area`，其中 `area` 是抽象方法）会报 `InvalidCallableTarget`；抽象类型接收者上的已实现方法可以取引用（`var s: Shape = Sq.new(); var f: Callable = s.label` 可用，打印 `<bound method Shape.label>`）；通过具体子类实例取引用时按该静态类型解析到具体实现（`var sq: Sq = Sq.new(); var g: Callable = sq.area` 可用）。trait 复制方法可经实例取引用；接口方法可以收发 `Callable`；接口类型接收者取方法引用会报 `UnknownMember`。
- **异常**：被调方（包括 lambda 体）抛出的异常穿过动态调用传播；lambda 里也可以 `try`/`raise`/`finally`。
- **`match` / `with`**：都可以出现在 lambda 里，也可以包住 lambda；`with` 别名与 `match` 绑定可被捕获（只读）；`for` 变量每轮新 cell。
- **`static` / `const` / `super` / 模块**：lambda 内可读模块变量、常量、类静态成员（调用时读取）；`static func` 可作函数值；`super.m()` 可在实例方法的 lambda 里使用。

## 当前边界

**非目标**：函数签名类型、带类型参数的 `Callable`、变型；lambda 的默认参数、`*args`/`**kwargs`、`out`、类型参数、`async`/generator；动态 Callable 调用的关键字实参、展开、默认值补全、varargs/kwargs/out 目标、运行期实参类型复查；在 `any` 上直接调用（`f(3)` 里的 `f` 必须是 `Callable`）；反射、动态代码生成、弱引用、终结器。

**当前限制**：

- 通过 `import lib` 取得的模块限定模块级 Callable 变量不能直接作被调者：`lib.cb(1)` 会以 `EmitError` 编译失败。先赋给局部变量（`var f: Callable = lib.cb; f(1)`），或用 `from lib import cb` 后调用 `cb(1)`。
- `any` 值不能直接调用：把函数先存进 `any` 再写 `f(3)` 也会以 `EmitError` 编译失败。把函数保存为 `Callable` 再调用，或先用 `as Callable` 转成 `Callable`。
- `x is Callable?` 不支持（`InvalidTypeTest`）；可空 `Callable?` 的收窄只在局部变量/参数上生效。
- 动态调用实参个数不符时抛出的 `TypeError` 消息文本不稳定，只捕获 `TypeError` 即可。
- 动态调用不复查实参类型；类型不符可能产生错误结果，或以虚拟机运行期错误结束（见“动态调用”）。
- 把 `f(...)` 的静态类型 `any` 结果直接赋给具体类型变量、或从声明具体返回类型的函数返回它，会报 `TypeMismatch`；先写 `as T`（`f(x) as int`）。
- 类 `as` 的失败不是可捕获的 `TypeError`（见上文提示）。
- 当前 native VM 默认自动回收不可达的闭包与 cell；回收时机由运行时决定，见[原生运行时](/docs/native-runtime/#垃圾回收)。

## 常见诊断

| code | 典型触发 |
|---|---|
| `UnsupportedCallableSignature` | 取引用的目标带默认参数、`*args`/`**kwargs` 或 `out` |
| `InvalidCallableTarget` | `C.new`、内建函数、抽象方法等不能作为 Callable 引用目标 |
| `InvalidTraitUse` | 用 trait 名限定方法引用（`T.m`） |
| `InvalidSuperUse` | 把 `super.m` 当作值 |
| `InstanceMemberViaClass` / `StaticViaInstance` | 经类名取实例方法 / 经实例取静态成员 |
| `InstanceMemberInStaticContext` | 静态方法里裸写实例方法名 |
| `UnknownMember` | 接口类型接收者取方法、显式接口实现、`C._init`、访问 Callable 成员 |
| `NullableAccess` | 未收窄的 `Callable?` 直接调用（包括不参与收窄的字段/下标/模块变量） |
| `CaptureNotInitialized` | lambda 求值点捕获的变量尚未确定赋值 |
| `CaptureOutParameter` | 捕获 `out` 形参 |
| `InvalidSelfUse` | 模块级或静态方法中的 lambda 使用 `self` |
| `BreakOutsideLoop` / `ContinueOutsideLoop` | lambda 里使用 `break` / `continue` |
| `NotConstantExpression` | lambda 出现在 `const` 初始化器或默认参数表达式里 |
| `InvalidTypeTest` | `x is Callable?`、对不兼容值使用 `as Callable` 等 |
| `UnhashableDictionaryKey` / `UnhashableSetElement` | Callable 作字典键 / Set 元素 |
| `InvalidOperator` | 非可空 Callable 与 `null` 比较、Callable 与整数比较或参与算术 |
| `ConditionMustBeBool` | 直接拿 Callable 当条件 |
| `InvalidRaiseOperand` | `raise` 一个 Callable |
| `InvalidClassPatternType` | `case Callable():` |
| `TypeMismatch` | `f(...)` 的 `any` 结果没有 `as T` 就赋给具体类型 |
| `EmitError` | `import lib` 后直接调用 `lib.cb(1)`（当前编译器限制） |

## 与 signal 的配合

signal 的处理器可以直接写函数、静态方法、绑定实例方法、lambda 或 `Callable` 变量。静态可解析的函数/方法引用在 `connect` / `disconnect` / `is_connected` 处按 signal 的形参逐个检查类型（不符报 `SignalHandlerMismatch`）；lambda 与 `Callable` 变量的静态类型都是 `Callable`，属于不透明处理器，连接时不检查签名，`emit` 时只检查参数个数，不符抛可捕获的 `TypeError`。绑定方法的接收者在求值 handler 表达式时确定；闭包捕获按引用共享 cell，处理器由连接表保持存活。完整规则见 [signal 信号](/docs/signal/)。

## 下一步

- [类与继承](/docs/classes/)：方法引用背后的实例、静态方法与继承。
- [异常处理](/docs/exceptions/)：让异常穿过动态调用传播。
- [signal 信号](/docs/signal/)：把 Callable 连接到对象事件上。
- [泛型与抽象类型](/docs/generics-abstractions/)：把 Callable 用作泛型实参与上界。
- [教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)：用闭包与 `Callable` 完成词频过滤器。
