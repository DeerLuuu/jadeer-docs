import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { basePath } from "../site.config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const errors = [];
const warnings = [];

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function routeToFile(pathname) {
  const clean = pathname.replace(/^\/+/, "");
  const target = path.join(DIST, clean);
  if (pathname.endsWith("/")) return path.join(target, "index.html");
  if (fs.existsSync(target) && fs.statSync(target).isFile()) return target;
  const indexFile = path.join(target, "index.html");
  if (fs.existsSync(indexFile)) return indexFile;
  return target;
}

function fileToRoute(file) {
  const rel = path.relative(DIST, file).replaceAll("\\", "/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length)}`;
  return `/${rel}`;
}

function stripBasePath(pathname) {
  if (basePath === "/") return pathname;
  if (pathname === basePath.slice(0, -1)) return "/";
  if (pathname.startsWith(basePath)) return `/${pathname.slice(basePath.length)}`;
  return null;
}

function decodeHtml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

if (!fs.existsSync(DIST)) {
  console.error("dist/ does not exist. Run `npm run build` first.");
  process.exit(1);
}

const allFiles = walk(DIST);
const htmlFiles = allFiles.filter((file) => file.endsWith(".html"));
const htmlCache = new Map();

function getIds(file) {
  if (!htmlCache.has(file)) {
    const html = fs.readFileSync(file, "utf8");
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => decodeHtml(match[1]));
    htmlCache.set(file, { html, ids: new Set(ids) });
  }
  return htmlCache.get(file);
}

let linkCount = 0;
const externalHosts = new Set();

for (const file of htmlFiles) {
  const { html, ids: ownIds } = getIds(file);
  const rel = path.relative(DIST, file).replaceAll("\\", "/");
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${rel}: missing <title>`);
  if (!/<meta name="description" content="[^"]+"/.test(html)) errors.push(`${rel}: missing meta description`);
  if (!/<html lang="zh-CN"/.test(html)) errors.push(`${rel}: missing lang attribute`);
  if (!/<main[ >]/.test(html)) errors.push(`${rel}: missing <main>`);

  const attrs = html.matchAll(/\s(href|src)="([^"]*)"/g);
  for (const match of attrs) {
    const kind = match[1];
    const raw = decodeHtml(match[2]).trim();
    if (!raw) {
      errors.push(`${rel}: empty ${kind}`);
      continue;
    }
    if (/^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    if (/^https?:\/\//i.test(raw)) {
      try {
        externalHosts.add(new URL(raw).hostname);
      } catch {
        errors.push(`${rel}: invalid external URL ${raw}`);
      }
      continue;
    }
    if (/^\/\//.test(raw)) {
      errors.push(`${rel}: protocol-relative URL is not allowed: ${raw}`);
      continue;
    }
    linkCount += 1;

    let url;
    try {
      url = new URL(raw, `http://site.local${fileToRoute(file)}`);
    } catch {
      errors.push(`${rel}: cannot parse ${kind}="${raw}"`);
      continue;
    }

    let pathname = decodeURIComponent(url.pathname);
    if (raw.startsWith("/")) {
      const stripped = stripBasePath(pathname);
      if (stripped === null) {
        errors.push(`${rel}: internal ${kind} "${raw}" is outside DOCS_BASE_PATH "${basePath}"`);
        continue;
      }
      pathname = stripped;
    }
    const targetFile = routeToFile(pathname);
    if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
      errors.push(`${rel}: broken ${kind} "${raw}" -> ${path.relative(DIST, targetFile)}`);
      continue;
    }

    if (url.hash && targetFile.endsWith(".html")) {
      let fragment;
      try {
        fragment = decodeURIComponent(url.hash.slice(1));
      } catch {
        fragment = url.hash.slice(1);
      }
      const targetIds = targetFile === file ? ownIds : getIds(targetFile).ids;
      if (fragment && !targetIds.has(fragment)) {
        errors.push(`${rel}: missing anchor "#${fragment}" in ${path.relative(DIST, targetFile)}`);
      }
    }
  }

  // Catch duplicate IDs that would break TOC and anchor navigation.
  const idMatches = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => decodeHtml(match[1]));
  const seen = new Set();
  for (const id of idMatches) {
    if (seen.has(id)) errors.push(`${rel}: duplicate id "${id}"`);
    seen.add(id);
  }
}

for (const required of [
  "index.html",
  "404.html",
  "search-index.json",
  "assets/styles.css",
  "assets/app.js",
  "assets/favicon.svg",
  "docs/index.html",
  "docs/getting-started/index.html",
  "docs/native-runtime/index.html",
  "docs/roadmap/index.html"
]) {
  if (!fs.existsSync(path.join(DIST, required))) errors.push(`missing required artifact: ${required}`);
}

const searchIndex = JSON.parse(fs.readFileSync(path.join(DIST, "search-index.json"), "utf8"));
if (!Array.isArray(searchIndex) || searchIndex.length < 15) {
  errors.push(`search-index.json has an unexpected size: ${searchIndex?.length}`);
}
for (const entry of searchIndex) {
  for (const key of ["title", "section", "url", "description", "text"]) {
    if (!entry[key]) errors.push(`search index entry ${entry.url || "(unknown)"} missing ${key}`);
  }
  const stripped = entry.url.startsWith("/") ? stripBasePath(entry.url) : null;
  if (stripped === null || !fs.existsSync(routeToFile(stripped))) {
    errors.push(`search index URL not built or outside base path: ${entry.url}`);
  }
  if (entry.text.length < 120) warnings.push(`search index entry ${entry.url} is very short`);
}

const allowedExternalHosts = new Set();
for (const host of externalHosts) {
  if (!allowedExternalHosts.has(host)) {
    warnings.push(`external link host present: ${host}`);
  }
}

if (warnings.length) {
  console.log(`Warnings (${warnings.length}):`);
  for (const warning of warnings) console.log(`  - ${warning}`);
}

if (errors.length) {
  console.error(`\nLink/artifact check failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `OK: ${htmlFiles.length} HTML pages, ${linkCount} internal links/assets, ${searchIndex.length} search entries — all targets and anchors resolved.`
);
