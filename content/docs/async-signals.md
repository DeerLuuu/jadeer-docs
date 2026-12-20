---
title: 异步与信号
description: 学习 Task[T]、隐式协程、await、spawn、signal 与单线程协作式事件循环。
section: 语言指南
order: 8
updated: 2026-12-21
---

Jadeer 的异步模型是**单线程协作式**的：函数体中出现 `await` 就自动成为协程；调用协程得到 `Task[T]`；事件循环在任务挂起时切换到其他就绪任务。`signal` 则提供对象之间的轻量事件连接。

:::note 实现路径 · 2026-12-21
本页的 Rust 参考实现完整支持 `Callable`、async/await/`Task`、signal 与单线程 FIFO 事件循环。当前自举编译器尚未覆盖这些特性；原生 VM 已实现 JTask、`await`/`yield`、任务快照与等待图死锁检测，但完整 signal/事件循环尚未对齐，而且 `jadeer-vm` 当前不驱动任务。异步示例目前请通过 `jadeer run` 运行。
:::

## 隐式协程与 Task[T]

```jadeer
class Gate:
    signal opened()

func wait_gate(g: Gate) -> int:
    await g.opened
    return 42

func main() -> void:
    var g: Gate = Gate.new()
    var t: Task[int] = wait_gate(g)
    print("created")
    g.opened.emit()
    print("result", await t)
```

输出：

```text
created
result 42
```

关键规则：

- 函数或方法体内**只要出现 `await`**，就自动成为协程，不需要写 `async`。声明中的返回类型 `T` 是最终结果类型；调用它得到的是 `Task[T]`。
- `await t` 等待 `Task[T]` 完成并得到 `T`；`T = void` 时 `await` 没有值。
- `async func` 只用于抽象类或接口中**没有函数体**的抽象方法契约。有函数体时写 `async` 会报 `AsyncModifierNotAllowed`。
- 覆写方法/实现接口时，协程性必须与基类契约一致，否则报 `OverrideCoroutineMismatch`。
- 带 `await` 的协程不能声明 `out` 参数（`CoroutineOutParameter`）。
- `Task[T]` 是身份比较、不可哈希的值，`print` 显示为 `<task>`；可放入容器，也可用作可空类型或泛型实参。
- 协程调用会先执行到第一个挂起点，然后返回 `Task[T]`；在第一个真正挂起之前，同步段中的代码已经生效。这也是下面示例中“先调用 `wait_gate` 注册等待，再 `emit`”能够被接收的原因。

### await 的位置与目标

`await` 只能出现在函数或方法体内，不能用于 `_init`、字段初始化器、顶层/模块初始化器或默认参数表达式（`InvalidAwaitPlacement`）。操作数必须是 `Task[T]` 或 signal 成员（否则 `InvalidAwaitTarget`）；可空 `Task[T]?` 必须先用 `if t != null:` 或早退收窄（`NullableAccess`）。

### Task 不能作为普通语句被丢弃

```jadeer
func work() -> int:
    return 1

func main() -> void:
    var t: Task[int] = work()
    print(await t)
```

如果只写 `work()` 作为独立语句，会得到 `TaskDiscarded`。Task 必须被 `await`、存入变量/返回/传给其他位置，或直接作为 `std.async.spawn[T](...)` 的参数交给后台。

## spawn 与事件循环

`std.async.spawn[T](task)` 把一次协程调用的结果交给事件循环，在后台继续。类型实参必须显式写出：

```jadeer
class Gate:
    signal opened()

func wait_for(g: Gate, name: String) -> int:
    await g.opened
    print("ready", name)
    return 1

func main() -> void:
    var gate: Gate = Gate.new()
    std.async.spawn[int](wait_for(gate, "worker-a"))
    std.async.spawn[int](wait_for(gate, "worker-b"))
    print("raised")
    gate.opened.emit()
```

实际输出：

```text
raised
ready worker-a
ready worker-b
```

在这段代码里，两个 worker 都在调用时同步执行到 `await g.opened` 并登记等待；`spawn` 把它们交给就绪队列，`main` 的同步段先打印 `raised` 并触发信号。当 `main` 结束、事件循环继续推进时，两个就绪任务按 FIFO 顺序分别打印自己的名字。**不要依赖具体调度细节去安排业务逻辑的先后，除非你明确利用这一确定性顺序做测试。**

事件循环边界：

- 单线程、协作式，任务只在显式挂起或完成后让出；没有抢占与真正并行线程。
- 就绪队列和信号等待者按登记顺序处理，调度不依赖墙钟；这也是没有“真实定时器”的原因。
- `main` 本身可以是协程，运行时会等待它结束，并推进事件循环直到后台任务完成或达到限制。
- 没有超时、任务组、用户取消 API 或异步文件 I/O；阻塞调用会卡住整个调度。
- 解释器没有死锁检测：等待一个永不发射的信号会耗尽步数上限并报 `StepLimitExceeded`。原生运行时 VM 则已经有死锁错误码与等待图检查，两条路线的错误表现不要混为一谈。

## signal：声明、连接与发射

`signal` 只能声明在类、抽象类、trait 或 interface 中。参数必须显式写类型，不能有默认值、`out` 或 varargs；信号处理函数返回 `void`。

```jadeer
class Emitter:
    signal fired(x: int, y: String)

    func on_fired(x: int, y: String) -> void:
        print("fired", x, y)

func main() -> void:
    var e: Emitter = Emitter.new()
    e.fired.connect(e.on_fired)
    print(e.fired.is_connected(e.on_fired))
    e.fired.emit(1, "a")
    e.fired.disconnect(e.on_fired)
    print(e.fired.is_connected(e.on_fired))
    e.fired.emit(2, "b")
```

输出：

```text
true
fired 1 a
false
```

操作只有四种：`emit(args...)`、`connect(handler)`、`disconnect(handler)`、`is_connected(handler)`。

- 同一个 handler 重复 `connect` 只连接一次；`disconnect` 移除匹配的连接；`is_connected` 返回 `bool`。
- 静态可解析的 handler 会在编译期检查签名：参数类型完全一致、没有 `out`、返回 `void`；不匹配报 `SignalHandlerMismatch`。不透明的 `Callable` 则在运行期检查，失败抛出可捕获的 `TypeError`。
- `emit` 按连接顺序同步执行同步 handler。某个同步 handler 抛出异常会中止后续 handler，并让异常向外传播。
- 协程 handler 不会在 `emit` 内同步跑完，而是进入就绪队列等待事件循环推进。
- 信号不是一等值：不能赋值、传参或存入容器，只能作为成员做上述操作，否则报 `InvalidSignalUse`。

## await 一个信号

```jadeer
class Gate:
    signal value(x: int)

func wait_value(g: Gate) -> int:
    var v: int = await g.value
    return v * 2

func main() -> void:
    var g: Gate = Gate.new()
    var t: Task[int] = wait_value(g)
    g.value.emit(5)
    print(await t)
```

输出 `10`。`await sig` 的结果类型取决于信号参数：

| 信号参数 | `await sig` 的结果类型 |
|---|---|
| 无参数 | `void` |
| 一个参数 | 该参数类型 |
| 多个参数 | 对应类型的 `Tuple[...]` |

`await sig` 等待的是**下一次**发射，不会缓存已经发生的发射。因此通常先创建等待（调用协程并执行到 `await`）或 `spawn` 后台等待，再 `emit`。多个等待者按登记顺序，各自收到下一次发射的参数。

## trait、interface 与异常清理

- trait 中声明的 signal 随成员复制到每个使用类，各自拥有独立的连接列表与等待状态。
- interface 可以声明 signal 要求；实现类必须提供同名同参的 signal，否则出现 `InterfaceNotSatisfied` 或 `InterfaceImplementationMismatch`。通过接口类型接收者做 `emit`/`await` 时，会按运行期实际类分派到对应信号。
- 子类可以使用基类声明的 signal。重复声明同名成员按普通冲突规则诊断。
- 协程挂起跨过 `try / except / finally / with` 时，异常、返回值与清理状态会被保存/恢复；抛出异常的任务在 `await` 所在位置重新抛出，可被外层 `except` 捕获。

## CancelledError 与当前限制

`std.async.CancelledError` 直接继承 `BaseException`，普通 `except Exception` 捕获不到它。**当前没有用户取消 API**：取消状态机与错误类型为后续预留，你只能人为 `raise std.async.CancelledError.new("...")` 来观察传播语义。

目前还缺少：定时器与超时、任务组、用户取消、真正并行、线程安全、异步 I/O、抢占调度，以及 `std.scene` 帧循环。任务状态与死锁处理在原生运行时中有更完整的底层实现（见[原生运行时](/docs/native-runtime/)），但那套 API 还没有接到 `jadeer run`。

:::warning 先注册等待，再发射信号
`await sig` 不会收到已经错过的发射。若先 `emit` 再等待，等待者会一直挂起，直到下一次发射或命中步数上限。调用协程会先执行到第一个挂起点，因此“先调用等待函数，再 `emit`”是安全模式。
:::

## 下一步

查看[标准库](/docs/stdlib/)，了解 `std.async.spawn`、`std.fs`、`std.env` 与 `prompt` 在当前版本的全部范围。
