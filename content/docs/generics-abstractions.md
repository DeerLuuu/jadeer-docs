---
title: 泛型与抽象类型
description: 用泛型类、泛型函数与方法，以及 abstract class、trait 混入与 interface 接口组织可复用、可扩展的代码。
section: 语言指南
order: 7
updated: 2026-12-27
---

Jadeer 提供**泛型**（带类型参数的类、函数与方法）与三种抽象机制：不能直接实例化的 **`abstract class`**、按成员复制方式混入的 **`trait`** 与 **`uses`**，以及只声明契约的 **`interface`** 与 **`implements`**。本页介绍常用的写法、规则与当前版本的边界。

## 泛型类、泛型函数与方法

类型参数写在声明名后的方括号里：

```jadeer
class Box[T]:
    var items: Array[T] = []

    func put(x: T) -> void:
        self.items.append(x)

    func first_or(default_value: T) -> T:
        if len(self.items) > 0:
            return self.items[0]
        return default_value

func identity[T](x: T) -> T:
    return x

class Util:
    func pick[T](a: T, b: T) -> T:
        return a

func main() -> void:
    var b: Box[int] = Box[int].new()
    b.put(42)
    print(b.first_or(0))           # 42
    print(identity[String]("hi"))  # hi
    var u: Util = Util.new()
    print(u.pick[int](1, 2))       # 1
```

```text
42
hi
1
```

要点：

- **类型实参必须显式写出，编译器不做推断**。构造写成 `Box[int].new(...)`，静态成员写成 `Box[int].CONST` / `Box[int].static_m[U](...)`。
- 类型参数可以有**一个可选上界**：`func show[T: Animal](a: T) -> String:`。有界 `T` 可以按上界使用成员、运算符、下标、`len`、`is`/`as`；无界 `T` 只支持赋值、传参、返回、放进容器、`==`、`print` 等不依赖具体类型的操作。
- 泛型类可以**继承**泛型父类：`class Sub[U]: extends Base[U]`、`class IntBox: extends Box[int]`；父类成员与构造器签名按实参替换，`super` 与重写检查同样使用替换后的签名。
- 类级类型参数在实例方法与 `_init` 中可用；`static func` 只能使用自有类型参数（类级 `T` 出现在静态成员里会报 `ClassTypeParamInStaticMember`）。
- 泛型类可以配合抽象类、接口和普通（非泛型）trait 使用：`extends Base[T]`、`implements Sized`、`uses Tag` 都按类型实参替换后的视图检查。

:::warning 没有类型推断
Jadeer 不会从实参或赋值目标推断类型实参：`identity(5)`、`Box.new()`、`u.pick(1, 2)` 都会报 `TypeArgumentCount`。请显式写出类型实参。
:::

### 类型擦除（运行期是什么样的）

泛型采用**类型擦除**：`Box[int]` 与 `Box[String]` 在运行期是同一个类对象；泛型函数、方法和构造器各只生成一份代码；类型实参不进入运行期，也没有每个实参的特化。

- `is` / `as` 对泛型目标只检查原始类，且目标带类型实参时源必须是 `any`：`var a: any = Box[int].new()` 后 `a is Box[String]` 也是 `true`。
- `Counter[int]` 与 `Counter[String]` 共享同一个静态字段。
- `is T`、`as T`（`T` 为类型参数）不合法（`is T` 报 `InvalidTypeTest`）；类型参数也不能当值用（`T.new()` 报 `InvalidTypeParamUse`）。

## abstract class（抽象类）

用 `abstract class` 声明不能直接实例化、只用于继承的类；没有函数体的实例方法就是抽象方法：

```jadeer
abstract class Shape:
    var sides: int = 0
    func area() -> int

class Square:
    extends Shape
    func area() -> int:
        return 4

func main() -> void:
    var s: Shape = Square.new()
    print(s.area())      # 4
```

```text
4
```

- `Shape.new()` 被拒绝（`InstantiateAbstractClass`）；具体子类若没有实现全部继承的抽象方法，报 `UnimplementedAbstractMethod`。
- 抽象子类可以继续不实现、也可以重新声明继承的抽象方法（签名须兼容）；已经实现的具体方法不能再被抽象化（`InvalidAbstractMethod`）。
- 抽象类可以带构造器 `_init`（子类用 `super._init(...)` 调用）、字段、静态成员，也可以用作类型标注、容器元素、类型参数上界、`is`/`as` 目标，以及 `implements` 接口并延迟到具体子类满足。

## trait 与 uses（成员复制混入）

`trait` 是一组可复用的成员。类用 `uses` 把它**复制**进来：

```jadeer
trait Greeter:
    var greeting: String = "你好"
    func greet(name: String) -> String:
        return self.greeting + ", " + name

trait Loud:
    uses Greeter
    func shout(name: String) -> String:
        return self.greet(name) + "!"

class Dog:
    uses Loud

func main() -> void:
    var d: Dog = Dog.new()
    print(d.greet("Jadeer"))   # 你好, Jadeer
    print(d.shout("Jadeer"))   # 你好, Jadeer!
    print(d is Loud)           # true
```

```text
你好, Jadeer
你好, Jadeer!
true
```

- trait 是**块式声明** `trait Name:`，只能写在模块顶层；trait 名在项目内全局唯一，`uses TraitName` 与 `is TraitName` 直接按全局 trait 名解析，**不需要 import**，也不能 `from m import TraitName`。
- 一个类或 trait 可以用多条 `uses` 声明混入多个 trait（每条一行）。支持 trait 用 trait 的组合、传递复制与菱形去重；重复 `uses` 同一个 trait 报 `DuplicateTraitUse`，成环报 `TraitUseCycle`。
- **类自身声明的兼容成员优先**；两个 trait 提供同名成员、类自身声明不兼容、或与基类成员冲突时报 `TraitMemberConflict`。
- 与基类字段同名同型时，继承字段胜出、trait 字段被跳过；当前版本不为此产生诊断。trait 方法可以**覆盖**继承的方法，签名须兼容。
- 复制后的字段/方法归使用类所有：静态字段与 `const` **每个使用类各自一份**（`A.count` 与 `B.count` 互不影响）。
- trait 方法体里的 `self` 是 **trait 视图**：只能访问 trait 自己（含其 `uses`）的成员，不能访问使用类特有的成员；`self.other()` 在运行期按使用类的实例动态分派，类覆盖同名方法后会命中覆盖（钩子）。
- trait 内不能使用 `super`，也不能声明 `_init`；trait 名不能当类型、值或 `as` 目标用（`InvalidTraitUse`）。
- `x is TraitName` 在 `x` 是对象且其实际类（或任一基类）**直接 uses** 该 trait 时为真；不沿 trait 的 `uses` 传递。对 `null` 或非对象值为假。`is TraitName` 不会把 `any` 收窄为 trait 视图，不要依赖它在 `if` 中直接访问 trait 成员。

## interface 与 implements

`interface` 是纯契约：只声明方法签名与属性要求，不提供实现。类用 `implements` 声明实现，并用公开实例方法/字段或**显式实现**满足它：

```jadeer
interface Named:
    var name: String
    func label() -> String

class Person:
    implements Named
    var name: String = "p"
    func label() -> String:
        return "P:" + self.name

interface Boxed[T]:
    func get() -> T

class IntCell:
    implements Boxed[int]
    var v: int = 7
    func get() -> int:
        return self.v

func main() -> void:
    var n: Named = Person.new()
    print(n.label())        # P:p
    n.name = "q"
    print(n.name)           # q
    var b: Boxed[int] = IntCell.new()
    print(b.get())          # 7
```

```text
P:p
q
7
```

- 接口可以 `extends I1, I2, ...`（父接口闭包、泛型实参替换）；不能 `extends` 类，类也不能 `extends` 接口。类用 `implements I1, I2` 一次列出多个接口。
- 方法要求：实现类的公开实例方法（自身/继承/trait 复制）签名兼容即可（参数个数与类型相同、返回协变）；找不到报 `InterfaceNotSatisfied`，找到但不兼容报 `InterfaceImplementationMismatch`。
- 属性要求：必须由公开实例字段满足，类型严格相同。接口属性要求的名字不能以 `_` 开头（`InvalidInterfaceMember`）；以 `_` 开头的字段也不能用来满足属性要求。
- **显式实现**：`func IFoo.method(...) -> T: ...` 写在类体里，只通过接口类型可见（类类型上调用不到），优先于公开方法；可被继承，子类可用同名的 `func IFoo.method` 覆盖。一个显式实现只满足它声明的那个接口方法。
- 接口类型的值就是实现类的对象：类实例可隐式赋给其实现的接口（含父接口）；接口值可在 `var x: Named = obj` 后调用方法/读写属性，运行期按实际类**动态分派**。接口也可作容器元素、泛型实参、类型参数上界；`IFoo?` 可空并按既有 `!= null` 规则收窄。
- `x is IFoo` / `x as IFoo`：源为 `any`、类或接口时按实现闭包做运行期检查；`as` 只在源与目标有关联时静态合法；目标带类型实参（`Boxed[int]`）时源必须是 `any`，运行期只看原始接口（`is Boxed[int]` 与 `is Boxed[String]` 同真）。
- 接口不能 `.new()`（`InstantiateInterface`）；接口名不能作值；同一原始接口在一个类、接口或父接口的实现闭包内只能有一种实例化（`DuplicateInterface`）。

## 约定与边界

- **泛型类/接口必须写足类型实参**；裸写 `Box` 报 `TypeArgumentCount`。
- `is`/`as` 的目标不能含当前作用域的类型参数（`is T` 报 `InvalidTypeTest`）；要把 `any` 变成泛型实例可以写 `a as Box[int]`（源必须是 `any`，运行期只检查原始类）。
- 泛型**异常类**、异常类的 `abstract` / `uses` / `implements` 组合目前被拒绝（`UnsupportedExceptionClass`）：用户异常类仍保持 message-only 规范形状（见[异常处理](/docs/exceptions/)）。
- trait 只能按块式声明在模块顶层；类级或 trait 级 `enum` 成员不在当前范围（解析错误）。
- 接口**没有**默认方法体、`static`/`const`/`enum` 成员；接口方法不能声明自有类型参数（`TypeParamNotAllowed`）。
- 通过 `uses` 继承 trait 时，子 trait 重新声明的同名 `const` 只有类型与值都相同才兼容，否则报 `TraitMemberConflict`；两个并列 trait 提供同名 `const` 时，即使类型与值都相同也报 `TraitMemberConflict`。
- `Callable` 可作泛型实参，`[T: Callable]` 上界可以动态调用。相关能力见[函数值、lambda 与闭包](/docs/closures/)。
- 泛型类/接口可以声明 signal：参数中的类型参数会按类型实参替换到签名里，运行期沿用类型擦除。详见[signal 信号](/docs/signal/)。
- `Task[T]` 可以作类型实参（例如 `Array[Task[int]]`），泛型函数与泛型方法也可以是协程；`std.async` 的 `spawn[T](...)` 是必须显式写出类型实参的泛型内建。详见[异步](/docs/async/)。
- 以下能力不在当前范围内：注解与 AI 相关能力、`Object` 根类型。

## 常见诊断速查

| 诊断码 | 含义 |
|---|---|
| `TypeArgumentCount` | 类型实参缺失/多写/少写，或对非泛型目标写了实参（没有推断） |
| `TypeArgumentBoundMismatch` | 类型实参不满足声明的上界 |
| `TypeParamNameConflict` / `TypeParamBoundCycle` / `InvalidTypeParamBound` | 类型参数重名/遮蔽、上界循环、上界不是允许的具体类型 |
| `ClassTypeParamInStaticMember` | 在静态成员中使用了类级类型参数 |
| `InvalidTypeParamUse` | 把类型参数当值用（`T.new()` 等） |
| `InstantiateAbstractClass` / `UnimplementedAbstractMethod` | 实例化抽象类、具体类缺少抽象方法实现 |
| `AbstractMethodNotAllowed` / `InvalidAbstractMethod` | 非抽象类/trait 的无体方法、非法抽象方法形态 |
| `TraitMemberConflict` / `TraitUseCycle` / `DuplicateTraitUse` / `UnknownTrait` | trait 成员冲突、uses 环、重复 uses、未知 trait |
| `InvalidTraitUse` | 把 trait 名当类型/值使用 |
| `InterfaceNotSatisfied` / `InterfaceImplementationMismatch` | 接口方法/属性没有实现，或实现签名/类型不兼容 |
| `InvalidExplicitInterfaceImplementation` | 显式实现的结构错误（接口未实现、方法不存在、static 等） |
| `InstantiateInterface` / `InvalidInterfaceMember` / `InvalidInterfaceParent` / `InvalidImplementedType` | 实例化接口、非法接口成员名、非法 extends/implements 目标 |
| `DuplicateInterface` / `InterfaceMemberConflict` | implements 重复/多实例化、接口闭包内成员同名 |
| `UnsupportedExceptionClass` | 泛型异常类或异常类的抽象/trait/接口组合 |
| `TypeParamNotAllowed` | 在不允许自有类型参数的位置声明了类型参数（如接口方法） |

## 进一步阅读

- [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)：抽象类、trait、interface 与泛型的完整练习
- [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)：泛型 signal 与模式匹配
- [教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)：跨模块使用 trait 与泛型
- [类与继承](/docs/classes/)：普通类、`_init`、`super` 与重写
- [异常处理](/docs/exceptions/)：用户异常类的规范形状
- [上下文管理 with](/docs/with/)：抽象类、泛型类与 trait 钩子都可以作管理器
- [模式匹配 match / case](/docs/match-case/)：模式与泛型、抽象的配合
- [调用语法](/docs/call-syntax/)：默认参数、关键字、varargs、`out` 与展开
