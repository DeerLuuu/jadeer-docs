---
title: 完整示例：UTF-8 校验和
navTitle: 完整示例：UTF-8 校验和
description: 用当前公开 Jadeer 子集把 String 编为 UTF-8、复制到新数组并计算 FNV-1a 64，再用 native VM 编译运行。
section: 入门
order: 3
navKey: docs
updated: 2026-12-21
---

这个完整示例只使用公开仓库当前支持的语言能力：`std.text.utf8_bytes`、`std.bytes.fnv1a64`、`Array[int]`、`append`、`while` 与 `print`。它不需要 Rust、Cargo 或任何未实现的语言特性。

## 程序

```jadeer title="tutorial-checksum/main.jde"
from std.bytes import fnv1a64
from std.text import utf8_bytes

func main() -> void:
    var data: Array[int] = utf8_bytes("Jadeer")
    print("bytes:", len(data))
    print("fnv1a64:", fnv1a64(data))
    var copy: Array[int] = []
    var i: int = 0
    while i < len(data):
        copy.append(data[i])
        i = i + 1
    print("copy same:", fnv1a64(copy) == fnv1a64(data))
```

这段程序演示：

- `utf8_bytes("Jadeer")` 把 String 精确编码为 6 个 UTF-8 字节；`len(data)` 得到字节数。
- `fnv1a64(data)` 返回标准 FNV-1a 64-bit 无符号校验和，作为非负 `int`。
- 用 `while` 与 `append` 复制字节到新数组；新数组与原数组得到相同校验和，验证 `concat`/FNV 相关 API 的纯函数行为。

## 编译并运行（纯 native）

在公开的 Jadeer 仓库根目录，先按[快速开始](/docs/getting-started/)构建好 `jadeer-vm` 与 `jadeer-jbc`，然后：

```powershell
.\build\Release\jadeer-vm.exe .\build\selfhost\stage1.jbc --entry main --max-steps unlimited --max-depth unlimited --max-stack-slots unlimited -- .\tutorial-checksum\main.jde --emit-jbc .\tutorial-checksum.jbc
.\build\Release\jadeer-jbc.exe validate .\tutorial-checksum.jbc
.\build\Release\jadeer-vm.exe .\tutorial-checksum.jbc
```

输出应为：

```text
bytes: 6
fnv1a64: 13532235369393708708
copy same: true
```

若没有看到 `JBC: wrote`，说明自举编译器阶段有诊断；当前编译器的失败退出码仍可能为 0，请按[工具与诊断](/docs/cli-diagnostics/)检查输出与 `.jbc` 是否生成。

## 它没有使用什么

本示例没有通过 Rust CLI 或 `jadeer check/run` 执行，也没有使用 Dictionary、`String.split/trim`、lambda、`try/except`、`match`、async 或任何未实现特性。公开仓库没有 Rust 参考实现；所有步骤都在自举编译器（由 native VM 执行）与 C11 原生运行时上完成。

继续阅读[标准库](/docs/stdlib/)或[自举编译器](/docs/selfhost-compiler/)。
