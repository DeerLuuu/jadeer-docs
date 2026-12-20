function normalizeBasePath(value) {
  const trimmed = String(value || "/").trim();
  if (!trimmed || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

export const basePath = normalizeBasePath(process.env.DOCS_BASE_PATH);

export const site = {
  name: "Jadeer",
  title: "Jadeer 官方文档",
  tagline: "纯 native VM + 自举固定点",
  description:
    "Jadeer 官方中文文档：纯 native VM + 自举固定点、语言子集、标准库、原生工具链与路线图；无 Rust 实现。",
  version: "0.9.0-dev",
  statusLabel: "纯 native VM · 自举固定点",
  updated: "2026-12-21"
};

export const primaryNav = [
  { label: "首页", href: "/", key: "home" },
  { label: "文档", href: "/docs/", key: "docs" },
  { label: "语言指南", href: "/docs/language-overview/", key: "language" },
  { label: "运行时", href: "/docs/native-runtime/", key: "runtime" },
  { label: "自举", href: "/docs/selfhost-compiler/", key: "selfhost" },
  { label: "路线图", href: "/docs/roadmap/", key: "roadmap" }
];

export const sectionOrder = ["入门", "语言指南", "工程与参考"];

export const sectionIntro = {
  入门: "从构建工具链到运行第一个程序。",
  语言指南: "按主题掌握 Jadeer 的类型、对象模型与并发能力。",
    工程与参考: "深入工具与诊断、自举编译器内部、原生运行时与项目路线；全部基于公开的纯 native 版本。"
};

export const searchQuickLinks = [
  { label: "快速开始", hint: "构建并运行第一个程序", href: "/docs/getting-started/", icon: "rocket" },
  { label: "语言指南总览", hint: "纯 native 当前子集与真实边界", href: "/docs/language-overview/", icon: "book-open" },
  { label: "原生运行时", hint: "VM、Host Builtins 与 .jbc v2", href: "/docs/native-runtime/", icon: "cpu" },
  { label: "自举编译器", hint: "stage1 == stage2 == stage3 固定点已达成", href: "/docs/selfhost-compiler/", icon: "layers" },
  { label: "路线图与限制", hint: "当前可用能力与后续计划", href: "/docs/roadmap/", icon: "route" }
];
