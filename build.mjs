import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseFrontmatter, renderMarkdown } from "./src/markdown.mjs";
import { renderHomePage } from "./src/home.mjs";
import { renderDocsPage, renderNotFoundPage } from "./src/docs.mjs";
import { basePath, sectionOrder, site, sectionIntro } from "./site.config.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(ROOT, "content", "docs");
const SRC_DIR = path.join(ROOT, "src");
const DIST_DIR = path.join(ROOT, "dist");
const EXAMPLES_DIR = path.join(ROOT, "examples");

const LANGUAGE_SLUGS = new Set([
  "language-overview",
  "syntax-basics",
  "functions-null-safety",
  "types-collections",
  "classes",
  "generics-traits-interfaces",
  "exceptions-patterns",
  "async-signals",
  "stdlib",
  "annotations",
  "tutorial-wordcount"
]);

function activeNavFor(slug, data) {
  if (data.navKey) return data.navKey;
  if (LANGUAGE_SLUGS.has(slug)) return "language";
  if (slug === "native-runtime") return "runtime";
  if (slug === "selfhost-compiler") return "selfhost";
  if (slug === "roadmap") return "roadmap";
  return "docs";
}

function readExample(name) {
  return fs.readFileSync(path.join(EXAMPLES_DIR, name, "main.jde"), "utf8");
}

function loadDocs() {
  if (!fs.existsSync(CONTENT_DIR)) throw new Error(`Content directory not found: ${CONTENT_DIR}`);
  const filenames = fs
    .readdirSync(CONTENT_DIR)
    .filter((name) => name.endsWith(".md"))
    .sort();

  const pages = filenames.map((filename) => {
    const slug = filename === "index.md" ? "index" : filename.replace(/\.md$/, "");
    const raw = fs.readFileSync(path.join(CONTENT_DIR, filename), "utf8");
    const { data, body } = parseFrontmatter(raw);
    for (const required of ["title", "description", "section"]) {
      if (!data[required]) throw new Error(`${filename}: missing frontmatter field "${required}"`);
    }
    if (!sectionOrder.includes(data.section)) {
      throw new Error(`${filename}: unknown section "${data.section}"`);
    }
    const rendered = renderMarkdown(body);
    return {
      slug,
      url: slug === "index" ? "/docs/" : `/docs/${slug}/`,
      title: data.title,
      navTitle: data.navTitle || "",
      description: data.description,
      section: data.section,
      order: Number.parseInt(data.order || "99", 10),
      updated: data.updated || site.updated,
      activeNav: activeNavFor(slug, data),
      html: rendered.html,
      toc: rendered.toc,
      plain: rendered.plain,
      searchText: rendered.searchText,
      readingMinutes: rendered.readingMinutes
    };
  });

  pages.sort((a, b) => {
    const sectionDiff = sectionOrder.indexOf(a.section) - sectionOrder.indexOf(b.section);
    if (sectionDiff !== 0) return sectionDiff;
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title, "zh-CN");
  });
  return pages;
}

function prefixRootUrls(html) {
  if (basePath === "/") return html;
  return html.replace(/(\b(?:href|src)=")\/(?!\/)/g, (_match, attr) => `${attr}${basePath}`);
}

function publicUrl(route) {
  if (basePath === "/") return route;
  return `${basePath}${route.replace(/^\/+/, "")}`;
}

function writePage(route, html) {
  const targetDir = route === "/" ? DIST_DIR : path.join(DIST_DIR, route.replace(/^\/|\/$/g, ""));
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, "index.html"), prefixRootUrls(html), "utf8");
}

export function build() {
  const started = Date.now();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const pages = loadDocs();
  const groups = sectionOrder
    .map((title) => ({
      title,
      intro: sectionIntro[title] || "",
      pages: pages.filter((page) => page.section === title)
    }))
    .filter((group) => group.pages.length > 0);

  fs.cpSync(path.join(SRC_DIR, "assets"), path.join(DIST_DIR, "assets"), { recursive: true });

  const homeHtml = renderHomePage({
    samples: {
      greeter: readExample("home-greeter"),
      nullable: readExample("home-nullable"),
      match: readExample("home-match"),
      async: readExample("home-async")
    }
  });
  writePage("/", homeHtml);

  for (const page of pages) {
    const html = renderDocsPage({ page, groups, flatPages: pages });
    writePage(page.url, html);
  }

  fs.writeFileSync(
    path.join(DIST_DIR, "search-index.json"),
    JSON.stringify(
      pages.map((page) => ({
        title: page.title,
        section: page.section,
        url: publicUrl(page.url),
        description: page.description,
        headings: page.toc.map((item) => item.text),
        text: page.searchText.slice(0, 16000)
      }))
    ),
    "utf8"
  );
  fs.writeFileSync(path.join(DIST_DIR, "404.html"), prefixRootUrls(renderNotFoundPage()), "utf8");
  fs.writeFileSync(path.join(DIST_DIR, ".nojekyll"), "", "utf8");

  const elapsed = Date.now() - started;
  console.log(
    `Built ${pages.length + 1} pages + search index (${pages.length} docs, ${groups.length} sections, base ${basePath}) in ${elapsed} ms -> ${path.relative(process.cwd(), DIST_DIR) || "."}`
  );
  return pages;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  if (process.argv.includes("--watch")) {
    build();
    let timer = null;
    const rebuild = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          build();
        } catch (error) {
          console.error(error);
        }
      }, 160);
    };
    fs.watch(CONTENT_DIR, { recursive: true }, rebuild);
    fs.watch(SRC_DIR, { recursive: true }, rebuild);
    console.log("Watching content/ and src/ for changes...");
  } else {
    build();
  }
}
