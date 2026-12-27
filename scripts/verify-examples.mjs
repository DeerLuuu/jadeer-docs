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
  ["编译器镜像 build/selfhost/stage1.jbc", STAGE1]
]) {
  if (!file) {
    console.error(`未找到 ${label}。`);
    console.error("请先构建原生工具，并设置 JADEER_ROOT 指向 Jadeer 仓库，例如：$env:JADEER_ROOT = 'S:\\jadeer'");
    process.exit(1);
  }
}

// 文档中出现的每一个示例。expect 必须是实际运行的输出。
const cases = [
  { name: "hello", expect: "Hello, Jadeer!" },
  { name: "home-greeter", expect: "你好, Jadeer" },
  { name: "home-inherit", expect: "汪\n4" },
  { name: "home-counts", expect: "小明 2\n小红 1" },
  { name: "home-bytes", expect: "3 18027876433081418475" },
  {
    name: "range-demo",
    expect: "5 range(0, 5)\n1\n3\n5\n7\n9\nrange(10, 0, -4)\n1000000000000"
  },
  {
    name: "collections-demo",
    expect: "[1, 2, 3]\n[1, 2, 3] [1, 2, 99]\n{'x': 1, 'y': 2, 'z': 30}\n{'x': 1, 'y': 20, 'z': 30}\nHello, Jadeer HELLO, JADEER 7\n['a', 'b', 'c']"
  },
  {
    name: "closures-demo",
    expect: "11 12\n5\n0\n10\n20"
  },
  {
    name: "generics-demo",
    expect: "42\nempty\n[demo]"
  },
  {
    name: "exceptions-demo",
    expect: "12 -> 12\nchecked 12\n0 -> error: must be positive: 0\nchecked 0\n7 -> 7\nchecked 7"
  },
  { name: "args-demo", args: ["alpha", "beta"], expect: "收到 2 个参数\nalpha\nbeta" },
  { name: "fs-demo", cwd: "temp", expect: "11\nhello\nworld" },
  { name: "std-bytes-bits", cwd: "temp", expect: "4 4 65 228 184 173\n8 0 63" },
  { name: "std-bytes-hash", expect: "3 65 66 67\n18027876433081418475\n14695981039346656037" },
  { name: "tutorial-wordcount", files: ["sample.txt"], args: ["sample.txt"], expect: "the 3\nquick 1\nbrown 1\nfox 1\nlazy 1\ndog 1\nend 1" },
  { name: "tutorial-wordcount", label: "tutorial-wordcount (threshold)", files: ["sample.txt"], args: ["sample.txt", "2"], expect: "the 3" },
  { name: "tutorial-wordcount", label: "tutorial-wordcount (no args)", expect: "用法：wordcount <文件> [最少次数]" },
  // 异步：参考页与教程 7 的示例,
  { name: "async-hello", expect: "hello jadeer" },
  { name: "async-event-loop", expect: "A1\nB1\nT1\nM\nT2\nB2\nA2" },
  { name: "tutorial-async-hello", expect: "HELLO" },
  { name: "tutorial-async-timers", expect: "stats start\nstats done\nindex start\nindex done\n---\nstats start\nindex start\nindex done\nstats done" },
  { name: "tutorial-async-pipeline", expect: "produced the\nconsumed the\nproduced quick\nconsumed quick\nproduced brown\nconsumed brown\ndone 3 ['the', 'quick', 'brown']" },
  { name: "tutorial-async-retry", expect: "retry: attempt 1 failed\nretry: attempt 2 failed\npayload" },
  { name: "tutorial-async-failure", expect: "checked task failed: flaky failed\nok\nmain done" },
  { name: "tutorial-async-wordlab", files: ["chapter1.txt","chapter2.txt","chapter3.txt"], expect: "done chapter3.txt 3\ndone chapter2.txt 3\ndone chapter1.txt 4\nbrown 1\ndog 2\nend 1\nfox 1\nlazy 1\nquick 2\nthe 3" }
];

const normalize = (text) =>
  String(text)
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();

// 同一个示例可能对应多个运行用例，编译结果缓存在这里，避免重复编译。
const compileCache = new Map();
const compileWork = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-compile-"));
function compile(directory) {
  if (compileCache.has(directory)) return compileCache.get(directory);
  const entry = path.join(directory, "main.jde");
  const image = path.join(compileWork, `${path.basename(directory)}.jbc`);
  const compileResult = spawnSync(
    VM,
    [
      STAGE1,
      "--entry", "main",
      "--max-steps", "unlimited",
      "--max-depth", "unlimited",
      "--max-stack-slots", "unlimited",
      "--",
      entry,
      "--emit-jbc", image
    ],
    { cwd: JADEER_ROOT, encoding: "utf8", timeout: 180000, maxBuffer: 16 * 1024 * 1024 }
  );
  const output = normalize(`${compileResult.stdout || ""}\n${compileResult.stderr || ""}`);
  const ok =
    !compileResult.error &&
    compileResult.status === 0 &&
    output.includes("JBC: wrote") &&
    fs.existsSync(image) &&
    fs.statSync(image).size > 0;
  const result = { ok, image, output };
  compileCache.set(directory, result);
  return result;
}

const problems = [];
const known = new Set(cases.map((item) => item.name));
const actualDirs = fs
  .readdirSync(EXAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
for (const directory of actualDirs) {
  if (!known.has(directory)) problems.push(`未在验证列表中登记的示例目录：examples/${directory}`);
}

let validated = 0;
for (const testCase of cases) {
  const label = testCase.label || testCase.name;
  const directory = path.join(EXAMPLES, testCase.name);
  if (!fs.existsSync(path.join(directory, "main.jde"))) {
    problems.push(`缺少示例源文件：examples/${testCase.name}/main.jde`);
    continue;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-example-"));
  try {
    const built = compile(directory);
    if (!built.ok) {
      problems.push(`${label}: 编译失败\n${built.output.slice(-1500)}`);
      continue;
    }

    const validate = spawnSync(JBC, ["validate", built.image], { encoding: "utf8", timeout: 30000 });
    if (validate.error || validate.status !== 0) {
      problems.push(`${label}: jadeer-jbc validate 失败\n${normalize(`${validate.stdout || ""}\n${validate.stderr || ""}`)}`);
      continue;
    }
    validated += 1;

    for (const extra of testCase.files || []) {
      fs.copyFileSync(path.join(directory, extra), path.join(work, extra));
    }
    const run = spawnSync(VM, [built.image, ...(testCase.args ? ["--", ...testCase.args] : [])], {
      cwd: work,
      encoding: "utf8",
      timeout: 30000,
      maxBuffer: 8 * 1024 * 1024
    });
    if (run.error || run.status !== 0) {
      problems.push(`${label}: 运行失败 (exit ${run.status})\n${normalize(`${run.stdout || ""}\n${run.stderr || ""}`).slice(-1500)}`);
      continue;
    }
    const actual = normalize(run.stdout);
    const expected = normalize(testCase.expect);
    if (actual !== expected) {
      problems.push(`${label}: 输出不一致\n--- 期望 ---\n${expected}\n--- 实际 ---\n${actual}`);
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (problems.length) {
  console.error(`示例验证失败（${problems.length} 个问题）：`);
  for (const problem of problems) console.error(`\n- ${problem}`);
  fs.rmSync(compileWork, { recursive: true, force: true });
  process.exit(1);
}

fs.rmSync(compileWork, { recursive: true, force: true });
console.log(
  `OK: ${cases.length} 个示例全部通过 —— 均由 stage1.jbc 编译、jadeer-jbc 校验（${validated} 个合法镜像），输出与 jadeer-vm 实际运行结果逐字一致。`
);
