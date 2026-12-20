---
title: 函数与可空安全
description: 当前公开 Jadeer 子集的函数声明、显式类型、递归、可空类型 T? 与 null 的现有行为、is/as 边界，以及尚未完整实现的流敏感收窄与高级调用形态。
section: 语言指南
order: 3
updated: 2026-12-21
---

公开仓库的自举编译器已支持带类型标注的顶层函数、递归、可空类型 `T?` / `null` 的部分语义，以及类与枚举目标上的 `is` / `is not` / `as`。不存在 Rust 参考实现或 Rust CLI；函数与可空规则以当前自举编译器与 native VM 的行为为准。

## 函数声明

```jadeer
func greet(name: String) -> String:
    return "Hello, " + name

func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    print(greet("Jadeer"))
    print(add(1, 2))
```

- 返回类型必须写出；`main()` 通常为 `func main() -> void:`。
- 顶层函数支持递归与互相调用；函数调用必须给出正确个数与类型的参数。
- 当前不支持：默认参数、varargs、`out` 参数、关键字实参、调用展开、lambda/匿名函数、闭包/自由变量捕获、函数内嵌套声明、函数重载与泛型函数。
- 没有 `Callable` 函数值类型或 `Task[T]`；不能把函数作为值传递。需要复用行为时请通过模块函数与类方法组织。

## 可空类型 T?

`T?` 表示一个值可能是 `T` 或 `null`；默认类型（没有 `?`）不应接受 `null`。

```jadeer
func maybe(flag: bool) -> int?:
    if flag:
        return 5
    return null

func main() -> void:
    var present: int? = maybe(true)
    var missing: int? = maybe(false)
    if present == null:
        print("none")
    else:
        print("some", present)
    if missing == null:
        print("none")
```

当前子集的边界：

- 可空值支持与 `null` 的相等/不等比较；`print` 接受 `int`、`bool`、`String`、`null` 及其可空形式。
- 自举编译器已有部分 nullable 类成员访问 lowering（例如 `owner: Symbol?` 在 `owner != null` 之后访问 `owner.type`）；但**完整的流敏感收窄与确定赋值（DA）尚未实现**，不要假设任意 `if x != null:` 之后都能直接访问成员。
- `len` 不接受可空 String（相关负例会被拒绝）；`print(float)` 也不支持。
- 可空值不应被静默赋给非空类型；不能确定时请用 `if x == null` 显式分支，或在当前子集中使用非可空的值类型。
- 没有 Option/Result 标准类型、`?`/`!` 操作符或空合并运算符（如 `??`）。

## 类型测试：is / is not / as

- 目标类型支持**类与顶层 enum**（非任意类型，也不支持泛型目标）。
- `is` / `is not` 可用于运行时类型判断；`as` 用于类/枚举边界的转换。转换失败时不要假设存在完整的 nullable 收窄流程——当前子集的流敏感分析有限。
- `as` 不是通用数值转换：`int()`、`float()`、`bool()`、`String()` 转换函数尚未纳入自举编译器。
- 没有 `any` 类型或动态类型边界；没有泛型、trait/interface 或 `super` 类型关系。

## 错误处理与函数边界

- 没有语言级 `try/except/finally`、`raise`、`match` 或 `with`。
- 运行期错误（除零、越界、栈溢出、步数耗尽、I/O 失败、非法 Host Builtin 参数等）通过 native VM 的异常/错误通道报告，并影响 `jadeer-vm` 退出码；详见[工具与诊断](/docs/cli-diagnostics/)。
- 当前没有 `assert` 内建可用；需要检查时请显式写 `if` 并输出/返回。

## 尚未实现的完整语言设计

以下内容只属于后续设计，不在公开版本中：

- 流敏感可空收窄、确定赋值（DA）与完整 MissingReturn 检查；
- 默认/关键字/varargs/`out` 参数与展开实参；
- 泛型函数与上界、抽象类/trait/interface；
- 闭包、`Callable`、`Task[T]`、async/await 与 signal；
- 异常类型层次与语言级异常处理。

相关页面已标记为“未实现”，不是可用功能。继续阅读[类型与容器](/docs/types-collections/)、[类与继承](/docs/classes/)或[语言概览](/docs/language-overview/)。
