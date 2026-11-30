// Firefox WebDriver BiDi over the existing ws dependency; no live browser profile is used.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";

export async function firefox() {
  const profile = await mkdtemp(join(tmpdir(), "herdview-firefox-"));
  const processHandle = spawn(process.env.FIREFOX_BIN ?? "firefox", [
    "--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const exit = once(processHandle, "exit").catch(() => {});
  let ws;
  const close = async () => {
    ws?.terminate();
    processHandle.kill("SIGTERM");
    await Promise.race([exit, delay(1600, undefined, { ref: false })]);
    if (processHandle.exitCode === null && processHandle.signalCode === null && processHandle.pid) {
      processHandle.kill("SIGKILL");
      await exit;
    }
    await rm(profile, { force: true, recursive: true, maxRetries: 3 });
  };
  try {
    let log = "", launchError, url;
    processHandle.once("error", (error) => { launchError = error; });
    processHandle.stderr.on("data", (data) => { log += data; });
    for (let i = 0; i < 60 && !launchError; i++) {
      url = log.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (url) break;
      await delay(90);
    }
    if (!url) throw launchError ?? new Error("Firefox BiDi did not start");
    ws = new WebSocket(url + "/session", { handshakeTimeout: 3000 });
    let id = 0;
    const pending = new Map(), errors = [];
    const rejectPending = (error) => {
      for (const { reject, timer } of pending.values()) {
        clearTimeout(timer);
        reject(error);
      }
      pending.clear();
    };
    ws.on("error", rejectPending);
    ws.on("close", () => rejectPending(new Error("Firefox BiDi disconnected")));
    await once(ws, "open");
    ws.on("message", (data) => {
      const msg = JSON.parse(String(data));
      const call = pending.get(msg.id);
      if (call) {
        pending.delete(msg.id);
        clearTimeout(call.timer);
        if (msg.type === "error") call.reject(new Error(`${msg.error}: ${msg.message}`));
        else call.resolve(msg.result);
      } else if (msg.method === "log.entryAdded" && msg.params.level === "error") {
        errors.push(msg.params);
      }
    });
    const command = (method, params = {}) => new Promise((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) return reject(new Error("Firefox BiDi is not connected"));
      const seq = ++id;
      const timer = setTimeout(() => {
        pending.delete(seq);
        reject(new Error(`${method} timed out`));
      }, 12_000);
      pending.set(seq, { resolve, reject, timer });
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
    const { capabilities } = await command("session.new", { capabilities: {} });
    await command("session.subscribe", { events: ["log.entryAdded"] });
    const page = async (url, size = { width: 1440, height: 900 }) => {
      const { context } = await command("browsingContext.create", { type: "tab" });
      const viewport = (viewport) => command("browsingContext.setViewport", { context, viewport, devicePixelRatio: 1 });
      const navigate = (url) => command("browsingContext.navigate", { context, url, wait: "complete" });
      const evalFn = async (fn, ...args) => {
        const value = await command("script.evaluate", {
          expression: `(async()=>JSON.stringify(await (${fn})(...${JSON.stringify(args)})))()`,
          target: { context }, awaitPromise: true,
        });
        if (value.type === "exception") throw new Error(value.exceptionDetails.text);
        return typeof value.result.value === "string" ? JSON.parse(value.result.value) : undefined;
      };
      const until = async (fn, label = "condition", ms = 6000, ...args) => {
        const deadline = Date.now() + ms;
        do {
          const result = await evalFn(fn, ...args);
          if (result) return result;
          await delay(50);
        } while (Date.now() < deadline);
        throw new Error(`DOM timeout: ${label}`);
      };
      const click = (selector) => evalFn((sel) => {
        const el = [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0);
        if (!el) throw new Error(`No visible ${sel}`);
        el.click();
      }, selector);
      const textClick = (text, selector = "button") => evalFn((txt, sel) => {
        const el = [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0 &&
          (el.innerText?.trim() === txt || el.getAttribute("aria-label") === txt));
        if (!el) throw new Error(`No visible ${sel} ${txt}`);
        el.click();
      }, text, selector);
      await viewport(size);
      await navigate(url);
      return { eval: evalFn, until, click, textClick, navigate, viewport,
        /** A PNG of the viewport, as a Buffer. */
        screenshot: async () => Buffer.from((await command("browsingContext.captureScreenshot", { context, origin: "viewport" })).data, "base64"),
        err: () => errors.filter((error) => error.source?.context === context).map((error) => error.text),
        close: () => command("browsingContext.close", { context }),
      };
    };
    return { ver: capabilities.browserVersion, page, close };
  } catch (error) {
    await close();
    throw error;
  }
}
