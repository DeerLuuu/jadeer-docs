import { site } from "../site.config.mjs";
import { icon } from "./icons.mjs";
import { escapeHtml } from "./highlight.mjs";
import { renderCodeBlock } from "./markdown.mjs";
import { renderDocument } from "./layout.mjs";

const features = [
  {
    icon: "shield-check",
    title: "静态类型，默认非空",
    text: "每个变量都要写明类型，由编译器检查。类型默认不能为空，需要时用 T? 明确表示。",
    href: "/docs/functions-null-safety/",
    link: "可空安全"
  },
  {
    icon: "layers",
    title: "泛型与抽象类型",
    text: "泛型类、函数与方法，abstract class、trait 混入与 interface 接口，自 2026-12-22 起在自举编译器中可用。",
    href: "/docs/generics-abstractions/",
    link: "泛型与抽象类型"
  },
  {
    icon: "cpu",
    title: "编译器由语言自己写成",
    text: "Jadeer 的编译器用 Jadeer 编写，并能编译它自己。它已经达到固定点：再编译多少遍，结果都完全相同。",
    href: "/docs/selfhost-compiler/",
    link: "自举编译器"
  },
  {
    icon: "zap",
    title: "原生虚拟机与垃圾回收",
    text: "编译为字节码后在原生虚拟机执行；内置垃圾回收、C ABI 能力与完整的诊断输出。",
    href: "/docs/native-runtime/",
    link: "原生运行时"
  },
  {
    icon: "package",
    title: "可选扩展与桌面 UI",
    text: "jadeer.godot 0.5.0 带来 M5 UI 平台与 38 类生成绑定；jadeer-ecs、jadeer-collections、jadeer-pathfinding、jadeer-navigation、jadeer-state-manager 与 jadeer-blackboard 提供纯 Jadeer 的运行时能力；jadeer-rag 给代码与文档建本地检索索引。",
    href: "/docs/extensions/",
    link: "扩展与可选库"
  },
  {
    icon: "route",
    title: "每个示例都能直接运行",
    text: "从 TXT 编辑器、设置中心到 ECS 弹跳粒子池、寻路和导航，教程代码与真实输出一起入库并经过 smoke 验证。",
    href: "/docs/#示例",
    link: "示例与扩展教程"
  }
];

const entries = [
  {
    icon: "rocket",
    meta: "入门",
    title: "快速开始",
    text: "构建工具链，编译并运行第一个程序。",
    href: "/docs/getting-started/",
    link: "开始"
  },
  {
    icon: "book-open",
    meta: "语言指南",
    title: "语言概览",
    text: "Jadeer 是一门什么样的语言，它有哪些特点。",
    href: "/docs/language-overview/",
    link: "阅读"
  },
  {
    icon: "route",
    meta: "示例",
    title: "示例与扩展教程",
    text: "从 TXT 编辑器、设置中心到 ECS 与导航库，代码都可以直接运行。",
    href: "/docs/#示例",
    link: "浏览示例"
  },
  {
    icon: "terminal",
    meta: "参考",
    title: "工具与诊断",
    text: "统一 jadeer 命令、jadeer-vm / jadeer-jbc 参考，以及常见错误的处理方法。",
    href: "/docs/cli-diagnostics/",
    link: "查阅"
  }
];

const examples = [
  {
    icon: "terminal",
    meta: "桌面示例",
    title: "第一个桌面应用：TXT 编辑器",
    text: "用 jadeer.godot 与生成绑定做出可保存、历史版本、最近访问、可隐藏侧栏与浅色主题的编辑器。",
    href: "/docs/godot-txt-editor/",
    link: "跟着做"
  },
  {
    icon: "layers",
    meta: "桌面示例",
    title: "设置中心：M5 UI 实战",
    text: "TabContainer、CheckButton、OptionButton、SpinBox、Theme 与 Callable 按钮桥，使用 Batch1 0.5.0 生成绑定。",
    href: "/docs/godot-settings-center/",
    link: "看示例"
  },
  {
    icon: "sparkles",
    meta: "ECS 示例",
    title: "弹跳粒子池",
    text: "jadeer-ecs 与 jadeer.godot 合体：组件、系统、浅色主题与真实窗口截图。",
    href: "/docs/tutorial-ecs/",
    link: "看教程"
  },
  {
    icon: "route",
    meta: "导航库教程",
    title: "四种导航方案",
    text: "GridNavigator、FlowField、WaypointNavigator 与 PathFollower，从格子寻路到多单位目标流场。",
    href: "/docs/tutorial-navigation-tour/",
    link: "运行教程"
  },
  {
    icon: "zap",
    meta: "寻路库教程",
    title: "常见寻路算法与平滑",
    text: "BFS、DFS、Dijkstra、A*、Weighted A*、Greedy、Bidirectional BFS，以及 line-of-sight string pulling。",
    href: "/docs/tutorial-pathfinding-tour/",
    link: "运行教程"
  },
  {
    icon: "route",
    meta: "渐进式游戏教程",
    title: "遗迹寻宝：Relic Rush",
    text: "9 步做完一个 20 秒限时寻宝小游戏：状态机、HUD、A* 寻路、收集、倒计时、胜负与重开；导航只是其中一步。",
    href: "/docs/tutorial-godot-navigation-demo/",
    link: "开始做游戏"
  },
  {
    icon: "layers",
    meta: "状态机教程",
    title: "状态机实验室：FSM · HFSM · Parallel",
    text: "地牢之门、分层冒险者与并行潜行三幕：事件冒泡、浅/深历史、并行区域；独立控制台示例与 116 checks 测试。",
    href: "/docs/tutorial-state-machine-tour/",
    link: "运行教程"
  },
  {
    icon: "package",
    meta: "状态机 API",
    title: "jadeer-state-manager",
    text: "StateMachine、HierarchicalStateMachine、ParallelStateMachine 的完整 API、语义与边界。",
    href: "/docs/jadeer-state-manager/",
    link: "查 API"
  },
  {
    icon: "sparkles",
    meta: "黑板教程",
    title: "黑板实验室：事实 → 规则 → 守卫 AI",
    text: "类型化事实、Scope、watcher、上升沿规则与快照，再与 jadeer-state-manager 组合成读取黑板事实的守卫 AI。",
    href: "/docs/tutorial-blackboard-tour/",
    link: "运行教程"
  },
  {
    icon: "layers",
    meta: "黑板 API",
    title: "jadeer-blackboard",
    text: "Blackboard / BlackboardScope / BlackboardRule / BlackboardSnapshot 的完整 API 与边界。",
    href: "/docs/jadeer-blackboard/",
    link: "查 API"
  }
];

export function renderHomePage({ samples }) {
  const greeterCode = (samples.greeter || "").replace(/\r\n/g, "\n").trimEnd();
  const inheritCode = (samples.inherit || "").replace(/\r\n/g, "\n").trimEnd();
  const countsCode = (samples.counts || "").replace(/\r\n/g, "\n").trimEnd();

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

  const entryCards = entries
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

  const exampleCards = examples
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

  const samplePanel = (key, code, output) =>
    `<div class="sample-panel" id="sample-panel-${key}" role="tabpanel" aria-labelledby="sample-tab-${key}" data-sample-panel="${key}"${key === "greeter" ? "" : " hidden"}>` +
    renderCodeBlock(code, "jadeer") +
    '<div class="sample-output">' +
    '<div class="sample-output__head"><span><i></i> 输出</span><span>jadeer-vm</span></div>' +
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
    "</g>",
    "</svg>",
    "</div>",
    '<div class="container hero__inner">',
    '<div class="hero__copy">',
    `<a class="release-pill" href="/docs/#示例"><span class="release-pill__dot"></span>jadeer.godot 0.5.0 · ECS · pathfinding · navigation<span class="release-pill__arrow">${icon("arrow-right", { size: 14 })}</span></a>`,
    '<h1 id="hero-title"><span>让每一行代码，</span><em>清晰而确定。</em></h1>',
    `<p class="hero__lead">${escapeHtml(site.tagline)}。Jadeer 用缩进组织代码，用类型保证正确，编译为字节码后由原生虚拟机执行；也可以用 jadeer.godot 驱动桌面 UI，用 jadeer-ecs 与 jadeer-navigation 构建完整应用。</p>`,
    '<div class="hero__actions">',
    `<a class="btn btn--primary" href="/docs/getting-started/">开始使用${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--ghost" href="/docs/language-overview/">${icon("book-open", { size: 17 })}了解这门语言</a>`,
    "</div>",
    '<ul class="hero__points" aria-label="语言特性">',
    `<li>${icon("check", { size: 14 })}静态类型</li>`,
    `<li>${icon("check", { size: 14 })}默认非空</li>`,
    `<li>${icon("check", { size: 14 })}可选扩展</li>`,
    `<li>${icon("check", { size: 14 })}原生垃圾回收</li>`,
    "</ul>",
    "</div>",
    '<div class="hero__visual" aria-label="Jadeer 代码与运行输出示例">',
    '<div class="hero__ring" aria-hidden="true"></div>',
    '<div class="hero__editor">',
    renderCodeBlock(greeterCode, 'jadeer title="greeter.jde"'),
    '<div class="hero__terminal">',
    '<div class="hero__terminal-head"><span><i></i> 输出</span><span class="hero__terminal-status">运行成功</span></div>',
    '<pre><code><span class="term-prompt">$</span> jadeer-vm greeter.jbc\n<span class="term-out">你好, Jadeer</span></code></pre>',
    "</div>",
    "</div>",
    "</div>",
    "</div>",
    "</section>",

    '<section class="section features" id="language">',
    '<div class="container">',
    '<div class="section-head section-head--split">',
    '<div><span class="eyebrow"><i></i>WHY JADEER</span><h2>少一点意外，<br>多一点确定。</h2></div>',
    "<p>Jadeer 把类型、空值与容器的规则写在明处。读代码的人不需要猜测，写代码的人很早就能发现问题。</p>",
    "</div>",
    `<div class="feature-grid">${featureCards}</div>`,
    "</div>",
    "</section>",

    '<section class="showcase" id="in-practice" aria-labelledby="showcase-title">',
    '<div class="showcase__glow" aria-hidden="true"></div>',
    '<div class="container showcase__grid">',
    '<div class="showcase__copy">',
    `<span class="eyebrow eyebrow--light"><i></i>IN PRACTICE</span>`,
    '<h2 id="showcase-title">写起来自然，<br>读起来清楚。</h2>',
    "<p>下面是几个可以直接运行的例子。每一段的输出都来自实际的编译与运行。</p>",
    '<div class="sample-tabs" role="tablist" aria-label="语言示例">',
    `<button class="sample-tab is-active" id="sample-tab-greeter" type="button" role="tab" aria-selected="true" aria-controls="sample-panel-greeter" data-sample-tab="greeter"><span>01</span>类与对象</button>`,
    `<button class="sample-tab" id="sample-tab-inherit" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-inherit" tabindex="-1" data-sample-tab="inherit"><span>02</span>继承</button>`,
    `<button class="sample-tab" id="sample-tab-counts" type="button" role="tab" aria-selected="false" aria-controls="sample-panel-counts" tabindex="-1" data-sample-tab="counts"><span>03</span>字典</button>`,
    "</div>",
    "</div>",
    '<div class="showcase__stage">',
    samplePanel("greeter", greeterCode, "你好, Jadeer"),
    samplePanel("inherit", inheritCode, "汪\n4"),
    samplePanel("counts", countsCode, "小明 2\n小红 1"),
    "</div>",
    "</div>",
    "</section>",

    '<section class="section portal" id="docs">',
    '<div class="container">',
    '<div class="section-head section-head--center"><span class="eyebrow"><i></i>DOCUMENTATION</span><h2>从这里开始。</h2><p>不知道读什么？按你的目的选一个入口。</p></div>',
    `<div class="portal-grid portal-grid--four">${entryCards}</div>`,
    "</div>",
    "</section>",

    '<section class="section examples-home" id="examples" aria-labelledby="examples-home-title">',
    '<div class="container">',
    '<div class="section-head section-head--center"><span class="eyebrow"><i></i>EXAMPLES &amp; EXTENSIONS</span><h2 id="examples-home-title">从能跑的代码开始。</h2><p>完整桌面应用、可选库教程与可直接运行的示例代码。每个教程都有真实输出或窗口截图。</p></div>',
    `<div class="examples-grid">${exampleCards}</div>`,
    '<p class="examples-home__more">',
    `<a class="text-link" href="/docs/#示例">浏览全部示例与扩展教程${icon("arrow-right", { size: 15 })}</a>`,
    "</p>",
    "</div>",
    "</section>",

    '<section class="section roadmap-preview" id="about">',
    '<div class="container">',
    '<div class="section-head section-head--split"><div><span class="eyebrow"><i></i>SELF-HOSTING</span><h2>编译器编译它自己。</h2></div><p>Jadeer 的编译器是用 Jadeer 写的。它把自己编译成字节码，再用这份字节码编译一次，得到的结果逐字节相同。</p></div>',
    '<div class="callout callout--info" role="note">',
    `<span class="callout__icon">${icon("layers", { size: 19 })}</span>`,
          '<div class="callout__body"><p class="callout__title">固定点</p><p>三个镜像 <code>stage1.jbc</code>、<code>stage2.jbc</code>、<code>stage3.jbc</code> 逐字节相同；你可以按照文档中的步骤亲自验证。</p></div>',
    "</div>",
    `<a class="text-link" href="/docs/selfhost-compiler/">了解自举编译器${icon("arrow-right", { size: 15 })}</a>`,
    "</div>",
    "</section>",

    '<section class="cta">',
    '<div class="container">',
    '<div class="cta__inner">',
    '<div class="cta__copy"><span class="eyebrow eyebrow--light"><i></i>GET STARTED</span><h2>准备好写下<br>第一行 Jadeer 了吗？</h2><p>只需要一个 C++ 编译器，十分钟内就能跑起第一个程序。</p></div>',
    '<div class="cta__actions">',
    `<a class="btn btn--light" href="/docs/getting-started/">阅读快速开始${icon("arrow-right", { size: 17 })}</a>`,
    `<a class="btn btn--outline-light" href="/docs/#示例">直接看示例与教程</a>`,
    "</div>",
    "</div>",
    "</div>",
    "</section>",
    "</main>"
  ].join("\n");

  return renderDocument({
    title: `${site.name} 文档 — ${site.tagline}`,
    description: site.description,
    activeKey: "home",
    home: true,
    docs: false,
    bodyClass: "home",
    main
  });
}
