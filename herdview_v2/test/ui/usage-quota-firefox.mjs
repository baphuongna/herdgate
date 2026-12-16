// Matrix row `usage-quota` (usage-quota 04, 02-spec §4-5): the Usage tab of the right bar. Opens from a terminal pane
// and from an agent pane; names the machine; six accounts in four agent groups with the five statuses each in one
// sentence (ok, rate-limited, unknown-source, no-credential, and error after an answer swap); two bars at most, the
// third window a line; "read 2 min ago" and "Read again" forcing a second read; the reset words moving with the clock
// (resets in … → resetting now → reset time passed); VI on screen; the bar measured where it is drawn at 1440, 1024
// and down to the desktop floor (561) — where the panel closes is walked and measured — and every block <= 120 px
// tall at 13 px type. Shots go to
// docs/specs/2026-12-16-herdview-v2-usage-quota/tickets/04-shots/.
//   FIREFOX_BIN=... node test/ui/usage-quota-firefox.mjs
import { TESTID } from "../../scripts/testids.ts";
import assert from "node:assert/strict";
import { setTimeout as hold } from "node:timers/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { agentsApp, count, DESKTOP, id, QUOTA_AGENT_AT, QUOTA_PANE_AGENTS, QUOTA_PANES, quotaFixture, text, theme, waitFor, withError } from "./agents-harness.mjs";

const U = TESTID.usage;
const R = TESTID.rightbar;
const SHOTS = new URL("../../../docs/specs/2026-12-16-herdview-v2-usage-quota/tickets/04-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
/** 02-spec §4 S10: a block is <= 120 px tall at 13 px type. */
const BLOCK_MAX_PX = 120;
const say = (what) => console.log(JSON.stringify(what));

const quota = quotaFixture();
const stack = await agentsApp({ panes: QUOTA_PANES, quota, workers: [], paneAgents: QUOTA_PANE_AGENTS });
const quotaCalls = () => stack.calls.filter((call) => call.backend === "tui" && call.method === "usage.quota");
const browser = await firefox({ preset: "desktop" });

/** Open the Usage tab from whatever pane is selected; the right bar must offer it. On a pane with neither an agent
 *  nor a workspace the panel starts closed: the header's toggle opens it (on Usage, its one tab). */
const openUsage = async (page) => {
  await waitFor(page, id(TESTID.workbench.tabs), 20000);
  if ((await count(page, id(R.tabUsage))) === 0) await page.click(id(TESTID.workbench.agentPanelToggle));
  await waitFor(page, id(R.tabUsage), 20000);
  await page.click(id(R.tabUsage));
  await waitFor(page, id(U.tab));
  await page.until(() => document.querySelectorAll('[data-testid="usage-account"]').length > 0, "the accounts are drawn", 15000);
};

/** The shell's right panel (`aside.ui-as-panel`): open means not inert and inside the viewport — the shell keeps the
 *  aside mounted when closed, and the first `[data-panel]` in the DOM is not necessarily this one. */
const panelState = (page) => page.eval((selector) => {
  const aside = document.querySelector("aside.ui-as-panel");
  const rect = document.querySelector(selector)?.getBoundingClientRect();
  return { inert: aside?.hasAttribute("inert") ?? null, left: rect?.left ?? null, right: rect?.right ?? null, inner: window.innerWidth };
}, id(U.tab));
const isOpen = (frame) => frame.inert === false && frame.left !== null && frame.left >= 0 && frame.right !== null && frame.right <= frame.inner;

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
    assert.equal(await count(page, id(U.tab)), 0, "Usage is not the panel's tab before it is chosen");
    assert.equal(await count(page, id(TESTID.workbench.agentPanelToggle)), 1, "the header offers the toggle");
    await openUsage(page);
    await theme(page, "dark");
    await hold(300);
    assert.equal(await count(page, id(R.tabAgent)), 0, "a terminal pane offers no Agent tab");
    assert.equal(await count(page, id(R.tabFiles)), 1, "the Files tab is still there");
    assert.equal(await page.eval((tab) => document.querySelector(tab)?.dataset.tab, id(TESTID.workbench.rightPanel)), "usage", "the panel is on Usage");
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
    assert.equal(statusLines.length, 4, "ok says nothing: four status lines for six accounts");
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

    // ---- B. from an agent pane (the TUI pane now runs Pi): the Usage tab is offered beside Agent; Agent takes it
    // away, Usage brings it back; every open reads once (the minute's memory is the server's, S11)
    QUOTA_PANE_AGENTS.push(QUOTA_AGENT_AT);
    await page.navigate(`${stack.url}/w`);
    await waitFor(page, id(R.tabAgent), 20000);
    assert.ok((await text(page, id(R.tabUsage))) !== null, "an agent pane offers the Usage tab too");
    await openUsage(page);
    assert.equal(quotaCalls().length, 3, "the reopen after the reload read once");
    await page.click(id(R.tabAgent));
    await page.until((tab) => document.querySelector(tab) === null, "the Usage tab is gone behind Agent", 6000, id(U.tab));
    await page.click(id(R.tabUsage));
    await openUsage(page);
    assert.equal(quotaCalls().length, 4, "coming back reads once; nothing read while the tab was away");
    QUOTA_PANE_AGENTS.length = 0;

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

    // ---- D. the bars where they are drawn at 1024 and 901, then down to the desktop floor (561): where the panel
    // closes, if it closes, is walked and measured, and the bar is measured at the last width that keeps it
    const widths = [];
    for (const [width, height] of [[1024, 768], [901, 900]]) {
      await page.viewport({ width, height });
      await hold(700);
      await waitFor(page, id(U.tab), 8000);
      const frame = await panelState(page);
      assert.ok(isOpen(frame), `${width}: the shell's panel is open and the tab is on screen (${JSON.stringify(frame)})`);
      const m = await measure(page);
      const bar = m.meters.find((meter) => meter.window === "five_hour");
      assert.ok(bar && bar.track >= 120, `${width}: the track keeps room for its fill (${JSON.stringify(bar)})`);
      // Four tabs (Agent, Files, Git, Usage) in a 320 px panel: the strip may scroll, but the chosen tab is in view
      // and never under the close button.
      const strip = await page.eval((usage, close) => {
        const list = document.querySelector(`${close} [role="tablist"]`);
        const chosen = document.querySelector(usage)?.getBoundingClientRect();
        const shut = document.querySelector(`${close} header > button`)?.getBoundingClientRect();
        return { tabs: list?.children.length ?? 0, scrollWidth: list?.scrollWidth ?? 0, clientWidth: list?.clientWidth ?? 0, chosenRight: chosen?.right ?? null, listRight: list?.getBoundingClientRect().right ?? null, closeLeft: shut?.left ?? null };
      }, id(R.tabUsage), id(TESTID.workbench.rightPanel));
      assert.equal(strip.tabs, 4, `${width}: Agent, Files, Git and Usage are offered on the agent pane`);
      assert.ok(strip.chosenRight !== null && strip.chosenRight <= strip.listRight + 1, `${width}: the chosen tab is in view (${JSON.stringify(strip)})`);
      assert.ok(strip.closeLeft === null || strip.chosenRight <= strip.closeLeft, `${width}: not under the close button (${JSON.stringify(strip)})`);
      say({ at: width, strip });
      assert.ok(bar && Math.abs(bar.fill / bar.track - 0.808) < 0.01, `${width}: the fill is 80.8 % of its track (${JSON.stringify(bar)})`);
      assert.ok(m.scrollWidth <= m.clientWidth, `${width}: nothing scrolls sideways (${m.scrollWidth} > ${m.clientWidth})`);
      for (const block of m.blocks) assert.ok(block.height <= BLOCK_MAX_PX, `${width} ${block.source}: ${block.height} px tall`);
      widths.push({ at: width, panel: m.panelWidth, ...bar });
      say({ at: width, panel: m.panelWidth, frame, ...bar });
      if (width === 901) writeFileSync(new URL("usage-quota-901-dark.png", SHOTS), await page.screenshot());
    }
    // The panel keeps its own width (280–460 px) whatever the window: the track at 901 is the track at 1440 — the
    // bar is not truncated where it is drawn (pi-crew's bug was a bar narrower than its label).
    for (const measured of widths) assert.ok(measured.panel >= 280, `${measured.at}: the panel keeps at least its minimum (${measured.panel})`);
    assert.ok(Math.abs(widths[1].track - five.track) <= 1, `901: the track is the 1440 track (${widths[1].track} vs ${five.track})`);
    // Where does the panel go? Walk down from 900 to the desktop floor (561 — the shell is a phone at 560) in
    // steps of 20 until the tab is gone; the floor is measured, not assumed.
    let floor = 561;
    for (let width = 880; width >= 561; width -= 20) {
      await page.viewport({ width, height: 900 });
      await hold(600);
      if (!isOpen(await panelState(page))) { floor = width + 20; break; }
    }
    if (floor > 561) {
      assert.ok(!isOpen(await panelState(page)), `${floor - 20} px: the panel is closed`);
      say({ panelFloor: floor, closedAt: floor - 20 });
    } else {
      say({ panelFloor: "none: open down to the desktop floor", at: 561 });
    }
    await page.viewport({ width: floor, height: 900 });
    await hold(600);
    // Measured 16/12: the shell does not reopen a panel the resize closed — the header's toggle does, as for a user.
    const back = await panelState(page);
    const reopened = !isOpen(back);
    if (reopened) {
      await page.click(id(TESTID.workbench.agentPanelToggle));
      await page.until(() => { const aside = document.querySelector("aside.ui-as-panel"); return aside !== null && !aside.hasAttribute("inert"); }, "the toggle reopened the panel", 8000);
      // The toggle opens the panel on Agent/Files; the Usage tab is a click away, as for a user. The panel slides
      // in: wait for it to land before measuring (the same law as the kit's fades).
      await openUsage(page);
      await hold(900);
    }
    say({ backAtFloor: { floor, reopenedByToggle: reopened, state: back } });
    const atFloor = await measure(page);
    const frame = await panelState(page);
    assert.ok(isOpen(frame), `${floor}: the panel is open and the tab is on screen (${JSON.stringify(frame)})`);
    assert.ok(Math.abs(atFloor.meters[0].track - five.track) <= 1, `${floor}: the track is still the 1440 track (${atFloor.meters[0].track} vs ${five.track})`);
    for (const block of atFloor.blocks) assert.ok(block.height <= BLOCK_MAX_PX, `${floor} ${block.source}: ${block.height} px tall`);
    say({ at: floor, panel: atFloor.panelWidth, frame, ...atFloor.meters[0] });
    writeFileSync(new URL(`usage-quota-${floor}-dark.png`, SHOTS), await page.screenshot());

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
    await page.eval(() => localStorage.setItem("herdview.pref.s8.lang", JSON.stringify("vi")));
    await page.navigate(`${stack.url}/w`);
    await waitFor(page, id(TESTID.workbench.tabs), 20000);
    await hold(1000);
    assert.equal(await page.eval(() => document.documentElement.lang), "vi", "the app booted in Vietnamese");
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
