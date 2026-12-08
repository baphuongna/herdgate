// node test/ui/roster-firefox.mjs <isolated build>
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeBackend, until } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass a build directory");
const dist = resolve(process.argv[2]);
const hc = new FakeBackend("hc");
const tui = new FakeBackend("tui");
const panes = [{ pane_id: "start", label: "Start pane" }, { pane_id: "same", label: "TUI target", agent_status: "blocked" }]
  .map((pane) => ({ ...pane, workspace_id: "w", tab_id: "t" }));
let broken = false;
let hcCanRead = true;
const hcRpc = hc.rpc.bind(hc);
hc.rpc = (method, params, scope) => {
  hc.rpcError = method === "terminal.list" && !hcCanRead ? new Error("Fixture hc snapshot failed") : null;
  hc.rpcResult = method === "terminal.list" ? {
    machines: [
      { id: "local-a", name: "Build", state: "connected", target: "local", host: "not-for-ui.internal" },
      { id: "remote-b", name: "Build", state: "disconnected", target: "ssh" },
      { id: "remote-c", name: "Different machine", state: "unrecognized", target: "ssh" },
    ],
    terminals: [
      { address: "same", name: "hc target", on: "local-a", status: { state: "blocked" } },
      { address: "unavailable", name: "Offline target", on: "remote-b", status: { state: "blocked" } },
    ],
  } : {};
  return hcRpc(method, params, scope);
};
const tuiRpc = tui.rpc.bind(tui);
tui.rpc = (method, params, scope) => {
  tui.rpcResult = method === "session.snapshot" ? { snapshot: broken ? {} : {
    focused_pane_id: "start", panes, workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }],
  } } : method === "pane.read" ? { text: `Output from ${params.pane_id}\r\n$ ` } : {};
  return tuiRpc(method, params, scope);
};
const bridge = createBridge({ core: new HerdviewCore({ backends: [hc, tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
bridge.server.listen(0, "127.0.0.1");
let browser;
try {
  await once(bridge.server, "listening");
  browser = await firefox();
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 390, height: 740 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Output from start"), "start pane");
  // §2.7: UX7 replaced the "Needs you · 2" header chip with the view itself, which opens from the
  // header's needs-you button (or ⌘2). The list is a `<ul>` of one-line rows, one row per wait.
  // Agents v4: one board of lanes; a confirmed wait is a waiting card (data-status="waiting"), and
  // the count reads those cards. Open lives in the picked card's detail (a sheet at this width).
  const openAgents = () => page.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "2", metaKey: true, bubbles: true })));
  await openAgents();
  const needs = 'section[aria-label="Agents"]';
  // One waiting card per confirmed wait is what the count reads: picking a card and its details are not writes.
  const waitingButtons = (count) => page.until((selector, count) => document.querySelector(selector)?.querySelectorAll('[data-testid="agents4-board"] li.ui-aic__card[data-status="waiting"]').length === count, `waiting cards = ${count}`, 5500, needs, count);
  await waitingButtons(2);
  // The state mark is decoration (aria-hidden); the word beside it is the claim, so the glyph is
  // dropped before the text is compared.
  // S3b (§2.7): the machine inventory is one row here — its online count is the confirmed truth,
  // and no address a row never needed survives the fold's removal.
  const machinesRow = () => page.eval(() => document.querySelector('[data-testid="s4-machines"]')?.innerText.replace(/\s+/g, " ") ?? "");
  const initialMachines = await page.until(() => (document.querySelector('[data-testid="s4-machines"]')?.innerText.match(/Machines/) ? document.querySelector('[data-testid="s4-machines"]').innerText.replace(/\s+/g, " ") : null), "the Machines row", 5500);
  assert.match(initialMachines, /Machines/, JSON.stringify(initialMachines));
  // D05: two units, said apart — the Herdr host ("Hosts connected 1/1") and the hc machine it confirmed
  // ("herdr-core machines 1"); they used to be added into "2 online".
  // The machine unit is the fleet hc reports (three here, connected or not); the row claims no reachability.
  assert.match(initialMachines, /Hosts connected 1\/1, herdr-core machines 3$/, `two confirmed units, never added: ${JSON.stringify(initialMachines)}`);
  assert.doesNotMatch(initialMachines, /not-for-ui\.internal/);
  assert.equal(await page.eval(() => document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth + 1), true);
  // hc 0.1.21 event shape, captured from the real core: a rename from another client.
  const hcEvent = () => hc.notify(hc.subscribeCalls.at(-1).device, { type: "labels", terminal: "same", data: { labels: { name: "hc target" } } });
  const tuiEvent = () => tui.notify(tui.subscribeCalls.at(-1).device, { type: "pane.agent_status_changed", pane: "same" });
  hcCanRead = false;
  hcEvent();
  await waitingButtons(1);
  // A stale source keeps its machines but not its word: the count is no longer confirmed — "unconfirmed",
  // never the stale 1 on cached faith and never a made-up 0 (D05).
  await page.until(() => /herdr-core machines unconfirmed/.test(document.querySelector('[data-testid="s4-machines"]')?.innerText ?? ""), "a stale source makes the machine count unconfirmed", 5500);
  assert.doesNotMatch(await machinesRow(), /herdr-core machines \d/, `no stale count kept: ${JSON.stringify(await machinesRow())}`);
  broken = true;
  tuiEvent();
  await waitingButtons(0);
  assert.match(await page.eval((sel) => document.querySelector(sel).innerText, needs), /Some sources are not current/);
  assert.doesNotMatch(await page.eval((sel) => document.querySelector(sel).innerText, needs), /No waiting panes/);
  broken = false;
  tuiEvent();
  await waitingButtons(1);
  hcCanRead = true;
  hcEvent();
  await waitingButtons(2);
  // Pick the TUI card (its main button opens the detail sheet), then its Open — the exact pane, not hc's same ID.
  await page.eval(() => [...document.querySelectorAll('[data-testid="agents4-board"] li.ui-aic__card')]
    .find((card) => card.querySelector(".ui-aic__title")?.textContent.trim() === "TUI target")?.querySelector(".ui-aic__card-main")?.click());
  await page.until(() => [...document.querySelectorAll('[data-testid="s4-open-detail"]')].some((button) => button.getAttribute("aria-label") === "Open TUI target"), "the TUI card's Open", 5500);
  await page.eval(() => [...document.querySelectorAll('button')].find((button) => button.getAttribute("aria-label") === "Open TUI target")?.click());
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("Output from same"), "exact TUI target, not hc same ID");
  await until(() => tui.rpcCalls.some(({ method, params }) => method === "pane.read" && params.pane_id === "same"));
  assert.deepEqual(hc.attachOpens, []);
  // O9-2 (D11-C1): the Agents board mounts its review-queue section, which reads one page of the host's
  // review index — lazy, on the view's mount, never polled. It is the board's own read, not the terminal's,
  // and the terminal open must add nothing beyond its reads.
  const boardCalls = [...hc.rpcCalls, ...tui.rpcCalls];
  assert.equal(boardCalls.filter(({ method }) => method === "agents.review").length, 1, "one page of the review index for the board, never a poll");
  assert.deepEqual(boardCalls.filter(({ scope, method }) => scope !== "read" || !["terminal.list", "doc.get", "session.snapshot", "pane.read", "agents.review"].includes(method)), []);
  for (const backend of [hc, tui]) {
    assert.deepEqual(backend.inputs, []);
    assert.deepEqual(backend.resizes, []);
    assert.deepEqual(backend.focuses, []);
  }
  assert.deepEqual(page.err(), []);
  console.log(`Firefox ${browser.ver}: mobile read-only roster, duplicate names, local/SSH/unverified/offline, independent stale/recovery, exact TUI pane and no writes`);
} finally {
  await browser?.close();
  bridge.close();
}
