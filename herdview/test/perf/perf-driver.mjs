// node test/perf/perf-driver.mjs <build-dir> [--only h,v,g] [--phases echo,throughput,cpu,burst] [--out <dir>] [--samples N]
// node test/perf/perf-driver.mjs <build-dir> --only h --phases inp,heap,render [--fleet 4x250] [--out <dir>]
//
// TWO LANES, one driver. The Firefox lane (`terminal-perf.mjs`: echo/throughput/cpu/burst/sparse/paste)
// is unchanged and needs the fixture this file builds. The Chrome lane (--phases inp|heap|render) is
// `test/perf/fleet-inp.mjs` / `heap.mjs` / `render.mjs`, each of which builds and stops its own fixture,
// browser and (for heap/render) its own product server — the driver only sequences them, so a single
// `--only h --phases inp,heap,render` produces one raw.json + one summary.md for the whole §4 row.
//
// Runs test/perf/terminal-perf.mjs against a private, disposable real fixture: the same `fixtureUp`
// the --real suites use (scripts/verify.mjs — Herdr `hv-e2e` + hc under a /tmp/hv-real.* scratch; only
// the PIDs it owns are ever signalled), one seeded workspace so V/G have a pane, then the harness as a
// child. The fixture is stopped in `finally` whatever the harness did. The driver's exit code is the
// harness's: 0 numbers · 1 start-up error · 2 a requested target measured nothing · 3 watchdog.
//
//   cd herdview
//   npm run build -- --outDir /tmp/hv-perf.x/build --bypass-lock --emptyOutDir
//   node test/perf/perf-driver.mjs /tmp/hv-perf.x/build --only h,v,g --out /tmp/hv-perf.x/run
//
// `HV_HERDR_BIN` / `HV_HC_BIN` (else PATH `herdr` / `herdr-core`) pick the fixture binaries through
// `resolveFixtureBin`, the resolver `npm run verify -- --real` uses; the harness receives the same hc
// binary for its own `hc ls|kill|rm`. G's Gate is the harness's own loopback fixture (never the public
// Gate). Nothing here touches the user's Herdr, hc, ttyd 7681, bridge 7474 or any herdview dist.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureUp, resolveFixtureBin } from "../../scripts/verify.mjs";
import { NdjsonClient } from "../../adapter/index.ts";
import { gate, GateFailure, GATE_EXIT, pssBudget, PSS_BUDGET_MIB } from "./gates.mjs";

const HARNESS = fileURLToPath(new URL("./terminal-perf.mjs", import.meta.url));
const CHROME_PHASES = { inp: "./fleet-inp.mjs", heap: "./heap.mjs", render: "./render.mjs" };
const FIREFOX_PHASES = ["echo", "throughput", "cpu", "burst", "sparse", "paste"];
const HERDVIEW = fileURLToPath(new URL("../../", import.meta.url));
const USAGE = "usage: node test/perf/perf-driver.mjs <build-dir> [--out <dir>] [--only h,v,g] [--phases echo,throughput,cpu,burst,sparse,paste] [--samples N] [--relay-ms <x>] [--rtt-profile <file.json>]\n       node test/perf/perf-driver.mjs <build-dir> --only h --phases inp,heap,render [--fleet 4x250] [--sessions 3] [--samples 30] [--seconds 10] [--out <dir>]";

const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };

/** `<build-dir>` and `--out <dir>` belong to the driver; every other flag is passed through to the harness. */
function parseArgs(argv) {
  const out = { build: null, pass: [], out: null, phases: [], fleet: "4x250", sessions: 3, samples: 30, seconds: 10 };
  const value = (i, flag) => {
    const v = argv[i];
    if (v && !v.startsWith("--")) return v;
    throw new Error(`${flag} needs a value\n${USAGE}`);
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--phases") out.phases = String(value(++i, arg)).split(",").map((p) => p.trim()).filter(Boolean);
    else if (arg === "--fleet") out.fleet = String(value(++i, arg));
    else if (arg === "--sessions") out.sessions = Number(value(++i, arg)) || 3;
    else if (arg === "--samples") out.samples = Number(value(++i, arg)) || 30;
    else if (arg === "--seconds") out.seconds = Number(value(++i, arg)) || 10;
    else if (arg === "--out") {
      const dir = argv[++i];
      if (!dir || dir.startsWith("--")) throw new Error(`--out needs a directory\n${USAGE}`);
      out.out = resolve(dir);
    } else if (!arg.startsWith("-") && out.build == null) out.build = resolve(arg);
    else out.pass.push(arg);
  }
  if (!out.build) throw new Error(USAGE);
  if (!existsSync(join(out.build, "index.html"))) throw new Error(`no index.html in ${out.build}: build first (npm run build -- --outDir …)`);
  // Both lanes forward unknown flags; the Chrome lane consumes its own four.
  const chrome = out.phases.filter((p) => p in CHROME_PHASES);
  const firefox = out.phases.filter((p) => FIREFOX_PHASES.includes(p));
  const unknown = out.phases.filter((p) => !(p in CHROME_PHASES) && !FIREFOX_PHASES.includes(p));
  if (unknown.length) throw new Error(`unknown phase(s) ${unknown.join(", ")} — Chrome lane: ${Object.keys(CHROME_PHASES).join(",")}; Firefox lane: ${FIREFOX_PHASES.join(",")}`);
  if (chrome.length && firefox.length) throw new Error("Chrome phases (inp,heap,render) and Firefox phases cannot share a run: each lane owns its browser and fixture");
  out.chromePhases = chrome;
  out.firefoxPhases = firefox;
  const consumed = new Set(["--phases", "--fleet", "--sessions", "--samples", "--seconds", "--out"]);
  out.pass = out.pass.filter((token, index, all) => !consumed.has(token) && !consumed.has(all[index - 1]));
  return out;
}

const args = parseArgs(process.argv.slice(2));
const HC_BIN = process.env.HV_HC_BIN ?? "herdr-core";
const HERDR_BIN = process.env.HV_HERDR_BIN ?? "herdr";
const driver = { started: new Date().toISOString(), build: args.build, harnessExit: null, phases: args.phases };
const round1 = (n) => Math.round(n * 10) / 10;
const inpSummary = (await import("./fleet-inp.mjs")).inpSummary;

/** One §4 budget row per measurement, from the three Chrome lanes. Written once, by whichever phases ran. */
function summaryRows({ inp, heap, render }) {
  const rows = [];
  const mark = (measured, limit, unit, label) => (measured == null ? `không đo được` : measured <= limit ? `ĐẠT (${measured}${unit} ≤ ${limit}${unit})` : `LỆCH +${round1(measured - limit)}${unit} (${measured}${unit})`);
  if (inp?.targets) {
    // Reuses the lane's own percentile pass: one definition of a sample, not two.
    for (const row of inpSummary(inp).rows) rows.push(`| INP p75 ${row.label} (fleet ${inp.fleet.hosts}×${inp.fleet.panes}) | ${row.stats ? (row.stats.p75 <= 200 ? `ĐẠT (p75 ${row.stats.p75} ms ≤ 200 ms)` : `LỆCH +${round1(row.stats.p75 - 200)} ms`) : "không đo được"} |`);
  }
  if (heap) {
    const one = heap.phases?.onePane; const four = heap.phases?.fourPanes; const cyc = heap.phases?.cycles; const idle = heap.phases?.idlePss;
    if (one) rows.push(`| Heap 1 pane | ${mark(one.heapMiB, 10, " MiB")} |`);
    if (four) rows.push(`| Heap đỉnh | ${mark(four.peakMiB, 40, " MiB")} |`);
    if (cyc) rows.push(`| 20 lần mở/đóng, sau GC | ${mark(cyc.deltaMiB, 5, " MiB")} |`);
    // The ≤ 60 MiB row is scored by `pssBudget`, which knows the unit: a `source` heap record reads
    // "không kết luận" instead of being compared against a budget written for the packaged runtime
    // (O8-plan A2). The row used to read `idle.serverPssMiB`, a field no lane writes, so it always
    // printed "không đo được" — a gate that could never pass is not a gate.
    if (idle) {
      const verdict = pssBudget(heap);
      rows.push(`| Server rảnh PSS (unit ${verdict.unit}) | ${verdict.pss == null ? "không đo được" : verdict.applies ? `${verdict.ok ? "ĐẠT" : "LỆCH"} (${verdict.pss} MiB, ngân sách ≤ ${PSS_BUDGET_MIB} MiB)` : `${verdict.pss} MiB — không kết luận`} |`);
    }
  }
  if (render) {
    const budget = { idle: 3, log: 40, flood: 30 };
    for (const [name, limit] of Object.entries(budget)) {
      const row = render.phases?.[name];
      if (!row) continue;
      // A phase that never pushed load is not a measurement; it is recorded as such, not as a pass.
      const load = row.linesPerSecond ? ` · ${row.linesPerSecond} dòng/s` : "";
      rows.push(`| CPU renderer ${name}${load} | ${row.loadVerified === false ? `không đo được — ${row.note}` : mark(row.rendererPct, limit, " %")} |`);
    }
  }
  return rows;
}

if (args.chromePhases.length) {
  // Chrome lane: no outer fixture — each lane owns its own, and heap/render spawn their own product server.
  const loadavgStart = loadavg();
  console.log(`loadavg trước lane Chrome: ${loadavgStart ?? "?"}`);
  const records = {};
  const texts = [];
  const lanes = { inp: async () => (await import("./fleet-inp.mjs")).runInp({ build: args.build, fleet: (await import("./fleet-inp.mjs")).parseFleet(args.fleet), samples: args.samples, sessions: args.sessions }), heap: async () => (await import("./heap.mjs")).runHeap({ build: args.build }), render: async () => (await import("./render.mjs")).runRender({ build: args.build, seconds: args.seconds }) };
  for (const phase of args.chromePhases) {
    console.log(`\n=== ${phase} ===`);
    const t0 = Date.now();
    records[phase] = await lanes[phase]();
    records[phase].driverSeconds = Math.round((Date.now() - t0) / 1000);
    console.log(`  ${phase}: ${records[phase].driverSeconds} s`);
  }
  mkdirSync(args.out ?? join("/tmp", `hv-perf.${process.pid}`), { recursive: true });
  const rows = summaryRows(records);
  const meta = { lane: "chrome", phases: args.chromePhases, fleet: records.inp?.fleet ?? null, loadavgStart, loadavgEnd: loadavg() };
  writeFileSync(join(args.out ?? join("/tmp", `hv-perf.${process.pid}`), "raw.json"), JSON.stringify({ meta, inp: records.inp ?? { skipped: "không chạy" }, heap: records.heap ?? { skipped: "không chạy" }, render: records.render ?? { skipped: "không chạy" } }, null, 1) + "\n");
  // One "[Đ]" line per phase that actually ran, with the profile it ran under (C37): a number without
  // its measurement conditions is not a measurement.
  const macro = [];
  if (records.inp) macro.push(`- (\`[Đ]\` đo) INP: fleet tổng hợp ${records.inp.fleet.hosts}×${records.inp.fleet.panes} pane, ${args.sessions} phiên × ${args.samples} mẫu/loại, Chrome ${records.inp.profile?.browser?.version}, Event Timing \`durationThreshold: 16\`.`);
  if (records.heap) macro.push(`- (\`[Đ]\` đo) Heap/PSS: fixture Herdr \`hv-e2e\` + hc thật, ${records.heap.cycles} lần mở/đóng, PSS đọc từ \`/proc/<pid>/smaps_rollup\` sau 10 s rảnh.`);
  if (records.render) macro.push(`- (\`[Đ]\` đo) CPU: ${records.render.target ?? "pane TUI mirror"}, ${records.render.seconds} s mỗi pha, CPU luỹ kế từ \`SystemInfo.getProcessInfo\`. Tải do lane tự đẩy và tự đếm: ${Object.entries(records.render.phases ?? {}).filter(([, v]) => v.linesSent).map(([k, v]) => `${k} ${v.linesSent} dòng / ${v.loopSeconds}s (${v.linesPerSecond} dòng/s)`).join(", ")}; pha chỉ được tính khi có dòng thật sự gửi tới pane và pane vẽ lại.`);
  if (records.render?.phases?.idle) macro.push(`- Renderer rảnh ${records.render.phases.idle.rendererPct} % — Chrome headless composite liên tục ~61 fps khi không có gì đổi; SDD ghi 6.5 % cho Firefox, nên đây là cùng một hiện tượng, không phải hồi quy của lane này.`);
  const text = [
    `# §4 — INP · Heap/PSS · CPU renderer (Chrome ${records.render?.profile?.browser?.version ?? records.inp?.profile?.browser?.version ?? "?"})`,
    "", `Chạy ${new Date().toISOString()} · phases ${args.chromePhases.join(",")} · fleet ${args.fleet}`, "",
    "| Ngân sách §4 | Số đo / kết luận |", "|---|---|", ...rows, "",
    ...macro,
    `- Chrome headless = GL phần mềm (SwiftShader) [T] → GPU là số tham khảo, ngân sách GPU không kết luận.`,
    `- loadavg đầu/cuối: ${loadavgStart} · ${meta.loadavgEnd}`,
    `- raw đầy đủ: raw.json (inp/heap/render). Mỗi lane tự đóng browser, server và fixture của nó.`,
  ].join("\n");
  writeFileSync(join(args.out ?? join("/tmp", `hv-perf.${process.pid}`), "summary.md"), text + "\n");
  console.log(`\n${text}\n\nraw: ${join(args.out ?? join("/tmp", `hv-perf.${process.pid}`), "raw.json")}`);
  // The driver is only a convenience wrapper, but a run that writes a reassuring summary.md and exits 0
  // while a lane's gates would have failed is worse than no driver at all: the same checks run here.
  const { heapChecks } = await import("./heap.mjs");
  const { renderChecks } = await import("./render.mjs");
  const { inpChecks } = await import("./fleet-inp.mjs");
  const { inpSummary } = await import("./fleet-inp.mjs");
  const checks = [
    ...(records.inp ? inpChecks(records.inp, inpSummary(records.inp)) : []),
    ...(records.heap ? heapChecks(records.heap) : []),
    ...(records.render ? renderChecks(records.render) : []),
  ];
  try {
    gate("driver", checks);
    console.log(`driver: cổng xác thực đạt (${checks.length} kiểm tra trên ${args.chromePhases.join(",")})`);
    process.exit(0);
  } catch (error) {
    if (!(error instanceof GateFailure)) throw error;
    console.error(error.message);
    console.log(`raw/summary đã ghi; exit ${GATE_EXIT}`);
    process.exit(GATE_EXIT);
  }
}

console.log(`loadavg trước khi dựng fixture: ${loadavg() ?? "?"}`);
const fx = await fixtureUp({ herdr: resolveFixtureBin(HERDR_BIN), hc: resolveFixtureBin(HC_BIN) });
console.log(`fixture ${fx.scratch} · baseline tabs ${fx.baseline} · pids ${fx.pids.join(",")}`);
try {
  // A bare session has zero tabs: seed only this run's workspace (it disappears with the fixture).
  const tui = new NdjsonClient(fx.herdrSocket, 5000);
  try {
    const seeded = await tui.request("workspace.create", { label: "perf", cwd: fx.scratch });
    driver.workspace = seeded?.workspace?.workspace_id ?? JSON.stringify(seeded).slice(0, 120);
    console.log("seeded workspace", driver.workspace);
  } finally { tui.close?.(); }
  const argv = [HARNESS, args.build, fx.scratch, ...(args.out ? ["--out", args.out] : []), ...args.pass];
  driver.harnessArgv = argv.slice(1);
  driver.loadavgBeforeHarness = loadavg();
  console.log(`loadavg trước khi chạy harness: ${driver.loadavgBeforeHarness ?? "?"}`);
  console.log(`+ node ${argv.map((a) => JSON.stringify(a)).join(" ")}`);
  const child = spawn(process.execPath, argv, {
    cwd: HERDVIEW, // the harness imports adapter/, server/ and src/ from the checkout
    env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG ?? "C.UTF-8", HV_HC_BIN: HC_BIN, HV_HERDR_BIN: HERDR_BIN, ...(process.env.FIREFOX_BIN ? { FIREFOX_BIN: process.env.FIREFOX_BIN } : {}), ...(process.env.HV_PERF_RELAY_LOG ? { HV_PERF_RELAY_LOG: process.env.HV_PERF_RELAY_LOG } : {}) },
    stdio: ["ignore", "inherit", "inherit"],
  });
  driver.harnessExit = await new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => done(code ?? (signal ? `signal ${signal}` : null)));
  });
  // The driver's facts land in the harness's raw.json next to the harness's own (it records loadavg before each target).
  const rawPath = join(args.out ?? readFileSync("/tmp/hv-perf-last-path", "utf8").trim(), "raw.json");
  if (existsSync(rawPath)) {
    try {
      const raw = JSON.parse(readFileSync(rawPath, "utf8"));
      raw.meta.driver = { ...driver, fixture: { scratch: fx.scratch, pids: fx.pids, baselineTabs: fx.baseline }, loadavgAfterHarness: loadavg() };
      writeFileSync(rawPath, JSON.stringify(raw, null, 1) + "\n");
    } catch (error) { console.error(`raw.json not annotated: ${String(error.message ?? error)}`); }
  }
  console.log("harness exit", driver.harnessExit);
} finally {
  await fx.stop();
  console.log("fixture stopped");
}
process.exit(typeof driver.harnessExit === "number" ? driver.harnessExit : 1);
