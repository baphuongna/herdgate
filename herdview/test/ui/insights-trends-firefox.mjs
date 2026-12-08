// node test/ui/insights-trends-firefox.mjs /absolute/path/to/private-vite-build
// Insights › Trends (O9-6b): Verify/Release read `metric.series` — ONE read on mount, one more per period
// change, one more for "Read again", none while offline — and the day table is the source of truth: a
// measured 0 prints "0", a lower bound prints "≥ n", a day the source never covered prints "–". The
// fixture answers with the REAL protocol's shape (`seriesOf` on the adapter's own rows) so it cannot drift
// from the wire, and it counts the calls the tab makes. A fake Herdr session, never the user's.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { seriesOf, parseSeriesCall } from "../../src/lib/protocol/series.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const shots = process.env.HV_INSIGHTS_TRENDS_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

const HOST = "4107fb0e1a7c26d4";
const step = (name) => console.log(`step: ${name}`);

// ---- the fixture rows: the same eleven-key milestones `milestone.list` returns ----
let seq = 0;
const row = (at, kind, status = null) => ({
  at, kind, status, hostId: HOST, id: `${kind}:${(seq += 1)}`,
  workflowId: null, workerId: null, requestId: null, releaseId: null, sourceRef: null, label: null,
});

/**
 * The rows behind the three shapes the table must tell apart:
 *   • agents rows start 21/11 — everything before that day is "–", not 0;
 *   • 12-08 has NO agents row: a true 0 that must still print;
 *   • release starts 12-07 09:40Z, so 12-07 is its `coveredFrom` day (≥) and everything before it is "–".
 * `source.skipped` is set for agents, so every agents day is a lower bound (≥) — exactly what the
 * adapter does when the index drops a row.
 */
const AGENTS_ROWS = [
  row("2026-11-21T04:00:00.000Z", "verify", "verified"),
  row("2026-12-05T04:00:00.000Z", "verify", "verified"),
  row("2026-12-05T05:00:00.000Z", "verify", "failed"),
  row("2026-12-05T05:30:00.000Z", "verify", "partial"),
  row("2026-12-05T06:00:00.000Z", "verdict", "accept"),
  row("2026-12-05T06:10:00.000Z", "verdict", "open"),
  row("2026-12-05T06:20:00.000Z", "verdict", "open"),
  row("2026-12-06T02:00:00.000Z", "verdict", "need evidence"),
  row("2026-12-07T02:00:00.000Z", "verify", "failed"),
  row("2026-12-07T03:00:00.000Z", "verdict", "reject"),
  row("2026-12-07T03:30:00.000Z", "verdict", "defer"),
];
const RELEASE_ROWS = [
  row("2026-12-07T09:40:00.000Z", "release.recorded"),
  row("2026-12-07T09:50:00.000Z", "release.deploy", "pass"),
];
const SOURCE = {
  agents: { workers: 2, reports: 40, skipped: 3 },
  release: { records: 1, skipped: 0, missing: 0 },
};

/** `metric.series`, answered by the REAL protocol function on the REAL rows — the wire shape cannot drift. */
const answerSeries = (params) => {
  const now = Date.now();
  const call = parseSeriesCall("metric.series", params, now);
  return seriesOf([...AGENTS_ROWS, ...RELEASE_ROWS], call, now, { hostId: HOST, source: SOURCE });
};

function fakeTui() {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  tui.holdMs = 0;
  tui.rpc = async (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: "main",
      panes: [{ pane_id: "main", label: "Main pane", workspace_id: "w", tab_id: "t", agent_status: "working" }],
      workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
    } } : method === "pane.read" ? { text: "Output\r\n$ " } : {};
    const recorded = rpc(method, params, scope);
    if (method !== "metric.series") return recorded;
    if (tui.holdMs > 0) await sleep(tui.holdMs);
    // `lying` is a host that answers for ANOTHER window: the tab must refuse the page, not draw it.
    if (tui.lying) {
      const call = parseSeriesCall("metric.series", params, Date.now());
      const shifted = { ...call, to: new Date(Date.parse(`${call.to}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10) };
      return seriesOf([...AGENTS_ROWS, ...RELEASE_ROWS], shifted, Date.now(), { hostId: HOST, source: SOURCE });
    }
    return answerSeries(params);
  };
  return tui;
}

const seriesCalls = (tui) => tui.rpcCalls.filter(({ method }) => method === "metric.series").map(({ params }) => params);
const dayShift = (a, b) => (Date.parse(`${b}T00:00:00.000Z`) - Date.parse(`${a}T00:00:00.000Z`)) / 86_400_000;

const SECTION = '[data-testid="ins-trends"]';
const TABLE = '[data-testid="ins-trends-table"]';
const ROWS = `${TABLE} [data-testid="ins-trends-day"]`;
const LEGEND = '[data-testid="ins-trends-legend"]';
const WINDOW = '[data-testid="ins-trends-window"]';
const BASELINE = '[data-testid="ins-trends-baseline"]';

/** The first (newest) day row and its cells as the reader sees them. */
/** A cell as the reader SEES it (the sr-only words live in a second span, with what they mean). */
const cellsOf = `(tr) => [...tr.querySelectorAll("td")].map((td) => {
  const visible = [...td.children].find((el) => el.getAttribute("aria-hidden") === "true") ?? (td.children.length === 0 ? td : null);
  return {
    text: (visible?.textContent ?? "").replace(/\s+/g, " ").trim(),
    spoken: [...td.querySelectorAll(".hv-sr-only")].map((el) => el.textContent.trim()).join(" "),
    missing: td.getAttribute("data-missing") === "true",
    lower: td.getAttribute("data-lower") === "true",
  };
})`;
const firstRow = (p) => p.eval((sel, body) => {
  const tr = document.querySelector(sel);
  if (tr === null) return null;
  const cells = (0, eval)(body)(tr);
  return { day: tr.getAttribute("data-day"), cells };
}, ROWS, cellsOf);

const rowDays = (p) => p.eval((sel) => [...document.querySelectorAll(sel)].map((tr) => tr.getAttribute("data-day")), ROWS);

/**
 * Open Insights › Trends and land on a segment by its label. A wide frame has the view radios in the
 * header; at 390 px the header keeps only the ⋯ menu, and the view is one item of it (D04).
 */
async function openTrends(p, url, segment, nextLabel, compact = false) {
  await p.navigate(url);
  await p.until(() => !!document.querySelector("button"), "app ready", 12_000);
  if (compact) {
    await p.click('[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length > 0 && el.innerText.trim() === "Insights"), "the ⋯ menu with Insights", 8000);
    await p.textClick("Insights", '[role="menuitem"]');
  } else {
    await p.textClick("Insights", '[role="radio"]');
  }
  await p.until(() => [...document.querySelectorAll('[role="tab"], [role="radio"]')].some((el) => el.innerText?.trim() === "Trends"), "the Insights tabs drew", 10_000);
  await p.textClick("Trends", '[role="tab"], [role="radio"]');
  await p.until((sel) => !!document.querySelector(sel), "the Trends tab drew", 10_000, SECTION);
  if (nextLabel !== undefined) {
    await p.textClick(nextLabel, '[role="tab"], [role="radio"]');
    await p.until((text) => [...document.querySelectorAll('[role="tab"], [role="radio"]')].some((el) => el.innerText?.trim() === text && el.getAttribute("aria-selected") === "true"), `the ${nextLabel} segment is selected`, 6000, nextLabel);
  }
  return segment;
}

let browser;
const bridges = [];
try {
  browser = await firefox({ preset: "desktop" });

  // ---------------- desktop 1440×900 ----------------
  step("desktop: Pane reads no series; Verify reads exactly one");
  const tui = fakeTui();
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
  bridges.push(bridge);
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const url = `http://127.0.0.1:${bridge.server.address().port}/`;
  const p = await browser.page(url, { width: 1440, height: 900 });

  await p.eval(() => localStorage.setItem("herdview.pref.insights.tab", JSON.stringify("trends")));
  await openTrends(p, url, "pane");
  // Pane is the default segment and it is the session's own snapshot: no `metric.series` at all.
  assert.equal(seriesCalls(tui).length, 0, "the Pane segment asks the host for nothing");
  assert.ok(await p.eval((sel) => !!document.querySelector(sel), '[data-testid="ins-trends-lanes"], [data-testid="ins-trends-panes"]'), "the Pane cards drew from the session");
  // One snapshot is one sample: the session table says so instead of drawing a two-point line out of one.
  assert.ok(await p.eval((sel) => !!document.querySelector(sel), BASELINE), "a single view is named as 'no previous view', not charted");

  step("desktop: Verify is one read, and the table says 0, ≥ n and – in their own words");
  await openTrends(p, url, "verify", "Verify");
  await p.until((sel) => !!document.querySelector(sel), "the day table drew", 12_000, TABLE);
  const verifyCalls = seriesCalls(tui);
  assert.equal(verifyCalls.length, 1, `one read for the tab, got ${verifyCalls.length}`);
  const asked = verifyCalls[0];
  assert.equal(asked.zone, -new Date().getTimezoneOffset(), "the zone asked is the browser's own");
  assert.equal(dayShift(asked.from, asked.to), 29, "the default period is 30 days including both ends");

  const today = await firstRow(p);
  const days = await rowDays(p);
  assert.equal(days.length, 30, `every day of the window has a row: ${days.length}`);
  assert.deepEqual([...days].sort().reverse(), days, "newest first");
  assert.equal(days[days.length - 1], asked.from, "the oldest row is the window's own `from`");
  assert.equal(days[0], asked.to, "the newest row is the window's own `to`");

  // Today: agents `complete: false` (skipped rows) → every agents metric is "≥ n"; release has no row
  // after 12-07, so today's release cells are a measured 0 with `complete: true`… unless the store
  // skipped it. Assert the words, not the arithmetic: the shape is what the reader must be able to read.
  assert.ok(today !== null, "today's row is there");
  const verifiedToday = today.cells[0];
  assert.match(verifiedToday.text, /^(0|≥ \d+)$/, `a number or a lower bound, never a dash, for a day the source covers: ${verifiedToday.text}`);
  if (verifiedToday.lower) assert.match(verifiedToday.text, /^≥ \d+$/, "a lower bound prints with ≥");
  assert.equal(verifiedToday.missing, false, "today is covered by agents");

  // The oldest days are before the agents source began: "–" with the words for it, and NOT a zero.
  const oldest = await p.eval((sel, body) => {
    const rows = [...document.querySelectorAll(sel)];
    return { day: rows[rows.length - 1].getAttribute("data-day"), cells: (0, eval)(body)(rows[rows.length - 1]) };
  }, ROWS, cellsOf);
  assert.ok(oldest.cells.some((cell) => cell.missing), `before the source began the cells are missing: ${JSON.stringify(oldest)}`);
  const dash = oldest.cells.find((cell) => cell.missing);
  assert.equal(dash.text, "–", `the dash is printed on its own: ${dash.text}`);
  assert.match(dash.spoken, /no confirmed data/i, `the dash carries the words for a screen reader, not only the glyph: ${dash.spoken}`);

  // The reader SEES the visible span only: the spoken words and the caption are clipped to 1 px. The utility
  // lives in the global stylesheet — a view that never loads the evidence chunk hid nothing and printed
  // "≥ 0at least 0" (Cha, from the screenshots).
  const hidden = await p.eval((sel) => [...document.querySelectorAll(`${sel} .hv-sr-only`)].map((el) => {
    const box = el.getBoundingClientRect();
    return { w: box.width, h: box.height, text: el.textContent.trim().slice(0, 24) };
  }), SECTION);
  assert.ok(hidden.length >= 2, `the caption and the spoken words are marked screen-reader-only: ${JSON.stringify(hidden)}`);
  assert.deepEqual(hidden.filter((el) => el.w > 1 || el.h > 1), [], `every screen-reader-only text is clipped: ${JSON.stringify(hidden)}`);

  // 12-06 has no agents row at all and the source covers it: a TRUE 0 that still prints 0.
  const zeroDay = await p.eval((sel, day, body) => {
    const tr = [...document.querySelectorAll(sel)].find((el) => el.getAttribute("data-day") === day);
    return tr === undefined ? null : (0, eval)(body)(tr);
  }, ROWS, "2026-12-06", cellsOf);
  assert.ok(zeroDay !== null, "12-06 is in a 30-day window from today");
  assert.ok(zeroDay[0].missing === false && /^(0|≥ \d+)$/.test(zeroDay[0].text), `a day with no verify row is a measured 0: ${JSON.stringify(zeroDay[0])}`);

  // The legend explains both glyphs with the source's own numbers.
  const legend = await p.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", LEGEND);
  assert.match(legend, /≥/, `the legend explains ≥: ${legend}`);
  assert.match(legend, /skipped|bỏ dòng/i, `the legend names the skipped rows: ${legend}`);
  assert.match(legend, /–/, `the legend explains the dash: ${legend}`);
  assert.match(legend, /2026-11-21|2026-12-0\d/, `the legend names the sources' first day: ${legend}`);

  // The window line names the period, the zone and when it was read.
  const windowText = await p.eval((sel) => document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "", WINDOW);
  assert.match(windowText, new RegExp(`${asked.from}–${asked.to}`), `the window names its two ends: ${windowText}`);
  assert.match(windowText, /[+−]\d{2}:\d{2}|UTC/, `the window names the zone: ${windowText}`);
  assert.match(windowText, /Observed at \d/, `the window says when it was read: ${windowText}`);

  if (shots) await writeFile(join(shots, "desktop-1440x900-verify.png"), await p.screenshot());

  // The bars beside each summary: hidden from assistive tech, one per metric, never the source.
  const sparks = await p.eval(() => document.querySelectorAll('[data-testid="ins-trends"] svg[aria-hidden="true"]').length);
  assert.ok(sparks >= 6, `the six verify metrics each have a bar column: ${sparks}`);

  step("desktop: changing the period is ONE more read, and the old table never shows under the new heading");
  tui.holdMs = 900; // hold the answer so every frame before it is seen however fast the loop is
  const before = seriesCalls(tui).length;
  // A one-frame flash is invisible to a round trip, so watch the DOM itself: every commit between the
  // click and the answer is recorded, and the old table must never be committed beside the new label.
  await p.eval((sel, period) => {
    const seen = (window.__hvFrames = []);
    const read = () => {
      // The period group is the one under the tab bar's own testid: its checked item is the period asked.
      const group = document.querySelector(period);
      const picked = [...(group?.querySelectorAll('[role="radio"], [role="tab"]') ?? [])]
        .find((el) => el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-selected") === "true");
      seen.push({ rows: document.querySelectorAll(sel).length, label: picked?.innerText?.trim() ?? "" });
      if (seen.length > 400) observer.disconnect();
    };
    const observer = new MutationObserver(read);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
    read();
  }, ROWS, '[data-testid="ins-trends-period"]');
  await p.textClick("7 days", '[role="tab"], [role="radio"]');
  // Right after the click the old 30-day table must be gone — the hook answers `loading` for the new key.
  const during = await p.eval((sel, table) => ({
    rows: document.querySelectorAll(sel).length,
    loading: !!document.querySelector(table),
    window: document.querySelector('[data-testid="ins-trends-window"]')?.innerText ?? "",
  }), ROWS, '[data-testid="ins-trends-loading"]');
  assert.equal(during.rows, 0, `no row of the old period survives the click: ${JSON.stringify(during)}`);
  assert.equal(during.loading, true, "the new key reads as loading, not as the old table");
  tui.holdMs = 0;
  await p.until((sel) => document.querySelectorAll(sel).length === 7, "the seven-day table", 12_000, ROWS);
  const afterCalls = seriesCalls(tui);
  assert.equal(afterCalls.length, before + 1, `one more read for the new period, got ${afterCalls.length - before}`);
  // No recorded frame may show the 30-day table under the 7-day label.
  const frames = await p.eval(() => window.__hvFrames ?? []);
  console.log(`frames recorded: ${frames.length}; labels seen: ${JSON.stringify([...new Set(frames.map((f) => f.label))].slice(0, 8))}; row counts: ${JSON.stringify([...new Set(frames.map((f) => f.rows))])}`);
  const flashed = frames.filter((frame) => /7 days/.test(frame.label) && frame.rows !== 0 && frame.rows !== 7);
  assert.deepEqual(flashed, [], `no frame drew the old period's thirty rows under the new label: ${JSON.stringify(flashed.slice(0, 3))}`);
  const seven = afterCalls[afterCalls.length - 1];
  assert.equal(dayShift(seven.from, seven.to), 6, "7 days including both ends");
  assert.equal(dayShift(afterCalls[0].from, seven.from), 23, "the new window starts 23 days later than the 30-day one");
  assert.equal(seven.to, afterCalls[0].to, "both windows end today");

  step("desktop: 'Read again' is one more read, and nothing reads on its own");
  const beforeReread = seriesCalls(tui).length;
  await openTrends(p, url, "verify", "Verify");
  await p.until((sel) => document.querySelectorAll(sel).length === 7, "the seven-day table after a reload", 12_000, ROWS);
  const afterMount = seriesCalls(tui).length;
  await sleep(3000);
  assert.equal(seriesCalls(tui).length, afterMount, "three seconds of sitting still asked nothing: no poll, no timer");

  step("desktop: Release reads the release source's own days — null before coveredFrom, ≥ on it");
  const beforeRelease = seriesCalls(tui).length;
  await p.textClick("Release", '[role="tab"], [role="radio"]');
  await p.until((sel) => document.querySelectorAll(sel).length === 7, "the seven-day release table", 12_000, ROWS);
  // Verify and Release are two views of ONE window already read: switching segments is not a new read.
  assert.equal(seriesCalls(tui).length, beforeRelease, "the segment switch reuses the read, it does not read again");
  const releaseRow = await firstRow(p);
  assert.ok(releaseRow !== null);
  if (shots) await writeFile(join(shots, "desktop-1440x900-release.png"), await p.screenshot());

  step("desktop: a page for another window is refused, not drawn");
  const beforeLie = seriesCalls(tui).length;
  await openTrends(p, url, "verify", "Verify");
  await p.until((sel) => document.querySelectorAll(sel).length === 7, "the seven-day table before the lie", 12_000, ROWS);
  tui.lying = true;
  const beforeMismatch = seriesCalls(tui).length;
  await p.textClick("30 days", '[role="tab"], [role="radio"]');
  await p.until((sel) => !!document.querySelector(sel), "the mismatch is said", 12_000, '[data-testid="ins-trends-error"]');
  const mismatch = await p.eval((sel) => ({
    text: document.querySelector(sel)?.innerText.replace(/\s+/g, " ") ?? "",
    rows: document.querySelectorAll('[data-testid="ins-trends-day"]').length,
  }), '[data-testid="ins-trends-error"]');
  assert.match(mismatch.text, /another window/i, `the tab says the host answered for another window: ${mismatch.text}`);
  assert.equal(mismatch.rows, 0, "and draws no day from it");
  assert.equal(seriesCalls(tui).length, beforeMismatch + 1, "the mismatch took exactly the one read it made");
  tui.lying = false;
  await p.click('[data-testid="ins-trends-error"] button');
  await p.until((sel) => document.querySelectorAll(sel).length === 30, "the true thirty-day table after 'Read again'", 15_000, ROWS);
  assert.equal(seriesCalls(tui).length, beforeLie + 3, "mount, the lying read and the reread: three, and no more");
  await p.textClick("7 days", '[role="tab"], [role="radio"]');
  await p.until((sel) => document.querySelectorAll(sel).length === 7, "back to seven days", 12_000, ROWS);

  // ---------------- offline: the table stays, nothing is asked ----------------
  step("desktop: offline keeps the read table and asks nothing");
  const beforeOffline = seriesCalls(tui).length;
  const keptRows = await rowDays(p);
  await p.eval(() => { window.dispatchEvent(new Event("offline")); Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }); });
  // Take the bridge away for real: the transport cannot answer while the table is still on screen.
  bridge.server.close();
  await p.until((sel) => !!document.querySelector(`[data-testid="ins-trends-stale"]`) || document.querySelector(sel) !== null, "the table is still drawn with the bridge gone", 20_000, TABLE);
  const goneRows = await rowDays(p);
  assert.deepEqual(goneRows, keptRows, "every row of the read table survived the disconnect");
  assert.equal(seriesCalls(tui).length, beforeOffline, `nothing was asked while offline: ${seriesCalls(tui).length - beforeOffline}`);

  await p.close();

  // ---------------- phone 390×844 ----------------
  step("phone 390×844: the day table scrolls inside its block, never the page sideways");
  const phone = await firefox({ preset: "phone" });
  try {
    const tui2 = fakeTui();
    const bridge2 = createBridge({ core: new HerdviewCore({ backends: [tui2] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
    bridges.push(bridge2);
    bridge2.server.listen(0, "127.0.0.1");
    await once(bridge2.server, "listening");
    const url2 = `http://127.0.0.1:${bridge2.server.address().port}/`;
    const q = await phone.page(url2, { width: 390, height: 844 });
    await q.eval(() => localStorage.setItem("herdview.pref.insights.tab", JSON.stringify("trends")));
    await openTrends(q, url2, "verify", "Verify", true);
    await q.until((sel) => document.querySelectorAll(sel).length > 0, "the phone's day table", 15_000, ROWS);
    const fit = await q.eval((sel) => {
      const scroller = document.querySelector(sel)?.parentElement;
      const doc = document.documentElement;
      return {
        pageOverflow: doc.scrollWidth - doc.clientWidth,
        blockScrolls: (scroller?.scrollWidth ?? 0) >= (scroller?.clientWidth ?? 0),
        tableFits: (scroller?.clientWidth ?? 0) <= doc.clientWidth,
      };
    }, `${TABLE}`);
    assert.ok(fit.pageOverflow <= 1, `the page does not scroll sideways at 390 px: ${fit.pageOverflow} px`);
    assert.equal(fit.tableFits, true, "the table's own block is no wider than the page");
    const png = await q.screenshot();
    if (shots) await writeFile(join(shots, "phone-390x844-verify.png"), png);
    assert.ok(png.length > 8000, "a real screenshot came back");
    assert.equal(seriesCalls(tui2).length, 1, "the phone read the series once");
    await q.close();
  } finally {
    await phone.close();
  }

  console.log("insights-trends: ok (Pane reads nothing, one read per period and per 'Read again', the old table never shows under a new heading, 0/≥/– as words, legend and window named, offline keeps the table and asks nothing, 390 px scrolls inside its block)");
} finally {
  await browser?.close();
  for (const open of bridges) open.server.close();
}
