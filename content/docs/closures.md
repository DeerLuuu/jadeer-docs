---
title: 函数值、lambda 与闭包
description: 用 Callable 把函数当作值传递，用 lambda 写匿名函数，用闭包捕获局部变量：语法、动态调用、捕获语义、v1 边界与残留限制。
section: 语言指南
order: 12
updated: 2026-12-25
---

`Callable` 是可以被当作值存放和传递的函数句柄。Jadeer 的函数值来自具名函数、静态方法、绑定实例方法，也可以来自 **lambda 字面量**——一个没有名字、可以捕获外层局部变量的匿名函数。调用一个静态类型为 `Callable` 的值叫**动态调用**：结果类型是 `any`，参数在编译期不检查类型，运行期检查个数。



## 把函数当作值

```jadeer
func double(x: int) -> int:
    return x * 2

func apply(f: Callable, x: int) -> int:
    return f(x) as int

func main() -> void:
    var f: Callable = double
    print(f(3))                 # 6（结果静态类型 any）
    print(apply(f, 4))          # 8
    var arr: Array[Callable] = [f]
    print(arr[0](5))            # 10
    print(f)                    # <function double>
```

`Callable` 是一个**不透明类型**：没有类型参数、不携带签名、没有成员方法。它可以出现在变量、参数、返回类型、字段、`static var`、模块 `var`、`Array[Callable]` / `Tuple[...]` / `Dictionary[K, Callable]` 元素、泛型实参（`Box[Callable]`）、上界（`[T: Callable]`）和可空 `Callable?` 里。

### 函数值的来源

| 来源 | 写法 | `print` |
|---|---|---|
| 模块 / 导入的函数 | `double`、`from lib import add` 后的 `add`、`lib.add` | `<function add>` |
| 静态方法 | `C.helper`、`Sub.helper`、类内裸静态名 | `<static method C.helper>` |
| 实例方法（绑定） | `p.hit`、`self.hit`、实例方法内的裸 `hit` | `<bound method Player.hit>` |
| trait 复制方法 | 经使用类实例 `c.greet` | `<bound method C.greet>` |
| 泛型函数 / 泛型类方法 | `ident`、`b.get` | 按上面规则 |

```jadeer
class Player:
    var hp: int = 10
    func hit(n: int) -> int:
        self.hp = self.hp - n
        return self.hp
    static func make() -> String:
        return "ok"

func main() -> void:
    var p: Player = Player.new()
    var h: Callable = p.hit          # 绑定接收者 p
    print(h(2), p.hp)                 # 8 8
    var s: Callable = Player.make     # 静态方法
    print(s())                        # ok
    print(h)                          # <bound method Player.hit>
```

**方法引用是静态解析 + 绑定接收者**：绑定哪一个方法由接收者的**静态类型**决定，不做运行期虚分派。

```jadeer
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
    print(f())           # 1 —— 绑定 Base.m
    print(b.m())         # 2 —— 直接调用仍虚分派
```

以下不能作为 `Callable` 目标（编译期拒绝）：`C.new` / `_init` 等构造器、内建函数或方法、抽象方法、接口类型接收者的方法、显式接口实现、`T.m`（trait 名限定）、`super.m` 作值、类名取实例方法、实例取静态成员、静态上下文里的裸实例方法。

## 动态调用

静态类型为 `Callable` 的调用是动态调用：

- 结果静态类型是 `any`；实参在编译期不做类型检查；
- **全部实参先按源码顺序求值**，然后检查实参个数；个数与目标声明的参数个数不一致时，抛**可捕获**的 `TypeError`（不进入目标函数体，没有部分副作用）；
- 绑定方法 / 闭包的实参个数只数声明的参数（接收者和捕获变量不算参数）。

```jadeer
func one(a: int) -> int:
    return a

func main() -> void:
    var f: Callable = one
    try:
        var r: any = f(1, 2)
        print(r)
    except TypeError:
        print("too many arguments")
    print(f(3))                       # 3
```

当前版本的限制：

- 动态调用只接受**纯位置实参**。关键字实参、`*expr`、`**expr` 在编译期报告诊断；显式 `out x` 报 `InvalidOutArgument`。
- Callable 引用的目标必须只有**普通必填位置参数**。带默认值、`*args`、`**kwargs` 或 `out` 形参的函数/方法在引用点报 `UnsupportedCallableSignature`。
- 运行期**只检查实参个数**，不复查实参类型（类型不符时由目标函数体自身的行为决定）。
- 绑定失败的 `TypeError` 文案不是冻结契约；`except TypeError` 一定能捕获。

## lambda 字面量

lambda 是一个没有名字的函数表达式，静态类型恒为 `Callable`：

```jadeer
func main() -> void:
    var inc: Callable = func(x: int) -> int: x + 1          # 表达式体（同一行）
    var add: Callable = func(x: int, y: int) -> int:        # 块体（冒号后换行+缩进）
        var t: int = x + y
        return t
    print(inc(4), add(2, 3))                                # 5 5
    print((func(a: int, b: int) -> int: a * b)(6, 7))       # 42（立即调用）
    var show: Callable = func(x: int) -> void: print(x)
    show(9)                                                 # 9
```

规则：

- 文法：`func ( [name: Type, ...] ) -> Type : body`。`body` 是同一逻辑行上的**单个表达式**（等价于 `return expr`；`void` 目标要求表达式是 `void` 类型），或者 `:` 后换行缩进的 **block suite**——后者只允许出现在不处于任何未闭合 `(` / `[` / `{` 内的位置。
- 返回类型、参数类型**必填**；参数只能是普通的必填位置参数：没有默认值，没有 `*args`/`**kwargs`，没有 `out`，没有类型参数，没有 `async`。
- `lambda` **不是**关键字，仍然可以作变量名。命名嵌套函数声明依然不支持。
- lambda 的体按普通函数体检查：返回值/缺失返回、`break`/`continue` 不能越过 lambda 边界、`return` 只从 lambda 返回。
- `const` 初始化器、默认参数表达式里不能出现 lambda（`NotConstantExpression`）。
- 括号内换行开头的表达式体 lambda 在 v1 被拒绝（请写在同一行，或用块体）。

## 捕获：按引用共享 cell

lambda 可以引用外层的局部变量、参数或 `self`——这就是**捕获**：

```jadeer
func make_counter(start: int) -> Callable:
    var n: int = start
    return func() -> int:
        n = n + 1
        return n

func main() -> void:
    var c: Callable = make_counter(10)
    print(c(), c(), c())        # 11 12 13
```

- **按引用共享 cell，晚绑定**：被捕获的变量存放在堆上的共享格子（cell）里；外层函数和所有捕获它的 lambda 读写同一个格子。lambda 里的写对外层可见，外层之后的赋值 lambda 在下次调用时能看到。
- **每次绑定事件一个新 cell**：每次函数调用、每次执行 `var` 语句、每次绑定时各得一个新 cell。`for` 循环变量**每轮**是一个新的 cell——所以循环里创建的每个闭包看到各自那一轮的值：

```jadeer
func main() -> void:
    var fs: Array[Callable] = []
    for i in range(3):
        fs.append(func() -> int: i)
    for f in fs:
        print(f())              # 0 1 2
```

- 可捕获：局部 `var`、参数、`self`（隐式）、外层 lambda 的捕获（嵌套 / 传递捕获）、`for` 变量、`with ... as` 别名（只读）、`match` 绑定（只读）。
- **不可捕获 `out` 形参**（`CaptureOutParameter`）。
- 被捕获的变量必须在 lambda 字面量的**求值点确定赋值**（否则 `CaptureNotInitialized`）。
- 模块 `var` / 常量、类 `static var` / 常量不叫捕获：它们在调用时按全局/静态读取。
- lambda 参数可以遮蔽外层局部/参数（新函数作用域）；内层块也可以照常遮蔽。
- 闭包可以逃逸：作为返回值、存进数组/字典/字段，活得比创建它的栈帧更久。闭包、cell 与容器之间的环由垃圾回收器（mark-sweep）处理。

### 嵌套与递归

```jadeer
func main() -> void:
    var x: int = 10
    var outer: Callable = func(y: int) -> Callable:
        return func(z: int) -> int: x + y + z
    var inner: Callable = outer(5) as Callable
    print(inner(1))             # 16

    var fact: Callable? = null
    fact = func(n: int) -> int:
        if n <= 1:
            return 1
        var f: Callable = fact as Callable
        return n * (f(n - 1) as int)
    print((fact as Callable)(5))  # 120
```

lambda 没有名字，不能直接自递归；递归通过已声明的外层可空变量（被 cell 捕获）实现。

### self 与 super

在实例方法里写的 lambda（以及其中嵌套的 lambda）可以访问 `self`、`self.field` 和 `super.m(...)`——`self` 是隐式捕获的外层接收者，`super` 的目标是外层方法所属类的基类：

```jadeer
class Counter:
    var n: int = 0
    func make() -> Callable:
        return func() -> int:
            self.n = self.n + 1
            return self.n

func main() -> void:
    var c: Counter = Counter.new()
    var f: Callable = c.make()
    print(f(), f(), f(), c.n)   # 1 2 3 3
```

在模块级或静态方法里的 lambda 使用 `self` 会报 `InvalidSelfUse`。

## 相等、打印、is / as

- **`==` / `!=`** 只在 `Callable` 与 `Callable` 之间（或与 `null`）允许。函数按身份比较；绑定方法按 `(fn, receiver 身份)` 比较（`p.m == p.m` 为 true，`p.m == q.m` 为 false）；闭包按对象身份比较——同一字面量两次求值得到两个不等的闭包。数组/元组/字典的 `==` 与 `in` 递归使用这一相等。
- `Callable` **不可哈希**（不能作 `Dictionary` 键或 `Set` 元素）、不能作 `bool` 条件、不能 `const`、不能 `raise`、不能作 `case Callable():` 的模式头。
- **`print`**：`<function NAME>`、`<static method C.m>`、`<bound method C.m>`、`<closure main$lambda$N>`（N 是该模块里 lambda 字面量的 0-based 顺序）；容器内和 `any` 里的 Callable 同样渲染。
- **`is Callable`** 对任意值合法（非 Callable 得到 false）；**`as Callable`** 的来源必须是 `any` / `Callable` / `Callable?`，失败抛可捕获 `TypeError`；**`as Callable?`** 失败得 `null`。`x is Callable?`（带 `?` 的 `is`）v1 不支持。

```jadeer
func double(x: int) -> int:
    return x * 2

func main() -> void:
    var f: Callable = double
    var a: any = f
    print(a is Callable)          # true
    var g: Callable = a as Callable
    print(g(5))                    # 10
    var bad: any = 1
    print(bad is Callable)         # false
    var maybe: Callable? = bad as Callable?
    print(maybe == null)           # true
```

可空 `Callable?` 和别的可空值一样：局部变量/参数的流收窄生效（`if f != null:` 之后可调用），字段/下标/模块变量不参与收窄；未收窄直接调用报 `NullableAccess`。

## 与其它特性的组合

- **泛型**：`Callable` 可作泛型实参（`Box[Callable]`）；泛型函数/方法可作 Callable 引用；`[T: Callable]` 上界可把 `T` 赋给 `Callable` 并动态调用。
- **abstract / trait / interface**：抽象类型接收者不能取引用（具体子类实例可以）；trait 复制方法可经实例取引用；接口方法可以收发 `Callable`；接口类型接收者取方法引用报 `UnknownMember`。
- **异常**：被调方（包括 lambda 体）抛出的异常穿过动态调用传播；lambda 里也可以 `try`/`raise`/`finally`。
- **`match` / `with`**：都可以出现在 lambda 里，也可以包住 lambda；`with` 别名与 `match` 绑定可被捕获（只读）；`for` 变量每轮新 cell。
- **`static` / `const` / `super` / 模块**：lambda 内可读模块变量、常量、类静态成员（调用时读取）；`static func` 可作函数值；`super.m()` 可在实例方法的 lambda 里使用。

## v1 边界与已知限制

- 非目标：函数签名类型、带类型参数的 `Callable`、变型；lambda 的默认参数、`*args`/`**kwargs`、`out`、类型参数、`async`/generator；动态 Callable 调用的关键字实参、展开、默认值补全、varargs/kwargs/out 目标、运行期实参类型复查；通过 `any` 调用 Callable；反射、动态代码生成、弱引用、终结器。
- 已知限制：括号内换行开头的表达式体 lambda 被拒绝；`x is Callable?` 不支持；`import lib` 的 Callable 变量直接作被调者（`lib.cb(1)`）会走 emitter 兜底——先赋给局部（`var f: Callable = lib.cb; f(1)`）或用 `from lib import cb`；动态调用实参个数不符时的 `TypeError` 文案可能与预期对调，但可捕获性与时机正确；`return f(1)` 把 `any` 返回给具体类型会报 `TypeMismatch`。
- **GC**：自 2026-12-24 自动垃圾回收批次起，native VM **默认自动回收**不可达的闭包、cell 与它们构成的环（阈值触发的精确 mark-sweep，见[原生运行时](/docs/native-runtime/#垃圾回收)）；长循环持续创建闭包时工作集不再线性增长（1M 轮闭包 churn 的峰值内存从 817 MiB 降到约 10 MiB）。注意 `for i in range(n)` 会物化为 n 元素数组，大范围循环请用 `while`。

## 与 signal 的配合（2026-12-25）

同步 signal v1 的 handler 可直接是函数、静态方法、绑定实例方法、lambda/闭包或不透明 `Callable`（`a.sig.connect(b.m)` 跨实例合法）。绑定方法的 receiver 在**求值 handler 表达式时**确定；闭包捕获按引用共享 cell，闭包/handler 被连接表强引用保活、对象不可达时表/闭包/环可回收。静态可解析 handler 的签名按 signal 参数逐位检查（`SignalHandlerMismatch`）；不透明 handler 运行期只查参数个数，不符抛可捕获 `TypeError`（不做类型复查，D-03）。详见 [signal 信号（同步 v1）](/docs/signal/)。
