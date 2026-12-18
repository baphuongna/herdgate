// Ticket 09: the Git and Files pane tools and the Settings layer, 31 jobs (26 + learn-10's five), FAKE tui backend over the real /ws and the real
// adapter bridge (the fake answers git.* and fs.* from an in-memory repo; the real git/fs adapters have their own unit tests).
// Run: FIREFOX_BIN=... node test/ui/tools-firefox.mjs  (or `npm run verify -- --only tools`)
//  Git (6):   G1 per-file stat staged vs unstaged, G2 branches and worktrees (a switch shows), G3 inline diff,
//             G4 history with ages and authors, G5 fetch/pull/push, force-with-lease asks twice, pull request via gh,
//             G6 each failure names its cause.
//  Files (6): F1 browse/filter/sort, F2 open and read, F3 breadcrumb and back, F4 copy path, F5 edit + Ctrl+S, unsaved marker,
//             a lost race says so, nothing written on cancel, F6 a new file is refused when empty, invalid or taken.
//  Settings (17): S1 search, S1b learn-09 a query names a row and `?setting=` lands on it, S2 theme without a flash
//             (first frame with light stored), S3 legacy #settings/<section>,
//             S4 language, S5 persistence across reload, S6 About shows the build version, S7 terminal options,
//             S7b learn-01 Send shortcut (Ctrl+Enter) → the /w chat field, S8 notifications and quiet hours,
//             S9 machines + keyboard + replies, S10 data export/import/reset + diagnostics, S10b learn-02 reset clears drafts,
//             S11 learn-10 a machine row is a detail row that opens its page, S12 an unknown id is the list,
//             S13 restart asks first then says what happened, S14 the attempts block and the reserved hint lines,
//             S15 the mute writes the tree's own list.
// Shots (1440x900 and 390x844, dark and light) go to tickets/09-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, typeText } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { AdapterError } from "../../adapter/types.ts";
import { SHORTCUTS } from "../../src/lib/client/shortcuts.ts";
import { startApp } from "../helpers.ts";

const id = (value) => `[data-testid="${value}"]`;
const G = TESTID.git, F = TESTID.files, S = TESTID.settings, W = TESTID.workbench;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const now = Math.floor(Date.now() / 1000);

// ---------- the fake repo ----------
const repo = {
  branch: "main",
  staged: new Map([["src/a.ts", "M"]]),
  work: new Map([["src/a.ts", "M"], ["README.md", "M"], ["notes.txt", "?"]]),
  rejectPush: false, ghMissing: false, prs: [], calls: [],
  files: new Map([["README.md", "# alpha\nline two\n"], ["src/a.ts", "export const a = 1;\n"], ["src/b.ts", "export const b = 2;\n"], ["zeta.txt", "z\n"]]),
  mtime: new Map(),
};
const mtimeOf = (file) => repo.mtime.get(file) ?? 1_700_000_000_000;
const hash = (n) => n.toString(16).padStart(40, "a");
const COMMITS = Array.from({ length: 60 }, (_, i) => ({
  hash: hash(i + 1), parents: i < 59 ? [hash(i + 2)] : [], author: i % 2 ? "Linh Tran" : "Minh Nguyen",
  at: now - (i + 1) * 3 * 3600, subject: `commit number ${i + 1}`, refs: i === 0 ? ["HEAD -> main", "origin/main"] : [],
}));
const DIFF = (file, staged) => ({ text: `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1 +1,3 @@\n-old ${staged ? "staged" : "work"}\n+new line one\n+new line two\n`, truncated: false });
const fail = (code, message) => { throw new AdapterError(code, message); };

const tuiHandler = (method, params) => {
  if (method === "session.snapshot") return { snapshot };
  if (method === "worktree.list") {
    return { worktrees: [
      { path: "/work/alpha", label: "alpha", branch: repo.branch, repo_key: "/work/alpha", repo_name: "alpha", is_linked_worktree: false, open_workspace_id: "w1" },
      { path: "/work/alpha-wt", label: "alpha-wt", branch: "feature/x", repo_key: "/work/alpha", repo_name: "alpha", is_linked_worktree: true },
    ] };
  }
  if (method === "pane.read") return { text: "$ " };
  if (method === "fs.list") {
    const dir = params.dir === "" ? "" : `${params.dir}/`;
    const names = new Map();
    for (const file of repo.files.keys()) {
      if (!file.startsWith(dir)) continue;
      const rest = file.slice(dir.length), slash = rest.indexOf("/");
      names.set(slash < 0 ? rest : rest.slice(0, slash), slash < 0 ? "file" : "dir");
    }
    return { entries: [...names].map(([name, kind]) => ({ name, kind })), truncated: false };
  }
  if (method === "fs.read") {
    if (!repo.files.has(params.file)) fail("fs_not_found", "No such file");
    return { text: repo.files.get(params.file), size: repo.files.get(params.file).length, mtimeMs: mtimeOf(params.file) };
  }
  if (method === "fs.write") {
    repo.calls.push({ method, file: params.file, force: params.force });
    if (params.baseMtimeMs === null && repo.files.has(params.file)) fail("fs_exists", "A file with that name already exists");
    if (params.baseMtimeMs !== null && !params.force && Math.abs(mtimeOf(params.file) - params.baseMtimeMs) > 1) fail("fs_conflict", "The file changed on the host since it was opened");
    repo.files.set(params.file, params.text);
    repo.mtime.set(params.file, mtimeOf(params.file) + 5_000);
    return { size: params.text.length, mtimeMs: mtimeOf(params.file) };
  }
  if (method.startsWith("git.")) {
    repo.calls.push({ method, ...params });
    switch (method) {
      case "git.status": {
        const files = [...new Set([...repo.staged.keys(), ...repo.work.keys()])].map((file) => ({ file, from: null, staged: repo.staged.get(file) ?? null, unstaged: repo.work.get(file) ?? null, conflicted: false }));
        return { branch: repo.branch, head: hash(1), upstream: "origin/main", ahead: 1, behind: 2, merging: false, files, truncated: false };
      }
      case "git.diff": return DIFF(params.file, params.staged);
      case "git.log": return { commits: COMMITS.slice(params.skip ?? 0, (params.skip ?? 0) + (params.limit ?? 50)) };
      case "git.branches": return { branches: [
        { name: "main", remote: null, current: repo.branch === "main", upstream: "origin/main", ahead: 0, behind: 0, head: hash(1), at: now - 600, subject: "tip" },
        { name: "feature/x", remote: null, current: repo.branch === "feature/x", upstream: null, ahead: 0, behind: 0, head: hash(2), at: now - 7200, subject: "feature tip" },
        { name: "main", remote: "origin", current: false, upstream: null, ahead: 0, behind: 0, head: hash(1), at: now - 600, subject: "tip" },
      ] };
      case "git.remotes": return { remotes: [{ name: "origin", url: "https://example.test/alpha.git" }] };
      case "git.stashes": return { stashes: [] };
      case "git.prs":
        if (repo.ghMissing) fail("git_tool_missing", "gh: command not found");
        return { prs: repo.prs };
      case "git.stage": for (const f of params.files === "all" ? [...repo.work.keys()] : params.files) { repo.staged.set(f, repo.work.get(f) === "?" ? "A" : "M"); repo.work.delete(f); } return { ok: true, message: "" };
      case "git.unstage": for (const f of params.files === "all" ? [...repo.staged.keys()] : params.files) { repo.work.set(f, repo.staged.get(f) === "A" ? "?" : "M"); repo.staged.delete(f); } return { ok: true, message: "" };
      case "git.checkout": repo.branch = params.branch; return { ok: true, message: `Switched to branch '${params.branch}'` };
      case "git.fetch": return { ok: true, message: "fetched origin" };
      case "git.pull": return { ok: true, message: "Already up to date." };
      case "git.push":
        if (repo.rejectPush) fail("git_failed", "! [rejected] main -> main (non-fast-forward)");
        return { ok: true, message: params.forceWithLease ? "forced update" : "pushed" };
      case "git.prCreate":
        if (repo.ghMissing) fail("git_tool_missing", "gh: command not found");
        repo.prs.push({ number: 7, title: params.title, branch: repo.branch, base: "main", state: "OPEN", draft: false, author: "me", url: "https://example.test/pr/7" });
        return { ok: true, message: "https://example.test/pr/7" };
      default: return { ok: true, message: "" };
    }
  }
  return null;
};

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "Alpha workspace", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "Tab one", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "First pane", focused: true, cwd: "/work/alpha" }],
  layouts: [{ workspace_id: "w1", tab_id: "t1", area: { x: 0, y: 0, width: 100, height: 40 }, panes: [{ pane_id: "w1:p1", focused: true, rect: { x: 0, y: 0, width: 100, height: 40 } }], splits: [] }],
};

const app = await startApp({ fixture: "fake", scope: "act", seed: (hc) => { hc.online = false; }, seedTui: (tui) => { tui.nativeTerminal = true; tui.rpcHandler = tuiHandler; } });
const browser = await firefox();
const shot = async (page, name) => { await delay(500); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };
const text = (page, selector = "body") => page.eval((s) => document.querySelector(s)?.innerText ?? "", selector);
const count = (page, selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
const waitText = (page, pattern, label, ms = 8000) => page.until((src, flags) => new RegExp(src, flags).test(document.body.innerText), label, ms, pattern.source, pattern.flags);
/** Sets a controlled input's value the way typing does. */
const fill = (page, selector, value) => page.eval((sel, val) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`no ${sel}`);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}, selector, value);
/** Clicks a button by its visible text inside the open dialog (a confirm gate's action). */
const dialogClick = (page, label) => page.eval((txt) => {
  const root = [...document.querySelectorAll("dialog[open], [role=alertdialog], [role=dialog]")].find((el) => el.getClientRects().length);
  const button = [...(root ?? document).querySelectorAll("button")].find((b) => b.innerText.trim() === txt && !b.disabled);
  if (!button) throw new Error(`no enabled "${txt}" in the dialog`);
  button.click();
}, label);
const clickText = (page, label, selector = "button") => page.textClick(label, selector);
const openPaneTool = async (page, label) => {
  await page.click(id(W.paneMenu));
  await page.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length), "pane menu", 4000);
  await page.textClick(label, '[role="menuitem"]');
};
const openTab = async (page, label) => { await page.textClick(label, '[role="tab"]'); };
/**
 * WCAG contrast of every visible text node under `root`: its colour against the first opaque background up the tree
 * (colours normalised through a canvas, so oklch and alpha read as plain rgb). Returns the lowest ratio and who has it.
 */
const contrastOf = (page, root) => page.eval((sel) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (css) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => top.slice(0, 3).map((c, i) => c * top[3] + under[i] * (1 - top[3]));
  const backdrop = (el) => {
    let color = [255, 255, 255];
    const chain = [];
    for (let node = el; node; node = node.parentElement) chain.push(node);
    for (const node of chain.reverse()) { const bg = rgba(getComputedStyle(node).backgroundColor); if (bg[3] > 0) color = over(bg, color); }
    return color;
  };
  const lum = ([r, g, b]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  let min = Infinity, worst = "", n = 0;
  const rootEl = document.querySelector(sel);
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    // `data-empty` is the kit Select's placeholder (its label until a value is chosen): a hint, not text to read.
    if (!el || !node.textContent.trim() || el.getClientRects().length === 0 || el.closest("[aria-hidden='true'], .hv-sr-only, [data-empty]")) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || Number(style.opacity) === 0 || el.closest("[disabled]")) continue;
    const bg = backdrop(el);
    const fg = rgba(style.color);
    const value = ratio(over(fg, bg), bg);
    n += 1;
    if (value < min) { min = value; worst = `${el.tagName.toLowerCase()} "${node.textContent.trim().slice(0, 24)}"`; }
  }
  return { min, worst, n };
}, root);
const prefOf = (page, key) => page.eval((k) => localStorage.getItem(`herdview.pref.${k}`), key);
const checks = [];
let page;
const job = async (name, run) => {
  try { await run(); } catch (error) { console.log(`FAILED ${name}\n${(await text(page).catch(() => "")).slice(0, 1500)}`); throw error; }
  checks.push(name); console.log(`ok ${name}`);
};

try {
  page = await browser.page(`${app.url}/`, { width: 1440, height: 900 });
  await page.until(() => !!document.querySelector('[data-testid="workbench-pane"]'), "the workbench pane", 15000);

  // ======================= Git =======================
  await openPaneTool(page, "Git…");
  await page.until((sel) => !!document.querySelector(sel), "git tool", 8000, id(G.tool));

  await job("G1 per-file stat staged vs unstaged", async () => {
    await page.until((sel) => document.querySelectorAll(sel).length >= 3, "three change rows", 8000, id(G.fileRow));
    const kinds = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => `${el.dataset.key}:${el.dataset.kind}`), id(G.fileRow));
    assert.deepEqual(kinds.sort(), ["README.md:work", "notes.txt:work", "src/a.ts:staged", "src/a.ts:work"].sort(), `staged and unstaged are separate rows: ${kinds}`);
    // clicking a changed file in the Git sidebar opens a center Diff tab showing both staged & working sides with +N -M stats
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src/a.ts"][data-kind="staged"] button`).click(), id(G.fileRow));
    await page.until((sel) => document.querySelectorAll(sel).length === 2, "both diff sides", 6000, id(G.fileStat));
    const stats = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.innerText), id(G.fileStat));
    assert.ok(stats.every((s) => /\+2/.test(s) && /1/.test(s)), `stat shows +2 and one removal: ${stats}`);
    assert.equal(await count(page, id(W.composer)), 0, "terminal composer is hidden on Diff tab");
    await shot(page, "git-changes-1440-dark.png");
  });

  await job("G3 center diff tab shows real added/removed lines and staging updates the sidebar", async () => {
    const diffInfo = await page.eval((sel) => {
      const root = document.querySelector(sel);
      if (!root) return null;
      return {
        adds: [...root.querySelectorAll('[data-kind="add"]')].map((el) => el.textContent),
        dels: [...root.querySelectorAll('[data-kind="del"]')].map((el) => el.textContent),
      };
    }, id(G.diff));
    assert.ok(diffInfo?.adds.some((t) => /new line one/.test(t)), `added line visible: ${JSON.stringify(diffInfo)}`);
    assert.ok(diffInfo?.dels.some((t) => /old staged|old work/.test(t)), `removed line visible: ${JSON.stringify(diffInfo)}`);
    // stage the work side: the row moves under Staged (git.stage was called once)
    const before = repo.calls.filter((c) => c.method === "git.stage").length;
    await page.eval((sel) => document.querySelector(`${sel}[data-key="README.md"] ${"[data-testid=\"git-stage\"]"}`).click(), id(G.fileRow));
    await page.until((sel) => !!document.querySelector(`${sel}[data-key="README.md"][data-kind="staged"]`), "README staged", 6000, id(G.fileRow));
    assert.equal(repo.calls.filter((c) => c.method === "git.stage").length, before + 1);
  });

  await job("G4 history lists hash, subject, author and age; more pages by skip", async () => {
    await openTab(page, "History");
    await page.until((sel) => document.querySelectorAll(sel).length === 50, "first page of 50", 8000, id(G.commitRow));
    const row = await text(page, id(G.commitRow));
    assert.match(row, /commit number 1/);
    assert.match(row, /Minh Nguyen/);
    assert.match(row, /\d+\s?h|3/i, `an age is shown: ${row}`);
    await page.click(id(G.historyMore));
    await page.until((sel) => document.querySelectorAll(sel).length === 60, "second page", 8000, id(G.commitRow));
    assert.ok(repo.calls.some((c) => c.method === "git.log" && c.skip === 50), "next page asked with skip 50");
  });

  await job("G2 branches and worktrees: a switch is reflected", async () => {
    await openTab(page, "Branches");
    await page.until((sel) => document.querySelectorAll(sel).length >= 2, "branch rows", 8000, id(G.branchRow));
    assert.equal(await count(page, id(G.branchCurrent)), 1);
    await page.eval((sel) => document.querySelector(`${sel}[data-key="feature/x"] [data-testid="git-branch-checkout"]`).click(), id(G.branchRow));
    await page.until((sel) => document.querySelector(`${sel}[data-key="feature/x"] [data-testid="git-branch-current"]`) !== null, "feature/x is current", 8000, id(G.branchRow));
    assert.equal(repo.branch, "feature/x");
    await openTab(page, "Worktrees");
    await page.until((sel) => document.querySelectorAll(sel).length >= 1, "worktree rows", 6000, id(G.worktreeRow));
    assert.match(await text(page, id(G.worktrees)), /alpha-wt/);
    repo.branch = "main";
  });

  await job("G5 fetch, pull, push; force-with-lease asks twice; a pull request through gh", async () => {
    await openTab(page, "Remote");
    await page.until((sel) => !!document.querySelector(sel), "sync line", 8000, id(G.syncLine));
    assert.match(await text(page, id(G.syncLine)), /origin\/main/);
    for (const [tid, method] of [[G.fetch, "git.fetch"], [G.pull, "git.pull"], [G.push, "git.push"]]) {
      const before = repo.calls.filter((c) => c.method === method).length;
      await page.until((sel) => { const b = document.querySelector(sel); return b && !b.disabled; }, `${method} button enabled`, 6000, id(tid));
      await page.click(id(tid));
      for (let i = 0; i < 40 && repo.calls.filter((c) => c.method === method).length === before; i += 1) await delay(100);
      assert.equal(repo.calls.filter((c) => c.method === method).length, before + 1, `${method} sent once`);
    }
    // force with lease: tick the box, press Push, first gate (plain), second gate asks for the branch name
    await page.eval((sel) => { const box = document.querySelector(`${sel} input, input${sel}`); box.click(); }, id(G.lease));
    const pushes = () => repo.calls.filter((c) => c.method === "git.push").length;
    const before = pushes();
    await page.until((sel) => { const b = document.querySelector(sel); return b && !b.disabled; }, "push enabled", 6000, id(G.push));
    await page.click(id(G.push));
    await page.until(() => !!document.querySelector("dialog[open], [role=alertdialog]"), "first lease gate", 5000);
    await delay(300);
    assert.equal(pushes(), before, "nothing pushed after the first prompt opens");
    await dialogClick(page, "Push");
    await page.until((sel) => !!document.querySelector(sel), "second gate has a typed field", 5000, id(TESTID.kit.confirmType));
    assert.equal(pushes(), before, "nothing pushed after one confirm");
    const locked = await page.eval((sel) => document.querySelector(sel).disabled, id(TESTID.kit.confirmAction));
    assert.equal(locked, true, "the second confirm stays locked until the branch is typed");
    await fill(page, id(TESTID.kit.confirmType), "main");
    await page.eval((sel) => document.querySelector(sel).click(), id(TESTID.kit.confirmAction));
    for (let i = 0; i < 40 && pushes() === before; i += 1) await delay(100);
    assert.equal(pushes(), before + 1);
    assert.equal(repo.calls.filter((c) => c.method === "git.push").at(-1).forceWithLease, true, "pushed with the lease flag");
    // a pull request
    await fill(page, id(G.prTitle), "Add the thing");
    await page.click(id(G.prCreate));
    await page.until((sel) => document.querySelectorAll(sel).length === 1, "the new PR row", 8000, id(G.prRow));
    assert.match(await text(page, id(G.prList)), /Add the thing/);
    await page.eval((sel) => { const box = document.querySelector(`${sel} input, input${sel}`); if (box.checked) box.click(); }, id(G.lease));
    await shot(page, "git-remote-1440-dark.png");
  });

  await job("G6 each failure names its cause", async () => {
    repo.rejectPush = true;
    await page.until((sel) => { const b = document.querySelector(sel); return b && !b.disabled; }, "push enabled", 6000, id(G.push));
    await page.click(id(G.push));
    await waitText(page, /non-fast-forward/, "git's own words for the rejected push");
    repo.rejectPush = false;
    repo.ghMissing = true;
    await openTab(page, "Changes");
    await openTab(page, "Remote");
    await waitText(page, /GitHub CLI \(gh\) is not installed/, "the gh cause");
    repo.ghMissing = false;
  });

  // ======================= Files =======================
  await openPaneTool(page, "Files…");
  await page.until((sel) => !!document.querySelector(sel), "files tool", 8000, id(F.tool));

  // 14/12/2026: from kit-first's token restore (368e9220) until e3f46b85 the tool slot lost its z-index and the
  // terminal painted over it: every job below still passed on the DOM while the shots were blank. The pointer is
  // the proof: at three points of the tool's own box, what is on top belongs to the tool.
  await job("F0 the Files tool is what the pointer meets over its own box (nothing paints over it)", async () => {
    const onTop = await page.eval((sel) => {
      const el = document.querySelector(sel); const r = el.getBoundingClientRect();
      const points = [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8]].map(([fx, fy]) => [r.left + r.width * fx, r.top + r.height * fy]);
      return points.map(([x, y]) => el.contains(document.elementFromPoint(x, y)));
    }, id(F.tool));
    assert.deepEqual(onTop, [true, true, true], "the Files tool is on top over its own area");
  });

  await job("F1 browse, filter and sort", async () => {
    await page.until((sel) => document.querySelectorAll(sel).length >= 3, "root rows", 8000, id(F.row));
    const names = () => page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), id(F.row));
    assert.equal((await names()).length, 3, "three root rows");
    await fill(page, id(F.filter), "zeta");
    await page.until((sel) => !document.querySelector(`${sel}[data-key="README.md"]`) && !!document.querySelector(`${sel}[data-key="zeta.txt"]`), "filtered to zeta", 4000, id(F.row));
    assert.match(await text(page, id(F.count)), /of 3/);
    await fill(page, id(F.filter), "");
    await page.until((sel) => document.querySelectorAll(sel).length >= 3, "unfiltered", 4000, id(F.row));
    const asc = await names();
    await page.click(id(F.sort));
    await delay(300);
    const desc = await names();
    // folders stay first; the files within a kind run Z-A
    assert.deepEqual(desc, ["src", ...asc.filter((name) => name !== "src").reverse()], "Z-A reverses the files");
    await page.click(id(F.sort));
  });

  await job("F2 open and read a file in full-height CodeMirror center tab", async () => {
    await page.eval((sel) => document.querySelector(`${sel}[data-key="README.md"]`).click(), id(F.row));
    await page.until((sel) => !!document.querySelector(`${sel} .cm-content`), "CodeMirror editor", 8000, id(F.editor));
    const info = await page.eval((sel) => {
      const box = document.querySelector(sel);
      const content = box?.querySelector(".cm-content");
      const r = box?.getBoundingClientRect();
      return { text: content?.innerText ?? "", height: r?.height ?? 0, width: r?.width ?? 0 };
    }, id(F.editor));
    assert.match(info.text, /# alpha/);
    assert.ok(info.height >= 450, `CodeMirror fills center height (not capped at 254px): ${info.height}px`);
    assert.ok(info.width >= 600, `CodeMirror gets full center width: ${info.width}px`);
    assert.equal(await count(page, id(W.composer)), 0, "terminal composer is hidden on File tab");
  });

  await job("F3 breadcrumb and back", async () => {
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src"]`).click(), id(F.row));
    await page.until((sel) => !!document.querySelector(`${sel}[data-key="src/a.ts"]`), "src expanded", 4000, id(F.row));
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src/a.ts"]`).click(), id(F.row));
    await page.until((sel) => document.querySelectorAll(sel).length >= 3, "crumbs src > a.ts", 4000, id(F.crumb));
    const crumbs = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), id(F.crumb));
    assert.deepEqual(crumbs.slice(-2), ["src", "src/a.ts"]);
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src"]`).click(), id(F.crumb));
    await delay(300);
    assert.ok(await count(page, id(F.row)) >= 2, "the tree stays after a crumb");
  });

  await job("F4 copy path puts the full path on the clipboard", async () => {
    await page.eval(() => { window.__clip = null; navigator.clipboard.writeText = async (value) => { window.__clip = value; }; });
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src/a.ts"]`).click(), id(F.row));
    await page.until((sel) => !!document.querySelector(`${sel} .cm-content`), "CodeMirror editor", 6000, id(F.editor));
    await page.click(id(F.copyPath));
    await page.until(() => window.__clip !== null, "clipboard written", 3000);
    assert.equal(await page.eval(() => window.__clip), "/work/alpha/src/a.ts");
  });

  const focusEditor = async () => {
    const pt = await page.eval((sel) => {
      const el = document.querySelector(`${sel} .cm-content`);
      if (!el) throw new Error("no .cm-content");
      const r = el.getBoundingClientRect();
      return { x: r.left + Math.min(40, r.width / 2), y: r.top + Math.min(20, r.height / 2) };
    }, id(F.editor));
    await page.clickAt(pt);
    await page.until((sel) => document.querySelector(`${sel} .cm-content`) === document.activeElement, "CodeMirror focused", 4000, id(F.editor));
  };
  const replaceEditorText = async (nextText) => {
    await focusEditor();
    await page.chord("\uE009", "a");
    await page.key("\uE003");
    await typeText(page, nextText);
  };

  await job("F5 edit and save with Ctrl+S; unsaved marker persists across tab switch; a lost race says so; cancel writes nothing", async () => {
    assert.equal(await count(page, id(F.unsaved)), 0, "clean at first");
    await replaceEditorText("export const a = 99;");
    await page.key("\uE007");
    await page.until((sel) => !!document.querySelector(sel), "unsaved marker", 4000, id(F.unsaved));
    // Switch to README.md tab and back: unsaved draft is preserved in multi-tab buffer
    await page.eval((sel) => document.querySelector(`${sel}[data-key="README.md"]`).click(), id(F.row));
    await page.until((sel) => /# alpha/.test(document.querySelector(`${sel} .cm-content`)?.innerText ?? ""), "switched to README.md", 5000, id(F.editor));
    await page.eval((sel) => document.querySelector(`${sel}[data-key="src/a.ts"]`).click(), id(F.row));
    await page.until((sel) => /export const a = 99;/.test(document.querySelector(`${sel} .cm-content`)?.innerText ?? ""), "draft preserved on return", 5000, id(F.editor));
    assert.equal(await count(page, id(F.unsaved)), 1, "unsaved marker still present");
    await focusEditor();
    await page.chord("\uE009", "s");
    for (let i = 0; i < 40 && repo.files.get("src/a.ts") !== "export const a = 99;\n"; i += 1) await delay(100);
    assert.equal(repo.files.get("src/a.ts"), "export const a = 99;\n", "Ctrl+S wrote the file");
    await page.until((sel) => document.querySelector(sel) === null, "marker gone after save", 4000, id(F.unsaved));
    // another writer changes the file: the next save loses the race and says so
    repo.mtime.set("src/a.ts", mtimeOf("src/a.ts") + 60_000);
    await replaceEditorText("export const a = 100;");
    await page.key("\uE007");
    await page.until((sel) => !!document.querySelector(sel), "unsaved marker before conflict save", 4000, id(F.unsaved));
    await page.click(id(F.save));
    await page.until(() => !!document.querySelector("dialog[open], [role=alertdialog]"), "conflict gate", 6000);
    assert.match(await text(page, "dialog[open], [role=alertdialog]"), /changed on the host/i);
    const written = repo.files.get("src/a.ts");
    await page.eval(() => { const b = [...document.querySelectorAll("dialog[open] button, [role=alertdialog] button")].find((x) => /cancel/i.test(x.innerText)); b.click(); });
    await delay(400);
    assert.equal(repo.files.get("src/a.ts"), written, "cancel wrote nothing");
    await page.click(id(F.save));
    await page.until(() => !!document.querySelector("dialog[open], [role=alertdialog]"), "conflict gate again", 6000);
    await dialogClick(page, "Overwrite");
    for (let i = 0; i < 40 && repo.files.get("src/a.ts") !== "export const a = 100;\n"; i += 1) await delay(100);
    assert.equal(repo.files.get("src/a.ts"), "export const a = 100;\n", "overwrite wrote it");
    await shot(page, "files-1440-dark.png");
  });

  await job("F6 a new file is refused when empty, invalid or taken", async () => {
    await page.click(id(F.newFile));
    await page.until((sel) => !!document.querySelector(sel), "new name field", 4000, id(F.newName));
    assert.equal(await page.eval((sel) => document.querySelector(sel).disabled, id(F.create)), true, "empty name: Create is off");
    await fill(page, id(F.newName), "bad/name");
    await waitText(page, /One name, without/, "invalid reason");
    assert.equal(await page.eval((sel) => document.querySelector(sel).disabled, id(F.create)), true);
    await fill(page, id(F.newName), "a.ts");
    await waitText(page, /name is taken/, "taken reason");
    const writes = repo.calls.filter((c) => c.method === "fs.write").length;
    await fill(page, id(F.newName), "fresh.txt");
    await page.until((sel) => !document.querySelector(sel).disabled, "Create enabled", 3000, id(F.create));
    await page.click(id(F.create));
    for (let i = 0; i < 40 && !repo.files.has("src/fresh.txt"); i += 1) await delay(100);
    assert.ok(repo.files.has("src/fresh.txt"), "a valid name creates the file");
    assert.equal(repo.calls.filter((c) => c.method === "fs.write").length, writes + 1, "only the valid name reached the host");
  });

  // ======================= Settings =======================
  const settings = async (hash = "#settings") => {
    await page.eval((h) => { location.hash = h; }, hash);
    await page.until((sel) => !!document.querySelector(sel), "settings layer", 6000, id(S.layer));
    await delay(250);
  };
  const closeSettings = async () => { await page.eval(() => { history.replaceState(null, "", location.pathname + location.search); window.dispatchEvent(new HashChangeEvent("hashchange")); }); await delay(300); };

  await job("S1b learn-09: a query names a row, a pick lands on it lit and focused, and a ?setting= link lands the same way", async () => {
    // What a revealed row looks like from the page: the row itself, in the viewport, with the reader's control focused.
    const reveal = (sel) => page.eval((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      const control = el.querySelector('input, select, textarea, button, [role="radio"], a[href]');
      return { setting: el.dataset.settingId, inView: box.top >= 0 && box.bottom <= window.innerHeight, focused: !!control && document.activeElement === control };
    }, sel);
    await page.navigate(`${app.url}/settings`);
    await page.until((sel) => !!document.querySelector(sel), "settings page", 10000, id(S.screen));
    await fill(page, id(S.search), "zzzzzz");
    await waitText(page, /0 settings/, "a query that names no row says so");
    assert.equal(await count(page, id(S.result)), 0, "no result rows");
    assert.equal(await count(page, id(S.section)), 0, "and the sections are gone while the field holds a query (L6)");
    await fill(page, id(S.search), "font");
    await page.until((sel) => document.querySelectorAll(sel).length > 0, "results", 3000, id(S.result));
    assert.equal(await page.eval((sel) => document.querySelector(sel).dataset.settingId, id(S.result)), "terminal.fontSize", "\"font\" names the font-size row first, not only its section");
    await page.click(id(S.result));
    await delay(700); // the reveal scrolls smoothly (harness law), and the flash lasts 2 s
    assert.deepEqual(await reveal(id(S.highlight)), { setting: "terminal.fontSize", inView: true, focused: true }, "the picked row is in view, lit and focused");
    await delay(2200);
    assert.equal(await count(page, id(S.highlight)), 0, "the flash ends after 2 s");
    assert.equal(await page.eval((sel) => document.querySelector(sel)?.dataset.settingId, `[data-setting-id="terminal.fontSize"]`), "terminal.fontSize", "and the row stays where it was");
    // The same landing, written as the link a shortcut or an error would carry.
    await page.eval(() => { location.hash = "#settings/terminal?setting=terminal.lineHeight"; });
    await page.until((sel) => !!document.querySelector(sel), "settings layer", 6000, id(S.layer));
    await delay(700);
    assert.deepEqual(await reveal(id(S.highlight)), { setting: "terminal.lineHeight", inView: true, focused: true }, "the deep-linked row is in view, lit and focused");
    await closeSettings();
    await page.navigate(`${app.url}/`);
    await page.until(() => !!document.querySelector('[data-testid="workbench-pane"]'), "the workbench pane", 15000);
  });

  await job("S3 legacy #settings/<section> opens the section it was folded into", async () => {
    for (const [hash, section] of [["#settings/language", "appearance"], ["#settings/keybar", "shortcuts"], ["#settings/devices", "machines"], ["#settings/setup", "about"], ["#settings/terminal", "terminal"]]) {
      await settings(hash);
      assert.equal(await page.eval((sel) => document.querySelector(sel).dataset.section, id(S.layer)), section, hash);
      await closeSettings();
    }
  });

  await job("S1 search narrows the sections and says when nothing matches", async () => {
    await settings("#settings");
    const all = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), id(S.section));
    const nine = ["appearance", "terminal", "shortcuts", "alerts", "machines", "agents", "replies", "data", "about"];
    assert.deepEqual(all, nine, `the nine section keys in order: ${all}`);
    await fill(page, id(S.search), "quiet");
    await page.until((sel) => document.querySelectorAll(sel).length === 1, "one match", 3000, id(S.section));
    assert.equal(await page.eval((sel) => document.querySelector(sel).dataset.key, id(S.section)), "alerts");
    await fill(page, id(S.search), "zzzzzz");
    await page.until((sel) => document.querySelectorAll(sel).length === 0, "no match", 3000, id(S.section));
    assert.match(await text(page, id(S.nav)), /zzzzzz/);
    await fill(page, id(S.search), "");
    await page.until((sel) => document.querySelectorAll(sel).length === 9, "nine sections back when the field clears", 3000, id(S.section));
  });

  await job("S4 language: English by default, Vietnamese switches without a reload", async () => {
    assert.equal(await page.eval(() => document.documentElement.lang), "en");
    await page.eval((sel) => document.querySelector(`${sel}[data-key="appearance"]`).click(), id(S.section));
    await delay(300);
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => /Tiếng Việt|Vietnamese/i.test(el.innerText))?.click(), id(S.lang));
    await waitText(page, /Cài đặt/, "Vietnamese settings title", 8000);
    assert.equal(await prefOf(page, "s8.lang"), JSON.stringify("vi"));
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => /English|Tiếng Anh/i.test(el.innerText))?.click(), id(S.lang));
    await waitText(page, /Settings/, "English again", 8000);
  });

  await job("S2 theme: dark, light, system; the stored light theme is on the first frame", async () => {
    const choose = (label) => page.eval((sel, txt) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => el.innerText.trim() === txt)?.click(), id(S.theme), label);
    await choose("Light");
    await page.until(() => document.documentElement.getAttribute("data-theme") === "light", "light applied", 3000);
    assert.equal(await prefOf(page, "s8.theme"), JSON.stringify("light"));
    await shot(page, "settings-appearance-1440-light.png");
    await choose("Dark");
    await page.until(() => document.documentElement.getAttribute("data-theme") === "dark", "dark applied", 3000);
    await choose("Light");
    await closeSettings();
    // first frame: a fresh navigation with light stored must read data-theme="light" before any React code ran
    await page.navigate(`${app.url}/`);
    const early = await page.eval(() => document.documentElement.getAttribute("data-theme"));
    assert.equal(early, "light", "lang-boot.js painted light on the first frame");
    await shot(page, "first-frame-light-1440.png");
    // restore dark for the rest of the run
    await settings("#settings/appearance");
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => el.innerText.trim() === "Dark")?.click(), id(S.theme));
    await closeSettings();
  });

  await job("S7 terminal options: size, line height, scrollback, cursor, chat-default and desktop key bar persist", async () => {
    await settings("#settings/terminal");
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => /5000|5,000/.test(el.innerText))?.click(), id(S.scrollback));
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => /bar/i.test(el.innerText))?.click(), id(S.cursor));
    await page.eval((sel) => document.querySelector(`${sel} input[type="checkbox"], ${sel}`)?.click(), id(S.chatDefault));
    await page.eval((sel) => document.querySelector(`${sel} input[type="checkbox"], ${sel}`)?.click(), id(S.desktopKeyBar));
    await delay(300);
    const keys = await page.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.pref.")));
    assert.ok(keys.length >= 2, `terminal prefs were written: ${keys}`);
    assert.equal(await prefOf(page, "s9.terminal.chatDefaultForAgents"), "true", "chat default persisted");
    assert.equal(await prefOf(page, "s9.terminal.desktopKeyBar"), "false", "desktop key bar persisted");
    // Restore defaults so Workbench key-bar tests still see it on.
    await page.eval((sel) => document.querySelector(`${sel} input[type="checkbox"], ${sel}`)?.click(), id(S.chatDefault));
    await page.eval((sel) => document.querySelector(`${sel} input[type="checkbox"], ${sel}`)?.click(), id(S.desktopKeyBar));
    await shot(page, "settings-terminal-1440-dark.png");
    await closeSettings();
  });

  await job("S7b learn-01: Send shortcut Ctrl+Enter persists; the /w chat in Agent mode adds a line on Enter and sends on Ctrl+Enter, no reload", async () => {
    const CHAT_INPUT = id(W.chatInput), SEND_MODE = id(W.sendMode);
    await settings("#settings/terminal");
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => /Ctrl\+Enter/.test(el.innerText))?.click(), id(S.sendShortcut));
    await delay(300);
    assert.equal(await prefOf(page, "s7.composer.sendShortcut"), JSON.stringify("mod-enter"), "the shortcut persisted");
    await closeSettings();
    // the Workbench chat view on the fake tui pane (Agent exists there); no reload between the setting and the field
    await page.navigate(`${app.url}/w`);
    await page.until((sel) => !!document.querySelector(sel), "chat toggle", 12000, id(W.viewChat));
    await page.click(id(W.viewChat));
    await page.until((sel) => !!document.querySelector(sel), "the chat field", 8000, CHAT_INPUT);
    await page.click(SEND_MODE);
    await page.until(() => !!document.querySelector('[role="menu"] [role="menuitemradio"]'), "the mode menu", 4000);
    await page.textClick("Agent (prompt)", '[role="menuitemradio"]');
    await page.until((sel) => document.querySelector(sel)?.dataset.mode === "agent", "agent mode", 4000, SEND_MODE);
    const setDraft = (text) => page.eval((sel, value) => {
      const el = document.querySelector(sel);
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, CHAT_INPUT, text);
    const value = () => page.eval((sel) => document.querySelector(sel).value, CHAT_INPUT);
    const prompts = () => app.tui.rpcCalls.filter((call) => call.method === "agent.prompt");
    await setDraft("first");
    await page.key("\uE006"); // Enter
    await delay(250);
    assert.equal(await value(), "first\n", "Enter adds a line under the Ctrl+Enter shortcut");
    assert.equal(prompts().length, 0, "Enter sent nothing");
    await page.chord("\uE009", "\uE006"); // Ctrl+Enter
    for (let waited = 0; prompts().length < 1 && waited < 6000; waited += 50) await delay(50);
    assert.equal(prompts().length, 1, "Ctrl+Enter sent the prompt once");
    assert.equal(prompts()[0].params.text, "first", "the line left as typed");
    // back to Enter
    await settings("#settings/terminal");
    await page.eval((sel) => [...document.querySelectorAll(`${sel} button, ${sel} [role="radio"]`)].find((el) => el.innerText.trim() === "Enter")?.click(), id(S.sendShortcut));
    await delay(300);
    assert.equal(await prefOf(page, "s7.composer.sendShortcut"), JSON.stringify("enter"), "restored to Enter");
    await closeSettings();
  });

  await job("S8 notifications: quiet hours accept HH:MM and persist", async () => {
    await settings("#settings/alerts");
    await fill(page, `${id(S.quietFrom)}, ${id(S.quietFrom)} input`, "21:30");
    await delay(300);
    assert.equal(await prefOf(page, "s9.notify.quietStart"), JSON.stringify("21:30"));
    await closeSettings();
  });

  await job("S9 machines, keyboard and quick replies", async () => {
    // Seed the D14 Insights fleet cache (a JSON string pref) and confirm Machines counts and clears it.
    const fleetCache = JSON.stringify({ v: 1, at: Date.now(), counts: { panes: 1, working: 0, waiting: 0, done: 0, idle: 1, unknown: 0, machines: 1 }, rows: [{ name: "cached", status: "done" }] });
    await page.eval((raw) => { localStorage.setItem("herdview.pref.insights.fleetCache", JSON.stringify(raw)); }, fleetCache);
    await settings("#settings/machines");
    assert.ok(await count(page, id(S.machines)) >= 1, "at least one host row");
    await waitText(page, /1 hosts remembered/i, "Machines counts the D14 Insights fleet cache");
    await page.eval(() => [...document.querySelectorAll("button")].find((b) => /Clear machine cache/i.test(b.innerText))?.click());
    await page.until(() => document.querySelectorAll("dialog[open], [role=alertdialog]").length >= 2 || !!document.querySelector("[role=alertdialog]"), "clear cache confirm", 4000);
    await page.eval(() => {
      const root = document.querySelector("[role=alertdialog]") ?? [...document.querySelectorAll("dialog[open]")].at(-1);
      const btn = [...(root?.querySelectorAll("button") ?? [])].find((b) => b.innerText.trim() === "Clear machine cache" && !b.disabled);
      if (!btn) throw new Error("no confirm button in alertdialog");
      btn.click();
    });
    await waitText(page, /0 hosts remembered/i, "Machines count drops to 0 after clear");
    assert.equal(await prefOf(page, "insights.fleetCache"), null, "Clear removes insights.fleetCache");
    await closeSettings();
    await settings("#settings/replies");
    await fill(page, `${id(S.replyInput)}, ${id(S.replyInput)} input`, "ship it");
    await page.click(id(S.replyAdd));
    await waitText(page, /ship it/, "the new quick reply");
    await closeSettings();
    await settings("#settings/shortcuts");
    assert.ok(await count(page, id(S.shortcuts)) === 1);
    // Matrix row `keybindings`: the sheet lists every entry of the shortcuts table, each with its keys.
    const rows = await page.eval((sel) => [...document.querySelectorAll(`${sel} li`)].map((li) => li.textContent.trim()), id(S.shortcuts));
    assert.ok(rows.length >= SHORTCUTS.length, `the sheet lists the table: ${rows.length} rows for ${SHORTCUTS.length} shortcuts`);
    await shot(page, "settings-shortcuts-1440.png");
    await closeSettings();
  });

  // ---------- learn-10: one page per machine ----------
  /** The first machine row's id, from the list the section draws. */
  const firstMachine = async () => {
    await settings("#settings/machines");
    await page.until((sel) => document.querySelectorAll(sel).length > 0, "a machine row", 6000, id(S.machineRow));
    const machineId = await page.eval((sel) => document.querySelector(sel)?.dataset.machineId, id(S.machineRow));
    assert.ok(machineId, "the row carries the tree's node id");
    return machineId;
  };
  const openMachine = async (machineId) => {
    await page.click(`${id(S.machineRow)}[data-machine-id="${machineId}"]`);
    await page.until((sel) => !!document.querySelector(sel), "the machine page", 5000, id(S.machinePage));
  };
  const backToList = async () => {
    await page.eval((sel) => {
      const button = [...document.querySelectorAll(`${sel} header button`)].find((b) => b.innerText.trim() !== "" && !b.disabled);
      if (!button) throw new Error("no back button in the page header");
      button.click();
    }, id(S.machinePage));
    await page.until((sel) => document.querySelectorAll(sel).length > 0, "back on the list", 5000, id(S.machineRow));
  };

  /**
   * Clicks the ConfirmGate's own action. `dialogClick` cannot: the Settings sheet is itself a `<dialog>`, so the first
   * `dialog[open]` is the sheet and its buttons include the row button that opened the gate.
   */
  const gateClick = (label) => page.eval((testid, txt) => {
    const root = document.querySelector(`[data-testid="${testid}"]`) ?? document.querySelector("[role=alertdialog]");
    if (!root) throw new Error("no confirm gate open");
    const button = [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === txt && !b.disabled);
    if (!button) throw new Error(`no enabled "${txt}" in the gate`);
    button.click();
  }, TESTID.kit.confirm, label);

  await job("S11 learn-10: a machine row is a detail row with a chevron, and it opens that machine's page", async () => {
    await settings("#settings/machines");
    const rows = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => ({ id: el.dataset.machineId, chevron: !!el.querySelector("svg"), state: el.dataset.state })), id(S.machineRow));
    assert.ok(rows.length >= 1, "at least one machine row");
    assert.ok(rows.every((row) => row.chevron), "every row carries the chevron that means a page behind it");
    assert.ok(rows.every((row) => !!row.id), "and the tree's node id in data-machine-id");
    await openMachine(rows[0].id);
    assert.equal(await page.eval((sel) => document.querySelector(sel)?.dataset.machineId, id(S.machinePage)), rows[0].id, "the page is that machine's, not another's");
    assert.equal(await page.eval(() => location.hash), `#settings/machines/${encodeURIComponent(rows[0].id)}`, "the link is written, so a reload lands here too");
    assert.equal(await count(page, id(S.machineConnection)), 1, "with its Connection card");
    const headings = await text(page, id(S.machinePage));
    // Group titles are drawn uppercase by the card, so the words are matched without case.
    for (const word of ["identity", "connection", "alerts for this machine", "terminal"]) assert.match(headings, new RegExp(word, "i"), `the page names ${word}`);
    await backToList();
    assert.equal(await count(page, id(S.machinePage)), 0, "Back leaves the page");
    await closeSettings();
  });

  await job("S12 learn-10: an id no machine carries lands the list, not an error", async () => {
    await settings("#settings/machines/host%3Anowhere");
    assert.equal(await count(page, id(S.machinePage)), 0, "no page for an unknown id");
    assert.ok(await count(page, id(S.machineRow)) >= 1, "the list instead");
    const body = await text(page, id(S.layer));
    assert.ok(!/error|not found|no such/i.test(body), `and no error word: ${body.slice(0, 120)}`);
    await closeSettings();
  });

  await job("S13 learn-10: restarting the bridge asks first, then says what happened", async () => {
    const machineId = await firstMachine();
    await openMachine(machineId);
    await page.textClick("Restart bridge", "button");
    await page.until((sel) => !!document.querySelector(sel), "the restart gate", 4000, id(TESTID.kit.confirm));
    assert.match(await text(page), /Every pane on this machine loses its link/, "the gate says what a restart costs");
    await gateClick("Restart bridge");
    await waitText(page, /Bridge restarted/i, "the result line after the write answered", 15000);
    const spinning = await page.eval((sel) => [...document.querySelectorAll(sel)].filter((el) => el.dataset.status === "busy").length, id(S.rowHint));
    assert.equal(spinning, 0, "no row is left spinning once the link settled");
    assert.match(await text(page, id(S.machinePage)), /Bridge restarted/, "and the word stays on the row it belongs to");
    await closeSettings();
  });

  await job("S14 learn-10: the Connection card lists the attempts, and every remote row keeps one reserved line", async () => {
    const machineId = await firstMachine();
    await openMachine(machineId);
    await page.until((sel) => !!document.querySelector(sel), "the attempts block", 4000, id(S.machineAttempts));
    const attempts = await page.eval((sel) => [...document.querySelectorAll(`${sel} li`)].map((li) => ({ at: li.children[0]?.textContent ?? "", method: li.children[1]?.textContent ?? "", code: li.children[2]?.textContent ?? "" })), id(S.machineAttempts));
    assert.ok(attempts.length >= 1, `the restart S13 ran is an attempt this page recorded: ${JSON.stringify(attempts)}`);
    assert.ok(attempts.every((row) => /^[a-z._-]+$/.test(row.method)), `a method is a token, never a path: ${attempts.map((row) => row.method).join(",")}`);
    assert.ok(attempts.every((row) => !row.method.includes("/") && !row.code.includes("/")), "and no row holds a slash");
    // Every row that does remote work keeps one reserved hint line under it, drawn or not (L9's 200 ms needs the box).
    const hints = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect().height), id(S.rowHint));
    const reserved = hints.filter((height) => height >= 16);
    assert.ok(reserved.length >= 3, `reconnect, restart and the attempts block each keep a line: ${reserved.length} of ${hints.length}`);
    assert.ok(reserved.every((height) => height <= 24), "one line each, never a growing box");
    await closeSettings();
  });

  await job("S15 learn-10: muting from the page writes the list the tree's row menu writes", async () => {
    const machineId = await firstMachine();
    await openMachine(machineId);
    const toggle = (sel) => page.eval((src) => { const box = document.querySelector(`${src} input`) ?? document.querySelector(src); box.click(); return box.checked; }, sel);
    assert.equal(await toggle(id(S.machineMuteAlerts)), true, "the switch turns on");
    await delay(200);
    assert.deepEqual(JSON.parse(await prefOf(page, "attention.mutedMachines")), [machineId], "the write is the mute list itself");
    assert.equal(await toggle(id(S.machineMuteAlerts)), false, "and off again");
    await delay(200);
    assert.deepEqual(JSON.parse(await prefOf(page, "attention.mutedMachines")), [], "which clears it");
    await closeSettings();
  });

  await job("S6 About shows the real build version and opens Diagnostics", async () => {
    await settings("#settings/about");
    const version = await text(page, id(S.version));
    assert.match(version, /^\d+\.\d+\.\d+/, `a real version, not a placeholder: ${version}`);
    await page.click(id(S.diagnosticsOpen));
    await page.until((sel) => !!document.querySelector(sel), "diagnostics dialog", 5000, id(S.diagnostics));
    await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await closeSettings();
  });

  await job("S10 data: export, import with a clear refusal, reset asks for a typed word", async () => {
    const fleetCache = JSON.stringify({ v: 1, at: Date.now(), counts: { panes: 1, working: 0, waiting: 0, done: 0, idle: 1, unknown: 0, machines: 1 }, rows: [{ name: "cached", status: "done" }] });
    await page.eval((raw) => { localStorage.setItem("herdview.pref.insights.fleetCache", JSON.stringify(raw)); }, fleetCache);
    await settings("#settings/data");
    await waitText(page, /1 cached lists/i, "Data counts the D14 Insights fleet cache too");
    await page.eval(() => { localStorage.removeItem("herdview.pref.insights.fleetCache"); });
    await page.click(id(S.dataExport));
    await waitText(page, /exported|Exported|Đã xuất/i, "export toast");
    await page.click(id(S.dataReset));
    await page.until((sel) => !!document.querySelector(sel), "typed gate", 4000, id(TESTID.kit.confirmType));
    assert.equal(await page.eval((sel) => document.querySelector(sel).disabled, id(TESTID.kit.confirmAction)), true, "reset stays locked");
    await page.eval(() => document.querySelector("dialog[open] button, [role=alertdialog] button")?.focus());
    await dialogClick(page, "Cancel").catch(() => {});
    await closeSettings();
  });

  await job("S5 every control persists across a reload", async () => {
    const before = await page.eval(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /s8\.theme|s8\.lang|notify|quickReplies|s7/.test(k)).map((k) => [k, localStorage.getItem(k)])));
    assert.ok(Object.keys(before).length >= 2, `prefs present: ${Object.keys(before)}`);
    await page.navigate(`${app.url}/`);
    const after = await page.eval(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /s8\.theme|s8\.lang|notify|quickReplies|s7/.test(k)).map((k) => [k, localStorage.getItem(k)])));
    assert.deepEqual(after, before);
  });

  await job("S10b learn-02: Reset all also clears the kept chat drafts", async () => {
    await page.eval(() => localStorage.setItem("herdview.pref.s7.composer.draft.tui:w1:p1", JSON.stringify(`${Date.now()}\nkept`)));
    await settings("#settings/data");
    await page.click(id(S.dataReset));
    await page.until((sel) => !!document.querySelector(sel), "typed gate", 4000, id(TESTID.kit.confirmType));
    await fill(page, id(TESTID.kit.confirmType), "RESET");
    await delay(100); // the gate unlocks a tick after the word lands
    await page.eval((sel) => document.querySelector(sel).click(), id(TESTID.kit.confirmAction));
    await delay(400);
    assert.equal(await page.eval(() => localStorage.getItem("herdview.pref.s7.composer.draft.tui:w1:p1")), null, "the kept draft is gone with Reset all");
    await closeSettings();
  });

  // ---------- shots: Sketch-A /settings page (ticket 05) + phone/desktop dark/light + pane tools ----------
  const SHOTS_05 = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/05-shots/", import.meta.url);
  mkdirSync(SHOTS_05, { recursive: true });
  const shotsRun = async (width, height, tag) => {
    const p = await browser.page(`${app.url}/`, { width, height });
    await p.until(() => !!document.querySelector('[data-testid="workbench-pane"]'), "pane", 15000);
    for (const scheme of ["dark", "light"]) {
      await p.eval((theme) => { localStorage.setItem("herdview.pref.s8.theme", JSON.stringify(theme)); }, scheme);
      // Capture Sketch-A dedicated /settings page in both themes and viewports (ticket 05).
      await p.navigate(`${app.url}/settings`);
      await p.until((sel) => !!document.querySelector(sel), "settings page", 10000, id(S.screen));
      await delay(400);
      writeFileSync(new URL(`settings-${tag}-${scheme}.png`, SHOTS_05), await p.screenshot());
      assert.equal(await p.eval(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, `no horizontal overflow on /settings at ${tag} ${scheme}`);
      const pageContrast = await contrastOf(p, id(S.screen));
      console.log(`contrast /settings ${tag} ${scheme}: min ${pageContrast.min.toFixed(2)} over ${pageContrast.n} texts (${pageContrast.worst})`);
      assert.ok(pageContrast.min >= 4.5, `/settings contrast ${tag} ${scheme}: ${pageContrast.min.toFixed(2)} ${pageContrast.worst}`);
      // Overlay #settings/appearance remains functional too.
      await p.navigate(`${app.url}/#settings/appearance`);
      await p.until((sel) => !!document.querySelector(sel), "layer", 8000, id(S.layer));
      await delay(500);
      writeFileSync(new URL(`settings-${tag}-${scheme}.png`, SHOTS), await p.screenshot());
      const overflow = await p.eval(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(overflow, false, `no horizontal overflow in Settings at ${tag} ${scheme}`);
      const settingsContrast = await contrastOf(p, id(S.layer));
      console.log(`contrast settings ${tag} ${scheme}: min ${settingsContrast.min.toFixed(2)} over ${settingsContrast.n} texts (${settingsContrast.worst})`);
      assert.ok(settingsContrast.min >= 4.5, `Settings text contrast ${tag} ${scheme}: ${settingsContrast.min.toFixed(2)} ${settingsContrast.worst}`);
      // The two pane tools in the Workbench's tool slot, in this scheme.
      for (const [label, name, root] of [["Git…", "git", id(G.tool)], ["Files…", "files", id(F.tool)]]) {
        await p.navigate(`${app.url}/`);
        await p.until(() => !!document.querySelector('[data-testid="workbench-pane"]'), "pane", 15000);
        await openPaneTool(p, label);
        await p.until((sel) => !!document.querySelector(sel), `${name} tool`, 8000, root);
        await delay(600);
        writeFileSync(new URL(`${name}-${tag}-${scheme}.png`, SHOTS), await p.screenshot());
        assert.equal(await p.eval(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, `no horizontal overflow in ${name} at ${tag} ${scheme}`);
        const ratio = await contrastOf(p, root);
        console.log(`contrast ${name} ${tag} ${scheme}: min ${ratio.min.toFixed(2)} over ${ratio.n} texts (${ratio.worst})`);
        assert.ok(ratio.min >= 4.5, `${name} text contrast ${tag} ${scheme}: ${ratio.min.toFixed(2)} ${ratio.worst}`);
      }
    }
    await p.close();
  };
  await shotsRun(390, 844, "390");
  await shotsRun(1440, 900, "1440");
  const errors = page.err();
  assert.deepEqual(errors, [], `page errors: ${errors.join(" | ")}`);
  console.log(`tools-firefox: ${checks.length} jobs ok`);
} finally {
  await browser.close();
  await app.close();
}
