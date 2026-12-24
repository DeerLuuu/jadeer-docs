---
title: 异常处理
description: 用 try / except / else / finally 与 raise 处理错误；内置异常层级、用户异常类，以及未捕获异常的输出与退出码。
section: 语言指南
order: 5
updated: 2026-12-24
---

Jadeer 支持 **异常处理 v1**：`try` / `except` / `else` / `finally`、
`raise expr`、`raise expr from expr` 与 handler 内的裸 `raise`，以及 19 个内置异常类和用户自定义异常类。
本页说明这些规则的用法、边界与编译期诊断。

:::note 与 Python 的差异
Jadeer **没有**裸 `except:`（`except:` 是语法错误）；需要兜住全部异常时写 `except BaseException:`。
`else` 只在 `try` 正常结束时执行；`finally` 的行为与常见语言一致（见下文“finally 的覆盖规则”）。
:::

## 基本形态

```jadeer title="exceptions_basic.jde"
func divide(x: int) -> String:
    var result: String = ""
    try:
        if x == 0:
            raise ValueError.new("x is zero")
        result = String(10 // x)
    except ValueError as e:
        result = "caught: " + e.message
    else:
        print("no exception")
    finally:
        print("done")
    return result

func main() -> void:
    print(divide(2))
    print(divide(0))
```

```text
no exception
done
5
done
caught: x is zero
done
```

- `try:` 后必须是一个**缩进块**（单行 `try: ...` 不支持，与 `except` / `else` / `finally` 的子句相同）。
- 一个 `try` 至少要有 `except` 或 `finally` 之一；`else` 只有在前面的 `except` 至少有一个时才合法。
- `except Type:` 与 `except Type as e:` 两种形态；可以有多个 `except` 子句，**按书写顺序取第一个类型匹配者**。
- `Type` 可以是任何内置异常类，或继承自异常类的用户类；不支持 `except (A, B):` 元组写法与可空类型。
- 四个子句的执行顺序：先执行 `try`；没有异常时接着执行 `else`；有异常时跳过 `else`，改执行匹配到的 `except`；无论哪条路径，最后都执行 `finally`。
- `finally` 在 `try` 语句结束时执行，**早于**函数把结果返回给调用方。所以上面 `divide(0)` 先打印 `finally` 里的 `done`，`main` 才打印出 `caught: x is zero`。

:::warning 在 try 里 return 会跳过 else
`else` 只在 `try` 块**正常执行到底**时运行。如果在 `try` 里 `return`、`break` 或 `continue`，即使没有发生异常，也不会执行 `else`（`finally` 仍然执行）。上面的例子因此把结果先存进变量、在 `try` 语句结束后才返回。
:::

## 异常匹配

异常按**运行时异常对象的类**与 handler 的类型沿继承链匹配：

| handler | 能接住 |
|---|---|
| `except ValueError` | `ValueError` 及其用户子类 |
| `except OSError` | `OSError` 及 `FileNotFoundError`、`TimeoutError`、`ConnectionError`、`PermissionError` 等用户子类 |
| `except RuntimeError` | `RuntimeError`、`NotImplementedError` 及其用户子类 |
| `except Exception` | 所有 `Exception` 及其后代（即所有可 `raise` 的内置异常类与根为 `Exception` 的用户异常类） |
| `except BaseException` | 所有可抛异常（catch-all）；`BaseException` 本身**不能** `raise` |

先写的 handler 先匹配；`except Exception` 写在前面时，后面的 `except ValueError` 永远轮不到（但编译器**不会**为此报错，
也不检查重复 handler）。

## raise 的三种形态

```jadeer
raise ValueError.new("boom")                  # 抛出一个新异常实例
raise TypeError.new("outer") from e            # 附带 cause（e 可以是 Exception 或 Exception?；null 表示无 cause）
raise                                          # 仅在 except handler（词法作用域）内合法：重抛当前异常
```

- `raise expr` 的静态类型必须是**可抛异常类型**（`Exception` 及其后代的内置类或用户异常类；`BaseException` 与
  `Exception?`/`any` 不允许）。否则报 `InvalidRaiseOperand: raise operand must be an Exception instance`。
- `from` 的 cause 必须可赋给 `Exception?`；否则报 `TypeMismatch: raise cause must be an Exception or null`。
- 裸 `raise` 只允许出现在 handler 体（含其嵌套的 try/else/finally）中；嵌套函数、方法、默认参数里的裸 `raise`
  会报 `BareRaiseOutsideHandler: bare 'raise' is only allowed inside an except handler`。死代码里的非法 raise 同样报错。
- 未捕获异常显示时会沿 cause 链逐级输出 `Caused by: …`：

```text
Uncaught TypeError: outer
  at main:7
Caused by: ValueError: inner
```

未捕获的异常以退出码 **1** 结束程序。异常的类名、消息与 cause 链都会显示在 stderr 中。

## 内置异常类

19 个内置异常类，组成如下层级（`A └── B` 表示 `B` 是 `A` 的直接子类）：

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

- 构造：`E.new()` 或 `E.new(msg)`（0 或 1 个 `String` 位置实参）。`.new()` 的消息为空串。
  实参多余/类型不对分别报 `CallArgumentCount: exception constructor expects 0 or 1 positional argument(s), found <n>`
  与 `CallArgumentType: exception message must have type String, found <T>`。
- 读取消息：`e.message` 是 `String`，**只读**；给它赋值报 `InvalidAssignmentTarget: invalid assignment target`。
- 19 个名字是保留顶层名；异常类型之间按类继承可赋值（`ValueError` → `Exception` → `BaseException`），
  `Exception?` 可与 `null` 比较并走既有的流敏感收窄。
- `assert(false, msg?)` 的失败是 `AssertionError`，可被 `except AssertionError` / `except Exception` / `except BaseException`
  捕获；message 为 `assertion failed` 或 `assertion failed: <msg>`。

## 用户异常类（v1 规范形状）

v1 支持**仅含 message** 的用户异常类：`extends` 一个内置异常类或另一个用户异常类；类体只允许一个可选的
`_init(message: String) -> void`，且其函数体**恰好**是 `super._init(message)` 一条语句。

```jadeer title="user_exception.jde"
class MyError:
    extends Exception
    func _init(message: String) -> void:
        super._init(message)

func check(n: int) -> void:
    if n < 0:
        raise MyError.new("negative")

func main() -> void:
    try:
        check(-1)
    except MyError as e:
        print("my: " + e.message)
    except Exception:
        print("other")
    print("end")
```

```text
my: negative
end
```

- 不声明 `_init` 的用户异常类合法：`.new()` 与 `.new(msg)` 都可用。
- 声明了 `_init(message)` 的类（含从祖先继承到 `_init` 的类）必须 `.new(msg)` 一个 `String` 实参；`_init` 必须调用
  `super._init(...)`（否则 `MissingSuperInit`），不能是非 void（`InvalidConstructor`）。
- 异常类不能声明名为 `message` 的成员（`DuplicateMember: exception classes cannot declare a member named 'message'`）。
- 用户异常实例的类沿继承链参与匹配：`SubError` 实例可被 `except ParentError` / `except Exception` 接住。
- **不支持的形状**（会产生 `UnsupportedExceptionClass` 诊断）：
  额外实例字段、`_init` 之外的方法、static 成员/类 const、泛型异常类、abstract/trait/interface，
  以及不是 `super._init(message)` 的任意 `_init` 函数体（例如 `super._init(make_message())` 或 `_init` 里再抛异常）。

## catch 变量与作用域

- `except T as e:` 的 `e` 是只属于该 handler 体的**可变局部**，类型为 `T`，进入 handler 时已赋值。
  `e = TypeError.new(...)` 之类的同类型/子类型重新赋值合法；赋不兼容的类型报 `TypeMismatch`。
- handler 结束后 `e` 不再可见（块外使用报 `UndefinedName`）；与外部同名局部是遮蔽关系，不改变外层变量。
- 两个 handler 可以使用同一个绑定名（各自作用域）；同一 handler 内再 `var e` 报 `DuplicateDeclaration`。
  `_` 是保留名（`ReservedName`）。
- `except T:` 不绑定变量；该 handler 体里仍可以写裸 `raise` 重抛当前异常（编译器内部会保存活动异常）。

## finally 的覆盖规则

`finally` 只要存在，就在**每一条**离开 try 语句的路径上**恰好执行一次**：try 正常结束（经过 else）、try 抛异常未被
匹配、handler 匹配后正常结束或抛出/return/break/continue、else 结束/抛出/return/break/continue；嵌套时内层先于外层。

若 `finally` 体自身突然结束，它会**覆盖**挂起的完成：

| finally 体中的语句 | 结果 |
|---|---|
| 正常结束 | 继续原来的完成：异常继续传播（类、message、cause 不变）；`return` 用进入 finally 前已求值的返回值完成；`break`/`continue` 继续到原循环目标 |
| `raise` | 新异常取代挂起的异常/返回 |
| `return` | 覆盖挂起的异常或返回；**外层 finally 仍会执行**，最终以该返回值返回 |
| `break` / `continue` | 覆盖挂起的异常或返回，跳转到对应循环目标；挂起的异常被丢弃 |

```jadeer title="finally_override.jde"
func f() -> int:
    try:
        raise ValueError.new("boom")
    finally:
        return 5

func main() -> void:
    print(f())
```

```text
5
```

:::note finally 体内可以嵌套 try
`finally` 体里可以再写完整的 `try` / `except` / `finally`。例如 `finally` 中先 `try` 一个可能失败的调用并 `except`
掉它，原来的挂起异常仍会继续传播；`finally` 里嵌套的 `return`/`break`/`continue`/`raise` 同样按上表覆盖。这是
这是虚拟机的 finally 激活栈所覆盖的场景。
:::

## 控制流与作用域

- `else` 只在 try 体**正常完成**时执行（异常、`return`、`break`、`continue` 离开 try 都不执行 else）；
  `else` 中抛出的异常**不会**被同一个 try 的 handler 捕获；`else` 的返回值/break 仍会经过 finally。
- handler 中抛出的新异常**不会**被同一 try 的其它 handler 捕获（handler 代码在 try 区域之外），只能向外层传播。
- 异常跨函数、方法（含 `super` 调用与动态分派）、构造器调用、模块初始化与跨模块导入传播；跨帧时逐帧执行 finally。
- 编译器对 `try` 做保守的**确定赋值**（DA）与**收窄**分析：handler 入口的 DA 是 try 之前的状态（try 内新赋值不算），
  进入 finally 的状态是预状态与所有挂起完成状态的**合流**；try 内被赋值的局部的收窄事实在 handler 入口被清除；
  `else` 从 try 正常出口的状态开始。`MissingReturn` 按经过 finally 转移后的正常出口判定。

## 未捕获异常与退出码

未被任何 handler 接住的异常以 VM 未捕获 throwable 结束：

```text
Uncaught ValueError: boom
  at main:2
```

- stderr 显示块（`Uncaught <Class>[: <message>]`、`  at <fn>:<line>`、逐级 `Caused by: …`）；标准输出在失败之前的
  内容保留；`jadeer-vm` 与统一 `jadeer run` 退出码 **1**。
- 发生显式 `raise` 时，`at` 行指向该 `raise` 语句所在行；裸 `raise` 重抛时，`at` 行指向裸 `raise` 语句本身。
  如果 `finally` 体内发生过被捕获的内层异常，外层未捕获异常的 `at` 行可能指向内层语句。无论哪种情况，类名、消息、cause 链与退出码都是正确的。
- 发生 `except` 匹配并正常结束的路径不打印任何异常文本。

## 当前版本的限制

| 限制 | 说明 |
|---|---|
| 没有裸 `except:` | 写 `except BaseException:` 捕获全部；`except Exception:` 不捕获根为 `BaseException` 的非 Exception 类（v1 无可抛来源） |
| 运行期故障不可捕获 | 虚拟机检测到的错误与内建函数抛出的异常都**不进入 handler**，详见下表。**例外**：`assert(false)` 抛出的 `AssertionError` 可以捕获（见上） |
| 用户异常类形状 | 只支持只带消息的规范形状（见上）；额外字段、其他方法、static、泛型以及任意 `_init` 体都不支持 |
| 异常值操作 | 不能 `print` 异常，也不能对异常值做 `==`、`!=`、`is`、`as`；`.message` 是唯一可用的属性 |
| cause 附着 | `raise X from C` 会产生一个新的异常值（类名与消息不变，但与原来的 `X` 不是同一个对象）；不带 `from` 的 `raise e` 会保留 `e` 原有的 cause |
| 无 traceback 对象 | 没有 `__cause__`/`__context__` 属性、无 traceback 对象或堆栈快照；cause 只能从未捕获显示块观察 |
| 异步相关的异常 | 语言尚不支持 `async` / `await`，因此没有对应的预定义异常 |

### 两种运行期失败

`try` / `except` 只能接住由 `raise` 抛出的异常。程序运行中出现的其他问题分两类，它们都不会进入 `except`，但退出码和 `finally` 的行为不同：

| 类型 | 例子 | 输出 | 退出码 | 执行 `finally` |
|---|---|---|---|---|
| 虚拟机错误 | 除零、数组越界、读取字典中不存在的键、空数组 `pop`、步数耗尽 | `jadeer-vm: runtime error <名称> at <函数>:<行>` | **5** | **否** |
| 内建函数异常 | `int("abc")`、`float("1e")`、文件不存在、`str.at` 越界 | `Uncaught Host<类别>: <来源>: <原因>` | **1** | **是** |

```jadeer
func main() -> void:
    try:
        var n: int = int("abc")
    except ValueError:
        print("接住了")        # 不会执行
    except BaseException:
        print("兜底")          # 不会执行
    finally:
        print("finally")       # 会执行
    print("结束")              # 不会执行
```

```text
finally
```

程序以 `Uncaught HostBadArg: conv.int: bad-arg` 终止，退出码为 1。

:::tip 需要处理这些情况时
既然 `except` 接不住它们，就只能在调用之前自己检查：做除法前判断除数是否为零，取下标前用 `len` 检查范围，读字典前用 `in` 判断键是否存在，解析数字前先确认字符串的格式。
:::

## 编译期诊断（L1 摘要）

| code | message |
|---|---|
| `InvalidRaiseOperand` | `raise operand must be an Exception instance` |
| `BareRaiseOutsideHandler` | `bare 'raise' is only allowed inside an except handler` |
| `InvalidExceptType` | `except type must be an exception class` |
| `TypeMismatch` | `raise cause must be an Exception or null` |
| `DuplicateMember` | `exception classes cannot declare a member named 'message'` |
| `CallArgumentCount` | `exception constructor expects 0 or 1 positional argument(s), found <n>` |
| `CallArgumentType` | `exception message must have type String, found <T>` |
| `InvalidAssignmentTarget` | `invalid assignment target`（给 `e.message` 赋值） |
| `MissingSuperInit` / `InvalidConstructor` | 既有 batch1 诊断，异常类 `_init` 同样适用 |

想确认某个写法是否被支持，最快的方法是让编译器回答。把代码交给 `jadeer check`，再对照上表：

```powershell
.\build\Release\jadeer.exe check .\my.jde
```

编译通过时退出码为 0；有问题时退出码为 4，并在 stderr 按行给出 `文件:行:列: error[sema:<code>]: <message>`。
加上 `--json` 可以得到结构化的诊断文档，便于在脚本中处理，详见[工具与诊断](/docs/cli-diagnostics/)。

## 与模式匹配

- 用户异常类（`extends Exception`）可以作类模式头：`case MyError():`；**内建异常类**（`ValueError` 等）不能作类模式头（会报 `InvalidClassPatternType`），请用 `except ValueError as e:` 接住后在 guard 里判断或使用用户异常类。
- `match` 可以写在 `try` / `except` / `finally` 的块里；守卫或臂体里的 `raise` 照常向外传播（先执行外层 `finally`）。
- 细节见[模式匹配 match / case](/docs/match-case/)。

## 与上下文管理 `with`

- `with` 的 `_exit(error: BaseException?) -> bool` 在异常离开代码块时收到异常对象（可读 `error.message`、可用 `error is ValueError` 等判断）；正常结束或 `return` / `break` / `continue` 离开时收到 `null`。
- 异常路径上 `_exit` 返回 `true` 会抑制该异常（`with` 之后的语句继续执行）；`_exit` 自己抛出的异常会替换当前异常并复位抑制。多个管理器逆序退出，所有已进入管理器的 `_exit` 仍会执行并收到同一异常。
- 进入后续管理器失败时，已进入的管理器逆序以该异常退出；失败条目自身的 `_exit` 不调用。
- 完整规则见[上下文管理 with](/docs/with/)。

## 与闭包 / Callable 的关系（2026-12-24）

被调方（含 lambda 体）抛出的异常穿过动态调用传播到调用方的 `except`；lambda 内也可以 `try`/`raise`/`finally`。动态调用的实参个数不符抛可捕获的 `TypeError`。详见[函数值、lambda 与闭包](/docs/closures/)。
