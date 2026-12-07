// Heap, DOM counters and idle PSS on the real fixture (O8-3f item 3), driven by a private Chrome over
// CDP (./chrome.mjs). H is the hc-attach target of test/perf/terminal-perf.mjs: `fixtureUp`'s Herdr
// `hv-e2e` + hc under a /tmp/hv-real.* scratch, the built app served from a pid of its own.
//
// Two units, and the difference is the whole point (O8-plan A2, DEV-LOOP C37):
//   `source`   (default) — `serve-build.mjs` imports `adapter/*.ts` + `server/bridge.ts`, so the tree's
//              TypeScript runs through Node's type stripping. Kept so the two numbers can be compared.
//   `packaged` (`--package <tgz>`) — the release tarball installed into a throw-away prefix outside the
//              repo, the bridge started by the command that ships: `bin/herdgate.mjs view --foreground`
//              over the compiled `dist/view-runtime/` tree. That is the program the PSS budget is about;
//              the source lane's 60.5–71 MiB was a different program.
//
// What is measured, after `HeapProfiler.collectGarbage` + `Runtime.getHeapUsage`:
//   (i)   heap after load with one hc terminal open;
//   (ii)  four terminals open → heap, delta per pane = (heap4 − heap1) / 3, and the peak heap seen by
//         polling every 250 ms while the three more terminals open;
//   (iii) 20 open/close cycles of one terminal → heap after GC, compared with the heap before them;
//   (iv)  `Memory.getDOMCounters` (nodes, jsEventListeners) before and after the 20 cycles;
//   (v)   the server's idle PSS: `/proc/<bridge pid>/smaps_rollup` `Pss:` after 10 s with one pane and
//         nothing typed; the Chrome renderer's own PSS from `SystemInfo.getProcessInfo` + /proc, for
//         reference only. The ≤ 60 MiB budget applies to `unit = packaged` only — on the source unit
//         the report says "không kết luận" rather than compare a dev-mode runtime with a shipped one.
//
// Nothing here touches a product file. Every terminal this lane opens it also kills (`terminal.kill`
// through hc, the same RPC the app's ✕ uses) and the fixture is stopped in `finally`.
//
//   node test/perf/heap.mjs <build-dir> [--out <dir>] [--cycles 20]
//   node test/perf/heap.mjs [<build-dir>] --package <tgz> [--out <dir>] [--cycles 20]
//
// A run that cannot measure refuses instead of printing a number (C40): missing tarball, a digest that
// disagrees with `SHA256SUMS` beside it, an install that fails, or a packaged entry that does not come up
// → `refused` with the reason, exit 3, and no PSS in the report.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { finish, pssBudget, PSS_BUDGET_MIB } from "./gates.mjs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { fixtureUp } from "../../scripts/verify.mjs";
import { chrome } from "./chrome.mjs";
import { Refusal, REFUSED_EXIT } from "./refusal.mjs";
import { installPackage, packagedBuildDir, startPackagedBridge } from "./packaged.mjs";

const MiB = 1024 * 1024;
const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };
const round1 = (x) => Math.round(x * 10) / 10;

/** sha256 of one file's bytes. */
export function sha256Of(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** sha256 of whatever a URL really returns — the check that the served build is the one on disk. */
async function sha256OfUrl(url) {
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok) throw new Error(`GET ${url} → ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  return createHash("sha256").update(bytes).digest("hex");
}

/** `Pss:` of one pid, in MiB, from `/proc/<pid>/smaps_rollup`; null when unreadable. */
export function pssMiB(pid) {
  try {
    const text = readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
    const kb = Number(/^Pss:\s+(\d+) kB/m.exec(text)?.[1] ?? NaN);
    return Number.isFinite(kb) ? round1(kb / 1024) : null;
  } catch { return null; }
}

/** `/proc/<pid>/cmdline` with NULs as spaces; null when unreadable or already gone. */
export function cmdlineOf(pid) {
  try { return readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean).join(" "); }
  catch { return null; }
}

/**
 * One reading of one pid: the PSS number and the cmdline that says whose it is, read from the SAME pid.
 * The gate identifies the pid by its cmdline, so the number and the identity must come from one call —
 * two separate reads let a lane print the harness's PSS under the server's name (parent mutant M6).
 */
export function pssOf(pid) {
  return { pid, pssMiB: pssMiB(pid), cmdline: cmdlineOf(pid) };
}

/** The hc fixture CLI, through the official client (same RPCs the app uses). */
const hcCli = (env, args) => spawnSync(process.env.HV_HC_BIN ?? "hc", args, { encoding: "utf8", env, timeout: 20_000 });
function hcLive(env) { try { return JSON.parse(hcCli(env, ["ls", "--json"]).stdout).terminals ?? []; } catch { return null; } }

/** Find a visible element by its text (or aria-label) and its centre; `fn` runs in the page. */
const BY_TEXT = (text, selector) => `(() => {
  const wanted = ${JSON.stringify(text)};
  const nodes = [...document.querySelectorAll(${JSON.stringify(selector ?? "*")})];
  const el = nodes.find((node) => node.getClientRects().length > 0 &&
    ((node.innerText ?? "").trim() === wanted || node.getAttribute("aria-label") === wanted ||
     [...node.children].every((c) => !c.getClientRects().length) && (node.textContent ?? "").trim() === wanted));
  if (!el) return null;
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, text: (el.innerText ?? "").trim().slice(0, 40) };
})()`;

/** A real click on the first visible element whose text/aria-label is `text`; waits for it first. */
async function clickText(page, text, selector, { timeoutMs = 8000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const box = await page.eval(BY_TEXT(text, selector));
    if (box) { await page.clickAt(box.x, box.y); return box; }
    if (Date.now() > deadline) throw new Error(`no visible ${selector ?? "*"} whose text is ${JSON.stringify(text)}`);
    await delay(100);
  }
}

/** Set a labelled input's value the way React hears it (the dialog's TextField). */
async function fillLabeled(page, name, value) {
  const filled = await page.eval((label, text) => {
    const labels = [...document.querySelectorAll("dialog[open] label")];
    const found = labels.find((el) => el.textContent.trim() === label) ?? labels.find((el) => el.textContent.includes(label));
    const input = found?.querySelector("input") ?? document.getElementById(found?.htmlFor ?? "");
    if (!input) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }, name, value);
  if (!filled) throw new Error(`no input labelled ${JSON.stringify(name)} in the open dialog`);
}

/** Open one hc terminal from the UI's single "New…" dialog; returns the label it was created with. */
async function createTerminal(page, label) {
  await clickText(page, "Herdview menu");
  await clickText(page, "New terminal or workspace…", '[role="menuitem"]');
  await page.until(() => !!document.querySelector('dialog[open][data-testid="hv-new-dialog"]'), "New… dialog", 5000);
  await clickText(page, "Terminal", 'dialog[open] [data-testid="hv-new-kind"] [role="radio"]');
  await page.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.trim() === "Terminal", "Terminal kind", 3000);
  await fillLabeled(page, "Label", label);
  await clickText(page, "Create Terminal", "dialog[open] button");
  await page.until((name) => {
    const pane = [...document.querySelectorAll(".hv-pane")].find((el) => el.querySelector(".hv-pane-header")?.textContent.includes(name));
    return !!pane && !!pane.querySelector(".xterm-rows")?.textContent;
  }, `hc terminal ${label} ready`, 20_000, label);
}

/** Kill one hc terminal by the label the app shows, through hc (the RPC the pane's ✕ ends in). */
async function killTerminal(hcEnv, label) {
  const list = hcLive(hcEnv) ?? [];
  const mine = list.find((terminal) => terminal.name === label);
  if (!mine) return { killed: false, note: `no live hc terminal named ${label}` };
  const killed = hcCli(hcEnv, ["kill", mine.address, "--json"]);
  const removed = hcCli(hcEnv, ["rm", mine.address, "--json"]);
  return { killed: killed.status === 0 && removed.status === 0, address: mine.address, out: (killed.stdout + removed.stdout).slice(0, 200) };
}

/**
 * Whether a pane carrying this terminal's label is still in the DOM. Counting `.xterm-rows` cannot
 * answer that: the Workbench draws only the selected pane, so the count drops by one whenever another
 * tab is selected and stays the same when a frame leaks into an equal count. The label is exact.
 */
async function framePresent(page, label) {
  return page.eval((wanted) => {
    const hit = [...document.querySelectorAll(".hv-pane")].some((pane) => (pane.textContent ?? "").includes(wanted));
    return hit;
  }, label).catch(() => null);
}

/**
 * Wait for a killed terminal's pane to leave the DOM. The tab is removed when the inventory next
 * refreshes (`VISIBLE_POLL_MS` = 3000), so reading the DOM the instant `hc kill` returns reports the
 * pane still present — that is latency, not a leak. Returns whether it left, and how long it took.
 */
async function waitFrameGone(page, label, timeoutMs = 15_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if ((await framePresent(page, label)) === false) return { gone: true, ms: Date.now() - startedAt };
    await delay(150);
  }
  return { gone: false, ms: Date.now() - startedAt };
}

/** Wait until the page shows fewer `.xterm-rows` with text than `before` (a closed terminal's frame unmounted). */
async function waitPanes(page, count, timeoutMs = 20_000) {
  return page.until((limit) => document.querySelectorAll(".hv-pane .xterm-rows").length <= limit, `at most ${count} terminal frames`, timeoutMs, count).catch(() => false);
}

/**
 * The server the lane measures, as a small object so `source` and `packaged` differ in one place.
 *
 * `source`  — `serve-build.mjs <build>` in its own pid: the product's bridge over the tree's `.ts`
 *             through Node's type stripping. The served build is proven by three digests (on disk, over
 *             HTTP, and the one the server prints), which is what makes "measured the wrong build"
 *             impossible to miss (C41).
 * `packaged` — the release tarball's own `herdgate view --foreground`, so the dist is whatever the
 *             package ships and the runtime is the compiled `dist/view-runtime/` tree. The `servedBuild` proof is
 *             the package's `herdview/dist/index.html` against what the bridge hands out.
 *
 * Both return `{ pid, port, buildDir, servedBuild, stop(), tail() }`; everything after this point in the
 * lane is identical, which is the only way the two numbers are comparable.
 */
async function startSourceServer({ build, fixture }) {
  const hcSocketPath = join(fixture.scratch, "hc.sock");
  const tuiSocketPath = join(fixture.scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
  // The page has to be served from the build this lane was given. `server/main.ts` serves the
  // checkout's own `herdview/dist` (main.ts:24), so a run pointed at another `--outDir` measured
  // whatever was last built into the repo — this lane serves `build` through its own wrapper in a
  // child pid instead. The bridge and `adapter/` are the product's; only `dist` changes.
  const child = spawn(process.execPath, [fileURLToPath(new URL("./serve-build.mjs", import.meta.url)), build], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    env: {
      PATH: process.env.PATH, HOME: join(fixture.scratch, "home"), LANG: process.env.LANG ?? "C.UTF-8",
      HERDVIEW_HOST: "127.0.0.1", HERDVIEW_PORT: "0", HERDVIEW_SCOPE: "act",
      // Test hook only: `gate-mutants.mjs` serves a different directory to prove this lane notices.
      ...(process.env.HV_SERVE_INSTEAD ? { HV_SERVE_INSTEAD: process.env.HV_SERVE_INSTEAD } : {}),
      HC_SOCKET: hcSocketPath, HERDR_SOCKET_PATH: tuiSocketPath,
      XDG_CONFIG_HOME: join(fixture.scratch, "config"), XDG_DATA_HOME: join(fixture.scratch, "data"), XDG_STATE_HOME: join(fixture.scratch, "state"),
      ...(process.env.HERDVIEW_HERDR_BIN ? { HERDVIEW_HERDR_BIN: process.env.HERDVIEW_HERDR_BIN } : {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "exit").catch(() => {});
  let text = "";
  const collect = (data) => { text = (text + String(data)).slice(-4000); };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const port = await new Promise((resolve_, reject) => {
    const deadline = Date.now() + 30_000;
    const timer = setInterval(() => {
      const match = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(text);
      if (match) { clearInterval(timer); resolve_(Number(match[1])); }
      else if (Date.now() > deadline) { clearInterval(timer); reject(new Error(`serve-build printed no port in 30 s: ${text.slice(-500)}`)); }
      else if (child.exitCode !== null) { clearInterval(timer); reject(new Error(`serve-build exited (${child.exitCode}): ${text.slice(-500)}`)); }
    }, 100);
  });
  return {
    pid: child.pid, port, exited, buildDir: build,
    announced: (/serving build (\S+)/.exec(text) ?? [])[1] ?? null,
    sha256FromLog: (/sha256 ([0-9a-f]{64}) index.html/.exec(text) ?? [])[1] ?? null,
    command: "node test/perf/serve-build.mjs <build>",
    note: "the product's bridge (server/bridge.ts + adapter/) in its own pid, serving the lane's build; PSS from /proc/<pid>/smaps_rollup",
    tail: () => text.slice(-600),
  };
}

/**
 * The packaged bridge: the tarball's `herdgate view` over the tarball's own `herdview/dist`.
 * `packaged` carries the install record that goes into `raw.json`, and `installed.cleanup()` is the
 * caller's to run — the prefix outlives the server on purpose, so its log is still readable when the
 * run is over.
 */
async function startPackagedServer({ installed, buildDir, fixture, log }) {
  const env = {
    PATH: process.env.PATH, HOME: join(fixture.scratch, "home"), LANG: process.env.LANG ?? "C.UTF-8", TERM: "dumb",
    XDG_CONFIG_HOME: join(fixture.scratch, "config"), XDG_DATA_HOME: join(fixture.scratch, "data"), XDG_STATE_HOME: join(fixture.scratch, "state"),
    XDG_RUNTIME_DIR: join(fixture.scratch, "run"),
    HC_SOCKET: join(fixture.scratch, "hc.sock"),
    HERDR_SOCKET_PATH: join(fixture.scratch, "config/herdr/sessions/hv-e2e/herdr.sock"),
  };
  const bridge = await startPackagedBridge(installed, env, { log });
  return {
    pid: bridge.pid, port: bridge.port, exited: bridge.exit, buildDir, installed,
    announced: buildDir,
    // The packaged bridge does not print a digest; the identity is the tarball's own `index.html`, and
    // the lane hashes what the bridge hands out against it below.
    sha256FromLog: null,
    command: `${installed.entry.bin} view --foreground --no-open --port 0`,
    note: "the package's own herdgate view over the compiled dist/view-runtime tree; PSS from /proc/<pid>/smaps_rollup",
    tail: () => String(bridge.log()).slice(-600),
    stop: () => bridge.stop(),
  };
}

/** The whole heap lane. Returns the raw record; the caller writes it. */
export async function runHeap({ build = null, cycles = 20, installed = null, log = console.log }) {
  const record = { started: new Date().toISOString(), loadavg: loadavg(), cycles, phases: {} };
  const hcEnvFor = (fixture) => ({
    PATH: process.env.PATH, HOME: join(fixture, "home"), XDG_CONFIG_HOME: join(fixture, "config"), XDG_DATA_HOME: join(fixture, "data"),
    XDG_STATE_HOME: join(fixture, "state"), XDG_RUNTIME_DIR: join(fixture, "run"), HC_SOCKET: join(fixture, "hc.sock"), HC_SESSION: "herdview-fixture",
  });
  const fixture = await fixtureUp({
    herdr: process.env.HV_HERDR_BIN ?? "herdr",
    hc: process.env.HV_HC_BIN ?? "herdr-core",
  });
  const hcEnv = hcEnvFor(fixture.scratch);
  let browser, hcSpawned, serverPid = null, serverExit = Promise.resolve(), stopServer = null;
  let serverLogOf = () => "";
  const created = [];
  try {
    record.fixture = { scratch: fixture.scratch, pids: fixture.pids, baselineTabs: fixture.baseline };
    // hc: reuse a running one, else start it and remember the pid to stop (the harness's own rule).
    const status = (() => { try { return JSON.parse(spawnSync(process.env.HV_HC_BIN ?? "hc", ["server", "status", "--json"], { encoding: "utf8", env: hcEnv, timeout: 20_000 }).stdout); } catch { return null; } })();
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    if (status?.pid && alive(status.pid)) record.hc = { pid: status.pid, mode: "reused" };
    else {
      spawnSync(process.env.HV_HC_BIN ?? "hc", ["server", "start", "--json"], { encoding: "utf8", env: hcEnv, timeout: 30_000 });
      let boot = null;
      for (let i = 0; i < 20; i++) {
        await delay(400);
        try { boot = JSON.parse(spawnSync(process.env.HV_HC_BIN ?? "hc", ["server", "status", "--json"], { encoding: "utf8", env: hcEnv, timeout: 20_000 }).stdout); } catch { /* keep polling */ }
        if (boot?.pid && alive(boot.pid)) break;
      }
      hcSpawned = boot?.pid && alive(boot.pid) ? boot.pid : null;
      record.hc = { pid: hcSpawned, mode: hcSpawned ? "spawned-by-heap-lane" : "start-failed" };
    }
    const before = hcLive(hcEnv) ?? [];
    record.hcInventory = { before: before.length };

    // The unit decides which program is measured — nothing else in the lane changes, which is what
    // makes the packaged number comparable with the source one.
    const unit = installed ? "packaged" : "source";
    const started = unit === "packaged"
      ? await startPackagedServer({ installed, buildDir: installed.buildDir, fixture, log })
      : await startSourceServer({ build, fixture });
    serverPid = started.pid;
    serverExit = started.exited;
    serverLogOf = started.tail;
    const port = started.port;
    const servedBuildDir = started.buildDir;
    record.profile = { unit, ...(unit === "packaged" ? {
      package: {
        tgz: installed.tgz, sha256: installed.sha256, expectedSha256: installed.expectedSha256,
        name: installed.name, version: installed.version,
        installedCount: installed.installedCount, dependencies: installed.dependencies,
        entry: installed.entry.bin, compiled: installed.entry.compiled,
        installDir: installed.installDir,
      },
    } : {}) };
    record.server = { pid: serverPid, port, command: started.command, note: started.note };
    // Which build was measured, proven rather than intended: the sha256 of the /index.html the server
    // actually hands out against the sha256 of <build-dir>/index.html, plus the directory it announced.
    // The packaged unit has no digest line to compare with, so its third value is the tarball's own
    // `index.html` — the file the package ships — rather than null.
    record.servedBuild = {
      dir: servedBuildDir, announced: started.announced, sha256FromLog: unit === "packaged" ? sha256Of(join(servedBuildDir, "index.html")) : started.sha256FromLog,
    };
    record.servedBuild.sha256OnDisk = sha256Of(join(servedBuildDir, "index.html"));
    record.servedBuild.sha256OverHttp = await sha256OfUrl(`http://127.0.0.1:${port}/index.html`).catch((error) => `error: ${error.message}`);
    record.servedBuild.matches = record.servedBuild.sha256OverHttp === record.servedBuild.sha256OnDisk && record.servedBuild.sha256OnDisk === record.servedBuild.sha256FromLog;
    record.servedBuild.distFromPackage = unit === "packaged";
    stopServer = started.stop ?? null;

    browser = await chrome({ width: 1440, height: 900 });
    // The browser part is added to the same object the unit lives in — assigning a fresh `profile` here
    // dropped `unit` and `package` from the record, which made a packaged run report itself as `source`.
    record.profile.browser = { name: "google-chrome", version: browser.version, flags: browser.flags };
    const page = await browser.newPage();
    // The first hello opens the Setup guide, whose modal would swallow every click the lane makes:
    // both prefs are seeded on the app's origin first (an image document — no app script, like
    // test/ui/firefox.mjs does), then the app boots on a settled device.
    await page.navigate(`http://127.0.0.1:${port}/icon-192.png`);
    await page.eval(() => {
      localStorage.setItem("herdview.pref.s8.guideDone", "true");
      localStorage.setItem("herdview.pref.s8.tipsDone", "true");
      return true;
    });
    await page.navigate(`http://127.0.0.1:${port}/`);
    // The shell is up when the rail and the Workbench are drawn; with no terminal yet the Workbench
    // shows its empty state ("No active terminals"/"Create terminal") — that is the starting point.
    await page.until(() => !!document.querySelector('[data-testid="x4-explorer"]') && !!document.querySelector("main"), "app shell", 30_000);
    await page.until(() => {
      const text = document.body.innerText;
      return text.includes("Create terminal") || document.querySelectorAll(".xterm-rows").length > 0;
    }, "backend inventory settled", 20_000).catch(() => {});
    await delay(1000);

    // (i) one terminal: the heap after load, after a major GC.
    const first = `heap-${Date.now()}-1`;
    await createTerminal(page, first);
    created.push(first);
    await delay(1200); // the attach stream settles
    await page.eval(() => document.querySelector("body").click()); // no focus games: nothing typed from here on
    await page.gc();
    const heap1 = await page.heap();
    const dom1 = await page.domCounters();
    record.phases.onePane = { heapMiB: round1(heap1.usedSize / MiB), heapTotalMiB: round1(heap1.totalSize / MiB), embedderMiB: heap1.embedderHeapUsedSize == null ? null : round1(heap1.embedderHeapUsedSize / MiB), dom: dom1 };

    // (ii) three more terminals: the peak is polled every 250 ms while they open.
    const more = [];
    let peak = heap1.usedSize;
    let polling = true;
    const poll = (async () => { while (polling) { try { const now = await page.heap(); if (now.usedSize > peak) peak = now.usedSize; } catch { /* page busy */ } await delay(250); } })();
    for (let i = 2; i <= 4; i++) {
      const label = `heap-${Date.now()}-${i}`;
      await createTerminal(page, label);
      created.push(label);
      more.push(label);
      const now = await page.heap();
      if (now.usedSize > peak) peak = now.usedSize;
    }
    polling = false;
    await poll.catch(() => {});
    await delay(1200);
    await page.gc();
    const heap4 = await page.heap();
    record.phases.fourPanes = {
      // The Workbench draws exactly one terminal frame at a time (its own selected pane; an hc
      // terminal cannot be split), so this is the cost of four open terminals — session + attach
      // stream each — not four xterm canvases. `frames` records what was on screen.
      heapMiB: round1(heap4.usedSize / MiB), heapTotalMiB: round1(heap4.totalSize / MiB),
      note: "4 terminal mở (4 tab), 1 khung xterm vẽ tại một lúc — delta/pane là chi phí session/attach",
      deltaPerPaneMiB: round1((heap4.usedSize - heap1.usedSize) / 3 / MiB),
      peakMiB: round1(peak / MiB),
      frames: await page.eval(() => document.querySelectorAll(".hv-pane .xterm-rows").length),
    };

    // (iii) 20 open/close cycles of one terminal: each closes the one it opened, through hc.
    const baselineHeap = heap4.usedSize;
    const baselineDom = await page.domCounters();
    const cycleLog = [];
    for (let i = 1; i <= cycles; i++) {
      const label = `heap-${Date.now()}-c${i}`;
      const openedAt = Date.now();
      const framesBefore = await page.eval(() => document.querySelectorAll(".hv-pane .xterm-rows").length);
      await createTerminal(page, label);
      created.push(label);
      // `framesOpen` is read *after* the new pane can have mounted: reading it immediately after the dialog
      // closes races the mount and reports the pre-open count, which then makes `framesAfterClose` look
      // one-too-many in every cycle. The wait is bounded and its outcome is recorded, not assumed.
      const mounted = await waitPanes(page, framesBefore + 1, 10_000);
      const framesOpen = await page.eval(() => document.querySelectorAll(".hv-pane .xterm-rows").length);
      const closed = await killTerminal(hcEnv, label);
      // The pane leaves when the inventory refreshes, so this waits rather than sampling once. A frame
      // still present after the bound is the leak this phase measures; `framesAfterClose` above the
      // pre-open count is the same fact seen as a number.
      const gone = await waitFrameGone(page, label);
      const unmounted = gone.gone;
      const framesAfterClose = await page.eval(() => document.querySelectorAll(".hv-pane .xterm-rows").length);
      const frameStillPresent = !gone.gone;
      cycleLog.push({ i, framesBefore, opened: framesOpen, mounted, closed: closed.killed, unmounted, frameGoneMs: gone.ms, framesAfterClose, frameStillPresent, ms: Date.now() - openedAt, ...(closed.note ? { note: closed.note } : {}) });
      if (!unmounted) { await delay(1500); } // a frame that did not unmount is a fact, not something to hide
    }
    await delay(1000);
    await page.gc();
    const heapAfter = await page.heap();
    const domAfter = await page.domCounters();
    record.phases.cycles = {
      cycles,
      heapBeforeMiB: round1(baselineHeap / MiB), heapAfterMiB: round1(heapAfter.usedSize / MiB),
      deltaMiB: round1((heapAfter.usedSize - baselineHeap) / MiB),
      domBefore: baselineDom, domAfter,
      domDelta: { nodes: domAfter.nodes - baselineDom.nodes, listeners: domAfter.jsEventListeners - baselineDom.jsEventListeners, documents: domAfter.documents - baselineDom.documents },
      allClosed: cycleLog.every((item) => item.closed === true),
      allUnmounted: cycleLog.every((item) => item.unmounted === true),
      cycles_: cycleLog,
    };

    // (v) the server's idle PSS: 10 s with one pane on screen and nothing typed. The extra terminals
    // this lane opened are gone (each killed above); the first one stays, so the page is "one pane".
    await delay(10_000);
    record.phases.idlePss = {
      serverPid,
      // The PSS gate is only meaningful if this pid really is the bridge: `/proc/<pid>/cmdline` names
      // `serve-build.mjs` for the server and `heap.mjs` for the harness (a lane once measured itself).
      // One reading per pid — number and identity from the same call — is all the gate can check.
      serverReading: pssOf(serverPid),
      // Reference only: the lane process (Chrome's parent) so a reader can see the two pids differ.
      harnessReading: pssOf(process.pid),
      rendererPssMiB: null,
      frames: await page.eval(() => document.querySelectorAll(".hv-pane .xterm-rows").length),
      heapIdleMiB: round1((await page.heap()).usedSize / MiB),
      loadavg: loadavg(),
    };
    const info = await browser.processInfo();
    // A sum of PSS readings, rounded once at the end: summing already-rounded parts printed
    // `160.10000000000002 MiB`, which is a float artifact, not a measurement.
    const sumPss = (entries) => {
      const values = entries.map((entry) => pssMiB(entry.id)).filter((value) => value != null);
      return values.length ? round1(values.reduce((a, b) => a + b, 0)) : null;
    };
    const renderers = (info.processInfo ?? []).filter((entry) => entry.type === "renderer");
    record.phases.idlePss.renderers = renderers.map((entry) => ({ pid: entry.id, cpuTime: entry.cpuTime, pssMiB: pssMiB(entry.id) }));
    record.phases.idlePss.rendererPssMiB = sumPss(renderers);
    record.phases.idlePss.gpuPssMiB = sumPss((info.processInfo ?? []).filter((entry) => /gpu/i.test(entry.type)));
    // The budget's window is 10 s; a second reading 20 s later tells whether the first was a warm-up
    // (the server starts, reads its inventory and settles). The budget line uses the 10 s number.
    await delay(20_000);
    record.phases.idlePss.late = { afterSeconds: 30, serverReading: pssOf(serverPid), loadavg: loadavg(), heapIdleMiB: round1((await page.heap()).usedSize / MiB) };
    record.pageErrors = page.err().slice(0, 5);
    await page.close();
  } finally {
    try { await browser?.close(); } catch { /* best effort */ }
    // Close exactly the terminals this lane opened (by label), then the fixture's own inventory check.
    for (const label of created) { try { await killTerminal(hcEnv, label); } catch { /* already gone */ } }
    record.hcInventory.after = (hcLive(hcEnv) ?? []).length;
    record.hcInventory.leftovers = (hcLive(hcEnv) ?? []).filter((terminal) => created.includes(terminal.name)).length;
    try {
      if (serverPid) {
        const alive = () => { try { process.kill(serverPid, 0); return true; } catch { return false; } };
        if (stopServer) await stopServer();
        else {
          if (alive()) process.kill(serverPid, "SIGTERM");
          await Promise.race([serverExit, delay(4000, undefined, { ref: false })]);
          if (alive()) process.kill(serverPid, "SIGKILL");
        }
        record.server.stopped = !alive();
        record.server.tail = serverLogOf().slice(-600);
      }
    } catch { /* already gone */ }
    try { await fixture.stop(); } catch (error) { record.fixtureStopError = String(error.message ?? error); }
    // The installed prefix is outside the repo and this lane is its only owner: removing it after the
    // server's log has been read into the record keeps /tmp from accumulating a full package install
    // per run. A run killed by `timeout` leaves it behind under /tmp/hv-pkg-* — that is a fact, not a leak.
    if (hcSpawned) {
      for (let i = 0; i < 25; i++) { try { process.kill(hcSpawned, 0); } catch { break; } await delay(200); }
      try { process.kill(hcSpawned, "SIGTERM"); } catch { /* already gone */ }
      for (let i = 0; i < 25; i++) { try { process.kill(hcSpawned, 0); } catch { break; } await delay(200); }
      try { process.kill(hcSpawned, "SIGKILL"); } catch { /* already gone */ }
      record.hc.stopped = (() => { try { process.kill(hcSpawned, 0); return false; } catch { return true; } })();
    }
    record.finished = new Date().toISOString();
    record.durationMs = Date.now() - Date.parse(record.started);
    log(`heap lane done in ${Math.round(record.durationMs / 1000)} s`);
  }
  return record;
}

function parseArgs(argv) {
  const usage = "usage: node test/perf/heap.mjs [<build-dir>] [--package <tgz>] [--cycles 20] [--out <dir>]\n"
    + "  <build-dir> is required for the source unit (the default) and unnecessary with --package, which\n"
    + "  serves the tarball's own herdview/dist.";
  const out = { build: null, cycles: 20, out: null, pkg: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cycles") out.cycles = Math.max(1, Math.min(100, Number(argv[++i]) || 20));
    else if (arg === "--out") out.out = resolve(argv[++i]);
    else if (arg === "--package") {
      const value = argv[++i];
      if (!value || value.startsWith("-")) throw new Error(`--package needs a path to a .tgz\n${usage}`);
      out.pkg = resolve(value);
    } else if (!arg.startsWith("-") && out.build == null) out.build = resolve(arg);
    else throw new Error(`unknown argument ${arg}\n${usage}`);
  }
  // A build directory plus --package is a second, contradictory answer to "what is served": the packaged
  // bridge always serves the tarball's own dist, so accepting one would only mislead the report.
  if (out.pkg && out.build) throw new Error(`--package and <build-dir> are exclusive: the packaged unit serves the tarball's own dist\n${usage}`);
  if (!out.pkg && !out.build) throw new Error(usage);
  return out;
}

/** A refusal written to the output directory: the reason, no number, exit 3. */
function writeRefusal(dir, error, requested) {
  const refusal = { refused: error.code, why: error.message, requested, at: new Date().toISOString() };
  writeFileSync(join(dir, "heap.json"), JSON.stringify(refusal, null, 1) + "\n");
  const text = ["# Heap/PSS — TỰ CHẶN", "", `\`refused: ${error.code}\` — ${error.message}`, "", "Không có số nào được in: lần chạy này không đo được đơn vị đã yêu cầu."];
  writeFileSync(join(dir, "heap.md"), text.join("\n") + "\n");
  console.error(text.join("\n"));
}

/**
 * The lane's own entry point, with the refusal path in front of everything else: a run that cannot
 * produce a number says why and exits `REFUSED_EXIT` — it does not print a PSS it cannot stand behind
 * (C40). The refusal is written next to the report so a reader of the directory sees it too.
 *
 * The install happens here rather than inside `runHeap` so that a tarball that cannot be installed is
 * refused before a Herdr fixture, an hc server and a Chrome have been brought up for a run that cannot
 * finish. The prefix is removed in `finally`, after the record — including the bridge's log tail — is on
 * disk; a run killed by `timeout` leaves it under `/tmp/hv-pkg-*`, which is a fact about the run, not a
 * leak this lane can prevent.
 */
async function main(argv) {
  const args = parseArgs(argv);
  const dir = args.out ?? join("/tmp", `hv-heap.${process.pid}`);
  mkdirSync(dir, { recursive: true });
  const requested = { build: args.build, package: args.pkg, cycles: args.cycles };
  let installed = null;
  try {
    try {
      if (args.pkg) {
        installed = await installPackage(args.pkg, { log: (line) => console.log(line) });
        installed.buildDir = packagedBuildDir(installed);
      }
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      writeRefusal(dir, error, requested);
      return REFUSED_EXIT;
    }
    let record;
    try {
      record = await runHeap({ build: args.build, cycles: args.cycles, installed });
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      writeRefusal(dir, error, requested);
      return REFUSED_EXIT;
    }
    writeFileSync(join(dir, "heap.json"), JSON.stringify(record, null, 1) + "\n");
    const lines = heapReport(record);
    writeFileSync(join(dir, "heap.md"), lines.join("\n") + "\n");
    console.log(lines.join("\n"));
    console.log(`raw: ${join(dir, "heap.json")}`);
    return finish("heap", () => {}, heapChecks(record));
  } finally {
    if (installed) {
      try { installed.cleanup(); } catch { /* the prefix is under /tmp; a stuck file is not worth failing on */ }
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // A bad invocation is the caller's error, not a measurement: plain usage on stderr, exit 2 — the same
  // status `serve-build.mjs` and `gate-mutants.mjs` use for "you did not ask me for something I can do".
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    if (!/^(usage|unknown argument|--package)/.test(String(error.message))) throw error;
    console.error(error.message);
    process.exitCode = 2;
  }
}

/**
 * The checks that decide whether this run is a measurement at all.
 * Order matters for readability only — `finish` collects every failure.
 */
export function heapChecks(record) {
  const served = record.servedBuild ?? {};
  const cyc = record.phases?.cycles ?? null;
  const idle = record.phases?.idlePss ?? null;
  // The requested count, from the lane invocation — never from the object being checked. A record that
  // measured 0 of 20 must not be allowed to claim it measured 0 of 0.
  const expected = record.cycles ?? null;
  const cycleLog = cyc?.cycles_ ?? [];
  // A cycle is clean when the terminal died and its pane is gone from the DOM. The frame *count* is
  // recorded but not gated: the Workbench draws only the selected pane, so between two cycles the count
  // legitimately swings between 0 and n as tabs are selected — it caught that wobble, not a leak. The
  // label probe is the leak signal: a pane still carrying this terminal's name after the kill is one.
  const badCycles = cycleLog.filter((item) => item.closed !== true || item.unmounted !== true || item.frameStillPresent !== false);
  return [
    // F1 — the numbers belong to the build handed in, not to whatever `dist` the tree happened to have.
    { name: "servedBuild.matches", check: () => ({
      ok: served.matches === true,
      why: `build phục vụ không khớp: dir=${served.dir} đĩa=${served.sha256OnDisk} http=${served.sha256OverHttp} server=${served.sha256FromLog}`,
    }) },
    // F3a — a zero-cycle run reports "all closed" over an empty array, which is vacuously true.
    { name: "cycles đủ số", check: () => ({
      ok: cycleLog.length === expected && cycleLog.length > 0,
      why: `chỉ ${cycleLog.length}/${expected} chu kỳ được ghi — một lần chạy thiếu chu kỳ mà vẫn báo "tất cả đóng" là đúng rỗng, không phải bằng chứng`,
    }) },
    // F3b — an open frame left behind, or a terminal that never died, is the leak itself.
    { name: "cycles đóng và gỡ hết", check: () => ({
      ok: cyc?.allClosed === true && cyc?.allUnmounted === true && badCycles.length === 0,
      why: `chu kỳ lỗi: ${badCycles.map((c) => `#${c.i} closed=${c.closed} unmounted=${c.unmounted} frame-còn=${c.frameStillPresent}`).join("; ") || `allClosed=${cyc?.allClosed} allUnmounted=${cyc?.allUnmounted}`}`,
    }) },
    // F4 — PSS of the harness process is not the server's; a lane once measured itself. The reading is one
    // object: the pid it came from, its cmdline and its number, so a number taken from another pid cannot
    // carry the server's identity.
    //
    // The cmdline names the program per unit: `serve-build.mjs` for the source lane and `herdgate.mjs view`
    // for the packaged one. Both are this lane's own creations, and neither is `heap.mjs` — the harness pid
    // is `reading.pid !== process.pid` either way.
    { name: "PSS đo đúng pid server", check: () => {
      const unit = record.profile?.unit ?? "source";
      const reading = idle?.serverReading ?? null;
      const cmdline = reading?.cmdline;
      const names = unit === "packaged" ? ["herdgate.mjs"] : ["serve-build.mjs"];
      return {
        ok: reading?.pid === idle?.serverPid && typeof cmdline === "string" && names.some((name) => cmdline.includes(name))
          && !cmdline.includes("heap.mjs") && reading.pid !== process.pid && reading?.pssMiB != null,
        why: `unit=${unit} pid ${reading?.pid} (server ${idle?.serverPid}) cmdline=${JSON.stringify(cmdline)} pss=${reading?.pssMiB} (harness pid ${process.pid}, pss ${idle?.harnessReading?.pssMiB})`,
      };
    } },
    // F5 — the ≤ 60 MiB row, decided by `pssBudget` in gates.mjs so the report and the gate cannot say
    // different things: applicable to `packaged` only, "không kết luận" on `source` (C37).
    { name: "ngân sách PSS ≤ 60 (unit packaged)", check: () => {
      const verdict = pssBudget(record);
      // A source run is not a failure for skipping a budget it was never written for — the number is
      // printed as reference and the gate passes with the reason recorded.
      return { ok: verdict.ok, why: verdict.why };
    } },
    // F6 — the packaged unit must have been measured with the tarball it named: the record's digest is
    // the digest of the file on disk now, and the served dist came from that install. Without this, a
    // run could be labelled "packaged" while serving the tree's own build.
    { name: "packaged đo đúng tgz", check: () => {
      if ((record.profile?.unit ?? "source") !== "packaged") return { ok: true, why: "" };
      const pkg = record.profile?.package ?? {};
      const onDisk = (() => { try { return sha256Of(pkg.tgz); } catch { return null; } })();
      const insideInstall = typeof pkg.installDir === "string" && String(record.servedBuild?.dir ?? "").startsWith(pkg.installDir + "/");
      return {
        ok: typeof pkg.sha256 === "string" && pkg.sha256 === onDisk && (pkg.expectedSha256 === null || pkg.expectedSha256 === pkg.sha256)
          && insideInstall && record.servedBuild?.distFromPackage === true,
        why: `tgz ${pkg.tgz} sha ghi=${pkg.sha256} trên đĩa=${onDisk} SHA256SUMS=${pkg.expectedSha256} dist=${record.servedBuild?.dir} trong prefix=${insideInstall}`,
      };
    } },
  ];
}

/**
 * The report. The PSS row is the one the packaged unit exists for, so it reads differently per unit:
 * on `packaged` it is compared with the ≤ 60 MiB budget; on `source` it is printed with the words
 * "không kết luận" and never scored, because the source unit is a different program (C37). Both keep
 * the number in the file so the two runs can be put side by side.
 */
export function heapReport(record) {
  const one = record.phases?.onePane; const four = record.phases?.fourPanes; const cyc = record.phases?.cycles; const idle = record.phases?.idlePss;
  const unit = record.profile?.unit ?? "source";
  const pkg = record.profile?.package ?? null;
  const budget = pssBudget(record);
  const pssCell = budget.pss == null
    ? "không đo được"
    : `**${budget.pss} MiB** — ${budget.verdict}${budget.applies ? "" : " (unit=source: mã TS qua strip-types, không phải bản đóng gói)"}`;
  return [
    `# Heap/PSS — ${record.started}`,
    "",
    `Đơn vị đo: **${unit}**${pkg ? ` · ${pkg.name}@${pkg.version} · tgz \`${pkg.tgz}\` sha256 \`${pkg.sha256}\` · ${pkg.installedCount} gói` : " · bridge của cây làm việc (`serve-build.mjs`)"}`,
    "",
    `| Ngân sách §4 | Số đo | Đạt / lệch |`,
    "|---|---|---|",
    one ? `| heap sau load, 1 pane ≤ 10 MiB | ${one.heapMiB} MiB (total ${one.heapTotalMiB}) | ${one.heapMiB <= 10 ? "ĐẠT" : `LỆCH +${round1(one.heapMiB - 10)} MiB`} |` : "| heap 1 pane | — | không đo được |",
    four ? `| đỉnh heap ≤ 40 MiB | ${four.peakMiB} MiB (4 pane: ${four.heapMiB} MiB, Δ/pane ${four.deltaPerPaneMiB} MiB) | ${four.peakMiB <= 40 ? "ĐẠT" : `LỆCH +${round1(four.peakMiB - 40)} MiB`} |` : "| đỉnh heap | — | không đo được |",
    cyc ? `| 20 lần mở/đóng về trong +5 MiB sau GC | ${cyc.heapBeforeMiB} → ${cyc.heapAfterMiB} MiB (Δ ${cyc.deltaMiB}) · node ${cyc.domBefore.nodes} → ${cyc.domAfter.nodes} · listener ${cyc.domBefore.jsEventListeners} → ${cyc.domAfter.jsEventListeners} | ${cyc.deltaMiB <= 5 ? "ĐẠT" : `LỆCH +${round1(cyc.deltaMiB - 5)} MiB`} |` : "| 20 lần mở/đóng | — | không đo được |",
    `| server rảnh PSS ≤ ${PSS_BUDGET_MIB} MiB | ${pssCell} (Chrome renderer ${idle?.rendererPssMiB ?? "—"} MiB, GPU ${idle?.gpuPssMiB ?? "—"} MiB — chỉ tham khảo) | ${budget.applies ? budget.verdict : "không kết luận"} |`,
    "",
    `- Build được phục vụ: \`${record.servedBuild?.dir}\` · sha256 index.html \`${record.servedBuild?.sha256OnDisk}\` (qua HTTP \`${record.servedBuild?.sha256OverHttp}\`) → ${record.servedBuild?.matches ? "khớp" : "KHÔNG khớp"}; server là ${JSON.stringify(record.server?.pid)} (${record.server?.command}).`,
    `- Chrome ${record.profile?.browser?.version ?? "?"}; loadavg ${record.loadavg}; mỗi lần mở/đóng: ${cyc?.allClosed ? "tất cả đóng" : "có lần không đóng"}, ${cyc?.allUnmounted ? "khung gỡ hết" : "có khung còn lại"}.`,
    `- hc terminal sống trước/sau: ${record.hcInventory?.before} / ${record.hcInventory?.after}; còn lại của lane: ${record.hcInventory?.leftovers}.`,
    `- PSS đọc hai lần: 10 s (ngân sách) và 30 s (\`late\`${idle?.late?.serverReading?.pssMiB != null ? `: ${idle.late.serverReading.pssMiB} MiB` : ""}) — lần thứ hai cho biết lần đầu có phải là khởi động chưa ấm.`,
    `- Chạy ${Math.round(record.durationMs / 1000)} s.`,
  ];
}

/**
 * The checks that decide whether this run is a measurement at all.
 * Order matters for readability only — `finish` collects every failure.
 */
