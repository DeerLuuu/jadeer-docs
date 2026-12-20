import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
const NATIVE_BUILD = path.join(JADEER_ROOT, "runtime-native", "out", "build", "x64-Debug");
const firstExisting = (candidates) => candidates.find((candidate) => candidate && fs.existsSync(candidate));
const JADEER_VM =
  process.env.JADEER_VM ||
  firstExisting([
    path.join(NATIVE_BUILD, exe("jadeer-vm")),
    path.join(JADEER_ROOT, "build", "Release", exe("jadeer-vm")),
    path.join(JADEER_ROOT, "build", exe("jadeer-vm"))
  ]);
const JADEER_JBC =
  process.env.JADEER_JBC ||
  firstExisting([
    path.join(NATIVE_BUILD, exe("jadeer-jbc")),
    path.join(JADEER_ROOT, "build", "Release", exe("jadeer-jbc")),
    path.join(JADEER_ROOT, "build", exe("jadeer-jbc"))
  ]);
const FIXTURES = path.join(JADEER_ROOT, "compiler", "fixtures");
const SELFHOST = path.join(JADEER_ROOT, "build", "selfhost");
const STAGE1 = path.join(SELFHOST, "stage1.jbc");

for (const [label, file] of [
  ["jadeer-vm", JADEER_VM],
  ["jadeer-jbc", JADEER_JBC],
  ["selfhost stage1.jbc", STAGE1]
]) {
  if (!file) {
    console.error(`${label} 未找到。请先构建 native 工具并设置 JADEER_ROOT 指向公开 Jadeer 仓库（不需要 Rust）。`);
    console.error("例如：$env:JADEER_ROOT = 'S:\\jadeer'");
    process.exit(1);
  }
}

const trim = (text) => String(text).replaceAll("\r\n", "\n").trim();
const invoke = (file, args, cwd = JADEER_ROOT, timeout = 180000) =>
  spawnSync(file, args, { cwd, encoding: "utf8", timeout, maxBuffer: 16 * 1024 * 1024 });
const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const problems = [];
const results = [];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "jadeer-docs-toolchain-"));

function expectOk(label, result, expectedStdout = null) {
  if (result.error || result.status !== 0) {
    problems.push(`${label}: exit ${result.status}\n${trim(result.stderr || result.stdout).slice(-2000)}`);
    return false;
  }
  if (expectedStdout !== null && trim(result.stdout) !== expectedStdout) {
    problems.push(`${label}: stdout mismatch\n--- expected ---\n${expectedStdout}\n--- actual ---\n${trim(result.stdout)}`);
    return false;
  }
  return true;
}

try {
  const vmVersion = invoke(JADEER_VM, ["--version"], JADEER_ROOT, 30000);
  const jbcVersion = invoke(JADEER_JBC, ["--version"], JADEER_ROOT, 30000);
  results.push({ step: "tool versions", vm: trim(vmVersion.stdout), jbc: trim(jbcVersion.stdout) });

  // 纯 native 自举固定点：不调用 Rust，只核对仓库附带的三级种子。
  const stages = ["stage1.jbc", "stage2.jbc", "stage3.jbc"].map((name) => {
    const file = path.join(SELFHOST, name);
    if (!fs.existsSync(file)) {
      problems.push(`fixed point seed missing: ${name}`);
      return { name, missing: true };
    }
    return { name, bytes: fs.statSync(file).size, sha256: sha256(file) };
  });
  if (stages.every((item) => !item.missing)) {
    const allEqual = stages.every(
      (item) => item.bytes === stages[0].bytes && item.sha256 === stages[0].sha256
    );
    if (!allEqual) {
      problems.push(
        `fixed point mismatch: ${stages.map((item) => `${item.name}=${item.bytes}/${item.sha256}`).join("; ")}`
      );
    } else {
      results.push({ step: "fixed point", bytes: stages[0].bytes, sha256: stages[0].sha256, files: stages.map((item) => item.name) });
      const validSeed = invoke(JADEER_JBC, ["validate", STAGE1], JADEER_ROOT, 30000);
      if (!expectOk("jadeer-jbc validate stage1.jbc", validSeed, `valid ${STAGE1}`)) {
        // 继续尝试编译 fixtures；上面的问题已记录。
      }
    }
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

    // 只用仓库自带的 stage1.jbc（jadeer-vm 执行）来发射，不需要 Rust CLI。
    const emit = invoke(JADEER_VM, [
      STAGE1,
      "--entry", "main",
      "--max-steps", "unlimited",
      "--max-depth", "unlimited",
      "--max-stack-slots", "unlimited",
      "--",
      fixturePath,
      "--emit-jbc", imagePath
    ]);
    const emitOut = trim(`${emit.stdout || ""}\n${emit.stderr || ""}`);
    if (emit.error || emit.status !== 0 || !emitOut.includes("JBC: wrote") || !fs.existsSync(imagePath) || fs.statSync(imagePath).size === 0) {
      problems.push(`emit ${testCase.fixture}: selfhost compile failed or wrote no .jbc\n${emitOut.slice(-2000)}`);
      continue;
    }

    const validate = invoke(JADEER_JBC, ["validate", imagePath], JADEER_ROOT, 30000);
    if (!expectOk(`validate ${testCase.fixture}`, validate, `valid ${imagePath}`)) continue;
    const info = invoke(JADEER_JBC, ["info", imagePath], JADEER_ROOT, 30000);
    if (info.status !== 0 || !trim(info.stdout).includes("JADEERBC v2")) {
      problems.push(`info ${testCase.fixture}: expected a v2 JADEERBC image\n${trim(info.stderr || info.stdout)}`);
      continue;
    }

    const executed = invoke(JADEER_VM, [imagePath], JADEER_ROOT, 30000);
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
  `OK: pure-native fixed point verified; ${fixtureCount} fixtures emitted by selfhost stage1 on jadeer-vm, validated as JADEERBC v2 by jadeer-jbc, and produced expected stdout on jadeer-vm. No Rust used.`
);
for (const result of results) {
  if (result.fixture) console.log(`  - ${result.fixture}: ${result.bytes} bytes -> ${result.stdout}`);
  else if (result.vm) console.log(`  - ${result.vm} / ${result.jbc}`);
  else if (result.step === "fixed point") console.log(`  - fixed point: ${result.files.join(" == ")} (${result.bytes} bytes, SHA-256 ${result.sha256})`);
}
