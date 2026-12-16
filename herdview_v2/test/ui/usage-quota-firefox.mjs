// Matrix row `usage-quota` (usage-quota 04, 02-spec §4-5): the Usage tab of the right bar. Opens from a terminal pane
// and from an agent pane; names the machine; six accounts in four agent groups with the five statuses each in one
// sentence (ok, rate-limited, unknown-source, no-credential, and error after an answer swap); two bars at most, the
// third window a line; "read 2 min ago" and "Read again" forcing a second read; the reset words moving with the clock
// (resets in … → resetting now → reset time passed); VI on screen; the bar measured where it is drawn at 1440, 1024
// and the narrowest desktop (640), and every block <= 120 px tall at 13 px type. Shots go to
// docs/specs/2026-12-16-herdview-v2-usage-quota/tickets/04-shots/.
//   FIREFOX_BIN=... node test/ui/usage-quota-firefox.mjs
import { TESTID } from "../../scripts/testids.ts";
import assert from "node:assert/strict";
import { setTimeout as hold } from "node:timers/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { agentsApp, clickText, count, DESKTOP, id, QUOTA_PANES, quotaFixture, text, theme, waitFor, withError } from "./agents-harness.mjs";

const U = TESTID.usage;
const R = TESTID.rightbar;
const SHOTS = new URL("../../../docs/specs/2026-12-16-herdview-v2-usage-quota/tickets/04-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
/** 02-spec §4 S10: a block is <= 120 px tall at 13 px type. */
const BLOCK_MAX_PX = 120;
const say = (what) => console.log(JSON.stringify(what));

const quota = quotaFixture();
const stack = await agentsApp({ panes: QUOTA_PANES, quota });
const quotaCalls = () => stack.calls.filter((call) => call.backend === "tui" && call.method === "usage.quota");
const browser = await firefox({ preset: "desktop" });

/** Open the Usage tab from whatever pane is selected; the right bar must offer it. */
const openUsage = async (page) => {
  await waitFor(page, id(R.tabUsage), 20000);
  await page.click(id(R.tabUsage));
  await waitFor(page, id(U.tab));
  await page.until(() => document.querySelectorAll('[data-testid="usage-account"]').length > 0, "the accounts are drawn", 15000);
};

/** The bars where they are drawn: every meter's track and fill width, the blocks' heights, the scroller's width. */
const measure = (page) => page.eval((tab, account) => {
  const root = document.querySelector(tab);
  const scroller = root?.lastElementChild;
  const meters = [...root.querySelectorAll('[role="meter"]')].map((meter) => ({
    window: meter.closest("[data-window]")?.dataset.window,
    track: meter.getBoundingClientRect().width,
    fill: meter.firstElementChild?.getBoundingClientRect().width ?? 0,
  }));
  const blocks = [...root.querySelectorAll(account)].map((block) => ({ source: block.dataset.source, status: block.dataset.status, height: block.getBoundingClientRect().height, width: block.getBoundingClientRect().width }));
  return { meters, blocks, panelWidth: root.getBoundingClientRect().width, scrollWidth: scroller?.scrollWidth, clientWidth: scroller?.clientWidth };
}, id(U.tab), id(U.account));

try {
  let first = true;
  const page = await browser.page(`${stack.url}/w`, DESKTOP, first ? { firstRun: true } : {});
  first = false;
  try {
    // ---- A. from a terminal pane at 1440: the tab opens, names the machine, draws six accounts in four groups
    await waitFor(page, id(TESTID.workbench.tabs), 20000);
    assert.equal(await count(page, id(R.tabAgent)), 0, "a terminal pane offers no Agent tab");
    await openUsage(page);
    await theme(page, "dark");
    await hold(300);
    const host = await text(page, id(U.host));
    assert.ok(host !== null && host.trim() !== "", `the host line names the machine (${JSON.stringify(host)})`);
    assert.equal(await count(page, id(U.hostSwitch)), 0, "one machine: no switcher");
    const groups = await page.eval((tab) => [...document.querySelectorAll(`${tab} h4`)].map((h) => h.textContent), id(U.tab));
    assert.deepEqual(groups, ["Claude", "Codex", "Pi", "Antigravity"], "agent groups in the fixed order");
    const statuses = await page.eval((account) => [...document.querySelectorAll(account)].map((block) => `${block.dataset.source}=${block.dataset.status}`), id(U.account));
    assert.deepEqual(statuses, ["claude=ok", "codex=rate-limited", "pi:zai=ok", "pi:openai-codex=rate-limited", "pi:chiase=unknown-source", "antigravity=no-credential"]);
    const claude = await text(page, `${id(U.account)}[data-source="claude"]`);
    assert.ok(claude.includes("Claude · pro · bom***@mail"), `the title names the account it was read from (${claude})`);
    assert.ok(claude.includes("live"), `a pane runs this agent (${claude})`);
    assert.ok(claude.includes("81%") && claude.includes("21%") && claude.includes("mo"), `two bars and the third window as a line (${claude})`);
    const statusLines = await page.eval((status) => [...document.querySelectorAll(status)].map((line) => `${line.dataset.status}: ${line.textContent}`), id(U.status));
    assert.ok(statusLines.includes("no-credential: No Antigravity login on this machine."), JSON.stringify(statusLines));
    assert.ok(statusLines.includes("unknown-source: chiase has no quota read yet — no quota api"), JSON.stringify(statusLines));
    assert.equal(statusLines.filter((line) => line.startsWith("rate-limited: Rate limited by OpenAI · retries ")).length, 2, JSON.stringify(statusLines));
    assert.equal(statusLines.length, 3, "ok says nothing: three status lines for six accounts");
    const read = await text(page, id(U.read));
    assert.equal(read, "read 2 min ago", "the read line");
    say({ host, groups, statuses, statusLines, read });
    const m1440 = await measure(page);
    assert.equal(m1440.meters.length, 4, "two bars for Claude, two for z.ai, none for an account without windows");
    const five = m1440.meters.find((meter) => meter.window === "five_hour");
    assert.ok(five && five.track >= 160, `the track is as wide as the panel allows at 1440 (${JSON.stringify(five)})`);
    assert.ok(five && Math.abs(five.fill / five.track - 0.808) < 0.01, `the fill is 80.8 % of its track (${JSON.stringify(five)})`);
    for (const block of m1440.blocks) assert.ok(block.height <= BLOCK_MAX_PX, `${block.source}: ${block.height} px tall (<= ${BLOCK_MAX_PX})`);
    assert.ok(m1440.scrollWidth <= m1440.clientWidth, `nothing scrolls sideways in the tab (${m1440.scrollWidth} > ${m1440.clientWidth})`);
    say({ at: 1440, ...m1440 });
    writeFileSync(new URL("usage-quota-1440-dark.png", SHOTS), await page.screenshot());

    // ---- the reset words before the tick: "resets in …" for the window that resets 20 s after the page loaded
    const fiveText = () => text(page, `${id(U.window)}[data-window="five_hour"]`);
    const early = await fiveText();
    assert.match(early, /resets in \d+s · /, `twenty seconds ahead (${early})`);

    // ---- "Read again" forces a second read
    assert.equal(quotaCalls().length, 1, "one read when the tab opened");
    await page.click(id(U.refresh));
    await page.until(() => document.querySelectorAll('[data-testid="usage-read"]').length === 1, "the read line is back", 8000);
    await hold(300);
    const calls = quotaCalls();
    assert.equal(calls.length, 2, "Read again read again");
    assert.equal(calls[1].params.force, true, "the second read is forced past the minute's memory");
    assert.equal(calls[1].params.host, "local", "the read names the machine");

    // ---- B. from an agent pane: the tab stays where it was; Agent takes it away; Usage brings it back without a new read
    await clickText(page, "Docs agent", id(TESTID.workbench.tabs));
    await waitFor(page, id(R.tabAgent), 10000);
    await waitFor(page, id(U.tab), 5000);
    await page.click(id(R.tabAgent));
    await page.until((tab) => document.querySelector(tab) === null, "the Usage tab is gone behind Agent", 6000, id(U.tab));
    await page.click(id(R.tabUsage));
    await openUsage(page);
    assert.equal(quotaCalls().length, 2, "the minute's memory answered: no new read");

    // ---- E. the fifth status: an answer swap makes Antigravity's line an error's
    stack.tui.answer = (method) => (method === "usage.quota" ? withError(quota).local : undefined);
    await page.click(id(U.refresh));
    await page.until((sel) => document.querySelector(sel)?.dataset.status === "error", "the error line is drawn", 8000, `${id(U.account)}[data-source="antigravity"]`);
    const errorLine = await text(page, `${id(U.account)}[data-source="antigravity"] ${id(U.status)}`);
    assert.equal(errorLine, "Not read: http 502 from google");
    say({ errorLine });

    // ---- the read refused: the tab says so in one line and keeps nothing
    stack.tui.answer = () => { throw new Error("boom"); };
    await page.click(id(U.refresh));
    await page.until((sel) => document.querySelector(sel)?.dataset.status === "unavailable", "the unavailable line", 8000, id(U.status));
    const unavailable = await text(page, id(U.status));
    assert.ok(unavailable.startsWith("The usage read is off:"), unavailable);
    assert.equal(await count(page, id(U.account)), 0, "no account is drawn from a refused read");
    stack.tui.answer = null;
    await page.click(id(U.refresh));
    await openUsage(page);

    // ---- D. the bars where they are drawn at 1024 and at the narrowest desktop (640, fine pointer)
    const widths = [];
    for (const [width, height] of [[1024, 768], [640, 900]]) {
      await page.viewport({ width, height });
      await hold(700);
      await waitFor(page, id(U.tab), 8000);
      const m = await measure(page);
      const bar = m.meters.find((meter) => meter.window === "five_hour");
      assert.ok(bar && bar.track >= 120, `${width}: the track keeps room for its fill (${JSON.stringify(bar)})`);
      assert.ok(bar && Math.abs(bar.fill / bar.track - 0.808) < 0.01, `${width}: the fill is 80.8 % of its track (${JSON.stringify(bar)})`);
      assert.ok(m.scrollWidth <= m.clientWidth, `${width}: nothing scrolls sideways (${m.scrollWidth} > ${m.clientWidth})`);
      for (const block of m.blocks) assert.ok(block.height <= BLOCK_MAX_PX, `${width} ${block.source}: ${block.height} px tall`);
      widths.push({ at: width, panel: m.panelWidth, ...bar });
      say({ at: width, panel: m.panelWidth, ...bar });
      if (width === 640) writeFileSync(new URL("usage-quota-640-dark.png", SHOTS), await page.screenshot());
    }
    assert.ok(widths[1].panel < widths[0].panel, "640 is narrower than 1024 (the panel shrank), so both were measured");

    // ---- the reset tick: twenty seconds after the load the window resets; the 30 s tick says "resetting now" within
    // the minute before the reset, and "reset time passed" after it
    const resetAt = quota.local.accounts[0].windows[0].resetsAt;
    await page.viewport(DESKTOP);
    await page.until((sel, at) => {
      const said = document.querySelector(sel)?.textContent ?? "";
      return /resetting now/.test(said) || (Date.now() > at + 60_000 && /reset time passed/.test(said));
    }, "the reset words moved with the clock", 95_000, `${id(U.window)}[data-window="five_hour"]`, resetAt);
    const mid = await fiveText();
    say({ resetWords: { early, mid, sinceResetMs: Date.now() - resetAt } });
    assert.ok(/resetting now|reset time passed/.test(mid), `the words moved (${mid})`);
    if (/resetting now/.test(mid)) {
      await page.until((sel) => /reset time passed/.test(document.querySelector(sel)?.textContent ?? ""), "calm a minute after the reset", 75_000, `${id(U.window)}[data-window="five_hour"]`);
      say({ resetWordsLate: await fiveText() });
    }

    // ---- C. VI on screen: every line of the tab in Vietnamese after a reload with the language pref
    await page.eval(() => localStorage.setItem("s8.lang", JSON.stringify("vi")));
    await page.navigate(`${stack.url}/w`);
    await openUsage(page);
    const viTab = await text(page, id(R.tabUsage));
    const viClaude = await text(page, `${id(U.account)}[data-source="claude"]`);
    const viLines = await page.eval((status) => [...document.querySelectorAll(status)].map((line) => line.textContent), id(U.status));
    const viRead = await text(page, id(U.read));
    assert.equal(viTab, "Hạn mức", "the tab word");
    assert.ok(viClaude.includes("đang chạy"), `live in Vietnamese (${viClaude})`);
    assert.ok(viLines.includes("Chưa đăng nhập Antigravity trên máy này."), JSON.stringify(viLines));
    assert.ok(viLines.some((line) => line.startsWith("Bị OpenAI giới hạn tốc độ · thử lại lúc ")), JSON.stringify(viLines));
    assert.ok(viRead !== null && viRead.startsWith("đọc "), `the read line in Vietnamese (${viRead})`);
    assert.ok(viLines.some((line) => /đặt lại/.test(line) === false && line.startsWith("chiase chưa có lần đọc hạn mức nào")), JSON.stringify(viLines));
    say({ vi: { tab: viTab, claude: viClaude, lines: viLines, read: viRead } });
    writeFileSync(new URL("usage-quota-1440-vi-dark.png", SHOTS), await page.screenshot());
  } finally {
    await page.close();
  }
  console.log("usage-quota ok");
} finally {
  await browser.close();
  await stack.close();
}
