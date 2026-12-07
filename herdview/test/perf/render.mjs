// Renderer/GPU CPU on one pane (O8-3f item 4, optional): the same real fixture and product server as
// ./heap.mjs, one hc terminal, three 10 s windows, CPU of Chrome's own processes read from
// `SystemInfo.getProcessInfo`'s cumulative `cpuTime` per pid — idle (nothing typed), log (a `yes`-like
// stream of ~200 lines/s into the terminal) and flood (a 118×45 screen redrawn 20 times/s).
//
// Where the CPU numbers come from decides whether the GPU column means anything (O8-plan A3):
//
//   default   a private headless Chrome (`chrome.mjs`) — SwiftShader software GL, so `gpu` CPU is a
//             reference number and never a machine-with-a-real-GPU number. This machine has no desktop
//             GPU at all (seat `:0` is lightdm), which is why the attached mode exists.
//   --attach  a Chrome somebody else is already running with `--remote-debugging-port=<port>`. The lane
//             opens a page of its own inside that browser, closes the page when done and never closes
//             the browser. The GPU column is scored only when the GL string read from the page is not
//             SwiftShader/llvmpipe — see `glInfo`. No script in this repo starts that Chrome; the flag
//             on the operator's own browser is the operator's to add.
//
// Nothing is typed that is not undone; the fixture, the server and Chrome (when the lane started it) all
// stop in `finally`.
//
//   node test/perf/render.mjs <build-dir> [--out <dir>] [--seconds 10]
//   node test/perf/render.mjs <build-dir> --attach <host:port|port> [--out <dir>] [--seconds 10]

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { fixtureUp } from "../../scripts/verify.mjs";
import { attach, chrome, glInfo, probeAttach } from "./chrome.mjs";
import { Refusal, REFUSED_EXIT } from "./refusal.mjs";
import { finish } from "./gates.mjs";

/** A visible element by its text (or aria-label); returns its centre. */
const BY_TEXT = (text, selector) => `(() => {
  const wanted = ${JSON.stringify(text)};
  const nodes = [...document.querySelectorAll(${JSON.stringify(selector ?? "*")})];
  const el = nodes.find((node) => node.getClientRects().length > 0 &&
    ((node.innerText ?? "").trim() === wanted || node.getAttribute("aria-label") === wanted ||
     [...node.children].every((c) => !c.getClientRects().length) && (node.textContent ?? "").trim() === wanted));
  if (!el) return null;
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
})()`;

async function clickText(page, text, selector, { timeoutMs = 8000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const box = await page.eval(BY_TEXT(text, selector));
    if (box) { await page.clickAt(box.x, box.y); return box; }
    if (Date.now() > deadline) throw new Error(`no visible ${selector ?? "*"} whose text is ${JSON.stringify(text)}`);
    await delay(100);
  }
}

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

const loadavg = () => { try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; } };
const round1 = (x) => Math.round(x * 10) / 10;

/**
 * One bridge socket for a whole phase, with pipelined ids: the load has to be the load's own cost, and
 * opening a socket per line would cost more than the drawing it is meant to measure.
 */
function openBridge(port) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const pending = new Map();
  let next = 0;
  let ready = false;
  // One handler for the socket's whole life. Installing `onopen`/`onmessage` before assigning the other
  // (or replacing `onmessage` later) drops the handshake reply and every pass then waits for a frame
  // that will never arrive.
  const opened = new Promise((done, fail) => {
    socket.onopen = () => socket.send(JSON.stringify({ v: 1, t: "hello", scope: "act" }));
    socket.onerror = () => fail(new Error("bridge websocket error"));
    socket.onclose = () => { if (!ready) fail(new Error("bridge socket closed before hello")); };
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.t === "hello") { ready = true; done(); return; }
      const id = message.payload?.id ?? message.id;
      const slot = id ? pending.get(id) : null;
      if (!slot) return;
      pending.delete(id);
      if (message.payload?.ok === false) slot.fail(new Error(String(message.payload?.error?.message ?? "rpc failed")));
      else slot.ok(message);
    };
  });
  return {
    async call(method, params) {
      await opened;
      const id = `p${++next}`;
      const answer = new Promise((ok, fail) => {
        pending.set(id, { ok, fail });
        setTimeout(() => { if (pending.delete(id)) fail(new Error(`${method} timed out`)); }, 15_000);
      });
      socket.send(JSON.stringify({ v: 1, t: "frame", payload: { hv: 1, kind: "rpc", id, backend: "tui", method, params } }));
      return answer;
    },
    ready: () => opened,
    close() { try { socket.close(); } catch { /* already closed */ } },
  };
}

/** One RPC frame to the product's own bridge socket, as the app's client sends it. */
function bridgeRpc(port, method, params) {
  return new Promise((resolve_, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const timer = setTimeout(() => { socket.close(); reject(new Error(`${method} timed out`)); }, 15_000);
    socket.onopen = () => socket.send(JSON.stringify({ v: 1, t: "hello", scope: "act" }));
    socket.onerror = () => { clearTimeout(timer); reject(new Error("bridge websocket error")); };
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.t === "hello") socket.send(JSON.stringify({ v: 1, t: "frame", payload: { hv: 1, kind: "rpc", id: method, backend: "tui", method, params } }));
      else if (message.id === method || message.payload?.id === method) { clearTimeout(timer); socket.close(); resolve_(message); }
    };
  });
}

// `pane.send_input` submits through `keys`, not a newline inside `text`: a trailing "\n" is typed as a
// literal break into the shell's line editor and the command never runs.
const tuiSend = (port, paneId, text) => bridgeRpc(port, "pane.send_input", { pane_id: paneId, text, keys: ["Enter"] });
const tuiKeys = (port, paneId, keys) => bridgeRpc(port, "pane.send_keys", { pane_id: paneId, keys });

/** Frames per second over a 1 s window. Run outside a CPU window, never inside one. */
async function measureFps(page) {
  const frames = await page.eval(() => new Promise((done) => {
    let count = 0;
    const start = performance.now();
    const step = () => { count++; if (performance.now() - start < 1000) requestAnimationFrame(step); else done(count); };
    requestAnimationFrame(step);
  }));
  return frames;
}

/** sha256 of one file's bytes, and of what a URL really returns: the build's identity, checked. */
const sha256Of = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
async function sha256OfUrl(url) {
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok) throw new Error(`GET ${url} → ${response.status}`);
  return createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
}

/** Cumulative CPU seconds per Chrome process type, from `SystemInfo.getProcessInfo`. */
async function cpuSnapshot(browser) {
  const info = await browser.processInfo();
  const rows = (info.processInfo ?? []).map((entry) => ({ pid: entry.id, type: entry.type, cpuTime: entry.cpuTime }));
  const sum = (type) => rows.filter((row) => row.type === type).reduce((total, row) => total + (row.cpuTime ?? 0), 0);
  return { rows, renderer: sum("renderer"), gpu: rows.filter((row) => /gpu/i.test(row.type)).reduce((total, row) => total + (row.cpuTime ?? 0), 0), browser: sum("browser") };
}

/** `%` of one core over a window, from two cumulative snapshots. */
const pctCore = (before, after, seconds) => (after - before) / seconds * 100;

export async function runRender({ build, seconds = 10, target = "tui", attachTo = null, log = console.log }) {
  // §4's CPU row was taken on the Herdr mirror (`view 6,2%` … `renderer ~55%`), which is the TUI pane
  // drawn with xterm's DOM renderer — not the hc native pane. The default has to be that same object or
  // the numbers cannot be compared with the budget's baseline; `target: "hc"` is kept for reference.
  const record = { started: new Date().toISOString(), loadavg: loadavg(), seconds, phases: {}, target: target === "tui" ? "V · pane TUI mirror (xterm DOM renderer)" : "H · hc attach (terminal thật)" };
  // The endpoint is checked before a fixture exists: an attach that cannot work must not first bring up
  // Herdr, hc and a bridge. Nothing has been created at this point, so a refusal costs nothing.
  const attached = attachTo ? await probeAttach(attachTo).catch((error) => { throw new Refusal("attach-unreachable", `không nối được CDP tới ${attachTo}: ${error.message}`); }) : null;
  if (attached) record.attachProbe = { endpoint: attached.endpoint, version: attached.version.Browser ?? null, protocol: attached.version["Protocol-Version"] ?? null };
  const fixture = await fixtureUp({ herdr: process.env.HV_HERDR_BIN ?? "herdr", hc: process.env.HV_HC_BIN ?? "herdr-core" });
  const tuiSocketPath = join(fixture.scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
  const hcSocketPath = join(fixture.scratch, "hc.sock");
  const hcEnv = {
    PATH: process.env.PATH, HOME: join(fixture.scratch, "home"), XDG_CONFIG_HOME: join(fixture.scratch, "config"),
    XDG_DATA_HOME: join(fixture.scratch, "data"), XDG_STATE_HOME: join(fixture.scratch, "state"),
    XDG_RUNTIME_DIR: join(fixture.scratch, "run"), HC_SOCKET: hcSocketPath, HC_SESSION: "herdview-fixture",
  };
  const hc = (...args) => spawnSync(process.env.HV_HC_BIN ?? "hc", args, { encoding: "utf8", env: hcEnv, timeout: 20_000 });
  // A bare `hv-e2e` session has zero workspaces: without one there is no TUI pane to open.
  const seeded = await (async () => {
    const { NdjsonClient } = await import("../../adapter/index.ts");
    const tui = new NdjsonClient(fixture.herdrSocket, 5000);
    try { return await tui.request("workspace.create", { label: "render", cwd: fixture.scratch }); }
    finally { tui.close?.(); }
  })().catch((error) => { throw new Error(`workspace.create failed: ${error.message}`); });
  let browser, serverPid = null, serverLog = "", serverExit = Promise.resolve(), label = null;
  try {
    // Served from the lane's own build: `server/main.ts` serves the checkout's `herdview/dist`
    // (main.ts:24), which is not necessarily the `--outDir` this lane was pointed at. The wrapper runs
    // the same bridge from a pid of its own with `dist` = `build`.
    const server = spawn(process.execPath, [fileURLToPath(new URL("./serve-build.mjs", import.meta.url)), build], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: {
        PATH: process.env.PATH, HOME: join(fixture.scratch, "home"), LANG: process.env.LANG ?? "C.UTF-8",
        HERDVIEW_HOST: "127.0.0.1", HERDVIEW_PORT: "0", HERDVIEW_SCOPE: "act",
        // Test hook only: `gate-mutants.mjs` serves a different directory to prove this lane notices.
        ...(process.env.HV_SERVE_INSTEAD ? { HV_SERVE_INSTEAD: process.env.HV_SERVE_INSTEAD } : {}),
        HC_SOCKET: hcSocketPath, HERDR_SOCKET_PATH: tuiSocketPath,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    serverPid = server.pid;
    serverExit = once(server, "exit").catch(() => {});
    server.stdout.on("data", (data) => { serverLog += String(data); });
    server.stderr.on("data", (data) => { serverLog += String(data); });
    const port = await new Promise((resolve_, reject) => {
      const deadline = Date.now() + 30_000;
      const timer = setInterval(() => {
        const match = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(serverLog);
        if (match) { clearInterval(timer); resolve_(Number(match[1])); }
        else if (Date.now() > deadline) { clearInterval(timer); reject(new Error(`serve-build printed no port: ${serverLog.slice(-400)}`)); }
        else if (server.exitCode !== null) { clearInterval(timer); reject(new Error(`serve-build exited (${server.exitCode}): ${serverLog.slice(-400)}`)); }
      }, 100);
    });
    record.server = { pid: serverPid, port, command: "node test/perf/serve-build.mjs <build>" };
    record.servedBuild = { dir: build, announced: (/serving build (\S+)/.exec(serverLog) ?? [])[1] ?? null, sha256FromLog: (/sha256 ([0-9a-f]{64}) index.html/.exec(serverLog) ?? [])[1] ?? null };
    record.servedBuild.sha256OnDisk = sha256Of(join(build, "index.html"));
    record.servedBuild.sha256OverHttp = await sha256OfUrl(`http://127.0.0.1:${port}/index.html`).catch((error) => `error: ${error.message}`);
    record.servedBuild.matches = record.servedBuild.sha256OverHttp === record.servedBuild.sha256OnDisk && record.servedBuild.sha256OnDisk === record.servedBuild.sha256FromLog;
    // The browser is either the lane's own (headless, software GL) or one that was already running. The
    // record has to say which, because only the second can carry a GPU number.
    browser = attachTo
      ? await attach({ endpoint: attachTo }).catch((error) => {
        // A dead endpoint is the lane's own block, not a measurement: no browser, no CPU numbers, no report.
        throw new Refusal("attach-unreachable", `không nối được CDP tới ${attachTo}: ${error.message}`);
      })
      : await chrome({ width: 1440, height: 900 });
    record.profile = { browser: {
      name: attachTo ? "attached-chrome" : "google-chrome",
      version: browser.version,
      flags: attachTo ? "attached" : browser.flags,
      endpoint: attachTo ? browser.endpoint : null,
      gl: attachTo ? null : "headless=new → SwiftShader (software GL) [T]",
    } };
    const page = await browser.newPage();
    // What the page really draws with, asked of the page. On the attached browser this is the whole
    // point: the GPU column is only scored when this is not software rasterization.
    record.profile.gl = await glInfo(page, browser);
    if (attachTo && record.profile.gl.renderer == null) {
      // Not a refusal: the renderer CPU column is still a real measurement on the operator's browser.
      // The GPU column is marked unusable instead of being printed as if it meant something.
      record.profile.gl.note = "không đọc được GL từ trang — cột GPU không kết luận";
    }
    await page.navigate(`http://127.0.0.1:${port}/icon-192.png`);
    await page.eval(() => { localStorage.setItem("herdview.pref.s8.guideDone", "true"); localStorage.setItem("herdview.pref.s8.tipsDone", "true"); return true; });
    await page.navigate(`http://127.0.0.1:${port}/`);
    await page.until(() => !!document.querySelector('[data-testid="x4-explorer"]'), "app shell", 30_000);

    if (target === "tui") {
      // The tree lives in the Explorer sidebar, which starts closed on a desk; open it the way the
      // header's toggle does (the palette command is the same action).
      // The tree only renders once the inventory is current; a snapshot taken too early shows the
      // empty state and no rows at all.
      await page.until(() => !!document.querySelector('[data-testid="s5-tree"]'), "Explorer tree", 20_000).catch(async () => {
        const seen = await page.eval(() => ({ tree: !!document.querySelector('[data-testid="s5-tree"]'), text: (document.querySelector('[data-testid="x4-explorer"]')?.textContent ?? "").slice(0, 160) }));
        throw new Error(`Explorer tree absent after 20 s: ${JSON.stringify(seen)}`);
      });
      // Herdr's own pane, opened from the Explorer the way an operator does it.
      const row = await page.eval(() => {
        const el = [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].find((n) => (n.dataset.id ?? "").startsWith("tui:"));
        if (!el) return null;
        el.scrollIntoView({ block: "center" });
        const b = el.getBoundingClientRect();
        return { id: el.dataset.id, x: b.left + b.width / 2, y: b.top + b.height / 2 };
      });
      if (!row) {
        const seen = await page.eval(() => [...document.querySelectorAll('[data-testid="s5-tree"] [role="treeitem"]')].map((n) => `${n.dataset.id ?? n.getAttribute("data-id") ?? "?"}|${n.textContent.trim().slice(0, 30)}`).slice(0, 12));
        throw new Error(`no TUI pane row in the Explorer tree; rows seen: ${JSON.stringify(seen)}`);
      }
      await page.clickAt(row.x, row.y);
      await page.until(() => !!document.querySelector(".hv-pane .xterm-rows"), "tui mirror", 30_000);
      await delay(2500); // the mirror fits its grid on the first paints; a CPU window inside that is not idle
      record.terminal = { backend: "tui", paneId: row.id };
    } else {
    // One real hc terminal, created from the UI's own New… dialog (the same door heap.mjs uses).
    label = `render-${Date.now()}`;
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
    }, "hc terminal ready", 30_000, label);
    await delay(1500);
    const address = (() => { try { return (JSON.parse(hc("ls", "--json").stdout).terminals ?? []).find((t) => t.name === label)?.address ?? null; } catch { return null; } })();
    record.terminal = { label, address };
    await page.eval(() => document.querySelector(".hv-pane .xterm-helper-textarea")?.focus());
    }
    record.paneProbe = { renderer: await page.eval(() => {
      const el = document.querySelector(".xterm");
      const rows = el?.querySelector(".xterm-rows");
      const box = el?.getBoundingClientRect();
      return { rows: rows?.children.length ?? 0, rowH: rows?.firstElementChild?.getBoundingClientRect().height ?? 0, box: box ? [Math.round(box.width), Math.round(box.height)] : null, canvases: el?.querySelectorAll("canvas").length ?? 0 };
    }) };
    const window10 = async (name, drive) => {
      const before = await cpuSnapshot(browser);
      await page.eval(() => { window.__written = 0; window.__text = ""; const rows = document.querySelector(".hv-pane .xterm-rows"); const mo = new MutationObserver(() => { window.__written++; window.__text = (rows?.textContent ?? "").slice(-40); }); mo.observe(rows, { childList: true, subtree: true, characterData: true }); window.__writtenMo = mo; });
      const t0 = Date.now();
      const handle = drive ? await drive() : null;
      await delay(seconds * 1000);
      if (handle?.driver) await handle.driver.stop();
      if (handle?.stop) await handle.stop();
      const after = await cpuSnapshot(browser);
      const elapsed = (Date.now() - t0) / 1000;
      // What the phase actually pushed, counted by the shell's own pass counter: a CPU number whose
      // load is unknown cannot be compared with the budget's 200 lines/s and 118×45 @20 fps rows.
      const painted = await page.eval(() => { window.__writtenMo?.disconnect(); return { mutations: window.__written, tail: window.__text }; });
      // The shell keeps its own pass counter; after the loop stops it prints it, so the rate below is
      // what the pane really pushed, not what a 40-row screen happens to show.
      if (name !== "idle") {
        // The loop's counter is not reachable from a second command in the same shell, so the rate is
        // derived from what the pane drew: one redraw per pass, each pass a known number of lines.
        painted.passes = painted.mutations;
        painted.loopSeconds = elapsed;
      }
      const row = {
        phase: name, seconds: round1(elapsed),
        rendererPct: round1(pctCore(before.renderer, after.renderer, elapsed)),
        gpuPct: round1(pctCore(before.gpu, after.gpu, elapsed)),
        browserPct: round1(pctCore(before.browser, after.browser, elapsed)),
        allPct: round1(pctCore(before.rows.reduce((t, r) => t + r.cpuTime, 0), after.rows.reduce((t, r) => t + r.cpuTime, 0), elapsed)),
        fps: round1(await measureFps(page)),
        terminalMutations: painted.mutations, terminalTail: painted.tail,
        ...(handle?.driver ? await handle.driver.stats() : {}),
        processes: after.rows.map((r) => `${r.type}#${r.pid}`),
        loadavg: loadavg(),
      };
      record.phases[name] = row;
      log(`  ${name}: renderer ${row.rendererPct}% · GPU ${row.gpuPct}% · browser ${row.browserPct}% · ~${row.fps} fps`);
      return row;
    };

    // idle: one pane on screen, nothing typed. (Measured last of the three, below, once the bridge is
    // open — the phases share one page and the idle window has to see the same pane in the same state.)

    const paneId = String(record.terminal?.paneId ?? "").replace(/^tui:/, "");
    // The load is driven from here, at a cadence this file chooses and counts: a shell loop inside the
    // pane cannot be timed reliably (its own echo, the mirror's 120 ms poll cadence and the shell's pass
    // counter all lie about when it started and ended). One command per pass, one socket, ids pipelined.
    const bridge = target === "tui" ? openBridge(port) : null;
    if (bridge) await bridge.ready().catch((error) => { throw new Error(`bridge: ${error.message}`); });
    const push = (text, keys = ["Enter"]) => (target === "tui"
      ? bridge.call("pane.send_input", { pane_id: paneId, text, keys })
      : Promise.resolve(hc("send", address, text)));

    /**
     * Drive `lines` rows at `rate` rows/s for the phase window, in passes of `lines` rows. What was sent is
     * counted here (`sent`, `passes`), so the reported rate is a fact of this lane and not a reading of
     * the screen. Returns a handle `window10` stops when the window closes.
     */
    const drive = (name, lines, rate, columns) => {
      const code = name === "log" ? "L" : "F";
      const period = (lines / rate) * 1000; // one pass of `lines` rows at `rate` rows/s
      const filler = name === "log"
        ? "x".repeat(Math.max(1, columns - 12))
        : "abcdefghijklmnopqrstuvwxyz".repeat(5).slice(0, Math.max(1, columns - 12));
      const stop = { done: false };
      let passes = 0;
      let errors = 0;
      let sent = 0;
      const startedAt0 = Date.now();
      let startedAt = null;
      // One `printf` per pass with all its rows as arguments: a single command, so the cost measured is
      // the mirror's drawing, not the shell's loop machinery.
      const onePass = () => {
        const tag = `${code}${String(passes + 1).padStart(4, "0")}`;
        const rows = Array.from({ length: lines }, (_, i) => `${tag}.${String(i + 1).padStart(2, "0")} ${filler}`);
        // Not awaited: waiting for the RPC result caps the rate at one round trip (~80 ms) and the budget
        // rows are rates (200 rows/s, 900 rows/s). The send is synchronous on the socket; what went out is
        // counted here, and a rejected send is counted as an error instead of vanishing. The pacing is the
        // period, so the achieved rate is the asked rate unless the transport back-pressures.
        push(`clear; printf "%s\\n" ${rows.map((row) => `"${row}"`).join(" ")}`)
          .then(() => { passes += 1; })
          .catch((error) => { errors += 1; if (errors <= 2) log(`    drive ${name}: ${error.message}`); });
        sent += 1;
      };
      const runner = (async () => {
        startedAt = Date.now();
        while (!stop.done) {
          const t = Date.now();
          onePass();
          const left = period - (Date.now() - t);
          if (left > 0) await delay(left);
        }
      })();
      return {
        stop: async () => { stop.done = true; await runner; },
        stats: () => {
          const span = ((Date.now() - (startedAt ?? startedAt0)) / 1000);
          // `sent` is what the lane put on the wire; `passes` is what the bridge acknowledged. Reporting
          // both is what keeps "asked for 900 rows/s" from being read as "drew 900 rows/s".
          return { passes, sent, errors, linesSent: sent * lines, acknowledged: passes * lines, loopSeconds: round1(span), linesPerSecond: Math.round(sent * lines / (span || 1)), linesPerSecondAsked: rate, passesPerSecond: round1(sent / (span || 1)) };
        },
      };
    };

    // idle: one pane on screen, nothing typed.
    // idle first, on the settled pane and before any load touches it.
    await window10("idle", null);
    // The budget rows are rates, not pass sizes. One RPC round trip costs ~75 ms here, so the pass is
    // sized to carry the whole rate in that time: `log` = 200 rows/s (the 05/12 row: ~20 KB/s of 60-column
    // text), `flood` = 900 rows/s = 45 rows × 20 fps of 118 columns (the 05/12 118×45 @20 fps row).
    // The rate that happened is measured and printed beside the CPU number.
    await window10("log", async () => ({ driver: drive("log", 10, 200, 60) }));
    await window10("flood", async () => ({ driver: drive("flood", 45, 900, 118) }));
    bridge?.close();
    // A load no repaint would leave every CPU number above meaningless: the phases are only reported
    // when the terminal really redrew (the flag travels in raw.json and summary.md).
    for (const [name, row] of Object.entries(record.phases)) {
      // The mirror redraws on its poll cadence (120 ms focused ≈ 8/s), not once per line, so a redraw
      // count is evidence that something was drawn, never evidence of rate. The load is this lane's own
      // accounting: it pushed `passes` commands and counted them, and a pass that failed was counted as
      // an error instead of vanishing. A phase is a measurement when commands went out and the pane drew.
      if (name === "idle") {
        row.loadVerified = row.terminalMutations === 0;
        if (!row.loadVerified) row.note = "pane vẫn vẽ trong lúc rảnh — số 'rảnh' không sạch";
      } else {
        const errors = row.errors ?? 0;
        row.loadVerified = (row.linesSent ?? 0) > 0 && errors < (row.passes ?? 1) && row.terminalMutations > 0;
        if (row.linesSent === 0) row.note = `không pass nào tới pane (${errors} lỗi RPC)`;
        else if (errors) row.note = `${errors}/${row.passes} pass lỗi RPC — nhịp báo là của số pass đã gửi`;
        else if (row.terminalMutations === 0) row.note = `${row.linesSent} dòng đã gửi nhưng mirror không vẽ lại lần nào`;
      }
    }
    record.paneAfter = await page.eval(() => {
      const el = document.querySelector(".xterm");
      const rows = el?.querySelector(".xterm-rows");
      return { rows: rows?.children.length ?? 0, text: (rows?.textContent ?? "").slice(-60) };
    });
    record.pageErrors = page.err().slice(0, 5);
    await page.close();
  } finally {
    try { await browser?.close(); } catch { /* best effort */ }
    // Stop the loop the lane started (Ctrl+C through hc), then close exactly the terminal it created.
    try { if (label) { const addr = (() => { try { return (JSON.parse(hc("ls", "--json").stdout).terminals ?? []).find((t) => t.name === label)?.address ?? null; } catch { return null; } })(); if (addr) { hc("interrupt", addr); hc("kill", addr, "--json"); hc("rm", addr, "--json"); } } } catch { /* already gone */ }
    try {
      if (serverPid) {
        const alive = () => { try { process.kill(serverPid, 0); return true; } catch { return false; } };
        if (alive()) process.kill(serverPid, "SIGTERM");
        await Promise.race([serverExit, delay(4000, undefined, { ref: false })]);
        if (alive()) process.kill(serverPid, "SIGKILL");
        record.server.stopped = !alive();
      }
    } catch { /* already gone */ }
    try { await fixture.stop(); } catch (error) { record.fixtureStopError = String(error.message ?? error); }
    record.finished = new Date().toISOString();
    record.durationMs = Date.now() - Date.parse(record.started);
  }
  return record;
}

function parseArgs(argv) {
  const usage = "usage: node test/perf/render.mjs <build-dir> [--attach <host:port|port>] [--seconds 10] [--out <dir>]";
  const out = { build: null, seconds: 10, out: null, attachTo: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--seconds") out.seconds = Math.max(3, Math.min(60, Number(argv[++i]) || 10));
    else if (arg === "--out") out.out = resolve(argv[++i]);
    else if (arg === "--attach") {
      const value = argv[++i];
      if (!value || value.startsWith("-")) throw new Error(`--attach needs a DevTools endpoint (host:port or port)\n${usage}`);
      out.attachTo = value;
    } else if (!arg.startsWith("-") && out.build == null) out.build = resolve(arg);
    else throw new Error(`unknown argument ${arg}\n${usage}`);
  }
  if (!out.build) throw new Error(usage);
  return out;
}

const SECONDS_TOLERANCE = 0.15;
const RATE_FLOOR = 0.85;

/**
 * The report. The GPU column is scored only when the lane knows the browser is not drawing in software:
 * `gl.software === true` means SwiftShader/llvmpipe (a headless lane, or an attached browser without a
 * GPU) and the column reads "không kết luận" instead of comparing it with the budget. `attached` with a
 * real renderer string is the one case where the GPU row is a measurement (O8-plan A3).
 */
export function renderReport(record) {
  const budget = { idle: { renderer: 3 }, log: { renderer: 40, gpu: 18 }, flood: { renderer: 30, gpu: 10 } };
  const gl = record.profile?.gl ?? {};
  const gpuMeaningful = gl.renderer != null && gl.software === false;
  const attached = record.profile?.browser?.flags === "attached";
  const rows = Object.entries(record.phases).map(([name, row]) => {
    const limit = budget[name];
    if (row.loadVerified === false) return `| ${name} | ${row.rendererPct}% | ${row.gpuPct}% | không đo được — ${row.note} |`;
    // The renderer gates are calibrated on a headless lane at a fixed 1440×900 viewport; an attached
    // browser's window size, zoom, compositor and other tabs are the operator's, not the lane's, so the
    // renderer percentages are printed as measurements and not scored. Showing "ĐẠT" against a headless
    // budget would claim a comparison the run cannot make (C37).
    const rendererOk = attached ? null : row.rendererPct <= limit.renderer;
    const rendererCell = `| ${name} | ${row.rendererPct}% (≤ ${limit.renderer}%) `;
    // The GPU cell keeps the number either way; only the verdict is withheld when the GL is software.
    const gpuCell = limit.gpu == null ? `| ${row.gpuPct}% |` : `| ${row.gpuPct}% (≤ ${limit.gpu}%) |`;
    const rendererVerdict = rendererOk === null ? "renderer: số đo, không chấm (browser của người dùng)" : rendererOk ? "ĐẠT" : `LỆCH +${round1(row.rendererPct - limit.renderer)}`;
    const verdict = !gpuMeaningful
      ? `${rendererVerdict} · GPU không kết luận`
      : limit.gpu == null
        ? rendererVerdict
        : `${rendererVerdict} · GPU ${row.gpuPct <= limit.gpu ? "ĐẠT" : `LỆCH +${round1(row.gpuPct - limit.gpu)}`}`;
    return `${rendererCell}${gpuCell} ${verdict} |`;
  });
  const glLine = gl.renderer
    ? `GL: \`${gl.renderer}\`${gl.vendor ? ` (${gl.vendor})` : ""} từ \`${gl.source}\`${gl.software ? " — **GL phần mềm**, cột GPU chỉ tham khảo" : " — **GL thật**, cột GPU được tính"}`
    : `GL: không đọc được (${gl.note ?? "không nguồn nào trả lời"}) — cột GPU không kết luận`;
  return [
    `# CPU renderer/GPU — ${record.started}`, "",
    `Chế độ: **${record.profile?.browser?.flags === "attached" ? `attached ${record.profile?.browser?.endpoint}` : "headless Chrome của lane"}**`,
    "",
    "| Pha | renderer | GPU | Ngân sách §4 |", "|---|---|---|---|", ...rows, "",
    `- ${glLine}.`,
    `- Chrome ${record.profile?.browser?.version}; với headless, GL là SwiftShader [T] nên cột GPU chỉ tham khảo.`,
    `- Mỗi pha ${record.seconds} s; \`terminalMutations\` là số lần thân terminal vẽ lại — 0 nghĩa là pha đó không đẩy byte nào và con số CPU của nó không phải số của "log"/"flood".`,
    `- Build được phục vụ: \`${record.servedBuild?.dir}\` · sha256 index.html \`${record.servedBuild?.sha256OnDisk}\` (qua HTTP \`${record.servedBuild?.sha256OverHttp}\`) → ${record.servedBuild?.matches ? "khớp" : "KHÔNG khớp"}.`,
    `- Đối tượng: ${record.target}; loadavg ${record.loadavg}.`,
    `- Khung mirror ${JSON.stringify(record.paneProbe?.renderer)} — Herdr báo viewport 40 hàng cho pane này; mirror chỉ vẽ số hàng có nội dung nên lúc rảnh là 4, sau khi flood là 40.`,
    `- Tải thật: ${Object.entries(record.phases).filter(([, v]) => v.linesSent).map(([k, v]) => `${k} ${v.linesSent} dòng trong ${v.seconds} s = ${v.linesPerSecond} dòng/s (${v.passesPerSecond} pass/s)`).join(", ")} — số pass đã gửi / bridge đã nhận: ${Object.entries(record.phases).filter(([, v]) => v.sent).map(([k, v]) => `${k} ${v.sent}/${v.passes}${v.errors ? ` (${v.errors} lỗi)` : ""}`).join(", ")}.`,
    `- Mutation thân terminal mỗi pha ${Object.entries(record.phases).map(([k, v]) => `${k} ${v.terminalMutations}${v.loadVerified ? "" : " (KHÔNG ĐỦ TẢI)"}`).join(", ")} — pha không đủ tải không được đọc là "đạt".`,
    `- Chạy ${Math.round(record.durationMs / 1000)} s.`,
  ];
}

/**
 * The lane's own entry point. An attach that cannot reach an endpoint, or a browser that cannot report its
 * processes, is a refusal: there is no number to gate, and printing one would be the defect (C40).
 */
async function main(argv) {
  const args = parseArgs(argv);
  const dir = args.out ?? join("/tmp", `hv-render.${process.pid}`);
  mkdirSync(dir, { recursive: true });
  let record;
  try {
    record = await runRender({ build: args.build, seconds: args.seconds, attachTo: args.attachTo });
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    const refusal = { refused: error.code, why: error.message, requested: { build: args.build, seconds: args.seconds, attach: args.attachTo }, at: new Date().toISOString() };
    writeFileSync(join(dir, "render.json"), JSON.stringify(refusal, null, 1) + "\n");
    const text = [`# CPU renderer/GPU — TỰ CHẶN`, "", `\`refused: ${error.code}\` — ${error.message}`, "", "Không có số nào được in: lần chạy này không đo được."];
    writeFileSync(join(dir, "render.md"), text.join("\n") + "\n");
    console.error(text.join("\n"));
    return REFUSED_EXIT;
  }
  writeFileSync(join(dir, "render.json"), JSON.stringify(record, null, 1) + "\n");
  const text = renderReport(record);
  writeFileSync(join(dir, "render.md"), text.join("\n") + "\n");
  console.log(text.join("\n"));
  console.log(`raw: ${join(dir, "render.json")}`);
  return finish("render", () => {}, renderChecks(record));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}

/**
 * A CPU percentage is only meaningful when the load behind it really happened, over the window it
 * claims. These checks are what makes `exit 0` mean "the numbers above are a measurement".
 *
 * A phase's wall clock may drift 15 % from the requested window (a stalled RPC or a slow GC is a fact
 * about the run), and a phase that pushed less than 85 % of its nominal rate did not exercise the row
 * it is supposed to exercise. Measured headroom is 90 % (log) and 91 % (flood), so 85 % is the floor
 * below which the run is not comparable with the budget.
 */
export function renderChecks(record) {
  const served = record.servedBuild ?? {};
  const phases = record.phases ?? {};
  const targeted = ["log", "flood"].filter((name) => phases[name]).map((name) => phases[name]);
  const wanted = record.seconds;
  return [
    // F1 — same served-build gate as heap: the numbers belong to the build handed in.
    { name: "servedBuild.matches", check: () => ({
      ok: served.matches === true,
      why: `build phục vụ không khớp: dir=${served.dir} đĩa=${served.sha256OnDisk} http=${served.sha256OverHttp} server=${served.sha256FromLog}`,
    }) },
    // F2a — a phase whose load never reached the pane measured an idle renderer and labelled it "log".
    { name: "pha có tải được xác nhận", check: () => {
      const bad = targeted.filter((row) => row.loadVerified !== true);
      return { ok: targeted.length === 2 && bad.length === 0,
        why: `pha không xác nhận được tải: ${bad.map((r) => `${r.phase} (${r.note ?? `loadVerified=${r.loadVerified}`})`).join("; ") || `chỉ có ${targeted.length}/2 pha`}` };
    } },
    // F2b — a phase that ran far longer or shorter than its window mixes two loads into one number.
    { name: "cửa sổ đo đúng thời lượng", check: () => {
      const bad = Object.values(phases).filter((row) => Math.abs((row.seconds ?? 0) - wanted) > wanted * SECONDS_TOLERANCE);
      return { ok: Object.keys(phases).length === 3 && bad.length === 0,
        why: `cửa sổ lệch >${SECONDS_TOLERANCE * 100}% khỏi ${wanted} s: ${bad.map((r) => `${r.phase} ${r.seconds}s`).join("; ") || `chỉ có ${Object.keys(phases).length}/3 pha`}` };
    } },
    // F2c — a rate far below the nominal one did not exercise the budget row.
    { name: "nhịp đạt ≥85% danh nghĩa", check: () => {
      const bad = targeted.filter((row) => (row.linesPerSecond ?? 0) < (row.linesPerSecondAsked ?? 0) * RATE_FLOOR);
      return { ok: bad.length === 0,
        why: `nhịp dưới ${RATE_FLOOR * 100}%: ${bad.map((r) => `${r.phase} ${r.linesPerSecond}/${r.linesPerSecondAsked} dòng/s`).join("; ")}` };
    } },
    // The idle row must be clean, or its 3 % budget is measuring the previous phase's tail.
    { name: "pha idle không vẽ gì", check: () => ({
      ok: phases.idle?.loadVerified === true,
      why: `idle không sạch: ${phases.idle?.note ?? "không có pha idle"}`,
    }) },
  ];
}
