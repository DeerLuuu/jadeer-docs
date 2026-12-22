---
title: 路线图与限制
description: Jadeer 当前能做什么、还不能做什么，以及接下来的开发方向。
section: 工程与参考
order: 6
updated: 2026-12-22
---

本页是 Jadeer 当前能力的完整清单。如果你想知道某个功能现在能不能用，在这里能找到答案。

> 2026-12-22（批次 1）：自举编译器新增 **nullable 流敏感收窄**、**`super` 调用**、**类 `static var` / `static func` / 类内 `const`**、**MissingReturn 与局部/参数确定赋值**、**`print(float/容器)`**、**`int/float/bool/String` 转换**、**`abs/min/max`** 与 **`assert`**。
>
> 2026-12-22（异常处理批次）：新增 **`try` / `except` / `else` / `finally`**、**`raise expr` / `raise expr from expr` / 裸 `raise`**、**19 个内置异常类**与**用户异常类 v1（message-only 规范形状）**、未捕获异常的显示块与退出码。完整规则见[异常处理](/docs/exceptions/)与仓库中的 `docs/JADEER_EXCEPTIONS_CONTRACT.md`（含 errata E-01..E-09）。下面是更新后的清单。

## 支持的语言特性

| 领域 | 支持的内容 |
|---|---|
| 类型 | `int`、`float`、`bool`、`String`、`void`、`T?` |
| 容器 | `Array[T]`、`Dictionary[K, V]`、`Set[T]`、`Tuple[...]` |
| 运算符 | 算术、比较、逻辑、位运算、成员测试、条件表达式 |
| 控制流 | `if` / `elif` / `else`、`while`、`for`、`break`、`continue`、`pass`；缺失返回值与确定赋值检查 |
| 异常处理 | `try` / `except` / `else` / `finally`（多 except、`except Type:` / `except Type as e:`、嵌套；**没有裸 `except:`**，catch-all 用 `except BaseException:`）；`raise expr`、`raise expr from expr`、handler 内裸 `raise`；19 个内置异常类及继承匹配；用户异常类 v1（`extends` 异常类 + 可选 `_init(message)` 调 `super._init(message)`）；异常跨函数/方法/构造器/模块；未捕获输出与退出码 1 |
| 函数 | 顶层函数、递归、显式的参数与返回类型 |
| 可空安全 | 局部/参数的流敏感收窄；`null` 字面量、可空类型与 `T?` |
| 类 | 字段、方法、`_init` 构造器、单继承、方法覆写、动态分派、`super.method(...)`、`super._init(...)`、子类 `_init` |
| 静态成员与类常量 | 类内 `static var`、`static func`、`const`（类常量） |
| 枚举 | 顶层 `enum`，支持显式整数值 |
| 类型测试 | `is`、`is not`、`as`，目标为类或枚举 |
| 模块 | `from ... import ...`、别名、相对导入、多文件项目 |
| 字符串 | UTF-8 字面量与转义、按字符索引、拼接、`starts_with`、`ends_with`、`in` |
| 浮点数 | 十进制与科学记数法，正确舍入到 64 位；`print` 按最短往返格式输出 |
| 输出 | `print(...)` 支持 `int`/`float`/`bool`/`String`/`null`（含可空）与 `Array`/`Tuple`/`Dictionary`/`Set`（可嵌套） |
| 转换与数学 | `int(x)`、`float(x)`、`bool(x)`、`String(x)`；`abs(x)`、`min(a, b, ...)`、`max(a, b, ...)`；`assert(cond, msg?)` |
| 标准库 | 文件读写、命令行参数、UTF-8 编码、浮点位模式、字节拼接与校验和 |

各项的详细用法见左侧的[语言指南](/docs/language-overview/)。五组新特性的完整规则、边界与错误码见仓库中的 `docs/JADEER_LANGUAGE_BATCH1_CONTRACT.md`。

## 尚未支持的语言特性

以下功能目前**无法使用**。写出这些语法会产生诊断，程序不会编译。

| 特性 | 说明 |
|---|---|
| 泛型 | 没有泛型类、泛型函数或类型参数 |
| 接口与特质 | 没有 `interface`、`trait`、`implements`、`abstract` |
| 模式匹配 | 没有 `match`、`case` |
| 上下文管理 | 没有 `with` |
| 异步 | 没有 `async`、`await`、`Task`、`signal` |
| 高阶函数 | 没有 `Callable`、lambda、闭包，函数不能作为值传递 |
| 高级参数 | 没有默认参数、可变参数、`out` 参数，也不能用 `*` 展开实参 |
| 关键字实参 | 函数与内建都不接受关键字实参（`assert` 的关键字实参会被拒绝） |

## 使用上的限制

这些功能可以使用，但有一些需要留意的边界。

### 容器

| 限制 | 说明 |
|---|---|
| `Tuple` 不可修改 | 不能给元组元素赋值 |
| `Tuple` 下标必须是常量 | 不能用变量作下标 |
| `Tuple` 不能遍历 | `for` 不能用于元组 |
| `Tuple` 不能作键或元素 | 不能放进 `Dictionary` 的键或 `Set` |
| `Set` 没有下标 | 只能遍历或做成员测试 |
| `for` 的范围 | 只能遍历 `Array`、`Dictionary` 与 `Set`，不能遍历 `String` 与 `Tuple` |
| `const` 不能是容器 | `Array`、`Dictionary`、`Set` 只能声明为 `var`（元组内也不能含容器） |

### 可空类型

| 情况 | 说明 |
|---|---|
| 局部变量与参数 | `if v != null:`、`if v == null: return`、`elif`、`else`、`and`/`or`/`not (...)`、`while v != null:` 条件内，`v` 被收窄为非空类型，可用于运算、下标、成员访问与方法调用 |
| 何时失效 | 对 `v` 赋值或复合赋值后收窄复位；分支汇合时任一分支没有的事实会丢弃；循环退出后按声明类型 |
| 不能收窄的对象 | 字段（`obj.f`、`self.f`）、下标（`a[i]`）、`const` 局部、模块级变量 |
| 不支持的写法 | `is null` / `is not null` 不是合法语法；不做 `is T` 类型收窄；三元表达式 `a if cond else b` 不产生收窄 |
| 仍会报错 | 未收窄的可空值不能参与算术、取下标或调用方法；`== null`/`!= null` 以外的直接使用会被拒绝 |

### 类

| 限制 | 说明 |
|---|---|
| 单继承 | 一个类只能有一个父类 |
| 字段必须有初始值 | 不能只声明、稍后再赋值 |
| 不能遮蔽父类字段 | 子类字段不能与父类字段同名 |
| 子类 `_init` 与 `super._init` | 子类可以定义 `_init`；若祖先链有 `_init`，**必须**至少调用一次 `super._init(...)`（按语法出现次数，不按路径）；重复调用报 `DuplicateSuperInit` |
| `super` 的形态 | 只能是 `super.method(...)` / `super._init(...)` 调用；不能取属性、不能作为值、不能访问静态成员、不能在静态上下文使用 |
| 静态成员的边界 | 静态存储属于声明类（继承共享，不复制）；不能经实例/`self` 访问；静态方法不参与虚分派，签名兼容的同名静态方法覆写会被拒绝 |
| 类常量 | 初始化器须为编译期常量并只可引用此前声明的 const/字面量/枚举/不可变 Tuple；不能写；前向引用/环在语义分析被拒 |

### 输出、转换与内建

| 限制 | 说明 |
|---|---|
| `print` 不支持的实参 | enum、类实例、`Callable`、`Range`、`Task`、`any`（这些仍会被拒绝）；`Array`/`Tuple`/`Dictionary`/`Set` 与 `float` 已支持 |
| 转换的参数 | `int`/`float`/`bool`/`String` 各接受一个位置实参，见[标准库](/docs/stdlib/#转换函数) |
| `min` / `max` | 至少 2 个参数，且必须同为 `int` 或同为 `float`；不混合类型，也不接受容器 |
| 运行期失败 | 转换失败（`HostBadArg`）等 Host builtin 失败**不可**被 `except` 接住（退出码 1）；`assert(false)` 失败是可被 `except AssertionError` 捕获的 `AssertionError`；除零/越界/缺键等既有 VM 运行期故障仍不可捕获、不执行 finally（`jadeer run` 退出码 5，契约 D-01） |

### 异常处理（v1 边界）

| 限制 | 说明 |
|---|---|
| 没有裸 `except:` | 写 `except BaseException:` 捕获全部（`except Exception:` 只捕获 `Exception` 后代） |
| 用户异常类形状 | v1 仅支持 message-only 规范形状（可选 `_init(message: String) -> void` 恰好为 `super._init(message)` 一条语句）；额外字段、非 `_init` 方法、static/const、泛型等报 `UnsupportedExceptionClass`（oracle 支持，契约 D-03） |
| 运行期故障不可捕获 | 除零、越界、缺键、`range` step 0、空 pop、`std.fs`/转换等失败不是语言异常：不进入 handler、不执行 finally（契约 D-01） |
| 异常值操作 | `print(exception)`、异常值 `==`/`is`/`as` 不是 v1 承诺；异常值只有只读 `.message`（D-08） |
| cause / at 行 | cause 附着在异常值上（`raise X from C` 产生新 throwable 值；显式 `raise e` 保留 e 的 cause——oracle 会丢弃，D-05）；裸重抛的未捕获 `at` 行指向裸 `raise` 语句（D-06）；finally 体内发生过被捕获内层派发后的外层 `at` 行偏差见 errata E-06（非阻塞） |
| 无 traceback | 没有 traceback 对象、`__cause__`/`__context__` 属性或堆栈快照；cause 只能从未捕获显示块观察 |
| 未进入 v1 | `std.async.CancelledError`、`std.ai.ModelError` 等需 async/AI 的预定义异常不可表达（D-09） |

### 编译器

| 限制 | 说明 |
|---|---|
| 统一 `jadeer` 已提供退出码 | `jadeer build/check/run` 成功 0、编译失败 4、用法 2、环境/工具链/输入 3、运行期 1/5；不再需要靠 `JBC: wrote` 判断 |
| 直接经 `jadeer-vm` 运行 stage1 时编译失败仍退出 0 | 这是 VM 的既有行为；请使用统一 `jadeer`，或读取 `--diagnostics-json` 文档的 `ok` 字段 |
| 直接 `jadeer-vm ... stage1.jbc -- ...` 需在仓库根目录运行 | 编译器按相对路径加载 Unicode 标量表；统一 `jadeer` 会自动定位源码根，可在任意 cwd 运行 |
| 缺失返回值 | 已检查：非 `void` 函数所有可达路径必须 `return`，否则报 `MissingReturn`；`while true` 等不视为必然返回 |
| 未初始化局部 | 局部变量可以省略初始化器，但读取前必须确定赋值，否则报 `UnassignedLocal` |

### 统一 `jadeer` 命令与结构化诊断（native，schemaVersion 1）

| 限制 | 说明 |
|---|---|
| 子命令 | 只有 `build` / `run` / `check` 与 `--help` / `--version`；没有 `jadeer new`、`jadeer test`、watch、LSP |
| I/O 错误不是诊断 | 缺失入口/被导入模块、无效 UTF-8、写盘失败等按退出码 3 报告，不产生 schema 诊断文档 |
| 诊断 v1 边界 | v1 不产生 warning/note；`link` 与 `lower` 是保留 phase，没有已知的源码级合法触发点；emitter/link 字符串型错误不伪造文件位置 |
| 长路径 | Windows 上不支持超过 260 字符的路径（未启用长路径前缀） |
| 路径别名 | `entry` 与 `--sema-root` 应按同一拼写前缀给出；经符号链接或大小写不同的别名可能得到 `EntryOutsideSemaRoot`（合法诊断、退出 4） |
| 中断清理 | 正常退出路径保证清理临时文件；Ctrl+C/强制终止时的清理为 best-effort |
| 环境变量 | `JADEER_STAGE1` / `JADEER_VM` / `JADEER_SOURCE_ROOT` 可覆盖工具链定位；显式覆盖无效即退出 3，不回退默认 |

### 运行时

| 限制 | 说明 |
|---|---|
| 单线程 | 没有并发与真正的并行 |
| 没有网络 | 没有 socket、HTTP 等功能 |
| 异常捕获边界 | 语言异常与 `assert` 的 `AssertionError` 可被 `try/except` 捕获；既有 VM 运行期故障与 Host builtin 失败不走异常表（契约 D-01，见上“异常处理（v1 边界）”） |
| 主要支持 Windows | 其他平台未经系统验证 |

## 接下来的方向

下面是按优先级排列的开发计划（2026-12-22 更新：已交付的批次 1 项已移出）。

### 近期：让语言更好用

| 方向 | 内容 |
|---|---|
| 标准库 | 目录操作、时间、环境变量 |
| 异常处理后续 | 异常处理 v1 已交付（2026-12-22）；后续可补：完整 oracle 用户异常类形状（额外字段/方法/泛型，D-03）、运行期故障可捕获化（D-01）、cause 附着点的 payload 级语义（D-05） |
| 编译器反馈 | 统一退出码与结构化诊断 v1 已交付；后续补充 warning/note 生产、更丰富的修复提示 |
| 可空类型 | 类型测试收窄（`is T`）、可空 `Callable`、更细粒度的字段分析（批次 1 已交付流敏感收窄） |
| 性能 | 自举编译已由 419 s 降到约 19 s；模块级 lex/parse 并行、增量缓存是下一步可选方向 |

### 中期：让项目更容易组织

| 方向 | 内容 |
|---|---|
| 命令行工具 | 统一 `build` / `run` / `check` 已交付（native `jadeer 1.0.0`）；`new` / `test` 不在 v1 范围 |
| 自动化测试 | 持续集成（本地 ctest、CLI 脚本与固定点脚本已就绪），自动运行全部回归用例 |
| 更多平台 | Linux 与 macOS |
| 编辑器体验 | LSP、debugger（目前只有临时 VS Code 工具包） |

### 远期：更强大的抽象能力

| 方向 | 内容 |
|---|---|
| 泛型 | 泛型类与泛型函数 |
| 接口与特质 | `interface`、`trait`、`implements` |
| 高阶函数 | `Callable`、闭包、lambda |
| 模式匹配 | `match` / `case` |
| 异步 | `async`、`await`、`signal` |

## 如何参与

如果你发现了问题，或者想帮忙实现上面某项功能：

1. **报告问题**：在仓库中提交 issue，附上能复现问题的最小代码。
2. **修改编译器**：编译器的源码在 `compiler/src`，结构见[编译器内部](/docs/runtime/)。
3. **添加回归用例**：新的语言特性应该附带 `compiler/fixtures/` 中的正例与反例。
4. **验证固定点**：修改编译器后，确认它仍能编译自己，见[自举编译器](/docs/selfhost-compiler/#亲自验证固定点)。
