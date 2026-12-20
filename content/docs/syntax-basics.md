---
title: 基础语法
description: 当前公开 Jadeer 子集的缩进、变量与常量、类型、运算符、控制流、函数与模块导入；全部由自举编译器编译并在 native VM 上执行。
section: 语言指南
order: 2
updated: 2026-12-21
---

Jadeer 用缩进表示代码块，源码文件为 `.jde`。公开仓库的自举编译器只接受下面这个**当前子集**；本页所有片段都限定在该子集内，全部由自举编译器编译并在 native VM 上执行。

## 源码、缩进与注释

- `.jde` 文件；推荐使用 4 个空格缩进，不要混用 tab 与空格。
- 用冒号 `:` 引入 `if` / `elif` / `else` / `while` / `for` / `func` / `class` 等代码块；没有分号和 `{}`。
- `#` 开始行注释。当前公开子集没有可执行的文档注解/`@export`/`@tool`/`prompt` 元数据。
- 入口是顶层 `func main() -> void:`。

```jadeer
# 顶层函数示例
func add(a: int, b: int) -> int:
    return a + b

func main() -> void:
    if add(1, 2) == 3:
        print("add ok")
    else:
        print("add bad")
```

## 变量与常量

`var` 与 `const` 必须写出类型；当前子集不依赖类型推断。

```jadeer
const LIMIT: int = 10
var total: int = 0

func main() -> void:
    for i in range(4):
        total += i
    print(LIMIT, total)
```

- 顶层 `var` / `const` 与局部变量都使用显式类型。
- 类实例字段必须在声明处带初始值；详见[类与继承](/docs/classes/)。
- 赋值使用 `=`；支持 `+=`、`-=` 等复合赋值，作用于局部变量、全局变量与字段；数组元素不支持复合赋值（写成 `xs[i] = xs[i] + v`）。
- 当前子集没有 `static` 成员、类内 `const` 或完整的确定赋值分析。

## 值与基本类型

| 类型 | 说明 | 示例 |
|---|---|---|
| `int` | 整数；支持负数与位运算 | `42`、`-7`、`0xFF` 不是当前子集承诺的字面量语法，请用十进制 |
| `float` | IEEE 754 binary64 双精度浮点，字面量正确舍入 | `3.14`、`1.0e3` |
| `bool` | 布尔值 | `true`、`false` |
| `String` | UTF-8 字符串，支持转义；索引按 Unicode 标量 | `"Jadeer"`、`"A中😀"` |
| `void` | 无返回值 | 函数返回类型 |
| `T?` | 可空类型 | `int?`、`String?` |

- `int` 与 `float` 不会静默互相赋值；`/` 为真除法并产生 `float`，整数除法用 `//`。
- 可空类型：`null` 可赋给 `T?`；当前可空值只支持相等比较，nullable 类成员访问只有部分 lowering 支持；完整流敏感收窄尚不完整。详见[函数与可空安全](/docs/functions-null-safety/)。
- 不存在 Tuple、Dictionary、Set、Range 类型或 `Task`/`Callable`；`range(...)` 的结果是 `Array[int]`。

## 运算符与表达式

```jadeer
func main() -> void:
    print(7 + 3, 7 - 3, 7 * 3, 7 // 2, 7 % 2, 2 ** 8)
    print(1 < 2, 1 <= 2, 1 == 1, 1 != 2)
    print(true and false, true or false, not false)
    print(true if 1 < 2 else false)
    print("ell" in "Hello", "x" not in "Hello")
```

输出为：

```text
10 4 21 3 1 256
true true true true
false true true
true
true true
```

| 类别 | 运算符 |
|---|---|
| 算术 | `+`、`-`、`*`、`/`、`//`、`%`、`**`；`/` 的结果是 `float`，而 `print` 尚不支持 float，可存到变量或传给 `float_bits` 验证 |
| 比较 | `==`、`!=`、`<`、`<=`、`>`、`>=` |
| 逻辑 | `and`、`or`、`not`；`and`/`or` 短路求值 |
| 位运算 | `&`、`|`、`^`、`~`、`<<`、`>>`（整数） |
| 条件表达式 | `a if condition else b` |
| 成员测试 | String 的 `in` / `not in` 子串测试；Array 的成员测试/相等不在当前子集保证内 |
| 类型测试 | 类与枚举目标上的 `is` / `is not` / `as` |

补充：`+` 可用于 String 拼接；Array 支持下标读写、`append`、`pop` 与 `len`，但不支持 `+` 拼接（请用 `append` 循环或 `std.bytes.concat`）。

## 条件与循环

### if / elif / else

```jadeer
func grade(score: int) -> String:
    if score >= 90:
        return "A"
    elif score >= 60:
        return "B"
    else:
        return "C"
```

条件必须是 `bool`，不会把任意值隐式当作真假。

### while、break、continue

```jadeer
func main() -> void:
    var i: int = 0
    while i < 4:
        i += 1
        if i == 2:
            continue
        print("i", i)
```

`break` 结束最近一层循环，`continue` 进入下一次迭代。

### for

```jadeer
func main() -> void:
    var total: int = 0
    for i in range(4):
        total += i
    print(total)

    var xs: Array[int] = [1, 2, 3]
    for x in xs:
        print(x)
```

- `for` 循环变量不能写类型注解。
- 当前 `for` **只遍历 `Array`**；`range(n)` / `range(a, b)` 会物化为 `Array[int]`，步长 +1，只支持 1–2 个参数。
- 不存在 `match`、`with`、`try/except/finally`；也不存在 Dictionary/Set/String 的直接 `for` 遍历。

### pass 与 return

```jadeer
func noop() -> void:
    pass

func early(x: int) -> int:
    if x < 0:
        return 0
    return x
```

`pass` 是空语句；非 `void` 函数须在所有路径返回值。

## 函数与模块导入

```jadeer
func add(a: int, b: int) -> int:
    return a + b
```

- 顶层函数可以递归；当前不支持默认参数、varargs、`out`、关键字实参、调用展开、lambda/匿名函数/闭包、`Callable` 或 `Task`。
- 没有泛型类型参数；没有 `static` 方法；方法默认是实例方法。
- 用户模块：`from util.greet import greet`、`from a.b import name as alias`、相对导入 `from ..sibling.mod import x`、用户模块的 `from mod import *`。
- 项目模式需传 `--sema-root <project-root>`；import 路径以 `.` 分隔映射到文件，例如 `from util.greet import greet` → `<root>/util/greet.jde`。循环导入只诊断，不支持模块别名成员访问。

## 常见语法误区

| 写法 | 问题 | 当前正确做法 |
|---|---|---|
| `var x = 1` | 缺少类型 | `var x: int = 1` |
| `for x: int in xs:` | `for` 变量不允许类型注解 | `for x in xs:` |
| `if 1:` | 条件必须为 bool | `if x != 0:` 或 `if flag:` |
| `try/except`、`match`、`await`、`@tool` | 当前公开子集未实现，会被拒绝 | 只用本页与[语言概览](/docs/language-overview/)列出的语法 |
| 非 void 函数有路径未返回 | 返回完整性错误 | 所有路径返回值 |

继续阅读[函数与可空安全](/docs/functions-null-safety/)、[类型与容器](/docs/types-collections/)与[类与继承](/docs/classes/)。
