import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "dist");

function parseArgs(argv) {
  const result = { host: "0.0.0.0", port: 8088 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--host" && argv[i + 1]) result.host = argv[++i];
    else if (arg === "--port" && argv[i + 1]) result.port = Number(argv[++i]);
    else if (arg.startsWith("--host=")) result.host = arg.slice("--host=".length);
    else if (arg.startsWith("--port=")) result.port = Number(arg.slice("--port=".length));
  }
  if (!Number.isInteger(result.port) || result.port < 1 || result.port > 65535) {
    throw new Error(`Invalid port: ${result.port}`);
  }
  return result;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

const args = parseArgs(process.argv.slice(2));
const BASE_PATH = (() => {
  const raw = String(process.env.DOCS_BASE_PATH || "/").trim();
  if (!raw || raw === "/") return "/";
  return `/${raw.replace(/^\/+|\/+$/g, "")}/`;
})();
const PUBLIC_PREFIX = BASE_PATH === "/" ? "" : BASE_PATH.slice(0, -1);

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    ...headers
  });
  res.end(body);
}

function resolveRequestPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return { error: 400 };
  }
  if (decoded.includes("\0")) return { error: 400 };
  const normalized = path.posix.normalize(decoded.replaceAll("\\", "/"));
  if (!normalized.startsWith("/")) return { error: 400 };
  const candidate = path.resolve(DIST, `.${normalized}`);
  if (candidate !== DIST && !candidate.startsWith(DIST + path.sep)) return { error: 403 };
  return { candidate };
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
    return;
  }

  let pathname;
  try {
    pathname = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    send(res, 400, "Bad Request");
    return;
  }

  if (pathname === "/healthz") {
    const body = JSON.stringify({
      ok: true,
      service: "jadeer-docs",
      time: new Date().toISOString()
    });
    send(res, 200, body, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    return;
  }

  let routedPath = pathname;
  if (BASE_PATH !== "/") {
    if (pathname === "/") {
      res.writeHead(302, { Location: BASE_PATH });
      res.end();
      return;
    }
    if (!pathname.startsWith(BASE_PATH)) {
      send(res, 404, "Not Found");
      return;
    }
    routedPath = `/${pathname.slice(BASE_PATH.length)}`;
  }

  const resolved = resolveRequestPath(routedPath);
  if (resolved.error) {
    send(res, resolved.error, resolved.error === 403 ? "Forbidden" : "Bad Request");
    return;
  }

  let filePath = resolved.candidate;
  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    stat = null;
  }

  if (stat?.isDirectory()) {
    if (!routedPath.endsWith("/")) {
      const query = req.url?.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
      res.writeHead(308, { Location: `${PUBLIC_PREFIX}${routedPath}/${query}` });
      res.end();
      return;
    }
    filePath = path.join(filePath, "index.html");
    try {
      stat = fs.statSync(filePath);
    } catch {
      stat = null;
    }
  } else if (stat?.isFile() && !path.extname(filePath) && routedPath !== "/") {
    // Clean URL fallback: /docs/route -> /docs/route/index.html.
    const htmlCandidate = path.join(filePath, "index.html");
    if (fs.existsSync(htmlCandidate)) {
      filePath = htmlCandidate;
      stat = fs.statSync(filePath);
    }
  }

  if (!stat?.isFile()) {
    const notFound = path.join(DIST, "404.html");
    if (fs.existsSync(notFound)) {
      const html = fs.readFileSync(notFound);
      res.writeHead(404, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": html.length,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache"
      });
      res.end(req.method === "HEAD" ? undefined : html);
    } else {
      send(res, 404, "Not Found");
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  const cacheControl =
    ext === ".html"
      ? "no-cache"
      : ext === ".json"
        ? "public, max-age=60"
        : "public, max-age=3600";

  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
  });

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) send(res, 500, "Internal Server Error");
    else res.destroy();
  });
  stream.pipe(res);
});

if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error("dist/index.html not found. Run `npm run build` first.");
  process.exit(1);
}

server.on("error", (error) => {
  console.error(`Server error: ${error.message}`);
  process.exit(1);
});

server.listen(args.port, args.host, () => {
  const addresses = [];
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const info of interfaces || []) {
      if (info.family === "IPv4" && !info.internal) addresses.push(info.address);
    }
  }
  console.log(`[jadeer-docs] listening on http://${args.host}:${args.port} (base ${BASE_PATH})`);
  console.log(`[jadeer-docs] local:   http://127.0.0.1:${args.port}`);
  for (const address of addresses) {
    console.log(`[jadeer-docs] network: http://${address}:${args.port}`);
  }
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
