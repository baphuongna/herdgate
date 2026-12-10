// Shots for the workbench region: the chat sheet, Files, Git › Changes/Branches, and the tool tabs.
// Shots for the Workbench zone (chat sheet, Files, Git › Changes/Branches, the tool tabs) — written by the zone worker
// (deepseek) for its branch, paths made repo-relative by the parent at the merge.
// node docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/04-workbench-shots.mjs <build> <label> [out]   (HV_SHOTS_ONLY=a,b limits)
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HerdviewCore } from "../../../herdview/adapter/core.ts";
import { createBridge } from "../../../herdview/server/bridge.ts";
import { FakeBackend } from "../../../herdview/test/helpers.ts";
import { firefox } from "../../../herdview/test/ui/firefox.mjs";

const dist = resolve(process.argv[2]);
const label = process.argv[3] ?? "after";
const out = resolve(process.argv[4] ?? "docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/shots-workbench");
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.env.HV_SHOTS_ONLY ? new Set(process.env.HV_SHOTS_ONLY.split(",")) : null;
const want = (name) => !only || only.has(name) || [...only].some((e) => name.startsWith(e));

const NOW = Date.parse("2026-12-10T10:00:00Z");
const sha = (n) => (BigInt(n) * 0x9e3779b97f4a7c15n % 0x1000000000000000000000000000000000000000n).toString(16).padStart(40, "0").slice(0, 40);
const COMMIT = (n, minutesAgo, author, subject, refs = []) => ({ hash: sha(n), parents: n > 1 ? [sha(n - 1)] : [], author, at: Math.round((NOW - minutesAgo * 60_000) / 1000), subject, refs });
const COMMITS = [
  COMMIT(14, 0, "bom", "docs(DEV-LOOP): row — TavrixUI re-pinned to main 7a8b511", ["HEAD -> main", "origin/main"]),
  COMMIT(13, 38, "bom", "herdview(vendor): re-pin TavrixUI to main 7a8b511"),
  COMMIT(12, 61, "pi · worker 9f2a", "fix(terminal): V1 Telex on the phone", ["tag: v0.16.11"]),
  COMMIT(11, 190, "codex", "feat(insights): Trends tab — one read per action"),
  COMMIT(10, 240, "bom", "Merge branch 'hv/insights-trends'"),
  COMMIT(9, 1500, "pi · worker 41c0", "refactor(kit): Feedback carries the art illustrations"),
];
const STATUS = {
  branch: "main", head: sha(14), upstream: "origin/main", ahead: 1, behind: 0, merging: false, truncated: false,
  files: [
    { file: "herdview/src/components/git/ChangesTab.tsx", staged: null, unstaged: "M", conflicted: false },
    { file: "herdview/src/styles/git.css", staged: "M", unstaged: "M", conflicted: false },
    { file: "herdview/src/components/kit/ChangesRow.tsx", staged: null, unstaged: "?", conflicted: false },
    { file: "docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/01-learn.md", staged: "A", unstaged: null, conflicted: false },
  ],
};
const DIFF = [
  "diff --git a/herdview/src/components/git/ChangesTab.tsx b/herdview/src/components/git/ChangesTab.tsx",
  "index 1111111..2222222 100644",
  "--- a/herdview/src/components/git/ChangesTab.tsx",
  "+++ b/herdview/src/components/git/ChangesTab.tsx",
  "@@ -10,7 +10,9 @@",
  " import { CodeBlock } from \"@tavrix/components/code-block/index\";",
  "+import { ChangeDiffStat } from \"@/components/kit\";",
  " ",
  "-              <TreeView",
  "+              <Row",
  "@@ -40,3 +42,6 @@",
  "           </>",
  "         )}",
  "+        <p className=\"hv-git-note\">{t(\"git.diffTruncated\")}</p>",
  "     </>",
].join("\n");
const TREES = [{ path: "/home/bom/project", label: "project", branch: "main", repo_key: "p", repo_name: "project", is_linked_worktree: false }];
const FILES = {
  "": [{ name: "src", kind: "dir" }, { name: "docs", kind: "dir" }, { name: "README.md", kind: "file" }, { name: "package.json", kind: "file" }],
  src: [{ name: "components", kind: "dir" }, { name: "lib", kind: "dir" }, { name: "main.ts", kind: "file" }],
  "src/components": [{ name: "kit", kind: "dir" }, { name: "Row.tsx", kind: "file" }],
  "src/components/kit": [{ name: "Row.tsx", kind: "file" }, { name: "Menu.tsx", kind: "file" }],
};
const FILE = `/*\n * Kit recipe — one file per recipe in src/components/kit/.\n */\nexport function Row() {\n  return null;\n}\n`;
const PANES = [
  { pane_id: "start", workspace_id: "w", tab_id: "t", label: "pi · main", agent_status: "idle", cwd: "/home/bom/project" },
  { pane_id: "build", workspace_id: "w", tab_id: "t", label: "build", agent_status: "blocked", cwd: "/home/bom/project" },
];

function fakeTui() {
  const b = new FakeBackend("tui");
  const rpc = b.rpc.bind(b);
  b.rpc = (method, params, scope) => {
    if (method === "session.snapshot") b.rpcResult = { snapshot: {
      focused_pane_id: "start", panes: PANES,
      agents: PANES.map((p) => ({ ...p, agent_status: p.pane_id === "start" ? "idle" : "blocked", terminal_title: p.label })),
      workspaces: [{ workspace_id: "w", label: "herdgate" }],
      tabs: [{ workspace_id: "w", tab_id: "t", label: "main" }],
    } };
    else if (method === "pane.read") b.rpcResult = { text: "➜ project npx tsc --noEmit\r\ntsc exit=0" };
    else if (method === "worktree.list") b.rpcResult = { worktrees: TREES };
    else if (method === "git.status") b.rpcResult = STATUS;
    else if (method === "git.log") b.rpcResult = { commits: COMMITS, limit: 50 };
    else if (method === "git.show") b.rpcResult = { text: DIFF, truncated: false };
    else if (method === "git.diff") b.rpcResult = { text: DIFF, truncated: false };
    else if (method === "git.branches") b.rpcResult = { branches: [
      { name: "main", remote: null, current: true, upstream: "origin/main", ahead: 1, behind: 0, head: sha(14), at: COMMITS[0].at, subject: COMMITS[0].subject },
      { name: "hv/ui-workbench", remote: null, current: false, upstream: null, ahead: 3, behind: 0, head: sha(11), at: COMMITS[3].at, subject: COMMITS[3].subject },
      { name: "origin/main", remote: "origin", current: false, upstream: null, ahead: 0, behind: 0, head: sha(14), at: COMMITS[0].at, subject: COMMITS[0].subject },
    ] };
    else if (method === "git.stashes") b.rpcResult = { stashes: [] };
    else if (method === "git.remotes") b.rpcResult = { remotes: [{ name: "origin", url: "https://github.com/example/herdgate.git" }] };
    else if (method === "git.prs") b.rpcResult = { prs: [] };
    else if (method === "fs.list") b.rpcResult = { entries: FILES[params?.dir ?? ""] ?? [], truncated: false };
    else if (method === "fs.read") b.rpcResult = { text: FILE, size: FILE.length, mtimeMs: NOW - 3600_000 };
    else if (method === "release.list") b.rpcResult = { ok: true, records: [], nextCursor: null, skipped: 0, source: "missing" };
    else if (method === "server.agent_manifests") b.rpcResult = { type: "agent_manifest_status", last_check_unix: 1, last_result: "checked", manifests: [] };
    else b.rpcResult = {};
    return rpc(method, params, scope);
  };
  return b;
}
const hc = new FakeBackend("hc");
hc.rpcResult = { terminals: [], machines: [] };

const PANE_MENU = '#hv-landscape-pane-actions button[data-testid="pane-tools"], .hv-pane-header button[data-testid="pane-tools"], .hv-pane-toolbar button[data-testid="pane-tools"]';
const MENU_ROWS = '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';

const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, fakeTui()] }), dist, vendor: dist, scope: "act", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
await once(bridge.server, "listening");
const origin = `http://127.0.0.1:${bridge.server.address().port}/`;

const shot = async (page, name, size) => {
  if (!want(name)) return;
  const file = `${out}/${name}-${label}-${size.width}x${size.height}.png`;
  writeFileSync(file, await page.screenshot());
  console.log(`  ${file}`);
};

async function openPaneTool(page, name, ready) {
  await page.until((sel) => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0), "the pane ⋯", 12000, PANE_MENU);
  await page.eval((sel) => [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0)?.click(), PANE_MENU);
  await page.until((text, rows) => [...document.querySelectorAll(rows)].some((el) => el.getClientRects().length > 0 && el.innerText.trim() === text), `${name} row`, 8000, name, MENU_ROWS);
  await page.textClick(name, MENU_ROWS);
  await page.until((sel) => !!document.querySelector(sel), `${name} panel`, 12000, ready);
  await sleep(700);
}

async function flow(browser, size, pointer) {
  const page = await browser.page(origin, size);
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("tsc exit"), "pane", 12000);
  await sleep(900);
  // Chat: the collapsed row (phone) or Mod+J (fine desktop hides the row).
  const hasRow = await page.eval(() => !!document.querySelector(".hv-s7-collapsed"));
  if (hasRow && await page.eval(() => document.querySelector(".hv-s7-collapsed").getClientRects().length > 0)) {
    await page.eval(() => document.querySelector(".hv-s7-collapsed").click());
  } else {
    await page.eval(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", metaKey: true, bubbles: true, cancelable: true })));
  }
  await page.until(() => !!document.querySelector('[data-testid="s7-sheet"]'), "sheet", 8000);
  await sleep(600);
  await shot(page, "chat-sheet", size);
  await page.eval(() => document.querySelector('[data-testid="s7-sheet"]')?.dispatchEvent(new Event("cancel", { cancelable: true })));
  await sleep(400);
  try {
    await openPaneTool(page, "Git…", '[data-testid="git-view"]');
    await shot(page, "git-changes", size);
    await page.textClick("Branches", '[role="tab"], button');
    await page.until(() => !!document.querySelector('[data-testid="git-branches"]'), "branches", 8000);
    await sleep(700);
    await shot(page, "git-branches", size);
  } catch (error) { console.log("  (git skipped)", error.message); }
  try {
    await openPaneTool(page, "Files…", '[data-testid="files-view"]');
    await shot(page, "files", size);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[data-testid="files-tree"] [role="treeitem"]')].find((el) => el.querySelector(".ui-tvc__label")?.textContent === "src");
      item?.querySelector(":scope > .ui-tvc__row .ui-tvc__chev")?.click();
    });
    await sleep(500);
    await page.eval(() => {
      const item = [...document.querySelectorAll('[data-testid="files-tree"] [role="treeitem"]')].find((el) => el.querySelector(".ui-tvc__label")?.textContent === "README.md");
      item?.querySelector(":scope > .ui-tvc__row")?.click();
    });
    await page.until(() => !!document.querySelector('[data-testid="files-path"]'), "file open", 8000);
    await sleep(700);
    await shot(page, "files-open", size);
  } catch (error) { console.log("  (files skipped)", error.message); }
  await page.close();
}

try {
  for (const [name, preset, size, pointer] of [["desk", "desktop", { width: 1440, height: 900 }, "fine"], ["phone", null, { width: 390, height: 844 }, "coarse"]]) {
    const browser = await firefox(preset ? { preset, pointer } : { pointer });
    try {
      console.log(`${name} ${size.width}x${size.height}`);
      await flow(browser, size, pointer);
    } finally { await browser.close(); }
  }
} finally {
  bridge.close();
}
console.log(`shots in ${out}`);
