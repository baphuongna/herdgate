// Ticket 12, the held key: a key held at a real repeat rate must not cross the bridge's 60 msg/s gate (1008 "rate").
//   FIREFOX_BIN=... node test/ui/input-rate-firefox.mjs
// A FAKE hc echoes every input back as output, as a shell does, so each key costs an input frame and its echo an ack.
// Before acks were gathered (session.ts, ACK_COALESCE_MS) 40 Hz for 8 s lost 39 of 320 keys to a dropped socket.
// Checks: every key arrives once, in order, the stream was never reopened, and the terminal is still live.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { TESTID } from "../../scripts/testids.ts";
import { startApp } from "../helpers.ts";

const HZ = 40, SECONDS = 8;
const app = await startApp({ fixture: "fake", seed: (hc) => {
  hc.rpcHandler = (method) => (method === "terminal.list" ? { terminals: [{ address: "t1" }] } : null);
  const record = hc.inputAttach.bind(hc);
  hc.inputAttach = (device, terminal, bytes) => { record(device, terminal, bytes); hc.streamOf(device, terminal)?.push(bytes); };
} });
const browser = await firefox();
try {
  const page = await browser.page(`${app.url}/`, { width: 1440, height: 900 }, { firstRun: true });
  for (let i = 0; i < 150 && app.hc.attachOpens.length === 0; i += 1) await delay(100);
  assert.ok(app.hc.attachOpens.length > 0, "an attach was opened");
  const { device, params } = app.hc.attachOpens.at(-1);
  app.hc.streamOf(device, params.terminal).push(new TextEncoder().encode("ready$ "));
  await page.until(() => !!document.querySelector(".xterm-rows")?.textContent.includes("ready$"), "first frame", 8000);
  await page.until(() => { const field = document.querySelector(".xterm-helper-textarea"); field?.focus(); return document.activeElement === field; }, "keyboard focus", 5000);
  const opens = app.hc.attachOpens.length;
  const before = app.hc.inputs.length;
  const creditsBefore = app.hc.credits.length; // one per attach.ack the adapter accepted
  const keys = HZ * SECONDS, gap = 1000 / HZ;
  const started = Date.now();
  for (let i = 0; i < keys; i += 1) {
    const at = Date.now();
    await page.key(String.fromCharCode(97 + (i % 26)));
    const wait = gap - (Date.now() - at);
    if (wait > 0) await delay(wait);
  }
  const rate = keys / ((Date.now() - started) / 1000);
  await delay(1500);
  const got = app.hc.inputs.slice(before).map((entry) => new TextDecoder().decode(entry.bytes)).join("");
  const want = Array.from({ length: keys }, (_, i) => String.fromCharCode(97 + (i % 26))).join("");
  // The frame budget, independent of how fast this machine let the driver type: acks are gathered to at most one per
  // ACK_COALESCE_MS (100 ms), so 8 s of typing costs ~80 acks, not one per echoed key (the old behaviour: ~keys).
  const acks = app.hc.credits.length - creditsBefore;
  const elapsed = (Date.now() - started) / 1000;
  assert.ok(acks <= Math.ceil(elapsed * 10) + 5, `acks are gathered: ${acks} acks for ${keys} echoed keys in ${elapsed.toFixed(1)} s`);
  assert.ok(rate > 25, `the driver held the key fast enough to matter: ${rate.toFixed(1)} Hz`);
  assert.equal(got.length, keys, `every key arrived (${got.length} of ${keys} at ${rate.toFixed(1)} Hz)`);
  assert.equal(got, want, "in order, once each");
  assert.equal(app.hc.attachOpens.length, opens, "the stream was never reopened (no dropped socket)");
  assert.equal(await page.eval((sel) => document.querySelector(sel)?.getAttribute("data-live"), `[data-testid="${TESTID.workbench.paneTerminal}"]`), "true", "still live");
  assert.deepEqual(page.err(), [], "console clean");
  console.log(`Firefox ${browser.ver}: a key held at ${rate.toFixed(1)} Hz for ${SECONDS} s with a shell's echo: ${keys}/${keys} keys, in order, socket kept, ${acks} acks`);
} finally {
  await browser.close();
  await app.close();
}
