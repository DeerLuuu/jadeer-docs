---
title: 上下文管理 with
description: 用 _enter / _exit 协议成对进入与退出资源：多管理器、异常抑制与替换、return/break/continue 清理。
section: 语言指南
order: 10
updated: 2026-12-23
---

从 2026-12-23 的「`with` 语句与资源清理」批次起，native 自举编译器支持 `with` 的 v1 子集（`_enter` / `_exit` 协议、多管理器逆序退出、异常抑制与替换、进入失败清理、`return`/`break`/`continue` 清理）。完整规则、诊断模板、偏差 D-01..D-04 与验证记录见 [JADEER_WITH_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_WITH_CONTRACT.md)。`with` 与 [模式匹配](/docs/match-case/) 现在可以自由组合。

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

- `_enter() -> T`：实例方法，**零个显式参数**；返回值绑定给 `as` 后面的名字，所以 `v` 的类型是 `int`。返回值是 `void` 时不能写 `as`。
- `_exit(error: BaseException?) -> bool`：实例方法，**恰好一个普通参数** `BaseException?`，返回 `bool`。
  - 正常结束（以及 `return` / `break` / `continue` 离开）时 `error` 是 `null`；
  - 主体异常离开时 `error` 是正在传播的异常对象，可以读 `error.message`，也可以用 `error is ValueError` 这样的类型判断；
  - 返回 `true` 表示**抑制**这个异常（语句正常结束，继续执行 `with` 之后），`false` 表示继续传播。非异常路径上的返回值（含 `true`）没有效果。
- 协议只认 `_enter` / `_exit` 这两个名字（没有 `__enter__` / `enter`）。查找沿类的继承链进行，运行时按实际类虚分派；trait `uses` 复制来的成员也可以作钩子。
- `as` 后面的名字只在 `with` 的代码块内可见、可遮蔽外层变量，并且是**只读**的（赋值会报错）。

## 多个管理器

用逗号写多个管理器，可省略别名：

```jadeer
with A.new() as a, B.new() as b:
    print(a, b)

with A.new():
    print("没有别名")
```

- **进入**按从左到右，逐条目交错：求值 A → 调用 `A._enter()` → 求值 B → 调用 `B._enter()`；
- **退出**严格从右到左（先 B 的 `_exit`，再 A 的 `_exit`）；
- 如果第 2 个管理器在求值或 `_enter` 时抛异常，第 2 个自身的 `_exit` **不**调用，已经进入的第 1 个会以该异常为实参逆序执行 `_exit`；
- 后面的条目表达式看不到前面的别名（作用域规则），但代码块里所有别名都可见。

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

- 异常路径上，任一 `_exit` 返回 `true` 就抑制当前异常；但**其余更外层已进入条目的 `_exit` 仍会执行**，并且仍收到同一个异常。全部退出完成后才抑制。
- `_exit` 自己抛出异常会**替换**当前异常（原来挂起的 return/break/continue 也会被丢弃），抑制标记复位；更外层的 `_exit` 收到的就是新异常。
- 非异常路径（正常结束、`return`、`break`、`continue`）：先执行全部 `_exit(null)`，返回值无效，然后才完成原来的返回/跳出。`return` 的表达式在退出之前求值。
- `with` 在 `try` 里时，未抑制的异常由外层 `except` 捕获；`try/finally` 在 `with` 里面时，内层 `finally` 先于 `_exit`。`with` 内被处理的异常不会传到 `_exit`（`error` 仍是 `null`）。
- 外层 `finally` 里有 `with`、且 `with` 抑制了自己的异常时，`finally` 原本挂起的异常/返回仍会继续传播（不会被 `with` 的清掉）。

## 哪些表达式可以作管理器

管理器的静态类型必须是一个**用户类**（也就是有 `_enter` / `_exit` 的类）。这些都合法：

- 类实例、抽象类类型的变量（运行期按实际子类分派）、泛型类实例 `Box[int].new()`；
- 有界类型参数 `T: Base`（按上界解析协议）；
- 经流收窄后的 nullable 类：`if m != null: with m:`；
- 经流收窄后的 `any`：`if a is C: with a:`；
- 返回管理器的函数调用（含默认/关键字/varargs/`out`/展开实参）、`static` 方法、条件表达式等任意表达式。

静态类型不是用户类的值会报 `InvalidContextManager`：标量、字符串、容器、枚举、内建异常类、接口类型、未收窄的 `T?`、无界类型参数、`void` 等。用户异常类虽然是用户类，但没有 `_enter` / `_exit`，会报 `InvalidEnterHook` / `InvalidExitHook`。

## 语法边界（v1）

- `with` 是**语句**，不是表达式；不能出现在变量初值、`return`、实参等位置。
- 代码块必须换行并缩进（没有单行 `with ...: pass`）；至少一条语句（可以写 `pass`）。
- 不支持尾逗号、逗号后换行拆分条目、别名上的类型标注、`with ... else`。
- `with (a, b):` 的 `(a, b)` 是 Tuple 表达式，不是管理器列表；要写逗号列表请直接写 `with a as x, b as y:`。
- 别名不能是 `_`（保留名）；同一条 `with` 的两个条目不能同名；别名不能赋值 / 复合赋值 / 作为 `out` 实参。
- **`any` 类型的动态管理器被拒绝**（D-01，oracle 支持动态按名查 `_enter` / `_exit`，native v1 不支持）；先用 `if a is C:` 或其它方式收窄到具体类。
- 这些是 `with` 独有的诊断码：`InvalidContextManager`、`InvalidEnterHook`、`InvalidExitHook`（其余复用 `ReservedName`、`DuplicateDeclaration`、`TypeMismatch`、`UndefinedName`、`MissingReturn` 等既有码）。

## 与其它特性一起用

- `with` 可以出现在 `if` / `while` / `for` / `try` / `except` / `else` / `finally` / `match` 的代码块里；`with` 内也可以用 `match`、`try/finally`、`return` / `break` / `continue`。
- 流分析：正常出口的状态 = 代码块正常出口的状态（块内给外层局部赋的值在 `with` 之后仍确定已赋值）；块内新学到的 nullable 收窄**不**流出 `with`。
- 默认参数、关键字实参、varargs、`out` 参数与 `*`/`**` 实参展开在管理器表达式与钩子方法体里照常使用；钩子自身的签名是固定的（`_enter` 不能有参数、`_exit` 只能有一个普通参数），带默认值/`out`/varargs 的钩子会被拒绝。
- 跨模块导入的类、工厂函数、泛型类、异常类都可用于 `with`；`static` 方法里、`_init` 里、覆写钩子时调用 `super._enter()` / `super._exit(error)` 都可以。

## 延伸阅读

- [模式匹配 match / case](/docs/match-case/)
- [异常处理](/docs/exceptions/)——异常层级与 `try/except/finally`
- [类与继承](/docs/classes/)——`_init`、方法与 `super`
- [JADEER_WITH_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_WITH_CONTRACT.md)——完整语法、协议、运行期语义、诊断与探针
- [with 批次集成报告](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_WITH_INTEGRATION_REPORT_2026-12-23.md)——验收数字与固定点
