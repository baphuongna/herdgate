// S2e before/after shots of the one "New…" dialog: desktop 1440×900 and phone 390×740.
// node test/ui/shots-new-dialog.mjs <build-dir> <shots-dir> [after]
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const dist = resolve(process.argv[2]);
const shots = resolve(process.argv[3]);
const after = process.argv[4] === "after";
mkdirSync(shots, { recursive: true });

// One Herdr session with a space, a named tab and two panes, like the s5 fixture.
const tui = new FakeBackend("tui");
const hc = new FakeBackend("hc");
const snapshot = {
  focused_pane_id: "p1",
  workspaces: [{ workspace_id: "w1", label: "sample-app", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "main", focused: true }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "p1", label: "Shell pane 1", focused: true, cwd: "/home/demo/sample-app" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "p2", label: "Shell pane 2", cwd: "/home/demo/sample-app" },
  ],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [
    { pane_id: "p1", focused: true, rect: { x: 0, y: 0, width: 50, height: 40 } },
    { pane_id: "p2", rect: { x: 50, y: 0, width: 50, height: 40 } },
  ] }],
};
const rpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot } : method === "pane.read" ? { text: "$ " } : {};
  return rpc(method, params, scope);
};
const hcRpc = hc.rpc.bind(hc);
hc.rpc = (method, params, scope) => {
  hc.rpcResult = method === "terminal.list" ? { terminals: [], machines: [{ id: "m1", name: "Lab machine" }] } : {};
  return hcRpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });
const { server } = bridge;
server.listen(0, "127.0.0.1");
let browser;
try {
  await once(server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width: 1440, height: 900 });
  await p.until(() => document.querySelector(".xterm-rows"), "terminal drew");
  const open = async () => {
    await p.click('button[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.innerText.trim() === "New terminal or workspace…"), "menu");
    await p.textClick("New terminal or workspace…", '[role="menuitem"]');
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog opened");
  };
  // Labels and segmented fades are 200 ms transitions: a shot taken on the DOM condition alone catches
  // them mid-flight (blank primary label, clipped segment text), so every shot waits for them to settle.
  const shot = (name) => new Promise((r) => setTimeout(r, 900)).then(() => p.screenshot()).then((png) => writeFileSync(`${shots}/${name}.png`, png));

  // Desktop: the four kinds, one dialog.
  await open();
  await p.until(() => !!document.querySelector("dialog[open] :is(input, select, button)[type=\"button\"], dialog[open] select, dialog[open] input"), "form fields");
  await shot(after ? "after-desktop-pane" : "before-desktop");
  if (after) {
    for (const kind of ["Space", "Tab", "Terminal"]) {
      const enabled = await p.eval((k) => ![...document.querySelectorAll('dialog[open] [role="radio"]')].find((b) => b.textContent.trim() === k)?.disabled, kind);
      if (!enabled) continue;
      await p.textClick(kind, 'dialog[open] [role="radio"]');
      await p.until((k) => document.querySelector(`dialog[open] [role="radio"][aria-checked="true"]`)?.textContent.includes(k), `${kind} checked`, 4000, kind);
      await shot(`after-desktop-${kind.toLowerCase()}`);
    }
    await p.textClick("Pane", 'dialog[open] [role="radio"]');
  } else {
    // The old select: walk its options for the four before-shots.
    await p.eval(() => {
      const s = document.querySelector("dialog[open] select");
      s.value = "tui-tab";
      s.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await shot("before-desktop-tab");
  }
  await p.key("\uE00C");
  await p.until(() => !document.querySelector("dialog[open]"), "closed");

  // Phone: the sheet.
  await p.viewport({ width: 390, height: 740 });
  await p.until(() => document.querySelector(".hv-workbench-shell")?.hasAttribute("data-compact"), "compact");
  await open();
  await p.until(() => !!document.querySelector("dialog[open] :is(input, select, button)[type=\"button\"], dialog[open] select, dialog[open] input"), "form fields");
  await shot(after ? "after-phone-sheet" : "before-phone");
  if (after) {
    // The tab strip "+" door with the kind on Pane, then the preview with a typed label.
    await p.key("\uE00C");
    await p.until(() => !document.querySelector('dialog[data-testid="hv-new-dialog"]'), "dialog element gone");
    await p.until(() => !document.querySelector(".hv-s5-tabstrip-plus")?.disabled, "tab + ready");
    await p.click(".hv-s5-tabstrip-plus");
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog from tab +");
    await p.textClick("Pane", 'dialog[open] [role="radio"]');
    await p.until(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent.includes("pane"), "preview");
    await shot("after-phone-pane-preview");
  }
  console.log(`shots written to ${shots}`);
  await p.close();
} finally {
  await browser?.close();
  bridge.close();
}
