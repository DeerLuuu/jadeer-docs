import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
const exe = (name) => (process.platform === "win32" ? `${name}.exe` : name);
const JADEER = process.env.JADEER_CLI || path.join(JADEER_ROOT, "runtime", "target", "debug", exe("jadeer"));
const NATIVE_BUILD = path.join(JADEER_ROOT, "runtime-native", "out", "build", "x64-Debug");
const JADEER_VM = process.env.JADEER_VM || path.join(NATIVE_BUILD, exe("jadeer-vm"));
const JADEER_JBC = process.env.JADEER_JBC || path.join(NATIVE_BUILD, exe("jadeer-jbc"));
const COMPILER_SRC = path.join(JADEER_ROOT, "compiler", "src");
const FIXTURES = path.join(JADEER_ROOT, "compiler", "fixtures");

for (const [label, file, hint] of [
  ["jadeer CLI", JADEER, "cargo build --manifest-path runtime/Cargo.toml -p jadeer-cli"],
  ["jadeer-vm", JADEER_VM, "cmake --build runtime-native/out/build/x64-Debug"],
  ["jadeer-jbc", JADEER_JBC, "cmake --build runtime-native/out/build/x64-Debug"]
]) {
  if (!fs.existsSync(file)) {
    console.error(`${label} not found at ${file}\nSet JADEER_ROOT to a Jadeer source checkout if needed; build it first: ${hint}`);
    process.exit(1);
  }
}

const invoke = (file, args, cwd = ROOT) =>
  spawnSync(file, args, { cwd, encoding: "utf8", timeout: 60_000 });
const trim = (text) => String(text).replaceAll("\r\n", "\n").trim();

const problems = [];
const results = [];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-toolchain-"));

function expectOk(label, result, expectedStdout = null) {
  if (result.status !== 0) {
    problems.push(`${label}: exit ${result.status}\n${trim(result.stderr || result.stdout)}`);
    return false;
  }
  if (expectedStdout !== null && trim(result.stdout) !== expectedStdout) {
    problems.push(`${label}: stdout mismatch\n--- expected ---\n${expectedStdout}\n--- actual ---\n${trim(result.stdout)}`);
    return false;
  }
  return true;
}

try {
  const vmVersion = invoke(JADEER_VM, ["--version"]);
  const jbcVersion = invoke(JADEER_JBC, ["--version"]);
  results.push({ step: "tool versions", vm: trim(vmVersion.stdout), jbc: trim(jbcVersion.stdout) });

  const check = invoke(JADEER, ["check", COMPILER_SRC]);
  if (expectOk("jadeer check compiler/src", check)) {
    results.push({ step: "selfhost source check", exit: check.status });
  }

  const cases = [
    { fixture: "jbc_smoke.jde", expect: "add ok" },
    { fixture: "jbc_class_inherit.jde", expect: "inherit ok" },
    { fixture: "jbc_phase2_bytes.jde", expect: "std bytes ok" },
    { fixture: "jbc_phase2_float_rounding.jde", expect: "float rounding ok" }
  ];

  for (const testCase of cases) {
    const fixturePath = path.join(FIXTURES, testCase.fixture);
    const imagePath = path.join(temp, testCase.fixture.replace(/\.jde$/, ".jbc"));

    const emit = invoke(JADEER, ["run", COMPILER_SRC, "--", fixturePath, "--emit-jbc", imagePath]);
    if (!expectOk(`emit ${testCase.fixture}`, emit)) continue;
    if (!fs.existsSync(imagePath) || fs.statSync(imagePath).size === 0) {
      problems.push(`emit ${testCase.fixture}: no .jbc image was written`);
      continue;
    }

    const validate = invoke(JADEER_JBC, ["validate", imagePath]);
    if (!expectOk(`validate ${testCase.fixture}`, validate, `valid ${imagePath}`)) continue;
    const info = invoke(JADEER_JBC, ["info", imagePath]);
    if (info.status !== 0 || !trim(info.stdout).includes("JADEERBC v2")) {
      problems.push(`info ${testCase.fixture}: expected a v2 JADEERBC image\n${trim(info.stderr || info.stdout)}`);
      continue;
    }

    const executed = invoke(JADEER_VM, [imagePath]);
    if (!expectOk(`vm ${testCase.fixture}`, executed, testCase.expect)) continue;
    results.push({
      fixture: testCase.fixture,
      bytes: fs.statSync(imagePath).size,
      format: "JADEERBC v2",
      stdout: trim(executed.stdout)
    });
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`Toolchain verification failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`\n- ${problem}`);
  process.exit(1);
}

const fixtureCount = results.filter((result) => result.fixture).length;
console.log(
  `OK: jadeer check compiler/src passed; ${fixtureCount} fixtures emitted as JADEERBC v2, validated by jadeer-jbc, and produced expected stdout on jadeer-vm.`
);
for (const result of results) {
  if (result.fixture) console.log(`  - ${result.fixture}: ${result.bytes} bytes -> ${result.stdout}`);
  else if (result.vm) console.log(`  - ${result.vm} / ${result.jbc}`);
}
