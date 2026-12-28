(function () {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const docsBase = $('meta[name="docs-base"]')?.getAttribute("content") || "/";

  /* Theme ---------------------------------------------------------------- */
  const themeButton = $("[data-theme-toggle]");

  function persistTheme(theme) {
    try {
      localStorage.setItem("jadeer-theme", theme);
    } catch {
      /* Storage may be unavailable; theme still applies for this page. */
    }
  }

  function applyTheme(theme) {
    root.dataset.theme = theme === "dark" ? "dark" : "light";
    if (themeButton) {
      const next = theme === "dark" ? "浅色" : "深色";
      themeButton.setAttribute("aria-label", `切换到${next}主题`);
      themeButton.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
  }

  applyTheme(root.dataset.theme || "light");
  themeButton?.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    persistTheme(next);
  });

  /* Mobile navigation and sidebar ---------------------------------------- */
  const menuToggle = $("[data-menu-toggle]");
  const menuKind = menuToggle?.dataset.menuKind || "home";

  function setMobileMenus(open) {
    if (menuKind === "docs") {
      body.classList.toggle("sidebar-open", open);
    } else {
      body.classList.toggle("nav-open", open);
    }
    menuToggle?.setAttribute("aria-expanded", String(open));
    const label = menuKind === "docs"
      ? (open ? "关闭文档目录" : "打开文档目录")
      : (open ? "关闭导航菜单" : "打开导航菜单");
    menuToggle?.setAttribute("aria-label", label);
  }

  function closeMobileMenus() {
    if (body.classList.contains("sidebar-open") || body.classList.contains("nav-open")) {
      setMobileMenus(false);
    }
  }

  menuToggle?.addEventListener("click", () => {
    const isOpen = menuKind === "docs"
      ? body.classList.contains("sidebar-open")
      : body.classList.contains("nav-open");
    setMobileMenus(!isOpen);
    if (!isOpen && menuKind === "docs") {
      const first = $(".docs-sidebar__mobile-head button");
      window.setTimeout(() => first?.focus({ preventScroll: true }), 260);
    }
  });

  $$("[data-sidebar-close]").forEach((button) => {
    button.addEventListener("click", () => setMobileMenus(false));
  });

  $$(".docs-sidebar a, .home-mobile-nav a").forEach((link) => {
    link.addEventListener("click", () => setMobileMenus(false));
  });

  /* Collapsible documentation sidebar sections --------------------------- */
  const sidebarGroups = $$(".sidebar-group", $("#docs-sidebar") || document);
  const sidebarStorageKey = "jadeer-sidebar-collapsed";

  function readCollapsedSidebarGroups() {
    try {
      const raw = localStorage.getItem(sidebarStorageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
    } catch {
      return new Set();
    }
  }

  function persistCollapsedSidebarGroups(groups) {
    try {
      localStorage.setItem(sidebarStorageKey, JSON.stringify(Array.from(groups)));
    } catch {
      /* Storage may be unavailable; collapsing still works for this page. */
    }
  }

  const collapsedSidebarGroups = readCollapsedSidebarGroups();

  function setSidebarGroupExpanded(group, expanded, persist = false) {
    const button = $("[data-sidebar-toggle]", group);
    const body = button ? document.getElementById(button.getAttribute("aria-controls") || "") : null;
    if (!button || !body) return;
    button.setAttribute("aria-expanded", String(expanded));
    group.classList.toggle("is-collapsed", !expanded);
    body.hidden = !expanded;
    if (persist) {
      const groupId = group.dataset.sidebarGroup || "";
      if (expanded) collapsedSidebarGroups.delete(groupId);
      else collapsedSidebarGroups.add(groupId);
      persistCollapsedSidebarGroups(collapsedSidebarGroups);
    }
  }

  sidebarGroups.forEach((group) => {
    const groupId = group.dataset.sidebarGroup || "";
    const containsActivePage = Boolean($(".sidebar-link.is-active", group));
    setSidebarGroupExpanded(
      group,
      containsActivePage || !collapsedSidebarGroups.has(groupId),
      false
    );
    const button = $("[data-sidebar-toggle]", group);
    button?.addEventListener("click", () => {
      setSidebarGroupExpanded(group, button.getAttribute("aria-expanded") !== "true", true);
    });
  });

  /* Code copy ------------------------------------------------------------- */
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("copy command failed");
  }

  $$("[data-copy]").forEach((button) => {
    let resetTimer = 0;
    button.addEventListener("click", async () => {
      const code = button.closest(".code-block")?.querySelector("pre code");
      if (!code) return;
      const label = button.querySelector(".copy-button__label");
      const original = label ? label.textContent : "复制";
      window.clearTimeout(resetTimer);
      try {
        await copyText(code.textContent ?? "");
        button.classList.add("is-copied");
        button.setAttribute("aria-label", "已复制");
        if (label) label.textContent = "已复制";
      } catch {
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", "复制失败");
        if (label) label.textContent = "复制失败";
      }
      resetTimer = window.setTimeout(() => {
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", "复制代码");
        if (label) label.textContent = original;
      }, 1800);
    });
  });

  /* Homepage sample tabs -------------------------------------------------- */
  const sampleTabs = $$("[data-sample-tab]");
  const samplePanels = $$("[data-sample-panel]");

  function activateSample(key, focusTab = false) {
    sampleTabs.forEach((tab) => {
      const active = tab.dataset.sampleTab === key;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });
    samplePanels.forEach((panel) => {
      panel.hidden = panel.dataset.samplePanel !== key;
    });
  }

  sampleTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateSample(tab.dataset.sampleTab));
    tab.addEventListener("keydown", (event) => {
      let next = -1;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        next = (index + 1) % sampleTabs.length;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        next = (index - 1 + sampleTabs.length) % sampleTabs.length;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = sampleTabs.length - 1;
      }
      if (next >= 0) {
        event.preventDefault();
        activateSample(sampleTabs[next].dataset.sampleTab, true);
      }
    });
  });

  /* Search ---------------------------------------------------------------- */
  const searchModal = $("#search-modal");
  const searchInput = $("#search-input");
  const searchResults = $("#search-results");
  const searchQuick = $("[data-search-quick]");
  const searchResultsLabel = $("#search-results-label");
  const searchNoResults = $("#search-no-results");
  const searchCount = $("#search-count");
  let searchIndex = null;
  let searchPromise = null;
  let searchReturnFocus = null;
  const searchState = { results: [], selected: -1, terms: [] };

  const escapeHtml = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function highlight(text, terms) {
    if (!terms.length) return escapeHtml(text);
    const ordered = [...terms].sort((a, b) => b.length - a.length);
    const pattern = new RegExp(`(${ordered.map(escapeRegExp).join("|")})`, "gi");
    return String(text)
      .split(pattern)
      .map((part, index) => (index % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
      .join("");
  }

  function countHits(haystack, term) {
    let count = 0;
    let position = 0;
    while (count < 6) {
      const found = haystack.indexOf(term, position);
      if (found === -1) break;
      count += 1;
      position = found + term.length;
    }
    return count;
  }

  function ensureSearchIndex() {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (!searchPromise) {
      searchPromise = fetch(`${docsBase}search-index.json`)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        })
        .then((items) => {
          searchIndex = items.map((item) => ({
            ...item,
            haystack: [
              item.title,
              item.section,
              item.description,
              (item.headings || []).join(" "),
              item.text
            ].join(" ").toLowerCase()
          }));
          return searchIndex;
        });
    }
    return searchPromise;
  }

  function searchDocs(query) {
    if (!searchIndex) return [];
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const phrase = terms.join(" ");
    return searchIndex
      .map((page) => {
        if (!terms.every((term) => page.haystack.includes(term))) return null;
        const title = page.title.toLowerCase();
        let score = 0;
        if (title === phrase) score += 120;
        else if (title.includes(phrase)) score += 64;
        for (const term of terms) {
          if (title.includes(term)) score += 24;
          if (page.description.toLowerCase().includes(term)) score += 8;
          if (page.section.toLowerCase().includes(term)) score += 5;
          score += countHits(page.haystack, term);
        }
        return { ...page, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "zh-CN"))
      .slice(0, 8);
  }

  function makeExcerpt(page, terms) {
    const source = page.text || page.description;
    const lower = source.toLowerCase();
    let index = -1;
    for (const term of terms) {
      const found = lower.indexOf(term);
      if (found !== -1 && (index === -1 || found < index)) index = found;
    }
    if (index === -1) return page.description;
    const start = Math.max(0, index - 42);
    const end = Math.min(source.length, start + 148);
    return `${start > 0 ? "…" : ""}${source.slice(start, end)}${end < source.length ? "…" : ""}`;
  }

  function selectSearchResult(index) {
    const items = $$(".search-result", searchResults);
    if (!items.length) {
      searchState.selected = -1;
      return;
    }
    const next = (index + items.length) % items.length;
    searchState.selected = next;
    items.forEach((item, itemIndex) => {
      const selected = itemIndex === next;
      item.classList.toggle("is-selected", selected);
      item.setAttribute("aria-selected", String(selected));
    });
    items[next].scrollIntoView({ block: "nearest" });
  }

  function renderSearch() {
    if (!searchInput || !searchResults || !searchQuick) return;
    const query = searchInput.value.trim();
    searchState.results = [];
    searchState.selected = -1;
    searchState.terms = [];

    if (!query) {
      searchQuick.hidden = false;
      searchResults.hidden = true;
      searchResults.innerHTML = "";
      if (searchResultsLabel) searchResultsLabel.hidden = true;
      if (searchNoResults) searchNoResults.hidden = true;
      if (searchCount) searchCount.textContent = "";
      return;
    }

    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const results = searchDocs(query);
    searchState.results = results;
    searchState.terms = terms;
    searchQuick.hidden = true;
    searchResultsLabel.hidden = false;

    if (!results.length) {
      searchResults.hidden = true;
      searchResults.innerHTML = "";
      searchNoResults.hidden = false;
      searchCount.textContent = "0 个结果";
      return;
    }

    searchNoResults.hidden = true;
    searchResults.hidden = false;
    searchResults.innerHTML = results
      .map((page) => {
        const excerpt = makeExcerpt(page, terms);
        return (
          `<a class="search-result" href="${page.url}" role="option" aria-selected="false">` +
          `<span class="search-result__section">${escapeHtml(page.section)}</span>` +
          `<span class="search-result__title">${highlight(page.title, terms)}</span>` +
          `<p class="search-result__excerpt">${highlight(excerpt, terms)}</p>` +
          "</a>"
        );
      })
      .join("");
    const label = results.length === 1 ? "1 个结果" : `${results.length} 个结果`;
    searchCount.textContent = label;
    selectSearchResult(0);
  }

  async function openSearch() {
    if (!searchModal) return;
    closeMobileMenus();
    searchReturnFocus = document.activeElement;
    searchModal.hidden = false;
    body.classList.add("search-open");
    window.requestAnimationFrame(() => searchInput?.focus());
    try {
      await ensureSearchIndex();
    } catch {
      if (searchInput && searchInput.value.trim()) {
        searchNoResults.hidden = false;
        const title = $(".search-no-results__title");
        const hint = $(".search-no-results__hint");
        if (title) title.textContent = "搜索索引加载失败";
        if (hint) hint.textContent = "请刷新页面后重试，或直接使用左侧文档目录。";
      }
      return;
    }
    if (searchModal && !searchModal.hidden) renderSearch();
  }

  function closeSearch() {
    if (!searchModal || searchModal.hidden) return;
    searchModal.hidden = true;
    body.classList.remove("search-open");
    if (searchReturnFocus && typeof searchReturnFocus.focus === "function") {
      searchReturnFocus.focus({ preventScroll: true });
    }
  }

  $$("[data-search-open]").forEach((button) => {
    button.addEventListener("click", openSearch);
  });
  $$("[data-search-close]").forEach((button) => {
    button.addEventListener("click", closeSearch);
  });
  searchInput?.addEventListener("input", renderSearch);
  searchInput?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      selectSearchResult(searchState.selected + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      selectSearchResult(searchState.selected - 1);
    } else if (event.key === "Enter") {
      const chosen = searchState.results[searchState.selected] || searchState.results[0];
      if (chosen) {
        event.preventDefault();
        window.location.href = chosen.url;
      }
    }
  });
  searchResults?.addEventListener("mousemove", (event) => {
    const item = event.target.closest(".search-result");
    if (!item) return;
    const items = $$(".search-result", searchResults);
    const index = items.indexOf(item);
    if (index !== -1 && index !== searchState.selected) selectSearchResult(index);
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping =
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (searchModal && searchModal.hidden) openSearch();
      else closeSearch();
      return;
    }

    if (event.key === "/" && !isTyping && searchModal?.hidden) {
      event.preventDefault();
      openSearch();
      return;
    }

    if (event.key === "Escape") {
      if (searchModal && !searchModal.hidden) {
        closeSearch();
      } else {
        closeMobileMenus();
      }
      return;
    }

    if (event.key === "Tab" && searchModal && !searchModal.hidden) {
      const dialog = $(".search-dialog", searchModal);
      const focusable = $$("a[href], button:not([disabled]), input:not([disabled])", dialog).filter(
        (element) => element.offsetParent !== null
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 960) closeMobileMenus();
    if (searchModal && !searchModal.hidden && window.innerWidth > 960) {
      /* Keep the search open; only layout updates. */
    }
  });

  /* Reading progress, header state, and TOC scroll spy ------------------- */
  const header = $("[data-header]");
  const progressBar = $("[data-reading-progress]");
  const article = $("[data-article]");
  const tocLinks = $$("[data-toc-link]");
  const tocHeadings = tocLinks
    .map((link) => ({ link, heading: document.getElementById(link.dataset.tocLink) }))
    .filter((item) => item.heading);
  let activeTocId = "";
  let frameRequested = false;

  function updateScrollUi() {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    header?.classList.toggle("is-scrolled", scrollY > 10);

    if (progressBar && article) {
      const articleTop = article.getBoundingClientRect().top + scrollY;
      const start = articleTop - 140;
      const end = articleTop + article.offsetHeight - window.innerHeight + 160;
      const progress = end <= start ? 0 : clamp((scrollY - start) / (end - start), 0, 1);
      progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    if (tocHeadings.length) {
      const threshold = 122;
      let current = tocHeadings[0].heading.id;
      for (const item of tocHeadings) {
        if (item.heading.getBoundingClientRect().top <= threshold) current = item.heading.id;
        else break;
      }
      if (window.innerHeight + scrollY >= document.documentElement.scrollHeight - 3) {
        current = tocHeadings[tocHeadings.length - 1].heading.id;
      }
      if (current !== activeTocId) {
        activeTocId = current;
        tocLinks.forEach((link) => {
          const active = link.dataset.tocLink === current;
          link.classList.toggle("is-active", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      }
    }
  }

  function requestScrollUpdate() {
    if (frameRequested) return;
    frameRequested = true;
    window.requestAnimationFrame(() => {
      frameRequested = false;
      updateScrollUi();
    });
  }

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate);
  window.addEventListener("load", requestScrollUpdate);
  updateScrollUi();
})();
