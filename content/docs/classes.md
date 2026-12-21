---
title: 类与继承
description: 用类定义自己的类型：字段、方法、构造器，以及单继承与方法覆写。
section: 语言指南
order: 6
updated: 2026-12-21
---

类把数据和操作这些数据的方法组织在一起。Jadeer 的类支持单继承与方法覆写。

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

## 类的限制

| 限制 | 违反时的错误关键词 |
|---|---|
| 一个类只能有一个父类 | — |
| 字段必须带初始值 | `UninitializedField` |
| 子类字段不能与父类字段同名 | `shadows an inherited field` |
| 没有 `static` 成员 | `static field ... is not supported` |
| 没有 `super` | `method call not resolved` |
| 子类不能重新定义 `_init` | `overrides an inherited constructor` |

:::note 错误在哪一步报告
字段缺少初始值由语义分析报告（`SEMA ERROR`）。其余几项由字节码发射器报告（`JBC ERROR`）。两种情况下编译器都**不会写出 `.jbc`**。直接经 `jadeer-vm` 运行 stage1 时退出码仍为 0（以 `JBC: wrote` 是否出现为准）；推荐使用统一 `jadeer build/check/run`：编译失败返回退出码 4，并可用 `--diagnostics-json` 或 `check --json` 获得结构化诊断（`phase="sema"` / `phase="emit"`）。
:::

## 下一步

- [类型与容器](/docs/types-collections/)：字段中常用的容器类型。
- [标准库](/docs/stdlib/)：文件读写与命令行参数。
