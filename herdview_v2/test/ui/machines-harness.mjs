// Shared by the Machines suites (ticket 06): serve the app over the real bridge and adapter with a stateful fake hc,
// and the small page helpers the harness page lacks. Not a suite itself.
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { startApp } from "../helpers.ts";
import { TESTID } from "../../scripts/testids.ts";

export const M = TESTID.machines;
export const id = (value) => `[data-testid="${value}"]`;
export const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/06-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

export const FIREFOX = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

/** A machine as hc's `machine.list` names it. */
export const machine = (name, extra = {}) => ({ name, target: `can@${name}.lan:22`, id: `id-${name}`, host: `${name}-host`, version: "0.1.21", state: "connected", ...extra });

/**
 * The app on a fake hc that keeps a machine list: `machine.add|rename|rm|connect` change it and are recorded with
 * their exact params in `calls`. `terminal.list` answers one terminal so the host's inventory is confirmed (Online).
 */
export async function fakeHcApp({ machines = [machine("rohan")], scope = "act", fail = {}, herdr = null, credentials = undefined } = {}) {
  // `fail` is live: a suite sets `app.fail["machine.rm"] = "why"` to make the next such call refuse. (One app per process:
  // a second Next instance in the same process trips an internal invariant.)
  let backend;
  const state = { machines: [...machines] };
  const app = process.env.HERDVIEW_V2_URL ? null : await startApp({
    fixture: "fake",
    scope,
    credentials,
    seedTui: herdr ? (tui) => { tui.rpcHandler = (method) => { if (method === "server.machines") { if (herdr.fail) { herdr.fail = false; throw new Error("herdr down"); } return { machines: herdr.machines }; } return null; }; } : undefined,
    seed: (hc) => {
      backend = hc;
      hc.rpcResult = { terminals: [{ address: "t1" }] };
      hc.rpcHandler = (method, params) => {
        if (fail[method]) throw new Error(fail[method]);
        switch (method) {
          case "machine.list": return { machines: state.machines };
          case "machine.add": {
            const added = machine(params?.name ?? "new-box", { target: params?.target ?? "x", state: undefined, temporary: params?.temporary === true });
            delete added.state;
            state.machines = [...state.machines, { ...added, state: "connecting" }];
            return added;
          }
          case "machine.rename": state.machines = state.machines.map((m) => (m.name === params?.machine ? { ...m, name: params.new_name } : m)); return {};
          case "machine.rm": state.machines = state.machines.filter((m) => m.name !== params?.machine); return {};
          case "machine.connect": return { ...state.machines.find((m) => m.name === params?.machine), state: "connected" };
          default: return { terminals: [{ address: "t1" }] };
        }
      };
    },
  });
  return {
    origin: process.env.HERDVIEW_V2_URL ?? app.url,
    state,
    fail,
    herdr,
    hc: () => backend,
    calls: (method) => backend.rpcCalls.filter((call) => call.method === method),
    close: () => app?.close(),
  };
}

export async function waitFor(page, selector, ms = 15000) {
  for (let waited = 0; waited < ms; waited += 150) {
    if (await page.eval((s) => document.querySelector(s) !== null, selector)) return;
    await delay(150);
  }
  throw new Error(`timed out waiting for ${selector}`);
}
export async function waitGone(page, selector, ms = 8000) {
  for (let waited = 0; waited < ms; waited += 150) {
    if (await page.eval((s) => document.querySelector(s) === null, selector)) return;
    await delay(150);
  }
  throw new Error(`still present: ${selector}`);
}
export const count = (page, selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
export const text = (page, selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);
export const click = (page, selector) => page.eval((s) => document.querySelector(s).click(), selector);
/** Click the first element matching `selector` whose text matches `pattern` (menu items, buttons). */
export const clickText = (page, selector, pattern) => page.eval((s, source) => {
  const el = [...document.querySelectorAll(s)].find((node) => new RegExp(source, "i").test(node.textContent ?? ""));
  if (!el) throw new Error(`no ${s} matching ${source}`);
  el.click();
}, selector, pattern.source);
/** Type into an input the way a person does: native setter then an input event, so React sees it. */
export const setValue = (page, selector, value) => page.eval((s, v) => {
  const el = document.querySelector(s);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);
export const theme = (page, value) => page.eval((v) => { document.documentElement.dataset.theme = v; }, value);
export const shot = async (page, name) => writeFileSync(new URL(`${name}.png`, SHOTS), await page.screenshot());
export { delay };
