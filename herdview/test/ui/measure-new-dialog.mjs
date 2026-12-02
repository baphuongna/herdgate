// S2e measured facts for the one "New…" dialog, before and after the slice.
// node test/ui/measure-new-dialog.mjs <build-dir> [before]
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const dist = resolve(process.argv[2]);
const before = process.argv[3] === "before";

// One Herdr session: a space, a named tab, two panes — a writable pane is focused.
const tui = new FakeBackend("tui");
const splits = [];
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
  if (method === "pane.split") { splits.push(params); tui.rpcResult = { pane_id: "p3" }; }
  tui.rpcResult = method === "session.snapshot" ? { snapshot } : method === "pane.read" ? { text: "$ " } : {};
  return rpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "act", token: null, loopback: true });
const { server } = bridge;
server.listen(0, "127.0.0.1");
let browser;
try {
  await once(server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${server.address().port}/`, { width: 1440, height: 900 });
  await p.until(() => !!document.querySelector(".xterm-rows"), "terminal drew");
  const openFromMenu = async () => {
    await p.click('button[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.innerText.trim() === "New terminal or workspace…"), "menu");
    await p.textClick("New terminal or workspace…", '[role="menuitem"]');
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog opened");
  };
  const panel = () => document.querySelector("dialog[open] .ui-dlgc__panel");
  const facts = {};

  // Desktop: width, kind control, one dialog while switching kinds.
  await openFromMenu();
  await p.until(() => !!document.querySelector("dialog[open] select, dialog[open] [role=radiogroup]"), "kind control");
  await new Promise((r) => setTimeout(r, 450));
  facts.desktopWidth = await p.eval(() => Math.round(document.querySelector("dialog[open] .ui-dlgc__panel")?.getBoundingClientRect().width ?? 0));
  facts.dialogClass = await p.eval(() => document.querySelector("dialog[open]")?.className);
  facts.kindSelects = await p.eval(() => document.querySelectorAll("dialog[open] select").length);
  if (!before) {
    facts.segmented = await p.eval(() => {
      const group = document.querySelector('dialog[open] [data-testid="hv-new-kind"] [role="radiogroup"]');
      return group ? { role: group.getAttribute("role"), options: [...group.querySelectorAll('[role="radio"]')].map((b) => [b.textContent.trim(), b.getAttribute("aria-checked")]) } : null;
    });
    facts.dialogCount = await p.eval(() => document.querySelectorAll("dialog[open]").length);
    for (const kind of ["Space", "Tab", "Terminal", "Pane"]) {
      const enabled = await p.eval((k) => ![...document.querySelectorAll('dialog[open] [role="radio"]')].find((b) => b.textContent.trim() === k)?.disabled, kind);
      if (!enabled) continue;
      await p.textClick(kind, 'dialog[open] [role="radio"]');
      await p.until((k) => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes(k), `${kind} checked`, 3000, kind);
    }
    facts.dialogCountAfterSwitch = await p.eval(() => document.querySelectorAll("dialog[open]").length);
    facts.preview = await p.eval(() => document.querySelector('dialog[open] [data-testid="hv-new-preview"]')?.textContent ?? null);
  }
  await p.key("\uE00C");
  await p.until(() => !document.querySelector("dialog[open]"), "closed");

  // Phone: sheet vs dialog, and the taps to create a pane from the Workbench.
  await p.viewport({ width: 390, height: 740 });
  await p.until(() => document.querySelector(".hv-workbench-shell")?.hasAttribute("data-compact"), "compact");
  let taps = 0;
  const t0 = Date.now();
  if (before) {
    await p.click('button[aria-label="Herdview menu"]'); taps++;
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.innerText.trim() === "New terminal or workspace…"), "menu");
    await p.textClick("New terminal or workspace…", '[role="menuitem"]'); taps++;
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog opened");
    await p.until(() => document.querySelector("dialog[open] select")?.value === "tui-pane", "Pane default");
    facts.phoneSheetClass = await p.eval(() => document.querySelector("dialog[open]")?.className);
    facts.phonePanelHeight = await p.eval(() => Math.round(document.querySelector("dialog[open] .ui-dlgc__panel")?.getBoundingClientRect().height ?? 0));
    await p.textClick("Create", 'dialog[open] button'); taps++;
  } else {
    await p.until(() => !document.querySelector(".hv-s5-tabstrip-plus")?.disabled, "tab + ready");
    await p.click(".hv-s5-tabstrip-plus"); taps++;
    await p.until(() => !!document.querySelector("dialog[open]"), "dialog from tab +");
    await p.until(() => !!document.querySelector('dialog[open] [data-testid="hv-new-kind"]'), "kind control");
    facts.phoneSheetClass = await p.eval(() => document.querySelector("dialog[open]")?.className);
    facts.phonePanelHeight = await p.eval(() => Math.round(document.querySelector("dialog[open] .ui-dlgc__panel")?.getBoundingClientRect().height));
    // The tab strip door opens on Tab; the pane needs one segment tap. Still ≤ 3 taps.
    await p.textClick("Pane", 'dialog[open] [role="radio"]'); taps++;
    await p.until(() => document.querySelector('dialog[open] [role="radio"][aria-checked="true"]')?.textContent.includes("Pane"), "Pane checked");
    await p.textClick("Create Pane", 'dialog[open] button'); taps++;
  }
  
  const splitDeadline = Date.now() + 8000;
  while (splits.length === 0 && Date.now() < splitDeadline) await new Promise((r) => setTimeout(r, 50));
  facts.splitArrived = splits.length === 1;
  facts.phoneTapsPane = taps;
  facts.phoneMsPane = Date.now() - t0;
  console.log(JSON.stringify(facts, null, 2));
  await p.close();
} finally {
  await browser?.close();
  bridge.close();
}
