// Ticket 02 (sketch A): Needs you view — phone tab and desktop page, numbered-choice & Quick Reply answers in place,
// Running rows below, tap card to open pane, empty state when nothing waits, and `/agents` redirect to `/needs-you`.
//   FIREFOX_BIN=... node test/ui/s4-agents-firefox.mjs
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";
import { contrastOf, count, DESKTOP, id, PHONE, text, theme, waitFor } from "./agents-harness.mjs";

const A = TESTID.agents;
const S = TESTID.shell;
const SHOTS = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/02-shots/", import.meta.url);
const SHOTS_10 = new URL("../../../docs/specs/2026-12-12-herdview-v2-kit-first/tickets/10-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
mkdirSync(SHOTS_10, { recursive: true });

const NUMBERED_SCREEN = [
  "● Bash(npm test -- --only s4-agents)",
  "  Do you want to proceed?",
  "  ❯ 1. Yes",
  "    2. Always",
  "    3. No",
].join("\r\n");

let tuiWaiting = true;
// learn-12 B: a fleet with no Herdr pane, so the Delegate dialog opens with no parent.
let tuiEmpty = false;
// learn-12 B: the plugin's answer to `agents.delegate` — started (no workers in the fake) or a refusal.
let delegateRefuses = false;
let hcWaiting = true;
const calls = [];

const snapshot = () => ({
  workspaces: tuiEmpty ? [] : [{ workspace_id: "ws1", label: "herdgate", index: 1 }],
  tabs: tuiEmpty ? [] : [
    { tab_id: "t1", workspace_id: "ws1", label: "kit-first", active: true },
    { tab_id: "t2", workspace_id: "ws1", label: "tests" },
  ],
  panes: tuiEmpty ? [] : [
    { pane_id: "p1", workspace_id: "ws1", tab_id: "t1", label: "kit-first", cwd: "/repo/herdgate", terminal_id: "term-p1" },
    { pane_id: "p2", workspace_id: "ws1", tab_id: "t2", label: "tests", cwd: "/repo/herdgate" },
  ],
  agents: tuiEmpty ? [] : [
    tuiWaiting
      ? { pane_id: "p1", agent: "claude", app: "claude", agent_status: "blocked", msg: "Run npm test -- --only s4-agents?" }
      : { pane_id: "p1", agent: "claude", app: "claude", agent_status: "done", msg: "Finished" },
    { pane_id: "p2", agent: "codex", app: "codex", agent_status: "working", msg: "Running suite" },
  ],
});

const stack = await startApp({
  fixture: "fake",
  scope: "act",
  seed: (hc) => {
    hc.rpcHandler = (method, params) => {
      calls.push({ backend: "hc", method, params });
      if (method === "terminal.list") {
        return {
          terminals: [
            {
              address: "h1",
              name: "deploy",
              status: hcWaiting
                ? { state: "blocked", msg: "Which environment should I deploy to?", app: "claude" }
                : { state: "done", app: "claude" },
            },
          ],
        };
      }
      if (method === "terminal.read") return { text: "Which environment should I deploy to?" };
      if (method === "terminal.send" || method === "terminal.keys") return { ok: true };
      return null;
    };
  },
  seedTui: (tui) => {
    tui.rpcHandler = (method, params) => {
      calls.push({ backend: "tui", method, params });
      if (method === "session.snapshot") return snapshot();
      if (method === "pane.read") return { text: NUMBERED_SCREEN };
      if (method === "pane.send_keys" || method === "pane.send" || method === "pane.input") return { ok: true };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agents.delegate") return delegateRefuses ? { ok: false, error: "rate limited: try later" } : { ok: true, workers: [] };
      return null;
    };
  },
});

const browser = await firefox();
try {
  // 1. `/agents` redirects to `/needs-you`, preserving hash/query.
  const page = await browser.page(`${stack.url}/agents`, DESKTOP, { firstRun: true });
  await page.until(() => window.location.pathname === "/needs-you", "/agents redirects to /needs-you", 8000);
  await waitFor(page, id(A.screen));
  await page.until((s) => document.querySelectorAll(s).length === 2, "two waiting cards rendered", 8000, id(A.needsCard));

  // Verify count pill, card structure, numbered choices vs Quick Replies, and Running section.
  assert.equal(await text(page, id(A.needsCount)), "2", "header waiting count pill is 2");
  await waitFor(page, `${id(A.needsCard)} [data-choice-kind="number"]`, 8000);
  const cardData = await page.eval((cardSel, choiceSel) => [...document.querySelectorAll(cardSel)].map((card) => ({
    key: card.getAttribute("data-key"),
    text: card.textContent?.replace(/\s+/g, " ").trim(),
    choices: [...card.querySelectorAll(choiceSel)].map((b) => ({
      label: b.textContent?.trim(),
      kind: b.getAttribute("data-choice-kind"),
      choice: b.getAttribute("data-choice"),
    })),
  })), id(A.needsCard), id(A.needsChoice));
  const numberedCard = cardData.find((c) => c.choices.some((o) => o.kind === "number"));
  const quickCard = cardData.find((c) => c.choices.some((o) => o.kind === "quick"));
  assert.ok(numberedCard, `numbered-choice card found: ${JSON.stringify(cardData)}`);
  assert.ok(quickCard, `quick-reply fallback card found: ${JSON.stringify(cardData)}`);
  assert.deepEqual(
    numberedCard.choices.map((c) => c.label),
    ["1 · Yes", "2 · Always", "3 · No"],
    "numbered choices render 1 · Yes / 2 · Always / 3 · No",
  );
  assert.match(numberedCard.text, /herdgate/, "card shows host › space location");
  assert.match(numberedCard.text, /npm test -- --only s4-agents/, "card shows waiting question");

  // Running · 1 row below waiting cards.
  assert.match(await text(page, id(A.runningHeader)), /Running · 1/i, "Running · 1 header shown");
  assert.equal(await count(page, id(A.runningRow)), 1, "one running row below");

  // Desktop shots (dark & light) + contrast check.
  for (const mode of ["dark", "light"]) {
    await theme(page, mode);
    await delay(200);
    writeFileSync(new URL(`needs-you-1440-${mode}.png`, SHOTS), await page.screenshot());
    const ratio = await contrastOf(page, `${id(A.needsCard)} p, ${id(A.needsCard)} span.font-semibold`);
    console.log(`contrast 1440 ${mode}: ${ratio}:1`);
    assert.ok(ratio >= 4.5, `1440 ${mode} contrast ${ratio} < 4.5`);
  }
  await theme(page, "dark");

  // 2. Answering in place: numbered choice sends number key ("2"), Quick Reply sends text ("yes").
  const beforeNum = calls.length;
  await page.click(`${id(A.needsCard)} [data-choice-kind="number"][data-choice="2"]`);
  await page.until(() => true, "settle", 400);
  await delay(300);
  const numCall = calls.slice(beforeNum).find((c) => c.backend === "tui" && c.method === "pane.send_keys");
  assert.ok(numCall, `clicking "2 · Always" sent pane.send_keys: ${JSON.stringify(calls.slice(beforeNum))}`);
  assert.deepEqual(numCall.params.keys, ["2"], "numbered choice sends number key '2'");

  const beforeQuick = calls.length;
  await page.click(`${id(A.needsCard)} [data-choice-kind="quick"]`);
  await delay(300);
  const quickCall = calls.slice(beforeQuick).find((c) => c.backend === "hc" && c.method === "terminal.send");
  assert.ok(quickCall, `clicking Quick Reply sent terminal.send: ${JSON.stringify(calls.slice(beforeQuick))}`);
  assert.equal(quickCall.params.text, "yes", "first Quick Reply sends 'yes'");

  // 3. Tapping a waiting card opens its pane in Workbench; clicking sidebar "Needs you · N" returns to /needs-you.
  await page.click(`${id(A.needsCard)} ${id(A.rowOpen)}`);
  await page.until(() => window.location.pathname === "/w", "tapping card opens Workbench", 8000);
  await waitFor(page, id(S.needsYou));
  await page.click(id(S.needsYou));
  await page.until(() => window.location.pathname === "/needs-you", "sidebar Needs you header opens /needs-you", 8000);
  await waitFor(page, id(A.needsCard));

  // 3b. (learn-12 B) The Delegate dialog, the one form no suite opened.
  // A. With no Herdr pane in the fleet the selected terminal is the herdr-core pane "deploy": its inventory has no Herdr
  //    terminal id, so the form says so and submit stays disabled whatever is typed — the dead end the dialog used to
  //    show without a word (the no-pane line is the same code path; `holdUp` covers all three words in the model test).
  // B. From the Herdr pane "kit-first" the form is ready: submit waits for the brief only; a refused send keeps the
  //    brief and the dialog; the worktree box reveals branch and base and a bad branch disables submit; Escape
  //    unmounts; the next open starts empty.
  const D = id(A.delegateDialog);
  const submitDisabled = () => page.eval((sel) => document.querySelector(sel)?.disabled ?? null, `${D} ${id(A.delegateSubmit)}`);
  const setField = (sel, value) => page.eval(({ sel, value }) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`no field ${sel}`);
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, { sel, value });
  const openDelegate = async () => { await page.click(id(A.delegateOpen)); await waitFor(page, D); await delay(500); };
  const closeDelegate = async (why) => { await page.key("\uE00C"); await page.until((sel) => !document.querySelector(sel), why, 3000, D); };

  tuiEmpty = true;
  await page.navigate(`${stack.url}/needs-you`);
  await waitFor(page, id(A.needsCard));
  await openDelegate();
  const noPane = await page.eval((sel) => ({
    parent: [...document.querySelectorAll(`${sel} p`)].map((p) => p.textContent?.trim())[0] ?? "",
    status: document.querySelector(`${sel} [role="status"]`)?.textContent?.trim() ?? null,
    modes: [...document.querySelectorAll(`${sel} .ui-segc`)[0].querySelectorAll(".ui-segc__opt")].map((o) => o.textContent?.trim()),
    thinking: [...document.querySelectorAll(`${sel} .ui-segc`)[1].querySelectorAll(".ui-segc__opt")].map((o) => o.textContent?.trim()),
    checkboxes: document.querySelectorAll(`${sel} input[type="checkbox"]`).length,
    labels: [...document.querySelectorAll(`${sel} label`)].map((l) => l.textContent?.trim()).filter(Boolean),
    brief: document.querySelector(`${sel} textarea`)?.value,
  }), D);
  assert.match(noPane.parent, /^Parent pane: deploy$/, `the dialog names the parent pane: "${noPane.parent}"`);
  assert.match(noPane.status ?? "", /herdr-core/, `a herdr-core pane is named as the reason submit waits: "${noPane.status}"`);
  assert.equal(noPane.brief, "", "the brief starts empty");
  assert.equal(await submitDisabled(), true, "submit is disabled while the brief is empty");
  assert.deepEqual(noPane.modes, ["Advisor", "Committee", "Handoff"], `the mode control offers the three modes: ${noPane.modes.join("|")}`);
  assert.deepEqual(noPane.thinking.slice(0, 2), ["Default", "off"], `thinking offers Default then the levels: ${noPane.thinking.join("|")}`);
  assert.ok(noPane.thinking.includes("max"), `thinking offers max: ${noPane.thinking.join("|")}`);
  assert.equal(noPane.checkboxes, 3, "worktree, space and keep boxes");
  assert.ok(!noPane.labels.some((f) => /^Branch|^Base/.test(f)), "branch and base stay hidden until the worktree box is ticked");
  await setField(`${D} textarea`, "Check the suite, then report");
  await delay(300);
  assert.equal(await submitDisabled(), true, "on a herdr-core pane submit stays disabled whatever is typed");
  await closeDelegate("Escape unmounts the Delegate dialog");
  assert.equal(await count(page, D), 0, "the dialog is gone after its way-out");

  // B. With the Herdr pane "kit-first" selected in Workbench, come back through the sidebar, and open the dialog again.
  tuiEmpty = false;
  await page.navigate(`${stack.url}/w`);
  await waitFor(page, `${id(TESTID.workbench.tabs)} ${id(TESTID.kit.tab)}`, 10000);
  await page.click(`${id(TESTID.workbench.tabs)} ${id(TESTID.kit.tab)}`);
  await page.until(() => document.querySelector(`${id(TESTID.workbench.tabs)} ${id(TESTID.kit.tab)}`)?.getAttribute("aria-selected") === "true" || document.querySelector(`${id(TESTID.workbench.tabs)} ${id(TESTID.kit.tab)}`)?.dataset.active === "true", "the first pane tab is selected", 5000).catch(() => {});
  await delay(500);
  await page.click(id(S.needsYou));
  await page.until(() => window.location.pathname === "/needs-you", "sidebar Needs you header opens /needs-you", 8000);
  await waitFor(page, id(A.needsCard));
  await openDelegate();
  const ready = await page.eval((sel) => ({
    parent: document.querySelector(`${sel} p`)?.textContent?.trim() ?? "",
    status: document.querySelector(`${sel} [role="status"]`)?.textContent?.trim() ?? null,
  }), D);
  assert.match(ready.parent, /^Parent pane: kit-first$/, `the dialog names the Herdr pane: "${ready.parent}"`);
  assert.equal(ready.status, null, `a ready form shows no reason line: "${ready.status}"`);
  assert.equal(await submitDisabled(), true, "submit waits for the brief");
  await setField(`${D} textarea`, "Check the suite, then report");
  await delay(300);
  assert.equal(await submitDisabled(), false, "submit is enabled once a brief is typed");
  const delegateCalls = () => calls.filter((c) => c.method === "agents.delegate").map((c) => c.params);
  await page.click(`${D} ${id(A.delegateSubmit)}`);
  await page.until(() => !!document.querySelector("section.ui-tsc .ui-tsc__toast"), "the started toast", 8000);
  assert.match(await page.eval(() => document.querySelector("section.ui-tsc .ui-tsc__toast")?.textContent ?? ""), /Workflow started/, "a started workflow is toasted");
  await page.until((sel) => !document.querySelector(sel), "the dialog closes after a start", 3000, D);
  assert.deepEqual(delegateCalls(), [{
    parent: { pane: "p1", workspace: "ws1", terminal: "term-p1", tab: "t1" },
    mode: "advisor",
    text: "Check the suite, then report",
  }], "the request carries the pane, workspace, Herdr terminal id, tab, mode and brief — and nothing unset");
  await delay(300);
  await openDelegate();
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.querySelector("textarea")?.value, D), "", "the next open starts empty after a start");
  await setField(`${D} textarea`, "Check the suite, then report");
  await delay(300);
  delegateRefuses = true;
  await page.click(`${D} ${id(A.delegateSubmit)}`);
  await page.until(() => [...document.querySelectorAll("section.ui-tsc .ui-tsc__toast")].some((t) => /rate limited/.test(t.textContent ?? "")), "the refusal toast", 8000);
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.value, `${D} textarea`), "Check the suite, then report", "a refused send keeps the brief");
  assert.equal(await count(page, D), 1, "a refused send leaves the dialog open");
  await page.eval((sel) => document.querySelector(sel)?.click(), `${D} input[type="checkbox"]`);
  await delay(300);
  const revealed = await page.eval((sel) => [...document.querySelectorAll(`${sel} label`)].map((l) => l.textContent?.trim()).filter(Boolean), D);
  assert.ok(revealed.some((f) => /^Branch/.test(f)) && revealed.some((f) => /^Base/.test(f)), `ticking worktree reveals branch and base: ${revealed.join("|")}`);
  const setInputAt = (index, value) => page.eval(({ sel, index, value }) => {
    const el = [...document.querySelectorAll(`${sel} input`)][index];
    if (!el) throw new Error(`no input #${index} in the dialog`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, { sel: D, index, value });
  const branchIndex = await page.eval((sel) => [...document.querySelectorAll(`${sel} input`)].findIndex((el) => el.type === "text" && !el.disabled && el.closest("div.pl-6")), D);
  assert.ok(branchIndex >= 0, "the branch field is on screen");
  await setInputAt(branchIndex, "bad name!");
  await delay(300);
  assert.equal(await submitDisabled(), true, "an invalid branch disables submit");
  await setInputAt(branchIndex, "learn-delegate");
  await delay(300);
  assert.equal(await submitDisabled(), false, "a valid branch re-enables submit");
  await closeDelegate("Escape unmounts the Delegate dialog");
  await delay(100);
  assert.equal(await count(page, D), 0, "the dialog is gone after its way-out");
  await openDelegate();
  const reopened = await page.eval((sel) => ({ brief: document.querySelector(sel)?.querySelector("textarea")?.value, checks: document.querySelectorAll(`${sel} input[type="checkbox"]:checked`).length }), D);
  assert.deepEqual(reopened, { brief: "", checks: 0 }, `the next open starts empty: ${JSON.stringify(reopened)}`);
  await closeDelegate("Escape closes the reopened dialog");

  // 4. Phone (390x844): no bottom tab bar; top-left drawer button carries Needs-you badge 2 and opens /needs-you in one tap; top "⋯" carries nav; dark & light shots.
  const phone = await browser.page(`${stack.url}/w`, PHONE, { firstRun: true });
  await waitFor(phone, id(S.sidebarToggle));
  assert.equal(await count(phone, id(S.phoneBar)), 0, "phone bottom tab bar is gone on Workbench");
  await phone.until(
    (sel) => document.querySelector(sel)?.textContent?.trim() === "2",
    "phone drawer button carries Needs you badge 2",
    10000,
    id(S.drawerBadge),
  );
  await phone.click(id(S.sidebarToggle));
  await phone.until(() => document.querySelector(".ui-as-app")?.hasAttribute("data-drawer"), "phone drawer opened", 5000);
  await phone.until((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect();
    return Boolean(r && r.left >= 0 && r.width > 0);
  }, "phone drawer slid into view", 5000, id(S.needsYou));
  await delay(250);
  await phone.click(id(S.needsYou));
  await phone.until(() => window.location.pathname === "/needs-you", "drawer Needs you opens /needs-you", 8000);
  await waitFor(phone, id(A.needsCard));
  assert.equal(await count(phone, id(S.phoneBar)), 0, "phone bottom tab bar is gone on /needs-you");
  await waitFor(phone, id(S.menuOpen));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) {
    await theme(phone, mode);
    await delay(200);
    const png = await phone.screenshot();
    writeFileSync(new URL(`needs-you-390-${mode}.png`, SHOTS), png);
    writeFileSync(new URL(`needs-you-390-${mode}.png`, SHOTS_10), png);
    const ratio = await contrastOf(phone, `${id(A.needsCard)} p, ${id(A.needsCard)} span.font-semibold`);
    console.log(`contrast 390 ${mode}: ${ratio}:1`);
    assert.ok(ratio >= 4.5, `390 ${mode} contrast ${ratio} < 4.5`);
  }

  // 5. Empty state when nothing waits (Running · 1 still listed below).
  tuiWaiting = false;
  hcWaiting = false;
  await page.navigate(`${stack.url}/needs-you`);
  await waitFor(page, id(A.empty), 10000);
  assert.equal(await text(page, id(A.needsCount)), "0", "count pill is 0 when nothing waits");
  assert.match(await text(page, id(A.empty)), /Nothing needs you/i, "empty state text");
  assert.equal(await count(page, id(A.runningRow)), 1, "running row still shown below empty waiting state");
  await theme(page, "dark");
  await delay(200);
  writeFileSync(new URL("needs-you-empty-1440-dark.png", SHOTS), await page.screenshot());

  await phone.navigate(`${stack.url}/needs-you`);
  await waitFor(phone, id(A.empty), 10000);
  await theme(phone, "dark");
  await delay(200);
  writeFileSync(new URL("needs-you-empty-390-dark.png", SHOTS), await phone.screenshot());

  assert.deepEqual(page.err(), [], `desktop page errors: ${JSON.stringify(page.err())}`);
  assert.deepEqual(phone.err(), [], `phone page errors: ${JSON.stringify(phone.err())}`);
  console.log("s4-agents (ticket 02 needs-you) ok");
} finally {
  await browser.close();
  await stack.close();
}
process.exit(0);
