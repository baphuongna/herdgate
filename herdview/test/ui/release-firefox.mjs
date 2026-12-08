// node test/ui/release-firefox.mjs <isolated build>
// O9-4 (O9-release-core.md §1–§2, §6; 02-design-release.md §3.1–§3.2, §4–§7; D12): the read-only release
// evidence in the Git panel — `ReleaseHistory` above the commit list in the History tab and
// `ReleaseChecklist` in a sheet. Fixture: three records of the host's own proof store (the 0.16.11 record
// as it really is — every bundle step passed, two suites failed — plus an approved-but-unprobed deploy
// and a rollback with no probe), one empty store. Checked at 1440×900 and 390×844 (coarse):
// nothing is read before the History tab is opened, "Read again" is one read (no poll, waited out),
// the checklist opens the record the row names, six steps with the three suites under Package, `failed1`
// readable as text without colour, no checkbox and no run/approve/rollback control anywhere in the
// accessibility tree, no sideways scroll at 390, every control ≥ 44×44 on the phone, text ≥ 4.5:1 in both
// themes, nothing written to any backend, and — when the bridge drops — the shell takes the workbench down (no row
// drawn, nothing read) and the block mounts once, reads once when the bridge comes back.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { releaseStatusOf, summarizeRelease, whitelistReleaseRecord } from "../../src/lib/protocol/release.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_RELEASE_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

// ---- fixture: bản ghi thật của kho (hình dạng §2), ba trạng thái khác nhau ----
const COMMIT_A = "7d98c58af547c84929e839db6a84f94d259520b8";
const COMMIT_B = "101a7193c0d61f0c0c6f2c5b1c8e3b9a2d4f6a70";
const COMMIT_C = "85ef006e11112222333344445555666677778888";
const ID_A = "rel_7d98c58_0.16.11";
const ID_B = "rel_101a719_0.17.0";
const ID_C = "rel_85ef006_0.16.10";
const SHA512 = "YKQn0pw14XoEsp1QdT4F0cfvonhlM3qhfaaH8PaRYnq093m5ljx/3DKs6Fs3BgQSd+b5oFm4lmBAkHpVzU+bug==";

const step = (over) => ({ durationMs: 12, expected: null, observed: null, note: null, facts: {}, ...over });
const record = ({ id, version, commit, tag, first, updated, suiteStatus, deploys, extra = [] }) => ({
  schema: "herdgate.release-proof.v1",
  releaseId: id,
  repo: { origin: "https://github.com/baphuongna/herdgate.git", commit, tag, package: "@bom0792/herdgate", version },
  firstRecordedAt: first,
  updatedAt: updated,
  steps: [
    step({ step: "bump", status: "pass", at: first, expected: version, observed: `${version} / ${version} / ${version}`, source: { kind: "git", ref: commit }, facts: { manifest: version, lock: version } }),
    step({ step: "tag", status: "pass", at: first, expected: commit, observed: commit, source: { kind: "git", ref: tag }, facts: { annotated: true } }),
    step({ step: "package", status: "pass", at: first, expected: version, observed: version, source: { kind: "tarball", ref: `bom0792-herdgate-${version}.tgz` },
      facts: { sha1: "1ab93c6bf7f7a8cefeb2344e4f98af6a29b4fb8b", sha512: SHA512, files: 869 } }),
    ...["root-unit", "herdview-unit", "verify-full"].map((suite) => step({
      step: "package", status: suiteStatus[suite], at: first, expected: "exit 0; 0 fail", observed: suiteStatus[suite] === "pass" ? "exit 0; 0 fail" : "exit 1; 2 fail",
      source: { kind: "suite", ref: suite }, note: suiteStatus[suite] === "pass" ? null : "Suite lỗi, thiếu kết quả, hoặc có retry; không tự chấp nhận flake.",
      facts: { tests: 741, pass: 723, fail: suiteStatus[suite] === "pass" ? 0 : 2, skipped: 16, checkout: "shared-clone",
        failed1: suiteStatus[suite] === "pass" ? undefined : "loop.status: state dir with state.json + a 30-line loop.log answers the capped shape" },
    })),
    step({ step: "registry", status: "pass", at: first, expected: "1ab93c6b sha512", observed: "1ab93c6b sha512", source: { kind: "npm", ref: `@bom0792/herdgate@${version}` },
      facts: { shasum: "1ab93c6bf7f7a8cefeb2344e4f98af6a29b4fb8b", integrity: `sha512-${SHA512}`, latest: version } }),
    ...extra,
  ],
  deploys,
});

const FIXTURE = [
  // 0.16.11 như kho thật: hai suite fail; deploy có probe pass nhưng CHƯA có ownerApproval.
  record({
    id: ID_A, version: "0.16.11", commit: COMMIT_A, tag: "v0.16.11",
    first: "2026-12-07T16:53:37.208Z", updated: "2026-12-08T02:30:41.585Z",
    suiteStatus: { "root-unit": "fail", "herdview-unit": "fail", "verify-full": "pass" },
    deploys: [{ deployId: "gate@2574867", environment: "gate", at: "2026-12-07T00:32:51.000Z", unit: "herdgate.service",
      facts: { environment: "gate", MainPID: 2574867, WorkingDirectory: "herdgate-cloud-0.16.11", NRestarts: 0 },
      ownerApproval: null, rollbackOf: null, probe: "pass" }],
    extra: [
      step({ step: "deploy", status: "pending", at: "2026-12-08T02:30:41.584Z", source: { kind: "systemd", ref: "herdgate.service" }, note: "Chưa có ownerApproval.", expected: "0.16.11 @ herdgate-cloud-0.16.11", observed: "0.16.11 @ herdgate-cloud-0.16.11" }),
      step({ step: "probe", status: "pass", at: "2026-12-08T02:30:41.585Z", source: { kind: "http", ref: "gate.example.test" }, expected: "17/17 khớp; healthz ok", observed: "17/17 khớp; healthz ok",
        facts: { files: 17, matched: 17, mismatched: 0, deployId: "gate@2574867" } }),
    ],
  }),
  // 0.17.0: mọi bước đạt, deploy được owner duyệt, probe pass sau đó → "đang phục vụ, đã kiểm".
  record({
    id: ID_B, version: "0.17.0", commit: COMMIT_B, tag: "v0.17.0",
    first: "2026-12-09T05:00:00.000Z", updated: "2026-12-09T05:20:00.000Z",
    suiteStatus: { "root-unit": "pass", "herdview-unit": "pass", "verify-full": "pass" },
    deploys: [{ deployId: "gate@3100001", environment: "gate", at: "2026-12-09T05:10:00.000Z", unit: "herdgate.service",
      facts: { environment: "gate", MainPID: 3100001, WorkingDirectory: "herdgate-cloud-0.17.0", NRestarts: 0 },
      ownerApproval: { by: "bom", at: "2026-12-09T05:09:30.000Z", note: "owner duyệt phát hành" }, rollbackOf: null, probe: "pass" }],
    extra: [step({ step: "probe", status: "pass", at: "2026-12-09T05:11:00.000Z", source: { kind: "http", ref: "gate.example.test" }, facts: { deployId: "gate@3100001", matched: 17 } })],
  }),
  // 0.16.10: rollback ĐÃ GHI nhưng chưa probe → chưa được gọi là đang phục vụ.
  record({
    id: ID_C, version: "0.16.10", commit: COMMIT_C, tag: "v0.16.10",
    first: "2026-12-05T08:00:00.000Z", updated: "2026-12-06T09:00:00.000Z",
    suiteStatus: { "root-unit": "pass", "herdview-unit": "pass", "verify-full": "pass" },
    deploys: [{ deployId: "gate@2550000", environment: "gate", at: "2026-12-06T09:00:00.000Z", unit: "herdgate.service",
      facts: { environment: "gate", MainPID: 2550000 }, ownerApproval: { by: "bom", at: "2026-12-06T08:59:00.000Z", note: "quay lui" }, rollbackOf: ID_A, probe: "pending" }],
    extra: [],
  }),
];
/** Store answers: either the three records or an empty store ("chưa có nguồn"). */
const store = (rows) => ({
  rows,
  calls: [],
  async call(method, params) {
    this.calls.push({ method, params });
    if (method === "release.list") {
      // The adapter's own order (§3 of the brief): `firstRecordedAt` newest first.
      const sorted = [...this.rows].sort((a, b) => Date.parse(b.firstRecordedAt) - Date.parse(a.firstRecordedAt));
      const page = sorted.slice(0, params?.limit ?? 20);
      return { ok: true, records: page.map((row) => summaryOf(row)), nextCursor: null, skipped: 0, source: this.rows.length === 0 ? "missing" : "store" };
    }
    const found = this.rows.find((row) => row.releaseId === params?.releaseId);
    return found === undefined ? { ok: false, error: "not_found" } : { ok: true, record: withStatus(found) };
  },
});
/**
 * What the adapter sends: the REAL protocol functions, so the fixture cannot drift from the wire shape
 * (a status bug is caught by test/release-protocol.test.ts, not silently mirrored here).
 */
const clean = (row) => {
  const record = whitelistReleaseRecord(row);
  if (record === null) throw new Error(`fixture record ${row.releaseId} is not §2: ${JSON.stringify(row).slice(0, 200)}`);
  return record;
};
const summaryOf = (row) => summarizeRelease(clean(row));
const withStatus = (row) => ({ ...clean(row), status: releaseStatusOf(clean(row)) });

const WORKTREE = { path: "/repo/app-main", label: "app-main", branch: "main", repo_key: "app", repo_name: "app", is_linked_worktree: false };
// `cwd` is what the ⋯ menu needs to offer Git… (a Herdr TUI pane with a working directory).
const PANE = { pane_id: "start", workspace_id: "w", tab_id: "t", label: "Start pane", agent_status: "idle", cwd: "/repo/app-main" };
const COMMITS = [
  { hash: COMMIT_A, parents: [], author: "bom", at: Date.parse("2026-12-07T00:00:00Z"), subject: "release 0.16.11", refs: ["tag: v0.16.11"] },
  { hash: COMMIT_B, parents: [COMMIT_A], author: "bom", at: Date.parse("2026-12-09T00:00:00Z"), subject: "release 0.17.0", refs: ["HEAD -> main"] },
];

/** The tui backend: Herdr's own answers for panes/worktrees/git, and the release store behind `release.*`. */
function fakeTui(releases) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.rpc = async (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot"
      ? { snapshot: { focused_pane_id: "start", panes: [PANE], agents: [{ ...PANE, agent: "pi", terminal_title: PANE.label, terminal_title_stripped: PANE.label }], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] } }
      : method === "pane.read" ? { text: "Output\r\n$ " } : {};
    const recorded = rpc(method, params, scope);
    if (method === "worktree.list") return { worktrees: [WORKTREE] };
    if (method === "git.status") return { branch: "main", head: COMMIT_B, upstream: "origin/main", ahead: 0, behind: 0, merging: false, files: [], truncated: false };
    if (method === "git.log") return { commits: COMMITS, limit: params.limit };
    if (method === "git.show") return { text: `commit ${COMMITS[0].hash}\n\n    release\n`, truncated: false };
    if (method === "release.list" || method === "release.read") return releases.call(method, params);
    return recorded;
  };
  return tui;
}

const bridgeOf = (tui, dist) => createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
const step_ = (name) => console.log(`step: ${name}`);
const HISTORY = '[data-testid="release-history"]';
const ROWS = `${HISTORY} [data-testid="release-row"]`;
const SHEET = '[data-testid="release-checklist-sheet"]';
const CHECKLIST = '[data-testid="release-checklist"]';
const STEPS = `${CHECKLIST} [data-testid="release-step"]`;
const readCalls = (releases) => releases.calls.map((call) => ({ method: call.method, params: call.params }));

/** The ⋯ of a pane: the toolbar's on a wide frame, the header's at phone width (D02 E1). */
const PANE_MENU = '#hv-landscape-pane-actions button[data-testid="pane-tools"], .hv-pane-header button[data-testid="pane-tools"], .hv-pane-toolbar button[data-testid="pane-tools"]';

/** Open the Git panel of the pane and switch to its History tab (the release block lives there). */
async function openHistory(page) {
  await page.until((sel) => !!document.querySelector(sel), "the pane's ⋯ menu", 12_000, PANE_MENU);
  await page.click(PANE_MENU);
  await page.until(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((el) => el.getClientRects().length > 0 && el.innerText.trim() === "Git…"), "the ⋯ menu with Git…", 8000);
  await page.textClick("Git…", '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
  await page.until((sel) => !!document.querySelector(sel), "the Git panel", 12_000, '[data-testid="git-view"]');
  await page.textClick("History", '[role="tab"], button');
  await page.until((sel) => !!document.querySelector(sel), "the History tab with the release block", 12_000, HISTORY);
}

/** Blueprint §14 A6: every visible text leaf under `root` against its first opaque background. */
const contrast = (page, root, theme) => page.eval(async (root, theme) => {
  const top = document.documentElement, before = top.dataset.theme;
  top.dataset.theme = theme;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await new Promise((done) => setTimeout(done, 250));
  const parse = (c) => {
    if (!c) return null;
    const box = (parse.box ??= document.createElement("canvas").getContext("2d"));
    box.fillStyle = "#000"; box.fillStyle = c;
    const out = String(box.fillStyle);
    if (out.startsWith("#")) { const h = out.length === 4 ? out.slice(1).split("").map((x) => x + x).join("") : out.slice(1, 7); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
    const m = out.match(/^rgba?\(([^)]+)\)$/); if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const bgOf = (el) => { for (let node = el; node && node !== top; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a >= 0.999) return c; } return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 17, g: 15, b: 13, a: 1 }; };
  const fails = [];
  for (const host of document.querySelectorAll(root)) for (const el of host.querySelectorAll("*")) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if (el.closest(":disabled, [aria-disabled=\"true\"]")) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)) continue;
    const fg = parse(s.color), bg = bgOf(el);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && (Number(s.fontWeight) || 400) >= 700);
    const c = fg && bg ? Math.round(ratio(fg, bg) * 100) / 100 : null;
    if (c == null || c < (large ? 3 : 4.5)) fails.push({ where: el.tagName.toLowerCase() + "." + String(el.className).split(/\s+/)[0], text: el.textContent.trim().slice(0, 30), c });
  }
  top.dataset.theme = before;
  return fails;
}, root, theme);

/** Every control a person can hit under `root` is at least 44×44 (phone, coarse). */
const smallControls = (page, root) => page.eval((root) => [...document.querySelectorAll(`${root} button, ${root} select, ${root} summary`)]
  .filter((el) => el.getClientRects().length > 0)
  .map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName.toLowerCase(), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; })
  .filter((c) => c.w < 44 || c.h < 44), root);

const browser = await firefox({ preset: "desktop" });
try {
  // ---------------- desktop 1440×900, fine pointer, read scope ----------------
  step_("desktop: nothing is read before the History tab is opened, then exactly one `release.list`");
  const releases = store(FIXTURE);
  const tui = fakeTui(releases);
  const bridge = bridgeOf(tui, dist);
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  let bridgeOpen = true;
  let bridge2 = null;
  try {
    const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
    await page.until(() => !!document.querySelector("button"), "app ready", 12_000);
    assert.deepEqual(readCalls(releases), [], "the release store is not read while another view is open");
    await openHistory(page);
    await page.until((sel) => document.querySelectorAll(sel).length === 3, "the three records of the store", 12_000, ROWS);
    assert.deepEqual(readCalls(releases), [{ method: "release.list", params: { limit: 20 } }], "one read, one page, when the block mounts");
    const rows = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => ({
      id: el.getAttribute("data-release"), status: el.getAttribute("data-status"), text: el.innerText.replace(/\s+/g, " "),
    })), ROWS);
    assert.deepEqual(rows.map((row) => row.id), [ID_B, ID_A, ID_C], "newest first, as the store sorts");
    assert.deepEqual(rows.map((row) => row.status), ["verified-serving", "failed", "approved-unprobed"]);
    assert.ok(rows[0].text.includes("Serving, checked") && rows[0].text.includes("0.17.0") && rows[0].text.includes("7d98c58") === false, `the serving row names its version and commit: ${rows[0].text}`);
    assert.ok(rows[0].text.includes(COMMIT_B.slice(0, 8)), "the 8-hex commit is on the row");
    // `failed1` đọc được bằng chữ, không cần màu: hàng fail nêu đúng hai suite.
    assert.ok(rows[1].text.includes("Failed steps: package/root-unit, package/herdview-unit"), `the failed row says which steps failed: ${rows[1].text}`);
    assert.ok(rows[1].text.includes("Failed") && rows[2].text.includes("Approved, not probed"), "each status is a word, not only a colour");

    if (shots) await writeFile(join(shots, "desktop-1440x900-history.png"), await page.screenshot());

    step_("desktop: 'Read again' is one more read — the block does not poll");
    await page.click('[data-testid="release-reread"]');
    await until(() => releases.calls.length === 2, 8000);
    await new Promise((done) => setTimeout(done, 5500));
    assert.deepEqual(readCalls(releases), [
      { method: "release.list", params: { limit: 20 } },
      { method: "release.list", params: { limit: 20 } },
    ], "two reads in total after 5.5 s of sitting still: no timer refills it");

    step_("desktop: a row opens the record it names — six steps, three suites under Package, `failed1` as text");
    await page.eval((sel) => document.querySelector(sel)?.focus(), `[data-release="${ID_A}"]`);
    await page.click(`[data-release="${ID_A}"]`);
    await page.until((sel) => document.querySelectorAll(sel).length === 9, "the checklist with its nine proof rows", 8000, STEPS);
    assert.deepEqual(readCalls(releases).at(-1), { method: "release.read", params: { releaseId: ID_A } }, "release.read asks for the row's own id");
    const sheet = await page.eval((sel, stepsSel) => ({
      release: document.querySelector(sel)?.getAttribute("data-release"),
      steps: [...document.querySelectorAll(stepsSel)].map((el) => ({ step: el.getAttribute("data-step"), suite: el.getAttribute("data-suite"), status: el.getAttribute("data-status"), text: el.innerText.replace(/\s+/g, " ") })),
    }), CHECKLIST, STEPS);
    assert.equal(sheet.release, ID_A, "the sheet's own data-release");
    assert.deepEqual(sheet.steps.map((entry) => entry.suite == null ? entry.step : `${entry.step}/${entry.suite}`),
      ["bump", "tag", "package", "package/root-unit", "package/herdview-unit", "package/verify-full", "registry", "deploy", "probe"],
      "six steps in order, the three suites directly under Package");
    const failedSuite = sheet.steps.find((entry) => entry.suite === "root-unit");
    assert.equal(failedSuite.status, "fail");
    assert.ok(failedSuite.text.includes("Failed") && failedSuite.text.includes("exit 0; 0 fail") && failedSuite.text.includes("exit 1; 2 fail"),
      `the failed suite says so in words, with expected and observed: ${failedSuite.text}`);
    // `failed1` — the name of the test that failed — is inside the proof, opened by a keyboard-reachable button.
    await page.eval((sel) => [...document.querySelectorAll(sel)].find((el) => el.getAttribute("data-suite") === "root-unit")?.querySelector('[data-testid="release-step-receipt"]')?.click(), STEPS);
    const failedFacts = await page.until((sel) => {
      const text = [...document.querySelectorAll(sel)].find((el) => el.getAttribute("data-suite") === "root-unit")?.innerText ?? "";
      return text.includes("loop.status: state dir with state.json") ? text : null;
    }, "the failed test's own name in the proof", 6000, STEPS);
    assert.ok(failedFacts.includes("failed1"), "the fact is named, not hidden in a tooltip");
    assert.ok(failedFacts.includes("shared-clone"), "the checkout fact rides along: it is a basename, not a path");
    assert.equal((await page.eval((sel) => document.querySelector(sel)?.innerText.trim() ?? "", '[data-testid="release-checklist-status"]')), "Failed",
      "the sheet's own status word is the record's state, as text");
    // The proof of a step opens its own facts: the digest is there, never hidden behind hover.
    await page.click(`[data-testid="release-step"]:nth-child(3) [data-testid="release-step-receipt"]`);
    await page.until((sel) => !!document.querySelector(sel), "the tarball's facts", 4000, `${CHECKLIST} [data-testid="release-facts"]`);
    assert.ok(await page.eval((sel) => document.querySelector(sel)?.innerText ?? "", `${CHECKLIST} [data-testid="release-facts"]`).then((text) => text.includes("1ab93c6bf7f7a8cefeb2344e4f98af6a29b4fb8b")), "the artifact sha1 is in the proof");

    step_("desktop: no checkbox, no run/approve/rollback — the whole tree, by role and by label");
    const tree = await page.eval((sel) => {
      const root = document.querySelector(sel);
      const boxes = [...root.querySelectorAll('input[type="checkbox"], [role="checkbox"], [role="switch"]')].map((el) => el.outerHTML.slice(0, 80));
      const buttons = [...root.querySelectorAll("button")].map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim());
      return { boxes, buttons };
    }, CHECKLIST);
    assert.deepEqual(tree.boxes, [], "no checkbox anywhere in the checklist");
    // Every button is a read: "View proof: <step>" or "Read again". No "Deploy", "Approve", "Run", "Rollback".
    assert.deepEqual(tree.buttons.filter((label) => !/^(View proof: .+|Read again)$/.test(label)), [],
      `only "View proof: <step>" and "Read again": ${JSON.stringify(tree.buttons)}`);
    assert.equal(tree.buttons.filter((label) => label.startsWith("View proof: ")).length, 9, "one proof button per step row");
    if (shots) await writeFile(join(shots, "desktop-1440x900-checklist.png"), await page.screenshot());

    step_("desktop: a row without proof says so; a record with an approved-but-unprobed deploy is not called serving");
    await page.key("\uE00C");
    await page.until((sel) => !document.querySelector(sel), "Esc closes the checklist", 4000, SHEET);
    await page.click(`[data-release="${ID_C}"]`);
    await page.until((sel) => document.querySelectorAll(sel).length === 9, "the rollback record and its rows", 8000, STEPS);
    assert.equal((await page.eval((sel) => document.querySelector(sel)?.innerText.trim() ?? "", '[data-testid="release-checklist-status"]')), "Approved, not probed",
      "a rollback with owner approval and no probe is approved, not serving");
    // 0.16.10 recorded no deploy/probe step at all: those two rows say "No proof" instead of inventing one.
    const rowsC = await page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => ({ step: el.getAttribute("data-step"), suite: el.getAttribute("data-suite"), status: el.getAttribute("data-status") })), STEPS);
    assert.deepEqual(rowsC.filter((entry) => entry.status === "missing").map((entry) => entry.step), ["deploy", "probe"],
      "a step with no record says so; nothing is filled in");
    assert.ok((await page.eval((sel) => document.querySelector(sel)?.innerText ?? "", CHECKLIST)).includes("No proof for this step yet."), "the missing row says it in words");
    await page.key("\uE00C");
    await page.until((sel) => !document.querySelector(sel), "Esc closes it again", 4000, SHEET);

    step_("desktop: the bridge drops — the shell takes the workbench down, nothing is read, and on reconnect the block mounts once and reads once");
    const port = bridge.server.address().port;
    const readsBeforeDrop = releases.calls.length;
    bridge.close();
    bridgeOpen = false;
    // Measured 08/12: a local host that is reconnecting is not drawn — the shell shows "Showing what this
    // browser saw last" in place of the workbench. So nothing of this block can claim "serving" while the
    // connection is down. The block's own `offline` branch ("Observed only") is for a host whose pane stays
    // mounted (a scoped fleet host); this one-host suite does not exercise it — release-protocol.test.ts does.
    await page.until(() => !document.querySelector('[data-testid="git-view"]') && /Showing what this browser saw last/.test(document.body.innerText),
      "the shell's own reconnecting state in place of the workbench", 15_000);
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, ROWS), 0, "no release row is drawn while reconnecting");
    await new Promise((done) => setTimeout(done, 1500));
    assert.equal(releases.calls.length, readsBeforeDrop, "nothing reaches the store while the connection is down");
    // The bridge comes back on the same port: the session reconnects by itself and the panel is restored.
    bridge2 = bridgeOf(fakeTui(releases), dist);
    bridge2.server.listen(port, "127.0.0.1");
    await once(bridge2.server, "listening");
    await page.until((sel) => document.querySelectorAll(sel).length === 3, "the release rows after the reconnect", 30_000, ROWS);
    assert.deepEqual(await page.eval((sel) => [...document.querySelectorAll(`${sel} [data-testid="release-status"]`)].map((el) => el.innerText.trim()), ROWS),
      ["Serving, checked", "Failed", "Approved, not probed"], "the words come back with the connection");
    await new Promise((done) => setTimeout(done, 5000));
    assert.deepEqual(readCalls(releases).slice(readsBeforeDrop), [{ method: "release.list", params: { limit: 20 } }],
      "a reconnect is one mount and one read — then nothing for 5 s");

    // The reconnect attempts made while the bridge was down are the browser's own console errors, not the app's.
    assert.deepEqual(page.err().filter((line) => !/can(?:\u2019|')t establish a connection to the server at ws:/.test(line)), []);
    await page.close();
  } finally {
    if (bridgeOpen) bridge.close();
    bridge2?.close();
  }
  console.log("desktop: lazy read, three states as words, six steps with suites, failed1 as text, no checkbox or run control, nothing written");

  // ---------------- empty store: "chưa có nguồn" ----------------
  step_("desktop: an empty store says there is no source — no fake total, no tag button");
  const emptyReleases = store([]);
  const emptyBridge = bridgeOf(fakeTui(emptyReleases), dist);
  emptyBridge.server.listen(0, "127.0.0.1");
  await once(emptyBridge.server, "listening");
  try {
    const page = await browser.page(`http://127.0.0.1:${emptyBridge.server.address().port}/`, { width: 1440, height: 900 });
    await page.until(() => !!document.querySelector("button"), "app ready", 12_000);
    await openHistory(page);
    await page.until((sel) => !!document.querySelector(sel), "the empty state", 12_000, '[data-testid="release-history-empty"]');
    const text = await page.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", HISTORY);
    assert.ok(text.includes("No release evidence on this host"), `the empty state is its own sentence: ${text}`);
    assert.ok(text.includes("Nothing here creates a tag"), "and it says what this screen does not do");
    assert.equal(await page.eval((sel) => document.querySelectorAll(sel).length, ROWS), 0);
    await page.close();
  } finally {
    emptyBridge.close();
  }
  await browser.close();

  // ---------------- phone 390×844, coarse ----------------
  step_("phone 390×844: one column, 44×44, nothing sideways, the sheet readable");
  const phone = await firefox({ preset: "phone" });
  try {
    const phoneReleases = store(FIXTURE);
    const phoneBridge = bridgeOf(fakeTui(phoneReleases), dist);
    phoneBridge.server.listen(0, "127.0.0.1");
    await once(phoneBridge.server, "listening");
    try {
      const page = await phone.page(`http://127.0.0.1:${phoneBridge.server.address().port}/`, { width: 390, height: 844 });
      await page.until(() => !!document.querySelector("button"), "app ready", 12_000);
      await page.click(PANE_MENU);
      await page.until(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')].some((el) => el.getClientRects().length > 0 && el.innerText.trim() === "Git…"), "the ⋯ menu with Git…", 8000);
      await page.textClick("Git…", '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
      await page.until((sel) => !!document.querySelector(sel), "the Git panel on the phone", 12_000, '[data-testid="git-view"]');
      await page.textClick("History", '[role="tab"], button');
      await page.until((sel) => document.querySelectorAll(sel).length === 3, "the release rows on the phone", 12_000, ROWS);
      const overflow = await page.eval((sel) => {
        const block = document.querySelector(sel);
        return { block: block.scrollWidth - block.clientWidth, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      }, HISTORY);
      assert.ok(overflow.block <= 0 && overflow.doc <= 0, `nothing scrolls sideways: ${JSON.stringify(overflow)}`);
      assert.deepEqual(await smallControls(page, HISTORY), [], "every control in the block is ≥ 44×44");
      for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, HISTORY, theme), [], `${theme}: block text ≥ 4.5:1`);
      if (shots) await writeFile(join(shots, "phone-390x844-history.png"), await page.screenshot());

      step_("phone: the checklist wraps rather than truncates, and gives the focus back");
      await page.eval((sel) => document.querySelector(sel)?.focus(), `[data-release="${ID_A}"]`);
      await page.click(`[data-release="${ID_A}"]`);
      await page.until((sel) => !!document.querySelector(sel), "the checklist sheet on the phone", 8000, CHECKLIST);
      await page.until((sel) => document.querySelectorAll(sel).length === 9, "nine proof rows", 8000, STEPS);
      const box = await page.eval((sel) => {
        const body = document.querySelector(sel)?.querySelector(".ui-dlgc__body");
        return { doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: body ? body.scrollWidth - body.clientWidth : null };
      }, SHEET);
      assert.ok(box.doc <= 0 && (box.body ?? 0) <= 0, `nothing scrolls sideways in the sheet: ${JSON.stringify(box)}`);
      assert.deepEqual(await smallControls(page, SHEET), [], "every control in the sheet is ≥ 44×44");
      for (const theme of ["light", "dark"]) assert.deepEqual(await contrast(page, CHECKLIST, theme), [], `${theme}: checklist text ≥ 4.5:1`);
      if (shots) await writeFile(join(shots, "phone-390x844-checklist.png"), await page.screenshot());
      await page.key("\uE00C");
      await page.until((sel) => !document.querySelector(sel), "Esc closes the sheet on the phone", 4000, SHEET);
      await page.until((id) => document.activeElement?.getAttribute("data-release") === id, "the focus comes back to the row", 3000, ID_A);
      assert.deepEqual(phoneReleases.calls.filter((call) => call.method !== "release.list" && call.method !== "release.read"), [], "the phone wrote nothing to the release store");
      assert.deepEqual(page.err(), []);
      await page.close();
    } finally {
      phoneBridge.close();
    }
    console.log("phone: one column, 44×44, nothing sideways, the sheet wraps, focus back to the row, nothing written");
  } finally {
    await phone.close();
  }
  console.log(`Firefox ${browser.ver}: O9-4 release evidence — read-only, three states, six steps with suites, failed1 as text, no checkbox or run control`);
} finally {
  await browser.close();
}
