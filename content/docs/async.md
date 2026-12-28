---
title: 异步：Task、await 与事件循环
description: 函数体里出现 await 就成为协程，调用得到 Task[T]；await 等待任务，spawn 把任务放到后台，sleep 与 yield_now 让出执行权。单线程协作式事件循环、虚拟时钟、退出码与 v1 边界。
section: 语言指南
order: 14
updated: 2026-12-27
---

Jadeer 的异步是**单线程、协作式**的：一个程序里可以同时存在多个任务，但任一时刻只有一个在运行，只有任务自己执行到 `await` 时才会让出。没有线程、没有抢占，也没有并行计算。它适合把“等待”彼此错开——定时器、分步处理、把多个独立的小作业排进同一个循环。

想把它放进一个完整的小项目里，见[教程 7：异步任务与事件循环](/docs/tutorial-async/)。

## 第一个协程

函数或方法体里只要出现了合法的 `await`，它就自动成为**协程**，不需要写 `async`。调用协程得到的是一个 `Task[T]`（`T` 是它声明的返回类型），用 `await` 等待它并取出结果：

```jadeer
from std.async import yield_now

func greet(name: String) -> String:
    await yield_now()
    return "hello " + name

func main() -> void:
    print(await greet("jadeer"))
```

```text
hello jadeer
```

`greet` 的返回类型仍然写成 `String`，但调用 `greet("jadeer")` 得到的是 `Task[String]`；`await` 把它变回 `String`。返回类型是 `void` 的协程对应 `Task[void]`，`await` 它只是为了等它做完，不产生值。`main` 自己也可以是协程。

`yield_now()` 返回一个“立刻就让出”的任务：`await` 它会把执行权交给此刻已经就绪的其它任务，等轮到自己再继续。

## 任务是惰性的

调用协程**不会**执行它的函数体。调用只创建一个待处理（PENDING）的任务，函数体要到第一次被 `await` 或 `spawn` 时才开始运行；从来没有被等待或启动的任务，程序退出时直接忽略。

```jadeer
from std.async import yield_now

func work() -> int:
    print("body")
    await yield_now()
    return 7

func main() -> void:
    var t: Task[int] = work()
    print("created")
    print(t)
    var v: int = await t
    print(v)
    var t2: Task[int] = work()
    print(t == t2, t == t)
```

```text
created
<task>
body
7
false true
```

- `created` 先于 `body`：调用 `work()` 时函数体没有运行。
- `print(t)` 输出 `<task>`；任务按**身份**比较，两次调用得到两个不同的任务。
- 只创建、不等待的任务不会被运行（`t2` 的函数体没有输出）。

正因为这样，**先 `await` 一个任务再 `await` 另一个**不会让它们交错运行——第一个任务会一直跑到结束：

```jadeer
from std.async import yield_now

func ping(n: int) -> void:
    var i: int = 0
    while i < n:
        print("ping", i)
        await yield_now()
        i += 1

func pong(n: int) -> void:
    var i: int = 0
    while i < n:
        print("pong", i)
        await yield_now()
        i += 1

func main() -> void:
    var p: Task[void] = ping(2)
    var q: Task[void] = pong(2)
    await p
    await q
```

```text
ping 0
ping 1
pong 0
pong 1
```

想让它们交替进行，先用 `spawn` 把两个任务都放进就绪队列。

## spawn：把任务放到后台

`spawn[T](task)` 把一个待处理的任务排进就绪队列的队尾，不等待它：

```jadeer
from std.async import spawn, yield_now

func ping(n: int) -> void:
    var i: int = 0
    while i < n:
        print("ping", i)
        await yield_now()
        i += 1

func pong(n: int) -> void:
    var i: int = 0
    while i < n:
        print("pong", i)
        await yield_now()
        i += 1

func main() -> void:
    var p: Task[void] = ping(2)
    var q: Task[void] = pong(2)
    spawn[void](p)
    spawn[void](q)
    await yield_now()
```

```text
ping 0
pong 0
ping 1
pong 1
```

- 类型实参必须显式写出，且要与任务的类型一致：`Task[void]` 对应 `spawn[void]`，`Task[int]` 对应 `spawn[int]`。
- 只能启动**待处理**的任务。同一个任务启动两次、或对一个已经在等待定时器的任务调用 `spawn`，会在 `spawn` 处抛出**可捕获的 `TypeError`**：

```jadeer
from std.async import spawn, yield_now

func job() -> void:
    await yield_now()
    print("job")

func main() -> void:
    var t: Task[void] = job()
    spawn[void](t)
    try:
        spawn[void](t)
    except TypeError:
        print("already started")
    await yield_now()
```

```text
already started
job
```

- 任务表达式不能直接当作语句丢掉：`job();` 或 `sleep(1);` 会报 `TaskDiscarded`。要么 `await` 它，要么存进变量、作为实参或容器元素，要么用 `spawn` 明确地放到后台。

## sleep 与虚拟时钟

`sleep(ms)` 创建一个定时器任务；`await` 它会在 `ms` 毫秒的**虚拟时间**到期后继续。虚拟时钟只在没有任何就绪任务、且还有定时器在等待时才向前跳，所以 `sleep(1000)` 不会真的让程序等一秒。

```jadeer
from std.async import spawn, sleep, yield_now

func worker_a() -> void:
    print("A1")
    await sleep(30)
    print("A2")

func worker_b() -> void:
    print("B1")
    await sleep(10)
    print("B2")

func ticker() -> void:
    print("T1")
    await yield_now()
    print("T2")

func main() -> void:
    spawn[void](worker_a())
    spawn[void](worker_b())
    spawn[void](ticker())
    await yield_now()
    print("M")
```

```text
A1
B1
T1
M
T2
B2
A2
```

三个后台任务依次开始（各打印第一行），`main` 让出一次后打印 `M`；随后 `ticker` 恢复，最后按到期先后（10 毫秒的 B、30 毫秒的 A）结束。

- 定时器按（到期时间、创建顺序）排序；`sleep(ms)` 的 `ms` 小于 0 时按 0 处理。同一个 `sleep` 任务被 `await` 多次时，第一次之后立即返回。
- `std.time` 的 `unix_ms()` 与 `monotonic_ms()` 仍然是**真实**时钟，不反映虚拟时间。需要测真实耗时用它们，需要“等一会儿再做”用 `sleep`。
- 对 `sleep(1)` 这样的定时器任务调用 `spawn` 会抛 `TypeError`——定时器已经在计时，不是待处理任务。

## 任务与类型

`Task[T]` 是一个普通的类型参数化类型，可以出现在容器、可空类型、字段、参数与返回类型里：

```jadeer
from std.async import yield_now

func one() -> int:
    await yield_now()
    return 1

func two() -> int:
    await yield_now()
    return 2

func main() -> void:
    var tasks: Array[Task[int]] = [one(), two()]
    var sum: int = 0
    for t in tasks:
        sum += await t
    print(sum, tasks)
```

```text
3 [<task>, <task>]
```

- 按身份比较，不可哈希，不能作字典键或集合元素，也不能直接作条件（`if t:` 报 `InvalidCondition`）。
- 没有成员：`t.cancel` 这样的写法报 `UnknownMember`；`is Task[int]` / `as Task[int]` 不支持。
- 可空的 `Task[T]?` 必须先收窄再 `await`（否则 `NullableAccess`）；`any` 与非 `Task` 的值不能 `await`（`InvalidAwaitTarget`）。
- 协程也可以是泛型函数或方法。类的方法体里有 `await` 时，`obj.method()` 同样返回任务：

```jadeer
from std.async import sleep

class Downloader:
    func fetch(url: String) -> String:
        await sleep(5)
        return "body of " + url

func main() -> void:
    var d: Downloader = Downloader.new()
    var t: Task[String] = d.fetch("a")
    print("started")
    print(await t)
```

```text
started
body of a
```

## await 能写在哪里

`await` 是一元表达式，可以出现在函数或方法体内的 `if`、循环、`try` / `except` / `finally`、`with`、`match` 的块里。它的优先级高于算术与比较：`await num() + 1` 是 `(await num()) + 1`；要对其取负需要写括号，`-(await num())`。

```jadeer
from std.async import sleep

class Box:
    func _enter() -> int:
        return 1
    func _exit(error: BaseException?) -> bool:
        print("exit", error == null)
        return false

func main() -> void:
    with Box.new() as n:
        for i in range(2):
            await sleep(1)
            print("loop", i, n)
```

```text
loop 0 1
loop 1 1
exit true
```

`with` 的别名、`for` 的循环变量和 `try` 的状态在挂起期间都保留。

不能出现 `await` 的位置（报 `InvalidAwaitPlacement`）：构造器 `_init`、字段初始化器、类或模块级的 `var` / `const` 初始化器、参数默认值、lambda 体。signal 成员也不能 `await`（`await sig` 报 `InvalidAwaitTarget`）——signal 仍然是同步事件，见[signal 信号](/docs/signal/)。

协程还有两条限制：不能声明 `out` 形参（`CoroutineOutParameter`），不能是变参 `*args` / `**kwargs`（`CoroutineVariadicUnsupported`）。

## 异常、返回与后台任务

`try` / `except` / `finally` 可以跨越 `await`。被 `await` 的任务失败时，异常在 `await` 处重新抛出，可以用 `except` 捕获；`finally` 里也可以 `await`，`return` 的值会在 `finally` 结束后原样返回。

```jadeer
from std.async import sleep

func boom() -> void:
    await sleep(1)
    raise ValueError.new("inside")

func worker() -> int:
    try:
        await sleep(1)
        return 10
    finally:
        print("cleanup")
        await sleep(5)
        print("cleanup done")

func main() -> void:
    try:
        await boom()
    except ValueError as e:
        print("caught", e.message)
    print(await worker())
```

```text
caught inside
cleanup
cleanup done
10
```

没有捕获的异常会让程序以退出码 1 结束，错误位置里的函数名是协程体（带 `$async` 后缀）：

```jadeer
from std.async import sleep

func boom() -> void:
    print("before")
    await sleep(1)
    raise ValueError.new("async boom")

func main() -> void:
    await boom()
```

```text
before
Uncaught ValueError: async boom
  at main$async:0
```

（第一行是标准输出，后两行是标准错误。）

**后台任务的失败是静默的**：用 `spawn` 启动、从未被 `await` 的任务如果抛出异常，不会改变程序的输出与退出码。`main` 完成后，事件循环会继续运行剩下的后台任务与定时器，直到两者都为空：

```jadeer
from std.async import spawn, sleep

func bad() -> void:
    await sleep(1)
    raise ValueError.new("bg")

func late() -> void:
    await sleep(10)
    print("late")

func main() -> void:
    spawn[void](bad())
    spawn[void](late())
    print("main-done")
```

```text
main-done
late
```

程序以退出码 0 结束。需要知道后台任务是否成功时，保存它的 `Task` 并 `await` 它。

## 抽象方法与接口中的 async

`async` 修饰符只有一个用途：写在抽象类或接口的**无体方法**上，声明“实现必须是协程”：

```jadeer
from std.async import yield_now

interface Loader:
    async func load() -> String

class MemLoader:
    implements Loader
    func load() -> String:
        await yield_now()
        return "mem"

class SlowLoader:
    implements Loader
    func load() -> String:
        await yield_now()
        await yield_now()
        return "slow"

func main() -> void:
    var loaders: Array[Loader] = [MemLoader.new(), SlowLoader.new()]
    for l in loaders:
        print(await l.load())
```

```text
mem
slow
```

实现类照常不写 `async`，靠函数体里的 `await` 成为协程；实现的方法不是协程时报 `OverrideCoroutineMismatch`。覆写与 trait 复制的方法同样必须与被覆写方法的协程性一致。有函数体的函数写 `async` 报 `AsyncModifierNotAllowed`。

## 事件循环、退出码与错误

- 入口函数总是作为任务运行。协程 `main` 返回的任务会被等待到结束；同步的 `main` 也可以 `spawn` 后台任务，`main` 返回后事件循环继续把它们跑完。
- 就绪任务严格按先进先出运行；`await` 一个待处理的任务会自动启动它。
- 退出码：正常结束 0；未捕获的语言异常 1；事件循环自身的错误 5，由 `jadeer-vm` 以 `jadeer-vm: runtime error <名称> at <函数>:<行>` 报告：
  - `deadlock`：等待关系成环（任务等待自己，或 A 等 B、B 等 A），没有任何任务能推进。
  - `step-limit`：整个程序（所有任务加起来）执行的指令数超过 `--max-steps` 的预算。
- 这类错误不会被 `except` 捕获，也不执行 `finally`。

```jadeer
from std.async import yield_now

func spin(box: Array[Task[void]]) -> void:
    await yield_now()
    await box[0]

func main() -> void:
    var box: Array[Task[void]] = []
    var t: Task[void] = spin(box)
    box.append(t)
    await t
```

```text
jadeer-vm: runtime error deadlock at main$async:0
```

`spin` 最终等待的是它自己，于是死锁，退出码 5。`--max-steps` 是 `jadeer-vm` 的选项；统一命令 `jadeer run` 也从 0.5.0 起接受 `--max-steps <n|unlimited>`，但默认值是 `unlimited`（直接运行 `jadeer-vm` 不带选项时仍是 10,000,000 步）。需要限制步数时写 `jadeer run --max-steps <n> <入口.jde>`，或先 `jadeer build` 再运行 `jadeer-vm <镜像> --max-steps <n>`。

## 诊断速查

| 诊断码 | 触发 |
|---|---|
| `TaskDiscarded` | `Task[...]` 类型的表达式被当作独立的表达式语句丢掉（`job();`、`sleep(1);`） |
| `InvalidAwaitTarget` | `await` 的操作数不是非空的 `Task[T]`（例如 `await 5`、`await sig`、`await` 一个 `Callable` 或 `any`） |
| `NullableAccess` | `await` 一个未收窄的 `Task[T]?` |
| `InvalidAwaitPlacement` | `await` 出现在 `_init`、字段或模块级初始化器、参数默认值或 lambda 体中 |
| `AsyncModifierNotAllowed` | 有函数体的函数（或普通类的方法）写了 `async` |
| `OverrideCoroutineMismatch` | 覆写方法、实现方法或 trait 复制的方法改变了原方法的协程性 |
| `CoroutineOutParameter` | 协程声明了 `out` 形参 |
| `CoroutineVariadicUnsupported` | 协程声明了 `*args` / `**kwargs` |
| `TypeArgumentCount` / `CallArgType` / `CallArity` | `spawn` 的类型实参缺失或与任务类型不符；实参个数不对 |
| `InvalidCondition` / `UnhashableDictionaryKey` / `UnknownMember` / `InvalidTypeTest` | 把 `Task` 当条件、字典键，访问它的成员，或对它做 `is` / `as` |
| `UnsupportedSemanticFeature(StdNamespace)` / `UnresolvedImportName` | 写成 `import std.async` 或从 `std.async` 导入不存在的名字 |

运行期：重复或对非待处理任务 `spawn` → 可捕获的 `TypeError`；`deadlock` / `step-limit` → 退出码 5。

## v1 边界

- 只有 `from std.async import spawn, sleep, yield_now` 三个函数；没有 `cancel`、超时、任务组、`gather`、`join`，也没有 `CancelledError`。
- 没有真实的等待：`sleep` 只推进虚拟时钟。没有异步 I/O、网络或定时器回调；文件与子进程等阻塞调用会阻塞整个事件循环。
- 不支持 `await sig`（等待 signal 发射）、协程 signal handler、`is` / `as Task[...]`、lambda 体内的 `await`、变参协程。
- `--no-builtins` 启动 `jadeer-vm` 时，引用了 `async.*` 内建的镜像在加载阶段以“missing builtin”失败。

其余限制见[路线图与限制](/docs/roadmap/)。
