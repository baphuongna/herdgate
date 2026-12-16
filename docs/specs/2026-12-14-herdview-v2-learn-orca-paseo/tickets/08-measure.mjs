// learn-08 step 1 — measure, before any change: does the sidebar's tree survive a route change (its DOM node, the
// filter text, a collapsed space, its scroll), and what are the header / toolbar / body heights and gutters of Needs
// you, Machines and Activity at 1440 and 390. One-off: `node /tmp/hv-learn-08-measure.mjs` from herdview_v2.
import { setTimeout as delay } from "node:timers/promises";
import { firefox, PRESETS } from "/home/bom/source/herdgate-learn/herdview_v2/test/ui/firefox.mjs";
import { startApp } from "/home/bom/source/herdgate-learn/herdview_v2/test/helpers.ts";

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }, { workspace_id: "w2", label: "herdview_v2" }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "kit-first", focused: true }],
  panes: [
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "kit-first", focused: true, cwd: "/repo/herdgate" },
    { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p2", label: "tests", cwd: "/repo/herdgate/v2" },
    { workspace_id: "w2", tab_id: "t1", pane_id: "w2:p1", label: "docs", cwd: "/repo/docs" },
  ],
  agents: [
    { pane_id: "w1:p1", agent: "claude", app: "claude", agent_status: "blocked", msg: "Run npm test?" },
    { pane_id: "w1:p2", agent: "codex", app: "codex", agent_status: "working", msg: "Running unit tests" },
  ],
  layouts: [],
};

const app = await startApp({ fixture: "fake", seedTui: (tui) => { tui.rpcHandler = (method) => (method === "session.snapshot" ? { snapshot } : null); } });
const browser = await firefox({});

const PAGES = {
  "/w": "workbench",
  "/needs-you": "needs",
  "/machines": "machines",
  "/activity": "activity",
};

async function walk(width, height, phone) {
  const page = await browser.page(`${app.url}/w`, { width, height }, { dpr: phone ? PRESETS.phone.dpr : PRESETS.desktop.dpr, firstRun: true });
  await page.until(() => !!document.querySelector('[data-testid="shell-pane-row"]'), "the tree", 20000);
  await delay(500);
  // Open the phone drawer for the tree.
  if (phone) { await page.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click()); await delay(400); }
  const heights = {};
  const measure = (key) => page.eval((key) => {
    const root = document.querySelector('[data-testid="shell-content"]') ?? document.querySelector("main") ?? document.body;
    const h1 = root.querySelector("h1");
    const header = h1 ? h1.closest("header") ?? h1.parentElement : null;
    const scroller = [...root.querySelectorAll("*")].find((el) => { const s = getComputedStyle(el); return (s.overflowY === "auto" || s.overflowY === "scroll") && el.clientHeight > 200; });
    const toolbar = root.querySelector('[data-testid="agents-lane-filter"], [data-testid="machines-filter"], [data-testid="insights-range"], [role="toolbar"]');
    const first = scroller ? scroller.querySelector("article, [role=\"row\"], button, li, section > div") : null;
    const r = (el) => (el ? Math.round(el.getBoundingClientRect().height * 100) / 100 : null);
    return {
      key,
      header: r(header), headerTag: header?.tagName ?? null,
      toolbar: r(toolbar), toolbarTag: toolbar?.tagName ?? null,
      body: scroller ? r(scroller) : null,
      bodyPadX: scroller ? `${getComputedStyle(scroller).paddingLeft}/${getComputedStyle(scroller).paddingRight}` : null,
      gutterLeft: scroller && first ? Math.round(first.getBoundingClientRect().left - scroller.getBoundingClientRect().left) : null,
      firstPadLeft: first ? getComputedStyle(first).paddingLeft : null,
    };
  }, key);
  const out = { viewport: `${width}x${height}`, pages: {} };
  // The probe: an expando on the tree node, text in the filter, a collapsed machine, a scroll.
  await page.eval(() => {
    const tree = document.querySelector('[data-testid="explorer-tree"]');
    tree.__probe = "kept";
    const filter = document.querySelector('[data-testid="explorer-filter"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(filter, "p");
    filter.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await delay(300);
  const space = '[data-testid="shell-space-row"]';
  if (await page.eval((sel) => !!document.querySelector(sel), space)) { await page.click(space); await delay(200); }
  const before = await page.eval(() => ({
    filter: document.querySelector('[data-testid="explorer-filter"]')?.value,
    spaceExpanded: document.querySelector('[data-testid="shell-space-row"]')?.getAttribute("aria-expanded"),
    treeScrollTop: document.querySelector('[data-testid="explorer-tree"]')?.parentElement?.scrollTop ?? null,
    treeScrollable: (() => { const p = document.querySelector('[data-testid="explorer-tree"]')?.parentElement; return p ? p.scrollHeight > p.clientHeight : null; })(),
  }));
  for (const [path, key] of Object.entries(PAGES)) {
    if (path === "/w") {
      if (phone) { await page.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click()); await delay(300); }
      await page.eval(() => document.querySelector('[data-testid="shell-pane-row"]').click());
    } else if (phone) {
      await page.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click()); await delay(300);
      const id = { "/needs-you": "shell-needs-you", "/machines": "shell-machines-list", "/activity": "shell-activity" }[path];
      await page.eval((sel) => document.querySelector(`[data-testid="${sel}"]`).click(), id);
    } else {
      const id = { "/needs-you": "shell-needs-you", "/machines": "shell-machines-list", "/activity": "shell-activity" }[path];
      await page.eval((sel) => document.querySelector(`[data-testid="${sel}"]`).click(), id);
    }
    await page.until((p) => location.pathname === p || (p === "/w" && location.pathname.startsWith("/w")), `at ${path}`, 10000, path);
    await delay(700);
    out.pages[key] = await measure(key);
    if (phone && path !== "/w") { out.pages[key].drawer = await page.eval(() => !!document.querySelector('.ui-as-app[data-drawer]')); }
  }
  if (phone) { await page.eval(() => document.querySelector('[data-testid="shell-sidebar-toggle"]').click()); await delay(400); }
  const after = await page.eval(() => ({
    probe: document.querySelector('[data-testid="explorer-tree"]')?.__probe ?? null,
    filter: document.querySelector('[data-testid="explorer-filter"]')?.value,
    spaceExpanded: document.querySelector('[data-testid="shell-space-row"]')?.getAttribute("aria-expanded"),
    treeScrollTop: document.querySelector('[data-testid="explorer-tree"]')?.parentElement?.scrollTop ?? null,
  }));
  out.tree = { before, after };
  await page.close();
  return out;
}

try {
  const desktop = await walk(1440, 900, false);
  const phone = await walk(390, 844, true);
  console.log(JSON.stringify({ desktop, phone }, null, 1));
} finally {
  await browser.close();
  await app.close();
}
