---
title: 异常与模式匹配
description: 掌握可捕获异常、try/except/else/finally、assert、match 的穷尽模式，以及 with 上下文协议。
section: 语言指南
order: 7
updated: 2026-12-21
---

Jadeer 把“失败”与“值的形状”分别交给两套机制处理：异常用于非局部错误传播，`match` 用于在单一值上做可穷尽、不可失败漏判的分派，`with` 则保证成对清理。

:::note 实现路径 · 2026-12-21
本页语义由 Rust 参考实现完整支持。当前自举编译器尚未覆盖语言级异常、`match` 与 `with`；原生 VM 已具备 throwable、异常表与 `finally` 底层，但当前自举发射器尚未把语言级异常/模式匹配接入这些语义（运行期失败可表现为 Host 异常）。请用 Rust CLI 运行本页示例。
:::

## 异常类型

内建异常以 `BaseException` 为根，`Exception` 及其子类构成日常可捕获错误的主要家族：

| 家族 | 示例 |
|---|---|
| 一般错误 | `Exception`、`RuntimeError`、`ValueError`、`TypeError`、`NotImplementedError` |
| 算术与断言 | `ZeroDivisionError`、`AssertionError` |
| 容器与访问 | `KeyError`、`IndexError` |
| I/O 与系统 | `OSError`、`FileNotFoundError`、`PermissionError`、`TimeoutError`、`ConnectionError` |
| 基类与其他 | `BaseException` 及若干内部控制用异常子类 |

`std.async.CancelledError` 直接继承 `BaseException`，**不是** `Exception` 的子类，因此普通的 `except Exception:` 不会捕获它。

## raise 与自定义异常

用户异常通过继承 `Exception` 定义。异常对象带有 `message` 字段，子类可以像普通类一样添加字段：

```jadeer
class AppError:
    extends Exception
    var code: int = 0

    func _init(message: String, code: int) -> void:
        super._init(message)
        self.code = code

func may_fail(ok: bool) -> void:
    if not ok:
        raise AppError.new("bad input", 7)

func main() -> void:
    try:
        may_fail(false)
    except AppError as e:
        print(e.message, e.code)
```

输出 `bad input 7`。`raise` 抛出异常对象（或重新抛出当前异常），也支持 `raise ... from ...` 记录原因链。运行期失败（如除零、缺失键、越界、断言失败）会映射为对应的可捕获异常。

## try / except / else / finally

```jadeer
func main() -> void:
    try:
        var x: int = 1 // 0
        print(x)
    except ZeroDivisionError as e:
        print("caught", e.message)
    else:
        print("no error")
    finally:
        print("always")
```

- `except` 分支按从上到下顺序匹配第一个兼容类型；更具体的异常应写在更通用的前面。
- `else` 只在 `try` 块没有抛出异常时执行。
- `finally` 在正常完成、异常、`return`、`break`、`continue` 等离开路径上都会执行；其中的控制流转移按语言正常规则生效。
- 未被捕获的异常由宿主包装成未捕获异常报告，CLI 返回非零退出码。

## assert：可捕获的断言失败

```jadeer
func main() -> void:
    assert(1 + 1 == 2, "math works")
    try:
        assert(false, "boom")
    except AssertionError:
        print("assert caught")
```

- 第二个消息参数是可选的，并且**惰性求值**：只有断言失败时才计算消息表达式。
- 失败抛出可捕获的 `AssertionError`。当前没有“发布模式自动移除断言”的语义。

## match：单次求值、不贯穿、要求穷尽

`match` 对 subject 只求值一次，按顺序尝试分支，命中后执行对应代码块，不存在 C 风格贯穿。

```jadeer
func classify(x: int) -> String:
    match x:
        case 1:
            return "one"
        case 2 | 3:
            return "two-or-three"
        case n if n > 10:
            return "big"
        case _:
            return "other"

func main() -> void:
    print(classify(1), classify(3), classify(11), classify(4))
```

输出 `one two-or-three big other`。可用的基本模式：

- 字面量：`1`、`"s"`、`true`、`null`；
- 通配 `_`；
- 或模式 `p1 | p2`；
- 捕获变量 `n`；
- 守卫 `case n if n > 10:`，条件必须为 `bool`；
- `as` 绑定：`case pattern as name:`。

### 枚举、序列、映射与类模式

```jadeer
enum Color { RED, GREEN, BLUE }

func describe(c: Color) -> String:
    match c:
        case Color.RED:
            return "red"
        case Color.GREEN | Color.BLUE:
            return "other"
```

这个函数不需要 `_` 兜底，因为分支已经覆盖模块级枚举的全部成员。其他形状：

```jadeer
func inspect(xs: Array[int], d: Dictionary[String, int]) -> void:
    match xs:
        case []:
            print("empty")
        case [head, *rest]:
            print("head", head, "rest", len(rest))
        case _:
            print("other")

    match d:
        case {"k": value, **rest}:
            print(value, len(rest))
        case _:
            print("no k")
```

序列模式 `[p1, p2]` 只能匹配**长度恰好**相等的 Array（Tuple 可按位置模式匹配）；`[head, *rest]` 把剩余元素绑定为新数组。映射模式按键匹配，`**rest` 绑定剩余键值组成的新字典。捕获不会修改被匹配对象。

类模式必须使用具体用户类作为模式头；字段子模式按字段名匹配，可嵌套：

```jadeer
class Animal:
    var legs: int = 4

class Dog:
    extends Animal
    var name: String = ""

func main() -> void:
    var a: Animal = Dog.new()
    match a:
        case Dog(name = n, legs = l):
            print("dog", n, l)
        case Animal(legs = l) as whole:
            print("animal", l, whole is Animal)
        case _:
            print("other")
```

### 穷尽性与不可达

- 编译器要求 `match` 穷尽：可以使用 `_`、不带守卫的捕获变量兜底，或对模块级枚举覆盖全部成员（若 subject 可空，还要覆盖 `null`）。
- 守卫**不算**穷尽兜底：`case n if n > 10:` 之后仍需要覆盖剩余情况。
- 重复或明显不可达的分支会产生诊断。
- 接口类模式只能使用空字段形式（如 `case Named():`）；内建异常类与枚举不能作为类模式头。

## with：成对进入与退出

类可以提供 `_enter` 与 `_exit` 协议，供 `with` 管理资源。`_enter` 的返回类型就是 `as` 绑定值的类型。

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

输出顺序为 `enter outer`、`body 7`、`exit outer`。规则：

- 正常退出时 `_exit` 收到 `null`；因异常退出时收到异常对象。
- `_exit` 返回 `true` 表示**抑制**该异常，返回 `false` 让它继续传播。`_exit` 自己抛出的异常会替换正在传播的异常。
- 多个管理器用逗号分隔：进入按从左到右，退出按从右到左。后一个管理器进入失败时，之前已进入的管理器会逆序收到 `_exit`。
- `return`、`break`、`continue`、`raise` 穿过 `with` 都会触发相应的 `_exit`。
- 可作为管理器的类型必须有静态 `_enter`/`_exit`；`any` 值按运行期协议动态处理，接口类型接收者不能直接作为静态管理器。

:::warning match 与 with 的边界
`match` 的捕获与守卫不会让所有分支都穷尽；`with` 只负责清理，不负责吞掉任意错误。不要把两者当作 `try` 的替代品：需要捕获并继续处理异常时，仍应显式使用 `try / except`。
:::

## 下一步

继续阅读[异步与信号](/docs/async-signals/)，了解 `try`/`finally`/`with` 如何跨越协程挂起点，以及异常在 `await` 位置如何重新抛出。
