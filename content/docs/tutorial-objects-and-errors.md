---
title: 教程 4：类、抽象与异常处理
description: 用类、继承、抽象类、trait、接口、泛型、异常和 with 把 WordLab 改造成对象化、可校验、会清理资源的报告器。
section: 入门
order: 6
navKey: docs
updated: 2026-12-25
---

这是「从词频统计到 WordLab」六篇教程的第四篇。前三篇里，程序从左到右由函数、容器和闭包驱动：读文件、切词、统计、过滤。这一篇把同一件事重新组织成**对象**：用类封装文档与报告，用抽象类、trait 和接口给导出器留下扩展点，用用户异常拒绝坏输入，再用 `with` 保证进入和退出总是成对发生。

本篇内容比前三篇多，建议分两次读：T4-1 到 T4-8 讲对象与抽象，T4-9 到 T4-14 讲异常与资源清理；最后 T4-15 把它们合起来。

## 你将学到什么

完成本篇后，你可以：

- 定义带字段、方法、`_init` 构造器的类，区分实例成员、静态成员和类常量，并让子类覆写父类方法、通过基类类型触发动态分派。
- 用 `enum`、`is` / `is not` / `as`、可空类型与类型收窄，在对象世界里做出安全的分支判断。
- 定义 `abstract class`、`trait` + `uses`、`interface` + `implements`，分清“成员复制”“接口约定”和“继承”各自的作用。
- 写泛型类、泛型函数和泛型方法，理解显式类型实参、上界和类型擦除。
- 用 `try` / `except` / `else` / `finally` 与三种 `raise` 形态处理语言异常，区分用户异常类、宿主异常和虚拟机错误。
- 用 `with` 与 `_enter` / `_exit` 做异常安全的清理，并处理多管理器、异常抑制与替换。
- 把前面的能力组合成一个对象化报告器：`WordLab v4`。

可以配合这些参考页阅读：[类与继承](/docs/classes/)、[异常处理](/docs/exceptions/)、[上下文管理 with](/docs/with/)、[泛型与抽象类型](/docs/generics-abstractions/)、[函数值、lambda 与闭包](/docs/closures/)。

## 前置条件

- 已完成本系列的前三篇：[教程 1：词频统计](/docs/tutorial-wordcount/)、[教程 2：类型、容器与可空安全](/docs/tutorial-collections-and-null-safety/)、[教程 3：函数、调用语法与闭包](/docs/tutorial-functions-and-calls/)。
- 会用统一命令 `jadeer run`、`jadeer check` 编译并运行一个 `.jde` 文件。
- 会读写 `Array`、`Dictionary`、`Set` 和 `T?`，知道 `if x != null:` 会在局部变量上做流敏感收窄。

本篇的所有命令都在同一个练习目录 `wordlab` 中执行（教程 1 建过同名目录就继续用它，没有就新建一个空目录）。如果 `jadeer` 不在 PATH 中，请把它换成你的可执行文件完整路径。示例文件名都带 `t4-` 前缀，保存在 `wordlab` 目录里；每一步都是可以独立运行或保存的完整程序。

## 最终效果

这一篇结束时，你会得到 `t4-15-report.jde`：它读取同一份 `sample.txt`，用 `Document`、`Report`、`Exporter` 这些对象生成排序后的词频报告；在 `with TraceScope` 的包围下运行，打印进入与退出；随后再故意校验一份空文档，用用户异常 `ValidationError` 接住错误。

先在 `wordlab` 目录里准备好输入文件（UTF-8、无 BOM）：

```powershell
[IO.File]::WriteAllText("$PWD\sample.txt", "the quick brown fox`nthe lazy dog`nthe end`n", [Text.UTF8Encoding]::new($false))
```

最后运行：

```powershell
jadeer run .\t4-15-report.jde
```

会得到下面的输出（现在只是预览，完整的类和函数会在 T4-15 出现）：

```text
enter report
scope report
title WordLab v4 lines 9
== plain ==
report sample
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
words 9
tags: report,v4
plain rows 8
report ok
finally done
exit report
format true
empty-title null
enter empty-check
exit-with empty-check empty document: empty
caught: empty document: empty
```

---

## T4-1 类、实例与字段

**目标**：把一组相关的数据和行为放进同一个类，创建实例，并通过方法读写字段。

`class` 定义一个类；类体里的 `var` 是**字段**，`func` 是**方法**。用 `类名.new(...)` 创建实例。字段必须有初始值——即使你打算在 `_init` 里立刻改写它。方法里的 `self` 指向当前实例。

把下面的完整程序保存为 `t4-01-profile.jde`：

```jadeer title="t4-01-profile.jde"
class Profile:
    var name: String = "Jadeer"
    var nickname: String? = null
    var age: int? = null
    var language: String = "Chinese"

    func _init(name0: String) -> void:
        self.name = name0

    func intro() -> String:
        return "我是" + self.name

    func has_nickname() -> bool:
        return self.nickname != null

func main() -> void:
    var p: Profile = Profile.new("Ada")
    print(p.intro())
    p.name = "Grace"
    print(p.intro())
    print("nickname", p.nickname, p.has_nickname())
    p.nickname = "Amazing Grace"
    print("nickname2", p.nickname, p.has_nickname())
    p.age = 30
    var age_now: int? = p.age
    if age_now != null:
        print("age", age_now + 1)
    var intro_fn: Callable = p.intro
    print("call", intro_fn())
```

运行：

```powershell
jadeer run .\t4-01-profile.jde
```

预期输出：

```text
我是Ada
我是Grace
nickname null false
nickname2 Amazing Grace true
age 31
call 我是Grace
```

逐段看：

- `Profile.new("Ada")` 先执行字段初始化器（`name` 默认是 `"Jadeer"`，`nickname` 是 `null`，`age` 是 `null`），再调用 `_init(name0)`。在 `_init` 里 `self.name = name0` 把它改成 `"Ada"`。
- `var p: Profile = Profile.new("Ada")` 声明的是 `Profile` 类型；字段默认是**公开**的，所以 `p.name = "Grace"` 可以直接从类外改，`p.intro()` 会读到新值。
- `func intro() -> String` 是实例方法；调用 `p.intro()` 时，`self` 就是 `p`。方法可以读 `self.name`，也可以用 `p.intro()` 的返回值拼字符串。
- `nickname: String? = null` 表示这个字段可能没有值。`p.nickname` 的类型仍是 `String?`，可以 `print`，也可以先 `== null` 判断。
- `has_nickname()` 在方法里只做判断，不改变字段类型。**可空字段不会因为你在别处检查过就自动收窄**：`if p.age != null: print(p.age + 1)` 会报 `InvalidOperator`。要参与算术，先把值放进局部变量 `var age_now: int? = p.age`，再用 `if age_now != null:` 让编译器收窄。
- 最后一行把绑定方法存进 `Callable`：`var intro_fn: Callable = p.intro`。之后 `intro_fn()` 仍绑定 `p`，所以读出的是修改后的 `"Grace"`。直接调用与取成函数值的差别见 T4-4。
- 类实例本身不能用 `print` 直接打印（会得到 `EmitError`）。需要展示对象时，写一个返回 `String` 的方法（这里的 `intro()` 就是例子），或者逐个打印公开字段。枚举值同样不能直接打印。
- **局部变量可以省略类型标注，让编译器从初值推断。** 例如 `var count = 0`、`const LIMIT = 3` 都是合法的；`var count: int = 0` 也一样。`var x = null` 会被推成 null 类型（之后赋 `int` 才报 `TypeMismatch`），不是推断失败。本篇为了看清类型，示例大多显式写出类型。**函数参数应当写明类型**：当前编译器对漏写并不总是拒绝，但缺类型的形参类型未知，简单用法可能碰巧通过，稍复杂就可能编译失败（例如把它交给 `print` 会在 emit 阶段得到 `EmitError`）；不要依赖这种写法。lambda 与 signal 的参数仍必须显式类型；函数返回类型省略时为 `void`，在 `void` 函数里返回值会报 `ReturnTypeMismatch`。泛型类型实参也仍然必须显式写出（T4-8 会看到 `TypeArgumentCount`）。一旦局部变量由初值推成 `int`，再赋 `1.5` 会报 `TypeMismatch`，所以推断不等于任意换类型。

:::warning 字段必须带初始值
`var name: String` 没有初始值会报 `UninitializedField`。即使 `_init` 里一定会赋值，也必须给字段一个初值；`null` 也是一个合法的初值（类型要写成 `T?`）。
:::

**检查点**：应看到 6 行输出；前两行是 `我是Ada` 和 `我是Grace`，最后一行 `call 我是Grace`。如果不同，先核对 `_init` 是否被 `Profile.new("Ada")` 调用，以及是否在 `intro_fn` 之前又改了 `p.name`。

---

## T4-2 构造器与 self

**目标**：用 `_init` 接收创建参数，理解字段初始化和构造器调用链的先后顺序。

构造器就是名为 `_init` 的实例方法，`new(...)` 的参数原样传给它。子类构造器用 `super._init(...)` 调用父类构造器。把下面的程序保存为 `t4-02-constructors.jde`：

```jadeer title="t4-02-constructors.jde"
class Animal:
    var label: String = "animal"
    var legs: int = 4

    func _init(legs0: int) -> void:
        print("Animal init", self.label, self.legs)
        self.legs = legs0

    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    var name: String = "dog"

    func _init(name0: String, legs0: int) -> void:
        super._init(legs0)
        self.name = name0
        print("Dog init", self.name, self.legs)

    func speak() -> String:
        return "汪"

class Puppy:
    extends Dog

    func _init(name0: String) -> void:
        super._init(name0, 4)

    func speak() -> String:
        return super.speak() + "!"

func main() -> void:
    var p: Puppy = Puppy.new("Pup")
    print("speak", p.speak())
    var d: Dog = Dog.new("Rex", 3)
    print("dog", d.name, d.legs, d.speak())
```

```powershell
jadeer run .\t4-02-constructors.jde
```

```text
Animal init animal 4
Dog init Pup 4
speak 汪!
Animal init animal 4
Dog init Rex 3
dog Rex 3 汪
```

输出里最值得看的是顺序：

1. 创建 `Puppy.new("Pup")` 时，先执行整条继承链上的字段初始化器（`Animal.legs = 4`、`Dog.name = "dog"` 等），然后才进入最派生类 `Puppy` 的 `_init`。
2. `Puppy._init` 调用 `super._init(name0, 4)`，进入 `Dog._init`；`Dog._init` 又调用 `super._init(legs0)`，进入 `Animal._init`。这时 `self.legs` 还是字段初值 `4`，`self.label` 是 `"animal"`。`Animal._init` 打印并改 `legs`；返回 `Dog._init` 后，`self.name = "Pup"`，再打印 `Dog init Pup 4`。
3. 从 `Dog._init` 返回后，才回到 `Puppy._init` 的下一句。`Puppy._init` 没有自己的字段要设置，于是构造结束。
4. 接着 `Puppy.speak()` 调用 `super.speak()`：`Dog.speak()` 返回 `"汪"`，加上 `"!"` 得到 `"汪!"`。

需要记住的规则：

- 如果祖先链里定义过 `_init`，子类的 `_init` 中必须**至少出现一次** `super._init(...)`。编译器只看语法：写两次会报 `DuplicateSuperInit`，完全不写会报 `MissingSuperInit`；它不会按 `if` 分支判断某条路径是否调用。
- `super._init(...)` 不会重新执行字段初始化器；字段初始化器只在创建对象时执行一次，而且先于最派生类的 `_init`。
- 子类没有自己的 `_init` 时，可以使用继承来的构造器。接下来的 `SubCounter` 就是这种写法：`class SubCounter: extends Counter` 没有 `_init`，却可以直接 `SubCounter.new(30)`。
- `self` 只能在实例方法和 `_init` 中使用；静态方法没有 `self`，也不能用 `super`。

:::tip 构造器的写法
`func _init(name0: String) -> void:` 的返回类型必须是 `void`。参数名（`name0`）故意与字段名（`name`）错开，是为了在函数体里用 `self.name = name0` 明确区分二者。
:::

**检查点**：应看到两段构造日志和最后的 `dog Rex 3 汪`。如果 `Animal init` 打印的 `legs` 是 `0`，说明你把字段初值删掉了或把它改成别的位置；字段必须在类体里初始化，而不是靠 `_init` 才存在。

---

## T4-3 枚举、静态成员与类常量

**目标**：用枚举表示有限的取值，用 `static var` / `static func` 管理类级别的状态，用类内 `const` 声明编译期常量。

把下面的程序保存为 `t4-03-counter-enum.jde`：

```jadeer title="t4-03-counter-enum.jde"
enum Status { Idle = 0, Running = 1, Done = 2 }

class Counter:
    static var total: int = 0
    const STEP: int = 2
    var value: int = 0

    static func bump() -> void:
        total += 1

    func _init(start: int) -> void:
        self.value = start
        Counter.bump()

    func add() -> int:
        self.value += Counter.STEP
        return self.value

class SubCounter:
    extends Counter

func main() -> void:
    var c1: Counter = Counter.new(10)
    var c2: Counter = Counter.new(20)
    print("counter", c1.add(), c2.add(), Counter.total, Counter.STEP)
    var s: SubCounter = SubCounter.new(30)
    print("sub", s.add(), Counter.total, SubCounter.total)
    var st: Status = Status.Running
    print("enum", st == Status.Running, st != Status.Done, Status.Idle != Status.Running)
```

```powershell
jadeer run .\t4-03-counter-enum.jde
```

```text
counter 12 22 2 2
sub 32 3 3
enum true true true
```

- `enum Status { Idle = 0, Running = 1, Done = 2 }` 定义了一个枚举类型。`Status.Running` 的类型是 `Status`，不是 `int`；可以用 `==` / `!=` 比较，不能拿整数直接代替。没有写整数值的成员会依次取值；示例中的值只是为了说明可以显式写出。
- `static var total: int = 0` 属于 `Counter` 这个类，而不是某个实例。`Counter.bump()` 是静态方法：没有 `self`，可以直接用裸名 `total`，也可以用 `Counter.total`。`c1`、`c2` 和 `s` 的创建都调用了 `Counter.bump()`，所以最终 `Counter.total` 为 `3`。
- 静态字段按**声明它的类**保存。`SubCounter` 继承 `Counter`，`SubCounter.total` 与 `Counter.total` 是同一份，所以输出里两个都是 `3`，不会各有一份。
- `const STEP: int = 2` 是类内常量：它是编译期常量，没有运行期存储，不能赋值，也不能写成 `static const`。类内可以直接写 `Counter.STEP`，实例方法里改 `self.value += Counter.STEP`。
- 静态成员不能经实例访问：`c1.total` 会报 `StaticViaInstance`。静态方法也不参与虚分派，不能访问实例字段。
- 枚举值不能直接 `print`（`EmitError`）；要显示它，用 `==` / `!=` 做判断，或者写一个返回 `String` 的函数。

:::warning 枚举与整数
`Status.Running` 不能赋给 `int`，`1` 也不能当作 `Status` 使用。需要整数值时，显式写一个 `func code_of(s: Status) -> int` 之类的映射函数；不要靠“枚举底层是整数”的假设。
:::

**检查点**：输出应为 `counter 12 22 2 2`、`sub 32 3 3`、`enum true true true`。如果 `Counter.total` 是 `2` 或 `SubCounter.total` 是 `1`，检查是不是把 `static var` 写成了实例字段，或给 `SubCounter` 单独声明了 `total`。

---

## T4-4 继承、覆写、多态与 super

**目标**：让子类覆写方法，通过基类类型调用时动态分派到实际类的方法；用 `super` 复用祖先实现；分清直接调用与方法引用。

把下面的程序保存为 `t4-04-inheritance.jde`：

```jadeer title="t4-04-inheritance.jde"
class Animal:
    var legs: int = 4

    func _init(legs0: int) -> void:
        self.legs = legs0

    func speak() -> String:
        return "..."

    func describe() -> String:
        return "legs=" + String(self.legs) + " sound=" + self.speak()

class Dog:
    extends Animal
    var name: String = ""

    func _init(name0: String, legs0: int) -> void:
        super._init(legs0)
        self.name = name0

    func speak() -> String:
        return "汪"

class Puppy:
    extends Dog

    func _init(name0: String) -> void:
        super._init(name0, 4)

    func speak() -> String:
        return super.speak() + "!"

func main() -> void:
    var a: Animal = Dog.new("Rex", 4)
    print("dog", a.legs, a.speak(), a.describe())
    a = Puppy.new("Pup")
    print("puppy", a.legs, a.speak(), a.describe())
    print("types", a is Dog, a is Animal, a is not Puppy)
    var d: Dog = a as Dog
    print("name", d.name)
    var virtual_fn: Callable = a.speak
    print("direct", a.speak(), "bound", virtual_fn())
```

```powershell
jadeer run .\t4-04-inheritance.jde
```

```text
dog 4 汪 legs=4 sound=汪
puppy 4 汪! legs=4 sound=汪!
types true true false
name Pup
direct 汪! bound ...
```

- `class Dog: extends Animal` 的单继承写在类体内。`Dog` 得到 `legs`、`describe()`，并覆写 `speak()`。`Puppy` 再覆写 `speak()`，用 `super.speak()` 复用 `Dog` 的实现。
- `var a: Animal = Dog.new("Rex", 4)` 之后 `a.speak()` 调用的是 `Dog.speak()`；把 `a` 指向 `Puppy` 后，同一个表达式调用 `Puppy.speak()`。这就是**动态分派**。
- `Animal.describe()` 里的 `self.speak()` 也按实际类分派：`a.describe()` 在 `Dog` 实例上得到 `sound=汪`，在 `Puppy` 实例上得到 `sound=汪!`。
- `super.speak()` 调用的是“祖先链上最近的 `speak` 实现”，但接收者仍是当前 `self`。`super` 只能作方法调用的接收者：`super.speak()`、`super._init(...)` 合法；`super.x`、把 `super` 当值、在静态方法或顶层使用都不合法。
- `a is Dog`、`a is Animal`、`a is not Puppy` 检查运行期类型；`a as Dog` 得到 `Dog` 类型的值，`d.name` 可读。`as` 之前应先用 `is` 确认（原因见 T4-5）。
- 最后一行对比两种调用：`a.speak()` 是**直接调用**，按对象的实际类分派，得到 `汪!`；`var virtual_fn: Callable = a.speak` 取的是绑定的方法引用，它在静态类型 `Animal` 上解析，绑定的是 `Animal.speak`，所以 `virtual_fn()` 输出 `...`（接收者仍是那个 `a`）。第三篇已经讲过这个差别，这里在继承层次上再确认一次：**要动态分派就写直接调用**。
- 字段名、签名兼容等约束：子类字段不能与父类字段同名；覆写方法要与父类签名兼容，否则会得到相关的语义诊断。`extends` 的父类写在子类体内的独立一行。

:::warning super._init 的出现次数
如果父类有 `_init`，子类 `_init` 中必须出现至少一次 `super._init(...)`。在 `if` 中写一次、另一条路径不写是不行的；写两次也会被拒绝。需要分支时，把 `super._init(...)` 放在分支之前。
:::

**检查点**：应看到 `dog 4 汪 legs=4 sound=汪`、`puppy 4 汪! legs=4 sound=汪!`、`types true true false`、`name Pup`，最后一行是 `direct 汪! bound ...`。

---

## T4-5 类型测试、as 与类型收窄

**目标**：用 `is` / `is not` 判断运行期类型，在分支里使用收窄后的成员；只对已确认的值使用 `as`。

把下面的程序保存为 `t4-05-type-tests.jde`：

```jadeer title="t4-05-type-tests.jde"
class Animal:
    func speak() -> String:
        return "..."

class Dog:
    extends Animal
    var name: String = "Rex"

    func speak() -> String:
        return "汪"

class Cat:
    extends Animal
    func speak() -> String:
        return "喵"

func describe(a: Animal) -> String:
    if a is Dog:
        return "dog:" + a.name
    if a is not Cat:
        return "other:" + a.speak()
    return "cat:" + a.speak()

func main() -> void:
    var a: Animal = Dog.new()
    print(describe(a), describe(Cat.new()), describe(Animal.new()))
    var v: any = a
    print("any", v is Dog, v is Cat)
    if v is Dog:
        var d: Dog = v as Dog
        print("name", d.name)
    var not_callable: any = 5
    var c: Callable? = not_callable as Callable?
    print("callable?", c == null)
    var nullable: Dog? = null
    print("nullable", nullable == null)
```

```powershell
jadeer run .\t4-05-type-tests.jde
```

```text
dog:Rex cat:喵 other:...
any true false
name Rex
callable? true
nullable true
```

- `describe(a: Animal)` 接收基类值。在 `if a is Dog:` 分支内，`a` 被收窄成 `Dog`，因此可以读 `a.name`；离开分支后恢复为 `Animal`。`if a is not Cat:` 是同一测试的否定；这个分支仍调用 `Animal` 的公共方法 `speak()`（动态分派），不会因为“不是 Cat”就自动得到别的具体子类类型。
- `var v: any = a` 之后，`v is Dog` 是运行期类型判断。`any` 不参与静态成员检查，需要先用 `is` 判断、再 `as` 得到具体类型，才能访问 `Dog` 的字段。
- `var c: Callable? = not_callable as Callable?` 是可空的 `as`：值不是 `Callable` 时得到 `null`，不会让程序崩溃。这是少数适合把 `as` 结果直接当“可能失败”来用的地方。
- `nullable: Dog? = null` 演示可空类型；`nullable == null` 为真。可空值在 `!= null` 之后才能在分支内调用成员；字段上的可空值需要先转成局部变量（见 T4-1）。
- `is` 可用于类、枚举、接口、`Callable` 和异常类；`is not` 是它的否定。`is Callable?` 这类带问号的目标目前不支持，会报 `InvalidTypeTest`。

:::danger 不要依赖失败的 as
`as` 不是异常处理机制。把 `Cat` 实例 `as Dog` 的当前实测结果是抛出宿主异常 `HostRange`（未捕获时以 `Uncaught HostRange: str.at: range` 终止，退出码 1），`except TypeError` 也接不住；捕获它要写 `except HostError` / `except HostRange`。对 `any` 中的值做标量 `as int` 类型不符时才是可捕获的 `TypeError`。因此本篇统一要求：**先用 `is` 确认，再写 `as`**；可空转换用 `as Callable?` 并检查 `null`。不要依赖 `try` 住 `as` 失败的路径。
:::

**检查点**：应看到 `dog:Rex`、`cat:喵`、`other:...`；最后两行是 `callable? true`、`nullable true`。`as` 不是 `int("42")` 那样的类型转换函数：字符串转数字用 `int(...)` / `float(...)`，见[标准库](/docs/stdlib/)。

---

## T4-6 字段中的容器

**目标**：把 `Dictionary`、`Set`、`Array` 作为字段，在方法中读取、修改，并理解字段容器是同一对象的引用。

把下面的程序保存为 `t4-06-containers.jde`：

```jadeer title="t4-06-containers.jde"
class Student:
    var scores: Dictionary[String, int] = {}
    var tags: Set[String] = {}
    var history: Array[int] = []

    func add_score(subject: String, score: int) -> void:
        self.scores[subject] = score
        self.history.append(score)

    func total() -> int:
        var sum: int = 0
        for subject in self.scores:
            sum += self.scores[subject]
        return sum

    func average() -> float:
        if len(self.history) == 0:
            return 0.0
        return float(self.total()) / float(len(self.history))

func main() -> void:
    var s: Student = Student.new()
    s.add_score("语文", 90)
    s.add_score("数学", 95)
    s.tags.add("优秀")
    print("student", s.total(), len(s.tags), s.tags)
    print("scores", s.scores, "history", s.history, "average", s.average())
    s.scores["语文"] = 92
    print("updated", s.total(), s.scores["语文"])
```

```powershell
jadeer run .\t4-06-containers.jde
```

```text
student 185 1 {'优秀'}
scores {'语文': 90, '数学': 95} history [90, 95] average 92.5
updated 187 92
```

- `var scores: Dictionary[String, int] = {}`、`var tags: Set[String] = {}`、`var history: Array[int] = []` 用字段的类型决定空字面量的种类；`{}` 在字典字段和集合字段里分别被消歧。
- `add_score` 里 `self.scores[subject] = score` 写入字典；`self.history.append(score)` 修改数组；`self.tags.add("优秀")` 来自类外部也一样：`s.tags` 是一个 `Set[String]`，可以直接调用方法。字段容器没有被复制，类外和类内看到的是同一个对象。
- `total()` 用 `for subject in self.scores:` 遍历**键**，再用 `self.scores[subject]` 取次数；`len(self.tags)` 是集合大小。
- 更新已有键：`s.scores["语文"] = 92`。如果要用 `+=` 累加而键可能不存在，先写 `counts[w] = counts.get(w, 0) + 1`，不要直接对缺失键 `+=`（会触发虚拟机 `not-found` 错误）。
- 空字面量必须能从上下文确定类型；字段声明里的 `{}` 和 `[]` 由字段类型消歧。局部写 `var x = {}` 无法从右侧推断容器类型，会报 `EmptyContainerTypeUnresolved`；`var xs = []` 会报 `ArrayElementTypeUnresolved`。给 `var x: Dictionary[String, int] = {}` 或 `var xs: Array[int] = []` 写出类型即可。

**检查点**：应看到 `student 185 1 {'优秀'}`、`scores {'语文': 90, '数学': 95} history [90, 95] average 92.5`、`updated 187 92`。字典与集合的打印保持插入顺序；`Set` 的显示是 `{...}`，空集合显示为 `set()`。

---

## T4-7 抽象类、trait 与接口

**目标**：用 `abstract class` 定义只能继承、不能实例化的基类；用 `trait` 复制一组成员；用 `interface` 规定实现约定。

这一节用一个较长的完整程序，把三种抽象机制放在一起比较。保存为 `t4-07-abstractions.jde`：

```jadeer title="t4-07-abstractions.jde"
abstract class Shape:
    var name: String = "shape"

    func area() -> int

    func describe() -> String:
        return self.name + ":" + String(self.area())

class Rect:
    extends Shape
    var w: int = 0
    var h: int = 0

    func _init(w0: int, h0: int) -> void:
        self.name = "rect"
        self.w = w0
        self.h = h0

    func area() -> int:
        return self.w * self.h

trait Loud:
    var word: String = "hi"

    func shout() -> String:
        return self.word + "!"

trait NamedTrait:
    uses Loud
    var prefix: String = "pre"

    func label() -> String:
        return self.prefix + ":" + self.shout()

interface Named:
    func label() -> String

interface GreeterIface:
    var prefix: String
    func greet(name: String) -> String

class Thing:
    uses NamedTrait
    implements Named
    var id: int = 0

class Formal:
    implements GreeterIface
    var prefix: String = "Dear"

    func greet(name: String) -> String:
        return self.prefix + " " + name

class Quiet:
    implements GreeterIface
    var prefix: String = "Hey"

    func GreeterIface.greet(name: String) -> String:
        return "!!" + name

class Box[T]:
    var items: Array[T] = []

    func put(x: T) -> void:
        self.items.append(x)

    func first_or(fallback: T) -> T:
        if len(self.items) > 0:
            return self.items[0]
        return fallback

class IntBox:
    extends Box[int]

func identity[T](x: T) -> T:
    return x

class Util:
    func pick[T](a: T, b: T) -> T:
        return a

func main() -> void:
    var s: Shape = Rect.new(3, 4)
    print("shape", s.area(), s.describe())
    var t: Thing = Thing.new()
    print("trait", t.label(), t is Loud, t is NamedTrait)
    var n: Named = t
    print("iface", n.label())
    var f: GreeterIface = Formal.new()
    var q: GreeterIface = Quiet.new()
    print("iface2", f.greet("Ada"), q.greet("Ada"), q.prefix)
    var b: Box[int] = Box[int].new()
    b.put(42)
    print("box", b.first_or(0))
    var ib: IntBox = IntBox.new()
    ib.put(7)
    print("intbox", ib.first_or(0), ib.items)
    print("generic", identity[String]("hi"), Util.new().pick[int](1, 2))
    var a: any = Box[int].new()
    print("erase", a is Box[String])
```

```powershell
jadeer run .\t4-07-abstractions.jde
```

```text
shape 12 rect:12
trait pre:hi! false true
iface pre:hi!
iface2 Dear Ada !!Ada Hey
box 42
intbox 7 [7]
generic hi 1
erase true
```

程序后半段还有泛型，留到 T4-8 讲；先看抽象机制：

**抽象类。** `abstract class Shape` 带字段 `name`、抽象方法 `func area() -> int`（没有函数体）和已实现的 `describe()`。`Rect extends Shape` 实现 `area()`。可以声明 `var s: Shape = Rect.new(3, 4)`，因为抽象类可以作为类型；但不能 `Shape.new()`（`InstantiateAbstractClass`）。具体子类若没有实现所有抽象方法，会报 `UnimplementedAbstractMethod`。抽象类可以有字段、构造器和静态成员；抽象方法也可能带参数和返回类型。

**trait 与 uses。** `trait Loud` 提供字段 `word` 和方法 `shout()`。`trait NamedTrait: uses Loud` 把 `Loud` 的成员组合进来，再加 `prefix` 与 `label()`。`class Thing: uses NamedTrait` 把这些成员**复制**进 `Thing`。因此 `Thing.new()` 直接拥有 `label()`、`prefix` 等成员，不需要通过某个“trait 对象”调用。要点：

- trait 的成员归使用类所有：每个 `uses` 它的类各自得到一份字段初始值、静态字段和常量；`is` 也不会因为“trait 用了另一个 trait”而沿链传递。输出 `trait pre:hi! false true` 中，`t is Loud` 是 `false`，`t is NamedTrait` 是 `true`——`Thing` 直接 uses 的是 `NamedTrait`，`Loud` 只是 `NamedTrait` 的 trait。
- trait 名不能当类型、值或 `as` 的目标用；trait 内不能写 `super` 和 `_init`。两个 trait 复制同名冲突成员会报 `TraitMemberConflict`，使用关系成环报 `TraitUseCycle`。
- trait 方法体内的 `self` 是 trait 视图；它可以调用 trait 内的成员，运行期再按使用类的实际对象动态分派。需要访问使用类特有成员时，把公共部分抽象到 trait 或基类，不要依赖 trait 视图直接访问外部字段。

**接口与 implements。** `interface Named` 声明 `func label() -> String`；`interface GreeterIface` 还声明了属性要求 `var prefix: String` 和一个方法。`Thing implements Named`，其中 `label()` 来自 trait 复制，正好满足约定。`Formal implements GreeterIface` 用普通公开方法 `greet` 和公开字段 `prefix` 满足；`Quiet implements GreeterIface` 用**显式实现** `func GreeterIface.greet(name: String) -> String:` 满足。`q.prefix` 仍是公开字段，可以读；`q.greet("Ada")` 通过接口类型调用，得到 `!!Ada`。接口要点：

- 接口值就是实现类的对象：`var n: Named = t`，`var f: GreeterIface = Formal.new()`。动态分派规则与继承相同。
- 显式实现只在对应接口类型上可见；同一个类如果有公开的普通方法，也可以同时满足接口（“普通实现”）。属性要求必须由公开实例字段满足，类型严格相同。
- 接口只能声明约定：没有默认方法、静态成员、字段实现，也不能 `Named.new()`（`InstantiateInterface`）。接口可以 `extends` 其他接口；不满足要求时分别得到 `InterfaceNotSatisfied`（缺少）或 `InterfaceImplementationMismatch`（签名不符）。
- 接口类型的值可以放进容器，也可以作为泛型实参或类型参数上界（T4-8）。`is` / `as` 可以检查接口；但 `as` 失败的处理仍遵循 T4-5 的警告。

**接口的继承、容器与可空。** 上面的 `Thing implements Named` 是单接口；接口还可以 `extends` 另一个接口，类也可以一次 `implements` 多个接口。下面的程序把接口继承、接口数组、可空接口、泛型实参与类型参数上界放在一起。保存为 `t4-07-interface-composition.jde`：

```jadeer title="t4-07-interface-composition.jde"
interface Named:
    func label() -> String

interface Tagged:
    extends Named
    func tag() -> String

interface Counted:
    func count() -> int

class Item:
    implements Tagged, Counted
    var name: String = "item"

    func _init(name0: String) -> void:
        self.name = name0

    func label() -> String:
        return self.name

    func tag() -> String:
        return "#" + self.name

    func count() -> int:
        return len(self.name)

class Shelf[T]:
    var items: Array[T] = []

    func put(x: T) -> void:
        self.items.append(x)

func describe(t: Tagged) -> String:
    return t.label() + ":" + t.tag()

func first_label[T: Named](x: T) -> String:
    return x.label()

func main() -> void:
    var it: Item = Item.new("ada")
    var t: Tagged = it
    var n: Named = it
    print("extends", t.label(), t.tag(), n.label())
    print("calls", describe(it), first_label[Item](it))
    var items: Array[Named] = []
    items.append(it)
    print("array", items[0].label())
    var maybe: Tagged? = it
    if maybe != null:
        print("nullable", maybe.label())
    var shelf: Shelf[Named] = Shelf[Named].new()
    shelf.put(it)
    print("generic", shelf.items[0].label())
    print("tests", it is Named, it is Tagged, it is Counted)
    var any_it: any = it
    var as_tagged: Tagged = any_it as Tagged
    print("as", as_tagged.tag())
```

```powershell
jadeer run .\t4-07-interface-composition.jde
```

```text
extends ada #ada ada
calls ada:#ada ada
array ada
nullable ada
generic ada
tests true true true
as #ada
```

- `interface Tagged: extends Named`：实现了 `Tagged` 的 `Item` 也自动满足父接口 `Named`。`var t: Tagged = it` 与 `var n: Named = it` 两个引用指向同一个对象；`t.label()`、`t.tag()`、`n.label()` 都动态分派到 `Item` 的公开方法。
- `class Item: implements Tagged, Counted` 一次实现多个接口；`describe(t: Tagged)` 只依赖 `Tagged` 的成员，`is Named` / `is Tagged` / `is Counted` 都为真。
- `var items: Array[Named] = []` 与 `Shelf[Named]` 展示接口作为容器元素和泛型实参；`func first_label[T: Named](x: T)` 展示接口作为类型参数上界，调用时要写 `first_label[Item](it)`。`maybe: Tagged? = it` 是可空接口，`if maybe != null:` 后在分支里调用 `maybe.label()`。
- `var any_it: any = it; var as_tagged: Tagged = any_it as Tagged` 展示对接口的 `as`：对象确实实现了接口，所以安全；`as` 失败时的规则仍按 T4-5 的警告处理。
- 程序里的 `Shelf[T]` 会在 T4-8 展开；这里只关心接口可以放在泛型实参的位置。

**检查点**：应该看到前四行 `shape 12 rect:12`、`trait pre:hi! false true`、`iface pre:hi!`、`iface2 Dear Ada !!Ada Hey`；接口补充程序还应输出 `extends ada #ada ada`、`calls ada:#ada ada`、`array ada`、`nullable ada`、`generic ada`、`tests true true true`、`as #ada`。如果 `t is Loud` 为 `true`，请重读“trait 的 `is` 不传递”这一段。

---

## T4-8 泛型类、泛型函数、方法与类型擦除

**目标**：用类型参数定义可复用容器、函数和方法；理解类型实参必须显式写出，以及运行期“类型擦除”带来的边界。

把下面的程序保存为 `t4-08-generics.jde`：

```jadeer title="t4-08-generics.jde"
class Animal:
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func sound() -> String:
        return "..."

    func describe() -> String:
        return self.name + ":" + self.sound()

class Dog:
    extends Animal

    func _init(name0: String) -> void:
        super._init(name0)

    func sound() -> String:
        return "汪"

class Box[T]:
    var items: Array[T] = []

    func put(x: T) -> void:
        self.items.append(x)

    func first_or(fallback: T) -> T:
        if len(self.items) > 0:
            return self.items[0]
        return fallback

class AnimalBox[T: Animal]:
    var animals: Array[T] = []

    func add(a: T) -> void:
        self.animals.append(a)

    func describe_first() -> String:
        if len(self.animals) > 0:
            return self.animals[0].describe()
        return "empty"

class IntBox:
    extends Box[int]

func identity[T](x: T) -> T:
    return x

class Util:
    func pick[T](a: T, b: T) -> T:
        return a

func main() -> void:
    var b: Box[String] = Box[String].new()
    b.put("hi")
    print("box", b.first_or("none"), b.items)
    var ib: IntBox = IntBox.new()
    ib.put(7)
    print("intbox", ib.first_or(0), ib.items)
    print("generic", identity[String]("hi"), Util.new().pick[int](1, 2))
    var animals: AnimalBox[Animal] = AnimalBox[Animal].new()
    animals.add(Dog.new("Rex"))
    print("bound", animals.describe_first())
    var a: any = Box[int].new()
    print("erase", a is Box[String])
```

```powershell
jadeer run .\t4-08-generics.jde
```

```text
box hi ['hi']
intbox 7 [7]
generic hi 1
bound Rex:汪
erase true
```

- `class Box[T]: var items: Array[T] = []` 是泛型类。创建实例时必须写 `Box[String].new()`，不能写 `Box.new()`；写成 `var b: Box[String] = Box[String].new()` 才能把 `b` 的类型固定下来。`put` 和 `first_or` 的参数、返回值都用 `T`。
- `class AnimalBox[T: Animal]` 是带**上界**的泛型类，`T` 必须是 `Animal` 或其后代。在类体内可以调用上界的方法（`self.animals[0].describe()`），因为编译器知道 `T` 至少有 `Animal` 的成员。`AnimalBox[Animal].new()` 可以放入 `Dog`，因为 `Dog` 是 `Animal`；而 `AnimalBox[Dog]` 只能放 `Dog` 及其子类。
- `func identity[T](x: T) -> T` 是泛型函数，调用时要写 `identity[String]("hi")`。`Util.pick[T]` 是泛型方法，调用时显式写 `Util.new().pick[int](1, 2)`。Jadeer 不做类型实参推断：省略 `[String]` / `[int]` 会得到 `TypeArgumentCount`。
- `class IntBox: extends Box[int]` 把泛型父类实例化为 `Box[int]`；`IntBox.new()` 的 `put` 只接受 `int`。泛型参数也可以出现在方法覆写、构造器和继承里，签名会按实参替换。
- `var a: any = Box[int].new(); a is Box[String]` 输出 `true`。这是**类型擦除**：运行期只有原始类 `Box`，没有 `Box[int]` 与 `Box[String]` 两套类。Jadeer 不会为每个实参生成特化代码，`is` / `as` 在泛型目标上只检查原始类（而且目标带类型实参时源必须是 `any`）。因此不要用 `is Box[String]` 来证明容器里装的是字符串；要检查元素，就在使用元素时按元素的静态类型处理。
- 类型参数不能当值用：`T.new()` 报 `InvalidTypeParamUse`；`is T` / `as T` 也不允许。类级类型参数不能用于静态成员（`ClassTypeParamInStaticMember`）。泛型异常类目前不支持（`UnsupportedExceptionClass`）。
- 类级类型参数与方法自有类型参数可以同时出现：`func pick[T](a: T, b: T) -> T` 是 `Util` 的方法自己的 `T`，它与 `Util` 的类型参数互相独立。

**检查点**：输出应为 `box hi ['hi']`、`intbox 7 [7]`、`generic hi 1`、`bound Rex:汪`、`erase true`。再确认：`Box[String].new()` 写全了实参，`identity[String]` 写全了实参，`AnimalBox` 的 `T` 上界写成了 `Animal`。

---

## T4-9 异常基础：try / except / else / finally

**目标**：在可能出现错误的地方抛出语言异常，并用 `try` 语句区分“成功路径”“异常路径”和“无论如何都要执行的清理”。

先看一个完整程序。它把“解析正整数”写成函数：文本不是正整数时，不返回一个魔法值，而是 `raise ValidationError`。保存为 `t4-09-exceptions.jde`：

```jadeer title="t4-09-exceptions.jde"
class ValidationError:
    extends Exception
    func _init(message: String) -> void:
        super._init(message)

func parse_positive(text: String) -> int:
    var n: int = int(text)
    if n <= 0:
        raise ValidationError.new("not positive: " + text)
    return n

func rethrow_once() -> void:
    try:
        raise ValueError.new("inner")
    except ValueError as e:
        print("inner:", e.message)
        raise

func chain() -> void:
    try:
        raise ValueError.new("root cause")
    except ValueError as e:
        raise TypeError.new("wrapped") from e

func checked(text: String) -> void:
    try:
        var n: int = parse_positive(text)
        print("ok:", n)
    except ValidationError as e:
        print("caught:", e.message)
    except ValueError as e:
        print("value error:", e.message)
    else:
        print("no error")
    finally:
        print("finally:", text)

func main() -> void:
    checked("12")
    checked("-3")
    try:
        rethrow_once()
    except ValueError as e:
        print("outer:", e.message)
    try:
        chain()
    except TypeError as e:
        print("wrapped:", e.message)
    try:
        try:
            raise ValueError.new("x")
        finally:
            print("cleanup")
    except ValueError as e:
        print("after finally:", e.message)
    try:
        raise ValueError.new("scope")
    except ValueError as e:
        e = ValueError.new("replacement")
        print("scope:", e.message)
    try:
        raise TypeError.new("second")
    except TypeError as e:
        print("again:", e.message)
    print("exception-as-value", ValueError.new("print me") is ValueError)
```

```powershell
jadeer run .\t4-09-exceptions.jde
```

```text
ok: 12
no error
finally: 12
caught: not positive: -3
finally: -3
inner: inner
outer: inner
wrapped: wrapped
cleanup
after finally: x
scope: replacement
again: second
exception-as-value true
```

程序里的 `checked` 展示了完整结构：

- `try:` 块里调用 `parse_positive(text)`。`"12"` 成功返回后，先执行 `else:` 的 `no error`；`"-3"` 让函数抛出 `ValidationError`，跳过 `else`，进入匹配的 `except ValidationError as e:`。
- 无论成功还是异常，`finally:` 都会打印 `finally: -3` 或 `finally: 12`；它会在 `checked` 把结果交给调用方之前执行。
- 多个 `except` 按**书写顺序**匹配运行期异常对象的类。`ValidationError` 是 `Exception` 的子类，所以先写 `except Exception` 会让后面的 `except ValidationError` 永远轮不到；编译器不会提醒你这一点。
- `rethrow_once` 在 `except ValueError as e:` 里打印 `inner: inner` 后写裸 `raise`，把捕获到的同一个异常重新抛出，外层 `except` 再打印 `outer: inner`。
- `chain` 在捕获 `ValueError` 后用 `raise TypeError.new("wrapped") from e` 抛出带 cause 的新异常；外层只看到 `TypeError` 的 message `wrapped`。
- 嵌套 `try/finally` 的 `cleanup` 先打印，然后外层 `except ValueError` 才打印 `after finally: x`。
- `scope` 展示 `e` 可以在 handler 内重新赋值；`again` 展示两个 handler 可以各自使用名为 `e` 的绑定；最后的 `exception-as-value true` 用 `is` 检查异常值。

核心规则：

- 一个 `try` 至少要有 `except` 或 `finally` 之一；`else` 只有在至少有一个 `except` 时才合法。
- 没有裸 `except:`；要兜住全部异常写 `except BaseException:`（或只兜 `Exception` 及后代写 `except Exception:`）。`except (A, B):` 这种元组写法也不支持。
- `else` 只在 `try` 块**正常执行到底**时运行；`try` 里的 `return` / `break` / `continue` 会跳过 `else`，但 `finally` 仍然执行。`else` 中抛出的异常不会被同一个 `try` 的 handler 捕获。
- handler 中抛出的新异常不会被同一 `try` 的其它 handler 捕获，它向外层传播。
- `finally` 在每条离开 `try` 语句的路径上恰好执行一次；嵌套时内层先于外层。`finally` 自己的控制流可以覆盖挂起的异常或 return，见 T4-11。
- `except T as e:` 的绑定只在 handler 体内可见；它是可变局部变量，可以重新赋值，也会遮蔽外层同名变量。

:::tip 异常值也是值
捕获到的异常 `e` 可以赋给变量、可以用 `is` 判断类型、可以 `as` 成具体异常类、可以用 `==` 比较，还可以 `print(e)`。`print(ValueError.new("boom"))` 打印 `ValueError: boom`。这些是普通异常对象的操作；未捕获时的 stderr 格式是另一回事，见 T4-11。
:::

**检查点**：应看到 13 行输出：`ok: 12`、`no error`、`finally: 12`、`caught: not positive: -3`、`finally: -3`、`inner: inner`、`outer: inner`、`wrapped: wrapped`、`cleanup`、`after finally: x`、`scope: replacement`、`again: second`、`exception-as-value true`。如果 `else` 在 `-3` 时也打印，检查 `else` 是否被误放进了 `try` 的缩进块中。

---

## T4-10 raise 三形态、内置与用户异常类

**目标**：掌握 `raise expr`、`raise expr from cause`、handler 内裸 `raise`；认识 19 个内置异常类及其层级，写出规范的用户异常类。

把下面的程序保存为 `t4-10-raise.jde`：

```jadeer title="t4-10-raise.jde"
class ParseError:
    extends Exception
    func _init(message: String) -> void:
        super._init(message)

class QuietError:
    extends Exception

func fail(kind: int) -> void:
    if kind == 0:
        raise ValueError.new("bad value")
    if kind == 1:
        raise ParseError.new("bad line")
    raise QuietError.new()

func main() -> void:
    for kind in range(3):
        try:
            fail(kind)
        except ValueError as e:
            print("value", e.message, e is ValueError, e is Exception)
        except ParseError as e:
            print("parse", e.message, e is ParseError, e is Exception)
        except Exception as e:
            print("other", e.message == "", e is QuietError)

    var root: ValueError = ValueError.new("root")
    try:
        try:
            raise root
        except ValueError as e:
            raise TypeError.new("wrapped") from e
    except TypeError as outer:
        print("wrapped", outer.message, outer is TypeError, outer is Exception)

    try:
        raise root
    except ValueError as e:
        print("same", e == root, e.message)
        print(e)
        var again: ValueError = e as ValueError
        print("again", again.message)

    var quiet: QuietError = QuietError.new()
    print("quiet", quiet.message == "", quiet is Exception)
    var from_null: ValueError? = null
    try:
        raise ValueError.new("no cause") from from_null
    except ValueError as e:
        print("from-null", e.message)
    print("root-message", root.message)
```

```powershell
jadeer run .\t4-10-raise.jde
```

```text
value bad value true true
parse bad line true true
other true true
wrapped wrapped true true
same true root
ValueError: root
again root
quiet true true
from-null no cause
root-message root
```

- `fail(kind)` 分别抛出 `ValueError`、用户类 `ParseError` 和用户类 `QuietError`。捕获它们的 handler 依次是 `except ValueError`、`except ParseError` 和 `except Exception`；异常按**运行期类及其父类**匹配，所以 `ParseError` 会先被自己的 handler 接住，也会满足 `is Exception`。
- `raise ValueError.new("bad value")` 是最常见的形态：`raise expr` 的表达式类型必须是 `Exception` 或其某个后代（内置或用户异常类）。`BaseException` 本身、`Exception?` 和 `any` 不行，会报 `InvalidRaiseOperand`；`BaseException` 只是层级根，不能直接构造来抛。
- `raise TypeError.new("wrapped") from e` 给新异常附上 cause。`from` 的右侧必须是 `Exception` 或 `null`（例如 `from from_null` 中的 `ValueError?` 变量为 `null`）；否则得到 `TypeMismatch`。cause 是否显示在未被捕获的错误链上，见 T4-11。
- 裸 `raise` 只能出现在 `except` handler 的词法作用域内（包括其嵌套的 `try` / `else` / `finally`）；嵌套函数或方法里的裸 `raise` 会报 `BareRaiseOutsideHandler`。`t4-09-exceptions.jde` 的 `rethrow_once` 已经演示了它。
- `root` 是同一个异常对象；`raise root` 之后再捕获，`e == root` 为 `true`，说明没有制造新对象。`print(e)` 得到 `ValueError: root`；`e as ValueError` 仍是同一个类；`quiet.message == ""` 说明 `QuietError.new()` 的消息为空串。
- `QuietError` 没有 `_init`，因此 `.new()` 与 `.new(msg)` 都能用；`ParseError` 有 `_init(message: String)`，必须用 `.new(msg)`。`ValidationError` 的 `_init` 只有 `super._init(message)` 一条语句，这是当前用户异常类唯一支持的自定义形状。

**内置异常类的层级**（19 个名字，保留顶层名）：

```text
BaseException
└── Exception
    ├── ValueError
    ├── TypeError
    ├── KeyError
    ├── IndexError
    ├── RuntimeError
    │   └── NotImplementedError
    ├── StopIteration
    ├── ZeroDivisionError
    ├── OSError
    │   ├── FileNotFoundError
    │   ├── TimeoutError
    │   ├── ConnectionError
    │   └── PermissionError
    ├── AssertionError
    ├── AttributeError
    ├── NameError
    └── EOFError
```

- 内置异常类可以用 `E.new()` 或 `E.new(msg)` 构造；`E.new()` 的 `.message` 是空串。异常对象一旦构造，`.message` 是只读的；给它赋值会在语义分析阶段被拒绝。
- 用户异常类用 `extends` 继承一个内置异常类或另一个用户异常类。`ParseError` 同时满足 `is ParseError`、`is Exception`；继承链上的 handler 也会依次命中。
- 用户异常类目前只支持“只带 message”的规范形状：类体里除了可选的 `_init(message: String) -> void`（且函数体恰为 `super._init(message)` 这一条语句）之外，不能有额外字段、其他方法、`static` 成员、类常量、泛型、`abstract` / `trait` / `interface` 组合。任何偏离都会报 `UnsupportedExceptionClass`（或者 `MissingSuperInit` 等更具体的诊断）。`message` 这个名字也不能被声明成成员。
- `type` 检查与 `as`：异常类本身也是类，`e is ValueError` 和 `e as ValueError` 都可用；第 T4-5 节关于失败 `as` 的警告同样适用——先确认类型。
- 不要把 `assert(false)` 与这些用户异常混淆：`assert` 抛出的 `AssertionError` 是内置语言异常；`int("abc")`、读文件失败等宿主异常也能被 `except Host*`（基类 `HostError`）捕获，见 T4-11；虚拟机运行错误则不能捕获。

:::warning 哪些不是语言异常
`int("abc")`、读不存在的文件、数组越界、除以零等**不是**用 `raise` 产生的语言异常。前一组是宿主异常，可用 `except Host*`（基类 `HostError`）捕获；后一组是虚拟机错误，不能用 `except` 捕获。T4-11 会分别给出实测输出。
:::

**检查点**：输出应依次包含 `value bad value true true`、`parse bad line true true`、`other true true`、`wrapped wrapped true true`、`same true root`、`ValueError: root`、`again root`、`quiet true true`、`from-null no cause`、`root-message root`。若 `QuietError.new()` 报参数个数不对，检查你是否给它写了需要 message 的 `_init`。

---

## T4-11 catch 作用域、finally 覆盖与未捕获异常

**目标**：弄清 catch 变量的作用域与可变性、`finally` 覆盖挂起完成（异常或 return）的规则，并区分三类运行期失败。

把下面的程序保存为 `t4-11-scope-finally.jde`：

```jadeer title="t4-11-scope-finally.jde"
func finally_return() -> int:
    try:
        raise ValueError.new("lost")
    finally:
        return 5

func finally_break() -> String:
    var visited: String = ""
    for i in range(4):
        try:
            raise ValueError.new("skip")
        finally:
            visited = visited + String(i)
            break
    return visited

func return_then_finally() -> int:
    var x: int = 1
    try:
        return x
    finally:
        x = 9
        print("finally x", x)

func raise_from_finally() -> void:
    try:
        raise ValueError.new("original")
    finally:
        raise TypeError.new("replacement")

func nested() -> void:
    try:
        try:
            raise ValueError.new("deep")
        finally:
            print("inner cleanup")
    except ValueError as e:
        print("caught after finally", e.message)
    finally:
        print("outer cleanup")

func main() -> void:
    print("finally-return", finally_return())
    print("finally-break", finally_break())
    print("finally-value", return_then_finally())
    try:
        raise_from_finally()
    except TypeError as e:
        print("replaced", e.message)

    try:
        raise ValueError.new("scope")
    except ValueError as e:
        var first: String = e.message
        e = ValueError.new("replacement")
        print("scope", first, e.message)
    var e: String = "outer"
    try:
        raise TypeError.new("inner")
    except TypeError as e:
        print("shadow", e.message)
    print("outer", e)
    try:
        raise TypeError.new("one")
    except TypeError as e:
        print("handler-a", e.message)
    except ValueError as e:
        print("handler-b", e.message)
    nested()
    print("after-finally", return_then_finally())
```

```powershell
jadeer run .\t4-11-scope-finally.jde
```

```text
finally-return 5
finally-break 0
finally x 9
finally-value 1
replaced replacement
scope scope replacement
shadow inner
outer outer
handler-a one
inner cleanup
caught after finally deep
outer cleanup
finally x 9
after-finally 1
```

**catch 变量。** `except ValueError as e:` 的 `e` 是 handler 体专属的**可变局部**：`e = ValueError.new("replacement")` 合法并改变了该 handler 内的 `e`；handler 结束后 `e` 不再可见，外层同名的 `var e: String = "outer"` 不受影响。两个不同的 handler 都可以绑定名为 `e` 的变量。绑定名不能是保留名 `_`。给 `e` 赋一个不兼容的异常类会报 `TypeMismatch`。在 handler 外用 `e` 则是 `UndefinedName`。

**`finally` 的控制流。** 正常情况下，`finally` 在退出的路径上恰好执行一次；如果它自己 `return` / `break` / `continue` / `raise`，它会**覆盖**挂起的完成：

- `finally_return()`：`try` 里抛出 `ValueError`，`finally` 里 `return 5` 覆盖它，调用返回 `5`，异常不再传播；打印 `finally-return 5`。外层若还有 `finally`，仍会执行。
- `finally_break()`：循环第一次 `try` 抛异常，`finally` 里 `break`，异常被丢弃并跳出循环；返回值是已累积的 `0`，打印 `finally-break 0`。
- `return_then_finally()`：`return x` 的表达式先求值为 `1`，然后 `finally` 把 `x` 改成 `9` 并打印 `finally x 9`；最后仍返回 `1`。所以输出有 `finally x 9`、`finally-value 1`，以及第二次调用后的 `finally x 9`、`after-finally 1`。
- `raise_from_finally()`：`finally` 里抛 `TypeError.new("replacement")`，替换原本的 `ValueError`，外层 `except TypeError` 得到 `replaced replacement`。
- `nested()`：内层 `finally` 的 `inner cleanup` 先执行；内层异常被 `except ValueError` 接住并打印 `caught after finally deep`；最后执行外层 `outer cleanup`。
- 如果 `finally` 只是正常结束，挂起的异常或 return 原样继续。`finally` 里再嵌套完整的 `try` 也合法；内层 `finally` 先执行。
- 注意：`finally` 中的 `return` 也可能覆盖掉原本要返回的值；编译器对 `try` 采用保守的确定赋值与收窄分析——在 handler 入口，`try` 内新赋值的局部不算已赋值，`try` 内学到的可空收窄也不带进 handler。

**语言异常未被捕获时。** 下面的 `t4-11-uncaught.jde` 只有两行，完整保存后运行：

```jadeer title="t4-11-uncaught.jde"
func main() -> void:
    raise ValueError.new("boom")
```

```powershell
jadeer run .\t4-11-uncaught.jde
```

退出码为 **1**，标准输出为空，标准错误为：

```text
Uncaught ValueError: boom
  at main:2
```

`Uncaught <类名>: <message>` 之后跟着 `  at <函数名>:<行号>`，指向 `raise` 语句所在行；带 cause 的异常会继续打印 `Caused by: …`。程序在终止前已经写出的 stdout 会保留。

带 cause 的链可以直接看到。保存为 `t4-11-cause-chain.jde`：

```jadeer title="t4-11-cause-chain.jde"
func main() -> void:
    try:
        raise ValueError.new("root cause")
    except ValueError as e:
        raise TypeError.new("outer") from e
```

```powershell
jadeer run .\t4-11-cause-chain.jde
```

退出码 **1**，标准输出为空，标准错误为：

```text
Uncaught TypeError: outer
  at main:5
Caused by: ValueError: root cause
```

内层 `ValueError` 被捕获后，`raise TypeError.new("outer") from e` 抛出带 cause 的新异常；未捕获时先显示 `TypeError: outer` 及位置，再逐级列出 `Caused by: ValueError: root cause`。cause 只是错误链里的前一个异常对象，不会替换抛出的新异常。

**宿主异常。** 把下面的程序保存为 `t4-11-host.jde`：

```jadeer title="t4-11-host.jde"
func main() -> void:
    var n: int = int("abc")
    print(n)
```

```powershell
jadeer run .\t4-11-host.jde
```

退出码为 **1**，标准输出为空，标准错误为：

```text
Uncaught HostBadArg: conv.int: bad-arg
  at main:2
```

`int("abc")` 是宿主异常 `HostBadArg`。这类失败来自内建函数、标准库或运行时调用（例如 `HostNotFound`、`HostRange`、`HostIO`、`HostInvalidUtf8`）；它们**可以**被 `except Host*` 或基类 `except HostError` 捕获（`except ValueError` 接不住）。

**但 `finally` 仍会执行。** 保存为 `t4-11-host-finally.jde`：

```jadeer title="t4-11-host-finally.jde"
func main() -> void:
    try:
        var n: int = int("abc")
        print("never", n)
    except ValueError:
        print("never caught")
    finally:
        print("finally")
    print("never reached")
```

```powershell
jadeer run .\t4-11-host-finally.jde
```

标准输出只有一行 `finally`（`except ValueError:` 的“never caught”不会打印）；标准错误是下面两行，退出码为 **1**：

```text
Uncaught HostBadArg: conv.int: bad-arg
  at main:3
```

这个例子里的 `except ValueError` 接不住宿主异常；把 `except ValueError` 换成 `except HostBadArg as e` 或 `except HostError as e` 就能捕获，程序会打印处理器与 `finally`，然后继续执行（退出码 0）。

**虚拟机错误。** 保存为 `t4-11-vm-range.jde`：

```jadeer title="t4-11-vm-range.jde"
func main() -> void:
    var xs: Array[int] = [1]
    print(xs[5])
```

```powershell
jadeer run .\t4-11-vm-range.jde
```

标准输出为空，标准错误如下，退出码为 **5**：

```text
jadeer-vm: runtime error range at main:0
```

虚拟机错误包括数组越界（`range`）、读取不存在的字典键（`not-found`）、除以零（`div-zero`）、步数耗尽（`step-limit`）、调用太深（`vm-stack-overflow`）等。它们**不进入 handler，也不执行 `finally`**；直接运行 `jadeer-vm` 时输出 `jadeer-vm: runtime error <名称> at <函数>:<行>`。当前实现里越界的 `at` 行可能显示 `main:0`，不要把行号当作定位依据。统一 `jadeer run` 保持 VM 的退出码，仍为 5。

| 失败类型 | 例子 | 能被 `except` 接住吗 | 执行 `finally` 吗 | 未捕获时的退出码 |
|---|---|---:|---:|---:|
| 语言异常 | `raise ValueError.new("boom")` | 能 | 能 | 1 |
| 宿主异常 | `int("abc")`、`read_text("missing")` | 能（`except Host*` / `HostError`） | 能 | 1 |
| 虚拟机错误 | `xs[5]`、`1 // 0` | 不能 | 不能 | 5 |

所以，对 `int("abc")`、缺文件、越界这类情况，要区分错误通道：宿主异常可用 `except Host*`（基类 `HostError`）捕获；VM 错误（越界、除零、缺键）只能靠调用**之前**的检查（先看 `len`、先判断除数、先用 `in` / 先 `exists`）。`except ValueError` / `except Exception` 接不住宿主异常；`assert(false, "msg")` 抛出的 `AssertionError` 则可用 `except AssertionError` 捕获。

**检查点**：正常输出 14 行，依次应是 `finally-return 5`、`finally-break 0`、`finally x 9`、`finally-value 1`、`replaced replacement`、`scope scope replacement`、`shadow inner`、`outer outer`、`handler-a one`、`inner cleanup`、`caught after finally deep`、`outer cleanup`、`finally x 9`、`after-finally 1`。接下来四个运行期示例的退出码分别是 1、1、1、5；对照表格确认真的是“接住 / 不接住 / 是否 finally”。

---

## T4-12 with 与 _enter/_exit

**目标**：用一个实现了 `_enter` / `_exit` 的类包裹代码块，让退出清理自动发生。

把下面的程序保存为 `t4-12-with-basic.jde`：

```jadeer title="t4-12-with-basic.jde"
class Scope:
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func _enter() -> int:
        print("enter", self.name)
        return len(self.name)

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.name)
        else:
            print("exit-with", self.name, error.message)
        return false

func main() -> void:
    with Scope.new("outer") as n, Scope.new("inner"):
        print("body", n)
    try:
        with Scope.new("guarded"):
            raise ValueError.new("boom")
    except ValueError as e:
        print("caught", e.message)
```

```powershell
jadeer run .\t4-12-with-basic.jde
```

```text
enter outer
enter inner
body 5
exit inner
exit outer
enter guarded
exit-with guarded boom
caught boom
```

协议只有两个名字，而且签名固定：

- `func _enter() -> T`：实例方法，**零个显式参数**。返回值就是 `with ... as name` 绑定的值。`T` 可以是 `int`、`String`、`void`（`void` 时不能写 `as`）或任何类型。
- `func _exit(error: BaseException?) -> bool`：实例方法，**恰好一个普通参数**，类型必须是 `BaseException?`，返回 `bool`。正常结束、`return` / `break` / `continue` 离开时 `error` 是 `null`；异常离开时 `error` 是正在传播的异常对象，可以读 `error.message`、用 `error is ValueError` 判断。
- 不需要 `__enter__` / `__exit__`，也没有这些名字；既不是 `_enter` 也不是 `_exit` 的方法不会被当作钩子。查找沿继承链进行，运行期按实际类虚分派；trait `uses` 复制来的成员也可以作钩子。

`t4-12-with-basic.jde` 的第一个 `with` 有**两个管理器**：`Scope.new("outer") as n` 和 `Scope.new("inner")`。进入顺序是从左到右：先打印 `enter outer`，再打印 `enter inner`；退出顺序相反：`exit inner`、`exit outer`。`n` 绑定的是 `_enter` 返回的 `"outer"` 的长度 `5`，所以 `body 5`。

第二个 `with` 用 `try` 包住：`guarded` 的 `_exit` 收到错误对象，打印 `exit-with guarded boom` 并返回 `false`，异常继续传播，于是外层 `except` 打印 `caught boom`。如果 `_exit` 返回 `true`，异常会被抑制——这正是下一节的内容。

语法边界：

- `with <表达式> [as 名字]:` 是**语句**，后面必须换行并缩进一个代码块；不能在表达式位置使用它，也没有单行形式。代码块至少要有一条语句（可以写 `pass`）。
- `with` 的别名是只读的：给别名赋值、做复合赋值或把它当 `out` 实参都会报 `AssignToConst`。别名只在 `with` 的代码块内可见（闭包捕获除外，见 T4-14）。
- `with (a, b):` 里的 `(a, b)` 是一个 `Tuple` 表达式，不是多管理器列表；多管理器要直接写 `with a as x, b as y:`，不能加外层括号。
- 别名不能叫 `_`；同一条 `with` 的两个别名不能同名；不支持在别名上写类型标注、尾逗号或 `with ... else`。

:::tip 别把类名当调用
写 `with Scope.new("x"):`，不要写 `with Scope("x"):`。`Scope(...)` 是“把类名当函数调用”，会报 `NotCallable`；`new` 才是构造实例的操作。
:::

**检查点**：应看到 `enter outer`、`enter inner`、`body 5`、`exit inner`、`exit outer`、`enter guarded`、`exit-with guarded boom`、`caught boom`。

---

## T4-13 多管理器、抑制/替换、进入失败与控制流

**目标**：掌握多条 `with` 的进入/退出顺序、异常被 `_exit` 抑制或替换的规则，以及 `return` / `break` / `continue` 穿过 `with` 时的清理。

把下面的程序保存为 `t4-13-with-full.jde`（较长，建议对照输出读）：

```jadeer title="t4-13-with-full.jde"
class Scope:
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func _enter() -> int:
        print("enter", self.name)
        return len(self.name)

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.name)
        else:
            print("exit-with", self.name, error.message)
        return false

class Suppress:
    func _enter() -> void:
        print("suppress enter")

    func _exit(error: BaseException?) -> bool:
        if error != null:
            print("suppressed", error.message)
            return true
        return false

class Replace:
    func _enter() -> void:
        print("replace enter")

    func _exit(error: BaseException?) -> bool:
        if error != null:
            print("replacing", error.message)
            raise TypeError.new("replacement")
        print("replace exit")
        return false

class FailEnter:
    func _enter() -> int:
        print("fail enter")
        raise ValueError.new("enter failed")

    func _exit(error: BaseException?) -> bool:
        print("fail exit")
        return false

func make_scope(name: String) -> Scope:
    return Scope.new(name)

func leave() -> int:
    with Scope.new("e"):
        return 7
    return 0

func main() -> void:
    with Scope.new("a") as a, Scope.new("b") as b:
        print("body", a, b)
    with make_scope("c") as n:
        print("made", n)
    with Suppress.new():
        print("before raise")
        raise ValueError.new("boom")
    print("after suppress")
    try:
        with Replace.new():
            raise ValueError.new("original")
    except TypeError as e:
        print("outer caught", e.message)
    print("leave", leave())
    try:
        with Scope.new("p") as pv, FailEnter.new():
            print("never")
    except ValueError as e:
        print("enter-caught", e.message)
    for i in Range(2):
        with Scope.new("loop" + String(i)):
            if i == 0:
                continue
            break
```

```powershell
jadeer run .\t4-13-with-full.jde
```

```text
enter a
enter b
body 1 1
exit b
exit a
enter c
made 1
exit c
suppress enter
before raise
suppressed boom
after suppress
replace enter
replacing original
outer caught replacement
enter e
exit e
leave 7
enter p
fail enter
exit-with p enter failed
enter-caught enter failed
enter loop0
exit loop0
enter loop1
exit loop1
```

逐段解释：

- **多管理器**：`with Scope.new("a") as a, Scope.new("b") as b:` 的进入是逐条交错的：求值 `a` → `_enter(a)` → 求值 `b` → `_enter(b)`；退出严格逆序：`exit b`、`exit a`。后面的管理器表达式看不到前面刚绑定的别名，但 `with` 代码块里所有别名都可见。`body 1 1` 是 `len("a")` 和 `len("b")`。
- **返回管理器的表达式**：`with make_scope("c") as n:` 里的 `make_scope` 是普通函数调用，`_enter` 返回 `2`；退出时打印 `exit c`。任何得到用户类实例的表达式都可以作管理器（见 T4-14）。
- **抑制**：`Suppress._exit` 在 `error != null` 时打印 `suppressed boom` 并返回 `true`。于是 `with` 之后的 `after suppress` 继续执行；`_exit` 的非异常路径返回值没有作用。注意：即使内层 `_exit` 返回 `true`，更外层已进入管理器的 `_exit` 仍会执行，并收到同一个错误对象。
- **替换**：`Replace._exit` 在异常路径打印 `replacing original`，然后 `raise TypeError.new("replacement")`。这个新异常替换当前异常，外层的 `except TypeError` 捕获它并打印 `outer caught replacement`。`_exit` 抛异常也会丢弃原本挂起的 `return` / `break` / `continue`。
- **return 的清理**：`leave()` 里的 `return 7` 会先运行 `_exit(null)`（打印 `exit e`），然后把 `7` 交给调用方（`leave 7`）。`return` 的表达式在退出之前求值。
- **进入失败**：`with Scope.new("p") as pv, FailEnter.new():` 里，`Scope` 先成功进入并打印 `enter p`；随后 `FailEnter.new()` 的 `_enter` 打印 `fail enter` 并抛出 `ValueError("enter failed")`。失败条目**自己的 `_exit` 不会被调用**（没有 `fail exit`），已经进入的 `Scope` 逆序执行 `_exit(error)`，打印 `exit-with p enter failed`；然后外层 `except` 打印 `enter-caught enter failed`。
- **continue / break**：每个循环轮次都新建一个 `Scope`；`continue` 和 `break` 离开 `with` 时 `_exit(null)` 都会执行，打印 `exit loop0`、`exit loop1`。非异常路径上 `_exit` 的返回值无效。
- `with` 在 `try` 里时，未被抑制的异常由外层 `except` 捕获；如果 `try/finally` 写在 `with` 里面，内层 `finally` 先于 `_exit`。在 `with` 内被处理的异常不会到达 `_exit`（它收到的是 `null`）。外层 `finally` 里挂起的异常也不会因为内层 `with` 的抑制而消失。
- 正常路径上，`_exit` 收到的 `null` 不表示“没有错误”以外的任何信息；如果想在退出时区分正常与异常，就看 `error == null`。

:::warning _exit 里不要随意返回 true
`_exit` 返回 `true` 会吞掉**所有**正在传播的异常，调用方根本不知道发生过错误。只有像 `Suppress` 这种确实要“消化”某类错误的资源才返回 `true`，并且最好先用 `error is ...` 限定类型。否则正常返回 `false`，让异常继续传播。
:::

**检查点**：应看到 26 行输出，关键片段包括 `enter a` / `enter b` / `body 1 1` / `exit b` / `exit a`、`suppressed boom` 之后的 `after suppress`、`outer caught replacement`、`enter p` / `fail enter` / `exit-with p enter failed` / `enter-caught enter failed`（没有 `fail exit`）、`leave 7`，以及 `enter loop0` / `exit loop0` / `enter loop1` / `exit loop1`。

---

## T4-14 可管理表达式、语法边界与 with × 异常 × match

**目标**：知道哪些静态类型可以放在 `with` 后面；把 `with` 与条件表达式、泛型、类型收窄、`match`、闭包和 lambda 组合起来。

把下面的程序保存为 `t4-14-with-combined.jde`：

```jadeer title="t4-14-with-combined.jde"
class Scope:
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func _enter() -> String:
        print("enter", self.name)
        return self.name

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.name)
        else:
            print("exit-with", self.name, error.message)
        return false

class Box[T]:
    var items: Array[T] = []

    func _init(value0: T) -> void:
        self.items.append(value0)

    func _enter() -> Array[T]:
        print("enter box")
        return self.items

    func _exit(error: BaseException?) -> bool:
        print("exit box")
        return false

class Factory:
    static func make(name: String) -> Scope:
        return Scope.new(name)

abstract class BaseScope:
    func _enter() -> String
    func _exit(error: BaseException?) -> bool

class NamedScope:
    extends BaseScope
    var name: String = ""

    func _init(name0: String) -> void:
        self.name = name0

    func _enter() -> String:
        print("enter named", self.name)
        return self.name

    func _exit(error: BaseException?) -> bool:
        print("exit named", self.name)
        return false

func show[T: Scope](s: T) -> void:
    with s as name:
        print("bounded", name)

func use_any(a: any) -> void:
    if a is Scope:
        with a as name:
            print("any", name)

func use_base(s: BaseScope) -> void:
    with s as name:
        print("abstract", name)

func use_nullable(s: Scope?) -> void:
    if s != null:
        with s as name:
            print("narrowed", name)
    else:
        print("no scope")

func main() -> void:
    var flag: bool = true
    with (Scope.new("left") if flag else Scope.new("right")) as chosen:
        print("chosen", chosen)
    with Factory.make("static") as made:
        print("made", made)
    show[Scope](Scope.new("generic-bound"))
    var box: Box[int] = Box[int].new(9)
    with box as boxed_value:
        print("boxed", boxed_value)
    use_any(Scope.new("dynamic"))
    use_base(NamedScope.new("base"))
    var maybe: Scope? = Scope.new("maybe")
    use_nullable(maybe)
    use_nullable(null)

    match Scope.new("matched"):
        case Scope() as s:
            with s as matched_name:
                print("matched", matched_name)
        case _:
            print("not a scope")

    var observer: Callable = func() -> void:
        print("not yet")
    with Scope.new("captured") as captured:
        observer = func() -> void:
            print("captured", captured)
    observer()

    var runner: Callable = func() -> void:
        with Scope.new("lambda") as v:
            print("lambda", v)
    runner()
```

```powershell
jadeer run .\t4-14-with-combined.jde
```

```text
enter left
chosen left
exit left
enter static
made static
exit static
enter generic-bound
bounded generic-bound
exit generic-bound
enter box
boxed [9]
exit box
enter dynamic
any dynamic
exit dynamic
enter named base
abstract base
exit named base
enter maybe
narrowed maybe
exit maybe
no scope
enter matched
matched matched
exit matched
enter captured
exit captured
captured captured
enter lambda
lambda lambda
exit lambda
```

这个程序依次覆盖了可管理表达式的主要来源：

- **条件表达式**：`with (Scope.new("left") if flag else Scope.new("right")) as chosen:`。`flag` 为真，所以只构造并进入 `left`；没有进入的 `right` 不会调用构造器或 `_exit`。
- **静态方法**：`Factory.make("static")` 返回 `Scope`。普通函数、静态方法、泛型工厂函数、带默认参数或关键字实参的调用都可以出现在管理器的位置上，只要结果类型是可管理的用户类。
- **有界类型参数**：`func show[T: Scope](s: T)` 里的 `T` 有上界 `Scope`，所以 `with s as name:` 能按上界找到 `_enter` / `_exit`；调用时写 `show[Scope](...)`。
- **泛型类实例**：`Box[T]` 的 `_enter() -> Array[T]`，所以 `with box as boxed_value:` 绑定的是 `Array[int]`，输出 `boxed [9]`。
- **收窄后的 any**：`use_any(a: any)` 里先 `if a is Scope:` 把 `a` 收窄，再 `with a as name:`。未收窄的 `any`、`any` 上只有 `is` 的分支如果没通过，都不能直接作管理器。
- **抽象类类型**：`use_base(s: BaseScope)` 的 `_enter` / `_exit` 是抽象要求，实际调用按运行期对象 `NamedScope` 的覆写动态分派，打印 `enter named base` / `abstract base` / `exit named base`。
- **收窄后的 nullable**：`use_nullable(s: Scope?)` 里 `if s != null:` 之后 `s` 收窄为 `Scope`，可以进入；传 `null` 时走纯 `else` 的 `no scope`，不会调用 `_enter`。
- **match 绑定作管理器**：`match Scope.new("matched"): case Scope() as s:` 先把对象绑定为 `s`，再在臂体的 `with s as matched_name:` 中使用。也可以在 `with` 的代码块里写 `match`；`match` 与 `with` 没有特别的顺序限制，各自遵循自己的作用域规则。
- **闭包捕获别名**：`with Scope.new("captured") as captured:` 里的 `observer` 闭包捕获了只读别名 `captured`。`with` 结束后再调用 `observer()` 仍能读到 `captured`（输出 `captured captured`）。闭包不能修改这个别名。`runner` 则是在 lambda 的体内使用 `with`，说明 `with` 也能写在 lambda 里。

允许与拒绝的静态类型：

| 管理器的静态类型 | 是否允许 | 说明 |
|---|---:|---|
| 用户类实例 | 允许 | 必须有正确的 `_enter` / `_exit` |
| 抽象类类型的值 | 允许 | 运行期按实际子类动态分派 |
| 泛型类实例、有界类型参数 | 允许 | 按实例化后的成员或上界查找协议 |
| 经 `!= null` 收窄的 `T?`，经 `is` 收窄的 `any` | 允许 | 收窄只在该分支内有效；收窄不会从 `with` 内泄漏到外面 |
| 函数调用、条件表达式、静态方法等表达式 | 允许 | 只要能静态确定为上述类型 |
| 接口类型 | 拒绝 | 接口不是用户类；即使实现类可管理，接口类型的值也不能直接作管理器（`InvalidContextManager`） |
| 未收窄的 `T?`、未收窄的 `any` | 拒绝 | 先收窄到具体类 |
| 标量、容器、枚举、内建异常类、`void` | 拒绝 | `InvalidContextManager` |
| 用户异常类（无钩子） | 拒绝 | 报 `InvalidEnterHook` / `InvalidExitHook`；异常类也不能加钩子 |

其余边界：

- `with` 是语句，不是表达式：不能写 `var x: int = with ...`，也不能把 `with` 放在实参、`return` 或初值里。
- 管理器的求值失败、`_enter` 抛异常、块内抛异常的处理不同：求值或 `_enter` 失败时，这个条目自身的 `_exit` 不会执行；已经进入的前缀会收到该异常；块内异常会正常到达所有已进入管理器的 `_exit`。
- 块内通过 `if` 检查得到的可空收窄不会流出 `with`；块内对外层局部变量的赋值会保留到正常出口。
- 别名只读，不能作为 `out` 实参或 `+=` 的左值；`_` 不能作别名；同一条 `with` 中重复别名会报重复声明。想捕获别名时，闭包只能读它。
- 不需要、也没有 `__enter__` / `__exit__` / `with ... else` / 单行写法。`with` 与 `try`、`finally`、循环、`match` 的块可以互相嵌套，遵循各自主体的控制流规则。

:::note 当前限制
`any` 管理器必须在编译期知道钩子签名；先用 `is` 收窄到具体用户类再用 `with`。接口做不了管理器——即使运行期对象满足协议。未捕获的 `try`/`match` 等组合都按普通控制流处理。
:::

**检查点**：应看到 31 行输出：`enter left` / `chosen left` / `exit left`、`enter static` / `made static` / `exit static`、`enter generic-bound` / `bounded generic-bound` / `exit generic-bound`、`enter box` / `boxed [9]` / `exit box`、`enter dynamic` / `any dynamic` / `exit dynamic`、`enter named base` / `abstract base` / `exit named base`、`enter maybe` / `narrowed maybe` / `exit maybe`、`no scope`、`enter matched` / `matched matched` / `exit matched`、`enter captured` / `exit captured` / `captured captured`、`enter lambda` / `lambda lambda` / `exit lambda`。如果 `no scope` 没有出现，检查 `use_nullable` 的 `else` 分支是否还在。

---

## T4-15 项目里程碑：对象化报告器 v4

**目标**：把本篇学的类层次、抽象、异常和 `with` 组合成真正能跑的报告器 `WordLab v4`，并接住前三篇的输入。

这个程序仍然读取 `sample.txt`。请确认它和前面一样位于当前目录，并且是 UTF-8 无 BOM：

```text
the quick brown fox
the lazy dog
the end
```

把下面的完整程序保存为 `t4-15-report.jde`：

```jadeer title="t4-15-report.jde"
from std.fs import read_text

enum ReportFormat { Plain, Csv }

class ValidationError:
    extends Exception
    func _init(message: String) -> void:
        super._init(message)

class Document:
    var name: String = ""
    var text: String = ""
    var title: String? = null

    func _init(name0: String, text0: String) -> void:
        self.name = name0
        self.text = text0

    func words() -> Array[String]:
        var result: Array[String] = []
        for line in self.text.split("\n"):
            var clean: String = line.trim()
            if len(clean) == 0:
                continue
            for word in clean.split(" "):
                if len(word) > 0:
                    result.append(word)
        return result

    func require_text() -> void:
        if len(self.text) == 0:
            raise ValidationError.new("empty document: " + self.name)

trait Taggable:
    var tags: Set[String] = {}

    func tag(label: String) -> void:
        self.tags.add(label)

    func tag_line() -> String:
        var names: Array[String] = []
        for t in self.tags:
            names.append(t)
        names.sort()
        if len(names) == 0:
            return "tags: -"
        return "tags: " + ",".join(names)

interface Renderable:
    func render() -> Array[String]

class Report:
    uses Taggable
    implements Renderable
    var document_name: String = ""
    var counts: Dictionary[String, int] = {}

    func _init(doc: Document) -> void:
        self.document_name = doc.name
        for word in doc.words():
            self.counts[word] = self.counts.get(word, 0) + 1

    func keys() -> Array[String]:
        var names: Array[String] = self.counts.keys()
        names.sort()
        return names

    func total() -> int:
        var n: int = 0
        for key in self.counts:
            n += self.counts[key]
        return n

    func render() -> Array[String]:
        var lines: Array[String] = []
        lines.append("report " + self.document_name)
        for key in self.keys():
            lines.append(key + " " + String(self.counts[key]))
        lines.append("words " + String(self.total()))
        return lines

abstract class Exporter:
    var label: String = "exporter"
    func export(report: Report) -> Array[String]

class PlainExporter:
    extends Exporter

    func _init() -> void:
        self.label = "plain"

    func export(report: Report) -> Array[String]:
        return report.render()

class CsvExporter:
    extends Exporter

    func _init() -> void:
        self.label = "csv"

    func export(report: Report) -> Array[String]:
        var lines: Array[String] = []
        lines.append("word,count")
        for key in report.keys():
            lines.append(key + "," + String(report.counts[key]))
        return lines

class TraceScope:
    var label: String = ""

    func _init(label0: String) -> void:
        self.label = label0

    func _enter() -> String:
        print("enter", self.label)
        return self.label

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.label)
        else:
            print("exit-with", self.label, error.message)
        return false

func build_report(doc: Document) -> Report:
    doc.require_text()
    return Report.new(doc)

func select_exporter(format: ReportFormat) -> Exporter:
    if format == ReportFormat.Csv:
        return CsvExporter.new()
    return PlainExporter.new()

func main() -> void:
    with TraceScope.new("report") as scope:
        print("scope", scope)
        var doc: Document = Document.new("sample", read_text("sample.txt"))
        doc.title = "WordLab v4"
        try:
            var report: Report = build_report(doc)
            report.tag("v4")
            report.tag("report")
            var format: ReportFormat = ReportFormat.Plain
            var exporter: Exporter = select_exporter(format)
            var renderable: Renderable = report
            print("title", doc.title, "lines", len(renderable.render()))
            print("== " + exporter.label + " ==")
            for line in exporter.export(report):
                print(line)
            print(report.tag_line())
            if exporter is CsvExporter:
                var csv: CsvExporter = exporter as CsvExporter
                print("csv rows", len(csv.export(report)) - 1)
            else:
                print("plain rows", len(exporter.export(report)) - 1)
        except ValidationError as e:
            print("invalid:", e.message)
        else:
            print("report ok")
        finally:
            print("finally done")

    print("format", ReportFormat.Csv != ReportFormat.Plain)
    var empty: Document = Document.new("empty", "")
    print("empty-title", empty.title)
    try:
        with TraceScope.new("empty-check"):
            var r: Report = build_report(empty)
            print("unreachable", len(r.counts))
    except ValidationError as e:
        print("caught:", e.message)
```

```powershell
jadeer run .\t4-15-report.jde
```

```text
enter report
scope report
title WordLab v4 lines 9
== plain ==
report sample
brown 1
dog 1
end 1
fox 1
lazy 1
quick 1
the 3
words 9
tags: report,v4
plain rows 8
report ok
finally done
exit report
format true
empty-title null
enter empty-check
exit-with empty-check empty document: empty
caught: empty document: empty
```

**类图一览。** 先读结构，再看输出：

| 名字 | 角色 |
|---|---|
| `ReportFormat` | `enum`，当前有 `Plain` 与 `Csv` 两种格式 |
| `ValidationError` | 用户异常类，只有 `message`；空文档时由 `require_text` 抛出 |
| `Document` | 文档模型：`name`、`text`、可空 `title`；`words()` 切词，`require_text()` 校验 |
| `Taggable` | trait：给使用类复制 `tags: Set[String]`、`tag()` 与排序后的 `tag_line()` |
| `Renderable` | interface：只要一个 `render() -> Array[String]` |
| `Report` | uses `Taggable`、implements `Renderable`；统计次数、排序键、渲染报告行 |
| `Exporter` | 抽象类：字段 `label` 与抽象方法 `export(report) -> Array[String]` |
| `PlainExporter` / `CsvExporter` | 两个具体导出器，分别输出普通行与 `word,count` 行 |
| `TraceScope` | `with` 管理器：`_enter` 返回名字，`_exit` 打印退出或异常退出 |
| `build_report` / `select_exporter` | 工厂函数：校验并构造报告；按枚举选导出器 |

**主流程与输出对照。** `main` 先进入 `with TraceScope.new("report") as scope:`，所以最前面是 `enter report`、`scope report`；离开作用域时最后是 `exit report`。在 `with` 内：

- `Document.new("sample", read_text("sample.txt"))` 读取文件，`doc.title = "WordLab v4"` 给可空标题赋值。
- `try` 中 `build_report(doc)` 成功（文本非空），`Report` 用 `Taggable` 的 `tag` 打了两个标签；`select_exporter(ReportFormat.Plain)` 返回 `PlainExporter`，通过 `Exporter` 基类类型调用 `exporter.export(report)` 时动态分派到 `PlainExporter.export`。
- `var renderable: Renderable = report` 展示了接口类型的用法：`renderable.render()` 与 `exporter.export(report)` 调用同一份 `Report.render()`。`lines 9` 是渲染结果的行数（`report sample`、7 个词条、`words 9`）。
- 输出 `== plain ==` 后打印 9 行报告；`tag_line()` 把集合排序后拼成 `tags: report,v4`。
- `if exporter is CsvExporter:` 为假，走 `else`：`plain rows 8`（9 行减去 1 行）。
- 没有异常，走 `else:` 打印 `report ok`；随后 `finally:` 打印 `finally done`。最后 `_exit` 打印 `exit report`。
- 之后打印 `format true`（两个枚举成员不相等）。
- 空文档部分：`empty-title null` 说明可空字段未赋值时是 `null`；进入 `with TraceScope.new("empty-check"):` 后，`build_report(empty)` 的 `require_text()` 抛出 `ValidationError("empty document: empty")`。`TraceScope._exit` 在异常路径打印 `exit-with empty-check empty document: empty`，外层 `except` 再打印 `caught: empty document: empty`。

这段程序把本篇的要点都串了起来：

- 继承：`PlainExporter`、`CsvExporter` 都继承抽象类 `Exporter`；通过 `Exporter` 类型调用会动态分派。
- 成员复制：`Report` 没有自己声明 `tags`，却能用 `tag()` 和 `tag_line()`，因为 `Taggable` 的成员被复制进来。
- 接口约定：`Report` 的 `render()` 同时满足 `Renderable`；`Exporter.export` 的参数是具体的 `Report`，接口值只用来接收 `render()` 的调用。
- 异常与清理：空文档走 `ValidationError` 分支；`with` 的 `_exit` 在异常路径收到错误并打印，而正常路径只打印 `exit report`。`try` 的 `else` 和 `finally` 都看到了各自的路径。
- 可空：`Document.title` 只靠 `doc.title = "WordLab v4"` 赋值，`print` 直接支持 `String?`；没有把可空值当非空使用。

:::tip 先自己改一改
把 `var format: ReportFormat = ReportFormat.Plain` 改成 `ReportFormat.Csv`，重新运行。`select_exporter` 会返回 `CsvExporter`，打印的横幅、行内容和分支都会改变。这个练习能验证你真的理解了 `is` 分支与抽象类分派；改完再换回来即可。
:::

**检查点**：完整输出共 23 行，应与上面的输出块逐字一致（允许行尾空白差异）。如果报 `HostNotFound`，先看 `sample.txt` 是否在当前目录；如果 `== plain ==` 里的行没有排序，检查 `Report.keys()` 是否调用了 `names.sort()`。

---

## T4-16 常见错误与诊断

这一节把最容易撞到的编译期错误集中起来。先学一个通用的检查方法：把代码保存成文件后运行 `jadeer check`；想用脚本读诊断时加 `--json`。例如把下面这段保存为 `neg-raise-base.jde`：

```jadeer title="neg-raise-base.jde"
func main() -> void:
    raise BaseException.new("x")
```

```powershell
$doc = jadeer check .\neg-raise-base.jde --json | ConvertFrom-Json
$doc.ok
$doc.diagnostics | ForEach-Object { $_.phase + ":" + $_.code }
```

预期输出：

```text
False
sema:InvalidRaiseOperand
```

`jadeer check` 失败时退出码为 4，`--json` 时 stdout 只有一个紧凑 JSON 文档；用 `ConvertFrom-Json` 就能读 `ok`、`diagnostics[].phase` 与 `diagnostics[].code`。下面是几类高频诊断，每个都给出了最小可复现程序（保存为对应文件名后即可用同样方式查看）。

**泛型实参写漏。** 保存为 `neg-generic-args.jde`：

```jadeer title="neg-generic-args.jde"
class Box[T]:
    var items: Array[T] = []

func main() -> void:
    var b: Box = Box.new()
```

`diagnostics[].code` 会出现 `TypeArgumentCount`（本程序因类型标注和构造各漏一次，会出现两条同码诊断）。修法：`var b: Box[int] = Box[int].new()`，或按业务选择 `Box[String]` 等具体实参。

**实例化抽象类。** 保存为 `neg-abstract-new.jde`：

```jadeer title="neg-abstract-new.jde"
abstract class Shape:
    func area() -> int

func main() -> void:
    var s: Shape = Shape.new()
    print(s.area())
```

`diagnostics[].code` 包含 `InstantiateAbstractClass`。修法：实例化具体子类并赋给抽象基类类型，例如 `var s: Shape = Square.new()`；子类必须实现全部抽象方法，否则会得到 `UnimplementedAbstractMethod`。

**用户异常类形状不对。** 保存为 `neg-exception-shape.jde`：

```jadeer title="neg-exception-shape.jde"
class Bad:
    extends Exception
    var extra: int = 0

func main() -> void:
    pass
```

`diagnostics[].code` 包含 `UnsupportedExceptionClass`。修法：异常类只保留可选的 `_init(message: String) -> void`（函数体只写 `super._init(message)`）；额外数据放到别的普通类里。

**把不可管理的值交给 with。** 保存为 `neg-with-bad.jde`：

```jadeer title="neg-with-bad.jde"
func main() -> void:
    with 1:
        pass
```

`diagnostics[].code` 包含 `InvalidContextManager`。修法：管理器表达式的静态类型必须是带 `_enter` / `_exit` 的用户类；标量、容器、枚举、未收窄的 `any` / `T?` 都不行。

**给 with 别名赋值。** 保存为 `neg-with-alias-assign.jde`：

```jadeer title="neg-with-alias-assign.jde"
class Scope:
    func _enter() -> int:
        return 1

    func _exit(error: BaseException?) -> bool:
        return false

func main() -> void:
    with Scope.new() as v:
        v = 2
```

`diagnostics[].code` 包含 `AssignToConst`。修法：别名是只读绑定；需要用变量请在外面声明 `var`，或者读别名后另存一个局部变量。

**其他常见码。** 下面每行都能用对应的最小代码模式复现；括号里是本次实测观察到的 `code`：

| 症状 | 触发方式（最小模式） | `code` |
|---|---|---|
| 子类 `_init` 忘了调用父构造器 | `Animal` 有 `_init`；`Dog extends Animal` 的 `_init` 不写 `super._init(...)` | `MissingSuperInit` |
| 子类 `_init` 调用了两次父构造器 | 在 `Dog._init` 写两次 `super._init(...)` | `DuplicateSuperInit` |
| 经实例访问静态字段 | `var c: Counter = Counter.new(); print(c.total)` | `StaticViaInstance` |
| 字段没有初始值 | `class Profile: var name: String` | `UninitializedField` |
| 接口要求没实现 | `class Bad: implements Named` 且没有 `label()` | `InterfaceNotSatisfied` |
| 接口实现签名不符 | `func label() -> int` 实现要求 `label() -> String` | `InterfaceImplementationMismatch` |
| 直接 `Named.new()` | 接口不能实例化 | `InstantiateInterface` |
| `_enter` 返回 `void` 却写 `as` | `with Scope.new() as v:`，其中 `_enter() -> void` | `InvalidEnterHook` |
| 用户异常类作管理器 | `with MyErr.new(): pass`，`MyErr extends Exception` 且无钩子 | `InvalidEnterHook`、`InvalidExitHook` |
| `except` 后写元组 | `except (ValueError, TypeError):` | `ExpectedType`（phase 为 parse） |
| 在 handler 外写裸 `raise` | 顶层 `raise` | `BareRaiseOutsideHandler` |
| `raise` 的操作数不是 Exception 后代 | `raise BaseException.new("x")` | `InvalidRaiseOperand` |
| `from` 右侧不是异常或 null | `raise ValueError.new("x") from 5` | `TypeMismatch` |
| 对可空字段直接算算术 | `if p.age != null: p.age + 1`（字段不自动收窄） | `InvalidOperator` |
| 打印类实例或枚举 | `print(Profile.new())`、`print(Status.Running)` | `EmitError`（phase 为 emit） |
| 用类名当函数构造 | `with Scope("x"):` | `NotCallable` |

:::note 一个错误可能伴随其它诊断
编译器按阶段报告问题：一个 `MissingReturn` 往往会在别的错误之后一起出现；一个错误也可能在不同位置报告两次（如上面的两条 `TypeArgumentCount`）。读诊断时先看第一个 error，再按 `code` 归类；不要把“诊断条数”当成唯一判断标准。
:::

**检查点**：用 `jadeer check .\neg-raise-base.jde --json` 时，`ok` 为 `false`，`diagnostics[].code` 里有 `InvalidRaiseOperand`；用 `jadeer check .\neg-with-alias-assign.jde --json` 能看到 `AssignToConst`。如果 `jadeer check` 直接返回退出码 0，检查命令里是不是把文件写成了别的文件名或漏了 `--json`（`--json` 只是改变输出形式，不会改变是否编译失败）。

---

## 小结与练习

**要点回顾。**

- 类把数据（字段）和行为（方法）放在一起；字段必须有初值，`self` 属于实例方法；字段默认公开。可空字段不参与流敏感收窄，先把值放进局部变量。
- `_init` 管构造；字段初始化先于构造器，并且先基类后子类；祖先有 `_init` 时子类必须出现 `super._init(...)`。`extends` 单继承；直接调用按实际类动态分派，绑定的方法引用按静态类型解析。
- `enum` 成员是独立的枚举值；`static` 成员属于声明类；类内 `const` 是编译期常量。静态成员不能经实例访问，静态方法不参与虚分派。
- `is` / `is not` 做类型测试并收窄，`as` 只对已经用 `is` 确认的值使用；可空 `as Callable?` 可以返回 `null`。泛型实参必须显式写出，运行期类型擦除。
- `abstract class` 不能实例化，具体子类要实现抽象方法；`trait` 复制成员且 `is TraitName` 不沿 trait 的 `uses` 传递；`interface` 是约定，实现可以普通或显式，接口类型可以多态使用。
- 语言异常用 `raise` 主动抛出；`try` / `except` / `else` / `finally` 分别负责尝试、匹配、成功后续和必做清理；`except` 可接 `raise` 的语言异常，也可用 `except Host*`（基类 `HostError`）接住宿主异常；`except ValueError` / `except Exception` 接不住宿主异常；虚拟机错误既不接住也不执行 `finally`。
- `with` 用 `_enter` / `_exit` 管理资源：左进右出，异常抑制看 `_exit` 的 `true`，`_exit` 抛错会替换异常；`return` / `break` / `continue` 也会清理。只有带正确钩子的用户类（或收窄后的类值）才能作管理器。

**练习**（做完一个再看下一个；验收条件都可实际运行检查）：

1. 在 `t4-15-report.jde` 里把 `var format: ReportFormat = ReportFormat.Plain` 改成 `ReportFormat.Csv` 并运行。验收：横幅变成 `== csv ==`，报告第一行是 `word,count`，最后出现 `csv rows 7`，其余结构不变。改完换回 `Plain`。
2. 给 `Exporter` 增加第三个具体子类 `TsvExporter`，导出以制表符分隔的 `word<TAB>count` 行。在 `ReportFormat` 中加 `Tsv` 并在 `select_exporter` 里选择它。验收：`jadeer check` 成功；运行输出中出现 `== tsv ==` 和制表符分隔的行；`is CsvExporter` 的分支仍然正确。
3. 修改 `Suppress._exit`，让它只在 `error is ValueError`（或 `error is ValueError` 的等价判断）时返回 `true`，其他异常返回 `false`。验收：`raise ValueError` 仍被抑制、`raise TypeError` 会继续传播到外层（各自加一个 `try` 验证）。
4. 给 `t4-08-generics.jde` 增加 `var box: Box[Report] = Box[Report].new()`，把一个报告放进去并取回。注意 `Box` 的类型实参、`Report` 是否可作泛型实参。验收：`jadeer check` 成功，`box.first_or(...)` 取回的对象仍能调用 `render()`。
5. 给 `Document` 增加 `var subtitle: String? = null`，在 `main` 里通过局部变量把它打印出来，并尝试直接写 `doc.subtitle + "!"`。验收：你能说出直接写为什么报 `InvalidOperator`，以及怎样用局部收窄改对。
6. 给 `build_report` 加一个可选的 `minimum: int` 概念：如果传入负数阈值，抛一个用户异常 `ThresholdError`（继承 `Exception`）。验收：负数阈值被 `except ThresholdError as e` 接住并打印消息；正常阈值走 `else`；`finally` 仍执行。

## 下一步

你已经会让对象自己报错、自己清理，也知道怎样在继承层次上分派。下一篇 [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/) 会把这些对象当作被分类的数据：用 `match` / `case` 分派命令和配置，用 `signal` 在对象之间同步地通报事件，再把它们组合成事件驱动的 WordLab v5。

参考页：[异常处理](/docs/exceptions/)、[类与继承](/docs/classes/)、[上下文管理 with](/docs/with/)、[泛型与抽象类型](/docs/generics-abstractions/)、[工具与诊断](/docs/cli-diagnostics/)；回到[文档总览](/docs/)。
