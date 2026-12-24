---
title: 类与继承
description: 用类定义自己的类型：字段、方法、构造器，以及单继承与方法覆写。
section: 语言指南
order: 6
updated: 2026-12-24
---

类把数据和操作这些数据的方法组织在一起。Jadeer 的类支持单继承与方法覆写。 类还可以带类型参数（`class Box[T]:`），可以用 `abstract class`、`uses` 混入 trait、用 `implements` 实现接口——见[泛型与抽象类型](/docs/generics-abstractions/)。

## 定义类

用 `class` 定义类。类的主体由字段和方法组成：

```jadeer
class Greeter:
    var name: String = "Jadeer"

    func greet() -> String:
        return "你好, " + self.name
```

- 字段用 `var` 声明，**必须带初始值**。
- 方法定义在类的内部，第一个参数隐含为 `self`。
- 在方法里用 `self` 访问字段。

## 创建实例

调用 `类名.new()` 创建一个实例：

```jadeer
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

字段默认是公开的，可以在类的外部读写。

## 构造器

用 `_init` 定义构造器。`new()` 收到的参数会传给它：

```jadeer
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

```jadeer
class Animal:
    var legs: int = 4

    func describe() -> String:
        return "动物"

class Dog:
    extends Animal
    var tail: int = 1

func main() -> void:
    var d: Dog = Dog.new()
    print(d.legs, d.tail)        # 4 1
    print(d.describe())          # 继承自 Animal
```

Jadeer 只支持**单继承**：一个类只能有一个父类。

## 覆写方法

子类可以重新定义父类的方法：

```jadeer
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
    print(a.speak())         # 汪
    a = Cat.new()
    print(a.speak())         # 喵
```

即使变量被声明为父类类型 `Animal`，调用的仍然是**对象实际所属的类**的方法。这称为**动态分派**。

## 把子类当作父类使用

子类的实例可以赋给父类类型的变量：

```jadeer
func describe(a: Animal) -> String:
    if a is Dog:
        return "这是一条狗"
    return "这是一只动物"
```

配合 `is` 与 `as` 可以判断并转换类型，详见[函数与可空安全](/docs/functions-null-safety/#类型测试)。

## 字段中的容器

字段可以是数组、字典、集合或元组：

```jadeer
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

```jadeer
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
    print(name_of(c))            # 绿
    print(c == Color.Green)      # true
    print(c != Color.Blue)       # true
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

```jadeer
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
    print(Counter.total)     # 2
    print(Counter.STEP)      # 1
```

- `static var` 必须带初始值；它在模块初始化时、按类声明在模块中的顺序执行一次（与顶层 `var` 的初始化交错，在 `main` 之前）。
- 静态字段按**声明它的类**保存：子类访问继承来的静态字段时，读写的是父类的那一份（不会为每个子类复制）。继承来的静态方法也可以用子类名调用。
- 类内可以直接写裸名（`total`、`STEP`、`bump()`），也可以用类名限定；`self.total`、`obj.total` 这类经实例的访问会被拒绝（`StaticViaInstance`）。
- 类内 `const` 是编译期常量，没有运行期存储；初始化器须为常量表达式，且不可赋值。`static const` 不是合法语法（写 `const` 即可）。
- 静态方法没有 `self`/`super`，也不能访问实例成员；它们不参与虚分派（静态方法同名覆写会被拒绝）。

## 调用父类方法：`super`

子类可以用 `super.method(...)` 调用祖先链上最近的实现：

```jadeer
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
    print(Puppy.new().speak())     # 汪!
```

- `super` 只能作为方法调用的接收者：`super.speak(...)`、`super._init(...)`。不能写 `super.x`、不能把 `super` 当作值、也不能访问静态成员。
- `super.speak()` 静态地调用祖先链上最近的 `speak` 实现（跳过本类），但接收者仍是 `self`：在父方法体内再调用 `self.other()` 时，仍按对象的实际类型动态分派。
- 子类可以有自己的 `_init`。如果祖先链里定义过 `_init`，子类的 `_init` 中**必须**出现至少一次 `super._init(...)`（只看语法出现次数：出现两次会报 `DuplicateSuperInit`；不按分支路径判断）。
- 构造一个对象时，字段初始化器先**从基类到子类**全部执行，然后才调用最派生的 `_init`；父类 `_init` 只有在子类显式调用 `super._init(...)` 时执行。`super._init(...)` 不会重新执行字段初始化器。
- `super` 只能在实例方法和 `_init` 里使用；在静态方法或顶层函数里会报 `InvalidSuperUse`。

## 更进一步：泛型、trait 与接口

- **泛型类**：`class Box[T]: var items: Array[T] = []`，用 `Box[int].new()` 实例化（显式类型实参，不推断）；详见[泛型与抽象类型](/docs/generics-abstractions/)。
- **抽象类**：`abstract class Shape:` 中无函数体的 `func area() -> int` 是抽象方法，具体子类必须实现，`Shape.new()` 被拒绝。
- **trait 混入**：`trait Loud:` + 类体内 `uses Loud` 会把 trait 的字段/方法/静态成员/const 复制进类。
- **接口**：`interface Named:` + `implements Named`，可配合显式实现 `func Named.label(...)`；接口值可动态分派。

这些能力自 2026-12-22 的泛型与抽象类型批次起在自举编译器中可用。完整示例与 v1 边界见[泛型与抽象类型](/docs/generics-abstractions/)。

## 作为上下文管理器：`_enter` / `_exit`

类可以实现上下文管理器协议，供 `with` 语句使用：

- `func _enter() -> T:`：实例方法，**零个显式参数**；返回值绑定给 `with ... as name` 的 `name`（类型是 `T`）。返回 `void` 时不能写 `as`。
- `func _exit(error: BaseException?) -> bool:`：实例方法，**恰一个普通参数**（`BaseException?`）；正常离开时 `error` 是 `null`，异常离开时是异常对象；返回 `true` 抑制异常，`false` 继续传播。

```jadeer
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

协议查找沿继承链进行、运行时按实际类虚分派；trait `uses` 复制来的成员也可作钩子（显式接口实现 `func I._enter` 不算）。多管理器、异常抑制/替换、进入失败清理与 `return`/`break`/`continue` 的完整规则见[上下文管理 with](/docs/with/)；`any` 动态管理器目前被拒绝。

## 类的限制

| 限制 | 违反时的错误/说明 |
|---|---|
| 一个类只能有一个父类 | — |
| 字段必须带初始值 | 既有 Sema 诊断（`UninitializedField` 等） |
| 子类字段不能与父类字段同名 | `DuplicateMember`（`field '...' redeclares an inherited member`） |
| 子类 `_init` 未调用 `super._init(...)`（祖先有 `_init` 时） | `MissingSuperInit` |
| 子类 `_init` 多次调用 `super._init(...)` | `DuplicateSuperInit`（只报第二次出现处） |
| `super` 的非法形态/位置 | `InvalidSuperUse` / `InvalidSuperTarget` / `UnknownMember`（unknown super member） |
| 经实例访问静态成员、经类名访问实例成员 | `StaticViaInstance` / `InstanceMemberViaClass` |
| 静态方法同名覆写（签名兼容） | `UnsupportedStaticOverride`；签名不兼容 `OverrideSignatureMismatch`；static/instance 种类改变 `OverrideStaticMismatch` |
| 类常量前向引用/环 | `ForwardReference`（`class const '...' is referenced before its declaration`） |
| 类常量赋值 | `AssignToConst` |

:::note 错误在哪一步报告
这些错误都由语义分析报告，编译器**不会写出 `.jbc`**。使用统一 `jadeer build/check/run` 时，编译失败返回退出码 4，并可用 `check --json` 获得每条诊断的阶段、代码与位置，详见[工具与诊断](/docs/cli-diagnostics/)。
:::

## 下一步

- [类型与容器](/docs/types-collections/)：字段中常用的容器类型。
- [标准库](/docs/stdlib/)：文件读写与命令行参数。

## 方法引用（2026-12-24）

实例方法可经实例取为 `Callable` 值（`var f: Callable = p.hit`，绑定接收者），静态方法用 `C.helper`。方法引用是**静态解析 + 绑定接收者**（不做虚分派：`b: Base = Sub.new(); b.m` 绑定 `Base.m`），而直接调用 `b.m()` 仍虚分派。详见[函数值、lambda 与闭包](/docs/closures/)。

## signal 成员（2026-12-25）

类/抽象类可以声明 `signal name(params)`（参数显式类型、仅普通必填位置参数：无默认/`out`/varargs；无返回类型）；trait 可声明 signal（随 `uses` 复制到使用类）；interface 可声明 signal 要求。子类继承父类的 signal（可 `emit`/`connect`），不得重声明同名 signal；signal 与字段/方法/`const`/enum 共享成员命名空间。同一对象经基类/子类/接口引用操作的是同一张连接表（每实例、每信号名独立；trait 复制的 signal 每使用类独立）。四操作 `sig.emit(args)`、`sig.connect(h)`、`sig.disconnect(h)`、`sig.is_connected(h)` 均为同步语义，handler 可为函数/绑定方法/lambda/不透明 `Callable`。详见 [signal 信号（同步 v1）](/docs/signal/) 与 `docs/JADEER_SIGNAL_CONTRACT.md`。
