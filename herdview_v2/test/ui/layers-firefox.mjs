// learn-orca-paseo-4 ticket 03 — the layer stack (S3): round 1 measured two layers open at once on the phone
// (the palette and New over the still-open drawer); round 2 is the one layer stack (src/lib/client/layer-stack.ts),
// and this suite now holds the law. Steps as in round 1: On a phone (390 × 844) over the real
// bridge with a fake Herdr: open the drawer, then the palette from inside it, then the chat sheet, then the pane
// menu; after each step list every layer that is open (`inert` false and a rect inside the frame). Then rotate to
// 844 × 390 with a layer open and list again. The suite's assertion is the ticket's law: "exactly one layer open
// after every sequence" (round 2 — the stack — is built only if this finds two, or a half-way layer after the turn).
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";
import { startApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

/** Wait before listing: a layer transition (the drawer slide) must be over. */
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const SHOTS = process.env.HV_LEARN_SHOTS ?? "/tmp/hv-learn4-03/shots";
mkdirSync(SHOTS, { recursive: true });

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "idle", msg: "" }],
  layouts: [],
};
const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return { agents: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const origOpen = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await origOpen(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

/** Every layer that is open right now: not inert, with a box, and whether that box sits inside the frame. */
const LAYERS = () => {
  const frame = document.documentElement.getBoundingClientRect();
  const describe = (el, name) => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      name,
      inert: el.inert === true || el.hasAttribute("inert"),
      box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      inside: r.left >= frame.left - 1 && r.top >= frame.top - 1 && r.right <= frame.right + 1 && r.bottom <= frame.bottom + 1,
      shown: r.width > 1 && r.height > 1 && style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0",
    };
  };
  const found = [];
  const seen = new Set();
  const add = (el, name) => { if (el && !seen.has(el)) { seen.add(el); found.push(describe(el, name)); } };
  add(document.querySelector("aside"), "drawer(aside)");
  // the kit's Dialog is a native <dialog> (showModal: the page behind is inert; `data-contained` = not modal)
  for (const dialog of document.querySelectorAll("dialog[open], [role='dialog']")) {
    add(dialog, `dialog:${dialog.dataset.testid ?? dialog.getAttribute("aria-label") ?? "?"}${dialog.hasAttribute("data-contained") ? " (contained)" : ""}`);
  }
  for (const el of document.querySelectorAll('[role="menu"]')) add(el, el.dataset.testid ?? "menu");
  // triggers (the pane menu's button, the composer's ⋯) are not layers
  for (const el of document.querySelectorAll("button, [role='button']")) seen.add(el);
  return { frame: [Math.round(frame.width), Math.round(frame.height)], open: found.filter((layer) => !layer.inert && layer.shown), all: found };
};

// Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes).
const browser = await firefox();
try {
  const p = await browser.page(`${app.url}/w`, { width: 390, height: 844 }, { firstRun: true, dpr: 3 });
  await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); localStorage.setItem("herdview.pref.s2.theme", "dark"); });
  await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
  await p.until(() => !!document.querySelector('[data-testid="shell-sidebar-toggle"]'), "the drawer toggle", 15000);
  await p.until(() => !!document.querySelector('[data-testid="workbench-pane-menu"]'), "the pane menu button", 15000);

  const steps = [];
  const list = async (step) => { await sleep(450); const layers = await p.eval(LAYERS); steps.push({ step, ...layers }); return layers; };
  const settled = (layers, label) => assert.ok(layers.open.every((layer) => layer.inside), `${label}: a layer outside the frame ${JSON.stringify(layers.open)}`);

  settled(await list("rest"), "rest");
  await p.eval(() => { document.querySelector('[data-testid="shell-sidebar-toggle"]').click(); });
  const drawer = await list("drawer open");
  settled(drawer, "drawer");
  writeFileSync(join(SHOTS, "layers-390-drawer.png"), await p.screenshot());

  // the palette from inside the drawer (its button lives in the sidebar's footer)
  await p.eval(() => { document.querySelector('[data-testid="shell-palette-open"]').click(); });
  const palette = await list("palette from the drawer");
  settled(palette, "palette");
  writeFileSync(join(SHOTS, "layers-390-palette.png"), await p.screenshot());
  await p.key("\uE00C"); // Escape closes the palette
  const afterPalette = await list("after Escape");

  // New (the + in the drawer's header) from inside the drawer
  await p.eval(() => { document.querySelector('[data-testid="shell-sidebar-toggle"]').click(); });
  await list("drawer open again");
  await p.eval(() => { document.querySelector('[data-testid="shell-new-open"]').click(); });
  const newDialog = await list("New from the drawer");
  const newDiag = await p.eval(() => ({ newDialog: !!document.querySelector('dialog[open][data-testid="shell-new"]'), native: document.querySelectorAll("dialog[open]").length }));
  settled(newDialog, "New");
  writeFileSync(join(SHOTS, "layers-390-new.png"), await p.screenshot());
  await p.key("\uE00C");
  const afterNew = await list("after Escape (New)");
  if (afterNew.open.some((layer) => layer.name === "drawer(aside)")) { await p.key("\uE00C"); await list("drawer closed by Escape"); }
  console.log(`New diag: ${JSON.stringify(newDiag)}`);

  // the composer's ⋯ menu, then "Session tools" (the chat sheet) from it
  // the terminal view's composer (the chat view has its own)
  await p.eval(() => { document.querySelector('[data-testid="workbench-view-terminal"]')?.click(); });
  await list("terminal view");
  await p.eval(() => { document.querySelector('[data-testid="workbench-phone-keyboard"]').click(); });
  await p.until(() => !!document.querySelector('[data-testid="workbench-chat-row"] button'), "the composer's row (⌨ opens the input)", 8000);
  await list("input open");
  await p.eval(() => { document.querySelector('[data-testid="workbench-chat-row"] button')?.click(); });
  const composerMenu = await list("composer menu");
  settled(composerMenu, "composer menu");
  await p.eval(() => { [...document.querySelectorAll('[role="menuitem"]')].find((item) => /Session tools/.test(item.textContent ?? ""))?.click(); });
  const chat = await list("chat sheet");
  settled(chat, "chat sheet");
  writeFileSync(join(SHOTS, "layers-390-chat.png"), await p.screenshot());

  // the pane menu while the chat sheet is open: the header's button, if it can still be reached
  await p.eval(() => { document.querySelector('[data-testid="workbench-pane-menu"]').click(); });
  const menu = await list("pane menu over the chat sheet");
  settled(menu, "pane menu");

  // rotate with whatever is open
  await p.viewport({ width: 844, height: 390 });
  const turned = await list("turned to 844×390");
  settled(turned, "after the turn");
  writeFileSync(join(SHOTS, "layers-844x390.png"), await p.screenshot());
  await p.viewport({ width: 390, height: 844 });
  const back = await list("turned back");
  settled(back, "after the turn back");

  // Back (history.back()) closes exactly one layer: the drawer alone, then the palette over where the drawer was
  await p.key("\uE00C");
  await list("sheet closed by Escape");
  await p.eval(() => { document.querySelector('[data-testid="shell-sidebar-toggle"]').click(); });
  await list("drawer for Back");
  await p.eval(() => history.back());
  const afterBack1 = await list("after Back (drawer)");
  assert.equal(afterBack1.open.length, 0, "Back closed the drawer");
  await p.eval(() => { document.querySelector('[data-testid="shell-sidebar-toggle"]').click(); });
  await p.eval(() => { document.querySelector('[data-testid="shell-palette-open"]').click(); });
  const paletteAgain = await list("palette over the drawer (the stack's test)");
  writeFileSync(join(SHOTS, "layers-390-palette-after.png"), await p.screenshot());
  await p.eval(() => history.back());
  const afterBack2 = await list("after Back (palette)");
  assert.equal(afterBack2.open.length, 0, "one Back: nothing left open (the drawer was closed when the palette opened)");

  await p.close();
  const summary = steps.map((entry) => `${entry.step}: [${entry.open.map((layer) => `${layer.name}${layer.inside ? "" : " OUTSIDE"}${layer.name.includes("dialog") || layer.name.includes("menu") || layer.name.includes("sheet") ? "" : ""}`).join(", ")}]`);
  console.log(JSON.stringify({ verified: "layers", steps: steps.map((entry) => ({ step: entry.step, open: entry.open.map((layer) => layer.name) })) }));
  for (const line of summary) console.log(line);
  const twoOpen = steps.filter((entry) => entry.open.length >= 2).map((entry) => entry.step);
  console.log(`layers: two-or-more open at: ${twoOpen.length ? twoOpen.join(" | ") : "none"}`);
  assert.equal(twoOpen.length, 0, `two layers open at once: ${twoOpen.join(", ")}`);
  const paletteStep = steps.find((entry) => entry.step === "palette from the drawer");
  assert.deepEqual(paletteStep.open.map((layer) => layer.name), ["dialog:shell-palette"], "the palette opened over the drawer: only the palette is open");
  const newStep = steps.find((entry) => entry.step === "New from the drawer");
  assert.deepEqual(newStep.open.map((layer) => layer.name), ["dialog:shell-new"], "New over the drawer: only New is open");
  console.log("layers ok");
} finally {
  await browser.close();
  await app.close();
}
