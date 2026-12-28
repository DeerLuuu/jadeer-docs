---
title: 类与继承
description: 用类定义自己的类型：字段、方法、构造器，以及单继承、方法覆写与类型测试。
section: 语言指南
order: 6
updated: 2026-12-27
---

类把数据和操作这些数据的方法组织在一起。Jadeer 的类支持单继承与方法覆写；类还可以带类型参数（`class Box[T]:`），可以用 `abstract class`、`uses` 混入 trait、用 `implements` 实现接口——见[泛型与抽象类型](/docs/generics-abstractions/)。

## 定义类与创建实例

用 `class` 定义类，用 `类名.new()` 创建实例：

```jadeer title="greeter.jde"
class Greeter:
    var name: String = "Jadeer"

    func greet() -> String:
        return "你好, " + self.name

func main() -> void:
    var g: Greeter = Greeter.new()
    print(g.greet())
    g.name = "Godot"
    print(g.greet())
```

```text
你好, Jadeer
你好, Godot
```

- 字段用 `var` 声明，**必须带初始值**（否则报 `UninitializedField`）。
- 方法定义在类的内部，第一个参数隐含为 `self`；在方法里用 `self` 访问字段。
- 实例字段默认公开，可以在类的外部读写。

## 构造器

用 `_init` 定义构造器。`new()` 收到的参数会传给它：

```jadeer title="point.jde"
class Point:
    var x: int = 0
    var y: int = 0

    func _init(x0: int, y0: int) -> void:
        self.x = x0
        self.y = y0

func main() -> void:
    var p: Point = Point.new(3, 4)
    print(p.x, p.y)
```

```text
3 4
```

:::note 字段初始化先于构造器
字段的初始值先被设置，然后 `_init` 才执行。所以每个字段都必须有初始值，即使它随后会在 `_init` 中被覆盖。
:::

## 继承

用 `extends` 表示一个类继承另一个类。子类拥有父类的全部字段与方法：

```jadeer title="inherit.jde"
class Animal:
    var legs: int = 4

    func describe() -> String:
        return "动物"

class Dog:
    extends Animal
    var tail: int = 1

func main() -> void:
    var d: Dog = Dog.new()
    print(d.legs, d.tail)
    print(d.describe())
```

```text
4 1
动物
```

Jadeer 只支持**单继承**：一个类只能有一个父类。

## 覆写方法

子类可以重新定义父类的方法：

```jadeer title="override.jde"
class Animal:
    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    func speak() -> String:
        return "汪"

class Cat:
    extends Animal
    func speak() -> String:
        return "喵"

func main() -> void:
    var a: Animal = Dog.new()
    print(a.speak())
    a = Cat.new()
    print(a.speak())
```

```text
汪
喵
```

即使变量被声明为父类类型 `Animal`，调用的仍然是**对象实际所属的类**的方法。这称为**动态分派**。子类的实例因此可以赋给父类类型的变量，也可以作为父类类型的实参或返回值使用。

## 类型测试与转换

用 `is` 判断对象的运行时类型；在 `is` 为真的分支里，可以用 `as` 做转换。完整的类型测试与收窄规则见[函数与可空安全](/docs/functions-null-safety/#类型测试)。

```jadeer title="type_test.jde"
class Animal:
    var legs: int = 4
    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    var name: String = "Rex"
    func speak() -> String:
        return "汪"

func describe(a: Animal) -> String:
    if a is Dog:
        var d: Dog = a as Dog
        return "狗: " + d.name
    return "动物"

func main() -> void:
    var a: Animal = Dog.new()
    print(a is Dog, a is Animal)
    print(describe(a))
    print(a.speak())
    print(describe(Animal.new()))
```

```text
true true
狗: Rex
汪
动物
```

:::warning 先判断，再转换
把 `any` 里保存的对象用 `as` 转成不相关的类而失败时，当前程序会走宿主异常通道（stderr 为 `Uncaught HostRange: str.at: range`，退出码 1），不会被 `except TypeError` 捕获；要用 `except HostError`（或具体子类 `HostRange`）才能接住。不确定实际类型时，先用 `is` 确认，再写 `as`。
:::

## 字段中的容器

字段可以是数组、字典、集合或元组：

```jadeer title="fields.jde"
class Student:
    var scores: Dictionary[String, int] = {}
    var tags: Set[String] = {}

    func add_score(subject: String, score: int) -> void:
        self.scores[subject] = score

    func total() -> int:
        var sum: int = 0
        for subject in self.scores:
            sum += self.scores[subject]
        return sum

func main() -> void:
    var s: Student = Student.new()
    s.add_score("语文", 90)
    s.add_score("数学", 95)
    print(s.total(), len(s.tags))
```

```text
185 0
```

## 枚举

枚举是一组命名的常量。用 `enum` 定义，通过 `枚举名.成员名` 访问：

```jadeer title="enum_color.jde"
enum Color { Red, Green, Blue }

func name_of(c: Color) -> String:
    if c == Color.Red:
        return "红"
    elif c == Color.Green:
        return "绿"
    else:
        return "蓝"

func main() -> void:
    var c: Color = Color.Green
    print(name_of(c))
    print(c == Color.Green)
    print(c != Color.Blue)
```

```text
绿
true
true
```

枚举成员也可以指定整数值：

```jadeer
enum Status { Idle = 0, Running = 1, Done = 2 }
```

:::note 枚举的类型
枚举的成员属于这个枚举类型，而不是 `int`。它们之间可以用 `==` 与 `!=` 比较。
:::

## 静态成员与类常量

类的成员可以是 **静态的**：它们属于类本身，而不是某个实例。

```jadeer title="static_members.jde"
class Counter:
    static var total: int = 0
    const STEP: int = 1

    static func bump() -> void:
        total += STEP

    func _init() -> void:
        Counter.bump()

func main() -> void:
    var a: Counter = Counter.new()
    var b: Counter = Counter.new()
    print(Counter.total)
    print(Counter.STEP)
```

```text
2
1
```

- `static var` 必须带初始值；静态字段的初始化器在 `main` 之前、与顶层 `var` 一起按模块中声明的顺序执行一次。
- 静态字段按**声明它的类**保存：子类访问继承来的静态字段时，读写的是父类的那一份（不会为每个子类复制）。继承来的静态方法也可以用子类名调用。
- 类内可以直接写裸名（`total`、`STEP`、`bump()`），也可以用类名限定；`self.total`、`obj.total` 这类经实例的访问会被拒绝（`StaticViaInstance`），经类名访问实例成员会被拒绝（`InstanceMemberViaClass`）。
- 类内 `const` 是编译期常量，初始化器须为常量表达式，且不可赋值；无法在类常量里引用后面才声明的类常量（`ForwardReference`）。`static const` 不是合法语法，写 `const` 即可（`static const` 会在解析阶段报 `ExpectedToken`）。
- 静态方法没有 `self`/`super`，也不能访问实例成员（`InstanceMemberInStaticContext` 等）；它们不参与虚分派，同名静态方法覆写会被拒绝。

## 调用父类方法：`super`

子类可以用 `super.method(...)` 调用祖先链上最近的实现：

```jadeer title="super_call.jde"
class Animal:
    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    func speak() -> String:
        return "汪"

class Puppy:
    extends Dog
    func speak() -> String:
        return super.speak() + "!"

func main() -> void:
    print(Puppy.new().speak())
```

```text
汪!
```

- `super` 只能作为方法调用的接收者：`super.speak(...)`、`super._init(...)`。不能写 `super.x`、不能把 `super` 当作值、也不能通过它访问静态成员（`InvalidSuperUse`）。
- `super.speak()` 静态地调用祖先链上最近的 `speak` 实现（跳过本类），但接收者仍是 `self`：在父方法体内再调用 `self.other()` 时，仍按对象的实际类型动态分派。
- 子类可以有自己的 `_init`。如果祖先链里定义过 `_init`，子类的 `_init` 中**必须**出现至少一次 `super._init(...)`（`MissingSuperInit`）；只看语法出现次数，出现两次会报 `DuplicateSuperInit`。只出现一次、但位于条件分支里的调用可以通过检查（不按运行路径判断）。
- 构造一个对象时，字段初始化器先**从基类到子类**全部执行，然后才调用最派生的 `_init`；父类 `_init` 只有在子类显式调用 `super._init(...)` 时执行。`super._init(...)` 不会重新执行字段初始化器。
- 子类没有声明 `_init` 时，会继承父类的构造器。
- `super` 只能在实例方法和 `_init` 里使用；在静态方法或顶层函数里会报 `InvalidSuperUse`。祖先上没有同名实例方法时会报 `InvalidSuperTarget`（有成员但不是实例方法）或 `UnknownMember`（没有该成员）。

## 更进一步：泛型、trait 与接口

- **泛型类**：`class Box[T]: var items: Array[T] = []`，用 `Box[int].new()` 实例化（显式类型实参，不推断）；详见[泛型与抽象类型](/docs/generics-abstractions/)。
- **抽象类**：`abstract class Shape:` 中无函数体的 `func area() -> int` 是抽象方法，具体子类必须实现，`Shape.new()` 被拒绝。
- **trait 混入**：`trait Loud:` + 类体内 `uses Loud` 会把 trait 的字段/方法/静态成员/const 复制进类。
- **接口**：`interface Named:` + `implements Named`，可配合显式实现 `func Named.label(...)`；接口值可动态分派。

完整示例与当前边界见[泛型与抽象类型](/docs/generics-abstractions/)。

## 方法引用

实例方法可以经实例取为 `Callable` 值（`var f: Callable = p.hit`，绑定接收者），静态方法用 `C.helper` 取得。方法引用按接收者的**静态类型**解析并绑定接收者，不做虚分派：当 `var b: Base = Sub.new()` 时，`b.m` 绑定的是 `Base.m`，而直接调用 `b.m()` 仍按对象的实际类型动态分派。

并非所有成员都能取为函数值：构造器（`C.new`、`C._init`）、内建函数或方法、抽象方法、接口类型接收者的方法、显式接口实现、`T.m`（trait 名限定）、把 `super.m` 当作值、经类名取实例方法、经实例取静态成员等都会在编译期被拒绝。合法来源、动态调用、打印格式与诊断见[函数值、lambda 与闭包](/docs/closures/)。

## signal 成员

类与抽象类可以声明 `signal 名称(参数)`。trait 中声明的 signal 随 `uses` 复制到每个使用类；interface 中声明的 signal 是实现要求。子类继承父类的 signal，不能重声明同名 signal。signal 与字段、方法、`const`、`enum` 成员共用成员命名空间。

每个实例、每个 signal 名各自维护连接。四个成员操作 `emit`、`connect`、`disconnect`、`is_connected` 都按**同步**语义工作，处理器可以是函数、静态方法、绑定方法、lambda 或不透明 `Callable`。同一对象经基类、子类或接口引用访问的是同一张连接表；trait 复制的 signal 在每个使用类中各自独立。声明、用法、完整示例与诊断见 [signal 信号](/docs/signal/)。

## 作为上下文管理器：`_enter` / `_exit`

类可以实现上下文管理器协议，供 `with` 语句使用：

- `func _enter() -> T:`：实例方法，**零个显式参数**；返回值绑定给 `with ... as name` 的 `name`（类型是 `T`）。返回 `void` 时不能写 `as`。
- `func _exit(error: BaseException?) -> bool:`：实例方法，**恰一个普通参数**（`BaseException?`）；正常离开时 `error` 是 `null`，异常离开时是异常对象；返回 `true` 抑制异常，`false` 继续传播。

```jadeer title="scope.jde"
class Scope:
    func _enter() -> int:
        print("enter")
        return 7
    func _exit(error: BaseException?) -> bool:
        print("exit")
        return false

func main() -> void:
    with Scope.new() as v:
        print("body", v)
```

```text
enter
body 7
exit
```

协议查找沿继承链进行、运行时按实际类虚分派；trait `uses` 复制来的成员也可作钩子。多管理器、异常抑制/替换、进入失败清理与 `return`/`break`/`continue` 的完整规则见[上下文管理 with](/docs/with/)；`any` 类型的管理器当前会被拒绝。

## 类的限制

| 限制 | 违反时的诊断 |
|---|---|
| 字段必须带初始值 | `UninitializedField` |
| 子类字段与继承字段同名 | `DuplicateMember`（`field '...' redeclares an inherited member`） |
| 子类方法同名于继承字段 | `DuplicateMember`（`method '...' conflicts with an inherited field`） |
| 子类 `_init` 未调用 `super._init(...)`（祖先有 `_init` 时） | `MissingSuperInit` |
| 子类 `_init` 多次写 `super._init(...)` | `DuplicateSuperInit`（按语法出现次数，不看分支） |
| `super` 的非法形态或位置 | `InvalidSuperUse`；`InvalidSuperTarget`（祖先成员不是实例方法）；`UnknownMember`（祖先没有该成员） |
| 经实例访问静态成员、经类名访问实例成员 | `StaticViaInstance` / `InstanceMemberViaClass` |
| 静态方法里访问实例成员、`self` 或 `super` | `InstanceMemberInStaticContext` / `InvalidSelfUse` / `InvalidSuperUse` |
| 同名静态方法覆写 | 签名兼容时报 `UnsupportedStaticOverride`；签名不兼容报 `OverrideSignatureMismatch`；static/instance 种类改变报 `OverrideStaticMismatch` |
| 类常量前向引用或循环引用 | `ForwardReference` |
| 给类常量赋值 | `AssignToConst` |
| 类常量的初始化器不是常量表达式 | `NotConstantExpression` |
| 写 `static const` | 解析错误 `ExpectedToken` |
| 在 `_init` 或字段初始化器里写 `await` | `InvalidAwaitPlacement` |
| 有函数体的方法写 `async` | `AsyncModifierNotAllowed`（`async` 只用于抽象类与接口的无体方法） |
| 覆写方法、实现方法或 trait 复制的方法改变了原方法的协程性 | `OverrideCoroutineMismatch` |
| 协程方法声明 `out` 形参或 `*args`/`**kwargs` | `CoroutineOutParameter` / `CoroutineVariadicUnsupported` |

方法也可以是协程：方法体里出现 `await` 时，`obj.method(...)` 返回 `Task[T]`，用 `await` 取结果。抽象类与接口的**无体**方法可以写 `async func load() -> String`，要求实现它的方法也是协程。`await` 不能出现在 `_init`、字段初始化器或类常量里。详见[异步](/docs/async/)。

:::note 错误在哪一步报告
语法错误由解析器报告，其余由语义分析报告。编译失败时编译器不会生成新的镜像。使用统一 `jadeer build/check/run` 时，编译失败返回退出码 4；`jadeer check --json` 会给出每条诊断的阶段、代码与位置，详见[工具与诊断](/docs/cli-diagnostics/)。
:::

## 下一步

- [类型与容器](/docs/types-collections/)：字段中常用的容器类型。
- [异常处理](/docs/exceptions/)：用 `raise` 报告错误，用 `try`/`except` 恢复。
- [函数值、lambda 与闭包](/docs/closures/)：把方法和函数当作值传递。
- [signal 信号](/docs/signal/)：在对象上声明事件并连接处理器。
- [标准库](/docs/stdlib/)：文件读写与命令行参数。
- [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)：在完整项目里使用类、继承、抽象与异常。
