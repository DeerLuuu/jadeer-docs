---
title: 异常处理
description: 用 try / except / else / finally 与 raise 处理错误；内置异常层级、用户异常类，以及未捕获异常的输出与退出码。
section: 语言指南
order: 5
updated: 2026-12-27
---

Jadeer 的异常处理包括 `try` / `except` / `else` / `finally`，`raise expr`、`raise expr from expr` 与 handler 内的裸 `raise`，以及 19 个内置异常类和当前只含消息的用户异常类。本页说明这些规则的用法、边界与编译期诊断。

:::note 与 Python 的差异
Jadeer **没有**裸 `except:`（会报解析错误 `ExpectedType`）；需要兜住全部可抛异常时写 `except BaseException:`。
`else` 只在 `try` 正常执行到底时运行；`finally` 的行为与常见语言一致（见下文“finally 的覆盖规则”）。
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
```

- `try:` 后必须是一个**换行缩进的块**（单行 `try: ...` 会报 `ExpectedBlock`）；`except` / `else` / `finally` 的块也一样。
- 一个 `try` 至少要有 `except` 或 `finally` 之一（否则报 `ExpectedToken`）；`else` 只有在前面的 `except` 至少有一个时才合法（否则报 `UnexpectedToken`）。
- `except Type:` 与 `except Type as e:` 两种形态；可以有多个 `except` 子句，**按书写顺序取第一个类型匹配者**。
- `Type` 必须是异常类（内置异常类或继承异常类的用户类）；不支持 `except (A, B):` 元组写法（解析错误 `ExpectedType`）与可空类型（`InvalidExceptType`）。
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
| `except OSError` | `OSError` 及其内置子类 `FileNotFoundError`、`TimeoutError`、`ConnectionError`、`PermissionError` |
| `except RuntimeError` | `RuntimeError`、`NotImplementedError` 及其用户子类 |
| `except Exception` | 所有 `Exception` 及其后代（当前所有可抛异常都在这条继承链上） |
| `except BaseException` | 所有可抛异常（catch-all）；`BaseException` 本身不能作为 `raise` 的操作数 |

先写的 handler 先匹配；`except Exception` 写在前面时，后面的 `except ValueError` 永远轮不到。编译器不会为此报错，也不检查重复的 handler。

## raise 的三种形态

```jadeer
raise ValueError.new("boom")                  # 抛出一个新异常实例
raise TypeError.new("outer") from e            # 附带 cause（e 可以赋给 Exception?；null 表示无 cause）
raise                                          # 仅在 except handler（词法作用域）内合法：重抛当前异常
```

- `raise expr` 的静态类型必须是**可抛异常类型**：`Exception` 及其后代的内置类或用户异常类；`BaseException`、直接继承 `BaseException` 的用户异常类、可空异常类型、`any` 与非异常值都不允许（`InvalidRaiseOperand: raise operand must be an Exception instance`）。
- `from` 的 cause 必须可赋给 `Exception?`（`null` 表示没有 cause）；否则报 `TypeMismatch: raise cause must be an Exception or null`。
- 裸 `raise` 只允许出现在 handler 体（含其嵌套的 try/else/finally）中；一旦进入 lambda 或其它函数体，就不再处于 handler 的词法作用域内。handler 外和 lambda 里的裸 `raise` 会报 `BareRaiseOutsideHandler: bare 'raise' is only allowed inside an except handler`。不在可执行路径上的非法裸 `raise` 同样会报错。
- 写了 `from` 的 `raise`（即使 cause 是 `null`）会得到一个新的异常值，类名与消息沿用原值；不带 `from` 的 `raise e` 保留 `e` 原有的 cause。
- 未捕获异常显示时会沿 cause 链逐级输出 `Caused by: …`，格式见下文“未捕获异常与退出码”。

## 内置异常类

19 个内置异常类组成如下层级（`A └── B` 表示 `B` 是 `A` 的直接子类）：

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
  实参多余/类型不对分别报 `CallArgumentCount: exception constructor expects 0 or 1 positional argument(s), found <n>` 与 `CallArgumentType: exception message must have type String, found <T>`；关键字实参报 `UnknownKeywordArgument`。
- 读取消息：`e.message` 是 `String`，**只读**；给它赋值报 `InvalidAssignmentTarget: invalid assignment target`。
- 19 个名字不能用作顶层变量名或类名（顶层 `var ValueError` 报 `DuplicateName`，声明 `class ValueError` 报 `ReservedName`）；函数内的局部变量仍可以用同名遮蔽。异常类型之间按类继承可赋值（`ValueError` → `Exception` → `BaseException`），`Exception?` 可与 `null` 比较并走既有的流敏感收窄。
- `assert(false, msg?)` 的失败是 `AssertionError`，可被 `except AssertionError` / `except Exception` / `except BaseException` 捕获；message 为 `assertion failed` 或 `assertion failed: <msg>`。

### 异常值也是对象

异常值可以像其它类实例一样赋值、传参、存入容器，也可以 `print`、做 `is` / `as` 判断和 `==` / `!=` 比较：

```jadeer title="exception_values.jde"
func main() -> void:
    var e: Exception = ValueError.new("boom")
    print(e)
    print(e is ValueError, e is Exception, e is BaseException)
    var v: ValueError = e as ValueError
    print(v.message)
    print(e == e, e == ValueError.new("boom"))
    print(ValueError.new())
```

```text
ValueError: boom
true true true
boom
true false
ValueError
```

- `print(e)` 输出 `类名: 消息`；消息为空时只输出类名。
- `is` 按异常类的继承链判断；`as` 可以在判断为真后把值转换成更具体的异常类型。
- `==` / `!=` 按对象身份比较：同一个异常对象与自身相等，分别构造的两个异常对象即使类名和消息相同也不相等。
- `.message` 只读（见上）；没有 `__cause__` / `__context__` 之类的属性（访问会报 `UnknownMember`），也没有 traceback 对象。cause 只能从未捕获异常的显示块观察。

## 用户异常类

当前支持的用户异常类是**只带消息**的形状：用 `extends` 继承一个内置异常类或另一个用户异常类；类体只允许一个可选的 `_init(message: String) -> void`，且函数体必须**恰好**是 `super._init(message)` 一条语句。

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

- 不声明 `_init` 的用户异常类合法：`.new()` 与 `.new(msg)` 都可用；前者消息为空串。
- 声明了 `_init(message)` 的类（包括通过继承得到这个 `_init` 的类）必须 `.new(msg)` 一个 `String` 实参；少传或类型不对分别报 `CallArgumentCount`、`CallArgumentType`。
- `_init` 必须调用 `super._init(...)`；否则会报 `MissingSuperInit` 与 `UnsupportedExceptionClass`。`_init` 的返回类型不是 `void` 时还会报 `InvalidConstructor`。
- 用户异常类不能声明名为 `message` 的成员（`DuplicateMember: exception classes cannot declare a member named 'message'`）。
- 用户异常实例的类沿继承链参与匹配：`SubError` 实例可被 `except ParentError` / `except Exception` 接住。
- **不支持的形状**（会产生 `UnsupportedExceptionClass` 诊断）：额外实例字段或 const、`_init` 之外的方法、static 成员、泛型异常类、abstract/trait/interface，以及不是 `super._init(message)` 的任意 `_init` 函数体（例如 `super._init(make_message())` 或在 `_init` 里再抛异常）。

## catch 变量与作用域

- `except T as e:` 的 `e` 是只属于该 handler 体的**可变局部**，类型为 `T`，进入 handler 时已赋值。`e = TypeError.new(...)` 之类的同类型/子类型重新赋值合法；赋不兼容的类型报 `TypeMismatch`。
- handler 结束后 `e` 不再可见（块外使用报 `UndefinedName`）；与外部同名局部是遮蔽关系，不改变外层变量。
- 两个 handler 可以使用同一个绑定名（各自作用域）；同一 handler 内再写 `var e` 报 `DuplicateName`。`_` 是保留名（`ReservedName`）。
- `except T:` 不绑定变量；该 handler 体里仍可以写裸 `raise` 重抛当前异常（编译器内部会保存活动异常）。

## finally 的覆盖规则

`finally` 只要存在，就在**每一条**离开 try 语句的路径上**恰好执行一次**：try 正常结束（经过 else）、try 抛异常未被匹配、handler 匹配后正常结束或抛出/return/break/continue、else 结束/抛出/return/break/continue；嵌套时内层先于外层。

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

`finally` 体里可以再写完整的 `try` / `except` / `finally`。例如 `finally` 中先处理掉一个内层异常，原来挂起的异常仍会继续传播：

```jadeer title="finally_nested.jde"
func main() -> void:
    try:
        try:
            raise ValueError.new("outer")
        finally:
            try:
                raise TypeError.new("inner")
            except TypeError as e:
                print("inner handled", e.message)
    except ValueError as e:
        print("outer", e.message)
```

```text
inner handled inner
outer outer
```

`finally` 里嵌套的 `return` / `break` / `continue` / `raise` 同样按上表覆盖。

## 控制流与作用域

- `else` 只在 try 体**正常完成**时执行（异常、`return`、`break`、`continue` 离开 try 都不执行 else）；`else` 中抛出的异常**不会**被同一个 try 的 handler 捕获；`else` 的返回值 / `break` 仍会经过 finally。
- handler 中抛出的新异常**不会**被同一 try 的其它 handler 捕获（handler 代码在 try 区域之外），只能向外层传播。
- 异常跨函数、方法（含 `super` 调用与动态分派）和构造器调用传播；跨帧时逐帧执行 finally。
- 编译器对 `try` 做保守的**确定赋值**与**收窄**分析：handler 入口的确定赋值状态是 try 之前的状态（try 内新赋值不算），在 handler 中读一个只在 try 里赋值的局部会报 `UnassignedLocal`；try 内获得的收窄事实在 handler 入口被清除，在 handler 中仍按可空类型检查（可能报 `InvalidOperator`）。

## 未捕获异常与退出码

下面的程序在抛出前已经打印了一行标准输出：

```jadeer
func main() -> void:
    print("before")
    raise ValueError.new("boom")
```

```text
stdout:
before
stderr:
Uncaught ValueError: boom
  at main:3
退出码：1
```

- 未被任何 handler 接住的异常会向 stderr 输出 `Uncaught <Class>[: <message>]`、`  at <fn>:<line>`，以及（有 cause 时）逐级的 `Caused by: …`；标准输出在失败之前的内容保留。`jadeer-vm` 直接运行镜像与统一 `jadeer run` 的退出码都是 **1**。
- 消息为空时只输出 `Uncaught <Class>`（没有冒号）；例如 `raise ValueError.new()` 的输出是 `Uncaught ValueError`。
- 发生显式 `raise` 时，`at` 行指向该 `raise` 语句所在行；裸 `raise` 重抛时指向裸 `raise` 语句本身。如果 `finally` 体内发生过被捕获的内层异常，外层未捕获异常的 `at` 行可能指向那个内层 `raise`；类名、消息、cause 链与退出码仍正确。
- 带 cause 的未捕获输出形如：

```text
Uncaught TypeError: outer
  at outer:8
Caused by: ValueError: inner
```

- 发生 `except` 匹配并正常结束的路径不打印任何异常文本。

## 当前版本的限制

| 限制 | 说明 |
|---|---|
| 没有裸 `except:` | 写 `except BaseException:` 捕获全部；`except:` 是解析错误 `ExpectedType` |
| 虚拟机运行错误不可捕获 | 虚拟机检测到的错误（除零、下标越界、缺键等）**不进入 handler**，详见下文“两种运行期失败”。宿主函数与扩展失败抛出的 `Host*` 异常**可以**用 `except Host*` / `except HostError` 捕获；`assert(false)` 的 `AssertionError` 也可以捕获（见上） |
| 用户异常类形状 | 只支持只带消息的规范形状（见上）；额外字段、其他方法、static、泛型、abstract/trait/interface 以及任意 `_init` 体都不支持 |
| cause 附着 | `raise X from C` 会产生一个新的异常值（类名与消息不变，但与原来的 `X` 不是同一个对象）；不带 `from` 的 `raise e` 保留 `e` 原有的 cause |
| 无 traceback 对象 | 没有 `__cause__`/`__context__` 属性、无 traceback 对象或堆栈快照；cause 只能从未捕获显示块观察 |
| 异步相关的异常 | 没有 `CancelledError` 之类的取消异常，也没有语言级的任务取消。被 `await` 的任务失败时异常在 `await` 处重新抛出，可以捕获；`spawn` 到后台、从未被等待的任务失败是静默的。事件循环自身的 `deadlock` / `step-limit` 是退出码 5 的运行错误，不能捕获（见[异步](/docs/async/)） |

### 两种运行期失败

`try` / `except` 能接住由 `raise` 抛出的异常，也能接住宿主函数与扩展失败抛出的宿主异常；虚拟机自身的运行错误则不能捕获：

| 类型 | 例子 | 输出 | 退出码 | 进入 `except` | 执行 `finally` |
|---|---|---|---|---|---|
| 虚拟机错误 | 整数除零、数组下标越界、读取字典中不存在的键 | `jadeer-vm: runtime error <名称> at <函数>:<行>` | **5** | 否 | 否 |
| 宿主异常（内建函数/扩展） | `int("abc")`、`float("1e")`、空数组 `pop()`（`HostRange`）、`std.godot.*` 调用失败 | `Uncaught Host<类别>: <来源>: <原因>` | **1** | **是**（`Host*` 类型，含其基类 `HostError`） | **是** |

宿主异常类是一个独立的层级：`HostError` 是基类，下面有 `HostBadArg`、`HostRange`、`HostBadState`、`HostNotFound`、`HostIO`、`HostInvalidUtf8`、`HostUnserializable` 等；可以用 `except HostBadArg` 精确捕获，也可以 `except HostError` 兜底。它们**不**继承 `BaseException`，所以 `except BaseException` 接不住宿主异常；反之，`Host*` 也接不住 `raise` 抛出的语言异常。

例如：

```jadeer
func main() -> void:
    try:
        var n: int = int("abc")
    except ValueError:
        print("接住了")        # 不会执行
    except HostError as e:
        print("宿主异常: " + e.message)   # 会执行
    finally:
        print("finally")       # 会执行
    print("结束")              # 会执行（异常已处理）
```

```text
stdout:
宿主异常: conv.int: bad-arg
finally
结束
退出码：0
```

如果没有 `except Host*`，程序以 `Uncaught HostBadArg: conv.int: bad-arg`（stderr）结束，退出码为 1；`finally` 仍会执行。

:::tip 虚拟机错误仍要提前检查
虚拟机错误（除零、越界、缺键）不能捕获：做整数除法前判断除数是否为零，取下标前用 `len` 检查范围，读字典前用 `in` 判断键是否存在。
:::

## 编译期诊断

| code | 触发 |
|---|---|
| `InvalidRaiseOperand` | `raise` 一个不可抛的值（`BaseException`、直接继承 `BaseException` 的用户类、可空异常、`any`、非异常值） |
| `BareRaiseOutsideHandler` | 裸 `raise` 不在 handler 的词法作用域内（包括 handler 里的 lambda） |
| `InvalidExceptType` | `except` 的类型不是异常类（如 `String`、可空异常类型） |
| `ExpectedType` | `except` 后没有类型、写 `except (A, B):` 或裸 `except:`（解析错误） |
| `ExpectedBlock` / `ExpectedToken` / `UnexpectedToken` | `try` 写成单行（`ExpectedBlock`）、`try` 没有 `except`/`finally`（`ExpectedToken`）、`else` 没有 `except`（`UnexpectedToken`）等语法错误 |
| `TypeMismatch` | `from` 的 cause 不是 `Exception?`；catch 变量被赋成不兼容的类型 |
| `CallArgumentCount` / `CallArgumentType` | 内置异常构造器或用户异常 `_init` 的实参个数/类型不符 |
| `UnknownKeywordArgument` | 异常构造器使用关键字实参（只接受位置实参） |
| `InvalidAssignmentTarget` | 给 `e.message` 赋值 |
| `DuplicateMember` | 用户异常类声明名为 `message` 的成员 |
| `DuplicateName` | 同一个 handler 里再次声明与 catch 绑定同名的局部（如 `var e`） |
| `MissingSuperInit` / `InvalidConstructor` / `UnsupportedExceptionClass` | 用户异常类 `_init` 的形状不合法（详见“用户异常类”） |
| `UnassignedLocal` | 在 handler 中读一个只在 `try` 中赋值的局部 |
| `InvalidClassPatternType` | 用内置异常类作 `match` 的类模式头（见“与模式匹配”） |

想确认某个写法是否被支持，最快的方法是让编译器回答。把代码交给 `jadeer check`：

```powershell
.\build\Release\jadeer.exe check .\my.jde
```

编译通过时退出码为 0；有问题时退出码为 4，并在 stderr 按行给出 `文件:行:列: error[<阶段>:<code>]: <message>`。加上 `--json` 可以得到结构化的诊断文档，便于在脚本中处理，详见[工具与诊断](/docs/cli-diagnostics/)。

## 与模式匹配

- 用户异常类（`extends Exception`）可以作类模式头：`case MyError():`；**内建异常类**（`ValueError` 等）不能作类模式头（会报 `InvalidClassPatternType`），请用 `except ValueError as e:` 接住后在 guard 里判断，或使用用户异常类。
- `match` 可以写在 `try` / `except` / `finally` 的块里；守卫或臂体里的 `raise` 照常向外传播（先执行外层 `finally`）。
- 细节见[模式匹配 match / case](/docs/match-case/)。

## 与上下文管理 `with`

- `with` 的 `_exit(error: BaseException?) -> bool` 在异常离开代码块时收到异常对象（可读 `error.message`、可用 `error is ValueError` 等判断）；正常结束或 `return` / `break` / `continue` 离开时收到 `null`。
- 异常路径上 `_exit` 返回 `true` 会抑制该异常（`with` 之后的语句继续执行）；`_exit` 自己抛出的异常会替换当前异常并复位抑制。多个管理器逆序退出，所有已进入管理器的 `_exit` 仍会执行并收到同一异常。
- 进入后续管理器失败时，已进入的管理器逆序以该异常退出；失败条目自身的 `_exit` 不调用。
- 完整规则见[上下文管理 with](/docs/with/)。

## 与闭包 / Callable 的关系

被调方（含 lambda 体）抛出的异常穿过动态调用传播到调用方的 `except`；lambda 内也可以 `try`/`raise`/`finally`。动态调用的实参个数不符会抛可捕获的 `TypeError`。详见[函数值、lambda 与闭包](/docs/closures/)。

## 下一步

- [上下文管理 with](/docs/with/)：让对象在离开代码块时自动清理。
- [模式匹配 match / case](/docs/match-case/)：用类模式区分用户异常。
- [函数值、lambda 与闭包](/docs/closures/)：把异常从回调中传播出来。
- [类与继承](/docs/classes/)：用用户类定义异常类型。
- [教程 4：类、抽象与异常处理](/docs/tutorial-objects-and-errors/)：把用户异常与 `with` 用到完整项目中。
