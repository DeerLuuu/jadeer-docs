function normalizeBasePath(value) {
  const trimmed = String(value || "/").trim();
  if (!trimmed || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

export const basePath = normalizeBasePath(process.env.DOCS_BASE_PATH);

export const site = {
  name: "Jadeer",
  title: "Jadeer 官方文档",
  tagline: "面向本地软件的静态类型编程语言",
  description:
    "Jadeer 官方中文文档：语言指南、快速开始、可运行示例与教程，以及编译器、运行时和 jadeer.godot / jadeer-ecs / jadeer-collections / jadeer-pathfinding / jadeer-navigation 扩展库参考。",
  version: "1.0.0",
  statusLabel: "文档",
  updated: "2026-12-29"
};

export const primaryNav = [
  { label: "首页", href: "/", key: "home" },
  { label: "文档", href: "/docs/", key: "docs" },
  { label: "语言指南", href: "/docs/language-overview/", key: "language" },
  { label: "示例", href: "/docs/#示例", key: "docs" },
  { label: "参考", href: "/docs/cli-diagnostics/", key: "docs" },
  { label: "路线图", href: "/docs/roadmap/", key: "roadmap" }
];

export const sectionOrder = ["入门", "语言指南", "示例", "工程与参考"];

export const sectionIntro = {
  入门: "从零开始，把第一个程序跑起来。",
  语言指南: "按主题讲解 Jadeer 的语法、类型与容器，每页都有可运行的示例。",
  示例: "完整桌面应用与可选扩展库的渐进教程，所有代码都可以直接运行。",
  工程与参考: "命令行工具、编译器与运行时的参考资料。"
};

export const searchQuickLinks = [
  { label: "快速开始", hint: "构建并运行第一个程序", href: "/docs/getting-started/", icon: "rocket" },
  { label: "基础语法", hint: "缩进、变量、运算符与控制流", href: "/docs/syntax-basics/", icon: "book-open" },
  { label: "类型与容器", hint: "Array、Dictionary、Set 与 Tuple", href: "/docs/types-collections/", icon: "layers" },
  { label: "教程：词频统计", hint: "一步一步写出一个实用的小工具", href: "/docs/tutorial-wordcount/", icon: "route" },
  { label: "示例与扩展教程", hint: "桌面应用、ECS、寻路与导航", href: "/docs/#示例", icon: "sparkles" },
  { label: "路线图与限制", hint: "什么能用，什么还不能", href: "/docs/roadmap/", icon: "info" }
];
