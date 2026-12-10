// Before/after shots for the TavrixUI rebuild (2026-12-10): every Herdview view on an isolated bridge with
// the suites' own fake backends (test/helpers.ts FakeBackend; the fixture shapes follow ux-views-firefox.mjs,
// s4-agents-firefox.mjs and release-firefox.mjs). Nothing here touches a real backend.
//
//   node docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/shots.mjs <build dir> <before|after> [out dir]
//
// Writes <out>/<view>-<label>-<width>x<height>.png (default out: /tmp/hv-ui-rebuild/shots).
// HV_SHOTS_SLOW_CHUNKS=<ms> holds the four lazy view chunks (AgentsView/MachinesView/InsightsView/CatalogView)
// for <ms> before the bridge answers, so the Suspense fallback is on screen long enough to be shot
// (`skeleton-<view>-…`); HV_SHOTS_ONLY=a,b limits the shots to those view names.
// Frame sizes: desktop 1440×900 (preset `desktop`), phone 390×844 coarse (preset `phone`, size overridden
// as the brief asks for 390×844), landscape 844×390 coarse for the shell. `catalog-docs-…` is the Catalog with
// `button` open (03-catalog-docs-report.md); `catalog-docs-read-…` (phone) the same, scrolled to the documentation.
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HerdviewCore } from "../../../herdview/adapter/core.ts";
import { createBridge } from "../../../herdview/server/bridge.ts";
import { FakeBackend, until } from "../../../herdview/test/helpers.ts";
import { firefox } from "../../../herdview/test/ui/firefox.mjs";

if (!process.argv[2] || !process.argv[3]) throw new Error("Pass a build directory and before|after");
const dist = resolve(process.argv[2]);
const label = process.argv[3];
const out = resolve(process.argv[4] ?? "/tmp/hv-ui-rebuild/shots");
mkdirSync(out, { recursive: true });
const only = process.env.HV_SHOTS_ONLY ? new Set(process.env.HV_SHOTS_ONLY.split(",")) : null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const step_ = (name) => console.log(`shot: ${name}`);

// ---- fixture ---------------------------------------------------------------------------------------------
const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T10:00:00Z");
const sha = (n) => (BigInt(n) * 0x9e3779b97f4a7c15n % 0x1000000000000000000000000000000000000000n).toString(16).padStart(40, "0").slice(0, 40);
const COMMIT = (n, minutesAgo, author, subject, refs = []) => ({ hash: sha(n), parents: n > 1 ? [sha(n - 1)] : [], author, at: Math.round((NOW - minutesAgo * 60_000) / 1000), subject, refs });
const COMMITS = [
  COMMIT(14, 0, "bom", "docs(DEV-LOOP): row — TavrixUI re-pinned to main 7a8b511", ["HEAD -> main", "origin/main"]),
  COMMIT(13, 38, "bom", "herdview(vendor): re-pin TavrixUI to main 7a8b511 — the whole image taken again"),
  COMMIT(12, 61, "pi · worker 9f2a", "fix(terminal): V1 Telex on the phone — a space key event no longer doubles", ["tag: v0.16.11"]),
  COMMIT(11, 190, "codex", "feat(insights): Trends tab — one read per action, no poll"),
  COMMIT(10, 240, "bom", "Merge branch 'hv/insights-trends'"),
  COMMIT(9, 1500, "pi · worker 41c0", "refactor(kit): Feedback recipe carries the art illustrations"),
  COMMIT(8, 1560, "bom", "docs(AGENTS): Telex and the IME net"),
  COMMIT(7, 2900, "codex", "perf: entry chunk — the VI dictionary rides its own request"),
  COMMIT(6, 2960, "bom", "chore(release): 0.16.10", ["tag: v0.16.10"]),
  COMMIT(5, 4300, "pi · worker 77aa", "fix(git): the History tab keeps the picked commit per worktree"),
  COMMIT(4, 4400, "bom", "feat(machines): fleet health — p50/p95 only when there are samples"),
  COMMIT(3, 5800, "codex", "test(ui): insights-milestones — one read per action"),
  COMMIT(2, 5900, "bom", "docs(spec): O9-6b Trends"),
  COMMIT(1, 7200, "bom", "release 0.16.9", ["tag: v0.16.9"]),
];
const STATUS = {
  branch: "main", head: sha(14), upstream: "origin/main", ahead: 0, behind: 0, merging: false, truncated: false,
  files: [
    { file: "herdview/src/components/git/HistoryTab.tsx", staged: null, unstaged: "M", conflicted: false },
    { file: "herdview/src/styles/git.css", staged: "M", unstaged: "M", conflicted: false },
    { file: "herdview/src/components/kit/CommitTrail.tsx", staged: null, unstaged: "?", conflicted: false },
    { file: "docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/01-learn.md", staged: "A", unstaged: null, conflicted: false },
    { file: "herdview/src/lib/client/git.ts", from: "herdview/src/lib/client/gitModel.ts", staged: "R", unstaged: null, conflicted: false },
  ],
};
const SHOW = (commit) => [
  `commit ${commit.hash}`,
  `Author: ${commit.author}`,
  `Date:   ${new Date(commit.at * 1000).toUTCString()}`,
  "",
  `    ${commit.subject}`,
  "",
  " herdview/src/components/git/HistoryTab.tsx | 41 ++++++++++++++++++++++---------",
  " herdview/src/styles/git.css                    | 12 ++++++++",
  " 2 files changed, 41 insertions(+), 12 deletions(-)",
  "",
  "diff --git a/herdview/src/components/git/HistoryTab.tsx b/herdview/src/components/git/HistoryTab.tsx",
  "--- a/herdview/src/components/git/HistoryTab.tsx",
  "+++ b/herdview/src/components/git/HistoryTab.tsx",
  "@@ -10,7 +10,9 @@",
  " import { CodeBlock } from \"@tavrix/components/code-block/index\";",
  "+import { CommitTrail } from \"@/components/kit\";",
  " ",
  "-              <TreeView",
  "+              <CommitTrail",
  "@@ -40,3 +42,6 @@",
  "           </>",
  "         )}",
  "+        <p className=\"hv-git-note\">{t(\"git.diffTruncated\")}</p>",
  "     </>",
];
const TREES = [
  { path: "/home/bom/source/herdgate", label: "herdgate", branch: "main", repo_key: "herdgate", repo_name: "herdgate", is_linked_worktree: false },
  { path: "/home/bom/source/herdgate-ui", label: "herdgate-ui", branch: "hv/tavrix-rebuild", repo_key: "herdgate", repo_name: "herdgate", is_linked_worktree: true },
];
const FILES = {
  "": [
    { name: "adapter", kind: "dir" }, { name: "bin", kind: "dir" }, { name: "docs", kind: "dir" }, { name: "herdview", kind: "dir" },
    { name: "plugin", kind: "dir" }, { name: "server", kind: "dir" }, { name: "test", kind: "dir" },
    { name: "AGENTS.md", kind: "file" }, { name: "DEV-LOOP.md", kind: "file" }, { name: "LICENSE", kind: "file" }, { name: "package.json", kind: "file" },
  ],
  herdview: [{ name: "src", kind: "dir" }],
  "herdview/src": [{ name: "components", kind: "dir" }],
  "herdview/src/components": [{ name: "kit", kind: "dir" }],
  "herdview/src/components/kit": [
    { name: "insights", kind: "dir" },
    { name: "AgentBoard.tsx", kind: "file" }, { name: "CommitTrail.tsx", kind: "file" }, { name: "Dialog.tsx", kind: "file" }, { name: "Feedback.tsx", kind: "file" },
    { name: "HostMenu.tsx", kind: "file" }, { name: "index.ts", kind: "file" }, { name: "Notices.tsx", kind: "file" }, { name: "Picker.tsx", kind: "file" }, { name: "Row.tsx", kind: "file" },
  ],
};
const FILE = `/*\n * Kit recipe — one file per recipe in src/components/kit/.\n */\nimport type { ReactNode } from "react";\n\nexport function Row({ label, onOpen }: { label: ReactNode; onOpen?: () => void }) {\n  return <button type="button" onClick={onOpen}>{label}</button>;\n}\n`;
const WORKSPACES = [
  { workspace_id: "w", label: "herdgate" },
  { workspace_id: "w2", label: "herdgate-cloud" },
];
const pane = (id, ws, tab, label, status, cwd) => ({ pane_id: id, workspace_id: ws, tab_id: tab, label, agent_status: status, cwd });
const PANES = [
  pane("start", "w", "t", "pi · main", "idle", "/home/bom/source/herdgate"),
  pane("pi-worker", "w", "t", "pi · worker 9f2a", "blocked", "/home/bom/source/herdgate"),
  pane("build", "w", "t", "build", "blocked", "/home/bom/source/herdgate"),
  pane("codex", "w", "t2", "codex · trends", "working", "/home/bom/source/herdgate"),
  pane("cloud", "w2", "t3", "pi · gate", "idle", "/home/bom/source/herdgate-cloud"),
];
const OUTPUT = [
  "\u001b[1;32m➜\u001b[0m herdview git:(\u001b[1;31mhv/tavrix-rebuild\u001b[0m) npx tsc --noEmit",
  "tsc exit=0",
  "",
  "\u001b[1;32m➜\u001b[0m herdview node --test \"test/*.test.ts\"",
  "# tests 1280",
  "# pass 1279",
  "# fail 0",
  "",
  "$ npm run verify -- --out /tmp/hv-ui-rebuild/verify",
  "build web … ok",
  "suite workbench … ",
].join("\r\n");

function fakeTui() {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = (method, params, scope) => {
    if (method === "session.snapshot") {
      tui.rpcResult = { snapshot: {
        focused_pane_id: "start", panes: PANES,
        agents: PANES.map((p) => ({ ...p, agent: p.pane_id === "codex" ? "codex" : "pi", terminal_title: p.label, terminal_title_stripped: p.label })),
        workspaces: WORKSPACES,
        tabs: [{ workspace_id: "w", tab_id: "t", label: "main" }, { workspace_id: "w", tab_id: "t2", label: "trends" }, { workspace_id: "w2", tab_id: "t3", label: "gate" }],
      } };
    } else if (method === "pane.read") tui.rpcResult = { text: OUTPUT };
    else if (method === "worktree.list") tui.rpcResult = { worktrees: TREES };
    else if (method === "git.status") tui.rpcResult = STATUS;
    else if (method === "git.log") tui.rpcResult = { commits: COMMITS.slice(0, Math.min(params?.limit ?? 50, COMMITS.length)), limit: params?.limit ?? 50 };
    else if (method === "git.show") tui.rpcResult = { text: SHOW(COMMITS.find((c) => c.hash === params?.commit) ?? COMMITS[0]).join("\n"), truncated: false };
    else if (method === "git.diff") tui.rpcResult = { text: SHOW(COMMITS[0]).slice(9).join("\n"), truncated: false };
    else if (method === "git.branches") tui.rpcResult = { branches: [
      { name: "main", remote: null, current: true, upstream: "origin/main", ahead: 0, behind: 0, head: sha(14), at: COMMITS[0].at, subject: COMMITS[0].subject },
      { name: "hv/tavrix-rebuild", remote: null, current: false, upstream: null, ahead: 3, behind: 0, head: sha(11), at: COMMITS[3].at, subject: COMMITS[3].subject },
      { name: "origin/main", remote: "origin", current: false, upstream: null, ahead: 0, behind: 0, head: sha(14), at: COMMITS[0].at, subject: COMMITS[0].subject },
    ] };
    else if (method === "git.stashes") tui.rpcResult = { stashes: [{ index: 0, at: COMMITS[6].at, message: "WIP on main: perf entry chunk" }] };
    else if (method === "git.remotes") tui.rpcResult = { remotes: [{ name: "origin", url: "https://github.com/example/herdgate.git" }] };
    else if (method === "git.prs") tui.rpcResult = { prs: [] };
    else if (method === "fs.list") { const entries = FILES[params?.dir ?? ""] ?? []; tui.rpcResult = { entries, truncated: false }; }
    else if (method === "fs.read") tui.rpcResult = { text: FILE, size: FILE.length, mtimeMs: NOW - 3600_000 };
    else if (method === "release.list") tui.rpcResult = { ok: true, records: [], nextCursor: null, skipped: 0, source: "missing" };
    else if (method === "milestone.list") tui.rpcResult = { rows: [], nextCursor: null, skipped: 0 };
    else if (method === "metric.series") tui.rpcResult = { days: [], metrics: {}, complete: false };
    else tui.rpcResult = {};
    return rpc(method, params, scope);
  };
  return tui;
}
const hcTerminals = [
  { address: "pi-main", on: "local-a", name: "pi", status: { state: "blocked", msg: "waiting on permission", app: "pi" } },
  { address: "docs", on: "local-a", name: "docs", status: { state: "working", app: "pi" } },
  { address: "guard", on: "remote-b", name: "guard", status: { state: "idle", app: "pi" } },
];
function fakeHc() {
  const hc = new FakeBackend("hc");
  const rpc = hc.rpc.bind(hc);
  hc.rpc = (method, params, scope) => {
    if (method === "terminal.list") hc.rpcResult = {
      machines: [
        { id: "local-a", name: "Build", state: "connected", target: "local" },
        { id: "remote-b", name: "sample-app", state: "disconnected", target: "ssh" },
        { id: "remote-c", name: "spare", state: "unrecognized", target: "ssh" },
      ],
      terminals: hcTerminals,
    };
    else if (method === "terminal.get") { const row = hcTerminals.find((t) => t.address === String(params?.terminal)) ?? hcTerminals[0]; hc.rpcResult = { ...row, turn: 3, labels: { "herdr.seen": "3" }, state: "live" }; }
    else if (method === "doc.get") hc.rpcResult = { version: 0, value: null };
    else hc.rpcResult = {};
    return rpc(method, params, scope);
  };
  return hc;
}

// ---- flows ------------------------------------------------------------------------------------------------
const PANE_MENU = '#hv-landscape-pane-actions button[data-testid="pane-tools"], .hv-pane-header button[data-testid="pane-tools"], .hv-pane-toolbar button[data-testid="pane-tools"]';
/** HV_SHOTS_ONLY names match the whole shot name or its last dash-segment group (`agents` matches `skeleton-agents`). */
const wanted = (name) => !only || [...only].some((entry) => name === entry || name.endsWith(`-${entry}`));
const shot = async (page, view, size) => {
  if (!wanted(view)) return;
  const file = `${out}/${view}-${label}-${size.width}x${size.height}.png`;
  const dialogs = await page.eval(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.getAttribute("aria-label") ?? d.querySelector("h1, h2, h3")?.innerText ?? d.dataset.testid ?? "?"));
  if (dialogs.length > 0) console.log(`  (${view}: dialogs open: ${dialogs.join(" | ")})`);
  writeFileSync(file, await page.screenshot());
  console.log(`  ${file}`);
};
const route = async (page, hash, ready, label, skeleton) => {
  await page.eval((hash) => { location.hash = hash; }, hash);
  if (skeleton && slow > 0) {
    // The fallback fades in 150 ms after it mounts; 600 ms later it is fully on screen and the chunk is still held.
    await sleep(600);
    await shot(page, `skeleton-${skeleton}`, skeletonSize(page));
  }
  await page.until((sel) => !!document.querySelector(sel), label, slow + 12_000, ready);
  await sleep(700);
};
const sizes = new WeakMap();
/** Catalog with `button` open: its documentation beside the pane (desktop) or under it (phone, second shot). On a
 * build without the pane (before) the shot is the same state — an item open — without the documentation. */
const openCatalogItem = async (page, size) => {
  try {
    await page.eval(() => {
      const input = document.querySelector('section[aria-label="Catalog"] input[type=search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "button");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.until((id) => [...document.querySelectorAll('ul[aria-label="Catalog items"] button')].some((btn) => btn.querySelector("code")?.textContent === id), "button row", 8000, "button");
    await page.eval((id) => [...document.querySelectorAll('ul[aria-label="Catalog items"] button')].find((btn) => btn.querySelector("code")?.textContent === id).click(), "button");
    await page.until(() => !!document.querySelector('[data-hv-preview="ok"]'), "button demo", 8000);
    if (await page.eval(() => !!document.querySelector("[data-testid=item-docs-pane]"))) await page.until(() => !!document.querySelector('[data-hv-docs="ready"] [data-testid="item-docs"]'), "item documentation", 8000);
    await sleep(600);
    await shot(page, "catalog-docs", size);
    if (size.width < 960) {
      // Under the sticky "Back to catalog" bar (88 px), the documentation's own top, not the bar's underside.
      await page.eval(() => {
        const docs = document.querySelector("[data-testid=item-docs-pane]");
        const scroller = docs?.closest(".overflow-auto");
        if (docs && scroller) scroller.scrollTop += docs.getBoundingClientRect().top - 104;
      });
      await sleep(400);
      await shot(page, "catalog-docs-read", size);
    }
  } catch (error) { console.log("  (catalog item skipped)", error.message); }
};
const skeletonSize = (page) => sizes.get(page) ?? { width: 1440, height: 900 };
const openDialogs = (page) => page.eval(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.getAttribute("aria-label") ?? d.querySelector("h1, h2, h3")?.innerText ?? d.dataset.testid ?? "?"));
const openPaneTool = async (page, name, ready) => {
  // The first ⋯ trigger that is on this frame (the landscape bar's is hidden on a phone: a click at its empty box
  // landed on the pane picker above it).
  await page.until((sel) => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0), "the pane's ⋯ menu", 12_000, PANE_MENU);
  await page.eval((sel) => [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0)?.click(), PANE_MENU);
  if (process.env.HV_SHOTS_DEBUG) console.log(`  (after ⋯: ${(await openDialogs(page)).join(" | ") || "no dialog"})`);
  await page.until((text) => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((el) => el.getClientRects().length > 0 && el.innerText.trim() === text), `${name} in the ⋯ menu`, 8000, name);
  await page.textClick(name, '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
  if (process.env.HV_SHOTS_DEBUG) console.log(`  (after the item: ${(await openDialogs(page)).join(" | ") || "no dialog"})`);
  await page.until((sel) => !!document.querySelector(sel), `${name} panel`, 12_000, ready);
  if (process.env.HV_SHOTS_DEBUG) console.log(`  (after the panel: ${(await openDialogs(page)).join(" | ") || "no dialog"})`);
  await sleep(700);
  if (process.env.HV_SHOTS_DEBUG) console.log(`  (after ${name}: ${(await openDialogs(page)).join(" | ") || "no dialog"})`);
};
/** Open one file in the Files tab (the tree starts open at the pane's folder) and shoot the editor bar's path. */
const treeRow = (label) => `[...document.querySelectorAll('[data-testid="files-tree"] [role="treeitem"]')].find((el) => el.querySelector(".ui-tvc__label")?.textContent === ${JSON.stringify(label)})`;
const openAFile = async (page, size) => {
  // Open the trail herdgate › src › components › kit (each folder lists on demand), stand in kit, open Row.tsx.
  for (const label of ["herdview", "src", "components", "kit"]) {
    await page.eval((src) => {
      const item = eval(src);
      item?.scrollIntoView({ block: "center" });
      if (item?.getAttribute("aria-expanded") === "false") item.querySelector(":scope > .ui-tvc__row .ui-tvc__chev")?.click();
      else if (item?.getAttribute("aria-expanded") === null) item.querySelector(":scope > .ui-tvc__row")?.click();
    }, treeRow(label));
    await sleep(350);
  }
  await page.eval(() => { document.querySelector('[data-testid="files-tree"] [role="treeitem"][aria-selected="true"] .ui-tvc__row')?.click(); });
  await page.eval((src) => { eval(src)?.querySelector(":scope > .ui-tvc__row")?.click(); }, treeRow("Row.tsx"));
  await page.until(() => !!document.querySelector('[data-testid="files-path"]'), "the open file's path", 8000);
  await sleep(600);
  await shot(page, "files-open", size);
};
const clickText = async (page, text, selector) => {
  if (process.env.HV_SHOTS_DEBUG) {
    const hits = await page.eval((txt, sel) => [...document.querySelectorAll(sel)].filter((el) => el.getClientRects().length > 0 && el.innerText?.trim() === txt)
      .map((el) => `${el.tagName.toLowerCase()}${el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : ""}.${String(el.className).slice(0, 40)}${el.dataset.testid ? `[${el.dataset.testid}]` : ""}@${Math.round(el.getBoundingClientRect().top)}`), text, selector);
    console.log(`  (clickText ${JSON.stringify(text)} → ${hits.join(" ; ") || "none"})`);
  }
  await page.textClick(text, selector);
  await sleep(600);
};

async function desktop(browser, origin) {
  const page = await browser.page(origin, { width: 1440, height: 900 });
  sizes.set(page, { width: 1440, height: 900 });
  await page.until(() => !!document.querySelector("main"), "app ready", 12_000);
  await sleep(900);
  await shot(page, "shell-workbench", { width: 1440, height: 900 });
  // Chat dock under the pane (always mounted beside the pane on a wide frame).
  await route(page, "#/agents", 'section[aria-label="Agents"]', "Agents view", "agents");
  await shot(page, "agents", { width: 1440, height: 900 });
  try {
    // Fold the first board card open → the detail panel.
    await page.eval(() => { document.querySelector('[data-testid="agents4-board"] li.ui-aic__card .ui-aic__card-main')?.click(); });
    await sleep(700);
    await shot(page, "agents-detail", { width: 1440, height: 900 });
  } catch (error) { console.log("  (agents detail skipped)", error.message); }
  await route(page, "#/machines", 'section[aria-label="Machines"]', "Machines view", "machines");
  await shot(page, "machines", { width: 1440, height: 900 });
  try {
    await page.eval(() => { document.querySelector('[data-testid="s6-row-detail"]')?.click(); });
    await sleep(800);
    await shot(page, "machine-page", { width: 1440, height: 900 });
  } catch (error) { console.log("  (machine page skipped)", error.message); }
  await route(page, "#/insights", "main section", "Insights view", "insights");
  await shot(page, "insights-overview", { width: 1440, height: 900 });
  try { await clickText(page, "Trends", '[role="tab"], button'); await shot(page, "insights-trends", { width: 1440, height: 900 }); } catch (error) { console.log("  (trends skipped)", error.message); }
  try { await clickText(page, "Milestones", '[role="tab"], button'); await shot(page, "insights-milestones", { width: 1440, height: 900 }); } catch (error) { console.log("  (milestones skipped)", error.message); }
  await route(page, "#/catalog", "main section", "Catalog view", "catalog");
  await shot(page, "catalog", { width: 1440, height: 900 });
  await openCatalogItem(page, { width: 1440, height: 900 });
  // Palette.
  await route(page, "#/w", "main", "Workbench");
  try {
    await page.click('button[aria-label="Open command palette"]');
    await page.until(() => !!document.querySelector('dialog[open] input[role="combobox"]'), "palette open", 8000);
    await shot(page, "palette", { width: 1440, height: 900 });
    await page.key("\uE00C");
    await page.eval(() => document.querySelector('dialog[open] button[aria-label*="lose"], dialog[open] button:last-of-type')?.click());
    await sleep(400);
  } catch (error) { console.log("  (palette skipped)", error.message); }
  // Git (Changes then History) and Files from the pane's ⋯.
  try {
    await openPaneTool(page, "Git…", '[data-testid="git-view"]');
    await shot(page, "git-changes", { width: 1440, height: 900 });
    await clickText(page, "History", '[role="tab"], button');
    await page.until(() => !!document.querySelector('[data-testid="git-history"]'), "history list", 8000);
    await sleep(700);
    await shot(page, "git-history", { width: 1440, height: 900 });
  } catch (error) { console.log("  (git skipped)", error.message); }
  try {
    await openPaneTool(page, "Files…", '[data-testid="files-view"], .hv-files, [data-testid="pane-files"]');
    await shot(page, "files", { width: 1440, height: 900 });
    await openAFile(page, { width: 1440, height: 900 });
  } catch (error) { console.log("  (files skipped)", error.message); }
  // Settings, guide, tips.
  try {
    await page.click('[data-testid="s8-settings-open"]');
    await page.until(() => !!document.querySelector('[data-testid="s8-settings-layer"]'), "settings layer", 8000);
    await sleep(700);
    await shot(page, "settings", { width: 1440, height: 900 });
    await page.key("\uE00C");
    await sleep(400);
  } catch (error) { console.log("  (settings skipped)", error.message); }
  for (const [item, view, ready] of [["Setup guide", "setup-guide", "dialog[open]"], ["Tips", "tips", "dialog[open]"]]) {
    try {
      await page.click('button[aria-label="Herdview menu"]');
      await page.until((text) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length > 0 && (el.innerText.trim() === text || el.innerText.trim().startsWith(text))), `${item} in the app menu`, 8000, item);
      await page.eval((text) => [...document.querySelectorAll('[role="menuitem"]')].find((el) => el.innerText.trim() === text || el.innerText.trim().startsWith(text))?.click(), item);
      await page.until(() => !!document.querySelector("dialog[open]"), `${item} open`, 8000);
      await sleep(700);
      await shot(page, view, { width: 1440, height: 900 });
      await page.key("\uE00C");
      await sleep(500);
    } catch (error) { console.log(`  (${view} skipped)`, error.message); }
  }
  await page.close?.();
}

async function phone(browser, origin) {
  const size = { width: 390, height: 844 };
  const page = await browser.page(origin, size);
  sizes.set(page, size);
  await page.until(() => !!document.querySelector("main"), "app ready", 12_000);
  await sleep(900);
  await shot(page, "shell-workbench", size);
  try {
    await page.click('[data-testid="hv-pane-picker"]');
    await page.until(() => !!document.querySelector('dialog[open]'), "pane picker", 8000);
    await sleep(600);
    await shot(page, "pane-picker", size);
    await page.key("\uE00C");
    await sleep(400);
    if (process.env.HV_SHOTS_DEBUG) console.log(`  (after Escape: dialogs ${(await openDialogs(page)).join(" | ") || "none"}; focus ${await page.eval(() => `${document.activeElement?.tagName?.toLowerCase()}${document.activeElement?.dataset?.testid ? `[${document.activeElement.dataset.testid}]` : ""} in dialog ${document.activeElement?.closest("dialog")?.getAttribute("aria-label") ?? "-"}`)})`);
  } catch (error) { console.log("  (pane picker skipped)", error.message); }
  for (const [view, hash, ready] of [["agents", "#/agents", 'section[aria-label="Agents"]'], ["machines", "#/machines", 'section[aria-label="Machines"]'], ["insights-overview", "#/insights", "main section"], ["catalog", "#/catalog", "main section"]]) {
    try { await route(page, hash, ready, `${view} view`, view.replace("-overview", "")); await shot(page, view, size); } catch (error) { console.log(`  (${view} skipped)`, error.message); }
  }
  try { await route(page, "#/catalog", "main section", "Catalog view"); await openCatalogItem(page, size); } catch (error) { console.log("  (catalog item skipped)", error.message); }
  try {
    await route(page, "#/insights", "main section", "Insights view");
    await clickText(page, "Trends", '[role="tab"], button');
    await shot(page, "insights-trends", size);
  } catch (error) { console.log("  (trends skipped)", error.message); }
  try { await route(page, "#/w", "main", "Workbench"); } catch (error) { console.log("  (workbench skipped)", error.message); }
  try {
    await openPaneTool(page, "Git…", '[data-testid="git-view"]');
    await clickText(page, "History", '[role="tab"], button');
    await page.until(() => !!document.querySelector('[data-testid="git-history"]'), "history list", 8000);
    await sleep(700);
    await shot(page, "git-history", size);
  } catch (error) { console.log("  (git skipped)", error.message); }
  try {
    await openPaneTool(page, "Files…", '[data-testid="files-view"], .hv-files, [data-testid="pane-files"]');
    await shot(page, "files", size);
    await openAFile(page, size);
  } catch (error) { console.log("  (files skipped)", error.message); }
  try {
    await page.click('button[aria-label="Herdview menu"]');
    await page.textClick("Settings", '[role="menuitem"]');
    await page.until(() => !!document.querySelector('[data-testid="s8-settings-layer"]'), "settings layer", 8000);
    await sleep(700);
    await shot(page, "settings", size);
  } catch (error) { console.log("  (settings skipped)", error.message); }
  await page.close?.();
}

async function landscape(browser, origin) {
  const size = { width: 844, height: 390 };
  const page = await browser.page(origin, size, { dpr: 1 });
  await page.until(() => !!document.querySelector("main"), "app ready", 12_000);
  await sleep(900);
  await shot(page, "shell-workbench", size);
  await page.close?.();
}

const bridge = createBridge({ core: new HerdviewCore({ backends: [fakeHc(), fakeTui()] }), dist, vendor: dist, scope: "act", loopback: true, token: null });
const slow = Number(process.env.HV_SHOTS_SLOW_CHUNKS || 0);
if (slow > 0) {
  // Hold the lazy view chunks for `slow` ms: the request stays pending, so the view's fallback stays on screen.
  const emit = bridge.server.emit.bind(bridge.server);
  bridge.server.emit = (event, ...args) => {
    const [req] = args;
    if (event === "request" && /\/assets\/(AgentsView|MachinesView|InsightsView|CatalogView)-[^/]+\.js/.test(req?.url ?? "")) {
      setTimeout(() => emit(event, ...args), slow);
      return true;
    }
    return emit(event, ...args);
  };
}
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const origin = `http://127.0.0.1:${bridge.server.address().port}/`;
/** A flow (desktop/phone/landscape) runs when it is named, or when HV_SHOTS_ONLY names shots instead of flows (the
 *  per-shot `wanted` then picks what each flow writes). */
const FLOWS = ["desktop", "phone", "landscape"];
const flowsOnly = only && [...only].every((entry) => FLOWS.includes(entry));
const want = (name) => !only || !flowsOnly || only.has(name);
try {
  if (want("desktop")) {
    step_("desktop 1440×900 fine");
    const browser = await firefox({ preset: "desktop" });
    try { await desktop(browser, origin); } finally { await browser.close(); }
  }
  if (want("phone")) {
    step_("phone 390×844 coarse (dpr 2)");
    const browser = await firefox({ pointer: "coarse" });
    try { await phone(browser, origin); } finally { await browser.close(); }
  }
  if (want("landscape")) {
    step_("landscape 844×390 coarse");
    const browser = await firefox({ preset: "landscape" });
    try { await landscape(browser, origin); } finally { await browser.close(); }
  }
} finally {
  bridge.close();
}
console.log(`shots written to ${out}`);
