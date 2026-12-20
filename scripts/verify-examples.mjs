import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLES = path.join(ROOT, "examples");
const exe = (name) => (process.platform === "win32" ? `${name}.exe` : name);

function findJadeerRoot() {
  const candidates = [
    process.env.JADEER_ROOT,
    path.resolve(ROOT, ".."),
    path.resolve(ROOT, "..", "jadeer"),
    ROOT
  ].filter(Boolean);
  for (const candidate of candidates) {
    const root = path.resolve(candidate);
    if (
      fs.existsSync(path.join(root, "compiler", "src", "main.jde")) &&
      fs.existsSync(path.join(root, "build", "selfhost", "stage1.jbc"))
    ) {
      return root;
    }
  }
  return path.resolve(ROOT, "..");
}

const JADEER_ROOT = findJadeerRoot();
const firstExisting = (candidates) => candidates.find((candidate) => candidate && fs.existsSync(candidate));
const VM =
  process.env.JADEER_VM ||
  firstExisting([
    path.join(JADEER_ROOT, "runtime-native", "out", "build", "x64-Debug", exe("jadeer-vm")),
    path.join(JADEER_ROOT, "build", "Release", exe("jadeer-vm")),
    path.join(JADEER_ROOT, "build", exe("jadeer-vm"))
  ]);
const JBC =
  process.env.JADEER_JBC ||
  firstExisting([
    path.join(JADEER_ROOT, "runtime-native", "out", "build", "x64-Debug", exe("jadeer-jbc")),
    path.join(JADEER_ROOT, "build", "Release", exe("jadeer-jbc")),
    path.join(JADEER_ROOT, "build", exe("jadeer-jbc"))
  ]);
const STAGE1 = path.join(JADEER_ROOT, "build", "selfhost", "stage1.jbc");

for (const [label, file] of [
  ["jadeer-vm", VM],
  ["jadeer-jbc", JBC],
  ["自举编译器种子", STAGE1]
]) {
  if (!file) {
    console.error(`${label} 未找到。请先构建 native 工具并设置 JADEER_ROOT 指向公开 Jadeer 仓库（不需要 Rust）。`);
    console.error("例如：$env:JADEER_ROOT = 'S:\\jadeer'");
    process.exit(1);
  }
}

// 只有当前公开子集中可运行、并由本仓库 native 自举链路实际验证过的示例保留在这里。
const cases = [
  { name: "hello", expect: "Hello, Jadeer!" },
  { name: "home-greeter", expect: "Hello, Jadeer" },
  { name: "home-inherit", expect: "dog dog 4 1" },
  { name: "home-bytes", expect: "3 18027876433081418475" },
  { name: "args-demo", args: ["alpha", "beta"], expect: "收到 2 个参数\nalpha\nbeta" },
  { name: "fs-demo", cwd: "temp", expect: "11\nhello\nworld" },
  { name: "std-bytes-bits", cwd: "temp", expect: "4 4 65 228 184 173\n8 0 63" },
  { name: "std-bytes-hash", expect: "3 65 66 67\n18027876433081418475\n14695981039346656037" },
  { name: "tutorial-checksum", expect: "bytes: 6\nfnv1a64: 13532235369393708708\ncopy same: true" }
];

const normalize = (text) =>
  String(text)
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();

const problems = [];
const known = new Set(cases.map((item) => item.name));
const actualDirs = fs
  .readdirSync(EXAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
for (const directory of actualDirs) {
  if (!known.has(directory)) problems.push(`unlisted example directory: examples/${directory}`);
}

let validated = 0;
for (const testCase of cases) {
  const directory = path.join(EXAMPLES, testCase.name);
  const entry = path.join(directory, "main.jde");
  if (!fs.existsSync(entry)) {
    problems.push(`missing example source: examples/${testCase.name}/main.jde`);
    continue;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-example-"));
  const image = path.join(work, `${testCase.name}.jbc`);
  const nested = fs
    .readdirSync(directory, { withFileTypes: true })
    .some((item) => item.isDirectory());
  try {
    const compileArgs = [
      STAGE1,
      "--entry", "main",
      "--max-steps", "unlimited",
      "--max-depth", "unlimited",
      "--max-stack-slots", "unlimited",
      "--",
      entry,
      "--emit-jbc", image
    ];
    if (nested) compileArgs.push("--sema-root", directory);
    const compile = spawnSync(VM, compileArgs, {
      cwd: JADEER_ROOT,
      encoding: "utf8",
      timeout: 180000,
      maxBuffer: 16 * 1024 * 1024
    });
    const compileOut = normalize(`${compile.stdout || ""}\n${compile.stderr || ""}`);
    if (compile.error || compile.status !== 0 || !compileOut.includes("JBC: wrote") || !fs.existsSync(image)) {
      problems.push(
        `${testCase.name}: selfhost compile failed (exit ${compile.status})\n${compileOut.slice(-2000)}`
      );
      continue;
    }

    const validate = spawnSync(JBC, ["validate", image], {
      encoding: "utf8",
      timeout: 30000
    });
    if (validate.error || validate.status !== 0) {
      problems.push(
        `${testCase.name}: jadeer-jbc validate failed (exit ${validate.status})\n${normalize(`${validate.stdout || ""}\n${validate.stderr || ""}`)}`
      );
      continue;
    }
    validated += 1;

    const runCwd = testCase.cwd === "temp" ? work : JADEER_ROOT;
    const runArgs = [image, ...(testCase.args ? ["--", ...testCase.args] : [])];
    const run = spawnSync(VM, runArgs, {
      cwd: runCwd,
      encoding: "utf8",
      timeout: 30000,
      maxBuffer: 8 * 1024 * 1024
    });
    if (run.error || run.status !== 0) {
      problems.push(
        `${testCase.name}: jadeer-vm run failed (exit ${run.status})\n${normalize(`${run.stdout || ""}\n${run.stderr || ""}`).slice(-2000)}`
      );
      continue;
    }
    const actual = normalize(run.stdout);
    const expected = normalize(testCase.expect);
    if (actual !== expected) {
      problems.push(`${testCase.name}: output mismatch\n--- expected ---\n${expected}\n--- actual ---\n${actual}`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (problems.length) {
  console.error(`Example verification failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`\n- ${problem}`);
  process.exit(1);
}

console.log(
  `OK: ${cases.length} examples — compiled by selfhost stage1 (native jadeer-vm), validated by jadeer-jbc (${validated} valid), and outputs matched jadeer-vm exactly. No Rust used.`
);
