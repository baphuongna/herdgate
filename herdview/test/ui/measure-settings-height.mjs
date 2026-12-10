// node test/ui/measure-settings-height.mjs <build>
//
// Measurement only: the panel and body height of every Settings section at 1440×900 and 390×844, so the
// pending shape can be given a height that does not move when the section lands.
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));
const tui = new FakeBackend("tui");
const pane = { workspace_id: "w", tab_id: "t", pane_id: "p", label: "Height fixture" };
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot"
    ? { snapshot: { focused_pane_id: "p", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [pane] } }
    : method === "pane.read" ? { text: "$ height fixture ready" } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor, scope: "act", loopback: true, token: null });
const esc = "\uE00C";
const SECTIONS = ["appearance", "terminal", "alerts", "machines", "shortcuts", "replies", "data", "about"];
let browser;
try {
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}`;
  browser = await firefox();
  const read = async (page) => {
    const out = {};
    for (const id of SECTIONS) {
      await page.eval((section) => document.querySelector(`.hv-set4-nav [data-section="${section}"]`)?.click(), id);
      await page.eval(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await new Promise((r) => setTimeout(r, 250));
      out[id] = await page.eval(() => {
        const panel = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__panel');
        const body = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__body');
        const main = document.querySelector(".hv-set4-main__body");
        const r = panel?.getBoundingClientRect();
        return { panelH: Math.round(r?.height ?? 0), panelTop: Math.round(r?.top ?? 0), bodyH: Math.round(body?.getBoundingClientRect().height ?? 0), mainScroll: main?.scrollHeight ?? 0 };
      });
    }
    return out;
  };
  const desktop = await browser.page(`${origin}/`, { width: 1440, height: 900 });
  await desktop.until(() => document.querySelector(".xterm-rows")?.textContent.includes("height fixture ready"), "pane");
  await desktop.click('[data-testid="s8-settings-open"]');
  await desktop.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "settings");
  const wide = await read(desktop);
  await desktop.key(esc);
  await desktop.close();
  const phone = await browser.page(`${origin}/`, { width: 390, height: 844 });
  await phone.until(() => !!document.querySelector(".xterm-rows"), "phone");
  await phone.click('[data-testid="hv-host-menu"] .hv-host-menu__trigger');
  await phone.until(() => [...document.querySelectorAll("button.ui-pmc__item")].some((el) => el.innerText.trim() === "Settings"), "menu");
  await phone.eval(() => [...document.querySelectorAll("button.ui-pmc__item")].find((el) => el.innerText.trim() === "Settings")?.click());
  await phone.until(() => !!document.querySelector('[data-testid="s8-settings"]'), "phone settings", 6000);
  const narrow = {};
  for (const id of SECTIONS) {
    await phone.eval((section) => document.querySelector(`.hv-set4-nav [data-section="${section}"]`)?.click(), id);
    await new Promise((r) => setTimeout(r, 250));
    narrow[id] = await phone.eval(() => {
      const panel = document.querySelector('[data-testid="s8-settings-layer"] .ui-dlgc__panel');
      const r = panel?.getBoundingClientRect();
      return { panelH: Math.round(r?.height ?? 0), panelTop: Math.round(r?.top ?? 0) };
    });
    await phone.eval(() => document.querySelector('[data-testid="s8-settings-back"]')?.click());
    await new Promise((r) => setTimeout(r, 200));
  }
  await phone.close();
  console.log(JSON.stringify({ wide, narrow }, null, 2));
} finally {
  await browser?.close();
  bridge.close();
}
