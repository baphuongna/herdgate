// Terminal performance harness v2: ttyd (T) vs Herdview hc attach (H) vs Herdview pane TUI mirror (V)
// vs the same pane through a loopback Cloud Gate (G — the test fixture's real gateway + agent, in this
// process, frames straight into the fixture core; never the public Gate).
// Per-sample stage timestamps (t0 send, t2 DOM echo, t3 next frame; V/G add t_read = pane.read),
// sentinel-based throughput with byte counts, a 600-char burst (order + first→last ms), a sparse-cadence
// phase and a paste phase (O8-3e), and 10 s server CPU + page longtask. Writes raw JSON + summary.md
// (with a trước/sau table against the v1 baseline).
// Read-only against everything it did not start: connects to ttyd as a client, reuses the fixture's
// herdr and hc, stops exactly the hc PID it spawned, and closes exactly the hc terminals it created
// (checked by inventory).
//
// Usage: node test/perf/terminal-perf.mjs <build-dir> <fixture-dir> [--out <dir>] [--only t,h,v,g]
//        [--samples N] [--phases echo,throughput,cpu,burst,sparse,paste] [--public]
//        [--relay-ms <x>] (G only: rtt-relay.mjs in front of the loopback Gate; one round trip ≈ 2x ms)
//        [--rtt-profile <file.json>] (gate-rtt.mjs output, embedded as profile.rtt in raw.json)
// Exit: 0 = every requested target produced numbers · 1 = start-up error (as before) · 2 = a requested
// target was skipped in every round (one line per such target in summary.md) · 3 = watchdog.
// See README.md next to this file for the definitions behind every column.

import { spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { buildCore, NdjsonClient } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";
import { paneText } from "../../src/lib/client/workbench-reads.ts";
import { RATE_BURST, RATE_MSG_PER_S } from "../../src/lib/protocol/envelope.ts"; // the bridge's frame-rate budget (cited when a burst trips it)
import { firefox } from "../ui/firefox.mjs";

const CANDIDATE_CHARS = "qwzjxvbp".split(""); // rare letters; matches run on ANSI-stripped text anyway
const ROUNDS = 3;
/** Burst (SDD §4 "Phím qua Gate"): 600 letters+digits, no Enter, per burst; 10 bursts per target. */
const BURST_LEN = 600;
const BURST_TOTAL = 10;
const BURST_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** Bursts in round `round` of ROUNDS so the target totals BURST_TOTAL when every round runs (4+3+3). */
const burstsInRound = (round) => Math.floor(BURST_TOTAL / ROUNDS) + (round <= BURST_TOTAL % ROUNDS ? 1 : 0);
function burstText(length) {
  let text = "";
  for (let i = 0; i < length; i++) text += BURST_ALPHABET[Math.floor(Math.random() * BURST_ALPHABET.length)];
  return text;
}

/** Sparse cadence (O8-3e "H với nhịp thưa"): 60 keys 400 ms apart, then 20 keys 1 500 ms apart, then one
 * key after 10 s of silence — keys at a rhythm instead of back-to-back, on the same H terminal. */
const SPARSE = [
  { label: "400 ms", keys: 60, gapMs: 400 },
  { label: "1500 ms", keys: 20, gapMs: 1500 },
  { label: "sau 10 s im", keys: 1, gapMs: null, leadMs: 10_000 },
];
/** Paste (O8-3e "H dán"): 2 000 chars over 5 lines (no Enter) in one ClipboardEvent; 10 lượt per round. */
const PASTE_LINES = 5;
const PASTE_LINE = 400;
const PASTE_PER_ROUND = 10;

/** `/proc/loadavg` (Linux), read before each target: the numbers are only comparable at a known load. */
function readLoadavg() {
  try { return readFileSync("/proc/loadavg", "utf8").trim(); } catch { return null; }
}
const TTYD_PORT = 7681;
const ESC = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g; // CSI, OSC and simple escapes
const stripAnsi = (text) => text.replace(ESC, "");

/** V1 baseline (vòng 1, /tmp/hv-perf.sNkhsj, trước sửa Pump) — for the summary's trước/sau table. */
const BASELINE_V1 = {
  note: "vòng 1 · /tmp/hv-perf.sNkhsj · trước sửa Pump.push",
  t: { p50: 11, p95: 14, max: 21, settle: 534, cpu: "skipped (root)" },
  h: { p50: 55, p95: 56, max: 59, settle: 700, cpu: "hc 40.5, bridge 7.2" },
  v: { p50: 105, p95: 120, max: 157, settle: 653, readP50: 99, cpu: "herdr 41, bridge 1.9" },
};

/** `seq 1 20000` output bytes: Σ(len(i)+1) = 108894 — the payload every target receives. */
const SEQ_BYTES = (() => { let n = 0; for (let i = 1; i <= 20000; i++) n += String(i).length + 1; return n; })();

/**
 * Counts the bridge's outgoing attach frames while armed (H only, in this process): the bridge
 * sends every device frame as a JSON string (bridge.ts `ws.send(encode(message))`), so an
 * "attach.data" frame carries the PTY bytes base64 in `chunk`. `dataBytes` is the exact terminal
 * output the page received; `wireBytes` adds JSON+base64 framing; BiDi driver frames never match.
 */
const attachCounter = { active: false, frames: 0, wireBytes: 0, dataBytes: 0, scan2004: false, saw2004h: false, tail: "" };
attachCounter.begin = () => { attachCounter.active = true; attachCounter.frames = 0; attachCounter.wireBytes = 0; attachCounter.dataBytes = 0; };
attachCounter.end = () => { attachCounter.active = false; return { frames: attachCounter.frames, wireBytes: attachCounter.wireBytes, dataBytes: attachCounter.dataBytes }; };
/** Watch for `\e[?2004h` (the app enabling bracketed paste) in the attach stream — armed around the
 *  terminal's whole round (its first prompt carries the sequence). The marker may straddle a chunk
 *  boundary, so a short rolling tail of decoded text is kept; `saw2004h` survives `begin()/end()`. */
attachCounter.scanBegin = () => { attachCounter.scan2004 = true; attachCounter.saw2004h = false; attachCounter.tail = ""; attachCounter.scanned = 0; };
attachCounter.scanEnd = () => { attachCounter.scan2004 = false; return { saw2004h: attachCounter.saw2004h, scanned: attachCounter.scanned }; };
{
  const original = WebSocket.prototype.send;
  WebSocket.prototype.send = function patchedSend(data, ...rest) {
    if (typeof data === "string" && data.includes('"attach.data"')) {
      let frame = null;
      if (attachCounter.active || attachCounter.scan2004) { try { frame = JSON.parse(data); } catch { /* wire only */ } }
      if (attachCounter.active) {
        attachCounter.frames += 1;
        attachCounter.wireBytes += Buffer.byteLength(data);
        try { attachCounter.dataBytes += Buffer.byteLength(frame?.payload?.chunk ?? frame?.chunk ?? "", "base64"); } catch { /* wire only */ }
      }
      if (attachCounter.scan2004 && frame != null) {
        attachCounter.scanned = (attachCounter.scanned ?? 0) + 1;
        try {
          const chunk = Buffer.from(frame?.payload?.chunk ?? frame?.chunk ?? "", "base64").toString("latin1");
          attachCounter.tail = (attachCounter.tail + chunk).slice(-32);
          if (attachCounter.tail.includes("\x1b[?2004h") || chunk.includes("\x1b[?2004h")) attachCounter.saw2004h = true; // bracketed paste enabled by the app
        } catch { /* not decodable */ }
      }
    }
    return original.call(this, data, ...rest);
  };
}

/**
 * Every non-normal close a WebSocket in this process makes with a code (the bridge's `disconnect(code, reason)`
 * in server/bridge.ts calls `ws.close(code, reason)`): a burst that trips the bridge's frame-rate limit
 * ends the device's connection with 1008 "rate" — recorded per burst as evidence, never inferred.
 */
const socketCloses = [];
{
  const originalClose = WebSocket.prototype.close;
  WebSocket.prototype.close = function patchedClose(code, reason) {
    if (code != null && code !== 1000 && code !== 1001) socketCloses.push({ code, reason: String(reason ?? ""), at: Date.now() });
    return originalClose.call(this, code, reason);
  };
}
/** When a device TCP socket reached the bridge (`bridge.server` 'connection'): a reconnect after a close. */
const deviceSockets = [];

function parseArgs(argv) {
  const out = { positional: [], only: null, samples: 30, public: false, phases: new Set(["echo", "throughput", "cpu"]), relayMs: null, rttProfile: null, localEcho: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out") out.out = argv[++i];
    else if (arg === "--only") {
      out.only = new Set();
      for (const key of (argv[++i] ?? "").split(",")) if ("thvg".includes(key)) out.only.add(key);
    } else if (arg === "--samples") out.samples = Math.max(1, Math.min(200, Number(argv[++i]) || 30));
    else if (arg === "--phases") {
      out.phases = new Set();
      for (const phase of (argv[++i] ?? "").split(",")) if (["echo", "throughput", "cpu", "burst", "sparse", "paste"].includes(phase)) out.phases.add(phase);
    } else if (arg === "--public") out.public = true;
    else if (arg === "--relay-ms") {
      // G only: relay every browser→Gate byte through rtt-relay.mjs, holding each direction x ms
      // (one round trip ≈ 2x). null = no relay at all; 0 = relay present, no added delay.
      const ms = Number(argv[++i]);
      out.relayMs = Number.isFinite(ms) ? Math.max(0, Math.min(1000, Math.round(ms))) : 0;
    } else if (arg === "--rtt-profile") out.rttProfile = argv[++i];
    // O12: the pref is read-only state, so the measurement turns it on in the page instead of touching code.
    else if (arg === "--local-echo") out.localEcho = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
    else out.positional.push(arg);
  }
  if (!out.only) out.only = new Set(["t", "h", "v"]);
  return out;
}

/** /proc/<pid>/stat utime+stime in ticks (100/s), or null when unreadable. */
function cpuTicks(pid) {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return Number(fields[11]) + Number(fields[12]); // utime + stime, 0-based after (comm)
  } catch { return null; }
}

const procAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Pids whose cmdline matches — a read-only /proc scan, never used to signal anything. */
function findPids(match) {
  const hits = [];
  for (const dir of readdirSync("/proc")) {
    if (!/^[0-9]+$/.test(dir)) continue;
    try {
      const cmd = readFileSync(`/proc/${dir}/cmdline`, "utf8").split("\0").filter(Boolean).join(" ");
      if (match(cmd)) hits.push({ pid: Number(dir), cmd });
    } catch { /* not ours to read */ }
  }
  return hits;
}

function httpHead(url) {
  try {
    const res = spawnSync("curl", ["-sI", "--max-time", "10", url], { encoding: "utf8", timeout: 15000 });
    return { status: Number(res.stdout.match(/^HTTP\/[\d.]+ (\d+)/m)?.[1] ?? 0), headers: res.stdout };
  } catch (error) { return { status: 0, headers: "", error: String(error) }; }
}

/** hc fixture CLI, through the official client (same RPCs the app uses, e.g. `terminal.kill`). */
const HC_BIN = process.env.HV_HC_BIN ?? "hc"; // the perf driver passes the fixture's own binary
const hcCli = (env, args) => spawnSync(HC_BIN, args, { encoding: "utf8", env, timeout: 20000 });
function hcLiveTerminals(env) {
  const res = hcCli(env, ["ls", "--json"]);
  try { return JSON.parse(res.stdout).terminals ?? []; } catch { return null; }
}
function hcAddressByName(env, name) {
  const list = hcLiveTerminals(env);
  return list ? (list.find((t) => t.name === name)?.address ?? null) : null;
}

/**
 * The in-page measurement library, installed on `window.__hv`. Everything timed uses the page's
 * own performance.now(), so no WebDriver roundtrip pollutes a sample; `arm()` re-attaches the
 * MutationObserver (following a remounted pane) and resets the quiet markers before each phase.
 */
const INSTALL_PAGE_LIB = () => {
  if (window.__hv) { window.__hv.arm(); return true; }
  const state = { el: null, mo: null, lastMut: 0, lastText: "", lastTextChange: 0, longtask: 0, watch: null, lineWatch: null, textWatch: null };
  const rows = () => {
    const all = [...document.querySelectorAll(".xterm-rows")];
    const visible = all.filter((el) => el.getClientRects().length > 0 && el.offsetParent !== null);
    return (visible.length ? visible : all).slice(-1)[0] ?? null;
  };
  /** Every screen row with its trailing blanks trimmed — the text a burst compares against. */
  const rowLinesOf = (el) => (el ? [...el.children].map((row) => row.textContent.replace(/[\s\u00a0]+$/, "")) : []);
  const textarea = () => {
    const root = rows()?.closest(".xterm");
    return root?.querySelector("textarea.xterm-helper-textarea") ?? document.querySelector("textarea.xterm-helper-textarea");
  };
  const arm = () => {
    const el = rows();
    if (!el) return false;
    state.mo?.disconnect();
    state.el = el;
    state.mo = new MutationObserver(() => {
      state.lastMut = performance.now();
      const text = el.textContent;
      if (text !== state.lastText) { state.lastText = text; state.lastTextChange = performance.now(); }
      const watch = state.watch;
      if (watch && !watch.seenAt && text.includes(watch.ch)) {
        watch.seenAt = performance.now(); // t2: the token is on screen
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => { watch.t3 = performance.now(); }); // t3: next frame
      }
      const lineWatch = state.lineWatch;
      if (lineWatch && !lineWatch.seenAt) {
        for (const row of el.children) if (row.textContent.trim() === lineWatch.line) { lineWatch.seenAt = performance.now(); break; }
      }
      const textWatch = state.textWatch;
      if (textWatch && !textWatch.seenAt && rowLinesOf(el).join("").includes(textWatch.text)) textWatch.seenAt = performance.now(); // the whole burst is on screen
    });
    state.mo.observe(el, { childList: true, subtree: true, characterData: true });
    state.lastMut = state.lastTextChange = performance.now();
    state.lastText = el.textContent;
    return true;
  };
  try {
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) state.longtask += entry.duration; })
      .observe({ entryTypes: ["longtask"] });
  } catch { state.longtask = null; } // browser without longtask support
  window.__hv = {
    state, arm,
    longtaskReset: () => { state.longtask = 0; },
    type: (line) => {
      const ta = textarea();
      ta.focus();
      for (const data of line) ta.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
      return performance.now();
    },
    /** O12: the engine's own counters — every predicted cell and how the frames settled it. */
    echoState: () => window.__hvEcho?.stats?.() ?? null,
    /** O12: counters restart with the phase, so one round's numbers are that round's alone. */
    echoReset: () => { window.__hvEcho = null; },
    sendChar: (ch) => {
      const ta = textarea();
      ta.focus();
      state.watch = { ch, seenAt: 0, t3: null, ghostT2: null };
      const sent = performance.now(); // t0
      ta.dispatchEvent(new InputEvent("input", { bubbles: true, data: ch, inputType: "insertText" }));
      // O12 (a): the ghost is drawn synchronously on the key, so it is visible on the next frame —
      // before the send's reply, and before any `pane.read` could have come back.
      if (document.querySelector(".hv-echo-ghost")) {
        requestAnimationFrame(() => { state.watch.ghostT2 = performance.now(); });
      }
      return sent;
    },
    waitSeen: (timeoutMs) => new Promise((res) => {
      const deadline = Date.now() + timeoutMs;
      const iv = setInterval(() => {
        const watch = state.watch;
        if (watch?.seenAt) {
          if (watch.t3 != null) { clearInterval(iv); res({ t2: watch.seenAt, t3: watch.t3, ghostT2: watch.ghostT2 }); }
          else if (performance.now() - watch.seenAt > 500) { clearInterval(iv); res({ t2: watch.seenAt, t3: null, ghostT2: watch.ghostT2 }); } // rAF did not fire in time
        } else if (Date.now() > deadline) { clearInterval(iv); res({ timeout: true }); }
      }, 3);
    }),
    watchLine: (line) => {
      state.lineWatch = { line, seenAt: 0 };
      if (state.el && [...state.el.children].some((row) => row.textContent.trim() === line)) state.lineWatch.seenAt = performance.now();
    },
    waitLine: (timeoutMs) => new Promise((res) => {
      const deadline = Date.now() + timeoutMs;
      const iv = setInterval(() => {
        if (state.el && !state.el.isConnected) window.__hv.arm(); // the pane remounted mid-wait
        if (state.lineWatch?.seenAt) { clearInterval(iv); res({ seenAt: state.lineWatch.seenAt }); }
        else if (Date.now() > deadline) { clearInterval(iv); res({ timeout: true }); }
      }, 5);
    }),
    /** The screen rows (trailing blanks trimmed) of the terminal on screen. */
    rowLines: () => {
      if (state.el && !state.el.isConnected) arm();
      return rowLinesOf(state.el);
    },
    /** Every character in one page task — the burst's t0 is the moment the first one leaves. */
    burst: (text) => {
      const ta = textarea();
      ta.focus();
      state.textWatch = { text, seenAt: 0 };
      const sent = performance.now(); // t0
      for (const data of text) ta.dispatchEvent(new InputEvent("input", { bubbles: true, data, inputType: "insertText" }));
      return sent;
    },
    /** One paste (O8-3e): a ClipboardEvent carrying `text` on xterm's textarea — xterm's own 'paste'
     *  handler brackets it when the app enabled ?2004 and routes the bytes through the same onData
     *  path typing uses. `expected` is what should appear on screen (newlines removed, like burst's
     *  joined rows). Returns t0 (dispatch) and whether the synthetic clipboardData survived the
     *  ClipboardEvent construction (a browser that drops it makes the paste phase unmeasurable). */
    paste: (text, expected) => {
      const ta = textarea();
      ta.focus();
      state.textWatch = { text: expected, seenAt: 0 };
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", text);
        const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
        // Firefox 152 replaces the init dict's clipboardData with an empty DataTransfer (probed:
        // ev.clipboardData !== dt, getData ""), so the payload rides as an own property instead —
        // xterm's handler reads ev.clipboardData.getData("text/plain") either way.
        Object.defineProperty(ev, "clipboardData", { value: dt });
        const clipboardOk = ev.clipboardData != null && ev.clipboardData.getData("text/plain") === text;
        const sent = performance.now(); // t0
        ta.dispatchEvent(ev);
        return { t0: sent, clipboardOk };
      } catch (error) {
        return { t0: performance.now(), clipboardOk: false, error: String(error) };
      }
    },
    /** Resolves once the terminal mutated after `stamp` (state.lastMut) — the echo of something just typed. */
    waitMutation: (stamp, timeoutMs) => new Promise((res) => {
      const deadline = Date.now() + timeoutMs;
      const iv = setInterval(() => {
        if (state.el && !state.el.isConnected) window.__hv.arm();
        if (state.lastMut > stamp) { clearInterval(iv); res({ mutated: true }); }
        else if (Date.now() > deadline) { clearInterval(iv); res({ mutated: false, timeout: true }); }
      }, 5);
    }),
    /** Ctrl+U through xterm's keydown path (the same synthetic KeyboardEvent `backspace` uses). */
    ctrlU: () => {
      const ta = textarea();
      ta.focus();
      ta.dispatchEvent(new KeyboardEvent("keydown", { key: "u", code: "KeyU", keyCode: 85, which: 85, ctrlKey: true, bubbles: true, cancelable: true }));
      return performance.now();
    },
    backspace: () => {
      textarea().dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", keyCode: 8, which: 8, bubbles: true, cancelable: true }));
      return performance.now();
    },
    waitGone: (ch, timeoutMs) => new Promise((res) => {
      const deadline = Date.now() + timeoutMs;
      const iv = setInterval(() => {
        const el = state.el?.isConnected ? state.el : rows();
        const text = el ? el.textContent : "";
        if (!text.includes(ch)) { clearInterval(iv); res({ gone: true, text: text.slice(-3000) }); }
        else if (Date.now() > deadline) { clearInterval(iv); res({ gone: false }); }
      }, 5);
    }),
    read: () => {
      if (state.el && !state.el.isConnected) arm(); // the pane remounted: follow the live terminal
      const el = state.el;
      const viewport = el?.closest(".xterm")?.querySelector(".xterm-viewport");
      const now = performance.now();
      return {
        now, sinceMut: now - state.lastMut, sinceText: now - state.lastTextChange,
        domRows: el ? el.children.length : 0, scrollH: viewport?.scrollHeight ?? 0,
        rowH: el?.firstElementChild?.getBoundingClientRect().height ?? 0,
      };
    },
  };
  return arm();
};

/** The small API every target's page gets; `page` is a firefox.mjs page. */
class PageTerm {
  constructor(page) { this.p = page; }

  async install() {
    if (!(await this.p.eval(INSTALL_PAGE_LIB))) throw new Error("no .xterm-rows in the page");
    this.offset = await this.p.eval(() => Date.now() - performance.now()); // page clock → wall clock
  }

  arm() { return this.p.eval(() => window.__hv.arm()); }

  async quiet(ms = 300) {
    const st = await this.p.eval(() => window.__hv.read());
    return { quiet: st.sinceMut >= ms || st.sinceText >= ms, st };
  }

  async waitQuiet(ms, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const { quiet, st } = await this.quiet(ms);
      if (quiet) return st;
      if (Date.now() > deadline) return null;
      await delay(100);
    }
  }
}

/** Watch `pane.read` (request then ≥20 ms sleep — never back-to-back) until the char shows up; `wholeLine` joins the rows first (a long string wraps across rows in `pane.read`). */
function startPaneWatch(tui, paneId, ch, { wholeLine = false } = {}) {
  let stopped = false;
  const promise = (async () => {
    while (!stopped) {
      const began = Date.now();
      try {
        const plain = stripAnsi(paneText(await tui.request("pane.read", { pane_id: paneId, source: "visible", format: "ansi" })));
        const haystack = wholeLine ? plain.split(/\r\n|\n/).map((line) => line.replace(/[\s\u00a0]+$/, "")).join("") : plain;
        if (haystack.includes(ch)) return { at: Date.now(), plain };
      } catch { /* transient read error: keep watching */ }
      await delay(Math.max(0, 20 - (Date.now() - began)));
    }
    return null;
  })();
  return { promise, stop: () => { stopped = true; } };
}

async function readPanePlain(tui, paneId) {
  return stripAnsi(paneText(await tui.request("pane.read", { pane_id: paneId, source: "visible", format: "ansi" })));
}

/** t_scroll feed: herdr's pane-scoped `pane.scroll_changed` events on a private subscription. */
function startScrollWatch(tui, paneId) {
  const feed = { events: [], lost: null };
  const stop = tui.subscribe(
    [{ type: "pane.scroll_changed", pane_id: paneId }],
    (line) => { feed.events.push({ at: Date.now(), line }); if (feed.events.length > 200) feed.events.splice(0, 100); },
    (error) => { feed.lost = error.message; },
  );
  return { feed, stop };
}

/**
 * Measurement 1 — key→echo stages. One unique char per sample (absent from DOM and pane.read
 * before the send); stages: t0 = dispatch, t2 = the token on screen (MutationObserver), t3 = the
 * requestAnimationFrame right after t2 (t1/onWriteParsed is unreachable: the app never exports the
 * xterm Terminal instance). V adds t_read = the token first visible in `pane.read` (20 ms private
 * poll, wall clock via the page clock offset) and t_scroll when a pane.scroll_changed lands within
 * the sample. Backspace cleans the line so the next sample starts from the same screen.
 */
async function keyEcho(page, term, n, tui, paneId, scrollFeed) {
  await page.eval(() => { window.__hv.arm(); }); // follow the current terminal (a pane may have remounted)
  const samples = [];
  let domText = "";
  for (let i = 0; i < n; i++) {
    let plain = "";
    if (paneId) { try { plain = await readPanePlain(tui, paneId); } catch { /* watcher records the miss */ } }
    const ch = CANDIDATE_CHARS.find((c) => !domText.includes(c) && !plain.includes(c));
    if (!ch) { samples.push({ i, skipped: "no unique candidate char left on screen" }); continue; }
    const watcher = paneId ? startPaneWatch(tui, paneId, ch) : null;
    scrollFeed?.events.splice(0, scrollFeed.events.length);
    try {
      const t0 = await page.eval((c) => window.__hv.sendChar(c), ch);
      const [echo, readHit] = await Promise.all([
        page.eval((ms) => window.__hv.waitSeen(ms), 4000),
        watcher ? Promise.race([watcher.promise, delay(4000, null)]) : null,
      ]);
      await page.eval(() => window.__hv.backspace());
      const gone = await page.eval((c, ms) => window.__hv.waitGone(c, ms), ch, 4000);
      if (gone.gone) domText = gone.text ?? domText;
      else domText += ch; // removal failed: keep avoiding the char still on screen
      const sample = { i, ch, t0, t2: echo.t2 ?? null, t3: echo.t3 ?? null, echoMs: echo.t2 != null ? echo.t2 - t0 : null };
      // O12: (a) is the ghost, (b) is the frame; both are reported, and (b) must not get worse.
      if (echo.ghostT2 != null) sample.ghostMs = Math.round((echo.ghostT2 - t0) * 10) / 10;
      if (echo.t3 != null) sample.frameMs = echo.t3 - echo.t2;
      if (echo.timeout) sample.skipped = "echo timeout";
      if (watcher && readHit?.at != null) {
        sample.tReadWall = readHit.at;
        sample.readMs = Math.round((readHit.at - (t0 + term.offset)) * 10) / 10; // t_read − t0
        if (echo.t2 != null) sample.lagMs = Math.round(((echo.t2 + term.offset) - readHit.at) * 10) / 10; // t2 − t_read
      }
      if (watcher && !readHit) sample.readMissed = true;
      if (scrollFeed && echo.t2 != null) {
        const from = t0 + term.offset, to = echo.t2 + term.offset;
        const hits = scrollFeed.events.filter((e) => e.at >= from && e.at <= to);
        if (hits.length) sample.scrollMs = Math.round((hits[0].at - from) * 10) / 10; // t_scroll − t0
      }
      if (!gone.gone) sample.removalFailed = true;
      samples.push(sample);
    } finally {
      watcher?.stop();
    }
  }
  return samples;
}

/**
 * Measurement 2 — throughput. Types `seq 1 20000; echo SENTINEL_<nonce>` + Enter; the end mark is
 * the sentinel line appearing on screen (row-exact, so the echoed command line cannot match); V
 * also times the sentinel reaching `pane.read`. The old "yên tĩnh 300 ms" settle stays as a
 * secondary mark. Bytes: `contentBytes` is the computed payload every target receives; H also
 * reports measured `dataBytes` (exact attach-stream bytes seen by the page), `wireBytes` and
 * frame count from the in-process bridge.
 */
async function throughput(page, term, tui, paneId) {
  await page.eval(() => { window.__hv.arm(); });
  const sentinel = "SENTINEL_" + Math.random().toString(36).slice(2, 10);
  const contentBytes = SEQ_BYTES + sentinel.length + 1;
  attachCounter.begin();
  const t0 = await page.eval((line) => window.__hv.type(line), `seq 1 20000; echo ${sentinel}` + String.fromCharCode(13));
  // 10 s cap stays under the driver's 12 s command timeout; the settle loop keeps watching past it.
  const domSeen = page.eval((line, ms) => { window.__hv.watchLine(line); return window.__hv.waitLine(ms); }, sentinel, 10000)
    .then(
      (dom) => ({ dom, bytes: attachCounter.end() }), // snapshot the byte counter at sentinel time
      (error) => ({ dom: { timeout: true, error: String(error.message ?? error) }, bytes: attachCounter.end() }),
    );
  const deadline = Date.now() + 30000;
  let readText = null, readChangedAt = Date.now(), sentinelReadAt = null;
  let settled = null;
  for (;;) {
    await delay(100);
    const st = await page.eval(() => window.__hv.read());
    if (paneId) {
      try {
        const plain = await readPanePlain(tui, paneId);
        if (sentinelReadAt == null && plain.split(/\r\n|\n/).some((line) => line.trim() === sentinel)) sentinelReadAt = Date.now();
        if (readText !== null && plain !== readText) readChangedAt = Date.now();
        readText = plain;
      } catch { /* treat a read error as still changing */ }
    }
    const domQuiet = st.sinceMut >= 300;
    const textQuiet = st.sinceText >= 300;
    const readQuiet = !paneId || Date.now() - readChangedAt >= 300;
    if ((domQuiet || textQuiet) && readQuiet) { settled = { at: st.now, by: domQuiet ? "no-mutation" : "text-stable", st }; break; }
    if (Date.now() > deadline) break;
  }
  const { dom, bytes } = await domSeen;
  const result = {
    sentinel,
    contentBytes,
    sentinelMs: dom.seenAt != null ? Math.round((dom.seenAt - t0) * 10) / 10 : null,
    settleMs: settled ? Math.round((settled.at - t0) * 10) / 10 : null,
    settleBy: settled?.by ?? null,
    domRows: settled?.st.domRows ?? (await page.eval(() => window.__hv.read())).domRows,
  };
  if (result.sentinelMs == null) result.sentinelTimeout = true;
  if (paneId && sentinelReadAt != null) result.sentinelReadMs = Math.round((sentinelReadAt - (t0 + term.offset)) * 10) / 10;
  if (result.sentinelMs != null) result.bytesPerSec = Math.round((contentBytes / (result.sentinelMs / 1000)));
  if (bytes && (bytes.dataBytes > 0 || bytes.frames > 0)) {
    result.dataBytes = bytes.dataBytes; // exact PTY bytes delivered to the page
    result.wireBytes = bytes.wireBytes;
    result.frames = bytes.frames;
  }
  if (settled?.st.rowH > 0) {
    if (!paneId) {
      // xterm 6's DOM renderer keeps only the viewport in the DOM and has no scroll area, so the
      // buffer is measured by jumping to its top: `seq` numbers the lines, the top row counts.
      const top = await page.eval(() => {
        const screen = window.__hv.state.el?.closest(".xterm")?.querySelector(".xterm-screen") ?? document.querySelector(".xterm-screen");
        if (!screen) return null;
        screen.dispatchEvent(new WheelEvent("wheel", { deltaY: -1e7, deltaMode: 0, bubbles: true, cancelable: true }));
        return new Promise((res) => setTimeout(() => {
          const rows = [...document.querySelectorAll(".xterm-rows > div")].map((r) => r.textContent.trim()).filter(Boolean);
          screen.dispatchEvent(new WheelEvent("wheel", { deltaY: 1e7, deltaMode: 0, bubbles: true, cancelable: true }));
          res(rows[0] ?? null);
        }, 300));
      });
      if (top != null && /^\d+$/.test(top)) {
        result.bufferTopSeqLine = Number(top);
        const lines = 20000 - Number(top) + 3; // seq output + the command line + the prompt
        if (lines >= (settled.st.domRows ?? 0) && lines <= 11000) result.scrollbackRows = lines;
      }
    } else {
      try {
        const rc = await tui.request("session.snapshot", {});
        const pane = (rc.snapshot ?? rc).panes.find((p) => p.pane_id === paneId);
        if (pane?.scroll) result.scrollbackRows = pane.scroll.max_offset_from_bottom + pane.scroll.viewport_rows; // herdr's own buffer
      } catch { /* snapshot is only extra context */ }
    }
  }
  return result;
}

/**
 * Measurement 3 — server CPU over a 10 s window of `yes | head -c 2000000` in the terminal; the
 * command is re-sent whenever the screen has been quiet 300 ms so the window stays busy. CPU is
 * /proc/<pid>/stat utime+stime, as % of one core (100 ticks/s = 100%); longtask is the page's
 * total long-task ms in the window (Firefox PerformanceObserver).
 */
async function cpuWindow(page, term, pids, tui, paneId, seconds = 10) {
  const before = Object.fromEntries(Object.entries(pids).map(([name, pid]) => [name, pid != null ? cpuTicks(pid) : null]));
  const line = "yes | head -c 2000000" + String.fromCharCode(13);
  await page.eval(() => { window.__hv.arm(); window.__hv.longtaskReset(); });
  const start = Date.now();
  let sends = 0;
  const send = async () => { await page.eval((l) => window.__hv.type(l), line); sends++; };
  await send();
  let readText = null, readChangedAt = Date.now();
  while (Date.now() - start < seconds * 1000) {
    await delay(200);
    let quiet = false;
    try { quiet = (await term.quiet(300)).quiet; } catch { break; }
    if (paneId && quiet) {
      try {
        const plain = await readPanePlain(tui, paneId);
        if (readText !== null && plain !== readText) readChangedAt = Date.now();
        readText = plain;
        quiet = Date.now() - readChangedAt >= 300;
      } catch { quiet = false; }
    }
    if (quiet && seconds * 1000 - (Date.now() - start) > 1500) await send();
  }
  const elapsed = (Date.now() - start) / 1000;
  const after = Object.fromEntries(Object.entries(pids).map(([name, pid]) => [name, pid != null ? cpuTicks(pid) : null]));
  let longtask = null;
  try { longtask = await page.eval(() => window.__hv.state.longtask); } catch { /* page gone */ }
  const cpu = {};
  for (const [name, pid] of Object.entries(pids)) {
    if (pid == null) cpu[name] = { skipped: "pid unknown" };
    else if (before[name] == null || after[name] == null) cpu[name] = { skipped: "/proc read failed" };
    else cpu[name] = { pid, pctCore: Math.round(((after[name] - before[name]) / elapsed) * 10) / 10 };
  }
  return { windowMs: Math.round(elapsed * 1000), sends, cpu, longtaskMs: longtask == null ? null : Math.round(longtask) };
}

/**
 * The typed line on a screen: the tail of the row that starts with the prompt `anchor`, then every
 * later non-blank row (a wrapped line continues on the next row), trailing blanks trimmed per row.
 * `null` when no row starts with the anchor. Works on DOM rows and on ANSI-stripped `pane.read` lines.
 */
function lineAfter(lines, anchor) {
  const trimmed = lines.map((line) => line.replace(/[\s\u00a0]+$/, ""));
  const index = trimmed.findLastIndex((line) => line.startsWith(anchor));
  if (index < 0) return null;
  return [trimmed[index].slice(anchor.length), ...trimmed.slice(index + 1).filter(Boolean)].join("").replace(/^\s+/, "");
}

/**
 * The burst/paste screen gate: type `clear`, then wait until the screen is exactly one row that
 * equals the prompt as it read *before* the command. Under an RTT (G through the relay) the echo of
 * the typed `clear` comes back ~2X before the command has run and the screen is repainted, so a
 * "single row" check alone accepts `"host:~$ clear"` as the anchor (O8-3e, X=100: one burst then
 * read as wrong). Returns `{ anchor, echoed }`, or `{ skipped }` when the gate does not close in time.
 */
async function clearToPrompt(page, term) {
  await page.eval(() => { window.__hv.arm(); });
  const before = (await page.eval(() => window.__hv.rowLines())).filter(Boolean);
  const prompt = before.at(-1) ?? null; // every phase leaves the prompt as the last row
  const stamp = await page.eval(() => window.__hv.state.lastMut); // arm() set it to now
  await page.eval(() => window.__hv.type("clear" + String.fromCharCode(13)));
  // The screen may be clean already, so "the rows changed" proves nothing; and V's mirror polls
  // Herdr, so it may never draw the short-lived echo of the command. The gate is the end state.
  const echoed = await page.eval((at, ms) => window.__hv.waitMutation(at, ms), stamp, 600);
  const deadline = Date.now() + 8000;
  let cleared = [];
  for (;;) {
    await term.waitQuiet(300, 10000);
    cleared = (await page.eval(() => window.__hv.rowLines())).filter(Boolean);
    // Exactly one row, and it is the bare prompt — not the prompt followed by the echoed `clear`
    // (the command has not run yet); a row that is not the prompt at all (prompt text changed) is
    // accepted as is.
    if (cleared.length === 1 && (prompt == null || cleared[0] === prompt || !cleared[0].startsWith(prompt))) break;
    if (Date.now() > deadline) break;
    await delay(50);
  }
  const anchor = cleared.at(-1) ?? null;
  if (cleared.length !== 1 || !anchor || (prompt != null && cleared[0].startsWith(prompt) && cleared[0] !== prompt)) {
    return { skipped: `màn không về đúng một dòng prompt sau \`clear\` (mutation ${JSON.stringify(echoed)}, prompt trước ${JSON.stringify(prompt)}, ${cleared.length} dòng: ${JSON.stringify(cleared.slice(-3).map((l) => l.slice(0, 60)))})`, echoed };
  }
  return { anchor, echoed, promptBefore: prompt };
}

/**
 * Measurement 4 — burst (SDD §4 "600/600 đúng thứ tự, 10 lượt"). The screen is cleared first so the
 * wrapped line cannot scroll out of the viewport, and the prompt row is the anchor. Then 600
 * letters+digits (no Enter) are dispatched back-to-back in one page task; (1) order: the line after
 * the anchor must equal the sent string exactly — on screen, and for V/G also in `pane.read` —
 * (2) ms from the first char leaving to the whole string being on screen (V/G add t_read). One Ctrl+U
 * clears the line and the screen must be quiet again: nothing stays on the pane.
 */
async function burstMeasure(page, term, tui, paneId, index) {
  const record = { i: index, length: BURST_LEN };
  const gate = await clearToPrompt(page, term);
  if (gate.skipped) { record.skipped = gate.skipped; record.clearedEcho = gate.echoed.mutated; return record; }
  const { anchor } = gate;
  record.clearedEcho = gate.echoed.mutated;
  const text = burstText(BURST_LEN);
  record.anchor = anchor;
  record.text = text;
  const watcher = paneId ? startPaneWatch(tui, paneId, text, { wholeLine: true }) : null;
  const closeMark = socketCloses.length;
  const socketMark = deviceSockets.length;
  try {
    const t0 = await page.eval((t) => window.__hv.burst(t), text);
    // The end mark is the page's own MutationObserver stamp (seenAt, page clock), polled from here every
    // 25 ms. 6 s is ~20× the slowest local burst seen (V/G p95 < 300 ms). A device socket the bridge
    // closed during the burst (1008 "rate") ends the wait 500 ms later: what was echoed by then is all
    // there will be — the rest of the input was dropped with the connection (measured with `cat > file`).
    let dom = { timeout: true };
    let closedAt = null;
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      // `seenAt` is the observer's own stamp; if the pane remounted meanwhile (a reconnect re-opens the
      // stream on a new xterm) the observer follows the new rows and stamps what is already there.
      const seenAt = await page.eval(() => {
        const watch = window.__hv.state.textWatch;
        if (watch?.seenAt) return watch.seenAt;
        if (watch && window.__hv.state.el && !window.__hv.state.el.isConnected) {
          window.__hv.arm();
          if (window.__hv.rowLines().join("").includes(watch.text)) watch.seenAt = performance.now();
          return watch.seenAt || null;
        }
        return null;
      });
      if (seenAt) { dom = { seenAt }; break; }
      if (closedAt == null && socketCloses.length > closeMark) closedAt = Date.now();
      if (closedAt != null && Date.now() - closedAt > 500) { dom = { timeout: true, disconnected: true }; break; }
      await delay(25);
    }
    const readHit = watcher ? await Promise.race([watcher.promise, delay(dom.seenAt ? 300 : 100, null)]) : null;
    record.burstMs = dom.seenAt != null ? Math.round((dom.seenAt - t0) * 10) / 10 : null;
    if (dom.timeout) record.incomplete = `burst không hiện đủ ${BURST_LEN} ký tự${dom.disconnected ? " (kết nối thiết bị bị bridge đóng giữa chừng)" : " trong 6 s"}`; // sent, but not all of it came back
    if (watcher && readHit?.at != null) record.readMs = Math.round((readHit.at - (t0 + term.offset)) * 10) / 10; // t_read − t0
    if (watcher && !readHit) record.readMissed = true;
    await term.waitQuiet(300, 10000);
    const closes = socketCloses.slice(closeMark);
    if (closes.length) {
      record.socketCloses = closes.map((c) => ({ code: c.code, reason: c.reason, msAfterFirstChar: c.at - (t0 + term.offset) }));
      if (closes.some((c) => c.code === 1008)) record.rateLimited = true;
      // The app reconnects by itself; the time until a new device socket reached the bridge is evidence
      // too, and the line-kill below must not be typed into a dead socket: wait up to 8 s for it.
      const until = Date.now() + 8000;
      while (Date.now() < until && !deviceSockets.slice(socketMark).some((s) => s.at > closes[0].at)) await delay(100);
      const again = deviceSockets.slice(socketMark).map((s) => s.at).find((at) => at > closes[0].at);
      if (again != null) { record.reconnectMs = again - closes[0].at; await delay(500); }
    }
    // The live view's own verdict on its stream (XtermView.tsx: the "stream ended" band with its reason).
    const ended = await page.eval(() => {
      const pane = [...document.querySelectorAll(".hv-pane")].find((el) => [...el.querySelectorAll(".xterm-rows")].some((rows) => rows.getClientRects().length > 0));
      const badge = pane && [...pane.querySelectorAll(".hv-term-body *")].find((el) => el.children.length === 0 && el.textContent.trim() === "stream ended");
      return badge ? (badge.parentElement?.textContent ?? "stream ended").slice(0, 240) : null;
    });
    if (ended) record.streamEnded = ended;
    const onScreen = lineAfter(await page.eval(() => window.__hv.rowLines()), anchor);
    record.correct = onScreen === text;
    if (typeof onScreen === "string") record.onScreenChars = onScreen.length;
    if (paneId) {
      try {
        const inRead = lineAfter(stripAnsi(paneText(await tui.request("pane.read", { pane_id: paneId, source: "visible", format: "ansi" }))).split(/\r\n|\n/), anchor);
        record.readCorrect = inRead === text;
        if (!record.readCorrect) record.readGot = (inRead ?? "").slice(0, BURST_LEN + 40);
      } catch (error) { record.readError = String(error.message ?? error); }
    }
    if (!record.correct) {
      record.got = (onScreen ?? "").slice(0, BURST_LEN + 40);
      let common = 0;
      while (common < text.length && onScreen?.[common] === text[common]) common++;
      record.commonPrefix = common;
    }
  } finally {
    watcher?.stop();
  }
  if (record.streamEnded) {
    // Nothing typed now reaches the PTY: a line-kill here would only be dropped too.
    record.cleaned = false;
    record.cleanNote = `stream đã kết thúc nên không gửi Ctrl+U: ${record.streamEnded}`;
    return record;
  }
  // Clean up: one line-kill, then the burst must be gone from the screen, the screen quiet, and the
  // pane (V/G: `pane.read`) hold no trace of it.
  const head = text.slice(0, 40);
  await page.eval(() => window.__hv.ctrlU());
  const gone = await page.eval((h, ms) => window.__hv.waitGone(h, ms), head, 6000);
  await term.waitQuiet(300, 10000);
  const afterRows = await page.eval(() => window.__hv.rowLines());
  const leftOnScreen = !gone.gone || afterRows.join("").includes(head);
  let leftInRead = false;
  let readError = null;
  if (paneId) { try { leftInRead = (await readPanePlain(tui, paneId)).includes(head); } catch (error) { leftInRead = true; readError = String(error.message ?? error); } }
  record.cleaned = !leftOnScreen && !leftInRead;
  // What the screen held right after the line-kill (bounded): the evidence behind `cleaned`.
  record.afterClean = { rows: afterRows.filter(Boolean).slice(-6), ...(paneId ? { read: readError ? `error: ${readError}` : "checked" } : {}) };
  return record;
}

/** Paste text (O8-3e): 5 lines × 400 random letters+digits, joined with \n, no Enter. */
function pasteText() {
  const lines = [];
  for (let l = 0; l < PASTE_LINES; l++) {
    let line = "";
    for (let i = 0; i < PASTE_LINE; i++) line += BURST_ALPHABET[Math.floor(Math.random() * BURST_ALPHABET.length)];
    lines.push(line);
  }
  return lines.join("\n");
}

/**
 * Measurement 5 — sparse cadence (O8-3e "H với nhịp thưa"). Keys at a fixed rhythm instead of
 * back-to-back: 60 keys 400 ms apart, then 20 keys 1 500 ms apart, then one key after 10 s of
 * silence. Every sample is the keyEcho stage pair (t0 dispatch → t2 on screen, t3 the next frame)
 * with the same unique-char + Backspace cleanup; the rhythm runs on absolute page-clock ticks so a
 * slow echo cannot shift the schedule. Reported per cadence (p50/p95) and the after-silence key
 * individually (n is small: the samples are listed, no percentile), to compare against the dense
 * echo phase.
 */
async function sparseCadence(page, term) {
  await page.eval(() => { window.__hv.arm(); });
  const samples = [];
  let domText = "";
  for (const group of SPARSE) {
    if (group.leadMs) await delay(group.leadMs); // the silence: nothing typed, screen quiet
    for (let i = 0; i < group.keys; i++) {
      const ch = CANDIDATE_CHARS.find((c) => !domText.includes(c));
      if (!ch) { samples.push({ group: group.label, i, skipped: "no unique candidate char left on screen" }); continue; }
      const t0 = await page.eval((c) => window.__hv.sendChar(c), ch);
      const echo = await page.eval((ms) => window.__hv.waitSeen(ms), 4000);
      await page.eval(() => window.__hv.backspace());
      const gone = await page.eval((c, ms) => window.__hv.waitGone(c, ms), ch, 4000);
      if (gone.gone) domText = gone.text ?? domText;
      else domText += ch; // removal failed: keep avoiding the char still on screen
      const sample = { group: group.label, gapMs: group.gapMs ?? null, i, ch, t0, t2: echo.t2 ?? null, t3: echo.t3 ?? null, echoMs: echo.t2 != null ? echo.t2 - t0 : null };
      if (echo.t3 != null) sample.frameMs = echo.t3 - echo.t2;
      if (echo.timeout) sample.skipped = "echo timeout";
      if (!gone.gone) sample.removalFailed = true;
      samples.push(sample);
      if (i + 1 < group.keys) {
        const wait = t0 + term.offset + group.gapMs - Date.now(); // next tick on the page clock
        if (wait > 0) await delay(wait);
      }
    }
  }
  return samples;
}

/**
 * Measurement 6 — paste (O8-3e "H dán"). One ClipboardEvent with 2 000 chars over 5 lines (no
 * Enter) on xterm's textarea; xterm brackets it when the app asked for ?2004 (recorded per round as
 * `bracketedPaste` — the \e[?2004h bytes reaching the page, measured, never fixed) and routes the
 * bytes through the same onData path typing uses. The end mark is the whole string on screen (rows
 * after the prompt joined, exactly like burst); the checks are exact (đúng) and no-duplicate (lặp).
 * Cleanup is one Ctrl+U, then the string must be gone and the screen quiet.
 */
async function pasteMeasure(page, term, index) {
  const record = { i: index, lines: PASTE_LINES, lineChars: PASTE_LINE, chars: PASTE_LINES * PASTE_LINE };
  const gate = await clearToPrompt(page, term);
  if (gate.skipped) { record.skipped = gate.skipped; record.clearedEcho = gate.echoed.mutated; return record; }
  const { anchor } = gate;
  record.clearedEcho = gate.echoed.mutated;
  const text = pasteText();
  const expected = text.split("\n").join(""); // the joined screen rows (newlines are line breaks)
  record.text = text;
  record.anchor = anchor;
  const closeMark = socketCloses.length;
  const sent = await page.eval((t, e) => window.__hv.paste(t, e), text, expected);
  record.t0 = sent.t0;
  if (sent.clipboardOk === false) record.clipboardOk = false; // the event reached xterm empty
  if (sent.error) record.skipped = `ClipboardEvent: ${sent.error}`;
  // The end mark is the page's own MutationObserver stamp (seenAt, page clock), polled every 25 ms
  // (the same wait burst uses; 6 s is far beyond any local paste seen).
  let dom = { timeout: true };
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline) {
    const seenAt = await page.eval(() => window.__hv.state.textWatch?.seenAt ?? null);
    if (seenAt) { dom = { seenAt }; break; }
    await delay(25);
  }
  record.pasteMs = dom.seenAt != null ? Math.round((dom.seenAt - sent.t0) * 10) / 10 : null;
  if (dom.timeout) record.incomplete = `paste không hiện đủ ${expected.length} ký tự trong 6 s`;
  await term.waitQuiet(300, 10000);
  const closes = socketCloses.slice(closeMark);
  if (closes.length) record.socketCloses = closes.map((c) => ({ code: c.code, reason: c.reason, msAfterPaste: c.at - (sent.t0 + term.offset) }));
  // The live view's own verdict on its stream (the "stream ended" band with its reason).
  const ended = await page.eval(() => {
    const pane = [...document.querySelectorAll(".hv-pane")].find((el) => [...el.querySelectorAll(".xterm-rows")].some((rows) => rows.getClientRects().length > 0));
    const badge = pane && [...pane.querySelectorAll(".hv-term-body *")].find((el) => el.children.length === 0 && el.textContent.trim() === "stream ended");
    return badge ? (badge.parentElement?.textContent ?? "stream ended").slice(0, 240) : null;
  });
  if (ended) record.streamEnded = ended;
  const onScreen = lineAfter(await page.eval(() => window.__hv.rowLines()), anchor);
  record.correct = onScreen === expected;
  if (typeof onScreen === "string") {
    record.onScreenChars = onScreen.length;
    if (onScreen.includes(expected) && onScreen !== expected) record.duplicated = true; // the whole string plus more = a repeat
  }
  if (!record.correct) {
    record.got = (onScreen ?? "").slice(0, expected.length + 80);
    let common = 0;
    while (common < expected.length && onScreen?.[common] === expected[common]) common++;
    record.commonPrefix = common;
  }
  if (record.streamEnded) {    record.cleaned = false;
    record.cleanNote = `stream đã kết thúc nên không gửi Ctrl+U: ${record.streamEnded}`;
    return record;
  }
  // Clean up: one line-kill, then the paste must be gone from the screen and the screen quiet.
  const head = expected.slice(0, 40);
  await page.eval(() => window.__hv.ctrlU());
  const gone = await page.eval((h, ms) => window.__hv.waitGone(h, ms), head, 6000);
  await term.waitQuiet(300, 10000);
  const afterRows = await page.eval(() => window.__hv.rowLines());
  record.cleaned = gone.gone && !afterRows.join("").includes(head);
  record.afterClean = { rows: afterRows.filter(Boolean).slice(-6) };
  return record;
}

/** `p50 / p95 / max (n)` under the brief's gates: p50 only when n ≥ 5, p95 only when n ≥ 20 — smaller n
 *  lists the samples instead of a percentile (never a percentile from too few samples). */
function msText(st) {
  if (!st || !st.n) return "—";
  const p50 = st.n >= 5 ? `p50 ${st.p50}` : "";
  const p95 = st.n >= 20 ? ` / p95 ${st.p95}` : "";
  return st.n >= 5 ? `${p50}${p95} / max ${st.max} ms (n=${st.n})` : `n=${st.n}, mẫu ${st.samples?.join(" ") ?? st.max} ms`;
}
function stats(values) {
  const v = values.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pick = (q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)]; // nearest-rank
  return { n: v.length, p50: Math.round(pick(0.5) * 10) / 10, p95: Math.round(pick(0.95) * 10) / 10, max: Math.round(v[v.length - 1] * 10) / 10, samples: v.map((x) => Math.round(x * 10) / 10) };
}

const median = (values) => {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? Math.round(v[Math.floor((v.length - 1) / 2)] * 10) / 10 : null;
};

async function fill(page, selector, text) {
  await page.eval((selector, text) => {
    const input = document.querySelector(selector);
    Object.getOwnPropertyDescriptor(input.constructor.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, selector, text);
}

/** Fill the open dialog's input whose `label` reads `name` (the kit TextField's label; exact first). */
async function fillLabeled(page, name, text) {
  const filled = await page.eval((name, text) => {
    const labels = [...document.querySelectorAll("dialog[open] label")];
    const label = labels.find((el) => el.textContent.trim() === name) ?? labels.find((el) => el.textContent.includes(name));
    const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
    if (!input) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }, name, text);
  if (!filled) throw new Error(`no input labelled ${JSON.stringify(name)} in the open dialog`);
}

/** Choose a `<select>` option (by option value or by option-text prefix) through the `change` React hears. */
async function selectOption(page, selector, pick) {
  return page.eval((selector, pick) => {
    const test = (option) => ("value" in pick ? option.value === pick.value : option.textContent.startsWith(pick.prefix));
    const select = [...document.querySelectorAll(selector)].find((el) => [...el.options].some(test));
    const option = select && [...select.options].find(test);
    if (!option) return false;
    option.selected = true;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return select.value === option.value;
  }, selector, pick);
}

/**
 * G: pair the page with the loopback Gate of `localCloud` (test/fixtures/cloud-local.ts) for **act**,
 * the same steps as test/ui/cloud-firefox.mjs:23–45 — "Connect" → radio "Cloud Gate" → endpoint →
 * owner token → "Load hosts to pair" → the "Perf" room → Pairing access `act` → "Pair device" →
 * "Adapter ready. Refreshing host state." → "Close". The owner token goes into the dialog's password
 * field and nowhere else; nothing is saved in the browser.
 */
async function pairGate(page, cloud) {
  await page.textClick("Connect");
  await page.textClick("Cloud Gate", '[role="radio"]');
  await fillLabeled(page, "Cloud Gate", cloud.endpoint);
  let filled;
  cloud.loadOwner({ start(token) { filled = fillLabeled(page, "Gate account token", token); } });
  await filled;
  await page.textClick("Load hosts to pair");
  await page.until(() => [...document.querySelectorAll("dialog[open] option")].some((o) => o.textContent.includes("Perf")), "owner roster", 15000);
  if (!(await selectOption(page, 'dialog[open] select[data-testid="s6-pair-room"]', { prefix: "Perf" }))) throw new Error("the Perf room is not selectable");
  // The room select resets the scope to read, so act is chosen after it.
  if (!(await selectOption(page, "dialog[open] select", { value: "act" }))) throw new Error("Pairing access `act` is not selectable (room offline?)");
  await page.textClick("Pair device");
  await page.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready. Refreshing host state."), "adapter hello", 20000);
  await page.textClick("Close", "dialog[open] button");
}

/** The app menu opens asynchronously; retry so a slow frame cannot fail a round. */
async function menu(page, trigger, label) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.textClick(trigger);
      await page.until((label) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.textContent.trim() === label), "menu open", 2000, label);
      await page.textClick(label, '[role="menuitem"]');
      return;
    } catch (error) { lastError = error; await delay(300); }
  }
  throw lastError;
}

/** One round against a page: open, prepare the terminal, run the chosen phases, close. */
async function measureRound(browser, target, run, tui, hcEnv, phases) {
  const record = { round: target.round };
  let page;
  try {
    page = await browser.page(target.url, { width: 1440, height: 900 });
    if (target.pair) attachCounter.scanBegin(); // G: the pane's first prompt rides the attach stream too
    if (target.pair) await pairGate(page, target.cloud); // G: the Gate loopback comes first, the pane is the paired host's
    await page.until(() => !!document.querySelector(".xterm-rows")?.textContent, "terminal", 20000);
    const term = new PageTerm(page);
    await term.install();
    let paneId = null;
    let scrollWatch = null;
    if (target.create === "hc") {
      attachCounter.scanBegin(); // the ?2004h evidence rides the terminal's first prompt bytes
      // A real hc terminal from the UI, exactly like the real-browser test does. The one New… dialog
      // (src/components/NewTerminalDialog.tsx): `data-testid="hv-new-dialog"` on the <dialog> (:253),
      // the kinds are radios of the Segmented `hv-new-kind"` (:272, "Terminal" = create.kind.terminal),
      // the name field is the TextField labelled "Label" (:340) and the primary button reads "Create
      // Terminal" (:264, create.submit "Create {kind}"). After `terminal.run` the app selects
      // `hc:<address>` itself (src/lib/client/session.ts:961–983).
      const name = `perf-h-${Date.now()}`;
      await menu(page, "Herdview menu", "New terminal or workspace…");
      await page.until(() => !!document.querySelector('dialog[open][data-testid="hv-new-dialog"]'), "New… dialog", 5000);
      await page.textClick("Terminal", 'dialog[open] [data-testid="hv-new-kind"] [role="radio"]');
      await page.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.trim() === "Terminal", "Terminal kind picked", 3000);
      await fillLabeled(page, "Label", name);
      await page.textClick("Create Terminal", "dialog[open] button");
      // Readiness, bound to this terminal by its name: the pane header's breadcrumb names the new hc
      // terminal (src/components/TerminalPane.tsx:202–207 `crumbs`, drawn by `.hv-pane-header`'s
      // <Breadcrumb> :333–335) and its own xterm has drawn the shell's first bytes — they only arrive
      // through the attach stream (XtermView.tsx:118–130 mounts on a ready session), so the terminal
      // on screen under that name is the live one.
      await page.until((label) => {
        const pane = [...document.querySelectorAll(".hv-pane")].find((el) => el.querySelector(".hv-pane-header")?.textContent.includes(label));
        return !!pane && !!pane.querySelector(".xterm-rows")?.textContent;
      }, "hc terminal ready", 15000, name);
      record.terminal = { name, address: null, closed: null };
      for (let i = 0; i < 10 && record.terminal.address == null; i++) {
        record.terminal.address = hcAddressByName(hcEnv, name);
        if (record.terminal.address == null) await delay(300);
      }
    } else if (target.pane === "focused") {
      // The workbench opens the focused fixture pane. The v1 brief's "pane containing tui" does not
      // exist in this fixture (every pane is a bash shell), so the focused pane is used and recorded.
      const snap = await tui.request("session.snapshot", {}).then((v) => v.snapshot ?? v);
      const focusedTab = snap.tabs.find((t) => t.focused) ?? snap.tabs[0];
      const pane = snap.panes.find((p) => p.focused) ?? snap.panes.find((p) => p.tab_id === focusedTab?.tab_id);
      if (!pane) throw new Error("no pane in fixture snapshot");
      paneId = pane.pane_id;
      record.paneId = paneId;
      record.paneTail = (await readPanePlain(tui, paneId)).split("\n").map((l) => l.trimEnd()).filter(Boolean).slice(-2);
      scrollWatch = startScrollWatch(tui, paneId);
    }
    await term.waitQuiet(300, 20000); // let earlier output (or a leftover yes) drain first
    // O12: the pref is the only switch. Set it, reload so the pane mounts with it (the same path the
    // Settings switch takes), then put the measurement library back on the fresh page before arming.
    if (run.meta.localEcho) {
      // The pref is read on every keystroke (the Settings switch is meant to land on an open pane),
      // so the value and a pref notification are all it takes — no reload, and G keeps its pairing.
      await page.eval(() => {
        localStorage.setItem("herdview.pref.s2.localEcho", "true");
        window.dispatchEvent(new StorageEvent("storage", { key: "herdview.pref.s2.localEcho" }));
      });
      await term.waitQuiet(300, 20000);
    }
    await page.eval(() => { window.__hv.arm(); }); // follow the terminal actually on screen (H switched panes above)
    if (run.meta.localEcho) {
      record.localEcho = { enabled: await page.eval(() => !!window.__hvEcho) };
    }
    if (phases.has("echo")) record.keyEcho = await keyEcho(page, term, run.meta.samples, tui, paneId, scrollWatch?.feed);
    if (run.meta.localEcho) {
      record.ghost = await page.eval(() => window.__hv.echoState());
    }
    if (phases.has("throughput")) record.throughput = await throughput(page, term, tui, paneId);
    if (phases.has("burst")) {
      record.burst = [];
      for (let i = 1; i <= burstsInRound(target.round); i++) {
        const previous = record.burst.at(-1);
        // A burst after which the stream stayed ended makes every later one meaningless in this round
        // (nothing typed reaches the PTY); a rate-limit close is different: the app reconnects by itself.
        if (previous?.streamEnded) { record.burst.push({ i, length: BURST_LEN, skipped: `không gửi: stream đã kết thúc ở lượt ${previous.i} (${previous.streamEnded})` }); continue; }
        record.burst.push(await burstMeasure(page, term, tui, paneId, i));
      }
    }
    if (phases.has("cpu")) record.cpu = await cpuWindow(page, term, target.serverPids, tui, paneId);
    if (phases.has("sparse")) record.sparse = await sparseCadence(page, term);
    if (phases.has("paste")) {
      record.paste = [];
      for (let i = 1; i <= PASTE_PER_ROUND; i++) {
        const previous = record.paste.at(-1);
        // A paste after which the stream stayed ended makes every later one meaningless in this round.
        if (previous?.streamEnded) { record.paste.push({ i, skipped: `không gửi: stream đã kết thúc ở lượt ${previous.i} (${previous.streamEnded})` }); continue; }
        record.paste.push(await pasteMeasure(page, term, i));
      }
    }
    if (target.create === "hc" || target.pair) record.bracketedPaste = attachCounter.scanEnd();
    if (scrollWatch?.feed.lost) record.scrollWatchLost = scrollWatch.feed.lost;
    scrollWatch?.stop();
    record.pageErrors = page.err().slice(0, 5);
    await term.waitQuiet(300, 20000); // never leave a running `yes | head` behind on a page close
    if (target.create === "hc" && record.terminal?.address) {
      // Close exactly the terminal this round created (hc kill = the app's terminal.kill RPC),
      // then remove its finished record; nothing else is ever touched.
      const address = record.terminal.address;
      const killed = hcCli(hcEnv, ["kill", address, "--json"]);
      const removed = hcCli(hcEnv, ["rm", address, "--json"]);
      record.terminal.closed = killed.status === 0 && removed.status === 0;
      record.terminal.stillListed = hcAddressByName(hcEnv, record.terminal.name) != null;
    } else if (target.create === "hc") {
      record.terminal.closed = "not-created (no address found; nothing closed)";
    }
  } catch (error) {
    record.skipped = String(error.message ?? error);
  } finally {
    if (attachCounter.scan2004) attachCounter.scanEnd(); // an aborted round never leaks the scan
    try { await page?.close(); } catch { /* page already gone */ }
  }
  return record;
}

/** Public pages share the local measurements but have no local server pid to read /proc on. */
async function measurePublicRound(browser, url, label, round, samples, phases, paneLogin) {
  const record = { round, label };
  let page;
  try {
    page = await browser.page(url, { width: 1440, height: 900 });
    if (paneLogin) {
      await page.until(() => !!document.querySelector("#pass"), "operator login form", 15000);
      await fill(page, "#pass", paneLogin);
      await page.eval(() => { document.querySelector('button[type="submit"]').click(); });
    }
    await page.until(() => !!document.querySelector(".xterm-rows")?.textContent, "terminal", 20000);
    const term = new PageTerm(page);
    await term.install();
    await term.waitQuiet(300, 15000);
    if (phases.has("echo")) record.keyEcho = await keyEcho(page, term, samples, null, null, null);
    if (phases.has("throughput")) record.throughput = await throughput(page, term, null, null);
    record.cpu = { skipped: "remote server: /proc not accessible" };
    await term.waitQuiet(300, 15000);
  } catch (error) {
    record.skipped = String(error.message ?? error);
  } finally {
    try { await page?.close(); } catch { /* page already gone */ }
  }
  return record;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [buildArg, fixtureArg] = args.positional;
  if (args.help || !buildArg || !fixtureArg) {
    console.log("usage: node test/perf/terminal-perf.mjs <build-dir> <fixture-dir> [--out <dir>] [--only t,h,v,g] [--samples N] [--phases echo,throughput,cpu,burst,sparse,paste] [--public] [--relay-ms <x>] [--rtt-profile <file.json>]");
    process.exit(args.help ? 0 : 1);
  }
  const build = resolve(buildArg);
  const fixture = resolve(fixtureArg);
  const tuiSocketPath = join(fixture, "config/herdr/sessions/hv-e2e/herdr.sock");
  const hcSocketPath = join(fixture, "hc.sock");
  for (const path of [join(build, "index.html"), tuiSocketPath, hcSocketPath]) {
    if (!statSync(path, { throwIfNoEntry: false })) throw new Error(`missing ${path}`);
  }
  const outDir = args.out ?? await mkdtemp("/tmp/hv-perf.");
  if (args.out) mkdirSync(args.out, { recursive: true });
  const hcEnv = {
    PATH: process.env.PATH, HOME: join(fixture, "home"), XDG_CONFIG_HOME: join(fixture, "config"), XDG_DATA_HOME: join(fixture, "data"),
    XDG_STATE_HOME: join(fixture, "state"), XDG_RUNTIME_DIR: join(fixture, "run"), HC_SOCKET: hcSocketPath, HC_SESSION: "herdview-fixture",
  };
  const run = { meta: { started: new Date().toISOString(), argv: process.argv.slice(2), build, fixture, samples: args.samples, rounds: ROUNDS, phases: [...args.phases], burst: { length: BURST_LEN, perTarget: BURST_TOTAL, perRound: Array.from({ length: ROUNDS }, (_, i) => burstsInRound(i + 1)) }, paste: { lines: PASTE_LINES, lineChars: PASTE_LINE, perRound: PASTE_PER_ROUND }, sparse: SPARSE, public: args.public, localEcho: args.localEcho, relayMs: args.relayMs, loadavg: { start: readLoadavg() } }, setup: {}, targets: {} };
  if (args.rttProfile) {
    // gate-rtt.mjs output (30 GET /healthz to the real Gate through Cloudflare) lands in raw.json.
    try { run.profile = { rtt: JSON.parse(readFileSync(args.rttProfile, "utf8")) }; }
    catch (error) { run.profile = { rtt: { skipped: `--rtt-profile ${args.rttProfile}: ${String(error.message ?? error)}` } }; }
  }
  let browser, bridge, hcSpawned, cloud, relay;

  try {
    // ttyd pid from `ss -ltnp` — only visible when the listener belongs to this user.
    try {
      const ss = execFileSync("ss", ["-ltnp"], { encoding: "utf8", timeout: 10000 }).split("\n").find((line) => line.includes(`:${TTYD_PORT} `));
      const pid = Number(ss?.match(/pid=(\d+)/)?.[1] ?? 0) || null;
      run.setup.ttyd = pid ? { pid } : { pid: null, note: "ss shows no pid for :7681 (root-owned listener); ttyd server CPU not measurable without root" };
    } catch (error) { run.setup.ttyd = { pid: null, note: `ss failed: ${String(error.message ?? error)}` }; }

    // The fixture's herdr server pid, found read-only (never signalled).
    const herdr = findPids((cmd) => cmd.includes("herdr") && cmd.includes("--session hv-e2e") && cmd.includes("server"));
    run.setup.herdr = herdr.length ? { pid: herdr[0].pid, cmd: herdr[0].cmd } : { pid: null, note: "no `herdr --session hv-e2e server` process found" };

    // hc fixture: reuse a running one, else start it and remember the pid for cleanup.
    const running = spawnSync(HC_BIN, ["server", "status", "--json"], { encoding: "utf8", env: hcEnv, timeout: 20000 });
    let status = null;
    try { status = JSON.parse(running.stdout); } catch { /* not running */ }
    if (status?.pid && procAlive(status.pid)) {
      run.setup.hc = { pid: status.pid, mode: "reused-already-running", live: status.live, version: status.version };
    } else {
      const started = spawnSync(HC_BIN, ["server", "start", "--json"], { encoding: "utf8", env: hcEnv, timeout: 30000 });
      let boot = null;
      try { boot = JSON.parse(started.stdout); } catch { /* poll status below */ }
      for (let i = 0; i < 20 && !(boot?.pid && procAlive(boot.pid)); i++) {
        await delay(500);
        const again = spawnSync(HC_BIN, ["server", "status", "--json"], { encoding: "utf8", env: hcEnv, timeout: 20000 });
        try { boot = JSON.parse(again.stdout); } catch { /* keep polling */ }
      }
      hcSpawned = boot?.pid && procAlive(boot.pid) ? boot.pid : null;
      run.setup.hc = hcSpawned
        ? { pid: hcSpawned, mode: "spawned-by-harness", live: boot.live, version: boot.version }
        : { pid: null, mode: "start-failed", stderr: String(started.stderr ?? "").slice(0, 300) };
    }

    // Live hc terminals before anything runs — the close-what-I-created check compares against this.
    run.setup.hcInventory = { before: (hcLiveTerminals(hcEnv) ?? []).map((t) => t.address) };

    if (args.only.has("h") || args.only.has("v")) {
      const core = buildCore({ hcSocketPath, tuiSocketPath });
      bridge = createBridge({ core, dist: build, vendor: build, scope: "act", token: null, loopback: true });
      bridge.server.listen(0, "127.0.0.1");
      await once(bridge.server, "listening");
      run.setup.bridge = { port: bridge.server.address().port, pid: process.pid };
      bridge.server.on("connection", () => { deviceSockets.push({ at: Date.now() }); }); // a device socket reaching the bridge
    }
    const tui = new NdjsonClient(tuiSocketPath);
    browser = await firefox();
    run.meta.firefox = browser.ver;

    const targets = [];
    if (args.only.has("t")) targets.push({ key: "t", label: "T · ttyd local", round: 0, url: `http://127.0.0.1:${TTYD_PORT}/`, serverPids: { ttyd: run.setup.ttyd.pid } });
    if (args.only.has("h")) targets.push({ key: "h", label: "H · Herdview hc attach local", round: 0, url: `http://127.0.0.1:${bridge.server.address().port}/`, serverPids: { hc: run.setup.hc.pid, bridge: process.pid }, create: "hc" });
    if (args.only.has("v")) targets.push({ key: "v", label: "V · Herdview pane TUI mirror local", round: 0, url: `http://127.0.0.1:${bridge.server.address().port}/`, serverPids: { herdr: run.setup.herdr.pid, bridge: process.pid }, pane: "focused" });
    // G: the same pane, but the browser reaches it through a loopback Cloud Gate — the fixture of
    // test/ui/cloud-firefox.mjs (test/fixtures/cloud-local.ts): the real gateway and agent in this
    // process, `startHost(true, core, "Perf")` with a core on the fixture's herdr/hc sockets, so
    // device frames go straight into `core.handle`. The page is the gateway's own copy of the build.
    // Nothing here knows the public Gate's address; the host is paired for **act** in pairGate().
    if (args.only.has("g")) targets.push({ key: "g", label: "G · Herdview pane qua Gate loopback (localCloud → herdr pane)", round: 0, url: "", serverPids: { herdr: run.setup.herdr.pid, gate: process.pid }, pane: "focused", pair: true });
    for (const target of targets) {
      run.targets[target.key] = { label: target.label, url: target.url, rounds: [], loadavg: readLoadavg() };
      run.meta.loadavg[target.key] = run.targets[target.key].loadavg; // the machine's load right before this target
      if (target.pair) {
        const { localCloud } = await import("../fixtures/cloud-local.ts");
        cloud = await localCloud(build);
        // O8-3e: with --relay-ms the page (and its device WebSocket) reaches the Gate through
        // rtt-relay.mjs instead — every direction holds its chunks X ms, so one round trip costs
        // ≈ 2X; the only added "network" possible without root (no tc/netem). The agent leg
        // (host → gate) stays loopback: the §4 budget models the browser↔Gate leg of a keystroke.
        let gateBase = cloud.base;
        let gateEndpoint = cloud.endpoint;
        if (args.relayMs != null) {
          const { startRelay } = await import("./rtt-relay.mjs");
          relay = await startRelay({ targetPort: Number(new URL(cloud.base).port), holdMs: args.relayMs });
          gateBase = `http://127.0.0.1:${relay.port}`;
          gateEndpoint = `ws://127.0.0.1:${relay.port}/v1/device/ws`;
          run.targets[target.key].relay = { listen: `${relay.host}:${relay.port}`, target: cloud.base, holdMs: args.relayMs, note: "mỗi hướng giữ chunk X ms → một vòng ≈ 2X ms; HTTP + upgrade WS của trang đều qua relay; chân host→gate vẫn loopback" };
        }
        target.url = run.targets.g.url = gateBase + "/?offline";
        // A shallow copy keeps every method (loadOwner, startHost…) while the page sees the relay URL.
        target.cloud = relay ? { ...cloud, base: gateBase, endpoint: gateEndpoint } : cloud;
        const gateCore = buildCore({ hcSocketPath, tuiSocketPath });
        await cloud.startHost(true, gateCore, "Perf");
        run.setup.gate = { room: "Perf", scope: "act", gateway: cloud.base, endpoint: cloud.endpoint, core: "buildCore({hcSocketPath, tuiSocketPath}) of the fixture", pid: process.pid, ...(relay ? { relay: run.targets[target.key].relay } : {}) };
      }
      try {
        for (let round = 1; round <= ROUNDS; round++) {
          target.round = round;
          run.targets[target.key].rounds.push(await measureRound(browser, target, run, tui, hcEnv, args.phases));
        }
      } finally {
        // The relay and the Gate fixture close right after their target: relay first, then hosts,
        // gateway, synthetic backend, env. The relay's direction stats are the evidence for how
        // many WS message crossings one keystroke actually costs.
        if (relay) {
          run.targets[target.key].relay = { ...run.targets[target.key].relay, stats: { connections: relay.stats.connections, closed: relay.stats.closed, errors: relay.stats.errors, c2s: relay.stats.directions.c2s, s2c: relay.stats.directions.s2c } };
          await relay.close().catch((error) => { run.setup.gate.relayCloseError = String(error.message ?? error); });
          relay = null;
        }
        if (cloud) { await cloud.close().catch((error) => { run.setup.gate.closeError = String(error.message ?? error); }); cloud = null; }
      }
    }

    if (args.public) {
      // T public only when the page is not behind Cloudflare Access; H/V public through the
      // operator endpoint with the password from HERDVIEW_PERF_PASSWORD_FILE (never logged).
      const head = httpHead("https://terminal.phuongnb.io.vn/");
      const blocked = head.status === 0 || (/^HTTP\/[\d.]+ 3\d\d/m.test(head.headers) && /cloudflareaccess|cf-access/i.test(head.headers));
      run.targets["t-public"] = { label: "T · ttyd public", url: "https://terminal.phuongnb.io.vn/", rounds: [] };
      if (blocked) run.targets["t-public"].rounds.push({ skipped: `Cloudflare Access in front of the public ttyd (HTTP ${head.status || "no answer"}); no login attempted` });
      else for (let round = 1; round <= ROUNDS; round++) run.targets["t-public"].rounds.push(await measurePublicRound(browser, "https://terminal.phuongnb.io.vn/", "T · ttyd public", round, args.samples, args.phases, null));

      const passwordFile = process.env.HERDVIEW_PERF_PASSWORD_FILE;
      const headHv = httpHead("https://herdview.phuongnb.io.vn/");
      const publicSkip = (reason) => { run.targets["h-public"] = { label: "H/V · herdview public (operator)", url: "https://herdview.phuongnb.io.vn/", rounds: [{ skipped: reason }] }; };
      if (!passwordFile) publicSkip("HERDVIEW_PERF_PASSWORD_FILE not set; public H/V skipped");
      else if (headHv.status !== 200) publicSkip(`public herdview answered HTTP ${headHv.status || "no answer"}`);
      else {
        const password = (await readFile(passwordFile, "utf8")).trim();
        run.targets["h-public"] = { label: "H/V · herdview public (operator)", url: "https://herdview.phuongnb.io.vn/", rounds: [] };
        for (let round = 1; round <= ROUNDS; round++) run.targets["h-public"].rounds.push(await measurePublicRound(browser, "https://herdview.phuongnb.io.vn/", "H/V · herdview public (operator)", round, args.samples, args.phases, password));
      }
    }

    // The close-what-I-created check: the live set must be exactly what it was before the run.
    run.setup.hcInventory.after = (hcLiveTerminals(hcEnv) ?? []).map((t) => t.address);
    run.setup.hcInventory.leftovers = run.setup.hcInventory.after.filter((a) => !run.setup.hcInventory.before.includes(a));
    run.setup.hcInventory.equal = run.setup.hcInventory.leftovers.length === 0;
  } finally {
    try { await browser?.close(); } catch { /* best effort */ }
    try { await relay?.close(); } catch { /* best effort: the per-target finally already closed it */ }
    try { bridge?.close(); } catch { /* best effort */ }
    try { await cloud?.close(); } catch { /* best effort: the per-target finally already closed it */ }
    if (hcSpawned && procAlive(hcSpawned)) {
      // Stop exactly the hc pid this harness started — never any other process.
      try { process.kill(hcSpawned, "SIGTERM"); } catch { /* already gone */ }
      for (let i = 0; i < 25 && procAlive(hcSpawned); i++) await delay(200);
      if (procAlive(hcSpawned)) { try { process.kill(hcSpawned, "SIGKILL"); } catch { /* already gone */ } }
      run.setup.hc.stopped = !procAlive(hcSpawned);
    }
    run.meta.finished = new Date().toISOString();
    run.meta.durationMs = Date.now() - Date.parse(run.meta.started);
    // Honest exit: a requested target with no round that measured anything is reported, never a silent 0.
    run.meta.noNumbers = [...args.only].filter((key) => !(run.targets[key]?.rounds ?? []).some((r) => !r.skipped));
    await writeFile(join(outDir, "raw.json"), JSON.stringify(run, null, 1) + "\n");
    await writeFile(join(outDir, "summary.md"), summary(run));
    writeFileSync("/tmp/hv-perf-last-path", outDir + "\n");
  }
  console.log(summary(run));
  console.log(`raw: ${join(outDir, "raw.json")}`);
  console.log(`summary: ${join(outDir, "summary.md")}`);
  if (run.meta.noNumbers.length) process.exitCode = 2;
}

/** The summary table: Đối tượng | p50 | p95 | max | sentinel | burst đúng/lượt | burst ms | CPU server % | longtask ms | số mẫu (+ stages, bytes, trước/sau). */
function summary(run) {
  const lines = [`# Herdview terminal perf v2 — ${run.meta.started}`, ""];
  if (run.meta.loadavg) lines.push(`loadavg (/proc/loadavg): ${run.meta.loadavg.start ?? "?"} khi bắt đầu${Object.entries(run.meta.loadavg).filter(([key]) => key !== "start").map(([key, value]) => `, trước ${key}: ${value ?? "?"}`).join("")}.`, "");
  const cells = (parts) => `| ${parts.join(" | ")} |`;
  /** Server CPU as "name pct, name pct" averaged over the rounds that measured it. */
  const cpuText = (rounds) => Object.keys(rounds[0]?.cpu?.cpu ?? {})
    .map((name) => {
      const values = rounds.map((r) => r.cpu?.cpu?.[name]?.pctCore).filter((x) => x != null);
      return values.length ? `${name} ${Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10}` : `${name} skipped`;
    })
    .join(", ");
  const length = run.meta.burst?.length ?? 0;
  /** Burst cells: "đúng/lượt gửi" (DOM) with the char total when every sent burst was exact, and first→last ms p50/p95 (nearest-rank). */
  const burstOf = (rounds) => {
    const bursts = rounds.flatMap((r) => r.burst ?? []);
    if (!bursts.length) return null;
    const sent = bursts.filter((b) => !b.skipped); // bursts actually dispatched
    const measured = sent.filter((b) => b.burstMs != null);
    return {
      bursts, sent, skipped: bursts.length - sent.length,
      correct: sent.filter((b) => b.correct === true).length,
      readCorrect: sent.filter((b) => b.readCorrect === true).length,
      ms: stats(measured.map((b) => b.burstMs)),
      read: stats(measured.map((b) => b.readMs)),
      cleaned: sent.filter((b) => b.cleaned === true).length,
      ended: sent.filter((b) => b.streamEnded),
      cut: sent.filter((b) => b.socketCloses?.length), // the device socket was closed during the burst
      rateLimited: sent.filter((b) => b.rateLimited === true),
      closeMs: stats(sent.flatMap((b) => (b.socketCloses ?? []).filter((c) => c.code === 1008).map((c) => c.msAfterFirstChar))),
      reconnect: stats(sent.map((b) => b.reconnectMs)),
      prefix: stats(sent.filter((b) => b.correct !== true).map((b) => b.commonPrefix)),
    };
  };
  lines.push(cells(["Đối tượng", "p50 phím→echo (t2−t0)", "p95", "max", "sentinel seq (ms)", `burst ${length} ký tự đúng/lượt`, "burst ms đầu→cuối p50/p95 (n)", "CPU server %", "longtask ms", "số mẫu"]));
  lines.push(cells(["---", "---", "---", "---", "---", "---", "---", "---", "---", "---"]));
  if (run.profile?.rtt && !run.profile.rtt.skipped) {
    const r = run.profile.rtt;
    lines.push(`RTT thật tới Gate (gate-rtt.mjs, GET /healthz qua Cloudflare, n=${r.gateRtt?.n ?? "?"}): connect p50 ${r.connect?.p50 ?? "—"} / p95 ${r.connect?.p95 ?? "—"} ms · TLS p50 ${r.tls?.p50 ?? "—"} / p95 ${r.tls?.p95 ?? "—"} ms · gateRtt (request → byte đầu) p50 ${r.gateRtt?.p50 ?? "—"} / p95 ${r.gateRtt?.p95 ?? "—"} ms · HTTP ${r.httpCodes?.join(",") ?? "—"}.`, "");
  }
  const stageLines = [];
  for (const key of ["t", "h", "v", "g", "t-public", "h-public"]) {
    const target = run.targets[key];
    if (!target) continue;
    const rounds = (target.rounds ?? []).filter((r) => !r.skipped);
    if (!rounds.length) { lines.push(cells([target.label, "—", "—", "—", "—", "—", "—", "—", "—", "0"])); continue; }
    const echo = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.echoMs)));
    const seq = median(rounds.map((r) => r.throughput?.sentinelMs));
    const cpu = cpuText(rounds);
    const longtask = median(rounds.map((r) => r.cpu?.longtaskMs));
    const burst = burstOf(rounds);
    const burstCell = burst
      ? `${burst.correct}/${burst.sent.length}${burst.correct === burst.sent.length && burst.sent.length > 0 && burst.sent.every((b) => b.correct && b.length === length) ? ` (${length}/${length})` : ""}${burst.skipped ? ` · ${burst.skipped} bỏ qua` : ""}`
      : "—";
    const burstMs = burst?.ms ? msText(burst.ms) : "—";
    lines.push(cells([target.label, echo && echo.n >= 5 ? `${echo.p50}` : "—", echo && echo.n >= 20 ? `${echo.p95}` : "—", echo ? `${echo.max}` : "—", seq ?? "—", burstCell, burstMs, cpu || (rounds[0]?.cpu?.skipped ?? "—"), longtask ?? "—", echo?.n ?? 0]));

    // Stage medians per target.
    const frames = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.frameMs)));
    const reads = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.readMs)));
    const scrolls = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.scrollMs)));
    const stage = (name, values) => { const m = median(values); return m == null ? null : `· ${name} p50 ${m} ms`; };
    const parts = [
      stage("t3−t2 (khung sau t2)", rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.frameMs))),
      stage("t_read−t0", rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.readMs))),
      stage("t2−t_read", rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.lagMs))),
    ].filter(Boolean);
    if (scrolls) parts.push(`· t_scroll−t0 p50 ${scrolls.p50} ms (${scrolls.n} mẫu có pane.scroll_changed)`);
    if (median(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.lagMs))) != null) parts.push("(mốc (a) lấy mẫu bằng poll 20 ms nên t2−t_read có thể âm)");
    // O12: how many characters the ghost put on screen, and how the real frames settled them.
    const ghosts = rounds.map((r) => r.ghost).filter(Boolean);
    if (ghosts.length) {
      const drawn = ghosts.reduce((n, g) => n + (g.drawn ?? 0), 0);
      const wrong = ghosts.reduce((n, g) => n + (g.wrong ?? 0), 0);
      const correct = ghosts.reduce((n, g) => n + (g.correct ?? 0), 0);
      // H has no ghost (it is the live attach stream), so its latency list is empty.
      const ghostLatency = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((x) => x.ghostMs))) ?? { p50: null, p95: null, n: 0 };
      parts.push(`echo cục bộ BẬT · (a) ghost p50 ${ghostLatency.p50 ?? "—"} / p95 ${ghostLatency.p95 ?? "—"} ms (n ${ghostLatency.n}) · ghostDrawn ${drawn} · ghostWrong ${wrong} (${drawn ? (100 * wrong / drawn).toFixed(1) : "0"} %) · ghostCorrect ${correct}`);
    }
    if (!parts.length) parts.push("—");
    stageLines.push(`\n${target.label} — chặng: ${parts.join(" ")}${frames && frames.n >= 20 ? ` (p95 t3−t2 ${frames.p95})` : ""}.`);

    // Sentinel + bytes detail.
    const tp = rounds.filter((r) => r.throughput);
    if (tp.length) {
      const detail = [`sentinel ${median(tp.map((r) => r.throughput.sentinelMs))} ms (median)`];
      const read = median(tp.map((r) => r.throughput.sentinelReadMs));
      if (read != null) detail.push(`pane.read ${read} ms`);
      detail.push(`yên tĩnh 300 ms ${median(tp.map((r) => r.throughput.settleMs))} ms`);
      const bps = median(tp.map((r) => r.throughput.bytesPerSec));
      if (bps != null) detail.push(`${bps} B/s (content ${tp[0].throughput.contentBytes} B)`);
      const data = median(tp.map((r) => r.throughput.dataBytes));
      if (data != null) detail.push(`đo được ${data} B attach · ${median(tp.map((r) => r.throughput.wireBytes))} B wire · ${median(tp.map((r) => r.throughput.frames))} frame`);
      const back = median(tp.map((r) => r.throughput.scrollbackRows));
      detail.push(`${median(tp.map((r) => r.throughput.domRows))} hàng DOM${back != null ? ` · ~${back} hàng scrollback` : ""}`);
      stageLines.push(`\n${target.label} — seq 20000: ${detail.join(" · ")}.`);
    }
    // Burst detail: order first (đúng/lượt gửi, on screen and in pane.read), then the time and cleanup.
    if (burst) {
      const detail = [`đúng ${burst.correct}/${burst.sent.length} lượt gửi trên màn`];
      if (burst.sent.some((b) => "readCorrect" in b)) detail.push(`${burst.readCorrect}/${burst.sent.length} trong pane.read`);
      if (burst.ms) detail.push(`đầu→cuối ${msText(burst.ms)}`);
      if (burst.read) detail.push(`pane.read đầu→cuối ${msText(burst.read)}`);
      if (burst.skipped) detail.push(`${burst.skipped} lượt không gửi (stream đã đứt ở lượt trước)`);
      if (burst.cut.length) {
        detail.push(`${burst.cut.length}/${burst.sent.length} lượt bị ngắt kết nối giữa chừng${burst.rateLimited.length ? ` — bridge đóng socket thiết bị 1008 "rate" (t+${burst.closeMs?.p50} ms p50 sau ký tự đầu; ngân sách frame RATE_BURST ${RATE_BURST}, ${RATE_MSG_PER_S}/s — server/bridge.ts:254,285, src/protocol/envelope.ts:21–22; app tự nối lại sau ~${burst.reconnect?.p50} ms p50)` : ""}`);
        if (burst.prefix) detail.push(`chỉ ${burst.prefix.p50}–${burst.prefix.max}/${length} ký tự đầu hiện ra, phần sau không tới`);
      }
      if (burst.ended.length) detail.push(`${burst.ended.length} lượt kết thúc stream: ${JSON.stringify([...new Set(burst.ended.map((b) => b.streamEnded))]).slice(0, 160)}`);
      detail.push(`dọn xong ${burst.cleaned}/${burst.sent.length}`);
      stageLines.push(`\n${target.label} — burst ${length} ký tự (chữ+số, không Enter, một task trong trang): ${detail.join(" · ")}.`);
    }
    // O8-3e §4 budget for G through the relay: p95 phím→echo ≤ RTT p95 (2X) + 80 ms; 600/600 × 10 lượt.
    if (key === "g" && run.targets.g.relay) {
      const x = run.targets.g.relay.holdMs;
      const budget = 2 * x + 80;
      const echoP95 = echo && echo.n >= 20 ? echo.p95 : null;
      const ok = echoP95 != null && echoP95 <= budget;
      stageLines.push(`\n${target.label} — ngân sách §4 "Phím qua Gate" (relay X=${x} ms → RTT một vòng ≈ 2X=${2 * x} ms; loopback ngoài relay ≈ 0): p95 phím→echo ${echoP95 ?? "—"} ms ≤ 2X+80 = ${budget} ms → ${echoP95 == null ? "chưa có số" : ok ? "ĐẠT" : `LỆCH +${Math.round((echoP95 - budget) * 10) / 10} ms`}; burst: ${burst ? `${burst.correct}/${burst.sent.length} lượt đúng${burst.sent.length === BURST_TOTAL && burst.correct === burst.sent.length ? ` (${length}/${length} × ${BURST_TOTAL} lượt — ĐẠT)` : " — chưa đạt 600/600 × 10"}` : "—"}${burst?.cut?.length ? ` · ${burst.cut.length} lượt bị đóng socket thiết bị (xem raw.json: socketCloses/rateLimited/reconnectMs)` : ""}.`);
    }
    // Sparse cadence (O8-3e): per-rhythm p50/p95, the after-silence key listed, against the dense echo phase.
    const sparse = rounds.flatMap((r) => r.sparse ?? []);
    if (sparse.length) {
      const groups = [...new Set(sparse.map((s) => s.group))];
      const parts = [];
      for (const group of groups) {
        const inGroup = sparse.filter((s) => s.group === group);
        const values = inGroup.map((s) => s.echoMs);
        // The reporting gates live in msText: p50 only when n ≥ 5, p95 only when n ≥ 20.
        parts.push(`nhịp ${group}: ${msText(stats(values))}`);
      }
      stageLines.push(`\n${target.label} — nhịp thưa (mỗi phím một mẫu t2−t0 như pha echo, Backspace dọn sau mỗi phím): ${parts.join(" · ")} · so pha echo dày: ${msText(echo)}.`);
    }
    // Paste (O8-3e): exact + no-duplicate + ms + cleanup + whether ?2004h ever reached the page.
    const pastes = rounds.flatMap((r) => r.paste ?? []);
    if (pastes.length) {
      const sentP = pastes.filter((p) => !p.skipped);
      const ms = stats(sentP.map((p) => p.pasteMs));
      const correct = sentP.filter((p) => p.correct === true).length;
      const dup = sentP.filter((p) => p.duplicated === true).length;
      const cleaned = sentP.filter((p) => p.cleaned === true).length;
      const bracketed = rounds.map((r) => r.bracketedPaste?.saw2004h);
      const bracket = bracketed.some(Boolean) ? "có (\\x1b[?2004h trong byte tới trang)" : bracketed.some((x) => x === false) ? "không thấy" : "—";
      stageLines.push(`\n${target.label} — paste ${(run.meta.paste?.lines ?? PASTE_LINES) * (run.meta.paste?.lineChars ?? PASTE_LINE)} ký tự / ${(run.meta.paste?.lines ?? PASTE_LINES)} dòng, không Enter, một ClipboardEvent vào textarea xterm: đúng ${correct}/${sentP.length} lượt${dup ? ` · ${dup} lượt LẶP` : ""}${ms ? ` · ms phát sự kiện → cả chuỗi hiện ${msText(ms)}` : ""} · dọn xong ${cleaned}/${sentP.length} (một Ctrl+U) · bracketed paste: ${bracket}.`);
    }
  }
  lines.push(...stageLines);

  // Trước/sau against the v1 baseline (same definitions: echo p50/p95, quiet-300 settle, CPU).
  lines.push("", "## Trước/sau (v1 → v2)", "");
  lines.push(cells(["Đối tượng", "p50 trước→sau", "p95 trước→sau", "yên tĩnh trước→sau (ms)", "CPU trước→sau"]));
  lines.push(cells(["---", "---", "---", "---", "---"]));
  for (const key of ["t", "h", "v"]) {
    const target = run.targets[key];
    const before = BASELINE_V1[key];
    if (!target) continue;
    const rounds = (target.rounds ?? []).filter((r) => !r.skipped);
    if (!rounds.length) { lines.push(cells([target.label, "—", "—", "—", "—"])); continue; }
    const echo = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.echoMs)));
    const settle = median(rounds.map((r) => r.throughput?.settleMs));
    const cpu = cpuText(rounds) || "—";
    const reads = stats(rounds.flatMap((r) => (r.keyEcho ?? []).map((s) => s.readMs)));
    lines.push(cells([
      target.label,
      `${before.p50} → ${echo ? echo.p50 : "—"}${key === "v" && reads ? ` (pane.read ${before.readP50} → ${reads.p50})` : ""}`,
      `${before.p95} → ${echo && echo.n >= 20 ? echo.p95 : "—"}`,
      `${before.settle} → ${settle ?? "—"}`,
      `${before.cpu} → ${cpu}`,
    ]));
  }
  lines.push("", `- Trước: ${BASELINE_V1.note}; sau: lần chạy này (Pump.push đã flush ngay khi idle — adapter/core.ts, không phải harness đổi).`);

  lines.push("");
  for (const target of Object.values(run.targets)) {
    for (const r of target.rounds ?? []) {
      if (r.skipped) lines.push(`- skipped ${target.label} vòng ${r.round ?? ""}: ${r.skipped}`);
      for (const s of r.keyEcho ?? []) if (s.skipped) lines.push(`- ${target.label} vòng ${r.round} mẫu ${s.i}: ${s.skipped}`);
      if (r.throughput?.sentinelTimeout) lines.push(`- ${target.label} vòng ${r.round}: sentinel không hiện trong 30 s.`);
      if (r.terminal && r.terminal.closed !== true && r.terminal.closed != null) lines.push(`- ${target.label} vòng ${r.round}: hc terminal ${r.terminal.name} chưa đóng được (${r.terminal.closed}).`);
      if (r.scrollWatchLost) lines.push(`- ${target.label} vòng ${r.round}: mất subscription pane.scroll_changed: ${r.scrollWatchLost}`);
      for (const b of r.burst ?? []) {
        if (b.skipped) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: ${b.skipped}`);
        if (b.incomplete) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: ${b.incomplete}.`);
        if (b.socketCloses) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: kết nối thiết bị bị đóng ${JSON.stringify(b.socketCloses)}${b.reconnectMs != null ? ` · nối lại sau ${b.reconnectMs} ms` : " · chưa nối lại trong 8 s"}.`);
        if (b.correct === false) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: SAI THỨ TỰ trên màn (tiền tố chung ${b.commonPrefix}/${b.length}${b.onScreenChars != null ? `, trên màn ${b.onScreenChars} ký tự` : ""}; nhận được ${JSON.stringify((b.got ?? "").slice(0, 80))}…).`);
        if (b.readCorrect === false) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: pane.read khác chuỗi đã gửi (${JSON.stringify((b.readGot ?? "").slice(0, 80))}…)`);
        if (b.readError) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: pane.read lỗi: ${b.readError}`);
        if (b.cleaned === false) lines.push(`- ${target.label} vòng ${r.round} burst ${b.i}: dòng chưa dọn sạch sau Ctrl+U.`);
      }
      for (const s of r.sparse ?? []) if (s.skipped) lines.push(`- ${target.label} vòng ${r.round} sparse (${s.group} #${s.i}): ${s.skipped}`);
      for (const p of r.paste ?? []) {
        if (p.skipped) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: ${p.skipped}`);
        if (p.clipboardOk === false) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: ClipboardEvent dựng không giữ được clipboardData (trình duyệt) — sự kiện rỗng.`);
        if (p.incomplete) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: ${p.incomplete}.`);
        if (p.socketCloses) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: kết nối thiết bị bị đóng ${JSON.stringify(p.socketCloses)}.`);
        if (p.correct === false) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: màn khác chuỗi dán (tiền tố chung ${p.commonPrefix ?? "?"}/${p.chars}${p.onScreenChars != null ? `, trên màn ${p.onScreenChars} ký tự` : ""}; nhận ${JSON.stringify((p.got ?? "").slice(0, 80))}…).`);
        if (p.duplicated) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: LẶP — chuỗi hiện nhiều hơn một lần.`);
        if (p.cleaned === false) lines.push(`- ${target.label} vòng ${r.round} paste ${p.i}: dòng chưa dọn sạch sau Ctrl+U.`);
      }
    }
  }
  // The honest-exit lines: a requested target that measured nothing in any round (exit 2).
  for (const key of run.meta.noNumbers ?? []) {
    const target = run.targets[key];
    lines.push(`- KHÔNG CÓ SỐ (exit 2): ${target?.label ?? key} — cả ${target?.rounds?.length ?? 0} vòng bị bỏ qua; xem các dòng "skipped" ở trên.`);
  }
  if (run.setup.ttyd?.note) lines.push(`- CPU ttyd: ${run.setup.ttyd.note}`);
  if (run.setup.hc) lines.push(`- hc fixture: ${run.setup.hc.mode} (pid ${run.setup.hc.pid}${run.setup.hc.stopped ? ", harness đã dừng" : ""}).`);
  if (run.setup.hcInventory) lines.push(`- hc terminal live trước/sau: ${run.setup.hcInventory.before.length}/${run.setup.hcInventory.after?.length ?? "?"}${run.setup.hcInventory.equal ? " (bằng nhau)" : ` — leftover: ${run.setup.hcInventory.leftovers?.join(", ")}`}.`);
  if (run.setup.herdr?.pid) lines.push(`- herdr fixture pid ${run.setup.herdr.pid} (để nguyên).`);
  if (run.setup.gate) lines.push(`- Gate fixture: loopback ${run.setup.gate.gateway} · phòng "${run.setup.gate.room}" pair scope ${run.setup.gate.scope} · gateway + agent + core trong tiến trình harness (pid ${run.setup.gate.pid})${run.setup.gate.relay ? ` · relay ${run.setup.gate.relay.listen} → ${run.setup.gate.relay.target} (hold ${run.setup.gate.relay.holdMs} ms mỗi hướng, một vòng ≈ 2×${run.setup.gate.relay.holdMs} ms — trang + WS thiết bị qua relay, chân host→gate loopback)` : ""} · đã đóng khi hết đối tượng G${run.setup.gate.closeError ? ` (lỗi đóng: ${run.setup.gate.closeError})` : ""}${run.setup.gate.relayCloseError ? ` (lỗi đóng relay: ${run.setup.gate.relayCloseError})` : ""} — không kết nối tới Gate thật.`);
  lines.push(`- Chạy ${Math.round((run.meta.durationMs ?? 0) / 1000)} s · ${run.meta.samples} mẫu phím→echo/vòng · ${run.meta.rounds} vòng/đối tượng · phases: ${run.meta.phases.join(",")}${run.meta.relayMs != null ? ` · relay: ${run.meta.relayMs} ms/hướng (G)` : ""}.`);
  return lines.join("\n") + "\n";
}

// `node terminal-perf.mjs --resummarize <dir>`: rebuild <dir>/summary.md from its raw.json with the
// current summary rules (no run) — used when the harness's reporting changed after a run.
async function resummarize(dir) {
  const run = JSON.parse(readFileSync(join(dir, "raw.json"), "utf8"));
  const text = summary(run);
  writeFileSync(join(dir, "summary.md"), text);
  console.log(text);
}

// A ceiling so a wedged page can never hang the harness (results already written go to outDir).
const watchdog = setTimeout(() => { console.error("watchdog: harness quá lâu, thoát (kết quả một phần nếu có)"); process.exit(3); }, 600_000);
watchdog.unref();
if (process.argv[2] === "--resummarize" && process.argv[3]) resummarize(process.argv[3]).catch((error) => { console.error(error); process.exit(1); });
else main().catch((error) => { console.error(error); process.exit(1); });
