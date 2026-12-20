import { site } from "../site.config.mjs";
import { icon } from "./icons.mjs";
import { escapeHtml } from "./highlight.mjs";
import { renderCodeBlock } from "./markdown.mjs";
import { renderDocument } from "./layout.mjs";

const features = [
  {
    icon: "layers",
    title: "Jadeer 编译 Jadeer：三级镜像一致",
    text: "用 Jadeer 自己编写的 Lexer、Parser、Sema、HIR、链接器与 emitter 已能编译自身；stage1 == stage2 == stage3，均为 585,048 字节且 SHA-256 相同。",
    href: "/docs/selfhost-compiler/",
    link: "查看自举固定点"
  },
  {
    icon: "cpu",
    title: "纯 native VM 与 GC，没有 Rust 实现",
    text: "公开仓库只包含 Jadeer 自写编译器、C11 运行时与固定点种子。编译、重新生成镜像与运行程序全程只要 jadeer-vm，不需要 Cargo 或 Rust CLI。",
    href: "/docs/native-runtime/",
    link: "深入原生运行时"
  },
  {
    icon: "braces",
    title: "跨模块 HIR、项目整图与 .jbc v2",
    text: "项目模式按 import 图加载并链接整张图，输出单个带 FNV-1a 64 校验和的 v2 镜像；26 项 Host Builtins 由 native VM 默认注入。",
    href: "/docs/selfhost-compiler/",
    link: "了解项目级发射"
  },
  {
    icon: "terminal",
    title: "当前可运行的语言子集",
    text: "类、单继承、枚举、String/Array 基础操作、UTF-8/float 与 std.fs/std.bytes 等模块已经可用；泛型、异常、async、Dictionary 等明确尚未实现。",
    href: "/docs/language-overview/",
    link: "查看真实能力边界"
  },
  {
    icon: "shield-check",
    title: "显式类型与清晰的对象模型",
    text: "变量与返回类型必须写明，字段带初始值，_init 负责构造，单继承与覆写动态分派语义清晰。可空类型有基础支持，完整收窄仍在路线中。",
    href: "/docs/classes/",
    link: "类、对象与继承"
  },
  {
    icon: "package",
    title: "从一个种子开始，不装 Rust",
    text: "仓库自带 stage1.jbc；jadeer-vm 运行它即可编译用户程序、编译自身并生成下一代镜像。固定点与三级种子就是可复现的发布方式。",
    href: "/docs/getting-started/",
    link: "开始使用纯 native 链路"
  }
];

const stats = [
  { value: "585,048 B", label: "三级镜像完全相同", note: "stage1/2/3 等长 · SHA-256 相同", icon: "layers" },
  { value: "0", label: "运行所需 Rust 依赖", note: "纯 native VM + stage1 种子 · 无需 Cargo", icon: "check" },
  { value: "26", label: "项 Host Builtins", note: "RN-J 核心表 · 34 slots · .jbc v2", icon: "terminal" },
  { value: "17 / 17", label: "原生 ctest 通过", note: "65/65 独立套件 · 18/18 自举正例", icon: "cpu" }
];

const portalCards = [
  {
    icon: "book-open",
    meta: "语言指南 · 当前公开子集",
    title: "只读今天真正可运行的部分",
    text: "类型、函数、类、Array/String 与标准库的当前实际行为；泛型、异常、async、Dictionary/Set/Tuple 等边界已明确标注为未实现。",
    href: "/docs/language-overview/",
    link: "打开语言指南"
  },
  {
    icon: "cpu",
    meta: "工程与参考 · 原生工具链",
    title: "看见语言背后的引擎",
    text: "理解 C11 原生 VM、GC、26 项 Host Builtins、jadeer-vm / jadeer-jbc 与 .jbc v2。公开仓库没有 Rust 实现或 Rust 后端。",
    href: "/docs/native-runtime/",
    link: "探索原生运行时"
  },
  {
    icon: "route",
    meta: "工程与参考 · 持续同步",
    title: "知道今天能做什么",
    text: "查看纯 native 自举固定点、跨模块链接、原生验证基线，以及下一阶段语言可用性收口的优先级与明确未实现的能力。",
    href: "/docs/roadmap/",
    link: "查看路线图"
  }
];

const milestones = [
  {
    stage: "自举阶段 1",
    title: "类、继承、枚举与字节 API",
    text: "Jadeer 自写前端发射 .jbc v2：普通类与 _init/C.new、单继承与覆写分派、顶层 enum、String 内建及 fs 字节读写。",
    state: "done",
    tag: "已完成"
  },
  {
    stage: "自举阶段 2",
    title: "操作符、UTF-8、float 与标准模块",
    text: "短路、is/as、String/Array 基础操作、动态 print、正确舍入的 float、UTF-8 标量、range(a,b)，以及 std.fs/std.env/std.text/std.num 映射。",
    state: "done",
    tag: "已完成"
  },
  {
    stage: "自举阶段 3",
    title: "跨模块 HIR、链接与整图发射",
    text: "HirProject/ProjectLinker 完成跨模块 lower 与重定位，项目模式一次编译 import 图并写出单个 .jbc；std.bytes 与 nullable 类成员 lowering 同步落地。",
    state: "done",
    tag: "已交付"
  },
  {
    stage: "固定点 · 2026-12-21",
    title: "纯 native VM 上的三级自举闭环",
    text: "jadeer-vm 运行 stage1/stage2 连续编译 compiler/src，stage1 == stage2 == stage3（585,048 B）。配套 C11 runtime-native 的 GC、VM、26 项 Host Builtins 与 .jbc v2 工具链，无 Rust 实现。",
    state: "done",
    tag: "已达成"
  }
];

export function renderHomePage({ samples }) {
  const greeterCode = (samples.greeter || "").replace(/\r\n/g, "\n").trimEnd();
  const inheritCode = (samples.inherit || "").replace(/\r\n/g, "\n").trimEnd();
  const bytesCode = (samples.bytes || "").replace(/\r\n/g, "\n").trimEnd();

  const featureCards = features
    .map(
      (item, index) =>
        '<article class="feature-card">' +
        `<div class="feature-card__top"><span class="feature-card__icon">${icon(item.icon, { size: 22 })}</span><span class="feature-card__num">${String(index + 1).padStart(2, "0")}</span></div>` +
        `<h3>${escapeHtml(item.title)}</h3>` +
        `<p>${escapeHtml(item.text)}</p>` +
        `<a class="text-link" href="${item.href}">${escapeHtml(item.link)}${icon("arrow-right", { size: 15 })}</a>` +
        "</article>"
    )
    .join("");

  const statCards = stats
    .map(
      (item) =>
        '<div class="metric">' +
        `<span class="metric__icon">${icon(item.icon, { size: 17 })}</span>` +
        `<div><strong class="metric__value">${escapeHtml(item.value)}</strong><span class="metric__label">${escapeHtml(item.label)}</span><small>${escapeHtml(item.note)}</small></div>` +
        "</div>"
    )
    .join("");

  const portalSideCards = portalCards
    .map(
      (item) =>
        '<a class="portal-card" href="' + item.href + '">' +
        `<div class="portal-card__top"><span class="portal-card__icon">${icon(item.icon, { size: 22 })}</span>${icon("arrow-up-right", { size: 19, className: "portal-card__arrow" })}</div>` +
        `<span class="portal-card__meta">${escapeHtml(item.meta)}</span>` +
        `<h3>${escapeHtml(item.title)}</h3>` +
        `<p>${escapeHtml(item.text)}</p>` +
        `<span class="portal-card__link">${escapeHtml(item.link)}${icon("arrow-right", { size: 15 })}</span>` +
        "</a>"
    )
    .join("");

  const timeline = milestones
    .map(
      (item, index) =>
        `<li class="milestone milestone--${item.state}">` +
        '<div class="milestone__rail"><span class="milestone__dot">' +
        (item.state === "done" ? icon("check", { size: 14, strokeWidth: 2.4 }) : String(index + 1)) +
        "</span></div>" +
        `<span class="milestone__stage">${escapeHtml(item.stage)}</span>` +
        `<span class="milestone__tag">${escapeHtml(item.tag)}</span>` +
        `<h3>${escapeHtml(item.title)}</h3>` +
        `<p>${escapeHtml(item.text)}</p>` +
        "</li>"
    )
    .join("");

  const samplePanel = (key, title, info, code, output) =>
    `<div class="sample-panel" id="sample-panel-${key}" role="tabpanel" aria-labelledby="sample-tab-${key}" data-sample-panel="${key}"${key === "greeter" ? "" : " hidden"}>` +
    renderCodeBlock(code, `jadeer title="${title}"`) +
    '<div class="sample-output">' +
    '<div class="sample-output__head"><span><i></i> 实际运行输出</span><span>jadeer-vm</span></div>' +
    `<pre><code>${escapeHtml(output)}</code></pre>` +
    "</div>" +
    "</div>";

  const main = [
    '<main id="main-content">',
    '<section class="hero" aria-labelledby="hero-title">',
    '<div class="hero__backdrop" aria-hidden="true">',
    '<div class="hero__glow hero__glow--one"></div>',
    '<div class="hero__glow hero__glow--two"></div>',
    '<svg class="hero__lines" viewBox="0 0 1440 860" preserveAspectRatio="xMidYMid slice">',
    '<g fill="none" stroke="currentColor" stroke-width="1">',
    '<path d="M-80 690C170 520 280 690 480 532s330-128 496-26 226 143 440 10"/>',
    '<path d="M-40 760C200 600 320 760 520 610s330-170 520-76 262 180 470 70"/>',
    '<path d="M0 830C240 690 380 840 590 690s310-190 520-100 242 190 430 96"/>',
    '<path d="M-80 620C150 440 270 610 460 462s350-102 520 12 252 122 560-60"/>',
    '<path d="M-100 550C110 370 260 530 450 390s360-70 560 42 238 92 540-110"/>',
    "</g>",
    "</svg>",
    '<div class="hero__gem hero__gem--one"></div>',
    '<div class="hero__gem hero__gem--two"></div>',
    "</div>",
    '<div class="container hero__inner">',
    '<div class="hero__copy">',
    `<a class="release-pill" href="/docs/selfhost-compiler/"><span class="release-pill__dot"></span>自举固定点已达成 · 纯 native VM · 无 Rust 依赖<span class="release-pill__arrow">${icon("arrow-right", { size: 14 })}</span></a>`,
    '<h1 id="hero-title"><span>让每一行代码，</span><em>稳如玉石。</em></h1>',
    '<p class="hero__lead">Jadeer 是一门用自己编写编译器的本地语言：源码编译为 .jbc v2，由 C11 原生 VM 与 GC 执行；<strong>stage1 == stage2 == stage3</strong> 的纯 native 自举固定点已经达成，全程不需要 Rust。</p>',
    '<div class="hero__actions">',
    `<a class="btn btn--primary" href="/docs/getting-started/">开始使用${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--ghost" href="/docs/language-overview/">${icon("book-open", { size: 17 })}查看真实能力边界</a>`,
    "</div>",
    '<ul class="hero__points" aria-label="语言特性">',
    `<li>${icon("check", { size: 14 })}强类型</li>`,
    `<li>${icon("check", { size: 14 })}默认非空</li>`,
    `<li>${icon("check", { size: 14 })}自写编译器</li>`,
    `<li>${icon("check", { size: 14 })}纯 native GC 与 VM</li>`,
    "</ul>",
    "</div>",
    '<div class="hero__visual" aria-label="Jadeer 代码与运行输出示例">',
    '<div class="hero__ring" aria-hidden="true"></div>',
    '<div class="hero__editor">',
    renderCodeBlock(greeterCode, 'jadeer title="greeter.jde"'),
    '<div class="hero__terminal">',
    '<div class="hero__terminal-head"><span><i></i> 运行输出</span><span class="hero__terminal-status">自举编译 + native VM</span></div>',
    '<pre><code><span class="term-prompt">$</span> jadeer-vm greeter.jbc\n<span class="term-out">Hello, Jadeer</span></code></pre>',
    "</div>",
    "</div>",
    `<div class="hero-float hero-float--safe"><span class="hero-float__icon">${icon("layers", { size: 18 })}</span><span><small>selfhost fixed point</small><strong>stage1 == stage2 == stage3</strong></span></div>`,
    `<div class="hero-float hero-float--runtime"><span class="hero-float__icon">${icon("cpu", { size: 18 })}</span><span><small>pure native runtime</small><strong>GC · VM · 26 builtins</strong></span></div>`,
    "</div>",
    "</div>",
    "</section>",

    '<section class="metrics" aria-label="项目当前质量基线">',
    '<div class="container"><div class="metrics__card">' + statCards + "</div>",
    '<p class="metrics__caption">数据来自 2026-12-21 项目总结与 native / 自举验证记录。公开仓库没有 Rust 实现；语言能力边界以语言概览与路线图为准。</p></div>',
    "</section>",

    '<section class="section features" id="language">',
    '<div class="container">',
    '<div class="section-head section-head--split">',
    '<div><span class="eyebrow"><i></i>PURE NATIVE + FIXED POINT</span><h2>纯 native 执行，<br>自举到固定点。</h2></div>',
    '<p>公开仓库不是另一个 Rust 项目：它只有 Jadeer 自写编译器、C11 原生运行时与固定点种子。先如实看清当前子集，再一步步补齐语言可用性。</p>',
    "</div>",
    `<div class="feature-grid">${featureCards}</div>`,
    "</div>",
    "</section>",

    '<section class="showcase" id="in-practice" aria-labelledby="showcase-title">',
    '<div class="showcase__glow" aria-hidden="true"></div>',
    '<div class="container showcase__grid">',
    '<div class="showcase__copy">',
    `<span class="eyebrow eyebrow--light"><i></i>IN PRACTICE</span>`,
    '<h2 id="showcase-title">真实可运行的<br>当前子集。</h2>',
    '<p>下面只展示这个公开版本真正能编译、能在 native VM 上运行的程序：类与对象、单继承动态分派、std.bytes 字节标准库。</p>',
    '<div class="sample-tabs" role="tablist" aria-label="语言示例">',
    `<button class="sample-tab is-active" id="sample-tab-greeter" type="button" role="tab" aria-selected="true" aria-controls="sample-panel-greeter" data-sample-tab="greeter"><span>01</span>类与对象</button>`,
    `<button class="sample-tab" id="sample-tab-inherit" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-inherit" tabindex="-1" data-sample-tab="inherit"><span>02</span>单继承</button>`,
    `<button class="sample-tab" id="sample-tab-bytes" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-bytes" tabindex="-1" data-sample-tab="bytes"><span>03</span>std.bytes</button>`,
    "</div>",
    '<p class="showcase__note">' + icon("check", { size: 15 }) + "示例均在纯 native 自举链路中编译并由 jadeer-vm 执行，无需 Rust。</p>",
    "</div>",
    '<div class="showcase__stage">',
    samplePanel("greeter", "greeter.jde", "greeter", greeterCode, "Hello, Jadeer"),
    samplePanel("inherit", "inherit.jde", "inherit", inheritCode, "dog dog 4 1"),
    samplePanel("bytes", "bytes.jde", "bytes", bytesCode, "3 18027876433081418475"),
    "</div>",
    "</div>",
    "</section>",

    '<section class="section portal" id="docs">',
    '<div class="container">',
    '<div class="section-head section-head--center"><span class="eyebrow"><i></i>DOCUMENTATION</span><h2>从你想解决的问题开始。</h2><p>从五分钟跑通第一个程序，到读懂字节码格式。文档按学习路径与工程深度重新组织。</p></div>',
    '<div class="portal-grid">',
    '<a class="portal-card portal-card--feature" href="/docs/getting-started/">',
    `<div class="portal-card__top"><span class="portal-card__icon">${icon("rocket", { size: 24 })}</span><span class="portal-card__badge">入门 · 约 5 分钟</span></div>`,
    '<h3>从零构建，<br>运行第一段 Jadeer。</h3>',
    '<p>准备 Visual Studio 2022 与 CMake，构建 native VM，然后用仓库自带的 stage1 种子编译第一个程序。不需要 Rust。</p>',
    '<ol class="portal-steps"><li><span>01</span>构建 native 工具</li><li><span>02</span>编写 hello.jde</li><li><span>03</span>jadeer-vm 编译并运行</li></ol>',
    `<span class="portal-card__link">进入快速开始${icon("arrow-right", { size: 16 })}</span>`,
    "</a>",
    portalSideCards,
    "</div>",
    "</div>",
    "</section>",

    '<section class="section roadmap-preview" id="roadmap">',
    '<div class="container">',
    '<div class="section-head section-head--split"><div><span class="eyebrow"><i></i>PROJECT PULSE</span><h2>纯 native 自举固定点，已经达成。</h2></div><p>jadeer-vm 运行自举种子连续编译自身，三代镜像逐字节一致；没有 Rust 实现参与。接下来从“能自举”走向“能写真实的小项目”：优先容器、基础标准库、错误反馈与更简单的 CLI。</p></div>',
    `<ol class="timeline">${timeline}</ol>`,
    '<div class="roadmap-note">',
    `<span class="roadmap-note__icon">${icon("info", { size: 19 })}</span>`,
    '<p><strong>当前定位：已达成自举固定点的纯 native 最小语言原型。</strong> 不需要 Rust；自举编译器当前覆盖固定子集，泛型、interface/trait、异常、async、Dictionary/Set/Tuple 等尚未实现，路线图与能力边界都如实列出。</p>',
    `<a class="text-link" href="/docs/roadmap/">查看完整路线图与限制${icon("arrow-right", { size: 15 })}</a>`,
    "</div>",
    "</div>",
    "</section>",

    '<section class="cta">',
    '<div class="container">',
    '<div class="cta__inner">',
    '<div class="cta__copy"><span class="eyebrow eyebrow--light"><i></i>GET STARTED</span><h2>准备好写下<br>第一行 Jadeer 了吗？</h2><p>从 Hello, Jadeer 到一个 UTF-8 校验和示例，只需要 native VM 与仓库自带的 stage1 种子。</p></div>',
    '<div class="cta__actions">',
    `<a class="btn btn--light" href="/docs/getting-started/">开始阅读快速开始${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--outline-light" href="/docs/tutorial-checksum/">直接看完整示例</a>`,
    '<span class="cta__meta">' + icon("clock", { size: 15 }) + "预计阅读时间 5 分钟 · 无需 Rust 工具链</span>",
    "</div>",
    '<div class="cta__art" aria-hidden="true"><span class="cta__gem cta__gem--a"></span><span class="cta__gem cta__gem--b"></span><span class="cta__gem cta__gem--c"></span></div>',
    "</div>",
    "</div>",
    "</section>",
    "</main>"
  ].join("\n");

  return renderDocument({
    title: `${site.name} 官方文档 — ${site.tagline}`,
    description: site.description,
    activeKey: "home",
    home: true,
    docs: false,
    bodyClass: "home",
    main
  });
}
