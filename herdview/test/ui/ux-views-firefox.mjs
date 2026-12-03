// node test/ui/ux-views-firefox.mjs <isolated build>
//
// UX7 (SDD 2026-12-01 §2.7/§3.4/§3.8): the two views that answer "which pane is waiting" and "which
// host is alive", measured at both frames. What this file pins, beyond the behaviour the older
// suites already cover:
//   (a) Agents costs ≤ 300 words of `main` at 1440 (it was 786 before this slice);
//   (b) 0 `·` characters in `main` on either view — the model's join is drawn as a hairline (G63);
//   (c) the Agents view's kit Row (the Machines row) is 26 ± 1 px on a fine pointer and 40 ± 1 px
//       once the frame is a touch one; the panes themselves are v4 board cards;
//   (d) the Machines table carries three real `<th scope="col">` cells;
//   (e) contrast: no text leaf under 4.5:1 in either view, in both themes;
//   (f) the states §3.8 names: five skeleton rows while loading, one line + Open Workbench when
//       empty, a danger line + Check again when the host is down;
//   (g) the access contract: `<ul>`/`<li>` cards with one main `<button>` that folds the card and
//       opens its detail, a 2 px focus ring, and `⌘2`/`⌘3` reaching both views as hash routes.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);

const panes = [
  { pane_id: "pi-worker", label: "pi-worker", agent_status: "blocked" },
  { pane_id: "build", label: "build", agent_status: "blocked" },
  { pane_id: "start", label: "Start pane", agent_status: "idle" },
  { pane_id: "idle", label: "idle one", agent_status: "idle" },
].map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));

/** The two waiting panes are what a one-line list has to draw; a third stays confirmed and idle. */
function fakeTui(control) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    if (control.slow && method === "session.snapshot") return new Promise(() => {});
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "start", panes, workspaces: [{ workspace_id: "w", label: "sample-app" }],
      tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
    } } : method === "pane.read" ? { text: "Output\r\n$ " } : {};
    return rpc(method, params, scope);
  };
  return tui;
}

function fakeHc(control) {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  hc.rpc = (method, params, scope) => {
    // A host that has not answered yet: the inventory read simply never settles.
    if (control.slow && method === "terminal.list") return new Promise(() => {});
    if (method === "terminal.list") {
      hc.rpcError = control.unreachable ? new Error("Fixture hc snapshot failed") : null;
      hc.rpcResult = control.unreachable ? {} : {
        machines: [
          { id: "local-a", name: "Build", state: "connected", target: "local" },
          { id: "remote-b", name: "sample-app", state: "disconnected", target: "ssh" },
          { id: "remote-c", name: "spare", state: "unrecognized", target: "ssh" },
        ],
        terminals: control.empty ? [] : [
          { address: "same", name: "pi", on: "local-a", status: { state: "blocked", msg: "waiting on permission" } },
          { address: "other", name: "docs", on: "local-a", status: { state: "working" } },
        ],
      };
    } else {
      hc.rpcError = null;
      hc.rpcResult = {};
    }
    return rpc(method, params, scope);
  };
  return hc;
}

async function serve(browser, control) {
  const hc = fakeHc(control);
  const tui = fakeTui(control);
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const origin = `http://127.0.0.1:${bridge.server.address().port}/`;
  const page = await browser.page(origin, { width: 1440, height: 900 });
  await page.until(() => !!document.querySelector("main"), "app ready", 12_000);
  return { hc, tui, bridge, page, origin };
}

/** The chord both views own (§3.2): a keydown on window, the way App's own listener sees one. */
const chord = (page, key) => page.eval((key) => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key, metaKey: true, bubbles: true })), key);

const openAgents = async (page) => {
  await chord(page, "2");
  await page.until((sel) => !!document.querySelector(sel), "the Agents view", 8000, 'section[aria-label="Agents"]');
};
const openMachines = async (page) => {
  await chord(page, "3");
  await page.until((sel) => !!document.querySelector(sel), "the Machines view", 8000, 'section[aria-label="Machines"]');
};

/**
 * In-page audit of every visible text leaf: its size and its WCAG contrast against the first opaque
 * ancestor background. The same measurement `s8-shell-firefox.mjs` uses for the shell (UX1), scoped
 * to the view under test, so a new slice cannot quietly ship a 4.4:1 label.
 */
const audit = (page, theme) => page.eval(async (theme) => {
  document.documentElement.dataset.theme = theme;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await new Promise((done) => setTimeout(done, 300));
  const parse = (c) => {
    if (!c) return null;
    const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
    box.fillStyle = "#000"; box.fillStyle = c;
    const out = String(box.fillStyle);
    if (out.startsWith("#")) {
      const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7);
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
    }
    const m = out.match(/^rgba?\(([^)]+)\)$/);
    if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => Math.round(((Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)) * 100) / 100;
  // The first opaque background behind the leaf, with the translucent ones on the way composited over
  // it (03/12: the confluence primary is rgba(255,255,255,.9); skipping it measured the on-primary ink
  // against the page and called a white button 1.04:1).
  const bgOf = (el) => {
    const stack = [];
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (!c || c.a === 0) continue;
      stack.push(c);
      if (c.a >= 0.999) break;
    }
    let base = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 };
    if (base.a < 0.999) base = { ...base, a: 1 };
    for (const c of stack.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a), a: 1 };
    return base;
  };
  const where = (el) => el.tagName.toLowerCase() + ((el.className || "").toString().trim().split(/\s+/)[0] ? "." + String(el.className).trim().split(/\s+/)[0] : "");
  const leaves = [];
  for (const el of document.querySelector("main").querySelectorAll("*")) {
    if (el.closest(".xterm")) continue;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
    if (!/\p{L}|\p{N}/u.test((el.textContent || "").trim())) continue; /* icon-only */
    // A word the kit swaps in through `::after` (blueprint §14 A3: the vendor's English is set at
    // font-size 0 and the kit's word is the pseudo-element) is measured where it is drawn.
    let drawn = s;
    const after = parseFloat(s.fontSize) === 0 ? getComputedStyle(el, "::after") : null;
    if (after && after.content && after.content !== "none" && after.content !== "normal") drawn = after;
    const size = parseFloat(drawn.fontSize);
    const large = size >= 24 || (size >= 18.66 && (Number(drawn.fontWeight) || 400) >= 700);
    const fg = parse(drawn.color), bg = bgOf(el);
    leaves.push({ where: where(el) + (drawn === s ? "" : "::after"), size, c: fg && bg ? ratio(fg, bg) : null, need: large ? 3 : 4.5, text: el.textContent.trim().slice(0, 24), fg: drawn.color, bg: `rgb(${bg.r},${bg.g},${bg.b})` });
  }
  return {
    leaves: leaves.length,
    belowFloor: leaves.filter((l) => l.size < 10.95),
    contrastFails: leaves.filter((l) => l.c == null || l.c < l.need),
  };
}, theme);

/** What §2.7 accepts, measured on the rendered page rather than read off a stylesheet. */
const measure = (page, view) => page.eval((view) => {
  const main = document.querySelector("main");
  const root = document.querySelector(view === "agents" ? 'section[aria-label="Agents"]' : 'section[aria-label="Machines"]');
  // Agents v4: the panes are vendor board cards; the one kit Row left in this view is the Machines row.
  const rows = view === "agents" ? [...root.querySelectorAll('[data-testid="s4-machines"]')] : [];
  return {
    words: main.innerText.trim().split(/\s+/).filter(Boolean).length,
    // The vendor board's own state word ("Waiting for you ·") is not t() copy; it is left out.
    dots: ([...main.querySelectorAll("*")].filter((el) => !el.closest(".ui-aic__state-word"))
      .flatMap((el) => [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent))
      .join(" ").match(/·/g) ?? []).length,
    rowHeights: rows.map((row) => Math.round(row.getBoundingClientRect().height)),
    rowList: root.querySelector('[data-testid="agents4-board"] ul.ui-aic__cards')?.tagName ?? null,
    heads: [...document.querySelectorAll('section[aria-label="Machines"] th')].map((th) => `${th.getAttribute("scope")}:${th.textContent}`),
    overflow: main.scrollWidth - main.clientWidth,
  };
}, view);

/** `·` count in the Machines Status column (the Name cell's subtitle is a " · " join by design, 03/12). */
const statusColumnDots = (page) => page.eval(() => ([...document.querySelectorAll('section[aria-label="Machines"] tbody tr > td:nth-child(2)')]
  .flatMap((td) => [...td.querySelectorAll("*")].flatMap((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent))).join(" ").match(/·/g) ?? []).length);

const CARDS = '[data-testid="agents4-board"] li.ui-aic__card';

let browser;
try {
  browser = await firefox();
  const control = { unreachable: false, empty: false, slow: false };
  const { hc, tui, bridge, page } = await serve(browser, control);
  const needs = 'section[aria-label="Agents"]';

  await openAgents(page);
  await page.until((sel, cards) => document.querySelectorAll(`${sel} ${cards}[data-status="waiting"]`).length >= 2, "the waiting cards", 8000, needs, CARDS);
  // §13.3: each view is a route of its own, so Back and a shared link land on it.
  assert.equal(await page.eval(() => location.hash), "#/agents", "⌘2 lands on #/agents");

  // ---- (a)(b)(c) the desktop frame ----
  const desktop = await measure(page, "agents");
  assert.ok(desktop.words <= 300, `Agents costs ≤ 300 words of main at 1440, got ${desktop.words}`);
  assert.equal(desktop.dots, 0, "no middle-dot string of the app's own survives in main (G63)");
  assert.equal(desktop.rowHeights.length, 1, "the Machines row is the view's one kit Row");
  assert.deepEqual(desktop.rowHeights.filter((h) => Math.abs(h - 26) > 1), [], `the Machines row is 26 ± 1 px (kit Row), got ${JSON.stringify(desktop.rowHeights)}`);
  assert.equal(desktop.rowList, "UL", "each lane's cards are a <ul>");
  assert.equal(desktop.overflow, 0, "the view never scrolls sideways");

  // A card is one main button inside its <li>; a waiting card says its word, not only its colour.
  const cardFacts = await page.eval((sel, cards) => [...document.querySelectorAll(`${sel} ${cards}[data-status="waiting"]`)].map((card) => {
    const button = card.querySelector(".ui-aic__card-main");
    return {
      insideLi: button?.closest("li") === card,
      title: card.querySelector(".ui-aic__title")?.textContent.trim() ?? "",
      word: card.querySelector(".ui-aic__state-word")?.textContent ?? "",
      expanded: button?.getAttribute("aria-expanded"),
    };
  }), needs, CARDS);
  for (const card of cardFacts) {
    assert.equal(card.insideLi, true, "the card's main button sits inside its <li>");
    assert.ok(card.title.length > 0, "every card has a title");
    assert.match(card.word, /Waiting for you/, `a waiting card says the word, not only the colour: ${card.word}`);
    assert.equal(card.expanded, "false", "cards start folded");
  }
  // Pressing a card folds it open and opens the detail panel instead of opening a pane (Open is the write).
  await page.eval((sel, cards) => document.querySelector(`${sel} ${cards}[data-status="waiting"] .ui-aic__card-main`)?.click(), needs, CARDS);
  await page.until((sel, cards) => document.querySelector(`${sel} ${cards}[data-status="waiting"] .ui-aic__card-main`)?.getAttribute("aria-expanded") === "true"
    && !!document.querySelector('[data-testid="agents4-detail"] [data-testid="s4-detail"]'), "the card opens its detail", 4000, needs, CARDS);
  const detail = await page.eval(() => document.querySelector('[data-testid="s4-detail"]')?.innerText.replace(/\s+/g, " ") ?? "");
  assert.match(detail, /Needs you/, `the detail is where the state and the wait live: ${detail}`);
  assert.equal(/·/.test(detail), false, "the detail panel prints no middle dot either");
  await page.textClick("Close details");
  await page.until(() => !document.querySelector('[data-testid="s4-detail"]'), "Close details closes the panel", 4000);

  // Dropped: ↑↓ between rows — the vendor board has no arrow-key walk between cards. What it does
  // own: Escape on an open card folds it and leaves the focus on that card's main button.
  await page.eval((sel, cards) => {
    const main = document.querySelector(`${sel} ${cards}[data-status="waiting"] .ui-aic__card-main`);
    main.focus();
    main.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  }, needs, CARDS);
  await page.until((sel, cards) => {
    const main = document.querySelector(`${sel} ${cards}[data-status="waiting"] .ui-aic__card-main`);
    return main?.getAttribute("aria-expanded") === "false" && document.activeElement === main;
  }, "Escape folds the card and keeps the focus on it", 4000, needs, CARDS);

  // (d) the Machines table: three real column headers, no sideways scroll.
  await openMachines(page);
  await page.until((sel) => !!document.querySelector(`${sel} table`), "the Machines table", 8000, 'section[aria-label="Machines"]');
  assert.equal(await page.eval(() => location.hash), "#/machines", "⌘3 lands on #/machines");
  const machines = await measure(page, "machines");
  assert.deepEqual(machines.heads, ["col:Name", "col:Status", "col:Panes"], `three <th scope="col"> cells: ${JSON.stringify(machines.heads)}`);
  // 03/12 (04e6ce55, a1f93dbc): the Name cell's second line is a " · "-joined subtitle by design
  // ("backend · đường nối · phiên bản · quy mô"); the Status column stays one state phrase.
  const statusDots = await statusColumnDots(page);
  assert.equal(statusDots, 0, "no middle-dot string in the Machines Status column");
  assert.equal(machines.overflow, 0, "the table fits the frame");
  const status = await page.eval(() => [...document.querySelectorAll('section[aria-label="Machines"] tr[data-kind]')]
    .map((row) => ({ kind: row.dataset.kind, health: row.dataset.health, text: row.innerText.replace(/\s+/g, " ") })));
  // 03/12 (04e6ce55): a row is a machine node — `herdr` (a Herdr machine, the local bridge here) or
  // `fleet` (a herdr-core) — or `gate`; its trust is `data-health`.
  assert.ok(status.length >= 1 && status.some((row) => (row.kind === "herdr" || row.kind === "fleet") && row.health === "online"), `the roster draws the connected host: ${JSON.stringify(status)}`);
  assert.ok(status.some((row) => /\b(Online|Unverified)\b/.test(row.text)), "a host's trust is a word, never a colour alone");
  // A machine's own page is a route too (#/machines/<id>), and its Back returns to the table.
  await page.click('[data-testid="s6-row-detail"]');
  await page.until(() => !!document.querySelector('[data-testid="x4-detail"]') && location.hash.startsWith("#/machines/"), "the machine page and its route", 6000);
  await page.click('[data-testid="x4-detail-back"]');
  await page.until(() => !!document.querySelector('section[aria-label="Machines"] table') && location.hash === "#/machines", "Back returns to the table", 6000);
  // An inventory this browser has not confirmed is "Unverified" in words: the hc machine that
  // `unrecognized` as its target has no confirmed group until the source is current.
  await openAgents(page);
  // S3b: the inventory is one row here; its unconfirmed machines are the Machines view's subject.
  const machinesRow = await page.until(() => {
    const row = document.querySelector('[data-testid="s4-machines"]');
    return row ? row.innerText.replace(/\s+/g, " ") : null;
  }, "the Agents view's Machines row", 6000);
  assert.match(machinesRow, /Machines/, `the Agents view keeps the inventory to one row: ${machinesRow}`);
  assert.doesNotMatch(machinesRow, /local-hc|wR:/, "no machine address in the row");
  // ⌘2/⌘3 are the two views' own chords (§3.2): each one lands, from either view.
  await chord(page, "2");
  await page.until(() => !!document.querySelector('section[aria-label="Agents"]'), "⌘2 returns to Agents", 4000);
  await chord(page, "3");
  await page.until(() => !!document.querySelector('section[aria-label="Machines"]'), "⌘3 returns to Machines", 4000);

  // (e) contrast, both themes, and the 11 px floor (UX1/G75) still holds on both views.
  for (const view of ["machines", "agents"]) {
    if (view === "agents") await openAgents(page);
    await page.until(() => !!document.querySelector('section[aria-label="Agents"], section[aria-label="Machines"]'), "view ready", 4000);
    for (const theme of ["dark", "light"]) {
      const seen = await audit(page, theme);
      assert.ok(seen.leaves > 5, `${view} ${theme}: the audit found text to measure (${seen.leaves})`);
      assert.deepEqual(seen.belowFloor, [], `${view} ${theme}: every text leaf is at least 11 px`);
      assert.deepEqual(seen.contrastFails, [], `${view} ${theme}: no text below 4.5:1`);
    }
  }
  await page.eval(() => { delete document.documentElement.dataset.theme; });

  // (g) the focus ring is the 2 px recipe, on the card's main button.
  await openAgents(page);
  const ring = await page.eval((sel) => {
    const button = document.querySelector(`${sel} .ui-aic__card-main`);
    button.focus();
    const s = getComputedStyle(button);
    return { width: s.outlineWidth, style: s.outlineStyle, color: s.outlineColor };
  }, needs);
  assert.equal(ring.width, "2px", `the card's ring is 2 px, got ${ring.width}`);
  assert.equal(ring.style, "solid", "the ring is a solid rule");

  // ---- (c) the phone frame: a 40 px Machines row on a touch frame, still no middle dot, no sideways scroll ----
  const phone = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector("main"), "phone app", 12_000);
  await openAgents(phone);
  await phone.until((sel, cards) => document.querySelectorAll(`${sel} ${cards}[data-status="waiting"]`).length >= 2, "phone cards", 8000, needs, CARDS);
  // The row density follows the pointer, not the width: force the touch density the app will.
  await phone.eval(() => { document.documentElement.dataset.touch = "1"; });
  const mobile = await measure(phone, "agents");
  assert.deepEqual(mobile.rowHeights.filter((h) => Math.abs(h - 40) > 1), [], `the touch Machines row is 40 ± 1 px, got ${JSON.stringify(mobile.rowHeights)}`);
  assert.equal(mobile.dots, 0, "no middle dot on a phone either");
  assert.equal(mobile.overflow, 0, "the phone view never scrolls sideways");
  await openMachines(phone);
  await phone.until((sel) => !!document.querySelector(`${sel} table`), "the phone table", 8000, 'section[aria-label="Machines"]');
  const phoneMachines = await measure(phone, "machines");
  assert.deepEqual(phoneMachines.heads, ["col:Name", "col:Status", "col:Panes"], "the phone table keeps its three column headers");
  assert.equal(await statusColumnDots(phone), 0, "no middle dot in the phone table's Status column");
  assert.equal(phoneMachines.overflow, 0, "the phone table fits 390 px");
  assert.deepEqual(phone.err(), []);
  await phone.close();

  // ---- (f) the loading state: five Row-sized skeletons before the first snapshot (§3.8) ----
  // A separate host that never answers its inventory: the view has to say "loading", not "empty".
  const stalled = await serve(browser, { unreachable: false, empty: false, slow: true });
  const slow = stalled.page;
  await openAgents(slow);
  const skeleton = await slow.until(() => {
    const box = document.querySelector('[data-testid="s4-loading"]');
    if (!box) return null;
    const rows = [...box.children];
    const heights = rows.map((row) => Math.round(row.getBoundingClientRect().height));
    return { rows: rows.length, heights, busy: box.getAttribute("role") === "status" };
  }, "the loading skeleton", 12_000);
  assert.equal(skeleton.rows, 5, `§3.8 names five skeleton rows, got ${skeleton.rows}`);
  assert.deepEqual(skeleton.heights.filter((h) => Math.abs(h - 26) > 1), [], `each skeleton row is Row-sized: ${JSON.stringify(skeleton.heights)}`);
  assert.equal(skeleton.busy, true, "the list says it is busy while it loads");
  assert.equal(await slow.eval((cards) => document.querySelectorAll(`${cards}[data-status="waiting"]`).length, CARDS), 0, "a skeleton is never a made-up waiting card");
  assert.deepEqual(slow.err(), []);
  await slow.close();
  stalled.bridge.close();

  // ---- (f) the states §3.8 names ----
  // First the empty state: drop every pane from both fixtures and read a confirmed snapshot with none.
  panes.length = 0;
  control.empty = true;
  await page.navigate(`http://127.0.0.1:${bridge.server.address().port}/`);
  await page.until(() => !!document.querySelector("main"), "app with no pane", 12_000);
  await openAgents(page);
  await page.until((sel) => !!document.querySelector(`${sel} [data-testid="s4-empty"]`), "the empty line", 10_000, needs);
  const emptyLine = await page.eval((sel) => document.querySelector(`${sel} [data-testid="s4-empty"]`)?.innerText.replace(/\s+/g, " ") ?? "", needs);
  assert.match(emptyLine, /No agent is running/, `the empty state is one line: ${emptyLine}`);
  assert.match(emptyLine, /Open Workbench/, "with its one action");
  assert.equal(await page.eval((sel, cards) => document.querySelectorAll(`${sel} ${cards}`).length, needs, CARDS), 0, "and no made-up card beside it");

  // The empty state's one action goes somewhere: the Workbench.
  await page.eval((sel) => document.querySelector(`${sel} [data-testid="s4-empty"] button`)?.click(), needs);
  // The Workbench is the view's own place, drawn whether or not a pane is open to fill it.
  await page.until(() => !!document.querySelector(".hv-explorer-handle") && !document.querySelector('section[aria-label="Agents"]'),
    "Open Workbench lands on the Workbench", 6000);
  assert.deepEqual(page.err(), []);

  // Then the error state: this page loses its bridge, so the view stops claiming anything and
  // offers exactly one action (§3.8: a danger line + Check again).
  bridge.close();
  // The chord is local state, so the view can be re-opened after the host is gone — which is exactly
  // the situation the error line is for.
  await openAgents(page);
  await page.until((sel) => !!document.querySelector(`${sel} [data-testid="s4-error"]`), "the error line", 25_000, needs);
  const errorLine = await page.eval((sel) => document.querySelector(`${sel} [data-testid="s4-error"]`)?.innerText.replace(/\s+/g, " ") ?? "", needs);
  assert.match(errorLine, /Not connected|Reconnecting/, `the error names the connection: ${errorLine}`);
  assert.match(errorLine, /Agents come back when the connection does/, `and says nothing below is a current claim: ${errorLine}`);
  assert.match(errorLine, /Check again/, "and one action: Check again");
  assert.equal(await page.eval((sel) => document.querySelectorAll(`${sel} [data-testid="s4-error"] button`).length, needs), 1, "exactly one action");
  assert.equal(await page.eval((sel, cards) => document.querySelectorAll(`${sel} ${cards}`).length, needs, CARDS), 0, "no card survives a dead connection");
  assert.deepEqual(page.err(), []);

  await page.close();

  // The read scope promise still holds: neither view writes anything.
  const writes = [...hc.rpcCalls, ...tui.rpcCalls].filter(({ scope }) => scope !== "read");
  assert.deepEqual(writes, [], "a read connection sends no write");
  for (const backend of [hc, tui]) {
    assert.deepEqual(backend.inputs, []);
    assert.deepEqual(backend.resizes, []);
    assert.deepEqual(backend.focuses, []);
  }
  console.log(`Firefox ${browser.ver}: UX7 views — Agents ≤ 300 words, 0 middle dots, 26/40 px Machines row, one main button per card, three scoped columns, contrast dark+light, the §3.8 states, Open Workbench`);
} finally {
  await browser?.close();
}
