import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLES = path.join(ROOT, "examples");
function findJadeerRoot() {
  const candidates = [
    process.env.JADEER_ROOT,
    path.resolve(ROOT, ".."),
    path.resolve(ROOT, "..", "jadeer"),
    ROOT
  ].filter(Boolean);
  for (const candidate of candidates) {
    const root = path.resolve(candidate);
    if (fs.existsSync(path.join(root, "runtime", "Cargo.toml")) || fs.existsSync(path.join(root, "compiler", "src", "main.jde"))) {
      return root;
    }
  }
  return path.resolve(ROOT, "..");
}
const JADEER_ROOT = findJadeerRoot();
const CLI =
  process.env.JADEER_CLI ||
  path.join(JADEER_ROOT, "runtime", "target", "debug", process.platform === "win32" ? "jadeer.exe" : "jadeer");

if (!fs.existsSync(CLI)) {
  console.error(`jadeer CLI not found at ${CLI}`);
  console.error("Set JADEER_ROOT to a Jadeer source checkout or JADEER_CLI to the CLI path, then build: cargo build --manifest-path runtime/Cargo.toml -p jadeer-cli");
  process.exit(1);
}

// Every example directory must have a check/run expectation. This keeps docs
// samples tied to an actual, executable program instead of unverified snippets.
const cases = [
  { name: "hello", run: true, expect: "Hello, Jadeer!" },
  { name: "home-greeter", run: true, expect: "Hello, Jadeer" },
  { name: "home-nullable", run: true, expect: "found 8" },
  { name: "home-match", run: true, expect: "curved\nfour sides" },
  { name: "home-async", run: true, expect: "raised\nready worker-a\nready worker-b" },
  { name: "args-demo", args: ["alpha", "beta"], run: true, expect: "收到 2 个参数\nalpha\nbeta" },
  {
    name: "tutorial-wordcount",
    args: [path.join(EXAMPLES, "tutorial-wordcount", "sample.txt")],
    run: true,
    expect: "go 3\njadeer 1\nrun 1"
  },
  { name: "fs-demo", cwd: "temp", run: true, expect: "chars: 11\nhello\nworld" },
  { name: "async-wait", run: true, expect: "created\nresult 42" },
  { name: "signal-demo", run: true, expect: "true\nfired 1 a\nfalse" },
  { name: "annotations-demo", run: true, expect: "5 100 null" },
  { name: "prompt-demo", run: true, expect: "Hello Jadeer, hp=10\nbraces {x} and } done" },
  {
    name: "std-bytes-bits",
    cwd: "temp",
    run: true,
    expect: "4 4 65 228 184 173\n8 0 63"
  },
  {
    name: "std-bytes-hash",
    run: true,
    expect: "3 65 66 67\n18027876433081418475\n14695981039346656037"
  },
  {
    name: "verify-syntax-ops",
    run: true,
    expect: "10 4 21 3.5 3 1 256\ntrue true true true\nfalse true true\n1"
  },
  {
    name: "verify-syntax-flow",
    run: true,
    expect: "sum 6\ntick 3\ntick 2\ntick 1\nitem 1\nitem 2\nitem 3\nA B C 0 5"
  },
  {
    name: "verify-functions",
    run: true,
    expect: [
      "Hello, Jadeer",
      "Hi, Jadeer",
      "Hey, Jadeer",
      "1",
      "(2, 3)",
      "{'k': 'v'}",
      "6",
      "6",
      "out 1",
      "out 9",
      "found 2",
      "anonymous",
      "Hello, Milo",
      "int string other",
      "7",
      "null",
      "cast failed"
    ].join("\n")
  },
  {
    name: "verify-collections",
    run: true,
    expect: [
      "4 1",
      "4 3",
      "1 a",
      "s 1",
      "90 0",
      "3 3",
      "alice 90",
      "bob 80",
      "carol 70",
      "true true false 2",
      "a,b,c",
      "3 a c",
      "true true",
      "range 9"
    ].join("\n")
  },
  {
    name: "verify-classes",
    run: true,
    expect: "40 40\nRex woof\ncounter\n1 Mode.FAST\ntrue Color.GREEN"
  },
  {
    name: "verify-generics",
    run: true,
    expect: "5\n10 a\n0\n9\nwoof\n4.0 shape\nhi you true\ndog:dog\n7"
  },
  {
    name: "verify-exceptions",
    run: true,
    expect: [
      "bad input 7",
      "caught divide",
      "always",
      "assert caught",
      "one two-or-three big other",
      "red other",
      "dog  4",
      "head 1 rest 2",
      "map 5 1",
      "enter outer",
      "body 7",
      "exit outer"
    ].join("\n")
  },
  { name: "verify-modules", run: true, expect: "42" }
];

const normalize = (text) =>
  String(text)
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();

function invoke(args, cwd) {
  return spawnSync(CLI, args, { cwd, encoding: "utf8", timeout: 30_000 });
}

const problems = [];
const known = new Set(cases.map((item) => item.name));
const actualDirs = fs
  .readdirSync(EXAMPLES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

for (const directory of actualDirs) {
  if (!known.has(directory)) problems.push(`unlisted example directory: examples/${directory}`);
}

let checks = 0;
let runs = 0;

for (const testCase of cases) {
  const directory = path.join(EXAMPLES, testCase.name);
  if (!fs.existsSync(directory)) {
    problems.push(`missing example directory: examples/${testCase.name}`);
    continue;
  }

  const check = invoke(["check", directory], ROOT);
  checks += 1;
  if (check.status !== 0) {
    problems.push(`${testCase.name}: check failed (exit ${check.status})\n${normalize(check.stderr || check.stdout)}`);
    continue;
  }
  if (normalize(check.stdout) !== "") {
    problems.push(`${testCase.name}: check wrote unexpected stdout:\n${normalize(check.stdout)}`);
  }

  if (!testCase.run) continue;
  let tempDirectory = null;
  let cwd = ROOT;
  if (testCase.cwd === "temp") {
    tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-example-"));
    cwd = tempDirectory;
  }
  try {
    const run = invoke(["run", directory, ...(testCase.args ? ["--", ...testCase.args] : [])], cwd);
    runs += 1;
    if (run.status !== 0) {
      problems.push(`${testCase.name}: run failed (exit ${run.status})\n${normalize(run.stderr || run.stdout)}`);
      continue;
    }
    const actual = normalize(run.stdout);
    const expected = normalize(testCase.expect);
    if (actual !== expected) {
      problems.push(`${testCase.name}: output mismatch\n--- expected ---\n${expected}\n--- actual ---\n${actual}`);
    }
  } finally {
    if (tempDirectory) fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
}

if (problems.length) {
  console.error(`Example verification failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`\n- ${problem}`);
  process.exit(1);
}

console.log(
  `OK: ${cases.length} examples — ${checks} check runs passed and ${runs} run outputs matched jadeer-cli exactly.`
);
