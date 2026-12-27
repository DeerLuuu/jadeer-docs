---
title: signal 信号（同步 v1）
description: 在对象上声明事件，用 emit 同步发射，用 connect / disconnect / is_connected 管理 Callable 处理器：声明、语义、组合、生命周期与诊断。
section: 语言指南
order: 13
updated: 2026-12-27
---

signal 是对象上声明的**事件**：别的代码把一个 `Callable`（函数、绑定方法、lambda 或 `Callable` 变量）连接到它；对象 `emit` 这个 signal 时，所有连接的处理器按连接顺序被**同步**调用。

`signal` **不是类型，也不是值**：不能声明 signal 类型的变量，也不能把 signal 赋给变量、传参或打印。可操作的是实例上的四个成员调用：`emit`、`connect`、`disconnect`、`is_connected`。

## 声明与基本用法

```jadeer title="signal_basic.jde"
class Button:
    signal clicked()
    signal changed(x: int)

    var presses: int = 0

    func press() -> void:
        self.presses = self.presses + 1
        changed.emit(self.presses)

func on_click() -> void:
    print("click")

func on_changed(x: int) -> void:
    print("changed", x)

func main() -> void:
    var b: Button = Button.new()
    print(b.clicked.is_connected(on_click))
    b.clicked.connect(on_click)
    print(b.clicked.is_connected(on_click))
    b.changed.connect(on_changed)
    b.press()
    b.press()
    b.clicked.emit()
    b.changed.disconnect(on_changed)
    b.press()
    print(b.changed.is_connected(on_changed))
```

```text
false
true
changed 1
changed 2
click
false
```

- `signal 名称(参数)` 只能写在 **class / abstract class / trait / interface** 的成员位置。
- 参数必须**显式类型**，只允许普通必填位置参数：没有默认值，没有 `*args`/`**kwargs`，没有 `out`；没有返回类型；不能写函数体，也没有 `static`/`async` 修饰符（写成这些形式会报解析错误 `UnexpectedToken`）。
- signal 与字段、方法、`const`、枚举成员、trait 复制成员**共享成员命名空间**：同类同名、子类重声明继承的 signal、子类成员与继承 signal 同名，都会报 `DuplicateMember`。
- signal **不是类型**（`var x: s` 报 `UnknownType`）；**不是值**（赋值、传参、返回、放进容器、比较或 `print` 都会报 `InvalidSignalUse`）；`sig.foo()` 报 `UnknownMember`。
- 实例方法里可以写裸名 `changed.emit(...)`，它等价于 `self.changed.emit(...)`。

## 四个成员操作

设 `sig` 是接收者 `r` 上声明的 `signal sig(p1: T1, ..., pn: Tn)`：

| 调用 | 实参 | 返回 |
|---|---|---|
| `r.sig.emit(a1, ..., an)` | 恰好 n 个**位置**实参；第 i 个可赋给 `Ti` | `void` |
| `r.sig.connect(h)` | 单个位置实参，静态类型 `Callable`（非空；`Callable?` 先收窄） | `void` |
| `r.sig.disconnect(h)` | 同上 | `void` |
| `r.sig.is_connected(h)` | 同上 | `bool` |

- 接收者：静态类型为类、抽象类或接口的（收窄后的）实例；`self.sig`、实例方法或 trait 方法体内的裸 `sig`；`C.sig` / `C[int].sig` 这类经类名的访问报 `InstanceMemberViaClass`；未收窄的可空接收者报 `NullableAccess`；`any` 接收者访问 signal 报 `UnknownMember`，先用 `as` 或类型判断收窄到具体类型或接口。
- `emit` 没有默认值、varargs、关键字实参、`*`/`**` 展开或 `out` 实参；错误复用已有的调用诊断（`CallArgumentCount`、`CallArgumentType`、`InvalidSpreadArgument`、`UnknownKeywordArgument`、`InvalidOutArgument`）。
- 求值顺序：`emit` 先求值接收者（一次），再自左向右求值各实参（各一次），**之后才取连接快照**；`connect` / `disconnect` / `is_connected` 先求值接收者，再求值 handler 表达式（各一次）。求值过程中抛出异常时，操作不发生。
- `connect` / `disconnect` / `is_connected` 的 handler 实参必须可赋给非空 `Callable`；`int`、`any` 或未收窄的 `Callable?` 会被拒绝（`CallArgumentType` / `NullableAccess`）。

## 处理器与静态签名检查

合法的处理器：**顶层或导入的函数**、**静态方法**、**绑定实例方法**（`p.m`，可跨实例 `a.sig.connect(b.m)`）、**lambda / 闭包**、以及静态类型为 `Callable` 的**不透明**值（变量、参数、字段、调用结果等）。

```jadeer title="signal_handlers.jde"
class Meter:
    signal ticked(n: int)

    static func static_handler(n: int) -> void:
        print("static", n)

    var total: int = 0

    func bound_handler(n: int) -> void:
        self.total = self.total + n
        print("bound", n, self.total)

func top(n: int) -> void:
    print("top", n)

func main() -> void:
    var m: Meter = Meter.new()
    var factor: int = 10
    var opaque: Callable = top
    m.ticked.connect(top)
    m.ticked.connect(Meter.static_handler)
    m.ticked.connect(m.bound_handler)
    m.ticked.connect(func(n: int) -> void: print("lambda", n * factor))
    m.ticked.connect(opaque)
    m.ticked.emit(2)
    print("connected", m.ticked.is_connected(top), m.ticked.is_connected(m.bound_handler))
    m.ticked.disconnect(m.bound_handler)
    m.ticked.emit(1)
```

```text
top 2
static 2
bound 2 2
lambda 20
top 2
connected true true
top 1
static 1
lambda 10
top 1
```

- 直接写出的函数名、静态方法和绑定方法引用是**静态可解析**的。`connect`、`disconnect`、`is_connected` 三处都会检查：参数个数等于 signal 的参数个数；**逐位类型结构相同**（不是“可赋值”）；形参全是普通参数且没有 `out`；返回类型必须 `void`。任一不符报 `SignalHandlerMismatch`。
- 目标函数带默认值、`*args`、`**kwargs` 或 `out` 时，会在取引用的位置先报 `UnsupportedCallableSignature`（不会再报 `SignalHandlerMismatch`）。构造器、内建函数、抽象方法、接口类型接收者的方法等不可作 `Callable` 的目标见文末“诊断速查”。
- lambda 与类型为 `Callable` 的变量都是**不透明处理器**：编译期不检查签名。`emit` 时只检查它是一个语言层的 Callable、并检查参数个数；个数不符会抛**可捕获 `TypeError`**，并中止本次发射的剩余处理器。参数类型不会被复查；带默认值的目标也不会被补全参数。不透明处理器即使声明了非 `void` 返回类型也能连接，其返回值在 `emit` 中被丢弃。
- 绑定实例方法的 receiver 在**求值 handler 表达式时**确定：先执行 `var holder = first; c.x.connect(holder.on)` 再把 `holder` 改成 `second`，已连接的条目仍然调用 `first.on`，`is_connected(second.on)` 为 `false`。
- 处理器相等（用于 `disconnect` / `is_connected` 的匹配）：函数和静态方法按同一个函数比较；绑定方法要求函数相同**且** receiver 是同一个对象；闭包按对象身份比较；不同种类之间永不相等。

下面是一个会被编译期拦下的例子：

```jadeer
class C:
    signal ping(n: int)

func wrong(x: String) -> void:
    print(x)

func main() -> void:
    var c: C = C.new()
    c.ping.connect(wrong)
```

`jadeer check` 以退出码 4 结束，相关诊断是：

```text
error[sema:SignalHandlerMismatch]: signal handler signature does not match the signal's parameters
```

:::warning 不透明处理器不做实参类型复查
把参数类型不符的函数先存进 `Callable` 再连接，可以在 `connect` 处通过编译、在 `emit` 处通过参数个数检查；但目标函数会按自己声明的形参类型使用这个实参。实测这种错误可能让程序以虚拟机运行期错误结束（如 `jadeer-vm: runtime error bad-tag`，退出码 5，`except` 接不住）。连接前请确认 `Callable` 指向的签名，或直接写可被静态检查的函数/方法引用。
:::

## 同步发射：快照、重入、递归、异常

`emit` 的语义顺序是：求值接收者 → 自左向右求值所有实参 → 取当前连接列表的**快照**（按 `connect` 顺序，允许重复条目）→ 对快照中的每个处理器同步调用（返回值丢弃）→ 返回 `void`。

```jadeer title="signal_sync.jde"
class Notifier:
    signal ping(n: int)

func on_ping(n: int) -> void:
    print("ping", n)

func after(n: int) -> void:
    print("after", n)

func boom(n: int) -> void:
    print("boom", n)
    if n == 2:
        raise ValueError.new("halt")

func main() -> void:
    # 1. emit 中 connect：只在下一次 emit 生效
    var a: Notifier = Notifier.new()
    var late: Callable = func(n: int) -> void: print("late", n)
    var add_late: Callable = func(n: int) -> void:
        print("add", n)
        a.ping.connect(late)
    a.ping.connect(add_late)
    a.ping.emit(1)
    print("late now", a.ping.is_connected(late))
    a.ping.emit(2)
    a.ping.disconnect(add_late)
    a.ping.disconnect(late)

    # 2. handler 抛出异常：中止剩余 handler，异常向外传播
    var b: Notifier = Notifier.new()
    b.ping.connect(on_ping)
    b.ping.connect(boom)
    b.ping.connect(after)
    b.ping.emit(1)
    try:
        b.ping.emit(2)
    except ValueError as e:
        print("caught", e.message)
    b.ping.emit(3)

    # 3. 递归 emit：内层完整执行后外层继续
    var rec: Notifier = Notifier.new()
    var bounce: Callable? = null
    bounce = func(n: int) -> void:
        print("bounce", n)
        if n > 0:
            rec.ping.emit(n - 1)
    rec.ping.connect(bounce as Callable)
    rec.ping.connect(after)
    rec.ping.emit(2)

    # 4. emit 中 disconnect：本次快照仍调用，下一次不再调用
    var c: Notifier = Notifier.new()
    var remover: Callable? = null
    remover = func(n: int) -> void:
        print("remover", n)
        c.ping.disconnect(on_ping)
        print("inside", c.ping.is_connected(on_ping))
    c.ping.connect(remover as Callable)
    c.ping.connect(on_ping)
    c.ping.emit(4)
    print("after", c.ping.is_connected(on_ping))
    c.ping.emit(5)
```

```text
add 1
late now true
add 2
late 2
ping 1
boom 1
after 1
ping 2
boom 2
caught halt
ping 3
boom 3
after 3
bounce 2
bounce 1
bounce 0
after 0
after 1
after 2
remover 4
inside false
ping 4
after false
remover 5
inside false
```

- **快照**：`emit` 期间发生的 `connect` **不进本次**快照（下一次 `emit` 才生效）；`emit` 期间发生的 `disconnect` **不会阻止**本次快照中尚未调用的条目（本次仍调用），只影响之后的 `emit`。`is_connected` 反映**当前连接表**，不是快照。
- 实参求值抛异常时，本次 `emit` 不取快照、不调用任何处理器；实参求值期间发生的 `connect` 会被随后取得的快照看见（因为快照在实参之后）。
- **重复连接允许**：同一个处理器连接两次，`emit` 会按两个条目各调用一次。`disconnect` 每次只移除**最先**匹配的一个；没有匹配时静默返回。`is_connected` 只要存在任一匹配就返回 `true`。
- **异常**：任一处理器抛出异常，会立即中止本次 `emit` 剩余的处理器；异常从 `emit` 调用点向外传播，可被包围 `emit` 的 `try`/`except`/`finally` 捕获。`emit` 不捕获、也不转换异常；抛出异常前已经发生的连接表修改会保留下来。
- **重入与递归**：处理器内可以再次 `connect` / `disconnect` / `emit`（同一对象或其它 signal）。嵌套的 `emit` 会独立取自己的快照并完整执行，然后外层继续执行自己快照中的下一个条目。递归 `emit` 受虚拟机的步数与调用深度限制。
- 没有处理器时 `emit` 立即返回；不接入事件循环，没有队列、延迟或后台调度，也不会缓存或重放事件。

## trait、interface、继承、泛型与跨模块

```jadeer title="signal_oop.jde"
trait Listener:
    signal heard(x: int)

    func announce(x: int) -> void:
        heard.emit(x)

interface Watchable:
    signal ticked(n: int)

class Watch:
    uses Listener
    implements Watchable
    signal ticked(n: int)

class Box[T]:
    signal changed(x: T)

    func set(x: T) -> void:
        self.changed.emit(x)

class BaseEvent:
    signal changed(n: int)

class SubEvent:
    extends BaseEvent

func on_heard(x: int) -> void:
    print("heard", x)

func on_ticked(n: int) -> void:
    print("ticked", n)

func on_changed(x: int) -> void:
    print("changed", x)

func main() -> void:
    var w: Watch = Watch.new()
    w.heard.connect(on_heard)
    w.announce(11)

    var watchable: Watchable = w
    w.ticked.connect(on_ticked)
    watchable.ticked.emit(12)

    var b: Box[int] = Box[int].new()
    b.changed.connect(on_changed)
    b.set(13)

    var s: SubEvent = SubEvent.new()
    s.changed.connect(on_changed)
    var base: BaseEvent = s
    base.changed.emit(14)
```

```text
heard 11
ticked 12
changed 13
changed 14
```

- **trait**：signal 随 `uses` 复制到每个使用类，每使用类各有一份独立的连接；trait 方法体内的 `heard.emit(...)` 绑定到 `self` 所属使用类的 signal。两个 trait 提供同名 signal、trait signal 与继承来的 signal 同名、或使用类自己的声明与 trait signal 不兼容时报 `TraitMemberConflict`。使用类自己声明同名且参数逐位相同的 signal 时，自身声明优先（不报错）；使用类自己的字段/方法与 trait signal 同名也会冲突。
- **interface**：signal 是**实现要求**。实现类闭包（自身、继承或 trait 复制）中存在同名且参数逐位相同的 signal 即满足；缺失报 `InterfaceNotSatisfied`，参数不符报 `InterfaceImplementationMismatch`。同一个 interface 体内重复声明同名成员（signal 与 signal、signal 与方法）报 `DuplicateMember`；通过 `extends` 合并多个接口时成员同名报 `InterfaceMemberConflict`。抽象类可以暂时不满足，具体子类必须满足（否则 `InterfaceNotSatisfied`）。没有为 signal 单独提供显式实现语法。
- **继承**：子类可直接使用基类的 signal，`connect` / `emit` / `disconnect` / `is_connected` 都照常；同一个对象经基类引用、子类引用或实现的接口引用访问的是**同一张连接表**。子类不能重声明同名 signal，也不能让新成员与继承的 signal 同名。
- **interface 类型接收者**：`via.ticked.emit(...)` 按对象的实际类和信号名找到与具体类相同的那张表；两个实现类各自独立。
- **泛型**：signal 的参数类型按接收者的类型实参替换后再做静态签名检查；运行期擦除，不会为不同的类型实参生成不同的表。连接仍是按对象实例、按 signal 名分开的。
- **abstract class**：可以声明 signal，也照常被具体子类实例使用；抽象类本身不能 `.new()`。
- **跨模块**：从别的模块导入的类、trait 与 interface 照常声明和使用 signal；导入的函数、静态方法和绑定方法都可以直接作为 handler。不需要新的 export/import 语法。

## 生命周期与垃圾回收

- 每个对象实例按 signal 名分别维护自己的连接；没有全局 connections 列表。同一个对象经基类、子类或接口引用操作的是同一张表，不同对象互不影响。
- 连接对处理器是**强引用**：绑定方法的 receiver、闭包捕获的 cell 及其引用的对象，只要连接还存在且对象可达，就会被保活。例如 `a.sig.connect(b.m)` 之后只保留 `a`，`b` 仍会通过 `a` 的连接保持存活；`disconnect` 之后如果没有其它引用，`b` 可以被回收。
- 反过来，连接表不会从全局根保活它的所有者：当对象不再可达时，表、处理器以及它们与对象构成的环（例如 `a.sig.connect(a.m)`）可以一起被回收。
- 当前 native VM 默认自动回收不可达对象；**回收时机由运行时决定，不保证 `disconnect` 之后立即发生**。
- 在对象的 `_init` 中也可以 `connect` 和 `emit`，此时 `self` 已经可用；`emit` 的快照与异常规则在构造期间同样适用。

## 诊断速查

| `code` | 触发 |
|---|---|
| `SignalHandlerMismatch` | 静态可解析的处理器与 signal 的参数个数、逐位类型不符，或返回类型不是 `void` |
| `UnsupportedCallableSignature` | 静态处理器目标带默认参数、`*args`/`**kwargs` 或 `out`（取引用时先报） |
| `InvalidCallableTarget` | 静态处理器是构造器、内建函数等不能作 Callable 的目标 |
| `InvalidSignalUse` | signal 用于值位置；或四操作名没有直接调用（如 `var f = c.sig.emit`） |
| `UnknownMember` | signal 没有该操作名；接收者没有该 signal；`any` 接收者访问 signal（先收窄到具体类型/接口） |
| `InstanceMemberViaClass` | 经类名访问实例 signal（`C.sig`、`C[int].sig`） |
| `UnknownType` | 把 signal 名用作类型 |
| `NullableAccess` | 可空接收者或 `Callable?` 未收窄 |
| `CallArgumentCount` / `CallArgumentType` | `emit` 实参个数/类型不符；handler 实参不是 `Callable` 或数量不是 1 |
| `InvalidSpreadArgument` / `UnknownKeywordArgument` / `InvalidOutArgument` | `emit` 或 handler 调用使用 `*`/`**`、关键字或 `out` 实参 |
| `InvalidParameterList` | signal 形参带默认值、`out`、`*args` 或 `**kwargs` |
| `MissingType` | signal 形参缺显式类型 |
| `DuplicateMember` | 同一类或同一 interface 体内重复 signal（或 signal 与同类成员同名）；子类重声明继承的 signal，或子类成员与继承的 signal 同名 |
| `TraitMemberConflict` | trait signal 与继承来的 signal 同名；两个 trait 提供同名 signal；使用类自己的声明与 trait signal 不兼容 |
| `InterfaceMemberConflict` | interface 的继承闭包中，多个接口声明了同名成员 |
| `InterfaceNotSatisfied` | 实现类缺少接口 signal 要求（或同名成员不是 signal）；具体子类没有满足抽象类延迟下来的要求 |
| `InterfaceImplementationMismatch` | 实现类的 signal 同名但参数不是逐位相同 |
| `UnexpectedToken` | signal 声明写了返回类型、函数体，或带 `static`/`async` 修饰符 |

## 当前边界

- **仅同步**：signal 不接入事件循环——不能 `await sig`（报 `InvalidAwaitTarget`），处理器也不能是协程（静态签名检查要求返回 `void` 的普通函数）；不支持“发射后稍后回调”或多等待者。`emit` 会在返回前完成全部处理器调用。需要在发射时启动后台工作，可以在处理器里 `spawn` 一个任务（见[异步](/docs/async/)）。
- **处理器检查**：函数/方法直接引用在 `connect` / `disconnect` / `is_connected` 处静态检查；lambda 与 `Callable` 变量只在 `emit` 时检查参数个数，不复查实参类型，也不检查返回类型（返回值被丢弃）。
- **signal 不是值**：没有 `Signal[T]` 这样的通用类型，不能把 signal 本身存进变量、容器或传参；没有反射、序列化、一次性连接、优先级、过滤或聚合。
- **没有跨线程能力**：当前语言/运行时未提供线程间共享 signal 的机制。
- 目标不是 Callable 的处理器、或不满足接口要求的类，不会被“以后自动检查”：它们在编译期就报错（见“诊断速查”）。

## 延伸阅读

- [函数值、lambda 与闭包](/docs/closures/)：`Callable` 的来源、动态调用、捕获与相等。
- [异常处理](/docs/exceptions/)：handler 中的异常如何传播与捕获。
- [上下文管理 with](/docs/with/)：在资源作用域中连接/断开事件。
- [泛型与抽象类型](/docs/generics-abstractions/)：trait、interface 与泛型类的完整规则。
- [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)：在事件驱动的 WordLab 项目中使用 signal。
- [工具与诊断](/docs/cli-diagnostics/)：`jadeer check --json` 与诊断文档格式。
