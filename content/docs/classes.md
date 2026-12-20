---
title: 类与继承
description: 当前公开 Jadeer 自举子集的普通类、带初始值字段、_init/C.new、单继承、方法覆写与动态分派，以及尚未实现的泛型/static/super/interface 等。
section: 语言指南
order: 6
updated: 2026-12-21
---

公开仓库的自举编译器支持**普通非泛型类**：带初始值的实例字段、实例方法、`self`、`_init` 构造器与 `Type.new(args)`、单继承 `extends`、继承字段与方法、方法覆写与基类引用上的动态分派。没有 Rust 参考实现；下面只描述当前可编译并在 native VM 上运行的子集。

## 类与字段

```jadeer
class Greeter:
    var name: String = "Jadeer"

    func greet() -> String:
        return "Hello, " + self.name

func main() -> void:
    var g: Greeter = Greeter.new()
    print(g.greet())
```

- 实例字段必须**在声明处带初始值**；不能只声明字段后在 `_init` 中再确定赋值。可空字段如需初值 `null`，请显式写 `= null`。
- 方法可以读取/写入 `self.field`，也可以直接使用字段名；方法调用支持隐式 `self`。
- 字段默认公开；当前没有 `private`/`protected` 或 `static` 成员、类内 `const`。
- 当前没有泛型类、abstract class、trait、interface 或 `implements`。

## 构造器与 C.new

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

- `_init` 必须带 `-> void` 返回类型；`Type.new(args...)` 分配对象并调用对应构造器。
- 没有 `_init` 的类支持零参 `Type.new()`，并沿基类链查找祖先构造器。
- 派生类不能用 `_init` 覆写继承来的构造器；不支持 `super._init`，也没有 `super` 方法调用语法。
- 构造时字段默认值先按基类到派生类的顺序初始化；`C.new` 的参数个数/类型由 Sema 检查。

## 单继承与动态分派

```jadeer
class Animal:
    var legs: int = 4

    func label() -> String:
        return "animal"

class Dog:
    extends Animal
    var tail: int = 1

    func label() -> String:
        return "dog"

func main() -> void:
    var a: Animal = Dog.new()
    var d: Dog = Dog.new()
    print(a.label(), d.label(), d.legs, d.tail)
```

输出为 `dog dog 4 1`。

- `class Dog:` 内的 `extends Animal` 子句指定单继承；派生类继承字段与方法，字段布局为基类字段前缀 + 派生字段。
- 派生类可以覆写基类方法；直接调用和通过基类引用调用都使用动态分派（上例 `a: Animal = Dog.new()` 后 `a.label()` 输出 `dog`）。
- 派生类字段**不能遮蔽**继承字段；当前没有抽象方法、接口实现、多继承或方法重载。
- 继承字段可读写；`self.legs += 1` 等复合赋值作用于字段支持。

## 枚举与类型测试

```jadeer
enum Color { Red, Green, Blue }

func main() -> void:
    var c: Color = Color.Red
    print(c == Color.Red, c == Color.Blue)
```

- 顶层 enum 支持隐式/显式整数值、负值与同值别名；`Color.Red` 访问与 `==`/`!=` 比较。
- `is` / `is not` / `as` 的目标支持类与顶层 enum；不支持泛型目标或任意类型动态转换。
- 枚举与类名字可以被局部变量/字段遮蔽；编译器在 Sema/HIR 中处理这种遮蔽。

## 当前不支持

- 泛型类/方法、`abstract`、`trait`、`interface`/`implements`、`static` 成员、类内 `const`、`super`（含 `super._init`）。
- 方法默认参数、varargs、`out`、关键字实参、闭包；没有 `this` 关键字（使用 `self`）。
- 可空类成员访问只有部分 lowering 支持，完整流敏感收窄/确定赋值尚未完成。
- `print(对象)` 不直接支持；请输出字段或调用返回 String/int/bool 的方法。
- 反射、类元数据 API、动态属性、析构器/继承链上的复杂构造不复存在。

继续阅读[函数与可空安全](/docs/functions-null-safety/)、[类型与容器](/docs/types-collections/)或[语言概览](/docs/language-overview/)。
