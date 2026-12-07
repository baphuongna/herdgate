// node test/perf/perf-driver.mjs <build-dir> [--only h,v,g] [--phases echo,throughput,cpu,burst] [--out <dir>] [--samples N]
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
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureUp, resolveFixtureBin } from "../../scripts/verify.mjs";
import { NdjsonClient } from "../../adapter/index.ts";

const HARNESS = fileURLToPath(new URL("./terminal-perf.mjs", import.meta.url));
const HERDVIEW = fileURLToPath(new URL("../../", import.meta.url));
const USAGE = "usage: node test/perf/perf-driver.mjs <build-dir> [--out <dir>] [--only h,v,g] [--phases echo,throughput,cpu,burst,sparse,paste] [--samples N] [--relay-ms <x>] [--rtt-profile <file.json>]";

const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };

/** `<build-dir>` and `--out <dir>` belong to the driver; every other flag is passed through to the harness. */
function parseArgs(argv) {
  const out = { build: null, pass: [], out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--out") {
      const dir = argv[++i];
      if (!dir || dir.startsWith("--")) throw new Error(`--out needs a directory\n${USAGE}`);
      out.out = resolve(dir);
    } else if (!arg.startsWith("-") && out.build == null) out.build = resolve(arg);
    else out.pass.push(arg);
  }
  if (!out.build) throw new Error(USAGE);
  if (!existsSync(join(out.build, "index.html"))) throw new Error(`no index.html in ${out.build}: build first (npm run build -- --outDir …)`);
  return out;
}

const args = parseArgs(process.argv.slice(2));
const HC_BIN = process.env.HV_HC_BIN ?? "herdr-core";
const HERDR_BIN = process.env.HV_HERDR_BIN ?? "herdr";
const driver = { started: new Date().toISOString(), build: args.build, harnessExit: null };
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
