---
title: signal 信号（同步 v1）
description: 用 signal 在对象上声明事件，用 emit 同步发射，用 connect / disconnect / is_connected 管理 Callable 处理器：声明、四操作、快照与重入、异常、trait/interface/继承/泛型、GC 与 v1 非目标。
section: 语言指南
order: 13
updated: 2026-12-25
---

signal 是对象上声明的**事件**：别的代码把一个 `Callable`（函数、绑定方法、lambda 或 `Callable` 变量）连接到它；当对象 `emit` 这个 signal 时，所有连接的处理器按连接顺序被**同步**调用。signal 自 2026-12-25 signal 批次起进入 native 自举编译器与 native VM（**同步 v1**）。完整规范/边界见仓库 [JADEER_SIGNAL_CONTRACT.md](https://github.com/DeerLuuu/jadeer/blob/main/docs/JADEER_SIGNAL_CONTRACT.md) 与集成报告。

:::tip 一句话
`signal` 不是类型、不是值；只有四个成员操作：`emit` / `connect` / `disconnect` / `is_connected`。**没有** `await sig`、协程处理器或事件循环——那些是 Rust oracle 8B 的能力，native v1 不提供。
:::

## 声明

```jadeer title="emitter.jde"
class Emitter:
    signal fired(x: int, y: String)

    func on_fired(x: int, y: String) -> void:
        print("fired", x, y)

    func poke() -> void:
        fired.emit(1, "a")           # 裸名 = self.fired

func main() -> void:
    var e: Emitter = Emitter.new()
    e.fired.connect(e.on_fired)
    print(e.fired.is_connected(e.on_fired))    # true
    e.fired.emit(1, "a")                       # fired 1 a
    e.fired.disconnect(e.on_fired)
    print(e.fired.is_connected(e.on_fired))    # false
    e.fired.emit(2, "b")                       # 空列表：无输出
```

- `signal name(params)` 只能写在 **class / abstract class / trait / interface** 的成员位置。
- 参数必须**显式类型**；只允许普通必填位置参数：**无默认值、无 `out`、无 `*args`/`**kwargs`**；没有返回类型；没有 `static`/`async`/`abstract` 修饰符。
- signal 与字段、方法、`const`、嵌套 `enum`、trait 复制成员**共享成员命名空间**：同类同名、子类重声明继承 signal、子类成员与继承 signal 同名 → `DuplicateMember`。
- signal **不是类型**（`var x: s` → `UnknownType`）；**不是值**（赋值/传参/返回/容器/比较/print → `InvalidSignalUse`）；`sig.foo()` → `UnknownMember`。

## 四个成员操作（冻结签名）

设 `sig` 是接收者 `r` 上声明的 `signal sig(p1: T1, ..., pn: Tn)`：

| 调用 | 实参 | 返回 |
|---|---|---|
| `r.sig.emit(a1, ..., an)` | 恰好 n 个**位置**实参；第 i 个可赋给 `Ti` | `void` |
| `r.sig.connect(h)` | 单个位置实参，静态类型 `Callable`（非空；`Callable?` 先收窄） | `void` |
| `r.sig.disconnect(h)` | 同上 | `void` |
| `r.sig.is_connected(h)` | 同上 | `bool` |

- 接收者：静态（收窄后的）类/抽象类/接口类型；`self.sig`、实例/trait 方法体内的裸 `sig`；`C.sig`（类名）→ `UnknownMember`；未收窄可空 → `NullableAccess`；`any` 接收者按既有 `any` 规则拒绝。
- `emit` 没有默认值/varargs/关键字/`*`/`**`/`out`；错误复用既有码（`CallArgumentCount` / `CallArgumentType` / `InvalidSpreadArgument` / `UnknownKeywordArgument` / `InvalidOutArgument`）。
- 求值顺序：`emit` 先求值 receiver（一次），再自左向右求值各实参（各一次），**之后才取连接快照**；`connect`/`disconnect`/`is_connected` 先 receiver 再 handler 表达式（各一次）。求值抛异常 → 操作不发生。

## 处理器与静态签名检查

合法 handler：**顶层/导入函数**、**静态方法**、**绑定实例方法**（`p.m`，可跨实例 `a.sig.connect(b.m)`）、**闭包/lambda**、**不透明 `Callable`**（变量、参数、字段、调用结果等）。

- 对**静态可解析**的函数/方法引用（closures 的 `CallableTarget` 解析），`connect` / `disconnect` / `is_connected` 三处都检查：
  - 参数个数等于 signal 参数个数；**逐位类型结构相等**；形参全普通且无 `out`；返回类型必须 `void`；
  - 任一不符 → **`SignalHandlerMismatch`**（@handler 实参表达式 span）。
  - 带默认值/`*args`/`**kwargs`/`out` 的目标先在引用点按 `UnsupportedCallableSignature` 拒绝；构造器/内建/抽象方法/接口方法引用等按既有 `InvalidCallableTarget`/`UnknownMember` 族。
- 对**不透明 `Callable`**：编译期不检查签名；`emit` 时只检查语言 Callable 表示与**参数个数**，不符抛**可捕获 `TypeError`**@emit 调用，并中止剩余 handler；**不做实参类型复查**（closures D-03 的既有收窄）。从未被 emit 的不透明 handler 不报错。
- 相等（`disconnect`/`is_connected` 的匹配）：函数/静态方法 → 同一函数；绑定方法 → fn 相同**且** receiver 是同一对象；闭包 → 对象身份；跨种类永不相等。

## 同步发射：快照、重入、递归、异常

`emit` 等价于：求值 receiver → 参数自左到右求值 → 复制当前连接列表为 `snap`（按 connect 顺序）→ 对 `snap` 每个 handler 同步调用（返回值丢弃）→ 返回 `void`。

- **快照**：emit 期间发生的 `connect` **不进本次** `snap`（下一次 emit 才生效）；emit 期间发生的 `disconnect` **不阻止** `snap` 中尚未调用的条目（本次仍调用），只影响之后的 emit（含 handler 随后发起的嵌套 emit）。`is_connected` 反映**当前表**而不是快照。
- **重复连接允许**：同一 handler 连 2 次，emit 按条目调用 2 次；`disconnect` 每次只移除**最先**一个匹配；无匹配静默 no-op；`is_connected` 存在任一匹配即 true。
- **异常**：任一 handler 抛出异常 → 立即中止本次 emit 的剩余 handler，异常从 emit 调用点向外传播（可被 `try/except/finally` 捕获；未捕获走既有 `UncaughtException`/运行期错误通道）。emit 不捕获/不转换异常。
- **递归**：handler 内可再次 emit 同一对象同一信号（或其它信号）；嵌套 emit 独立取快照并完整执行后返回，外层继续其快照的下一个条目；深度受既有 `max_depth`/`max_steps` 约束。
- 空列表 → 直接返回；没有事件循环/队列/延迟/后台调度；不缓存、不重放。

## trait、interface、继承、泛型、跨模块

```jadeer
trait Noisy:
    signal ping(n: int)
    func fire() -> void:
        ping.emit(1)                 # 复制到使用类后绑定到使用类的信号

interface IWatch:
    signal ticked(n: int)

class Watch:
    uses Noisy
    implements IWatch
    signal ticked(n: int)            # 满足 IWatch（同名 + 参数逐位相同）

class Box[T]:
    signal changed(x: T)             # 泛型 signal；使用时按类型实参替换
```

- **trait**：signal 随 `uses` 复制到每个使用类（每使用类独立一份；冲突 `TraitMemberConflict`；使用类自身同名且参数逐位相同的 signal 优先，跳过 trait 的）；trait 方法体内的 emit 作用于 `self` 的使用类信号。
- **interface**：`signal` 是**实现要求**；实现类闭包（自身/继承/trait 复制）有同名且参数逐位相同的 signal 即满足；缺失 → `InterfaceNotSatisfied`；参数不符 → `InterfaceImplementationMismatch`；接口闭包重名/与接口方法或属性要求同名 → `InterfaceMemberConflict`（**同一 interface 体内重复 `signal` 为 `DuplicateMember`**，与 oracle 实测一致）。抽象类可延迟；没有显式 signal 实现语法；signal 不进 vtable/方法表。
- **interface 类型接收者**：`via.sig.emit(...)` 按对象的实际类表 + 信号名操作——与该对象具体类的 signal 同一张表；两个实现类各自独立。
- **继承**：子类可直接使用基类 signal；同一对象经基类/子类/接口引用 → 同一张表。
- **泛型**：signal 参数类型按类型实参替换后静态检查；运行期擦除（不生成多份表）。
- **跨模块**：导入类/接口的 signal 与其它成员一样可用；无新 export/import 语法。

## GC 与生命周期

- 每个对象**惰性**拥有自己的连接表（对象附属存储，不是 GC 对象、不新增 GC kind）。信号身份 =（接收者对象身份, 信号名字符串内容）。
- 连接条目强引用 signal name（JString）与 handler（函数/绑定方法/闭包）；`OBJ_OBJECT` 精确追踪 → 保活绑定方法的 receiver、闭包的 captures/cells 及其引用对象。
- **对象不可达时**表、回调、环一并被回收（**表不保活 owner**；不存在"仅因曾 connect 就永不回收"）。`a.sig.connect(b.m)` 后只保留 a ⇒ b 经 a 的表存活；disconnect 后 b 可回收。
- 不提前回收：stress GC 与自动 GC 下安全；sweep / 进程结束恰一次释放；无全局根。`emit` 每次分配 1 个 snapshot Array（实现观察）；`connect`/`disconnect`/`is_connected` 不分配 GC 对象。

## 诊断速查

| `code` | 触发 |
|---|---|
| `SignalHandlerMismatch` | 静态 handler 签名与 signal 参数不符（个数/逐位类型/含 out/返回非 void/非普通参数） |
| `InvalidSignalUse` | signal 成员用于值位置，或四操作名非直接调用 |
| `InvalidParameterList` | signal 形参带默认值/`out`/`*args`/`**kwargs` |
| `MissingType` | signal 形参缺显式类型 |
| `DuplicateMember` | 同类重复 signal / 与同类成员同名 / 重声明继承 signal / interface 同体重复 signal |
| `TraitMemberConflict` / `InterfaceMemberConflict` | trait 复制冲突 / 接口闭包或接口成员冲突 |
| `InterfaceNotSatisfied` / `InterfaceImplementationMismatch` | interface 要求缺失 / 参数不符 |
| `CallArgumentCount` / `CallArgumentType` / `InvalidSpreadArgument` / `UnknownKeywordArgument` / `InvalidOutArgument` | emit/handler 实参数量、类型、形态（沿用既有调用诊断） |
| `UnknownMember` / `UnknownType` / `NullableAccess` | 未知操作名/无此 signal；signal 作类型；可空未收窄 |
| `UnsupportedCallableSignature` / `InvalidCallableTarget` | closure 既有收窄：不可作 Callable 的 handler 目标 |

## v1 非目标与 oracle 差异

- **仅同步**：无 `async`/`await`/`Task`/`spawn`/事件循环/定时器/协程 handler/`await sig`/多等待者（native 目前没有 `await`/`async` 语法）。oracle 8B 的这些行为在 native 不提供。
- 不透明 handler 运行期只查个数、不做实参类型复查（closures D-03）；带默认/varargs/out 的 handler 目标先按 D-02 拒绝。
- `Signal[T]`/signal 值/反射/序列化/一次性连接/跨线程/优先级/过滤/聚合均非目标。
- native GC 使对象不可达时连接表/回调/环可回收（oracle 无 GC，连接表程序期存活）；emit 快照语义与 oracle 实现一致。
- 同一 interface 体内重复 `signal` → `DuplicateMember`（oracle 实测同；`extends` 闭包重复为 `InterfaceMemberConflict`）。

## 完整示例

```jadeer title="signal_demo.jde"
class Gate:
    signal changed(x: int)
    signal opened()

func on_changed(x: int) -> void:
    print("changed", x)

func once_open(g: Gate) -> void:
    print("opened")

func main() -> void:
    var g: Gate = Gate.new()
    g.changed.connect(on_changed)
    g.opened.connect(once_open)

    g.changed.emit(1)          # changed 1
    g.changed.disconnect(on_changed)
    g.changed.emit(2)          # （无输出：已断开）
    g.opened.emit()            # opened

    var h: Callable = on_changed
    g.changed.connect(h)       # 不透明 handler（运行期查个数）
    g.changed.emit(3)          # changed 3
```

```text
changed 1
opened
changed 3
```

## 与其它特性的关系

- **Callable / 闭包**：handler 可直接是函数/静态方法/绑定方法/lambda/闭包或不透明 `Callable`；闭包捕获按引用共享 cell（见[函数值、lambda 与闭包](/docs/closures/)）。
- **异常 / with / match**：emit/connect 可出现在 `try/except/finally`、`with`、`match` 与循环中；handler 异常可被包围 emit 的 `try` 捕获；既有控制流不受影响。
- **泛型 / abstract / trait / interface**：见上（signal 作为成员参与 trait 复制、interface 要求与泛型替换）。
- **ABI / 实现**：host 表 append 97..100（`signal.connect/disconnect/is_connected/snapshot`、`J_HOST_CAP_SIGNAL=1u<<8`、计数 100/9/109、`J_HOST_ABI_VERSION=1`）；**无新 opcode/JTag/JObjKind/`.jbc` tag**；旧 `.jbc`/旧 fixtures 字节不变。固定点 1,378,183 B / `225E678E81FE6BA4A57AAD63A0A34AAB6ABDE37E8CEB16062CB2A0E8C215E301`。
- **测试**：`compiler/fixtures/signal_*`（38 个 front-end fixtures）、`runtime-native/tests/test_signal.c`、`signal_run_tests.py`、`signal_t4_runtime_gate.py`。
