---
title: 教程 7：异步任务与事件循环
description: WordLab 的进阶篇：用 await、spawn、sleep 与 yield_now 把多个统计作业排进同一个事件循环，学会惰性任务、虚拟时钟、后台任务与失败处理。
section: 入门
order: 9
navKey: docs
updated: 2026-12-27
---

这是 WordLab 的进阶篇。前六篇教程里的程序都是一步一步顺序执行的：读一个文件、统计、打印。这一篇让多个统计作业**同时**排进同一个事件循环——短的先结束、长的后结束，中间用 `await` 让出执行权。完成后，你会判断一段代码该顺序 `await` 还是 `spawn` 到后台，知道任务什么时候才真正开始运行，并能处理任务里的异常。

所有程序都放在 `wordlab` 目录里，仍然是单文件程序；只有最后一步会同时处理三个章节文件。

## 你将学到什么

完成本篇后，你可以：

- 写出协程（函数体里有 `await` 的函数），用 `await` 取得 `Task[T]` 的结果。
- 说清楚任务的惰性：调用协程不会执行函数体，第一次 `await` 或 `spawn` 才会。
- 用 `spawn[T]` 把任务放到后台，用 `sleep` 与 `yield_now` 控制让出与恢复的时机，并预测输出顺序。
- 知道 `sleep` 走的是虚拟时钟，不会真的等待。
- 让 `try` / `except` / `finally` 跨越 `await`，区分“被等待的任务失败”与“后台任务失败”。
- 把一组独立的作业并发执行，再收集它们的结果。

可以配合这些参考页阅读：[异步：Task、await 与事件循环](/docs/async/)、[标准库](/docs/stdlib/)、[异常处理](/docs/exceptions/)。

## 前置条件

先完成[教程 1：词频统计](/docs/tutorial-wordcount/)到[教程 6：多文件项目、标准库与工具链](/docs/tutorial-project-and-tooling/)。你需要已经会用函数、`Array` / `Dictionary`、`try` / `except` / `finally` 与 `std.fs.read_text`，并能在 `wordlab` 目录里用 `jadeer run` 运行单文件程序。

## 最终效果

最后一步会把三个章节文件各交给一个统计作业，让它们并发运行，再把结果合并成一份词频表：

```text
done chapter3.txt 3
done chapter2.txt 3
done chapter1.txt 4
brown 1
dog 2
end 1
fox 1
lazy 1
quick 2
the 3
```

前三行是各作业**完成**的顺序（耗时最短的章节最先完成），后面是合并后的总词频。

---

## T7-1 第一个协程

**目标**：写出第一个协程，理解“调用得到任务、`await` 得到结果”。

把下面的程序保存为 `wordlab` 目录的 `t7-1-hello.jde`：

```jadeer title="t7-1-hello.jde"
from std.async import yield_now

func shout(text: String) -> String:
    await yield_now()
    return text.to_upper()

func main() -> void:
    print(await shout("hello"))
```

```powershell
jadeer run .\t7-1-hello.jde
```

```text
HELLO
```

- 函数体里出现了 `await`，`shout` 就自动成为**协程**。不需要在前面写 `async`。
- 调用 `shout("hello")` 得到的不是字符串，而是一个 `Task[String]`；`await` 等它做完并把结果变回 `String`。
- `yield_now()` 来自 `std.async`。它返回一个“让出一次”的任务：`await` 它之后，此刻已经就绪的其它任务会先运行，轮到自己时再继续。这个程序里没有别的任务，所以看不出差别。

**检查点**：输出正是 `HELLO`。如果把 `print(await shout("hello"))` 改成 `print(shout("hello"))`，会得到 `<task>`；改成只写一行 `shout("hello")` 则编译失败，报 `TaskDiscarded`。

## T7-2 任务是惰性的

**目标**：亲眼看到“调用协程并不执行函数体”，并比较顺序等待与后台运行的顺序差别。

```jadeer title="t7-2-timers.jde"
from std.async import spawn, sleep

func report(name: String, ms: int) -> void:
    print(name, "start")
    await sleep(ms)
    print(name, "done")

func main() -> void:
    var a: Task[void] = report("stats", 30)
    var b: Task[void] = report("index", 10)
    await a
    await b
    print("---")
    var c: Task[void] = report("stats", 30)
    var d: Task[void] = report("index", 10)
    spawn[void](c)
    spawn[void](d)
    await sleep(100)
```

```powershell
jadeer run .\t7-2-timers.jde
```

```text
stats start
stats done
index start
index done
---
stats start
index start
index done
stats done
```

- 前四行：`report(...)` 只是创建了任务，函数体没有运行。`await a` 才启动 `stats`，并一直等到它结束；然后 `await b` 才启动 `index`。所以是**先做完一个再做另一个**，尽管 `index` 只需要 10 毫秒。
- 后四行：`spawn[void](c)` 与 `spawn[void](d)` 把两个任务都放进就绪队列，它们各自执行到 `await sleep(...)` 时让出。于是两个 `start` 先后出现，10 毫秒的 `index` 先完成，30 毫秒的 `stats` 后完成。
- `main` 最后 `await sleep(100)`：给自己也挂一个 100 毫秒的定时器。`main` 完成之后事件循环本来也会把后台任务跑完；这里这样做是为了让 `main` 等到两个作业都结束时再退出。
- `spawn` 的类型实参要与任务类型一致：`Task[void]` 对应 `spawn[void]`。`spawn` 只接受**还没启动**的任务；对同一个任务 `spawn` 两次会抛出可捕获的 `TypeError`。

**检查点**：输出与上面逐字一致。`sleep` 不会真的等待——把 `30` 改成 `30000`，程序仍然立刻结束。

## T7-3 用 yield_now 交错推进

**目标**：让生产者与消费者两个任务交替运行，观察 `await yield_now()` 如何把执行权交给对方。

```jadeer title="t7-3-pipeline.jde"
from std.async import spawn, sleep, yield_now

func producer(words: Array[String]) -> void:
    for word in ["the", "quick", "brown"]:
        words.append(word)
        print("produced", word)
        await yield_now()

func consumer(words: Array[String], done: Array[int]) -> void:
    var i: int = 0
    while i < 3:
        if len(words) > i:
            print("consumed", words[i])
            done[0] += 1
        await yield_now()
        i += 1

func main() -> void:
    var words: Array[String] = []
    var done: Array[int] = [0]
    spawn[void](producer(words))
    spawn[void](consumer(words, done))
    await sleep(5)
    print("done", done[0], words)
```

```powershell
jadeer run .\t7-3-pipeline.jde
```

```text
produced the
consumed the
produced quick
consumed quick
produced brown
consumed brown
done 3 ['the', 'quick', 'brown']
```

- 两个任务共享同一个 `Array`。引用类型（数组、字典、对象）在任务之间是共享的，一方追加，另一方立刻能看到。
- `producer` 先进入队列，放入 `the` 后 `await yield_now()` 让出；`consumer` 接着运行，读到 `the` 后也让出。两个任务就这样一人一步地交替。
- `done` 之所以是 `Array[int]` 而不是 `int`，是因为 `int` 是值类型，按值传递；想在任务之间累计数字，要把它们放进容器（或用字段）。
- 就绪队列是严格先进先出的：谁先让出，谁就排在前面恢复。

**检查点**：`produced` 与 `consumed` 严格交替；最后一行是 `done 3 [...]`。把 `consumer` 里的 `await yield_now()` 删掉，会看到 `consumer` 一口气读完（此时数组还是空的），然后再轮到 `producer`。

## T7-4 失败与重试

**目标**：让 `try` / `except` 跨越 `await`，用 `sleep` 实现退避重试。

```jadeer title="t7-4-retry.jde"
from std.async import sleep

func fetch(attempt: int) -> String:
    await sleep(3)
    if attempt < 3:
        raise ValueError.new("attempt " + String(attempt) + " failed")
    return "payload"

func fetch_with_retry(attempt: int) -> String:
    try:
        return await fetch(attempt)
    except ValueError as e:
        print("retry:", e.message)
        await sleep(10 * attempt)
        return await fetch_with_retry(attempt + 1)

func main() -> void:
    print(await fetch_with_retry(1))
```

```powershell
jadeer run .\t7-4-retry.jde
```

```text
retry: attempt 1 failed
retry: attempt 2 failed
payload
```

- 被等待的任务在内部抛出异常时，异常会在 `await` 处重新出现，`except` 照常捕获；`try` 的状态在挂起期间一直保留。
- `except` 块里也可以 `await`：这里的 `await sleep(10 * attempt)` 就是退避，第一次等 10 毫秒，第二次等 20 毫秒。递归调用 `fetch_with_retry` 得到的新任务同样要 `await`。
- `return await fetch(attempt)` 这种写法是合法的：先等待，再把结果作为返回值。

**检查点**：输出与上面一致。把 `fetch` 里的 `attempt < 3` 改成 `attempt < 100`，会在若干次重试后以退出码 1 结束，并在标准错误里看到 `Uncaught ValueError: attempt 100 failed`。

## T7-5 后台失败与被检查的失败

**目标**：区分“用 `spawn` 放到后台、从不等待的任务”与“保存下来并 `await` 的任务”在失败时的不同表现。

```jadeer title="t7-5-failure.jde"
from std.async import spawn, sleep

func flaky(fail: bool) -> String:
    await sleep(1)
    if fail:
        raise ValueError.new("flaky failed")
    return "ok"

func main() -> void:
    var background: Task[String] = flaky(true)
    spawn[String](background)
    var checked: Task[String] = flaky(true)
    try:
        print(await checked)
    except ValueError as e:
        print("checked task failed:", e.message)
    print(await flaky(false))
    print("main done")
```

```powershell
jadeer run .\t7-5-failure.jde
```

```text
checked task failed: flaky failed
ok
main done
```

- `background` 被 `spawn` 后从未 `await`。它失败了，但**没有任何输出、退出码仍是 0**：后台任务的失败是静默的。
- `checked` 被保存并 `await`，同一个异常在 `await` 处被 `except ValueError` 接住。
- 需要知道后台作业是否成功，就保留它的 `Task` 并在之后 `await`；完全不管结果时才用 `spawn` 后丢弃。

**检查点**：依次是 `checked task failed: flaky failed`、`ok`、`main done`，程序退出码 0。把 `spawn[String](background)` 改成 `print(await background)`，同一个失败就会变成未捕获异常，退出码 1。

## T7-6 并发统计三个章节

**目标**：把多个独立的统计作业并发执行，再收集结果。

先在 `wordlab` 目录里准备三个章节文件（UTF-8、无 BOM）：

```powershell
[IO.File]::WriteAllText("$PWD\chapter1.txt", "the quick fox`nthe end`n", [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText("$PWD\chapter2.txt", "quick brown dog`n", [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText("$PWD\chapter3.txt", "the lazy dog`n`n", [Text.UTF8Encoding]::new($false))
```

```jadeer title="t7-7-wordlab.jde"
from std.async import spawn, sleep
from std.fs import read_text

func normalize(text: String) -> Array[String]:
    var words: Array[String] = []
    for line in text.split("\n"):
        for word in line.trim().split(" "):
            if len(word) > 0:
                words.append(word)
    return words

func count_file(name: String, ms: int) -> Dictionary[String, int]:
    var text: String = read_text(name)
    await sleep(ms)
    var counts: Dictionary[String, int] = {}
    for w in normalize(text):
        if w in counts:
            counts[w] += 1
        else:
            counts[w] = 1
    print("done", name, len(counts))
    return counts

func merge(into: Dictionary[String, int], src: Dictionary[String, int]) -> void:
    for w in src:
        if w in into:
            into[w] += src[w]
        else:
            into[w] = src[w]

func main() -> void:
    var names: Array[String] = ["chapter1.txt", "chapter2.txt", "chapter3.txt"]
    var jobs: Array[Task[Dictionary[String, int]]] = []
    var i: int = 0
    while i < len(names):
        var job: Task[Dictionary[String, int]] = count_file(names[i], 5 * (len(names) - i))
        spawn[Dictionary[String, int]](job)
        jobs.append(job)
        i += 1
    var total: Dictionary[String, int] = {}
    for job in jobs:
        merge(total, await job)
    var words: Array[String] = total.keys()
    words.sort()
    for w in words:
        print(w, total[w])
```

```powershell
jadeer run .\t7-7-wordlab.jde
```

```text
done chapter3.txt 3
done chapter2.txt 3
done chapter1.txt 4
brown 1
dog 2
end 1
fox 1
lazy 1
quick 2
the 3
```

- `count_file` 返回 `Dictionary[String, int]`，它是协程，所以 `count_file(...)` 的类型是 `Task[Dictionary[String, int]]`。第一个循环把三个任务**逐个创建、立刻 `spawn`、再存进 `jobs`**：它们都已经在就绪队列里，会各自运行到 `await sleep(ms)` 然后让出。
- `5 * (len(names) - i)` 让三个章节的模拟耗时分别是 15、10、5 毫秒。虚拟时钟跳到最早的到期时间，所以 **chapter3 最先完成，chapter1 最后**——这就是“先完成的先报告”。
- 第二个循环 `await` 每一个任务。对一个已经启动（甚至已经完成）的任务 `await` 是合法的：它会等到任务结束并返回结果。三个任务都结束后，结果按 `jobs` 的顺序（也就是 `names` 的顺序）合并，所以词频表与章节顺序无关。
- `sleep(ms)` 是虚拟时间，程序不会真的等待；真实的文件读取发生在 `read_text` 这一行，它是同步的。
- 合并字典时，`merge` 按首次出现的顺序保留键；最后用 `total.keys()` 取键、`sort` 排序后输出。

**检查点**：前三行依次是 `chapter3`、`chapter2`、`chapter1`，后面是排好序的词频表。把 `spawn[Dictionary[String, int]](job)` 这一行删掉，三个任务就只会在第二个循环里被依次启动，前三行变回 `chapter1`、`chapter2`、`chapter3`。

## 小结与练习

**要点回顾。**

- 函数体里有 `await` 就是协程；调用得到 `Task[T]`，`await` 得到 `T`。
- 任务是惰性的：调用不执行函数体，第一次 `await` 或 `spawn` 才执行。先 `await` 一个任务会把它跑完，不会与后面的任务交错。
- `spawn[T]` 把待处理任务放到后台；同一任务不能启动两次，否则抛出可捕获的 `TypeError`。`Task` 不能当语句丢掉（`TaskDiscarded`）。
- `sleep` 走虚拟时钟，不会真的等待；`yield_now` 让出一次。就绪队列严格先进先出。
- `try` / `except` / `finally` 可以跨越 `await`。被 `await` 的任务失败会在 `await` 处抛出；后台任务失败是静默的。
- 事件循环的错误（`deadlock`、`step-limit`）退出码 5，不能被 `except` 捕获。

**练习**（都在 `wordlab` 目录里做）：

1. **交错的两个报告。** 写两个协程 `heads` 与 `tails`，各打印三行，每行之后 `await yield_now()`；在 `main` 里把两个任务都 `spawn`。验收：输出严格交替。
2. **先完成的先报告。** 创建五个 `sleep` 任务，耗时分别为 50、10、40、20、30 毫秒，全部 `spawn`；给每个任务配一个 `print`，让它在定时结束后报告自己的名字。验收：报告顺序是 10、20、30、40、50。
3. **带超时的重试。** 把 T7-4 的重试改成最多三次：第三次仍失败时返回字符串 `"gave up"` 而不是继续递归。验收：`fetch` 永远失败时输出三行 `retry:` 与一行 `gave up`，退出码 0。
4. **按完成顺序合并。** T7-6 是按 `names` 的顺序合并结果的。改成“谁先完成就先合并谁”：为每个任务准备一个计数协程，只 `spawn` 三个任务，最后用一个 `await sleep(100)` 等它们全部结束。验收：三行 `done` 的顺序仍是 3、2、1，词频表不变。
5. **制造一次死锁。** 写一个任务，它在数组里保存自己，然后 `await` 数组里的那个元素。验收：退出码 5，标准错误是 `jadeer-vm: runtime error deadlock at ...`。
6. **读懂编译器的拒绝。** 分别试一试：`sleep(1);`、`await 5`、在 lambda 里 `await`、给协程加 `out` 形参。验收：依次得到 `TaskDiscarded`、`InvalidAwaitTarget`、`InvalidAwaitPlacement`、`CoroutineOutParameter`。

## 下一步

到这里，WordLab 的七个教程就结束了。异步的完整规则（`await` 的优先级、接口中的 `async`、退出码与诊断表）见[异步：Task、await 与事件循环](/docs/async/)；想了解事件循环在运行时里怎样实现，见[原生运行时](/docs/native-runtime/#任务与事件循环)；其余能力与边界见[路线图与限制](/docs/roadmap/)。
