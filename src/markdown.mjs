import { Marked } from "marked";
import { icon } from "./icons.mjs";
import { escapeHtml, highlightCode } from "./highlight.mjs";

const CALLOUT_META = {
  note: { icon: "info", label: "说明" },
  info: { icon: "info", label: "补充" },
  tip: { icon: "lightbulb", label: "提示" },
  warning: { icon: "alert-triangle", label: "注意" },
  danger: { icon: "octagon-alert", label: "重要" },
  status: { icon: "flag", label: "状态" }
};

export function parseFrontmatter(raw) {
  const input = raw.replace(/\r\n/g, "\n");
  if (!input.startsWith("---\n")) {
    return { data: {}, body: input };
  }
  const end = input.indexOf("\n---", 4);
  if (end === -1) return { data: {}, body: input };
  const header = input.slice(4, end).trim();
  const data = {};
  for (const line of header.split("\n")) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).replaceAll('\\"', '"').replaceAll("\\'", "'");
    }
    data[key] = value;
  }
  const body = input.slice(end + 4).replace(/^\n+/, "");
  return { data, body };
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72);
}

function inlineText(tokens) {
  if (!Array.isArray(tokens)) return "";
  return tokens
    .map((token) => {
      if (!token) return "";
      if (token.type === "text" || token.type === "escape") return token.text || "";
      if (token.type === "codespan") return token.text || "";
      if (token.type === "br") return " ";
      if (token.type === "image") return token.text || "";
      if (Array.isArray(token.tokens)) return inlineText(token.tokens);
      return token.text || "";
    })
    .join("");
}

function decodeEntities(text) {
  return text
    .replaceAll("&nbsp;", " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

export function htmlToPlainText(html) {
  return decodeEntities(
    html
      .replace(/<a class="heading-anchor"[^>]*>[\s\S]*?<\/a>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<\/(?:p|li|h[1-6]|tr|pre|blockquote|div)>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function readingMinutes(plain) {
  const cjk = (plain.match(/[\p{Script=Han}]/gu) || []).length;
  const words = (plain.replace(/[\p{Script=Han}]/gu, " ").match(/[A-Za-z0-9_]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 320 + words / 180));
}

export function renderCodeBlock(code, info = "") {
  const trimmed = String(info || "").trim();
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const language = tokens[0] || "text";
  const titleMatch = trimmed.match(/(?:title|file)="([^"]+)"/);
  const title = titleMatch ? titleMatch[1] : "";
  const highlighted = highlightCode(code, language);

  return [
    `<figure class="code-block" data-language="${escapeHtml(highlighted.className)}">`,
    '<figcaption class="code-block__bar">',
    '<span class="code-block__dots" aria-hidden="true"><i></i><i></i><i></i></span>',
    title
      ? `<span class="code-block__title">${escapeHtml(title)}</span>`
      : `<span class="code-block__title">${escapeHtml(highlighted.label)}</span>`,
    title ? `<span class="code-block__lang">${escapeHtml(highlighted.label)}</span>` : "",
    `<button class="copy-button" type="button" data-copy aria-label="复制代码" title="复制代码">${icon("copy", { size: 15 })}<span class="copy-button__label">复制</span></button>`,
    "</figcaption>",
    `<pre tabindex="0"><code class="hljs language-${escapeHtml(highlighted.className)}">${highlighted.html}</code></pre>`,
    "</figure>"
  ].join("");
}

function extractCallouts(source) {
  const lines = source.split("\n");
  const slots = [];
  const kept = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      kept.push(line);
      continue;
    }
    const open = !inFence && line.match(/^:::(note|tip|warning|danger|status|info)(?:[ \t]+(.+?))?\s*$/);
    if (open) {
      let end = i + 1;
      while (end < lines.length && !/^:::\s*$/.test(lines[end])) end += 1;
      if (end < lines.length) {
        slots.push({
          type: open[1],
          title: open[2] || CALLOUT_META[open[1]].label,
          body: lines.slice(i + 1, end).join("\n")
        });
        kept.push(`<div data-jadeer-slot="${slots.length - 1}"></div>`);
        i = end;
        continue;
      }
    }
    kept.push(line);
  }
  return { source: kept.join("\n"), slots };
}

// Keep dense Markdown authored without blank lines around block constructs
// parseable by CommonMark/GFM. In particular, a fenced code block immediately
// following a paragraph line can otherwise be swallowed into that paragraph.
function normalizeBlockSpacing(source) {
  const lines = String(source).replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inFence = false;
  let previousWasTableRow = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = /^\s*(```|~~~)/.test(line);
    const previousIsBlank = out.length === 0 || out[out.length - 1].trim() === "";

    if (fence) {
      if (!inFence) {
        if (!previousIsBlank) out.push("");
        out.push(line);
        inFence = true;
      } else {
        out.push(line);
        inFence = false;
        if (i + 1 < lines.length && lines[i + 1].trim() !== "") out.push("");
      }
      previousWasTableRow = false;
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    const isCalloutOpen = /^:::(note|tip|warning|danger|status|info)(?:\s|$)/.test(line);
    const isCalloutClose = /^:::\s*$/.test(line);
    const isHeading = /^#{1,6}\s/.test(line);
    const isTableRow = /^\|.*\|/.test(line);
    const isTableStart = isTableRow && !previousWasTableRow;
    const needsLeadingBlank = isCalloutOpen || isHeading || isTableStart;

    if (needsLeadingBlank && !previousIsBlank) out.push("");
    out.push(line);
    if (isCalloutClose && i + 1 < lines.length && lines[i + 1].trim() !== "") out.push("");
    previousWasTableRow = isTableRow;
  }
  return out.join("\n");
}

function renderInternal(source, { collectToc }) {
  const toc = [];
  const usedIds = new Map();
  const { source: withoutCallouts, slots } = extractCallouts(normalizeBlockSpacing(source));

  const md = new Marked({
    gfm: true,
    breaks: false,
    headerIds: false,
    mangle: false
  });

  md.use({
    renderer: {
      code(token) {
        return renderCodeBlock(token.text, token.lang || "");
      },
      heading(token) {
        const inner = this.parser.parseInline(token.tokens || []);
        const rawText = token.text || inlineText(token.tokens);
        const base = slugify(rawText) || `section-${toc.length + 1}`;
        const count = usedIds.get(base) || 0;
        const id = count === 0 ? base : `${base}-${count + 1}`;
        usedIds.set(base, count + 1);
        const level = Math.min(6, Math.max(1, token.depth || 2));
        if (collectToc && (level === 2 || level === 3)) {
          toc.push({ id, text: rawText.replace(/`/g, ""), depth: level });
        }
        if (level <= 2) {
          return `<h${level} id="${escapeHtml(id)}">${inner}<a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="链接到本节">#</a></h${level}>`;
        }
        return `<h${level} id="${escapeHtml(id)}">${inner}</h${level}>`;
      }
    }
  });

  let html = md.parse(withoutCallouts);

  slots.forEach((slot, index) => {
    const inner = renderInternal(slot.body, { collectToc: false }).html;
    const meta = CALLOUT_META[slot.type] || CALLOUT_META.note;
    const callout = [
      `<div class="callout callout--${slot.type}" role="note">`,
      `<span class="callout__icon">${icon(meta.icon, { size: 19 })}</span>`,
      `<div class="callout__body"><p class="callout__title">${escapeHtml(slot.title)}</p>${inner}</div>`,
      "</div>"
    ].join("");
    const slotPattern = new RegExp(`(?:<p>)?<div data-jadeer-slot="${index}"></div>(?:</p>)?`);
    html = html.replace(slotPattern, () => callout);
  });

  html = html.replace(
    /<a href="(https?:\/\/[^"]+)"([^>]*)>/g,
    (match, href, rest) => {
      if (rest.includes("target=")) return match;
      return `<a href="${href}"${rest} target="_blank" rel="noopener noreferrer">`;
    }
  );
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
  return { html, toc };
}

export function renderMarkdown(source) {
  const { html, toc } = renderInternal(source, { collectToc: true });
  const plain = htmlToPlainText(html);
  const searchText = htmlToPlainText(html.replace(/<figure class="code-block"[^>]*>[\s\S]*?<\/figure>/g, " "));
  return {
    html,
    toc,
    plain,
    searchText,
    readingMinutes: readingMinutes(plain)
  };
}
