---
title: 上下文管理 with
description: 用 _enter / _exit 协议成对进入与退出资源：多管理器、异常抑制与替换、return/break/continue 清理。
section: 语言指南
order: 10
updated: 2026-12-25
---

`with` 让一个对象在代码块开始时“进入”、结束时自动“退出”，常用来成对获取与释放资源。它通过 `_enter` / `_exit` 两个方法协议工作，支持多个管理器、异常抑制与替换，以及在 `return` / `break` / `continue` 离开时清理。`with` 可以与[模式匹配](/docs/match-case/)、异常处理等特性自由组合。

## 基本写法

`with <表达式> [as 名字]:` 后跟一个**缩进**的代码块。管理器类提供 `_enter` 与 `_exit` 两个实例方法：

```jadeer
class Scope:
    var name: String = ""

    func _init(name: String) -> void:
        self.name = name

    func _enter() -> int:
        print("enter", self.name)
        return 7

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.name)
        else:
            print("exit with error:", self.name, error.message)
        return false

func main() -> void:
    with Scope.new("outer") as v:
        print("body", v)
```

```text
enter outer
body 7
exit outer
```

- `_enter() -> T`：实例方法，**零个显式参数**；返回值绑定给 `as` 后面的名字，所以上例的 `v` 类型是 `int`。返回值是 `void` 时不能写 `as`（报 `InvalidEnterHook`）。
- `_exit(error: BaseException?) -> bool`：实例方法，**恰好一个普通参数** `BaseException?`，返回 `bool`。钩子的参数个数、类型、静态/实例形态或返回类型不符时报 `InvalidEnterHook` / `InvalidExitHook`。
  - 正常结束（以及 `return` / `break` / `continue` 离开）时 `error` 是 `null`；
  - 主体异常离开时 `error` 是正在传播的异常对象，可以读 `error.message`，也可以用 `error is ValueError` 这样的类型判断；
  - 返回 `true` 表示**抑制**这个异常（语句正常结束，继续执行 `with` 之后），`false` 表示继续传播。非异常路径上的返回值（含 `true`）没有效果。
- 协议只认 `_enter` / `_exit` 这两个名字（没有 `__enter__` / `enter`）。查找沿类的继承链进行，运行时按实际类虚分派；trait `uses` 复制来的成员也可以作钩子。
- `as` 后面的名字只在 `with` 的代码块内可见、可遮蔽外层变量，并且是**只读**的：赋值、复合赋值或把它作为 `out` 实参都会报 `AssignToConst`。

## 多个管理器

用逗号写多个管理器，可以省略别名：

```jadeer
class Probe:
    var tag: String = ""

    func _init(tag: String) -> void:
        self.tag = tag

    func _enter() -> String:
        print("enter", self.tag)
        return self.tag

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.tag, "null")
        else:
            print("exit", self.tag, "err", error.message)
        return false

func main() -> void:
    with Probe.new("a") as a, Probe.new("b") as b:
        print("body", a, b)
    with Probe.new("x") as x, Probe.new("y") as y, Probe.new("z"):
        print("three", x, y)
```

```text
enter a
enter b
body a b
exit b null
exit a null
enter x
enter y
enter z
three x y
exit z null
exit y null
exit x null
```

- **进入**按从左到右、逐条目交错：求值第一个管理器 → 调用它的 `_enter()` → 求值第二个管理器 → 调用它的 `_enter()`，依此类推；
- **退出**严格从右到左（先最后进入的 `_exit`，再前一个的 `_exit`）；
- 如果某个管理器在求值或 `_enter` 时抛异常，它自身的 `_exit` **不**调用，已经进入的条目会以该异常为实参逆序执行 `_exit`；
- 后面的条目表达式看不到前面的别名（引用会报 `UndefinedName`），但代码块里所有别名都可见。
- 同一条 `with` 的别名不能同名（报 `DuplicateDeclaration`），也不能用 `_` 作别名（报 `ReservedName`）。

## 异常、抑制与替换

```jadeer
class Guard:
    func _enter() -> int:
        return 1

    func _exit(error: BaseException?) -> bool:
        if error == null:
            return false
        print("caught by guard:", error.message)
        return true            # 抑制这个异常

func main() -> void:
    with Guard.new() as g:
        print("before")
        raise ValueError.new("boom")
    print("after")
```

```text
before
caught by guard: boom
after
```

- 异常路径上，任一 `_exit` 返回 `true` 就会在全部退出完成后抑制当前异常；但**其余已进入条目的 `_exit` 仍会执行**，并且仍收到同一个异常。
- `_exit` 自己抛出异常会**替换**当前异常（原来挂起的 `return` / `break` / `continue` 也会被丢弃），抑制标记随之复位；更外层的 `_exit` 收到的就是新异常。在正常路径上 `_exit` 抛出的异常同样成为新的异常，外层 `_exit` 仍可抑制它。
- 非异常路径（正常结束、`return`、`break`、`continue`）：先执行全部 `_exit(null)`，返回值无效，然后才完成原来的返回/跳出。`return` 的表达式在退出之前求值。
- `with` 在 `try` 里时，未抑制的异常由外层 `except` 捕获；`try/finally` 在 `with` 里面时，内层 `finally` 先于 `_exit`。`with` 内被处理的异常不会传到 `_exit`（`error` 仍是 `null`）。
- 外层 `finally` 里有 `with`，且 `with` 抑制了它自己块内的异常时，`finally` 原本挂起的异常/返回仍会继续传播。

:::warning 两个常见误区
- `_exit` 返回 `true` 只在异常路径产生抑制效果；正常结束、`return`、`break`、`continue` 离开时它不改变控制流。
- `_exit` 自己抛出的异常会替换当前异常（正常路径上则成为新的异常）；原来挂起的 `return` / `break` / `continue` 不会再执行。
:::

下面的程序演示 `try` / `except` / `else` / `finally`、`return` 与 `with` 的实际先后顺序：

```jadeer
class Probe:
    var tag: String = ""

    func _init(tag: String) -> void:
        self.tag = tag

    func _enter() -> String:
        print("enter", self.tag)
        return self.tag

    func _exit(error: BaseException?) -> bool:
        if error == null:
            print("exit", self.tag, "null")
        else:
            print("exit", self.tag, "err", error.message)
        return false

func caught_inside() -> void:
    with Probe.new("bt"):
        try:
            raise ValueError.new("inner")
        except ValueError as e:
            print("caught", e.message)
        else:
            print("else")
        finally:
            print("finally")
        print("body-after")

func normal_else() -> void:
    with Probe.new("ok"):
        try:
            print("try-ok")
        except ValueError:
            print("caught?")
        else:
            print("else")
        finally:
            print("finally")

func escape() -> void:
    try:
        with Probe.new("esc"):
            raise ValueError.new("boom")
    except ValueError as e:
        print("outer caught", e.message)

func return_through_finally() -> int:
    try:
        with Probe.new("ret"):
            try:
                print("body-ret")
                return 4
            finally:
                print("inner-finally")
    finally:
        print("outer-finally")

func main() -> void:
    caught_inside()
    normal_else()
    escape()
    print("got", return_through_finally())
```

```text
enter bt
caught inner
finally
body-after
exit bt null
enter ok
try-ok
else
finally
exit ok null
enter esc
exit esc err boom
outer caught boom
enter ret
body-ret
inner-finally
exit ret null
outer-finally
got 4
```

## 哪些表达式可以作管理器

管理器的静态类型必须是一个**用户类**：编译器要在编译期知道 `_enter` / `_exit` 的签名。这些都合法：

- 类实例、抽象类类型的变量（运行期按实际子类分派）、泛型类实例 `Box[int].new()`；
- 有界类型参数 `T: Base`（按上界解析协议）；
- 经流收窄后的 nullable 类：`if m != null: with m:`；
- 经流收窄后的 `any`：`if a is C: with a:`；
- 返回管理器的函数调用（含默认、关键字、varargs、`out` 与展开实参）、`static` 方法、条件表达式等任意表达式。

静态类型不是用户类的值会报 `InvalidContextManager`：标量、字符串、容器、枚举、内建异常类、接口类型、未收窄的 `T?`、无界类型参数、`void` 等。`any` 类型的管理器同样会被拒绝，要先用 `if a is C:` 或其他方式收窄到具体类。用户异常类虽然是用户类，但没有 `_enter` / `_exit`，会报 `InvalidEnterHook` / `InvalidExitHook`。

## 语法边界

- `with` 是**语句**，不是表达式；不能出现在变量初值、`return`、实参等位置。
- 代码块必须换行并缩进（没有单行 `with ...: pass`）；至少一条语句（可以写 `pass`）。
- 不支持尾逗号、逗号后换行拆分条目、别名上的类型标注、`with ... else`。
- `with (a, b):` 的 `(a, b)` 是 Tuple 表达式，不是管理器列表（会报 `InvalidContextManager`）；要写逗号列表请直接写 `with a as x, b as y:`。
- 别名不能是 `_`（`ReservedName`）；同一条 `with` 的两个条目不能同名（`DuplicateDeclaration`）；别名不能赋值、复合赋值或作为 `out` 实参（`AssignToConst`）。

`with` 独有的诊断码是 `InvalidContextManager`、`InvalidEnterHook`、`InvalidExitHook`；其余情况复用 `ReservedName`、`DuplicateDeclaration`、`AssignToConst`、`UndefinedName`、`TypeMismatch`、`MissingReturn` 等既有码。

## 与其它特性一起用

- `with` 可以出现在 `if` / `while` / `for` / `try` / `except` / `else` / `finally` / `match` 的代码块里；`with` 内也可以用 `match`、`try/finally`、`return` / `break` / `continue`。`match` 的绑定和 `with` 的别名可以互相配合：`with` 可以包住 `match`，`match` 的绑定也可以作为管理器。
- 流分析：正常出口的状态 = 代码块正常出口的状态（块内给外层局部赋的值在 `with` 之后仍确定已赋值）；块内新学到的 nullable 收窄**不**流出 `with`。
- 默认参数、关键字实参、varargs、`out` 参数与 `*`/`**` 实参展开在管理器表达式与钩子方法体里照常使用；钩子自身的签名是固定的（`_enter` 不能有参数、`_exit` 只能有一个普通参数），带默认值、`out`、varargs 或错误的返回类型会被拒绝。
- 跨模块导入的类、工厂函数与泛型类都可以作管理器；`with` 也可以写在 `static` 方法和 `_init` 里，覆写钩子时可以调用 `super._enter()` / `super._exit(error)`。
- `with` 别名是只读的，可以被闭包捕获（`with` 结束后仍可读取）；lambda 体内也可以使用 `with`，其中的 `return` 与异常照常触发 `_exit`。详见[函数值、lambda 与闭包](/docs/closures/)。

## 延伸阅读

- [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)：`with`、异常与抽象的完整练习
- [教程 5：模式匹配与 signal 信号](/docs/tutorial-match-and-signals/)：`match` 与 `with` 的组合
- [模式匹配 match / case](/docs/match-case/)
- [异常处理](/docs/exceptions/)——异常层级与 `try/except/finally`
- [类与继承](/docs/classes/)——`_init`、方法与 `super`
- [泛型与抽象类型](/docs/generics-abstractions/)——抽象类、泛型类与 trait 都可以作管理器
- [函数值、lambda 与闭包](/docs/closures/)
