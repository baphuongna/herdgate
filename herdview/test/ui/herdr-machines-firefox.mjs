// node test/ui/herdr-machines-firefox.mjs /absolute/path/to/private-vite-build
// Machines view lists the Herdr TUI's own saved SSH machines (`herdr machine list`), as a section of its
// own under the roster — the roster rows are hosts the Workbench can open; these are listed only.
// Backend data is what herdr 0.9.5 answered on 04/12. Never the user's Herdr: a stand-in socket and an
// injected reader.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { HerdviewCore } from "../../adapter/core.ts";
import { TuiBackend } from "../../adapter/tui-backend.ts";
import { createBridge } from "../../server/bridge.ts";
import { firefox } from "./firefox.mjs";
import { parseHerdrMachines } from "../../src/lib/protocol/herdr-machines.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");

const LIST = [
  { id: "328f45bf21ddf9de2be6e4c1f2399618", label: "laptop", target: "herdgate-laptop", session: "default", enabled: true, selected: false },
  { id: "b".repeat(24), label: "old-pc", target: "old-pc.local", session: "work", enabled: true, selected: false },
  { id: "c".repeat(24), label: "retired", target: "retired.local", session: "default", enabled: false, selected: false },
  { id: "d".repeat(24), label: "pc-no-agent", target: "pc.lan", session: "default", enabled: true, selected: false },
];
const STATUS = [
  { id: LIST[0].id, label: "laptop", status: "reachable", error: null },
  { id: LIST[1].id, label: "old-pc", status: "unreachable", error: "ssh: connect to host old-pc.local port 22: No route to host" },
  // What the owner's systemd unit really got on 04/12: the bridge has no ssh-agent.
  { id: LIST[2].id, label: "retired", status: "error", error: "remote platform detection failed: Connection closed by UNKNOWN port 65535" },
  { id: LIST[3].id, label: "pc-no-agent", status: "error", error: "remote platform detection failed: Connection closed by UNKNOWN port 65535" },
];

/** Minimal Herdr socket: enough for the backend to report online (ping) and the app to boot. */
function standInSocket() {
  const dir = mkdtempSync(join(tmpdir(), "hv-herdrm-"));
  const path = join(dir, "herdr.sock");
  const empty = { version: 1, workspaces: [], tabs: [], panes: [] };
  const server = createServer((socket) => {
    socket.setEncoding("utf8");
    let data = "";
    socket.on("data", (chunk) => {
      data += chunk;
      for (let nl = data.indexOf("\n"); nl !== -1; nl = data.indexOf("\n")) {
        const line = data.slice(0, nl); data = data.slice(nl + 1);
        let id = "", method = "";
        try { ({ id, method } = JSON.parse(line)); } catch { continue; }
        const result = method === "session.snapshot" ? empty : method === "worktree.list" ? [] : method === "server.agent_manifests" ? { manifests: [] } : { ok: true };
        socket.write(JSON.stringify({ id, result }) + "\n");
      }
    });
    socket.on("error", () => {});
  });
  return new Promise((ok, fail) => { server.once("error", fail); server.listen(path, () => ok({ path, close: () => new Promise(r => server.close(() => { rmSync(dir, { recursive: true, force: true }); r(); })) })); });
}

const socket = await standInSocket();
let failNext = false;
let calls = 0;
const backend = new TuiBackend({
  socketPath: socket.path,
  herdrMachines: { call: async () => { calls++; if (failNext) { failNext = false; throw Object.assign(new Error("Herdr did not list its machines"), { code: "herdr_machines_unavailable" }); } return { machines: parseHerdrMachines(LIST, STATUS) }; } },
});
const bridge = createBridge({ core: new HerdviewCore({ backends: [backend] }), dist: resolve(process.argv[2]),
  vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "read", token: null, loopback: true });
await new Promise(r => bridge.server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${bridge.server.address().port}`;
let browser;
try {
  browser = await firefox();
  const p = await browser.page(url);
  await p.until(() => !!document.querySelector('button[aria-label="Herdview menu"]'), "the app booted");
  await p.textClick("Machines", '[role="radio"]');
  const section = '[data-testid="s6-herdr-machines"]';
  // The section is there before any machine is (04/12: on the public site it was absent for the seconds the
  // session took to come online) — and its first line ends with the count once the rows are in.
  await p.until((sel) => !!document.querySelector(sel), "the section exists before any machine is listed", 8000, section);
  await p.until((sel) => document.querySelectorAll(`${sel} [data-testid="s6-herdr-machine"]`).length === 4, "four Herdr machines listed", 8000, section);
  const head = await p.eval((sel) => document.querySelector(`${sel} > p`)?.innerText.replace(/\s+/g, " ") ?? "", section);
  assert.match(head, /SSH machines saved in Herdr[^]*\b4\s*$/, "the first line names the section and its unit, and ends with the bare count (no second 'saved', O5b-2b)");
  assert.equal(await p.eval((sel) => document.querySelector(sel)?.dataset.count ?? "", section), "4", "the count is confirmed by the bridge's answer (D05)");
  // The harness JSON-encodes what the page function returns, so it must be a plain array of plain objects.
  const rows = await p.eval((sel) => {
    const out = [];
    for (const row of Array.from(document.querySelectorAll(`${sel} [data-testid="s6-herdr-machine"]`))) {
      out.push({ text: row.innerText.replace(/\s+/g, " "), reachable: row.dataset.reachable, badge: row.querySelector("[data-tone]")?.getAttribute("data-tone") ?? null });
    }
    return out;
  }, section);
  assert.deepEqual(rows.map(r => r.reachable), ["reachable", "unreachable", "error", "error"]);
  assert.deepEqual(rows.map(r => r.badge), ["success", "danger", "neutral", "warning"], "the badge is Herdr's word, in the table's tones; a disabled machine stays neutral");
  assert.match(rows[0].text, /laptop herdgate-laptop reachable/i);
  assert.match(rows[1].text, /ssh: connect to host old-pc\.local/, "Herdr's own reason is shown");
  assert.match(rows[2].text, /retired .* disabled/i, "an enabled:false machine says so, even when its check errored");
  assert.match(rows[3].text, /pc-no-agent .* check failed .*Connection closed by UNKNOWN port 65535/, "the check-failed row says why, in Herdr's words");
  assert.doesNotMatch(rows[3].text, /ssh-agent|bridge runs without|cannot verify/i, "no guess about the cause: the same text came from a unit without an agent and from a tunnel started on Node 18");
  assert.doesNotMatch(rows[0].text, /pro|free/i, "no catalog words leak in");
  // The roster above stays the Herdview hosts table: the Herdr machines are NOT rows in it.
  const rosterKinds = await p.eval(() => [...document.querySelectorAll('section[aria-label="Machines"] tr[data-kind]')].map(r => r.dataset.kind + ":" + (r.querySelector("h2")?.textContent ?? "")));
  assert.ok(rosterKinds.every(k => !/laptop|old-pc|retired/.test(k)), `roster must not contain the Herdr machines: ${JSON.stringify(rosterKinds)}`);
  // Copy: the clipboard is not granted to a headless page by default — assert the command text itself.
  // 10/12 (UI rebuild): the row is a kit `Row` now, so its first button is the row's own pick target and
  // the copy control is the named action beside it; the command also rides the row itself (`data-command`)
  // and the copy control's title, so the value under test is unchanged — where it is read from is.
  const cmd = await p.eval(() => document.querySelector('[data-testid="s6-herdr-machine"] [data-testid="s6-herdr-copy"]')?.getAttribute("title") ?? "");
  assert.equal(cmd, "herdr --machine laptop", "the title is the command to paste in a terminal");
  assert.equal(await p.eval(() => document.querySelector('[data-testid="s6-herdr-machine"] .hv-row')?.getAttribute("data-command") ?? ""),
    "herdr --machine laptop", "and the row carries the same command it copies");
  const iconsInline = await p.eval((sel) => [...document.querySelectorAll(`${sel} p, ${sel} li`)].every((line) => {
    const icon = line.querySelector("svg"); if (!icon) return true;
    const a = icon.getBoundingClientRect(), b = line.getBoundingClientRect();
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  }), section);
  assert.equal(iconsInline, true, "every icon sits on its line's own row (no icon dropped to a line of its own)");
  if (process.env.HV_SHOTS) await p.screenshot().then(b => import("node:fs").then(fs => fs.writeFileSync(join(process.env.HV_SHOTS, "herdr-machines.png"), b)));
  // Refresh re-reads; a failing read shows Herdr's reason and keeps the list it had.
  failNext = true;
  await p.click(`${section} button[aria-label="Refresh Herdr machines"]`);
  // 10/12 (Job 4 sync): the failed read is drawn by the kit's `ErrorState`, which announces an error with
  // `role="alert"` rather than `status` — a read that failed is not a status line, and every other failed read
  // in the app already says so this way. The words and the meaning are unchanged; only the role moved.
  await p.until((sel) => !!document.querySelector(`${sel} [role="alert"][data-testid="s6-herdr-machines-error"]`), "the failed read is said", 6000, section);
  const error = await p.eval((sel) => document.querySelector(`${sel} [data-testid="s6-herdr-machines-error"]`)?.textContent ?? "", section);
  // The bridge hides a backend's raw detail (it may name host paths); the page says what the bridge says.
  // 10/12: the kit's `ErrorState` draws "what failed" and "why" as two sentences rather than one colon-joined
  // line, so the assertion follows the meaning it always had — the page names the failed read AND gives the
  // bridge's own reason — instead of the punctuation that carried it before.
  assert.match(error, /Could not read Herdr's machines/);
  assert.match(error, /the backend failed; the detail is in the herdview log/, "the bridge's reason is on the page");
  assert.doesNotMatch(error, /\/home\/|\/tmp\//, "no host path reaches the page");
  assert.equal(calls >= 2, true, "refresh asked the adapter again");
  const pageErrors = p.err();
  assert.deepEqual(pageErrors.filter(e => !/favicon/.test(e)), [], "no page errors");
  console.log(`herdr-machines: ok (${rows.length} listed, refresh + failure path)`);
} finally {
  await browser?.close();
  bridge.server.close();
  await socket.close();
}
