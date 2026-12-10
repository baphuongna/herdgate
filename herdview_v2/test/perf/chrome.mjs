// Chrome lane over CDP (O8-3f): one private headless Chrome, its page targets as small async helpers.
// Only `node:` modules and the global WebSocket of Node 22 — nothing of the Firefox harness, so a
// measurement here never depends on test/ui/firefox.mjs. Chrome is started with a throw-away profile
// and `--remote-debugging-port=0`; the port is read from `<profile>/DevToolsActivePort`. It is closed
// in `finally` by signalling the pid this module spawned (never pkill/killall), then its profile is
// removed. Nothing here touches another Chrome, a bridge, ttyd or any dist.
//
// `attach()` is the other half (O8-plan A3): reach a Chrome that is already running over the DevTools
// endpoint the operator started it with (`--remote-debugging-port`), read its GL string, and report CPU
// from that browser's own processes. It opens a page of its own and closes that page, never the browser.
//
//   import { chrome, attach, glInfo } from "./chrome.mjs";
//   const browser = await chrome();               // 1440×900, /usr/bin/google-chrome (HV_CHROME_BIN)
//   try {
//     const page = await browser.newPage();
//     await page.navigate("http://127.0.0.1:PORT/");
//     await page.until(() => !!document.querySelector(".xterm-rows"), "terminal", 20000);
//     const heap = await page.heap();             // Runtime.getHeapUsage (call page.gc() first)
//     const processes = await browser.processInfo(); // SystemInfo.getProcessInfo (browser target)
//   } finally { await browser.close(); }
//
//   const running = await attach({ endpoint: "127.0.0.1:9222" }); // the operator's own Chrome
//   const page = await running.newPage();          // a target this lane created and will close
//   const gl = await glInfo(page, running);
//   await page.close(); await running.close();     // closes the CDP socket, not the browser
//
//   node test/perf/chrome.mjs --selftest      # a data: page with one button, clicked through CDP
//
// Selftest (the brief's gate for "sự kiện có tin cậy không"): a `click` sent with
// Input.dispatchMouseEvent must show up as a `PerformanceEventTiming` entry (`name: "click"`) within
// 1 s — an input the browser does not time cannot measure INP, so that is a FAIL, not a zero.
// `Runtime.getHeapUsage.usedSize` must be a finite number > 0 and `SystemInfo.getProcessInfo` must
// list at least one `renderer` process. Exit 0 = every check passed with its numbers on stdout.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export const CHROME_BIN = process.env.HV_CHROME_BIN ?? "/usr/bin/google-chrome";
/** The brief's flags; `window-size` is replaced by the lane's own `--window-size=<w>,<h>`. */
export const BASE_FLAGS = ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-extensions"];
export const CHROME_TIMEOUT_MS = 20_000;

/** Poll `GET url` until it answers JSON (Chrome writes its port before the HTTP endpoint is up). */
async function getJson(url, attempts = 80, gapMs = 250) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return await res.json();
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) { lastError = error; }
    await delay(gapMs);
  }
  throw new Error(`${url} did not answer: ${String(lastError?.message ?? lastError)}`);
}

/** One CDP websocket (a page target or the browser target): `send` with a deadline, `on` for events. */
export class Cdp {
  constructor(url, { timeoutMs = 15_000 } = {}) {
    this.url = url;
    this.timeoutMs = timeoutMs;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.ws = new WebSocket(url);
    this.closed = false;
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`CDP websocket ${url} did not open in ${timeoutMs} ms`)), timeoutMs);
      this.ws.onopen = () => { clearTimeout(timer); resolve(); };
      this.ws.onerror = (event) => { clearTimeout(timer); reject(new Error(`CDP websocket error: ${event?.message ?? "unknown"}`)); };
    });
    this.ws.onclose = () => {
      this.closed = true;
      for (const { reject, timer } of this.pending.values()) { clearTimeout(timer); reject(new Error("CDP websocket closed")); }
      this.pending.clear();
    };
    this.ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id != null && this.pending.has(message.id)) {
        const { resolve, reject, timer, method } = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(timer);
        if (message.error) reject(new Error(`${method}: ${message.error.message}${message.error.data ? ` (${message.error.data})` : ""}`));
        else resolve(message.result);
      } else if (message.method) {
        for (const listener of this.listeners.get(message.method) ?? []) listener(message.params);
      }
    };
  }

  send(method, params = {}, timeoutMs = this.timeoutMs) {
    return this.ready.then(() => new Promise((resolve, reject) => {
      const id = ++this.nextId;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timed out after ${timeoutMs} ms`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    }));
  }

  /** `listener(params)` for every `method` event; returns the unsubscribe function. */
  on(method, listener) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(listener);
    return () => this.listeners.get(method)?.delete(listener);
  }

  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

/** Key descriptors CDP needs beyond `key`/`code`: the virtual key code, and the text a printable key produces. */
export function keyOf(ch) {
  if (ch === "\r" || ch === "\n" || ch === "Enter") return { key: "Enter", code: "Enter", vk: 13, text: "\r" };
  if (ch === " ") return { key: " ", code: "Space", vk: 32, text: " " };
  if (ch === "Backspace") return { key: "Backspace", code: "Backspace", vk: 8 };
  if (ch === "Escape") return { key: "Escape", code: "Escape", vk: 27 };
  if (ch === "Tab") return { key: "Tab", code: "Tab", vk: 9, text: "\t" };
  if (ch === "ArrowDown") return { key: "ArrowDown", code: "ArrowDown", vk: 40 };
  if (ch === "ArrowUp") return { key: "ArrowUp", code: "ArrowUp", vk: 38 };
  if (/^[a-z]$/i.test(ch)) return { key: ch, code: `Key${ch.toUpperCase()}`, vk: ch.toUpperCase().charCodeAt(0), text: ch };
  if (/^[0-9]$/.test(ch)) return { key: ch, code: `Digit${ch}`, vk: ch.charCodeAt(0), text: ch };
  return { key: ch, vk: 0, text: ch }; // punctuation and the rest: the text carries the character
}

const round1 = (x) => Math.round(x * 10) / 10;

/** Wrap a page-target websocket: navigate, evaluate, real input, memory and timing reads. */
function pageOf(cdp, { width, height }) {
  const errors = [];
  cdp.on("Runtime.exceptionThrown", (params) => errors.push({ kind: "exception", text: params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? "exception" }));
  cdp.on("Log.entryAdded", (params) => { if (params.entry?.level === "error") errors.push({ kind: "console", text: params.entry.text }); });

  const page = {
    cdp,
    errors,
    /** Evaluate `fn(...args)` in the page; the result is JSON round-tripped, so it must be plain data. */
    async eval(fn, ...args) {
      const expression = typeof fn === "function" ? `(async () => JSON.stringify(await (${fn})(...${JSON.stringify(args)})))()` : fn;
      const result = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? "evaluate failed");
      const value = result.result?.value;
      return typeof value === "string" ? JSON.parse(value) : value;
    },
    /** Poll `fn` (in the page) until it returns a truthy value; throws `DOM timeout: <label>` at `ms`. */
    async until(fn, label = "condition", ms = 6000, ...args) {
      const deadline = Date.now() + ms;
      let lastError;
      do {
        try {
          const value = await page.eval(fn, ...args);
          if (value) return value;
        } catch (error) { lastError = error; }
        await delay(50);
      } while (Date.now() < deadline);
      throw new Error(`DOM timeout: ${label}${lastError ? ` (${lastError.message})` : ""}`);
    },
    /** Navigate and wait for the load event (deadline: fall back to readyState polling). */
    async navigate(url) {
      const loaded = new Promise((resolve) => { const off = cdp.on("Page.loadEventFired", () => { off(); resolve(); }); });
      const result = await cdp.send("Page.navigate", { url });
      if (result.errorText) throw new Error(`navigate ${url}: ${result.errorText}`);
      await Promise.race([loaded, delay(20_000, undefined, { ref: false })]);
      await page.until(() => document.readyState === "complete", "readyState complete", 20_000).catch(() => {});
    },
    /** Viewport centre of the first visible element matching `selector` (null when there is none). */
    async rect(selector) {
      return page.eval((sel) => {
        const el = [...document.querySelectorAll(sel)].find((node) => node.getClientRects().length > 0);
        if (!el) return null;
        const box = el.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height, left: box.left, top: box.top };
      }, selector);
    },
    /** A real pointer click at viewport coordinates — the click the browser times for Event Timing. */
    async clickAt(x, y) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
    },
    /** Scroll into view, then a real click on the element's centre. Returns the point used. */
    async click(selector) {
      await page.eval((sel) => { [...document.querySelectorAll(sel)].find((node) => node.getClientRects().length > 0)?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, selector);
      await delay(60);
      const box = await page.rect(selector);
      if (!box) throw new Error(`No visible ${selector} to click`);
      await page.clickAt(box.x, box.y);
      return box;
    },
    /** A real click at the point an in-page finder returns (`fn(...args)` → `{x, y}` after scrolling it into view). */
    async clickFound(fn, ...args) {
      const box = await page.eval(fn, ...args);
      if (!box) throw new Error("clickFound: the finder returned no point");
      await delay(60);
      await page.clickAt(box.x, box.y);
      return box;
    },
    /** One real key press + release (`ch` = a character or a named key: Enter, Backspace, Escape, Tab, ArrowDown…). */
    async press(ch) {
      const descriptor = keyOf(ch);
      const base = { key: descriptor.key, code: descriptor.code, windowsVirtualKeyCode: descriptor.vk, nativeVirtualKeyCode: descriptor.vk };
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(descriptor.text ? { text: descriptor.text, unmodifiedText: descriptor.text } : {}) });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    },
    /** Real typing, one key press per character. */
    async type(text) { for (const ch of text) await page.press(ch); },
    /** A wheel tick at viewport coordinates (deltaY px, one gesture). */
    async wheel(x, y, deltaY) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY });
    },
    /** Force a major GC in the page's main isolate. */
    async gc() { await cdp.send("HeapProfiler.collectGarbage"); },
    /** `Runtime.getHeapUsage` in bytes: `usedSize` is the live heap after a GC. */
    async heap() {
      const usage = await cdp.send("Runtime.getHeapUsage");
      return { usedSize: usage.usedSize, totalSize: usage.totalSize, embedderHeapUsedSize: usage.embedderHeapUsedSize ?? null, backingStorageSize: usage.backingStorageSize ?? null };
    },
    /** `Memory.getDOMCounters`: documents, nodes, jsEventListeners of the page. */
    async domCounters() { return cdp.send("Memory.getDOMCounters"); },
    /** `Performance.getMetrics` as a plain map (`JSHeapUsedSize`, `Nodes`, `ScriptDuration`, …). */
    async metrics() {
      const { metrics } = await cdp.send("Performance.getMetrics");
      return Object.fromEntries(metrics.map((item) => [item.name, item.value]));
    },
    /** A PNG screenshot of the viewport, as a Buffer (evidence, never written by the lane itself). */
    async screenshot() { return Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png" })).data, "base64"); },
    err: () => errors.slice(),
    async close() {
      try { await cdp.send("Page.close", {}, 3000); } catch { /* already gone */ }
      cdp.close();
    },
  };
  return page;
}

/**
 * Attach to a Chrome somebody else is running, over the DevTools HTTP endpoint it was started with
 * (`--remote-debugging-port=<port>`), instead of starting one.
 *
 * This exists because the GPU column cannot be measured where it matters: a headless Chrome draws with
 * SwiftShader, and a machine without a desktop GPU has no other GL at all (O8-plan A3). The only honest
 * way to read `renderer`/`gpu` CPU on a real GPU is to drive a page inside the operator's own browser.
 *
 * What it will and will not do, and why each line matters:
 *   * It opens a new target of its own (`/json/new`) and closes that target when done. It never closes
 *     the browser and never touches a tab it did not create — those are the operator's windows.
 *   * It refuses when the endpoint does not answer, when it answers but has no `webSocketDebuggerUrl`,
 *     or when the browser target's `SystemInfo.getProcessInfo` cannot be read: without per-process
 *     `cpuTime` there is no renderer/GPU number, and printing `0 %` would be a lie about a measurement.
 *   * `Emulation.setDeviceMetricsOverride` is applied only when `width`/`height` are given, because
 *     resizing the operator's foreground tab is a visible side effect on a browser this lane does not own.
 *   * `flags: "attached"` in the record is the marker that the lane did not choose the browser, and the
 *     GL string comes from the browser itself (see `glInfo`), so the report can say whether the GPU
 *     column means anything.
 *
 * @param {string} endpoint `host:port`, a bare port, or an `http://…` URL of the DevTools endpoint
 */
export async function attach({ endpoint, width = null, height = null, timeoutMs = 10_000 }) {
  const base = normalizeEndpoint(endpoint);
  const version = await getJson(`${base}/json/version`, Math.max(1, Math.round(timeoutMs / 250)));
  if (!version?.webSocketDebuggerUrl) throw new Error(`${base}/json/version has no webSocketDebuggerUrl — not a DevTools endpoint`);
  const browserCdp = new Cdp(version.webSocketDebuggerUrl);
  await browserCdp.ready;
  // Refuse here, not later: a renderer/GPU CPU column is per-process cumulative `cpuTime`, and a
  // browser that cannot answer this at all leaves nothing to measure.
  await browserCdp.send("SystemInfo.getProcessInfo").catch((error) => {
    throw new Error(`attached browser cannot report SystemInfo.getProcessInfo (${error.message}) — a renderer/GPU CPU column needs per-process cpuTime`);
  });
  const api = {
    attached: true, endpoint: base, pid: null, port: Number(new URL(base).port || 80), profile: null,
    flags: "attached", version: version.Browser ?? null, protocolVersion: version["Protocol-Version"] ?? null,
    pageCount: (await getJson(`${base}/json/list`, 8).catch(() => [])).filter((target) => target.type === "page").length,
    /** A page this lane opens and will close; never one of the operator's own tabs. */
    async newPage() {
      const res = await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`/json/new on the attached browser: HTTP ${res.status} (Chrome only allows it on a debugging endpoint it still owns)`);
      return openTarget(await res.json(), { size: width != null && height != null ? { width, height } : null });
    },
    async processInfo() { return browserCdp.send("SystemInfo.getProcessInfo"); },
    async browserVersionInfo() { return browserCdp.send("Browser.getVersion"); },
    /** `SystemInfo.getInfo`: GPU device strings, when this browser will tell (often it will not). */
    async systemInfo() { return browserCdp.send("SystemInfo.getInfo"); },
    /** Nothing to close: the browser is not this lane's. The page it opened closes through `page.close()`. */
    async close() { browserCdp.close(); api.closed = true; },
    closed: false,
  };
  const openTarget = (target, { size }) => {
    const cdp = new Cdp(target.webSocketDebuggerUrl);
    return (async () => {
      await cdp.ready;
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      await cdp.send("Log.enable");
      await cdp.send("Performance.enable");
      // Only when the lane was given a viewport: see the header — this would resize the operator's tab.
      if (size) await cdp.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false });
      const page = pageOf(cdp, { width: size?.width ?? 0, height: size?.height ?? 0 });
      // `Page.close` on this target only; the browser stays up because the lane does not own it.
      const closing = page.close;
      page.close = async () => { await closing(); api.targetsClosed = (api.targetsClosed ?? 0) + 1; };
      page.targetId = target.id ?? null;
      return page;
    })();
  };
  return api;
}

/**
 * Ask an endpoint whether it is a DevTools endpoint at all, without opening anything. The lane calls this
 * before it starts a fixture: an attach that cannot work should not first bring up Herdr, hc and a bridge
 * and only then discover the port is closed. Returns `{ endpoint, version }` or throws.
 */
export async function probeAttach(endpoint, { timeoutMs = 3000 } = {}) {
  const base = normalizeEndpoint(endpoint);
  try {
    const version = await getJson(`${base}/json/version`, Math.max(1, Math.round(timeoutMs / 250), 2), 250);
    if (!version?.webSocketDebuggerUrl) throw new Error(`answered, but /json/version has no webSocketDebuggerUrl`);
    return { endpoint: base, version };
  } catch (error) {
    throw new Error(`${base}: ${error.message}`);
  }
}

/** `host:port` / `port` / `http://host:port/(json/…)` → `http://host:port`. Refuses anything else. */
export function normalizeEndpoint(endpoint) {
  const raw = String(endpoint ?? "").trim();
  if (!raw) throw new Error("attach: empty endpoint (expected host:port, a port, or an http:// URL)");
  const withScheme = /^https?:\/\//.test(raw) ? raw : /^\d+$/.test(raw) ? `http://127.0.0.1:${raw}` : `http://${raw}`;
  let url;
  try { url = new URL(withScheme); } catch { throw new Error(`attach: cannot parse endpoint ${JSON.stringify(raw)}`); }
  if (!url.port) throw new Error(`attach: ${raw} carries no port — a DevTools endpoint is host:port`);
  if (!/^\/?(json\/.*)?$/.test(url.pathname)) throw new Error(`attach: ${raw} is not a DevTools endpoint root`);
  return `http://${url.hostname}:${url.port}`;
}

/**
 * What the page is drawing with, and where that answer came from. `chrome://gpu` is not readable over CDP
 * from another target (its internal content is not scriptable), so the honest sources are the page's own
 * WebGL parameters — `UNMASKED_RENDERER_WEBGL` names SwiftShader or the real adapter — and
 * `SystemInfo.getInfo`'s `gpu.devices[]` when the browser exposes it (a headful Chrome usually does not
 * answer `getInfo`; Chrome 119+ gates it). `renderer: null` means neither answered, and the caller must
 * not read that as "hardware".
 */
export async function glInfo(page, browser) {
  const fromPage = await page.eval(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") ?? canvas.getContext("experimental-webgl");
      if (!gl) return null;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      return { renderer: String(renderer ?? ""), vendor: String(vendor ?? "") };
    } catch { return null; }
  }).catch(() => null);
  let fromBrowser = null;
  if (browser?.systemInfo) { try { fromBrowser = await browser.systemInfo(); } catch { fromBrowser = null; } }
  const devices = (fromBrowser?.gpu?.devices ?? []).map((device) => ({
    vendor: device.vendorString ?? null, device: device.deviceString ?? null, driver: device.driverVendor ?? null,
  }));
  const read = fromPage?.renderer
    ? { source: "WEBGL_debug_renderer_info", renderer: fromPage.renderer, vendor: fromPage.vendor || null }
    : devices.length
      ? { source: "SystemInfo.getInfo.gpu.devices", renderer: devices.map((d) => d.device).filter(Boolean).join(", ") || null, vendor: devices.map((d) => d.vendor).filter(Boolean).join(", ") || null }
      : { source: null, renderer: null, vendor: null };
  return { ...read, devices, software: read.renderer == null ? null : /swiftshader|llvmpipe|softwarerasterizer|software/i.test(read.renderer) };
}

/**
 * Start one private headless Chrome. Resolves once the DevTools endpoint answers, with:
 * `pid`, `port`, `profile`, `flags` (the exact argv — goes into raw.json as profile.browser.flags),
 * `version` (Browser string), `newPage()`, `firstPage()`, `processInfo()`, `close()`.
 */
export async function chrome({ width = 1440, height = 900, flags = [] } = {}) {
  const profile = await mkdtemp(join(tmpdir(), "hv-chrome-"));
  const argv = [...BASE_FLAGS, `--window-size=${width},${height}`, `--user-data-dir=${profile}`, ...flags, "about:blank"];
  const child = spawn(CHROME_BIN, argv, { stdio: ["ignore", "ignore", "pipe"] });
  const exited = once(child, "exit").catch(() => {});
  // A lane killed by `timeout` (SIGTERM/SIGINT/SIGHUP) never reaches its `finally`, and a headless Chrome
  // left behind costs ~260 MB for as long as the machine runs. These handlers kill exactly this child and
  // then re-raise the default behaviour, so the lane still dies the way its killer intended.
  const reap = () => {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      try { process.kill(child.pid, "SIGKILL"); } catch { /* already gone */ }
    }
    // The throw-away profile is small but leaving one per killed lane accumulates; `exit` is synchronous
    // only, so this uses the sync rm rather than the async one `close()` uses.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 2 }); } catch { /* Chrome may still hold a lock */ }
  };
  const installSignalReaper = () => {
    for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
      process.once(signal, () => {
        reap();
        // `exit` handlers still run, but re-raising keeps the exit status the signal (130/143/129) so a
        // caller can see the lane was killed rather than finished.
        process.removeAllListeners(signal);
        process.kill(process.pid, signal);
      });
    }
    process.once("exit", reap);
  };
  installSignalReaper();
  let stderr = "";
  child.stderr.on("data", (data) => { stderr = (stderr + String(data)).slice(-4000); });
  let port = null;
  const api = {
    pid: child.pid, port: null, profile, flags: argv, width, height, version: null, stderr: () => stderr,
    /** A brand-new page target (`/json/new`), already enabled and sized like the window. */
    async newPage() {
      const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`/json/new: HTTP ${res.status}`);
      return openTarget(await res.json());
    },
    /** The page Chrome started with (`about:blank` from `/json/list`). */
    async firstPage() {
      const list = await getJson(`http://127.0.0.1:${port}/json/list`, 40);
      const target = list.find((item) => item.type === "page");
      if (!target) throw new Error("Chrome lists no page target");
      return openTarget(target);
    },
    /** `SystemInfo.getProcessInfo` over the browser websocket: `{ processInfo: [{ type, id, cpuTime }] }`. */
    async processInfo() { return browserCdp.send("SystemInfo.getProcessInfo"); },
    async browserVersion() { return browserCdp.send("Browser.getVersion"); },
    /** Close exactly the Chrome this function started: its pid, TERM then KILL, then the profile. */
    async close() {
      browserCdp?.close();
      process.removeListener("exit", reap);
      if (child.exitCode === null && child.signalCode === null && child.pid) {
        try { process.kill(child.pid, "SIGTERM"); } catch { /* already gone */ }
        await Promise.race([exited, delay(3000, undefined, { ref: false })]);
        if (child.exitCode === null && child.signalCode === null && child.pid) {
          try { process.kill(child.pid, "SIGKILL"); } catch { /* already gone */ }
          await Promise.race([exited, delay(3000, undefined, { ref: false })]);
        }
      }
      api.closed = child.exitCode !== null || child.signalCode !== null || child.pid === undefined;
      await rm(profile, { force: true, recursive: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    },
  };
  const openTarget = (target) => {
    const cdp = new Cdp(target.webSocketDebuggerUrl);
    return (async () => {
      await cdp.ready;
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      await cdp.send("Log.enable");
      await cdp.send("Performance.enable");
      await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true }); // headless: the page is "focused" like a foreground tab
      await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await cdp.send("Page.bringToFront");
      return pageOf(cdp, { width, height });
    })();
  };
  let browserCdp = null;
  try {
    // The port is written once the DevTools endpoint is listening; 20 s covers a cold profile.
    const deadline = Date.now() + CHROME_TIMEOUT_MS;
    for (;;) {
      try {
        const [line] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n");
        if (/^\d+$/.test(line ?? "")) { port = Number(line); break; }
      } catch { /* not yet */ }
      if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Chrome exited at start (${child.exitCode ?? child.signalCode}): ${stderr.slice(-600)}`);
      if (Date.now() > deadline) throw new Error(`Chrome wrote no DevToolsActivePort in ${CHROME_TIMEOUT_MS} ms: ${stderr.slice(-600)}`);
      await delay(100);
    }
    api.port = port;
    const version = await getJson(`http://127.0.0.1:${port}/json/version`, 40);
    api.version = version.Browser;
    browserCdp = new Cdp(version.webSocketDebuggerUrl);
    await browserCdp.ready;
    return api;
  } catch (error) {
    await api.close();
    throw error;
  }
}

/** Selftest: a `click` through CDP must be timed by the page (Event Timing), heap and process list must read. */
async function selftest() {
  const browser = await chrome();
  const report = { browser: browser.version, flags: browser.flags, checks: {}, pass: false };
  try {
    const page = await browser.newPage();
    await page.navigate("data:text/html," + encodeURIComponent(`<!doctype html><title>selftest</title>
      <style>#b { position: fixed; left: 40px; top: 40px; width: 160px; height: 60px; }</style>
      <button id="b">go</button>
      <script>
        window.__entries = []; window.__clicks = 0;
        new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__entries.push({ name: e.name, duration: e.duration, startTime: e.startTime }); })
          .observe({ type: "event", durationThreshold: 16, buffered: false });
        document.getElementById("b").addEventListener("click", () => { window.__clicks++; const s = performance.now(); while (performance.now() - s < 40) {} });
      </script>`));
    await page.until(() => typeof window.__entries !== "undefined", "observer installed");
    const heap = await page.heap();
    report.checks.heap = { usedSize: heap.usedSize, pass: Number.isFinite(heap.usedSize) && heap.usedSize > 0 };
    const info = await browser.processInfo();
    const types = (info.processInfo ?? []).map((p) => p.type);
    report.checks.processes = { types, pass: types.includes("renderer") };
    const t0 = Date.now();
    await page.click("#b");
    let entry = null;
    const deadline = Date.now() + 1000;
    while (Date.now() < deadline && !entry) {
      await delay(25);
      entry = (await page.eval(() => window.__entries)).find((e) => e.name === "click") ?? null;
    }
    report.checks.eventTiming = { entry, afterMs: Date.now() - t0, clicks: await page.eval(() => window.__clicks),
      pass: entry != null && entry.duration >= 16 };
    await page.close();
  } finally {
    await browser.close();
    report.closed = browser.closed;
  }
  report.pass = Object.values(report.checks).every((check) => check.pass) && report.closed;
  console.log(JSON.stringify(report, null, 1));
  return report.pass ? 0 : 1;
}

if (process.argv[1] === new URL(import.meta.url).pathname && process.argv[2] === "--selftest") {
  selftest().then((code) => { process.exitCode = code; }, (error) => { console.error(error); process.exitCode = 1; });
}
export { round1 };
