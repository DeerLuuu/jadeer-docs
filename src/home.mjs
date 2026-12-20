import { site } from "../site.config.mjs";
import { icon } from "./icons.mjs";
import { escapeHtml } from "./highlight.mjs";
import { renderCodeBlock } from "./markdown.mjs";
import { renderDocument } from "./layout.mjs";

const features = [
  {
    icon: "shield-check",
    title: "默认非空，错误更早暴露",
    text: "用 T? 显式表达缺失，流敏感分析会在判空之后自动收窄。把空值问题留在编译期，而不是留到线上。",
    href: "/docs/functions-null-safety/",
    link: "可空安全与确定赋值"
  },
  {
    icon: "layers",
    title: "泛型、trait 与 interface 同台",
    text: "显式类型实参的泛型函数与泛型类、成员复制式 trait、真正作为类型的 interface，为领域模型提供清晰边界。",
    href: "/docs/generics-traits-interfaces/",
    link: "组合你的类型系统"
  },
  {
    icon: "braces",
    title: "穷尽、可读的模式匹配",
    text: "字面量、枚举、序列、映射与类模式统一表达，配合守卫和穷尽性检查，让每一种情况都不会漏掉。",
    href: "/docs/exceptions-patterns/",
    link: "了解 match 与 with"
  },
  {
    icon: "zap",
    title: "协作式异步，不引入线程",
    text: "函数体里出现 await 就自动成为协程。Task[T]、signal 与单线程 FIFO 调度，让事件逻辑保持可预测。",
    href: "/docs/async-signals/",
    link: "阅读异步与信号"
  },
  {
    icon: "package",
    title: "显式类型与清晰对象模型",
    text: "变量必须写类型，_init 负责构造，单继承与虚分派语义明确。你可以先从简单的脚本和 CLI 开始。",
    href: "/docs/classes/",
    link: "类、对象与继承"
  },
  {
    icon: "cpu",
    title: "从解释器到原生 VM，再到固定点",
    text: "Rust 前端与解释器提供语义参照与冷启动；Jadeer 自写前端完成跨模块链接和项目级发射，stage1 == stage2 == stage3 固定点已经达成。",
    href: "/docs/native-runtime/",
    link: "深入原生运行时"
  }
];

const stats = [
  { value: "2,987", label: "Rust 测试通过", note: "183 个 test binaries · 0 failed", icon: "check" },
  { value: "585,048 B", label: "三级镜像完全相同", note: "stage1/2/3 等长 · SHA-256 相同", icon: "layers" },
  { value: "26", label: "项 Host Builtins", note: "RN-J 核心表 · 34 slots · .jbc v2", icon: "terminal" },
  { value: "18 / 18", label: "自举正例 fixtures", note: "8/8 负例拒绝 · 固定点 TRUE", icon: "cpu" }
];

const portalCards = [
  {
    icon: "book-open",
    meta: "语言指南 · 10 篇专题",
    title: "系统掌握 Jadeer 的表达力",
    text: "从类型与容器出发，一路读到泛型、模式匹配、异常、异步、信号和标准库。每一节都配有可验证的示例。",
    href: "/docs/language-overview/",
    link: "打开语言指南"
  },
  {
    icon: "cpu",
    meta: "工程与参考 · 原生工具链",
    title: "看见语言背后的引擎",
    text: "理解 C11 原生 VM、GC、Host Builtins、jadeer-vm / jadeer-jbc 工具链与 .jbc v2，以及它与 Rust 参考实现的分工。",
    href: "/docs/native-runtime/",
    link: "探索原生运行时"
  },
  {
    icon: "route",
    meta: "工程与参考 · 持续同步",
    title: "知道今天能做什么",
    text: "查看自举固定点、跨模块链接、26 项 Host Builtins 与最新质量基线，以及下一阶段语言可用性收口的优先级。",
    href: "/docs/roadmap/",
    link: "查看路线图"
  }
];

const milestones = [
  {
    stage: "01 — 06C",
    title: "语言与解释器基座",
    text: "静态前端、对象模型与容器、可空性、异常、模式匹配、with 与 CLI，形成完整可运行的闭环。",
    state: "done",
    tag: "已完成"
  },
  {
    stage: "07A — 08C-min",
    title: "抽象与事件驱动能力",
    text: "泛型、abstract / trait / interface、Callable、协作式异步、signal，以及 prompt、@export 与 @tool。",
    state: "done",
    tag: "已完成"
  },
  {
    stage: "RN-A — RN-J · A1/A2",
    title: "C11 原生 VM 与工具链",
    text: "GC、VM、异常与协程之上，新增 26 项 Host Builtins、.jbc v2 与 jadeer-vm / jadeer-jbc；原生 ctest 17/17、独立验证 65/65。",
    state: "done",
    tag: "已交付"
  },
  {
    stage: "自举固定点 · 2026-12-21",
    title: "Jadeer 编译 Jadeer：三级镜像一致",
    text: "跨模块 HIR、项目级链接与整图发射完成。stage1、stage2、stage3 均为 585,048 字节且 SHA-256 相同；下一阶段聚焦容器、基础标准库与错误反馈。",
    state: "done",
    tag: "已达成"
  }
];

export function renderHomePage({ samples }) {
  const greeterCode = (samples.greeter || "").replace(/\r\n/g, "\n").trimEnd();
  const nullableCode = (samples.nullable || "").replace(/\r\n/g, "\n").trimEnd();
  const matchCode = (samples.match || "").replace(/\r\n/g, "\n").trimEnd();
  const asyncCode = (samples.async || "").replace(/\r\n/g, "\n").trimEnd();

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
    `<div class="sample-panel" id="sample-panel-${key}" role="tabpanel" aria-labelledby="sample-tab-${key}" data-sample-panel="${key}"${key === "nullable" ? "" : " hidden"}>` +
    renderCodeBlock(code, `jadeer title="${title}"`) +
    '<div class="sample-output">' +
    '<div class="sample-output__head"><span><i></i> 实际运行输出</span><span>jadeer run</span></div>' +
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
    `<a class="release-pill" href="/docs/selfhost-compiler/"><span class="release-pill__dot"></span>自举固定点已达成 · stage1 == stage2 == stage3<span class="release-pill__arrow">${icon("arrow-right", { size: 14 })}</span></a>`,
    '<h1 id="hero-title"><span>让每一行代码，</span><em>稳如玉石。</em></h1>',
    '<p class="hero__lead">Jadeer 是一名为本地软件而生的现代编程语言。静态类型、可空安全、模式匹配与协作式异步，被放进一套清晰而克制的语法里。</p>',
    '<div class="hero__actions">',
    `<a class="btn btn--primary" href="/docs/getting-started/">开始使用${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--ghost" href="/docs/language-overview/">${icon("book-open", { size: 17 })}浏览语言指南</a>`,
    "</div>",
    '<ul class="hero__points" aria-label="语言特性">',
    `<li>${icon("check", { size: 14 })}强类型</li>`,
    `<li>${icon("check", { size: 14 })}默认非空</li>`,
    `<li>${icon("check", { size: 14 })}协作式异步</li>`,
    `<li>${icon("check", { size: 14 })}原生 GC 与 VM</li>`,
    "</ul>",
    "</div>",
    '<div class="hero__visual" aria-label="Jadeer 代码与运行输出示例">',
    '<div class="hero__ring" aria-hidden="true"></div>',
    '<div class="hero__editor">',
    renderCodeBlock(greeterCode, 'jadeer title="greeter.jde"'),
    '<div class="hero__terminal">',
    '<div class="hero__terminal-head"><span><i></i> 运行输出</span><span class="hero__terminal-status">编译检查通过</span></div>',
    '<pre><code><span class="term-prompt">$</span> jadeer run greeter.jde\n<span class="term-out">Hello, Jadeer</span></code></pre>',
    "</div>",
    "</div>",
    `<div class="hero-float hero-float--safe"><span class="hero-float__icon">${icon("shield-check", { size: 18 })}</span><span><small>null 检查</small><strong>已收窄为 int</strong></span></div>`,
    `<div class="hero-float hero-float--runtime"><span class="hero-float__icon">${icon("cpu", { size: 18 })}</span><span><small>native runtime</small><strong>GC · VM · .jbc</strong></span></div>`,
    "</div>",
    "</div>",
    "</section>",

    '<section class="metrics" aria-label="项目当前质量基线">',
    '<div class="container"><div class="metrics__card">' + statCards + "</div>",
    '<p class="metrics__caption">数据来自 2026-12-21 项目总结与阶段验证记录。Jadeer 仍在继续完善语言可用性，能力边界以路线图为准。</p></div>',
    "</section>",

    '<section class="section features" id="language">',
    '<div class="container">',
    '<div class="section-head section-head--split">',
    '<div><span class="eyebrow"><i></i>WHY JADEER</span><h2>把细节交给类型系统，<br>把表达力留给开发者。</h2></div>',
    '<p>不是把更多关键字堆进语言，而是让每一处约束都有理由。Jadeer 的设计目标，是写出读得懂、改得动、跑得稳的本地软件。</p>',
    "</div>",
    `<div class="feature-grid">${featureCards}</div>`,
    "</div>",
    "</section>",

    '<section class="showcase" id="in-practice" aria-labelledby="showcase-title">',
    '<div class="showcase__glow" aria-hidden="true"></div>',
    '<div class="container showcase__grid">',
    '<div class="showcase__copy">',
    `<span class="eyebrow eyebrow--light"><i></i>IN PRACTICE</span>`,
    '<h2 id="showcase-title">写起来自然，<br>读起来确定。</h2>',
    '<p>从空值处理到事件驱动，Jadeer 让常见模式保持熟悉，同时把边界写清楚。切换下面的示例，看看每个特性在实际代码里的样子。</p>',
    '<div class="sample-tabs" role="tablist" aria-label="语言示例">',
    `<button class="sample-tab is-active" id="sample-tab-nullable" type="button" role="tab" aria-selected="true" aria-controls="sample-panel-nullable" data-sample-tab="nullable"><span>01</span>可空安全</button>`,
    `<button class="sample-tab" id="sample-tab-match" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-match" tabindex="-1" data-sample-tab="match"><span>02</span>模式匹配</button>`,
    `<button class="sample-tab" id="sample-tab-async" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-async" tabindex="-1" data-sample-tab="async"><span>03</span>异步信号</button>`,
    "</div>",
    '<p class="showcase__note">' + icon("check", { size: 15 }) + "示例均使用当前 jadeer CLI 实际检查并运行。</p>",
    "</div>",
    '<div class="showcase__stage">',
    samplePanel("nullable", "nullable.jde", "nullable", nullableCode, "found 8"),
    samplePanel("match", "match.jde", "match", matchCode, "curved\nfour sides"),
    samplePanel("async", "async.jde", "async", asyncCode, "raised\nready worker-a\nready worker-b"),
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
    '<p>准备好 Rust 工具链，构建 jadeer CLI，然后用一条命令看到你的第一个输出。</p>',
    '<ol class="portal-steps"><li><span>01</span>构建 CLI</li><li><span>02</span>编写 main.jde</li><li><span>03</span>check 与 run</li></ol>',
    `<span class="portal-card__link">进入快速开始${icon("arrow-right", { size: 16 })}</span>`,
    "</a>",
    portalSideCards,
    "</div>",
    "</div>",
    "</section>",

    '<section class="section roadmap-preview" id="roadmap">',
    '<div class="container">',
    '<div class="section-head section-head--split"><div><span class="eyebrow"><i></i>PROJECT PULSE</span><h2>自举固定点，已经达成。</h2></div><p>自写前端编译自身，连续两代镜像逐字节一致。接下来从“能自举”走向“能写真实的小项目”：优先容器、基础标准库、错误反馈与更简单的 CLI。</p></div>',
    `<ol class="timeline">${timeline}</ol>`,
    '<div class="roadmap-note">',
    `<span class="roadmap-note__icon">${icon("info", { size: 19 })}</span>`,
    '<p><strong>当前定位：已达成自举固定点的完整语言原型。</strong> Rust 参考实现仍是语义 oracle 与冷启动工具；自举编译器当前覆盖固定子集，泛型、interface、异常与 async 等仍待后续补齐。</p>',
    `<a class="text-link" href="/docs/roadmap/">查看完整路线图与限制${icon("arrow-right", { size: 15 })}</a>`,
    "</div>",
    "</div>",
    "</section>",

    '<section class="cta">',
    '<div class="container">',
    '<div class="cta__inner">',
    '<div class="cta__copy"><span class="eyebrow eyebrow--light"><i></i>GET STARTED</span><h2>准备好写下<br>第一行 Jadeer 了吗？</h2><p>从 Hello, Jadeer 到一个完整的词频统计 CLI，只需要几分钟。</p></div>',
    '<div class="cta__actions">',
    `<a class="btn btn--light" href="/docs/getting-started/">开始阅读快速开始${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--outline-light" href="/docs/tutorial-wordcount/">直接看完整示例</a>`,
    '<span class="cta__meta">' + icon("clock", { size: 15 }) + "预计阅读时间 5 分钟 · 无需安装额外依赖</span>",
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
