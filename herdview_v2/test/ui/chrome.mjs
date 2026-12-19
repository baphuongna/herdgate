// Headless Chrome over CDP (the DevTools protocol), for what Firefox's driver cannot do: a real IME.
// `Input.imeSetComposition` and `Input.insertText` go through Chrome's own input pipeline — the
// same compositionstart/update/end, beforeinput and input events a soft keyboard produces — while a
// synthetic CompositionEvent only exercises the page's listeners. No live browser profile is used.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";

export const CHROME_BIN = process.env.CHROME_BIN ?? "google-chrome";

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

/**
 * One headless Chrome and one page. `mobile` emulates a phone: a 390x844 frame at 3x, touch, a coarse
 * pointer and an Android user agent, so the app takes its phone shape by its own rules. `scrollbars` keeps the
 * browser's classic scrollbars (hidden by default): a suite about a box's scrollbar needs them (fit-once).
 * @param {{ mobile?: boolean, width?: number, height?: number, scrollbars?: boolean }} [options]
 */
export async function chrome({ mobile = true, width = 390, height = 844, scrollbars = false } = {}) {
  const profile = await mkdtemp(join(tmpdir(), "herdview-chrome-"));
  const processHandle = spawn(CHROME_BIN, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-gpu", ...(scrollbars ? [] : ["--hide-scrollbars"]), "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const exit = once(processHandle, "exit").catch(() => {});
  const endpoint = await new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error(`${CHROME_BIN} did not announce a DevTools endpoint in 20 s`)), 20_000);
    processHandle.stderr.on("data", (chunk) => {
      buffer += chunk;
      const found = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);
      if (found) { clearTimeout(timer); resolve(found[1]); }
    });
    processHandle.on("exit", (code) => { clearTimeout(timer); reject(new Error(`${CHROME_BIN} exited ${code}: ${buffer.slice(-400)}`)); });
  });
  const ws = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
  let nextId = 0;
  const pending = new Map();
  ws.on("message", (raw) => {
    const message = JSON.parse(raw);
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(`${message.error.message} ${message.error.data ?? ""}`));
    else waiter.resolve(message.result);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (method, params) => send(method, params, sessionId);
  await s("Page.enable");
  await s("Runtime.enable");
  // A headless page has no window focus to give; this is what makes an element focusable.
  await s("Emulation.setFocusEmulationEnabled", { enabled: true });
  await s("Target.activateTarget", { targetId }).catch(() => {});
  if (mobile) {
    await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 3, mobile: true, screenWidth: width, screenHeight: height });
    await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await s("Emulation.setUserAgentOverride", { userAgent: ANDROID_UA, platform: "Linux armv81" });
  } else {
    await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }
  const pageErrors = [];
  ws.on("message", (raw) => {
    const message = JSON.parse(raw);
    if (message.method === "Runtime.exceptionThrown") pageErrors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? "exception");
    // A 404 (the build's optional /shell.json, a favicon) is the page's to handle; only script errors are the page's fault.
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error" && message.params.entry.source !== "network") pageErrors.push(message.params.entry.text);
  });
  await s("Log.enable").catch(() => {});
  // Ticket 09: the setup guide opens after the first hello and takes the focus; a suite starts past it (a sandboxed frame has no storage, hence the try).
  await s("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("herdview.pref.s8.guideDone", "true"); localStorage.setItem("herdview.pref.s8.tipsDone", "true"); } catch {}` });

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const evaluate = async (fn, ...args) => {
    const expression = typeof fn === "string" ? fn : `(${fn})(${args.map((arg) => JSON.stringify(arg)).join(",")})`;
    const result = await s("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const keyBase = (key, code, keyCode) => ({ key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  const keyDown = (key, code, keyCode, text) => s("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...keyBase(key, code, keyCode), ...(text ? { text, unmodifiedText: text } : {}) });
  const keyUp = (key, code, keyCode) => s("Input.dispatchKeyEvent", { type: "keyUp", ...keyBase(key, code, keyCode) });

  const page = {
    /** A function (or an expression) run in the page with JSON arguments; the value it returned. */
    eval: evaluate,
    /** A raw DevTools command on this page (Page.getAppManifest, Network.*). */
    send: s,
    sleep,
    /** Poll `fn` every 100 ms until it returns a truthy value. */
    async until(fn, label, timeout = 8000, ...args) {
      const end = Date.now() + timeout;
      for (;;) {
        const value = await evaluate(fn, ...args);
        if (value) return value;
        if (Date.now() > end) throw new Error(`DOM timeout: ${label}`);
        await sleep(100);
      }
    },
    goto: (url) => s("Page.navigate", { url }),
    /** One finger tap. */
    async tap(x, y) {
      await s("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await s("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    /** A physical key: keydown with `text` (so the page receives the character), then keyup. */
    async key(key, code, keyCode, text) { await keyDown(key, code, keyCode, text); await keyUp(key, code, keyCode); },
    /** Only the keydown — a soft keyboard's `Unidentified` key comes without a keyup. */
    keyDown,
    keyUp,
    /** A soft keyboard's composing text, as Gboard shows it while a syllable grows. */
    ime: (text) => s("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length }),
    /** Text committed by the keyboard with no key event (a static keyboard, or a composition's end). */
    commit: (text) => s("Input.insertText", { text }),
    async shot(file) {
      const { data } = await s("Page.captureScreenshot", { format: "png" });
      await writeFile(file, Buffer.from(data, "base64"));
    },
    /** Uncaught exceptions and console errors of the page so far. */
    errors: () => pageErrors,
  };
  return {
    page,
    async close() {
      try { ws.terminate(); } catch { /* already gone */ }
      processHandle.kill("SIGKILL");
      await exit;
      await rm(profile, { recursive: true, force: true }).catch(() => {});
    },
  };
}
