import hljs from "highlight.js/lib/core";
import c from "highlight.js/lib/languages/c";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import powershell from "highlight.js/lib/languages/powershell";
import rust from "highlight.js/lib/languages/rust";

const KEYWORDS = [
  "func", "class", "extends", "uses", "implements", "trait", "interface", "enum",
  "abstract", "signal", "var", "const", "static", "if", "elif", "else", "for",
  "while", "break", "continue", "return", "pass", "match", "case", "with", "try",
  "except", "finally", "raise", "import", "from", "as", "out", "async", "await",
  "not", "and", "or", "in", "is"
];

const TYPES = [
  "int", "float", "bool", "String", "void", "any", "Object", "Array", "Dictionary",
  "Tuple", "Set", "Range", "Callable", "Task", "Iterable", "Iterator", "Tensor",
  "LLM", "Vector2", "Vector3", "Vector4", "Vector2i", "Vector3i", "Vector4i",
  "Transform2D", "Transform3D", "Color", "Rect2", "Quaternion", "Basis",
  "BaseException", "Exception", "ValueError", "TypeError", "KeyError", "IndexError",
  "RuntimeError", "StopIteration", "ZeroDivisionError", "FileNotFoundError", "OSError",
  "TimeoutError", "ConnectionError", "PermissionError", "NotImplementedError",
  "AssertionError", "AttributeError", "NameError", "EOFError", "CancelledError"
];

function jadeer(hljsInstance) {
  return {
    name: "Jadeer",
    aliases: ["jde"],
    keywords: {
      keyword: KEYWORDS,
      type: TYPES,
      literal: ["true", "false", "null", "self", "super"],
      built_in: ["print", "len", "assert", "range", "read_text", "write_text", "args", "prompt", "new"]
    },
    contains: [
      {
        scope: "comment",
        begin: /##/,
        end: /$/,
        contains: [{ scope: "doctag", begin: /@[A-Za-z_]\w*/ }]
      },
      hljsInstance.COMMENT(/#/, /$/, { relevance: 0 }),
      {
        scope: "string",
        begin: /"""|'''/,
        end: /"""|'''/,
        contains: [{ begin: /\\./ }]
      },
      {
        scope: "string",
        begin: /"/,
        end: /"/,
        illegal: /\n/,
        contains: [{ begin: /\\./ }]
      },
      {
        scope: "string",
        begin: /'/,
        end: /'/,
        illegal: /\n/,
        contains: [{ begin: /\\./ }]
      },
      {
        scope: "meta",
        begin: /@[A-Za-z_]\w*/
      },
      {
        begin: [/\b(?:class|trait|interface|enum)\b/, /\s+/, /[A-Za-z_]\w*/],
        beginScope: { 1: "keyword", 3: "title.class" },
        relevance: 0
      },
      {
        begin: [/\bfunc\b/, /\s+/, /[A-Za-z_]\w*/],
        beginScope: { 1: "keyword", 3: "title.function" },
        relevance: 0
      },
      {
        scope: "number",
        begin: /\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d[\d_]*)?)\b/,
        relevance: 0
      }
    ]
  };
}

hljs.registerLanguage("jadeer", jadeer);
hljs.registerLanguage("powershell", powershell);
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("json", json);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("c", c);

const languageMeta = {
  jadeer: { label: "Jadeer", className: "jadeer" },
  jde: { label: "Jadeer", className: "jadeer" },
  powershell: { label: "PowerShell", className: "powershell" },
  ps1: { label: "PowerShell", className: "powershell" },
  pwsh: { label: "PowerShell", className: "powershell" },
  bash: { label: "Shell", className: "bash" },
  sh: { label: "Shell", className: "bash" },
  shell: { label: "Shell", className: "bash" },
  json: { label: "JSON", className: "json" },
  rust: { label: "Rust", className: "rust" },
  c: { label: "C", className: "c" },
  text: { label: "输出", className: "text" },
  output: { label: "输出", className: "text" },
  console: { label: "终端", className: "text" },
  plaintext: { label: "文本", className: "text" },
  "": { label: "文本", className: "text" }
};

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function highlightCode(code, language = "text") {
  const key = String(language || "text").trim().toLowerCase();
  const meta = languageMeta[key] || {
    label: key.charAt(0).toUpperCase() + key.slice(1),
    className: key.replace(/[^a-z0-9_-]/g, "") || "text"
  };

  if (meta.className === "text" || !hljs.getLanguage(key)) {
    return { html: escapeHtml(code), ...meta };
  }

  try {
    return {
      html: hljs.highlight(code, { language: key, ignoreIllegals: true }).value,
      ...meta
    };
  } catch {
    return { html: escapeHtml(code), ...meta };
  }
}
