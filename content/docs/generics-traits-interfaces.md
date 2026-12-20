---
title: 泛型、trait 与 interface
description: 掌握显式类型实参的泛型、上界、abstract class、成员复制式 trait，以及接口契约与显式实现。
section: 语言指南
order: 6
updated: 2026-12-21
---

当数据结构和行为不再适合写死为单一类型时，Jadeer 用四件工具来组织抽象：**用户泛型、abstract class、trait 与 interface**。它们都可以在同一个类型体系里组合，但职责不同。

:::note 实现路径 · 2026-12-21
本页全部语义由 Rust 参考实现完整支持。当前自举编译器尚未实现用户泛型、abstract class、trait 与 interface（当前会拒绝或不发射镜像）；原生 VM 已具备部分类、方法、trait/interface 元数据与指令，但完整前端发射仍需后续阶段。请用 Rust CLI 运行本页示例。
:::

## 泛型函数

```jadeer
func identity[T](x: T) -> T:
    return x

func first[T](xs: Array[T]) -> T:
    return xs[0]

func main() -> void:
    print(identity[int](5))
    var xs: Array[int] = [10, 20]
    print(first[int](xs))
    print(first[String](["a", "b"]))
```

输出为 `5`、`10`、`a`。规则：

- 类型参数写在函数名后的 `[...]` 中。
- 调用时**必须显式给出类型实参**，Jadeer 不做类型参数推断：省略会报 `TypeArgumentCount`。
- 泛型函数也可以作为 `Callable` 值引用；动态调用时按擦除后的签名在运行期检查参数。

## 泛型类

```jadeer
class Box[T]:
    var items: Array[T] = []

    func push(v: T) -> void:
        self.items.append(v)

    func first_or(default_value: T) -> T:
        if len(self.items) > 0:
            return self.items[0]
        return default_value

func main() -> void:
    var b: Box[int] = Box[int].new()
    print(b.first_or(0))
    b.push(9)
    print(b.first_or(0))
```

输出为 `0` 与 `9`。规则：

- 类型参数声明在类名后；构造时写作 `Box[int].new(...)`，类型标注中写作 `Box[int]`。
- 允许 `[K, V]` 等多个类型参数；实例方法可以使用类级类型参数。
- 泛型是**不变量**：`Box[int]` 与 `Box[String]` 是不同的静态类型，不能互相赋值。
- 类型擦除：运行时只有一份原始类对象，`value is Box` 不检查类型实参，`value is T` 非法。
- `static func` 不能使用类级类型参数，只能使用自己声明的类型参数。

## 上界：T: Bound

每个类型参数至多带一个上界。上界规定了泛型代码在不知道具体类型时，可以安全调用哪些成员。

```jadeer
class Animal:
    var name: String = ""

    func speak() -> String:
        return "?"

class Dog:
    extends Animal

    func speak() -> String:
        return "woof"

func speak_of[T: Animal](a: T) -> String:
    return a.speak()

func main() -> void:
    var d: Dog = Dog.new()
    print(speak_of[Dog](d))
```

- 上界可以是用户类、内建异常、枚举、标量或容器；`Object` 尚不存在，所以 `T: Object` 会报 `UnknownType`。
- 有界类型参数可以按上界视图访问成员、运算、`is`/`as`、`match`、`with` 与 `raise`；无界 `T` 只允许语言保证安全的操作。
- 上界环、未知类型或在不允许的位置使用类型参数都会产生对应诊断。

## abstract 抽象类

抽象类可以有字段、构造函数、具体方法与无函数体的抽象方法。它不能直接用 `.new(...)` 构造，必须由具体子类补全所有抽象方法。

```jadeer
abstract class Shape:
    var name: String = "shape"

    func area() -> float

    func describe() -> String:
        return self.name

class Square:
    extends Shape
    var side: float = 2.0

    func area() -> float:
        return self.side * self.side

func main() -> void:
    var s: Shape = Square.new()
    print(s.area(), s.describe())
```

输出为 `4.0 shape`。要点：

- 抽象方法没有函数体，只能出现在抽象类中；具体类必须实现继承链上所有抽象方法，否则报 `UnimplementedAbstractMethod`。
- `abstract class` 不能 `.new(...)`；普通类声明无体方法会产生 `AbstractMethodNotAllowed`。
- 抽象类可以作为类型、泛型实参/上界、`is`/`as`、类模式头、`with` 协议与 `except` 目标。
- 抽象方法可以是泛型的，也可以声明 `out`、varargs 或默认值；方法可以声明 `async` 作为协程契约。

## trait：成员复制式混入

trait 把成员复制到使用它的类中；每个使用类拥有自己的一份字段和静态存储。它不是类型，而是一种混入机制。

```jadeer
trait Loud:
    var prefix: String = "hi"

    func greet(who: String) -> String:
        return self.prefix + " " + who

class Puppy:
    uses Loud

func main() -> void:
    var p: Puppy = Puppy.new()
    print(p.greet("you"))
    print(p is Loud)
```

输出为 `hi you` 与 `true`。规则：

- `trait Name:` 是**项目级全局声明**，不进入模块导出命名空间；`uses TraitName` 不需要 import。
- 类体内可写多条 `uses`；trait 自身也可以 `uses` 其他 trait，成员会传递复制。循环或重复使用会被诊断。
- 当前允许的 trait 成员包括实例/静态 `var`、`const`、`enum`、`func`、`static func`、`signal`、`uses`；不允许 `_init`，trait 也不能有类型参数。
- 使用类自身的同名兼容成员优先；两个 trait 的同名成员冲突会产生 `TraitMemberConflict`。若与基类继承字段同名同型，则跳过 trait 字段并给出 `TraitMemberShadowedByBase` 警告。
- 初始化顺序为：基类字段 → 本类通过 trait 引入的字段（按 `uses` 顺序，递归在前）→ 本类自身字段。
- trait 方法体中的 `self` 是 `TraitView`，只能看到该 trait 的有效成员；trait 中禁止 `super`。
- trait 不能作为变量、参数或返回值的类型；但 `x is Loud` 可以测试实际类或其基类是否直接 `uses` 了该 trait（不传递，`null` 返回 `false`，也不会触发收窄）。

## interface：真正的契约类型

interface 是一等的类型，可以被 import、用作变量/参数/返回值、泛型实参与上界。类通过 `implements` 承诺满足它的全部要求。

```jadeer
interface Named:
    var name: String
    func label() -> String

class Dog:
    implements Named
    var name: String = "dog"

    func label() -> String:
        return "dog:" + self.name

func show(n: Named) -> String:
    return n.label()

func main() -> void:
    var d: Named = Dog.new()
    print(show(d))
```

输出 `dog:dog`。关键规则：

- 接口成员可以是方法签名（同步，可带默认值、`out`、`*args`/`**kwargs`；8B 起也可声明 `async` 协程契约）或 `signal` 要求，以及属性要求 `var name: Type`；接口没有字段存储、构造器、`static`/`const`/`enum`/`uses`/`implements`。
- 接口可以带类型参数，也可以 `extends I1, I2, ...` 继承其他接口；实现闭包由基类与类头部 `implements` 行共同组成。
- 满足性要求同名兼容的公开实例方法或同类型公开字段。缺失报 `InterfaceNotSatisfied`，签名不符报 `InterfaceImplementationMismatch`。
- 当类需要为两个接口提供同名但含义不同的方法时，可以使用**显式实现**：

```jadeer
interface I:
    func f() -> int

class C:
    implements I

    func I.f() -> int:
        return 0
```

  显式实现只通过接口分派调用；在类上直接调用 `c.f()` 未必可见。多个接口可有各自同名签名，互不冲突。
- 接口要求的方法可自带默认值；实现方法的默认值存在性不必与接口一致（按契约）。属性要求必须由公开实例字段精确满足。
- `is`/`as` 对接口做运行期检查。接口类模式只能使用空字段形式，例如 `case Named():`；接口属性的类模式子模式仍在后置范围。

## trait 与 interface 的区别

| 维度 | trait | interface |
|---|---|---|
| 本质 | 成员复制式混入 | 抽象契约类型 |
| 是否可用于类型标注 | 否（`var x: Trait` 非法） | 是 |
| 类的使用方式 | `uses TraitName` | `implements InterfaceName` |
| 是否承载实现 | 可以带方法体、字段、静态存储 | 主要声明要求，方法可带默认值 |
| 运行期测试 | `x is TraitName` 直接测试 | `x is InterfaceName`、`as` 与接口分派 |
| 能否被 import | trait 是项目级全局声明 | 是，进入普通类型命名空间 |

:::note 为什么需要同时存在
interface 用契约解耦调用点与实现类；trait 则复用一组具体成员，同时避免单继承的层级爆炸。一个类可以同时继承基类、`uses` 多个 trait、`implements` 多个 interface。
:::

## 当前边界

- 接口方法自己的类型参数与接口属性的类模式子模式尚未纳入。
- trait 不能作为类型，也暂不支持泛型 trait。
- `Object` 根类型仍未实现。
- `is T`（T 为类型参数）非法；泛型类型在运行期被擦除。
- trait/interface 中的全部组合规则以对应 Stage 7B/8B 契约与语言指南为准。

## 下一步

继续阅读[异常与模式匹配](/docs/exceptions-patterns/)，让这些类型在运行期也能被安全地解构和分派。
