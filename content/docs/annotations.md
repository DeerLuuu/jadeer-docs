---
title: 注解与工具元数据
description: 使用文档注释、@export 与 @tool，并准确理解 prompt 与尚未实现的完整 AI 运行时。
section: 语言指南
order: 10
updated: 2026-12-21
---

Stage 8C-min 保留了少量与工具生态相关的编译期能力：文档注释、`@export`、`@tool`、以及 `prompt` 模板求值。它们为未来的序列化与模型工具调用打基础，但**不等于完整的 AI 运行时**。

:::note 实现路径 · 2026-12-21
本页语义由 Rust 参考实现支持；当前自举编译器尚未覆盖注解/工具元数据与 `prompt`。VS Code 工具包 0.9.0 已加入 `@export`/`@tool` 的补全与 Hover 提示、`toolfunc`/`exportfield` Snippets，但完整 AI 运行时仍未实现。
:::

## 文档注释

紧邻声明之前的连续 `##` 行构成文档注释。它支持 `@param` 与 `@return` 标签，并在语义阶段检查标签与函数签名是否一致。

```jadeer
## Adds two values.
## @param a: first value
## @param b: second value
## @return: sum of both
@tool
func add(a: int, b: int) -> int:
    return a + b
```

- `@param 名称: 描述` 必须对应真实参数名；名称不匹配会产生 `DocParamMismatch`。
- `@return: 描述` 描述返回值。
- 文档注释可以附着在模块函数、方法、trait 方法等声明上；接口成员与显式实现上的 `@tool` 会被拒绝。

## @export：标记可序列化字段

`@export` 只能标注**实例字段**，不能带参数，同一个字段只能使用一种注解。字段必须有初始化器（可空字段也要写 `= null`），类型必须落在当前契约认可的可序列化数据类别中。

```jadeer
class Player:
    @export
    var hp: int = 100

    @export
    var name: String? = null

    var hidden: int = 0
```

当前 `@export` 只产生 `is_export` 元数据与校验，**不改变普通字段的读写行为**。基于它的场景/对象序列化运行时尚不存在；不要以为加上 `@export` 就能自动保存到磁盘。

## @tool：把函数签名映射为 JSON Schema

`@tool` 可用于模块级函数、静态/实例方法、以及 trait 方法（随成员复制；若被类自身同名成员遮蔽则不采用）。被标注的函数会生成工具 schema 元数据，供未来模型工具调用层使用。

允许出现在工具签名中的类型与 JSON Schema 的映射：

| Jadeer 类型 | JSON Schema |
|---|---|
| `int` | `integer` |
| `float` | `number` |
| `bool` | `boolean` |
| `String` | `string` |
| 枚举 | `integer` + `enum`（按底层值） |
| `T?` | `anyOf(T, null)` |
| `Array[T]` | `array` + `items` |
| `Tuple[T1, ..., Tn]` | `array`，带前缀项与长度约束 |
| `Dictionary[String, V]` | `object` + `additionalProperties` |
| `void` / `null` 返回 | `null` |

工具签名**不能**包含 `*args`、`**kwargs`、`any`、`out` 或类型参数；用户类、`Set`、`Range`、`Callable`、`Task` 等类型也不能直接映射，会报 `InvalidToolSignature`。schema 的描述来自文档注释摘要、`@param` 与 `@return`，必填项是没有默认值的参数。函数名作为顶层 schema 名称。

:::warning @tool 不执行工具
`@tool` 只做签名校验并生成元数据，不改变普通调用语义。当前没有 LLM 调用工具的执行循环、参数校验执行器、宿主模型 provider 或离线 fake provider。
:::

## 注解的组合与诊断

同一个字段不能同时使用 `@export`、`@tool` 等冲突注解；目标不合法、参数不合法或未知注解都会在语义阶段报错。常见诊断：

| 诊断码 | 含义 |
|---|---|
| `UnknownAnnotation` | 注解除 `@export`/`@tool`（以及被后置拒绝的 `@model`）外不可识别 |
| `InvalidAnnotationTarget` | 注解目标不符合规则（例如 `@export` 用在非字段上） |
| `AnnotationConflict` | 同一目标上出现冲突注解 |
| `InvalidAnnotationArgument` | 注解参数数量或形态不符合要求 |
| `DocParamMismatch` | 文档注释的 `@param` 与函数签名不一致 |
| `InvalidToolSignature` | `@tool` 函数包含不可映射或禁用的签名形态 |
| `InvalidPromptTemplate` | `prompt` 参数不是字符串字面量或模板语法错误 |
| `InvalidPromptExpression` | 模板插值表达式非法，或类型为 `void`/`Task` |

## prompt：模板求值，不是 AI 调用

`prompt("...")` 已在解释器中实现模板求值：它要求单个字符串**字面量**，在 `{expr}` 处按当前作用域计算表达式，并按 `print` 单值格式规则转换为字符串。`{{` 与 `}}` 输出字面量花括号。详见[标准库 · prompt](/docs/stdlib/)。

```jadeer
func main() -> void:
    var name: String = "Jadeer"
    var score: int = 42
    print(prompt("name={name}, score={score}"))
```

它不会发送请求、加载模型或执行工具。

## 被明确后置的完整 AI 运行时

以下内容在 8C-min 中**不可用**，会被语义分析干净地拒绝：

| 写法 | 当前结果 |
|---|---|
| `@model(...)` | `UnsupportedSemanticFeature(Annotation)` |
| `LLM` 类型名 | `UnknownType` |
| 裸 `ModelError` / `Agent` | `UndefinedName` |
| `from std.ai import ...` | `UnresolvedImportName` |
| `std.ai.*` | `StdNamespace` |

不存在 `LLM.prompt`、`Agent.run`、工具调用循环、`ModelProvider`、宿主模型接入或离线 fake provider。完整 AI 能力排在自举之后；`examples/hello.jde` 中相关写法只是远期愿景。相关决策见[路线图与限制](/docs/roadmap/)。
