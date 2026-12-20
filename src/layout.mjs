import { basePath, primaryNav, searchQuickLinks, site } from "../site.config.mjs";
import { icon, logoMark } from "./icons.mjs";
import { escapeHtml } from "./highlight.mjs";

function navLinks(activeKey, mobile = false) {
  return primaryNav
    .map((item) => {
      const active = item.key === activeKey;
      return `<a class="nav-link${active ? " is-active" : ""}" href="${item.href}"${active ? ' aria-current="page"' : ""}>${escapeHtml(item.label)}</a>`;
    })
    .join("");
}

export function renderHeader({ activeKey = "home", home = false, docs = false } = {}) {
  const menuKind = docs ? "docs" : "home";
  const menuControls = docs ? "docs-sidebar" : "home-mobile-nav";
  const mobileNav = home
    ? [
        '<nav class="home-mobile-nav" id="home-mobile-nav" aria-label="移动端导航">',
        navLinks(activeKey, true),
        '<button class="home-mobile-nav__search" type="button" data-search-open>',
        icon("search", { size: 17 }),
        "<span>搜索文档</span>",
        "<kbd>Ctrl K</kbd>",
        "</button>",
        "</nav>"
      ].join("")
    : "";

  return [
    `<header class="site-header${home ? " site-header--home" : ""}" data-header>`,
    '<div class="container header__inner">',
    `<a class="brand" href="/" aria-label="${site.name} 文档首页">`,
    logoMark({ size: 36 }),
    `<span class="brand__text">${site.name}<span class="brand__sub">文档</span></span>`,
    "</a>",
    `<nav class="primary-nav" aria-label="主导航">${navLinks(activeKey)}</nav>`,
    '<div class="header__actions">',
    '<button class="search-trigger" type="button" data-search-open aria-haspopup="dialog" aria-controls="search-modal">',
    icon("search", { size: 17 }),
    '<span class="search-trigger__text">搜索文档</span>',
    "<kbd>Ctrl K</kbd>",
    "</button>",
    '<button class="icon-button icon-button--compact" type="button" data-search-open aria-label="搜索文档" aria-haspopup="dialog" aria-controls="search-modal">',
    icon("search", { size: 19 }),
    "</button>",
    '<button class="icon-button theme-toggle" type="button" data-theme-toggle aria-label="切换到深色主题" title="切换明暗主题">',
    `<span class="theme-icon theme-icon--sun">${icon("sun", { size: 18 })}</span>`,
    `<span class="theme-icon theme-icon--moon">${icon("moon", { size: 18 })}</span>`,
    "</button>",
    `<button class="icon-button menu-toggle" type="button" data-menu-toggle data-menu-kind="${menuKind}" aria-label="${docs ? "打开文档目录" : "打开导航菜单"}" aria-controls="${menuControls}" aria-expanded="false">`,
    icon("menu", { size: 20 }),
    "</button>",
    "</div>",
    "</div>",
    mobileNav,
    "</header>"
  ].join("");
}

export function renderSearchModal() {
  const quickLinks = searchQuickLinks
    .map(
      (item) =>
        `<a class="quick-link" href="${item.href}">` +
        `<span class="quick-link__icon">${icon(item.icon, { size: 18 })}</span>` +
        `<span class="quick-link__text"><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.hint)}</small></span>` +
        `${icon("arrow-right", { size: 15 })}</a>`
    )
    .join("");

  return [
    '<div class="search-modal" id="search-modal" hidden>',
    '<div class="search-modal__backdrop" data-search-close></div>',
    '<div class="search-dialog" role="dialog" aria-modal="true" aria-labelledby="search-dialog-title">',
    '<h2 class="sr-only" id="search-dialog-title">搜索文档</h2>',
    '<div class="search-dialog__top">',
    icon("search", { size: 21 }),
    '<input id="search-input" type="search" placeholder="搜索文档、指南与参考…" autocomplete="off" spellcheck="false" aria-label="搜索文档" aria-controls="search-results">',
    `<button class="icon-button search-dialog__close" type="button" data-search-close aria-label="关闭搜索">${icon("x", { size: 19 })}</button>`,
    "</div>",
    '<div class="search-dialog__body">',
    '<div class="search-quick" data-search-quick>',
    '<p class="search-kicker">常用入口</p>',
    quickLinks,
    "</div>",
    '<p class="search-kicker search-kicker--results" id="search-results-label" hidden>搜索结果</p>',
    '<div class="search-results" id="search-results" role="listbox" aria-label="搜索结果" aria-labelledby="search-results-label" hidden></div>',
    '<div class="search-no-results" id="search-no-results" hidden>',
    `<span class="search-no-results__icon">${icon("search", { size: 26 })}</span>`,
    '<p class="search-no-results__title">没有找到匹配的文档</p>',
    '<p class="search-no-results__hint">试试更短的关键词，或从左侧目录开始浏览。</p>',
    "</div>",
    "</div>",
    '<div class="search-dialog__footer">',
    '<span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>',
    '<span><kbd>Enter</kbd> 打开</span>',
    '<span><kbd>Esc</kbd> 关闭</span>',
    '<span class="search-count" id="search-count" aria-live="polite"></span>',
    "</div>",
    "</div>",
    "</div>"
  ].join("");
}

export function renderFooter({ compact = false, home = false } = {}) {
  if (compact) {
    return [
      '<footer class="site-footer site-footer--compact">',
      '<div class="container site-footer__compact-inner">',
      `<a class="brand brand--footer" href="/">${logoMark({ size: 28 })}<span class="brand__text">${site.name}<span class="brand__sub">文档</span></span></a>`,
      '<p class="site-footer__compact-note">Jadeer 官方中文文档 · 纯 native VM + 自举固定点 · 无 Rust 实现</p>',
      '<div class="site-footer__compact-links"><a href="/">首页</a><a href="/docs/">文档</a><a href="/docs/roadmap/">路线图</a></div>',
      "</div>",
      "</footer>"
    ].join("");
  }

  const columns = [
    {
      title: "文档",
      links: [
        ["文档总览", "/docs/"],
        ["快速开始", "/docs/getting-started/"],
        ["完整示例", "/docs/tutorial-checksum/"],
        ["项目结构", "/docs/project-structure/"]
      ]
    },
    {
      title: "语言",
      links: [
        ["语言指南", "/docs/language-overview/"],
        ["基础语法", "/docs/syntax-basics/"],
        ["类与继承", "/docs/classes/"],
        ["类型与容器", "/docs/types-collections/"]
      ]
    },
    {
      title: "项目",
      links: [
        ["工具与诊断", "/docs/cli-diagnostics/"],
        ["编译器内部", "/docs/runtime/"],
        ["自举编译器", "/docs/selfhost-compiler/"],
        ["原生运行时", "/docs/native-runtime/"],
        ["路线图与限制", "/docs/roadmap/"]
      ]
    }
  ];

  return [
    '<footer class="site-footer">',
    '<div class="container site-footer__grid">',
    '<div class="site-footer__brand">',
    `<a class="brand brand--footer" href="/">${logoMark({ size: 34 })}<span class="brand__text">${site.name}<span class="brand__sub">文档</span></span></a>`,
    '<p>纯 native VM + 自举固定点：Jadeer 自写编译器、C11 运行时与可复现的 stage 种子；没有 Rust 实现。</p>',
    `<span class="status-chip"><i></i>${escapeHtml(site.statusLabel)}</span>`,
    "</div>",
    ...columns.map(
      (column) =>
        `<div class="site-footer__column"><h3>${column.title}</h3><ul>` +
        column.links.map(([label, href]) => `<li><a href="${href}">${label}</a></li>`).join("") +
        "</ul></div>"
    ),
    "</div>",
    '<div class="container site-footer__bottom">',
    "<span>© 2026 Jadeer Project · 官方中文文档</span>",
    "<span>构建基线：2026-12-21 · 纯 native VM + 自举固定点 · 无 Rust 实现</span>",
    "</div>",
    "</footer>"
  ].join("");
}

export function renderDocument({
  title,
  description,
  activeKey = "home",
  home = false,
  docs = false,
  bodyClass = "",
  main
}) {
  const pageTitle = home ? title : `${title} · ${site.name} 文档`;
  const html = [
    "<!doctype html>",
    '<html lang="zh-CN" data-theme="light">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta name="author" content="${site.name}">`,
    `<meta name="theme-color" content="#071a14">`,
    `<meta name="docs-base" content="${escapeHtml(basePath)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${escapeHtml(pageTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    '<meta property="og:locale" content="zh_CN">',
    '<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">',
    '<link rel="stylesheet" href="/assets/styles.css">',
    "<script>",
    "(function(){try{var k='jadeer-theme';var s=localStorage.getItem(k);var t=s==='dark'||s==='light'?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t;}catch(e){}})();",
    "</script>",
    "</head>",
    `<body class="${escapeHtml([home ? "home-page" : "", docs ? "docs-page" : "", bodyClass].filter(Boolean).join(" "))}" data-page="${home ? "home" : "docs"}">`,
    '<a class="skip-link" href="#main-content">跳到主要内容</a>',
    renderHeader({ activeKey, home, docs }),
    main,
    renderFooter({ compact: docs, home }),
    renderSearchModal(),
    '<script src="/assets/app.js" defer></script>',
    "</body>",
    "</html>"
  ].join("\n");
  return html;
}
