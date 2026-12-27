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
  ["编译器镜像 build/selfhost/stage1.jbc", STAGE1]
]) {
  if (!file) {
    console.error(`未找到 ${label}。`);
    console.error("请先构建原生工具，并设置 JADEER_ROOT 指向 Jadeer 仓库，例如：$env:JADEER_ROOT = 'S:\\jadeer'");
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

  // 自举固定点：核对仓库附带的三级镜像。
  const stages = ["stage1.jbc", "stage2.jbc", "stage3.jbc"].map((name) => {
    const file = path.join(SELFHOST, name);
    if (!fs.existsSync(file)) {
      problems.push(`缺少固定点镜像：${name}`);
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
        `固定点不一致：${stages.map((item) => `${item.name}=${item.bytes}/${item.sha256}`).join("; ")}`
      );
    } else {
      results.push({ step: "fixed point", bytes: stages[0].bytes, sha256: stages[0].sha256, files: stages.map((item) => item.name) });
      const validSeed = invoke(JADEER_JBC, ["validate", STAGE1], JADEER_ROOT, 30000);
      if (!expectOk("jadeer-jbc validate stage1.jbc", validSeed, `valid ${STAGE1}`)) {
        // 继续验证 fixtures；这里的问题已经记录。
      }
    }
  }

  const cases = [
    { fixture: "jbc_smoke.jde", expect: "add ok" },
    { fixture: "jbc_class_inherit.jde", expect: "inherit ok" },
    { fixture: "jbc_containers_frontend.jde", expect: "containers ok" },
    { fixture: "jbc_containers_expected.jde", expect: "container expected ok" },
    { fixture: "jbc_container_dict.jde", expect: "dict ok" },
    { fixture: "jbc_container_set.jde", expect: "set ok" },
    { fixture: "jbc_container_tuple.jde", expect: "tuple ok" },
    { fixture: "jbc_container_numeric_membership.jde", expect: "numeric membership ok" },
    { fixture: "jbc_container_aug_stack.jde", expect: "aug stack ok" },
    { fixture: "jbc_phase2_bytes.jde", expect: "std bytes ok" },
    { fixture: "jbc_phase2_float_rounding.jde", expect: "float rounding ok" },
    // 批次 1：可空收窄、静态成员、super、转换、数学、print 容器、assert
    { fixture: "batch1_t2_narrow_pos.jde" },
    { fixture: "batch1_t3_static_pos.jde" },
    { fixture: "batch1_t3_super_pos.jde" },
    { fixture: "batch1_t4_conversions_pos.jde" },
    { fixture: "batch1_t4_math_pos.jde" },
    { fixture: "batch1_t4_print_containers_pos.jde" },
    { fixture: "batch1_t4_assert_pos.jde" },
    // 异常处理批次
    { fixture: "exc_t3_finally_matrix_pos.jde" },
    { fixture: "exc_t3_raise_assert_pos.jde" },
    // 泛型 / abstract / trait / interface
    { fixture: "oop_interface_basic.jde" },
    { fixture: "oop_trait_basic.jde" },
    // 调用语法增强
    { fixture: "call_t2_default_pos.jde" },
    { fixture: "call_t2_out_pos.jde" },
    { fixture: "call_t2_spread_pos.jde" },
    // 模式匹配
    { fixture: "match_t2_basic_pos.jde" },
    // with 上下文管理
    { fixture: "with_t2_protocol_pos.jde" }
    ,
    // 函数值 / Callable / lambda / 闭包
    { fixture: "closures_t2_c01_function_ref_basic.jde" },
    { fixture: "closures_t2_c05_callable_print_formats.jde" },
    { fixture: "closures_t2_c07_callable_equality.jde" },
    { fixture: "closures_t3_binding_events_extra.jde" }
    ,
    // Range / String 方法 / 集合方法 / 标准库
    { fixture: "range_for_t4_pos_range_control.jde" },
    { fixture: "str_methods_t5_pos_case_slice.jde" },
    { fixture: "arr_methods_t7_pos_slice_reverse.jde" },
    { fixture: "arr_methods_t7_pos_duplicate.jde" },
    { fixture: "dict_methods_t7_pos_merge.jde" },
    { fixture: "std_t6_fs_pos.jde" },
    { fixture: "std_t6_io_pos_lines.jde" },
    { fixture: "std_t6_env_pos.jde" },
    // JSON、路径、文件系统扩展、日志与随机数（输出确定的自检型 fixture）
    { fixture: "runtime_foundations/json/json_pos_any_infer.jde", expect: "array\n3\n1\nobject\nx\ntrue\nfalse\n3\n[3,1,2]\n[1,2,3,4]\n{\"k\":\"y\"}\n[\n 1,\n 2,\n 3,\n 4\n]\ndone" },
    { fixture: "runtime_foundations/json/json_pos_construct.jde", expect: "{\"name\":\"Ada\",\"age\":36,\"active\":true,\"nickname\":null,\"pi\":2.5,\"tags\":[\"x\",\"y\",2.5,true,null],\"nested\":{\"deep\":[1,[2,3]]}}\nobject\narray\n{\"name\":\"Ada\",\"age\":36,\"active\":true,\"nickname\":null,\"pi\":2.5,\"tags\":[\"x\",\"y\",2.5,true,null,\"z\"],\"nested\":{\"deep\":[1,[2,3]]}}\n{}\n[]\n42\n\"a\\\"b\"\ntrue\ndone" },
    { fixture: "runtime_foundations/json/json_pos_is_valid.jde", expect: "true\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\n[1,{\"k\":null}]\n0\n1.0\nstring\n2\ndone" },
    { fixture: "runtime_foundations/json/json_pos_numbers.jde", expect: "int\n12345678901234567890123456789012345678901234567890\n10000000000000000000\n9007199254740993\n-9007199254740993\nint\n0\nfloat\n1.0\nfloat\n100.0\n1.0\n-0.0025\n-0.0\n5e-324\n1e308\n0.1\nint\n100\ntrue\ndone" },
    { fixture: "runtime_foundations/json/json_pos_parse_access.jde", expect: "object\nAda\n36\ntrue\n2\nx\ny\nnull\ntrue\ntrue\nno nickname\n0\n3\nz\n{\"name\":\"Ada\",\"tags\":[\"x\",\"y\",\"z\"],\"meta\":{\"age\":36,\"active\":true,\"none\":null,\"ratio\":2.5}}\ndone" },
    { fixture: "runtime_foundations/json/json_pos_pretty.jde", expect: "{\n  \"a\": [\n    1,\n    {}\n  ],\n  \"b\": []\n}\n{\n    \"a\": [\n        1,\n        {}\n    ],\n    \"b\": []\n}\n42\n[]\n{\n  \"x\": {\n    \"y\": [\n      {\n        \"z\": 1\n      }\n    ]\n  }\n}\n{\n  \"k\": \"a\\nb\"\n}\ndone" },
    { fixture: "runtime_foundations/json/json_pos_strings_keys.jde", expect: "string\n11\n\"a\\b\\f\\n\\r\\t/\\\"\\\\\\u0001\\u001f\"\n1\n\"😀\"\n1\n1\n2\n\"中文\"\n3\n\"a\\u0000b\"\n{\"a\":3,\"b\":2}\n3\n{\"b\":3,\"a\":2}\n{\"z\":1,\"A\":2,\"a\":3,\"m\":4}\n4\nz\nm\ntrue\n{\"b\":{\"c\":[1.25,-0.002]},\"a\":\"x\"}\ndone" },
    { fixture: "runtime_foundations/path_fs/path_pos_basic.jde", expect: "path_pos_basic: ok" },
    { fixture: "runtime_foundations/path_fs/path_pos_join_relative.jde", expect: "path_pos_join_relative: ok" },
    { fixture: "runtime_foundations/path_fs/fs_pos_defaults.jde", expect: "fs_pos_defaults: ok" },
    { fixture: "runtime_foundations/path_fs/fs_pos_temp.jde", expect: "fs_pos_temp: ok" },
    { fixture: "runtime_foundations/path_fs/fs_pos_walk_copy.jde", expect: "fs_pos_walk_copy: ok" },
    { fixture: "runtime_foundations/log/log_pos_defaults.jde", expect: "log_pos_defaults: ok" },
    { fixture: "runtime_foundations/log/log_pos_fields.jde", expect: "log_pos_fields: ok" },
    { fixture: "runtime_foundations/log/log_pos_file.jde", expect: "log_pos_file: ok" },
    { fixture: "runtime_foundations/log/log_pos_lifecycle.jde", expect: "log_pos_lifecycle: ok" },
    { fixture: "runtime_foundations/random/random_pos_bounds.jde", expect: "random_pos_bounds: ok" },
    { fixture: "runtime_foundations/random/random_pos_choice_shuffle.jde", expect: "random_pos_choice_shuffle: ok" },
    { fixture: "runtime_foundations/random/random_pos_vectors.jde", expect: "random_pos_vectors: ok" },
    // 异步：协程、await、spawn 与 std.async（编译器门禁里的正例，输出确定）
    { fixture: "async_t1_tests/pos_async_contracts.jde", expect: "3 4 2 2" },
    { fixture: "async_t1_tests/pos_async_placement_skips.jde", expect: "4 3" },
    { fixture: "async_t1_tests/pos_await_expressions.jde", expect: "5 8\n[5, 6, 8] 1 25 -5 7 10 {'a': 5} (5, 2) 1 2" },
    { fixture: "async_t1_tests/pos_bytecode_shape.jde", expect: "2" },
    { fixture: "async_t1_tests/pos_coroutine_basic.jde", expect: "7 4 7 41 7" },
    { fixture: "async_t1_tests/pos_generic_coroutine.jde", expect: "5 hi" },
    { fixture: "async_t1_tests/pos_imports_and_aliases.jde", expect: "42" },
    { fixture: "async_t1_tests/pos_spawn_shape.jde", expect: "spawn-ok" },
    { fixture: "async_t1_tests/pos_std_async_types.jde", expect: "3 false 2" },
  ];

  for (const testCase of cases) {
    const fixturePath = path.join(FIXTURES, testCase.fixture);
    // fixture 可以带子目录（例如 runtime_foundations/json/…）；镜像名只用文件名。
    const imagePath = path.join(temp, path.basename(testCase.fixture).replace(/\.jde$/, ".jbc"));
    const expected = testCase.expect === undefined ? null : testCase.expect;

    // 用仓库自带的 stage1.jbc（由 jadeer-vm 执行）来编译。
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
      problems.push(`编译 ${testCase.fixture} 失败或未写出 .jbc\n${emitOut.slice(-2000)}`);
      continue;
    }

    const validate = invoke(JADEER_JBC, ["validate", imagePath], JADEER_ROOT, 30000);
    if (!expectOk(`validate ${testCase.fixture}`, validate, `valid ${imagePath}`)) continue;
    const info = invoke(JADEER_JBC, ["info", imagePath], JADEER_ROOT, 30000);
    if (info.status !== 0 || !trim(info.stdout).includes("JADEERBC v3")) {
      problems.push(`info ${testCase.fixture}: 不是 JADEERBC v3 镜像\n${trim(info.stderr || info.stdout)}`);
      continue;
    }

    // jbc_container_aug_stack.jde 会循环 110 万次，需要放宽步数上限。
    const executed = invoke(JADEER_VM, ["--max-steps", "unlimited", imagePath], JADEER_ROOT, 180000);
    if (executed.error || executed.status !== 0) {
      problems.push(`运行 ${testCase.fixture}: exit ${executed.status}\n${trim(executed.stderr || executed.stdout).slice(-1500)}`);
      continue;
    }
    if (expected !== null && !expectOk(`运行 ${testCase.fixture}`, executed, expected)) continue;
    results.push({
      fixture: testCase.fixture,
      bytes: fs.statSync(imagePath).size,
      format: "JADEERBC v3",
      // 多行输出的 fixture 只记录行数，避免日志过长。
      stdout: expected === null ? `(${trim(executed.stdout).split("\n").length} 行输出，退出码 0)` : expected
    });
  }

  // 项目模式：跨模块容器 fixture（需要 --sema-root）。
  const projectRoot = path.join(FIXTURES, "containers_project");
  const projectImage = path.join(temp, "containers_project.jbc");
  const emitProject = invoke(JADEER_VM, [
    STAGE1,
    "--entry", "main",
    "--max-steps", "unlimited",
    "--max-depth", "unlimited",
    "--max-stack-slots", "unlimited",
    "--",
    path.join(projectRoot, "main.jde"),
    "--emit-jbc", projectImage,
    "--sema-root", projectRoot
  ]);
  const emitProjectOut = trim(`${emitProject.stdout || ""}\n${emitProject.stderr || ""}`);
  if (!emitProjectOut.includes("JBC: wrote") || !fs.existsSync(projectImage)) {
    problems.push(`编译 containers_project 失败或未写出 .jbc\n${emitProjectOut.slice(-2000)}`);
  } else {
    const validateProject = invoke(JADEER_JBC, ["validate", projectImage], JADEER_ROOT, 30000);
    if (expectOk("validate containers_project", validateProject, `valid ${projectImage}`)) {
      const runProject = invoke(JADEER_VM, [projectImage], JADEER_ROOT, 30000);
      if (expectOk("运行 containers_project", runProject, "containers project ok")) {
        results.push({ fixture: "containers_project (项目模式)", bytes: fs.statSync(projectImage).size, format: "JADEERBC v3", stdout: "containers project ok" });
      }
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`工具链验证失败（${problems.length} 个问题）：`);
  for (const problem of problems) console.error(`\n- ${problem}`);
  process.exit(1);
}

const fixtureCount = results.filter((result) => result.fixture).length;
console.log(
  `OK: 固定点已验证；${fixtureCount} 个 fixture 由 stage1.jbc 在 jadeer-vm 上编译、经 jadeer-jbc 校验为 JADEERBC v3，并由 jadeer-vm 运行得到预期输出。`
);
for (const result of results) {
  if (result.fixture) console.log(`  - ${result.fixture}: ${result.bytes} bytes -> ${result.stdout}`);
  else if (result.vm) console.log(`  - ${result.vm} / ${result.jbc}`);
  else if (result.step === "fixed point") console.log(`  - 固定点：${result.files.join(" == ")}（${result.bytes} 字节，SHA-256 ${result.sha256}）`);
}
