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
let hcWaiting = true;
const calls = [];

const snapshot = () => ({
  workspaces: [{ workspace_id: "ws1", label: "herdgate", index: 1 }],
  tabs: [
    { tab_id: "t1", workspace_id: "ws1", label: "kit-first", active: true },
    { tab_id: "t2", workspace_id: "ws1", label: "tests" },
  ],
  panes: [
    { pane_id: "p1", workspace_id: "ws1", tab_id: "t1", label: "kit-first", cwd: "/repo/herdgate" },
    { pane_id: "p2", workspace_id: "ws1", tab_id: "t2", label: "tests", cwd: "/repo/herdgate" },
  ],
  agents: [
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
