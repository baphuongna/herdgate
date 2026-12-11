// Matrix row `herdr-machines` (ticket 06): the Herdr TUI's own saved SSH machines on the Machines screen, read over
// the real /ws from a tui backend (`server.machines`). Listed only; the one action copies `herdr --machine <label>`.
//   FIREFOX_BIN=... node test/ui/herdr-machines-firefox.mjs
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, click, clickText, count, delay, fakeHcApp, id, setValue, shot, text, theme, waitFor } from "./machines-harness.mjs";

const row = (machineId, label, target, status, error = null, enabled = true) => ({ id: machineId, label, target, session: "default", enabled, selected: false, status, error });
const machines = [
  row("a".repeat(24), "laptop", "herdgate-laptop", "reachable"),
  row("b".repeat(24), "old-pc", "old-pc.local", "unreachable", "ssh: connect to host old-pc.local port 22: No route to host"),
  row("c".repeat(24), "retired", "retired.local", "error", "remote platform detection failed", false),
  row("d".repeat(24), "pc-no-agent", "pc.lan", "error", "remote platform detection failed: Connection closed by UNKNOWN port 65535"),
];
const herdr = { machines, fail: false };
const app = await fakeHcApp({ herdr });
const browser = await firefox();
const search = `${id(M.herdrSearch)}, ${id(M.herdrSearch)} input`;
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, id(M.herdr));
  await waitFor(page, id(M.herdrRow));

  // 1. Four machines, a confirmed count, Herdr's own words and reasons; no guess about the cause.
  assert.equal(await count(page, id(M.herdrRow)), 4);
  assert.equal(await page.eval((s) => document.querySelector(s).dataset.count, id(M.herdr)), "4");
  const rows = await page.eval((s) => [...document.querySelectorAll(s)].map((el) => ({ reachable: el.dataset.reachable, text: el.innerText.replace(/\s+/g, " ") })), id(M.herdrRow));
  assert.deepEqual(rows.map((r) => r.reachable), ["reachable", "unreachable", "error", "error"]);
  assert.match(rows[0].text, /laptop herdgate-laptop/);
  assert.match(rows[1].text, /No route to host/, "Herdr's reason is shown");
  assert.match(rows[2].text, /retired[^]*disabled/i, "a disabled machine says so even when its check errored");
  assert.match(rows[3].text, /Connection closed by UNKNOWN port 65535/);
  assert.doesNotMatch(rows[3].text, /ssh-agent|cannot verify/i, "no guess about why");

  // 2. Not rows of the host table; the command is what a copy would paste.
  assert.equal(await count(page, `${id(M.row)}[data-key*="laptop"]`), 0);
  assert.equal(await page.eval((s) => document.querySelector(s).dataset.command, id(M.herdrRow)), "herdr --machine laptop");
  assert.equal(await page.eval((s) => document.querySelector(s).title, id(M.herdrCopy)), "herdr --machine laptop");

  // 3. Filter and search narrow the list; an empty result says why.
  await clickText(page, `${id(M.herdr)} [role=radio], ${id(M.herdr)} button`, /not reachable|unreachable/i);
  await delay(300);
  assert.ok((await count(page, id(M.herdrRow))) < 4, "the filter narrowed the list");
  await clickText(page, `${id(M.herdr)} [role=radio], ${id(M.herdr)} button`, /^all$/i);
  await setValue(page, `${id(M.herdr)} input[type=search]`, "zzz-nothing");
  await waitFor(page, id(M.herdrEmpty));
  await setValue(page, `${id(M.herdr)} input[type=search]`, "");
  await waitFor(page, id(M.herdrList));

  // 4. A failed read says so, in the bridge's words, and Refresh recovers.
  herdr.fail = true;
  await click(page, id(M.herdrRefresh));
  await waitFor(page, id(M.herdrError));
  assert.match(await text(page, id(M.herdrError)), /backend failed/);
  await click(page, id(M.herdrRefresh));
  await delay(800);
  assert.equal(await count(page, id(M.herdrError)), 0, "the next read recovered");

  for (const mode of ["dark", "light"]) { await theme(page, mode); await delay(150); await shot(page, `machines-herdr-1440-${mode}`); }
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.herdrRow));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-herdr-390-${mode}`); }
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  console.log("herdr-machines ok");
} finally {
  await browser.close();
  await app.close();
}
