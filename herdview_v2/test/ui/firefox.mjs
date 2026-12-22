// Firefox WebDriver BiDi over the existing ws dependency; no live browser profile is used.
import { spawn } from "node:child_process";
import { PRESETS } from "./presets.ts";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import WebSocket from "ws";

export { PRESETS } from "./presets.ts";

/**
 * One headless Firefox on WebDriver BiDi. `preset` (see presets.ts) sets the pointer and the default
 * page frame; `pointer` alone still works for a lane that iterates sizes.
 * @param {{ pointer?: "coarse" | "fine", preset?: string, acceptInsecureCerts?: boolean, classicScrollbars?: boolean, colorScheme?: "dark" | "light", reducedMotion?: boolean }} [options]
 */
export async function firefox({ pointer, preset, acceptInsecureCerts = false, classicScrollbars = false, colorScheme, reducedMotion = false } = {}) {
  const device = preset === undefined ? undefined : PRESETS[preset];
  if (preset !== undefined && !device) throw new Error(`Unknown device preset "${preset}"; known: ${Object.keys(PRESETS).join(", ")}`);
  pointer ??= device?.pointer;
  const profile = await mkdtemp(join(tmpdir(), "herdview-firefox-"));
  const prefs = [];
  if (pointer) {
    // Firefox uses bit 1 for coarse, 2 for fine and 4 for hover. Set the test profile
    // so both matchMedia and CSS @media agree, unlike the kit's data-touch hook.
    const capabilities = pointer === "coarse" ? 1 : 2 | 4;
    prefs.push(`user_pref("ui.primaryPointerCapabilities", ${capabilities});`, `user_pref("ui.allPointerCapabilities", ${capabilities});`);
  }
  // A classic scrollbar takes room from its scroller (a desktop without overlay scrollbars); headless Firefox on
  // GTK may draw overlay ones, which take none and hide a box that is wider than the room it is given.
  if (classicScrollbars) prefs.push(`user_pref("ui.useOverlayScrollbars", 0);`, `user_pref("widget.gtk.overlay-scrollbars.enabled", false);`);
  // Firefox content prefers-color-scheme override: 0 = dark, 1 = light.
  if (colorScheme === "dark" || colorScheme === "light") {
    prefs.push(`user_pref("layout.css.prefers-color-scheme.content-override", ${colorScheme === "light" ? 1 : 0});`);
  }
  // Reduced motion for the indicator suite: Firefox 152 answers the media query from `ui.prefersReducedMotion`; the
  // layout override is written beside it for builds that read that one instead. Default off.
  if (reducedMotion) {
    prefs.push(`user_pref("layout.css.prefers-reduced-motion.content-override", 1);`, `user_pref("ui.prefersReducedMotion", 1);`);
  }
  if (prefs.length) await writeFile(join(profile, "user.js"), [...prefs, ""].join("\n"));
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
    // A time budget, not a fixed count of sleeps: a box building three Next apps at once took longer than the old
    // 5.4 s and the suite failed with "Firefox BiDi did not start" while Firefox was still starting (measured
    // 2026-12-15: s6-machines, kit and insights-real each hit it once under load and passed alone).
    const bootMs = Number(process.env.HV_FIREFOX_BOOT_MS ?? 20000);
    const deadline = Date.now() + bootMs;
    for (;;) {
      url = log.match(/WebDriver BiDi listening on (ws:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (url || launchError || Date.now() >= deadline || processHandle.exitCode !== null) break;
      await delay(90);
    }
    if (!url) {
      const tail = log.trim().split("\n").slice(-3).join(" | ").slice(0, 300);
      throw launchError ?? new Error(`Firefox BiDi did not start in ${bootMs} ms${processHandle.exitCode !== null ? ` (exit ${processHandle.exitCode})` : ""}${tail ? `: ${tail}` : " (no stderr)"}`);
    }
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
        errors.push({ ...msg.params, at: Date.now() });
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
    const { capabilities } = await command("session.new", { capabilities: { alwaysMatch: { acceptInsecureCerts } } });
    await command("session.subscribe", { events: ["log.entryAdded"] });
    // S3e: a new device opens the Setup guide itself after the first hello. Every suite but the
    // first-run one measures a settled device, so the two prefs are seeded on the app origin before
    // the app is loaded: the tab first visits the app's icon of the same origin (an image document:
    // no app script, no request in flight), which is where storage is writable. Loading the app and then
    // loading it again (the first approach) booted it twice and left the first load's requests to be
    // aborted mid-flight. A BiDi preload script is no alternative: it also runs in the bridge's
    // sandboxed frames and surfaces there as a page error. `guide: true` opts out of the
    // two guide prefs — guide-firefox measures the hand-over itself.
    const FIRST_RUN_PREFS = () => {
      try {
        localStorage.setItem("herdview.pref.s8.guideDone", "true");
        localStorage.setItem("herdview.pref.s8.tipsDone", "true");
      } catch {}
    };
    /** Open a page; `size` and `dpr` default to the preset. */
    const page = async (url, size = device?.viewport ?? { width: 1440, height: 900 }, { firstRun = false, guide = false, dpr = device?.dpr ?? 1 } = {}) => {
      const { context } = await command("browsingContext.create", { type: "tab" });
      const viewport = (viewport) => command("browsingContext.setViewport", { context, viewport, devicePixelRatio: dpr });
      // The window of the latest navigation this harness started in the tab, for `err()` below.
      let navigated = [0, 0];
      // `wait: "none"` returns once the navigation started, so a suite can watch the new document's first frames.
      const navigate = async (url, wait = "complete") => {
        const started = Date.now();
        try {
          return await command("browsingContext.navigate", { context, url, wait });
        } finally {
          navigated = [started, Date.now()];
        }
      };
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
      // Ticket 09: the setup guide opens after the first hello and takes the focus, so a suite that opted into
      // `firstRun` for pristine storage still gets the two guide prefs; only `guide: true` leaves them unset.
      if (!guide) {
        // An image path, not a made-up one: a static server with an SPA fallback (vite preview) answers
        // any unknown path with the app itself, which would then boot and connect.
        await navigate(`${new URL(url).origin}/icon-192.png`).catch(() => {});
        await evalFn(FIRST_RUN_PREFS);
      }
      await navigate(url);
      // Let the load finish its lazily fetched pieces (the terminal bundle, fonts): a suite that
      // navigates again at once would cancel them in flight, and Firefox reports a cancelled
      // interception on a page controlled by the shell service worker as an error.
      await evalFn(async () => {
        try { await document.fonts?.ready; } catch {}
        let last = -1, stable = 0;
        for (let i = 0; i < 40 && stable < 5; i++) {
          const count = performance.getEntriesByType("resource").length;
          stable = count === last ? stable + 1 : 0;
          last = count;
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
        return true;
      });
      const pointer = (actions, type = "mouse") => command("input.performActions", { context, actions: [{ type: "pointer", id: `hv-${type}`, parameters: { pointerType: type }, actions }] });
      const point = (x, y, duration) => ({ type: "pointerMove", origin: "viewport", x: Math.round(x), y: Math.round(y), duration });
      const drag = async (from, to, { steps = 10, held, type = "mouse" } = {}) => {
        await pointer([
          point(from.x, from.y, 0),
          { type: "pointerDown", button: 0 },
          ...Array.from({ length: steps }, (_, i) => point(from.x + (to.x - from.x) * (i + 1) / steps, from.y + (to.y - from.y) * (i + 1) / steps, 30)),
        ], type);
        // `held` runs while the pointer is still down (a screenshot of the drag in progress).
        if (held) await held();
        await pointer([{ type: "pointerUp", button: 0 }], type);
        await command("input.releaseActions", { context });
      };
      /** A real pointer hover at a viewport point. */
      const hover = (at) => pointer([point(at.x, at.y, 0)]);
      const clickAt = (at) => pointer([point(at.x, at.y, 0), { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }]);
      const wheel = ({ x, y }, deltaY) => command("input.performActions", {
        context, actions: [{ type: "wheel", id: "hv-wheel", actions: [
          { type: "scroll", origin: "viewport", x: Math.round(x), y: Math.round(y), deltaX: 0, deltaY, duration: 0 },
        ] }],
      });
      const key = (value) => command("input.performActions", {
        context, actions: [{ type: "key", id: "hv-key", actions: [{ type: "keyDown", value }, { type: "keyUp", value }] }],
      });
      /** Real keys held together, released in reverse (`chord("", "")` is Shift+PageUp). */
      const chord = (...values) => command("input.performActions", {
        context, actions: [{ type: "key", id: "hv-key", actions: [...values.map((value) => ({ type: "keyDown", value })), ...values.reverse().map((value) => ({ type: "keyUp", value }))] }],
      });
      /** Bring another tab to the front: this page hides and loses focus the way a user switching tabs does. */
      const away = async () => {
        const other = (await command("browsingContext.create", { type: "tab" })).context;
        await command("browsingContext.activate", { context: other });
        return other;
      };
      const back = (other) => command("browsingContext.close", { context: other }).then(() => command("browsingContext.activate", { context }));
      return { eval: evalFn, until, click, textClick, navigate, viewport, drag, hover, clickAt, wheel, key, chord, away, back,
        /** A PNG of the viewport, as a Buffer. */
        screenshot: async () => Buffer.from((await command("browsingContext.captureScreenshot", { context, origin: "viewport" })).data, "base64"),
        err: () => errors.filter((error) => error.source?.context === context)
          // A navigation cancels what the page was still fetching; a cancelled interception is
          // reported with this text, which says nothing about the page under test.
          .filter((error) => !(error.at >= navigated[0] && error.at <= navigated[1] + 300 &&
            /A ServiceWorker intercepted the request and encountered an unexpected error\./.test(error.text)))
          .map((error) => error.text),
        close: () => command("browsingContext.close", { context }),
      };
    };
    return { ver: capabilities.browserVersion, page, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/**
 * Settings as the frame opens it (blueprint §14 A2): `phone-compact.css` hides the header's settings
 * button at ≤560 px, and the HostMenu's Settings item is the door there; wide frames keep the button.
 * Every selector exists in src/: `BackLayers.tsx` (s8-settings-open), `kit/HostMenu.tsx` (the trigger,
 * its card's items), `App.tsx` (the `nav.settings` item). `until` sees the item before it is clicked,
 * so a card that never opened fails here, not in the caller's next step.
 */
/** K1 on any screen (coarse): the hit area of every kit `Row` face (`.hv-row__pick`) that lies wholly inside the
 *  viewport. The kit opens the face 2 px into the gutters (`::before`), so the box stays on the 40 px line while the
 *  hit area is 44; a scroller that clips at its padding box cuts it back (found on Milestones, 08/12). Measured by
 *  probing `elementFromPoint` outward from the centre — the box alone cannot tell. `small` lists the faces under 44. */
export async function rowFaces(p, root = "body") {
  // A face at a scroller's or the viewport's edge loses its extension to that edge (the scroller's business, not
  // the row's — K1): every face is brought to the middle of its scroller first, then measured.
  await p.eval((root) => { for (const el of document.querySelectorAll(`${root} .hv-row__pick`)) el.scrollIntoView({ block: "center", inline: "nearest" }); }, root);
  await delay(400);
  return p.eval((root) => {
    const hit = (el) => {
      const r = el.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
      const on = (x, y) => { const h = document.elementFromPoint(x, y); return h === el || el.contains(h); };
      let l = cx, rt = cx, t = cy, b = cy;
      while (on(l - 1, cy) && cx - l < 60) l--;
      while (on(rt + 1, cy) && rt - cx < 60) rt++;
      while (on(cx, t - 1) && cy - t < 60) t--;
      while (on(cx, b + 1) && b - cy < 60) b++;
      return [Math.round((rt - l + 1) * 10) / 10, Math.round((b - t + 1) * 10) / 10];
    };
    const all = [...document.querySelectorAll(`${root} .hv-row__pick`)];
    const inView = all.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
    return { all: all.length, inView: inView.length, small: inView.map((el) => ({ label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? "", hit: hit(el) })).filter((x) => x.hit[0] < 44 || x.hit[1] < 44) };
  }, root);
}
/** The assertion that goes with `rowFaces`: at least one face was in view to measure, and none is under 44×44. */
export function assertRowFaces44(faces, where) {
  assert.ok(faces.inView >= 1, `${where}: no Row face lies wholly in the viewport to measure: ${JSON.stringify(faces)}`);
  assert.deepEqual(faces.small, [], `${where}: Row faces under 44×44 (hit area): ${JSON.stringify(faces.small)}`);
}

export const SETTINGS_DOOR = {
  button: '[data-testid="s8-settings-open"]',
  hostTrigger: '[data-testid="hv-host-menu"] .hv-host-menu__trigger',
  item: { en: "Settings", vi: "Cài đặt" },
};
export async function openSettings(p, { compact, lang = "en" } = {}) {
  if (!compact) { await p.click(SETTINGS_DOOR.button); return; }
  const label = SETTINGS_DOOR.item[lang] ?? SETTINGS_DOOR.item.en;
  await p.click(SETTINGS_DOOR.hostTrigger);
  await p.until((text) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText?.trim() === text), "HostMenu Settings item", 4000, label);
  await p.textClick(label, '[role="menuitem"]');
}

/**
 * The pane's own ⋯ tools trigger (PaneToolbar, part of the terminal frame). Its testid
 * (`pane-tools`, 06/12/2026, D02 E1) is the stable hook: the label goes through `t()` now, so a
 * Vietnamese frame names it "Công cụ pane". In short frames the toolbar is portalled into
 * `#hv-landscape-pane-actions`.
 */
export const PANE_TOOLS = {
  toolbar: '.hv-pane-toolbar button[data-testid="pane-tools"]',
  header: '#hv-landscape-pane-actions button[data-testid="pane-tools"]',
};

/** Wait for the page's finite transitions and animations to end, then a moment more. A theme switch moves the
 *  colors through a transition, and a fixed wait after it is not always enough on a loaded machine: an audit read
 *  1.19 — ink still on its dark-theme color over the light backdrop (herdview-verify-flakes 01, 22/12). An
 *  infinite animation (a blink) is not waited for; two frames are not asked for — a background tab never gets
 *  them. Call it right before reading computed styles. */
export async function settle(p) {
  await p.eval(async () => {
    void getComputedStyle(document.documentElement).color; // the transitions the last change made exist from here on
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3_000))]);
    await new Promise((r) => setTimeout(r, 50));
  });
}

/** Type text into whatever holds the focus, one key at a time (the palette's search, a rename field). */
export async function typeText(p, text) {
  for (const ch of text) await p.key(ch === " " ? "\uE00D" : ch);
}
