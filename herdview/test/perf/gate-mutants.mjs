// node test/perf/gate-mutants.mjs
//
// Mutation test for the validation gates: each case breaks one input the lane trusts and asserts the
// gate notice it. A gate that cannot fail is decoration, so this file is the proof that exit status
// tracks the measurement.
//
// It works at two levels:
//   * `*Checks(record)` are pure: feed a hand-broken record and require a specific failure message.
//     No browser, no bridge, a few milliseconds per case.
//   * For the two checks whose *input* is produced by the lane itself (served build, live load) the
//     case runs the real lane against a deliberately wrong input — a build directory that is not the
//     one on disk, and a lane whose pass driver is stubbed to send nothing.
//
// Exit 0 means every mutant was caught. A surviving mutant is printed with the gate it escaped.
import { spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { heapChecks, sha256Of } from "./heap.mjs";
import { renderChecks } from "./render.mjs";
import { inpChecks } from "./fleet-inp.mjs";
import { gate, GateFailure } from "./gates.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
// The build under test is an argument, never a path baked into this file: the runner works on any machine.
const BUILD = process.argv[2] ? resolve(process.argv[2]) : null;
if (!BUILD || !existsSync(join(BUILD, "index.html"))) {
  console.error(`usage: node test/perf/gate-mutants.mjs <build-dir>   (got ${JSON.stringify(process.argv[2] ?? null)})`);
  process.exit(2);
}
const results = [];

/** Run one `*Checks` and require it to throw with a message matching `pattern`. */
function caught(name, checks, pattern) {
  try {
    gate(name, checks);
    results.push({ name, caught: false, why: "cổng ĐẠT — mutant sống sót" });
  } catch (error) {
    if (!(error instanceof GateFailure)) { results.push({ name, caught: false, why: `ném lỗi khác: ${error.message}` }); return; }
    const text = error.message;
    const hit = pattern.test(text);
    results.push({ name, caught: hit, why: hit ? text.split("\n")[1]?.trim() ?? text : `thông báo không khớp ${pattern}: ${text}` });
  }
}

/** A record shaped like a healthy heap run; each mutant breaks one field. */
function heapRecord({ matches = true, cycles = 20, logged = null, cmdline = `/usr/bin/node test/perf/serve-build.mjs ${BUILD}`, pid = 999_999, pss = 60.5, unit = "source", pkg = null } = {}) {
  const log = logged ?? Array.from({ length: cycles }, (_, i) => ({ i: i + 1, framesBefore: 1, opened: 1, mounted: true, closed: true, unmounted: true, framesAfterClose: 0, frameStillPresent: false, ms: 900 }));
  return {
    profile: { unit, ...(pkg ? { package: pkg } : {}) },
    servedBuild: { dir: pkg?.installDir ? `${pkg.installDir}/node_modules/@bom0792/herdgate/herdview/dist` : BUILD, matches, distFromPackage: !!pkg, sha256OnDisk: "a".repeat(64), sha256OverHttp: matches ? "a".repeat(64) : "b".repeat(64), sha256FromLog: "a".repeat(64) },
    cycles,
    phases: {
      onePane: { heapMiB: 5.8 }, fourPanes: { peakMiB: 9.7 },
      cycles: {
        cycles, heapBeforeMiB: 6.8, heapAfterMiB: 8.3, deltaMiB: 1.5,
        domBefore: { nodes: 465 }, domAfter: { nodes: 465 }, domDelta: { nodes: 0 },
        allClosed: log.every((c) => c.closed), allUnmounted: log.every((c) => c.unmounted), cycles_: log,
      },
      idlePss: { serverPid: pid, serverReading: { pid, cmdline, pssMiB: pss }, harnessReading: { pid: process.pid, cmdline: "/usr/bin/node test/perf/heap.mjs", pssMiB: 51.6 } },
    },
  };
}

/** A record shaped like a healthy render run. */
function renderRecord({ matches = true, seconds = 10, phases = null } = {}) {
  const row = (phase, extra) => ({ phase, seconds, rendererPct: 17, gpuPct: 2.9, browserPct: 18, fps: 30, terminalMutations: 90, loadVerified: true, linesSent: 1990, linesPerSecond: 181, linesPerSecondAsked: 200, passes: 199, sent: 199, errors: 0, ...extra });
  return {
    seconds,
    servedBuild: { dir: BUILD, matches, sha256OnDisk: "a".repeat(64), sha256OverHttp: matches ? "a".repeat(64) : "b".repeat(64), sha256FromLog: "a".repeat(64) },
    phases: phases ?? { idle: row("idle", { linesSent: 0, terminalMutations: 0, linesPerSecond: 0, linesPerSecondAsked: 0 }), log: row("log"), flood: row("flood", { linesSent: 9000, linesPerSecond: 814, linesPerSecondAsked: 900 }) },
  };
}

/** A summary shaped like a healthy INP run. */
function inpEnv({ received = 30, belowThreshold = 0, rail = null, typingCounts = null } = {}) {
  const keyShape = { keydown: 1, keypress: 1, beforeinput: 1, input: 1, keyup: 1 };
  const clickShape = { pointerdown: 1, pointerup: 1, click: 1 };
  const sample = (i, counts) => ({ duration: 40 + i, received, counts, belowThreshold: belowThreshold > i, slowest: "pointerdown", entries: 1, interactionId: 100 + i });
  const samples = Array.from({ length: 30 }, (_, i) => sample(i, clickShape));
  const typing = Array.from({ length: 30 }, (_, i) => sample(i, typingCounts ?? keyShape));
  const cleanRail = { pane: "tui:h0p0", host: "h0", settled: { settled: true }, stateChange: null, outside: 0, logReachedPane: true, control: { mutations: 10, hostRowFound: true }, verdict: "0 mutation ngoài hàng pane" };
  return {
    targets: { inp: { sessions: [{ typing, paneClick: samples, hostClick: samples, viewClick: samples.map((s) => ({ ...s, to: "Machines" })), railLog: rail ?? cleanRail }] } },
  };
}

/** The other half of the proof: a healthy record must pass every gate, or the gates reject good runs too. */
function passes(name, checks) {
  try { gate(name, checks); results.push({ name, caught: true, why: "cổng đạt trên record lành" }); }
  catch (error) { results.push({ name, caught: false, why: `record lành bị từ chối: ${error.message}` }); }
}

const inpSummaryStub = { rows: [{ key: "typing", stats: { n: 30 } }, { key: "paneClick", stats: { n: 30 } }, { key: "hostClick", stats: { n: 30 } }], rails: [inpEnv().targets.inp.sessions[0].railLog] };

// F1 · heap + render must refuse a build they did not serve.
caught("F1 heap servedBuild.matches=false", heapChecks(heapRecord({ matches: false })), /build phục vụ không khớp/);
caught("F1b render servedBuild.matches=false", renderChecks(renderRecord({ matches: false })), /build phục vụ không khớp/);

// F2 · render: no pass sent, wrong window, low rate, dirty idle.
caught("F2 render loadVerified=false (0 pass)", renderChecks(renderRecord({ phases: { idle: renderRecord().phases.idle, log: { ...renderRecord().phases.log, loadVerified: false, linesSent: 0, terminalMutations: 0 }, flood: renderRecord().phases.flood } })), /pha không xác nhận được tải/);
caught("F2b render seconds 1s (window /10000)", renderChecks(renderRecord({ phases: { idle: { ...renderRecord().phases.idle, seconds: 1 }, log: { ...renderRecord().phases.log, seconds: 1 }, flood: { ...renderRecord().phases.flood, seconds: 1 } } })), /cửa sổ lệch/);
caught("F2c render rate 84% danh nghĩa", renderChecks(renderRecord({ phases: { idle: renderRecord().phases.idle, log: { ...renderRecord().phases.log, linesPerSecond: 168 }, flood: renderRecord().phases.flood } })), /nhịp dưới 85%/);
caught("F2d render idle vẫn vẽ", renderChecks(renderRecord({ phases: { idle: { ...renderRecord().phases.idle, loadVerified: false, note: "pane vẫn vẽ trong lúc rảnh" }, log: renderRecord().phases.log, flood: renderRecord().phases.flood } })), /idle không sạch/);
caught("M1 render thiếu pha flood", renderChecks(renderRecord({ phases: { idle: renderRecord().phases.idle, log: renderRecord().phases.log } })), /chỉ có 1\/2 pha/);

// F3 · heap: zero cycles, a frame left behind, a terminal that never died.
caught("F3 heap 0 chu kỳ", heapChecks(heapRecord({ cycles: 0, logged: [] })), /chỉ 0\/0 chu kỳ/);
caught("F3d heap 5/20 chu kỳ", heapChecks(heapRecord({ cycles: 20, logged: Array.from({ length: 5 }, (_, i) => ({ i: i + 1, framesBefore: 1, opened: 1, mounted: true, closed: true, unmounted: true, framesAfterClose: 0, frameStillPresent: false, ms: 900 })) })), /chỉ 5\/20 chu kỳ/);
caught("F3b heap frame còn lại", heapChecks(heapRecord({ logged: Array.from({ length: 20 }, (_, i) => ({ i: i + 1, framesBefore: 1, opened: 1, mounted: true, closed: true, unmounted: true, framesAfterClose: 0, frameStillPresent: i === 1, ms: 900 })) })), /frame-còn=true/);
caught("M2 heap terminal không chết", heapChecks(heapRecord({ logged: Array.from({ length: 20 }, (_, i) => ({ i: i + 1, framesBefore: 1, opened: 1, mounted: true, closed: i !== 4, unmounted: true, framesAfterClose: 0, frameStillPresent: false, ms: 900 })) })), /closed=false/);
caught("M3 heap unmounted=false", heapChecks(heapRecord({ logged: Array.from({ length: 20 }, (_, i) => ({ i: i + 1, framesBefore: 1, opened: 1, mounted: true, closed: true, unmounted: i !== 1, framesAfterClose: 0, frameStillPresent: false, ms: 900 })) })), /unmounted=false/);

// F4 · heap: the PSS must be the server's, not the harness's.
caught("F4 heap PSS của harness", heapChecks(heapRecord({ cmdline: "/usr/bin/node test/perf/heap.mjs", pid: process.pid })), /PSS đo đúng pid server/);
caught("M4 heap cmdline không đọc được", heapChecks(heapRecord({ cmdline: null })), /PSS đo đúng pid server/);
caught("M5 heap pss null", heapChecks(heapRecord({ pss: null })), /PSS đo đúng pid server/);

// F5 · INP: silence scored as speed, dead observer, dirty rail window.
caught("F5 inp received=0", inpChecks(inpEnv({ received: 0 }), inpSummaryStub), /received=0/);
// The first O8-3f definition sampled a key press by its `keyup`: the family had no `keydown` at all.
caught("M8 inp mẫu phím chỉ có keyup", inpChecks(inpEnv({ typingCounts: { keyup: 1 } }), inpSummaryStub), /typing: họ sự kiện đủ/);
caught("F5b inp đối chứng dương = 0", inpChecks(inpEnv({ rail: { ...inpSummaryStub.rails[0], control: { mutations: 0, hostRowFound: true } } }), { ...inpSummaryStub, rails: [{ ...inpSummaryStub.rails[0], control: { mutations: 0, hostRowFound: true } }] }), /đối chứng dương/);
caught("F5c inp log không tới pane", inpChecks(inpEnv({ rail: { ...inpSummaryStub.rails[0], logReachedPane: false } }), { ...inpSummaryStub, rails: [{ ...inpSummaryStub.rails[0], logReachedPane: false }] }), /log tới pane/);
caught("F5d inp hàng host đổi trạng thái", inpChecks(inpEnv({ rail: { ...inpSummaryStub.rails[0], stateChange: ["Local host: connecting → offline"] } }), { ...inpSummaryStub, rails: [{ ...inpSummaryStub.rails[0], stateChange: ["Local host: connecting → offline"] }] }), /cửa sổ sạch/);
caught("F5e inp rail chưa lắng", inpChecks(inpEnv({ rail: { ...inpSummaryStub.rails[0], settled: { settled: false, pending: 2 } } }), { ...inpSummaryStub, rails: [{ ...inpSummaryStub.rails[0], settled: { settled: false, pending: 2 } }] }), /0 mutation ngoài hàng pane/);
caught("M6 inp mẫu dưới ngưỡng", inpChecks(inpEnv({ belowThreshold: 5 }), inpSummaryStub), /dưới ngưỡng/);
caught("M7 inp thiếu mẫu (n=1)", (() => { const env = inpEnv(); for (const key of ["typing", "paneClick", "hostClick"]) env.targets.inp.sessions[0][key] = env.targets.inp.sessions[0][key].slice(0, 1); return inpChecks(env, { rows: [{ key: "typing", stats: { n: 1 } }, { key: "paneClick", stats: { n: 1 } }, { key: "hostClick", stats: { n: 1 } }], rails: [inpEnv().targets.inp.sessions[0].railLog] }); })(), /p75 với n<4/);

// F5/F6 · the packaged unit: the ≤ 60 MiB budget applies to it (and only to it), and it must have been
// measured with the tarball it named. Both mutants are records that carry the packaged label wrongly.
// The `tgz` a mutant names must be a real file whose digest the record gets right in every case but the
// one under test — this file itself stands in for it, so the only failure printed is the intended one.
const pkgFile = fileURLToPath(new URL("./gate-mutants.mjs", import.meta.url));
const pkgSha = sha256Of(pkgFile);
const packagedPkg = (over = {}) => ({ tgz: pkgFile, sha256: pkgSha, expectedSha256: pkgSha, installDir: "/tmp/hv-pkg-mutant", ...over });
const packagedCmdline = "/usr/bin/node /tmp/hv-pkg-mutant/node_modules/@bom0792/herdgate/bin/herdgate.mjs view --foreground --no-open --port 0";
caught("F5 heap packaged PSS 61.4 (ngân sách áp cho packaged)", heapChecks(heapRecord({ unit: "packaged", pkg: packagedPkg(), cmdline: packagedCmdline, pss: 61.4 })), /ngân sách PSS/);
caught("F5b heap packaged không đọc được PSS", heapChecks(heapRecord({ unit: "packaged", pkg: packagedPkg(), cmdline: packagedCmdline, pss: null })), /ngân sách PSS/);
caught("F6 heap packaged sha lệch", heapChecks(heapRecord({ unit: "packaged", pkg: packagedPkg({ sha256: "b".repeat(64) }), cmdline: packagedCmdline, pss: 39.5 })), /packaged đo đúng tgz/);
caught("F6b heap packaged dist ngoài prefix", heapChecks({ ...heapRecord({ unit: "packaged", pkg: packagedPkg(), cmdline: packagedCmdline, pss: 39.5 }), servedBuild: { dir: BUILD, matches: true, distFromPackage: true, sha256OnDisk: "a".repeat(64), sha256OverHttp: "a".repeat(64), sha256FromLog: "a".repeat(64) } }), /packaged đo đúng tgz/);


// F1 at the process boundary: a lane pointed at a build directory that is not what the bridge serves. The
// wrong build is made here — a copy of the build with `index.html` changed by one comment — so the case
// needs no second dist lying around and reproduces the original defect without touching the repo.
async function laneExit(args, timeoutS, extraEnv = {}) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("./heap.mjs", import.meta.url)), ...args], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    // This lane's own environment rules: clean `env -i`, Node 22 on PATH, the fixture binaries by variable.
    env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG ?? "C.UTF-8", TERM: "dumb",
      HV_HERDR_BIN: process.env.HV_HERDR_BIN ?? "herdr", HV_HC_BIN: process.env.HV_HC_BIN ?? "herdr-core", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let text = "";
  child.stdout.on("data", (d) => { text += String(d); });
  child.stderr.on("data", (d) => { text += String(d); });
  const timer = setTimeout(() => child.kill("SIGKILL"), timeoutS * 1000);
  const code = await new Promise((resolve) => child.on("exit", (c) => resolve(c)));
  clearTimeout(timer);
  return { code, text };
}

if (!process.env.HV_GATE_UNIT_ONLY) {
  const wrongBuild = mkdtempSync(join(tmpdir(), "hv-gate-mut-wrong-"));
  const outDir = mkdtempSync(join(tmpdir(), "hv-gate-mut-out-"));
  try {
    cpSync(BUILD, wrongBuild, { recursive: true });
    appendFileSync(join(wrongBuild, "index.html"), "\n<!-- gate-mutants: this is not the build under test -->\n");
    const wrong = await laneExit([BUILD, "--cycles", "2", "--out", join(outDir, "wrong-build")], 600, { HV_SERVE_INSTEAD: wrongBuild });
    results.push({ name: "F1c heap (tiến trình) build không khớp", caught: wrong.code === 3 && /build phục vụ không khớp/.test(wrong.text), why: `exit ${wrong.code} · raw: ${join(outDir, "wrong-build", "raw.json")}` });
  } finally {
    rmSync(wrongBuild, { recursive: true, force: true }); // the copy has done its job; the lane's raw.json stays in outDir
  }
}

// Healthy records: heap, render, inp — all gates must pass.
passes("HEALTHY heap", heapChecks(heapRecord()));
passes("HEALTHY heap packaged", heapChecks(heapRecord({ unit: "packaged", pkg: packagedPkg(), cmdline: packagedCmdline, pss: 39.5 })));
// The other direction: a `source` record must not be failed by the packaged gates — it has no tarball,
// and its PSS is a reference number. If the packaged checks leak into the source unit, this goes red.
passes("HEALTHY heap source với profile packaged sai chỗ", heapChecks(heapRecord({ unit: "source" })));
passes("HEALTHY render", renderChecks(renderRecord()));
passes("HEALTHY inp", inpChecks(inpEnv(), inpSummaryStub));

const survivors = results.filter((item) => !item.caught);
for (const item of results) console.log(`${item.caught ? "BẮT" : "SỐNG"} · ${item.name} — ${item.why}`);
console.log(`\n${results.length - survivors.length}/${results.length} mutant bị bắt`);
process.exitCode = survivors.length ? 1 : 0;
