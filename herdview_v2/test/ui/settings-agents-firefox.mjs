// Matrix row `settings-agents` (herdgate-teams ticket 08 C). Run: FIREFOX_BIN=... node test/ui/settings-agents-firefox.mjs
// Proves, in a real browser over the real bridge: Settings → Agents draws one switch per kind (pi, claude, codex, opencode,
// agy), each saying whether herdgate has a driver for it and whether its CLI is on the host; a kind without a driver says
// so and cannot be switched on; the owner's click is one `team.act kinds` carrying the whole new list, after which the
// state is read again and the switches show it; a refused change shows the plugin's reason and moves no switch; at 390
// the page does not scroll sideways. A fake Herdr TUI answers `team.settings` and `team.act` at the boundary the section
// talks to — the plugin's own side of that boundary is teams-adapter.test.ts. Shots: settings-agents-*.png in tickets/08-shots/.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { agentsApp, DESKTOP, PHONE, id } from "./agents-harness.mjs";
import { firefox } from "./firefox.mjs";

const SHOTS = new URL("../../../docs/specs/2026-12-15-herdgate-teams/tickets/08-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });
// AgentsSection.tsx: the Group carries `data-setting-id="agents.kinds"`, each Switch `data-testid="agents-kind-<kind>"`.
const GROUP = '[data-setting-id="agents.kinds"]';
const KIND_ID = (name) => `agents-kind-${name}`;
const kind = (name) => id(KIND_ID(name));
const KINDS = ["pi", "claude", "codex", "opencode", "agy"];
const DRIVER = { pi: true, claude: true, codex: false, opencode: false, agy: false };
const INSTALLED = { pi: true, claude: true, codex: false, opencode: false, agy: true };

// What the fake host holds: the kinds switched on, and the refusal to answer the next change with (null: it goes through).
const host = { enabled: ["pi", "claude"], refuse: null, acts: [] };
const run = await agentsApp();
run.tui.answer = (method, params) => {
  if (method === "team.settings") {
    return {
      owner: true, source: "approved",
      kinds: KINDS.map((k) => ({ kind: k, driver: DRIVER[k], installed: INSTALLED[k], enabled: host.enabled.includes(k) })),
      models: { allowed: [], maxThinking: "high" },
    };
  }
  if (method === "team.act") {
    host.acts.push(params);
    if (host.refuse) return { ok: false, output: host.refuse };
    host.enabled = params.kinds;
    return { ok: true, output: `teams.json: kinds = ${params.kinds.join(", ")}` };
  }
  return undefined;
};

/** Every switch of the section, in order: its testid, whether it is on and whether it can be touched, and its row's words. */
const switches = (page) => page.eval((root) => [...document.querySelectorAll(`${root} [role="switch"]`)].map((el) => ({
  testid: el.getAttribute("data-testid"), on: el.checked === true, disabled: el.disabled === true,
  row: (el.closest('[data-setting-id]')?.textContent ?? "").replace(/\s+/g, " ").trim(),
})), GROUP);
const alertText = (page) => page.eval((root) => document.querySelector(`${root} [role="alert"]`)?.textContent ?? null, GROUP);
const open = async (page, url) => {
  await page.navigate(`${url}/#settings/agents`);
  await page.until((root) => document.querySelectorAll(`${root} [role="switch"]`).length === 5, "the five kind switches", 20000, GROUP);
};
/** Poll on this side of the bridge: what the fake host received. */
const hostUntil = async (check, label, ms = 10000) => {
  for (const end = Date.now() + ms; ; await delay(100)) {
    if (check()) return;
    if (Date.now() > end) throw new Error(`host timeout: ${label}`);
  }
};
const shot = async (page, name) => { await delay(400); writeFileSync(new URL(name, SHOTS), await page.screenshot()); };

const browser = await firefox();
try {
  const page = await browser.page(`${run.url}/`, DESKTOP);
  await open(page, run.url);
  const first = await switches(page);
  assert.deepEqual(first.map((s) => s.testid), KINDS.map(KIND_ID), "one switch per kind, in the plugin's order");
  const byKind = Object.fromEntries(first.map((s) => [s.testid, s]));
  for (const k of ["pi", "claude"]) {
    assert.equal(byKind[KIND_ID(k)].on, true, `${k} is on`);
    assert.equal(byKind[KIND_ID(k)].disabled, false, `${k} can be switched`);
    assert.match(byKind[KIND_ID(k)].row, /herdgate can launch it/, `${k}'s row names its driver`);
  }
  for (const k of ["codex", "opencode", "agy"]) {
    assert.equal(byKind[KIND_ID(k)].on, false, `${k} is off`);
    assert.equal(byKind[KIND_ID(k)].disabled, true, `${k} cannot be switched on without a driver`);
    assert.match(byKind[KIND_ID(k)].row, /no herdgate driver yet/, `${k}'s row says why`);
  }
  assert.match(byKind[KIND_ID("agy")].row, /installed on this host/, "agy's CLI is on the host, said beside the switch");
  assert.match(byKind[KIND_ID("codex")].row, /not found on this host/, "codex's CLI is not, said beside the switch");
  await shot(page, "settings-agents-1440-dark.png");

  // The owner's click: one team.act kinds with the whole new list, then the state read again.
  await page.click(kind("claude"));
  await hostUntil(() => host.acts.length === 1, "the click reached the host");
  assert.deepEqual(host.acts[0], { action: "kinds", kinds: ["pi"] }, "one call, the whole new list");
  await page.until((sel) => document.querySelector(sel)?.checked === false, "claude reads off after the re-read", 10000, kind("claude"));
  await page.until((sel) => document.querySelector(sel)?.disabled === false, "the switches take input again", 10000, kind("claude"));
  assert.equal((await switches(page)).find((s) => s.testid === KIND_ID("pi")).on, true, "pi stays on");
  assert.equal(await alertText(page), null, "a change that went through shows no warning");

  // A refused change: the plugin's reason is shown, and nothing moved.
  host.refuse = "Refused: teams.json is pinned by an approval still open";
  await page.click(kind("pi"));
  await hostUntil(() => host.acts.length === 2, "the second click reached the host");
  assert.deepEqual(host.acts[1], { action: "kinds", kinds: [] }, "the click asked for pi off");
  await page.until((sel) => /Refused: teams\.json is pinned/.test(document.querySelector(sel)?.textContent ?? ""), "the refusal is shown", 10000, `${GROUP} [role="alert"]`);
  assert.equal(await alertText(page), host.refuse, "the plugin's own words");
  assert.equal((await switches(page)).find((s) => s.testid === KIND_ID("pi")).on, true, "a refused change moves no switch");
  await shot(page, "settings-agents-1440-refused.png");
  assert.deepEqual(page.err(), [], "no page errors");

  // Phone: the same switches, and no sideways scroll.
  const phone = await browser.page(`${run.url}/`, PHONE);
  await open(phone, run.url);
  assert.deepEqual((await switches(phone)).map((s) => s.testid), KINDS.map(KIND_ID), "the five switches at 390");
  const width = await phone.eval(() => document.scrollingElement.scrollWidth);
  assert.ok(width <= PHONE.width + 1, `no sideways scroll at 390 (scrollWidth ${width})`);
  await shot(phone, "settings-agents-390-dark.png");
  assert.deepEqual(phone.err(), [], "no page errors on the phone");

  // The suite can fail: nothing above ran against a section that was never drawn.
  assert.deepEqual(host.acts.map((a) => a.kinds), [["pi"], []], "exactly the two clicks were sent");
  console.log("settings-agents: ok (five switches with driver and CLI, no driver means no switch, one team.act kinds per click then a re-read, a refusal shown and nothing moved, 390 does not scroll sideways)");
} finally {
  await browser.close();
  await run.close();
}
