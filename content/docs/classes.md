---
title: 类与继承
description: 学习 Jadeer 的 class、_init、字段、方法、单继承、虚分派、静态成员与枚举。
section: 语言指南
order: 5
updated: 2026-12-21
---

Jadeer 的对象模型以类为核心：字段保存状态，`_init` 负责构造，实例方法通过 `self` 访问对象，单继承配合虚分派提供运行时多态。更复杂的抽象由[抽象类、trait 与 interface](/docs/generics-traits-interfaces/)补充。

:::note 实现路径 · 2026-12-21
本页完整语义由 Rust 参考实现（`jadeer`）支持。当前自举编译器已覆盖普通非泛型类、单继承、`_init`/`C.new` 与实例字段/方法的常用子集；实例字段必须在声明处有初始化器，`super`、`static` 成员、类内 `const`、泛型、abstract/trait/interface 以及方法默认/varargs/out 参数等尚未被自举编译器覆盖。原生 VM 已具备对象、类、方法表与静态槽等底层能力。
:::

## 类、字段与构造

```jadeer
class Player:
    var hp: int = 100
    var name: String = ""

    func _init(name: String, hp: int = 100) -> void:
        self.name = name
        self.hp = hp

    func hurt(n: int) -> int:
        self.hp = self.hp - n
        return self.hp

func main() -> void:
    var p: Player = Player.new("Milo", 50)
    print(p.hurt(10), p.hp)
```

输出为 `40 40`。要点：

- 类写作 `class Name:`；实例通过 `ClassName.new(...)` 创建。
- 构造函数是名为 `_init(...) -> void` 的实例方法；没有 `_init` 的类拥有默认无参构造。
- 实例方法不显式声明 `self`，但在方法体内可以访问它。
- 非空字段必须有初始化器，或在 `_init` 中被确定赋值；可空字段要默认 `null` 时必须写 `= null`。
- 字段与方法默认公开；以 `_` 开头的成员表示私有约定，跨模块访问会受到语义检查限制。
- 对象是引用语义：把对象赋给另一个变量或传入函数，会共享同一个实例。

## 单继承、super 与虚分派

```jadeer
class Animal:
    var name: String = ""

    func _init(name: String) -> void:
        self.name = name

    func speak() -> String:
        return "?"

class Dog:
    extends Animal

    func _init(name: String) -> void:
        super._init(name)

    func speak() -> String:
        return "woof"

func main() -> void:
    var a: Animal = Dog.new("Rex")
    print(a.speak())
```

输出 `woof`，因为 `a.speak()` 按运行时实际类型虚分派。

规则：

- 只支持单继承。`extends Base` 写在类体头部的最前面。
- 子类构造函数通常用 `super._init(...)` 初始化基类部分；`super` 只在实例方法内可用。
- 子类可以覆写方法，签名必须兼容：参数数量、类型、名称、默认值存在性与返回协变均按覆写规则检查，不兼容会产生 `OverrideSignatureMismatch` 等诊断。
- 子类同样可以继续声明字段、静态成员与类级常量/枚举。

## 静态成员与类级 const / enum

```jadeer
class Counter:
    static var total: int = 0
    const STEP: int = 1
    enum Mode { FAST, SLOW }

    static func describe() -> String:
        return "counter"

func main() -> void:
    print(Counter.describe())
    var m: Counter.Mode = Counter.Mode.FAST
    print(Counter.STEP, m)
```

- `static var` 必须有初始化器，并按类存储；通过 `Counter.total` 访问。
- `static func` 不依赖实例。静态方法**不能**使用类级类型参数；如果它是泛型方法，只能使用自己声明的类型参数。
- 类内可以声明 `const` 与 `enum`，通过 `Class.CONST`、`Class.Enum.Member` 访问。

## 枚举

```jadeer
enum Color { RED, GREEN = 3, BLUE }

func main() -> void:
    var c: Color = Color.GREEN
    print(c == Color.GREEN)
    print(c)
```

- 枚举成员按声明顺序取值；没有显式值时从 `0` 递增，显式指定后后续成员继续递增。上面 `GREEN` 的底层值是 `3`，`BLUE` 是 `4`。
- 枚举是**名义类型**：不同枚举即使成员同名也不相等。
- 枚举打印为 `Color.GREEN` 这样的限定形式；优先用它做类型安全比较，不要依赖枚举与 `int` 的隐式互转。
- 枚举可以用于 `match`；模式必须覆盖所有情况，或提供不可失败的兜底分支。
- 类内枚举的类型写作 `ClassName.EnumName`。

## 类体头部的三个关键词

在类体成员之前，可以依次使用：

| 关键词 | 含义 | 是否形成类型 |
|---|---|---|
| `extends Base` | 继承一个基类，获取其字段与方法 | 是，单继承 |
| `uses TraitName` | 把一个 trait 的成员复制进当前类 | trait 不是类型；可用 `is TraitName` 测试 |
| `implements I1, I2` | 承诺实现一个或多个 interface | 是，interface 可用于变量、参数与返回值标注 |

```jadeer
class Puppy:
    extends Dog
    uses Loud
    implements Named
```

`extends`、`uses`、`implements` 的具体规则与组合方式，在[泛型、trait 与 interface](/docs/generics-traits-interfaces/)中展开。

## 对象模型的边界

- 支持类级 `const`/`enum`，不支持运算符重载或自定义 `_to_string`。
- 没有 `Object` 根类型，因此不能写 `var x: Object` 或把 `Object` 当作泛型上界。
- 没有 static nested class、包级访问修饰符、多重继承或接口默认构造等机制。
- 没有匿名类、lambda 或嵌套函数声明；行为复用通过方法、继承、trait 与 `Callable` 组合。

## 下一步

阅读[泛型、trait 与 interface](/docs/generics-traits-interfaces/)，学习如何用显式类型实参、抽象类、混入和接口组合出更灵活的模型。
