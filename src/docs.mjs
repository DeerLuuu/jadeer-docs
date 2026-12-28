import { site } from "../site.config.mjs";
import { icon } from "./icons.mjs";
import { escapeHtml } from "./highlight.mjs";
import { renderDocument } from "./layout.mjs";

function renderSidebar(groups, currentUrl) {
  const sections = groups
    .map((group, index) => {
      const groupId = `sidebar-group-${index}`;
      const bodyId = `${groupId}-links`;
      return (
        `<section class="sidebar-group" data-sidebar-group="${groupId}">` +
        '<h2 class="sidebar-group__title">' +
        `<button class="sidebar-group__toggle" type="button" data-sidebar-toggle aria-expanded="true" aria-controls="${bodyId}">` +
        `<span>${escapeHtml(group.title)}</span>` +
        icon("chevron-down", { size: 14 }) +
        "</button></h2>" +
        `<div class="sidebar-group__body" id="${bodyId}">` +
        (group.intro ? `<p class="sidebar-group__intro">${escapeHtml(group.intro)}</p>` : "") +
        '<ul class="sidebar-links">' +
        group.pages
          .map((page) => {
            const active = page.url === currentUrl;
            const label = escapeHtml(page.navTitle || page.title);
            return `<li><a class="sidebar-link${active ? " is-active" : ""}" href="${page.url}"${active ? ' aria-current="page"' : ""}><span>${label}</span>${active ? '<i aria-hidden="true"></i>' : ""}</a></li>`;
          })
          .join("") +
        "</ul></div></section>"
      );
    })
    .join("");

  return [
    '<aside class="docs-sidebar" id="docs-sidebar" aria-label="文档目录">',
    '<div class="docs-sidebar__mobile-head">',
    "<span>文档目录</span>",
    `<button class="icon-button" type="button" data-sidebar-close aria-label="关闭文档目录">${icon("x", { size: 19 })}</button>`,
    "</div>",
    `<nav class="docs-sidebar__nav" aria-label="文档章节">${sections}</nav>`,
    '<div class="docs-sidebar__status">',
    `<div class="sidebar-status__top"><span class="status-chip"><i></i>${escapeHtml(site.statusLabel)}</span><span class="sidebar-status__version">v${escapeHtml(site.version.replace("-dev", ""))}</span></div>`,
    '<p>解释器与原生运行时并行演进。查看最新交付与边界。</p>',
    `<a class="text-link" href="/docs/roadmap/">项目路线图${icon("arrow-right", { size: 14 })}</a>`,
    "</div>",
    "</aside>"
  ].join("");
}

function renderToc(toc) {
  if (!toc.length) {
    return [
      '<aside class="toc" aria-label="本页目录">',
      '<div class="toc__inner"><p class="toc__title">本页目录</p><p class="toc__empty">本页没有分节标题。</p></div>',
      "</aside>"
    ].join("");
  }
  return [
    '<aside class="toc" aria-label="本页目录">',
    '<div class="toc__inner">',
    '<p class="toc__title">本页目录</p>',
    '<nav class="toc__nav" aria-label="页内导航">',
    toc
      .map(
        (item) =>
          `<a class="toc__link toc__link--depth-${item.depth}" href="#${escapeHtml(item.id)}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a>`
      )
      .join(""),
    "</nav>",
    '<div class="toc__foot">',
    `<a class="toc__top" href="#main-content">${icon("arrow-up-right", { size: 14 })}回到顶部</a>`,
    "</div>",
    "</div>",
    "</aside>"
  ].join("");
}

function renderPager(flatPages, currentUrl) {
  const index = flatPages.findIndex((page) => page.url === currentUrl);
  const prev = index > 0 ? flatPages[index - 1] : null;
  const next = index >= 0 && index < flatPages.length - 1 ? flatPages[index + 1] : null;

  const card = (page, direction) => {
    if (!page) return '<span class="pager__spacer" aria-hidden="true"></span>';
    const isNext = direction === "next";
    return (
      `<a class="pager__card pager__card--${direction}" href="${page.url}">` +
      `<span class="pager__direction">${isNext ? "下一篇" : "上一篇"}${isNext ? icon("arrow-right", { size: 14 }) : icon("arrow-left", { size: 14 })}</span>` +
      `<span class="pager__title">${escapeHtml(page.navTitle || page.title)}</span>` +
      "</a>"
    );
  };

  return [
    '<nav class="pager" aria-label="文档翻页">',
    card(prev, "prev"),
    card(next, "next"),
    "</nav>"
  ].join("");
}

export function renderDocsPage({ page, groups, flatPages }) {
  const breadcrumbs = [
    '<nav class="breadcrumbs" aria-label="面包屑导航">',
    `<a href="/docs/">文档</a>`,
    `<span class="breadcrumbs__sep">${icon("chevron-right", { size: 13 })}</span>`,
    `<span>${escapeHtml(page.section)}</span>`,
    `<span class="breadcrumbs__sep">${icon("chevron-right", { size: 13 })}</span>`,
    `<span aria-current="page">${escapeHtml(page.title)}</span>`,
    "</nav>"
  ].join("");

  const articleMeta = [
    '<div class="article-meta">',
    `<span>${icon("clock", { size: 14 })}约 ${page.readingMinutes} 分钟阅读</span>`,
    `<span>${icon("book-open", { size: 14 })}${escapeHtml(page.section)}</span>`,
    `<span>内容基线 ${escapeHtml(page.updated || site.updated)}</span>`,
    "</div>"
  ].join("");

  const main = [
    '<div class="reading-progress" aria-hidden="true"><span data-reading-progress></span></div>',
    '<div class="docs-backdrop" data-sidebar-close></div>',
    '<div class="docs-layout">',
    renderSidebar(groups, page.url),
    '<main class="docs-main" id="main-content" tabindex="-1">',
    '<div class="docs-main__inner">',
    breadcrumbs,
    `<article class="prose" data-article data-page-title="${escapeHtml(page.title)}">`,
    '<header class="article-header">',
    `<span class="eyebrow"><i></i>${escapeHtml(page.section)}</span>`,
    `<h1>${escapeHtml(page.title)}</h1>`,
    `<p class="article-lead">${escapeHtml(page.description)}</p>`,
    articleMeta,
    "</header>",
    `<div class="article-body">${page.html}</div>`,
    "</article>",
    renderPager(flatPages, page.url),
    '<div class="doc-end">',
    `<span class="doc-end__mark">${icon("leaf", { size: 16 })}</span>`,
    "<span>你已读完本节。继续沿着左侧目录，或返回文档总览。</span>",
    '<a href="/docs/">文档总览</a>',
    "</div>",
    "</div>",
    "</main>",
    renderToc(page.toc),
    "</div>"
  ].join("\n");

  return renderDocument({
    title: page.title,
    description: page.description,
    activeKey: page.activeNav || "docs",
    home: false,
    docs: true,
    bodyClass: "doc-page",
    main
  });
}

export function renderNotFoundPage() {
  const main = [
    '<main id="main-content" class="not-found">',
    '<div class="container not-found__inner">',
    '<span class="not-found__code">404</span>',
    `<span class="not-found__icon">${icon("leaf", { size: 30 })}</span>`,
    "<h1>这一页还没有被写进玉石里。</h1>",
    "<p>链接可能已经失效，或者地址输入有误。回到文档首页，重新找到你要读的内容。</p>",
    '<div class="not-found__actions">',
    `<a class="btn btn--primary" href="/">返回首页${icon("arrow-right", { size: 17 })}</a>`,
    '<a class="btn btn--secondary" href="/docs/">打开文档总览</a>',
    "</div>",
    "</div>",
    "</main>"
  ].join("");
  return renderDocument({
    title: "页面未找到",
    description: "你访问的页面不存在。",
    activeKey: "",
    home: false,
    docs: false,
    bodyClass: "not-found-page",
    main
  });
}
