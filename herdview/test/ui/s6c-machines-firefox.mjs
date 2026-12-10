// node test/ui/s6c-machines-firefox.mjs /absolute/path/to/private-vite-build
// S6c (E06/E10): the Machines view's herdr-core fleet — add over ssh with the identity confirm
// (host + hc version, and the no-fingerprint note), rename, remove with a second ask, the E10
// field lines — against an isolated bridge + a fake hc (test/fixtures/hc-fake.ts). The read-scope
// half proves no machine write is even sendable, let alone sent.
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { FakeHcBackend, fakeHcMachine } from "../fixtures/hc-fake.ts";
import { firefox } from "./firefox.mjs";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);
const vendor = fileURLToPath(new URL("../../vendor", import.meta.url));

const openMachines = async (p) => {
  await p.click('button[aria-label="Open command palette"]');
  await p.until(() => !!document.querySelector('dialog[open] input[role="combobox"]'), "palette open", 4000);
  await p.eval((value) => {
    const input = document.querySelector('dialog[open] input[role="combobox"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, "machines");
  await p.until(() => [...document.querySelectorAll('dialog[open] [role="option"]')].some((row) => /Machines/.test(row.innerText)), "the palette offers the Machines view", 4000);
  await p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
    .find((row) => /Machines/.test(row.innerText))?.click());
  await p.until(() => !!document.querySelector('section[aria-label="Machines"]'), "machines view", 6000);
  // Firefox 152: the hc fleet is in table rows; the legacy field detail is on Local host's detail page.
  await p.until(() => !!document.querySelector('tr[data-kind="fleet"]'), "the hc fleet row", 6000);
  await p.click('tr[data-kind="herdr"] [data-testid="s6-row-detail"]');
  await p.until(() => !!document.querySelector('[data-testid="s6c-machines"]'), "the hc fleet entry", 6000);
  await p.eval(() => document.querySelector('[data-testid="s6c-machines"] button')?.click());
  await p.until(() => !!document.querySelector('dialog[open] [data-testid="s6c-machine"], dialog[open] .hv-s6c-empty'), "the fleet dialog", 6000);
};

/** The dialog card is the 480 px surface the spec asks for, and it is opaque (fix-u2's lesson). */
const dialogBox = (p) => p.eval(() => {
  const panel = document.querySelector("dialog[open] .ui-dlgc__panel");
  if (!panel) return null;
  return { width: Math.round(panel.getBoundingClientRect().width), surface: getComputedStyle(panel).backgroundColor };
});

/** Fill the dialog field whose label contains `name`, the way a user's typing would. */
const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
const check = (p, name) => p.eval((name) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Checkbox not found: ${name}`);
  input.click();
}, name);
const press = (p, label, testid) => p.eval((label, testid) => {
  const button = testid
    ? document.querySelector(`dialog[open] [data-testid="${testid}"]`)
    : [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === label);
  if (!button) throw new Error(`Button not found: ${label}`);
  button.click();
  return true;
}, label, testid ?? null);
const row = (p, name) => p.eval((name) => {
  const found = [...document.querySelectorAll('[data-testid="s6c-machine"]')]
    .find((item) => item.querySelector(".hv-s6c-name")?.textContent === name);
  return found ? { text: found.innerText, state: found.dataset.state } : null;
}, name);
const rowButton = async (p, machine, label) => {
  await p.eval((name, label) => {
    const found = [...document.querySelectorAll('[data-testid="s6c-machine"]')]
      .find((item) => item.querySelector(".hv-s6c-name")?.textContent === name);
    const button = [...found.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
    if (!button) throw new Error(`No ${label} on ${name}`);
    button.click();
    return true;
  }, machine, label);
};
const writeCalls = (hc) => hc.rpcCalls.filter(({ method }) => /^machine\.(add|connect|rename|rm)$/.test(method));
/** The DOM and the fake hc's RPC log settle independently: wait for both before reading either. */
const settled = async (ready, label, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ready()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`Timeout: ${label}`);
};
/** The rename flow's own end, as the user sees it: its dialog — the one carrying the "New name" field, since the
 *  fleet detail dialog shares the ask dialog's class — is closed and its exit is over. `settled("renamed …")`
 *  fires on the answer plus the redrawn table, which is not the same moment: `MachineDialog.submitRename` runs
 *  `await session.renameMachine(); onDone(); onClose()`, and that `onClose` clears whatever ask replaced it
 *  (`setDialog(null)`). A `.click()` from a suite can land inside that window; a thumb cannot (the dialog is a
 *  modal top layer), so the wait belongs in the suite. */
const renameDialogGone = (p, label) => p.until(() => ![...document.querySelectorAll("dialog")].some((node) =>
  (node.open || node.hasAttribute("data-leaving") || node.getClientRects().length > 0) && (node.textContent ?? "").includes("New name")), label, 8000);
const showsMachine = (p, name) => p.eval((name) => [...document.querySelectorAll('[data-testid="s6c-machine"]')]
  .some((item) => item.querySelector(".hv-s6c-name")?.textContent === name), name);

let browser;
try {
  // --- act scope: the whole E06 flow. One machine hc already knows is seeded, unreachable with
  // the fields it would report (why, since_ms, logout protection) so the E10 lines are drawn. ---
  const hc = new FakeHcBackend();
  hc.seed(fakeHcMachine({
    name: "old", target: "old.example", state: "unreachable", since_ms: hc.now,
    why: "ssh: connection refused", keeps_running_after_logout: false,
  }));
  const bridge = createBridge({ core: new HerdviewCore({ backends: [hc] }), dist, vendor, scope: "act", token: null, loopback: true });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  browser = await firefox();
  const p = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1280, height: 860 });
  await openMachines(p);
  assert.match(await p.eval(() => document.querySelector("dialog[open]").innerText),
    /no CPU\/RAM\/disk/, "the section says hc reports no CPU/RAM/disk (E10)");
  const box = await dialogBox(p);
  assert.ok(box.width >= 440 && box.width <= 500, `the fleet is a ~480 px dialog, got ${box.width}`);
  assert.equal(/rgba\(.*0\.\d+\)$/.test(box.surface), false, `the dialog paints an opaque surface, got ${box.surface}`);
  const seeded = await row(p, "old");
  assert.equal(seeded?.state, "unreachable", "the state word is hc's own, never a live guess");
  assert.match(seeded?.text ?? "", /why: ssh: connection refused/, "E10: hc's why is drawn as it is");
  assert.match(seeded?.text ?? "", /not connected since/, "E10: since_ms becomes a since line");
  assert.match(seeded?.text ?? "", /no logout protection/, "E10: keeps_running_after_logout=false is drawn");

  // E06: add a machine; the params hc receives are exactly the schema's. The add button only
  // lights up once the act hello and a current hc inventory are in (opAvailable), so waiting for
  // it is also the wait for canAct.
  await p.until(() => ![...document.querySelectorAll('dialog[open] button')]
    .find((b) => b.textContent.includes("Add SSH machine"))?.disabled, "act connection ready", 8000);
  await p.textClick("Add SSH machine");
  await p.until(() => !!document.querySelector("dialog[open]"), "add dialog");
  await set(p, "Target", "can@10.0.0.7:2222");
  await check(p, "Temporary");
  await press(p, "Add machine");
  await p.until(() => !!document.querySelector('[data-testid="s6c-identity"]'), "identity panel", 8000);
  const added = writeCalls(hc).at(-1);
  assert.equal(added.method, "machine.add");
  assert.deepEqual(added.params, { target: "can@10.0.0.7:2222", temporary: true }, "blank fields never travel; hc gets the schema's fields");
  const identity = await p.eval(() => document.querySelector('[data-testid="s6c-identity"]')?.innerText ?? "");
  assert.match(identity, /host 10\.0\.0\.7/, "the identity hc itself reported");
  assert.match(identity, /hc version 0\.1\.21/);
  assert.match(identity, /hc returns no fingerprint/, "and the note says identity is only that");
  await press(p, null, "s6c-confirm-identity");
  await p.until((name) => [...document.querySelectorAll('[data-testid="s6c-machine"]')]
    .some((item) => item.querySelector(".hv-s6c-name")?.textContent === name), "the fleet re-read from hc shows the machine", 8000, "10.0.0.7");
  const drawn = await row(p, "10.0.0.7");
  assert.equal(drawn.state, "connected", "the state word is hc's own");
  assert.match(drawn.text, /ssh can@10\.0\.0\.7:2222/);
  assert.match(drawn.text, /hc 0\.1\.21/);
  assert.match(drawn.text, /Temporary/);

  // machine.connect: the answer's line and identity are drawn from hc's answer.
  await rowButton(p, "10.0.0.7", "Connect now");
  await p.until(() => !!document.querySelector('[data-testid="s6c-connect-info"]'), "connect answer", 8000);
  const connectInfo = await p.eval(() => document.querySelector('[data-testid="s6c-connect-info"]')?.innerText ?? "");
  assert.match(connectInfo, /Connected/, "hc's own state word for the dial");
  assert.match(connectInfo, /hc returns no fingerprint/);
  assert.equal(writeCalls(hc).at(-1).method, "machine.connect");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "10.0.0.7" });

  // Rename: only this core's name changes.
  await rowButton(p, "10.0.0.7", "Rename");
  await p.until(() => !!document.querySelector("dialog[open]"), "rename dialog");
  await set(p, "New name", "vault");
  await press(p, "Rename machine");
  await settled(async () => writeCalls(hc).at(-1)?.method === "machine.rename" && await showsMachine(p, "vault"), "renamed in the re-read fleet");
  assert.equal(writeCalls(hc).at(-1).method, "machine.rename");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "10.0.0.7", new_name: "vault" });

  // Remove: the dialog is the second ask, naming what goes.
  await rowButton(p, "vault", "Remove");
  await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Remove vault"), "remove asks again", 4000);
  assert.match(await p.eval(() => document.querySelector("dialog[open]")?.innerText ?? ""), /terminals keep running there/,
    "the ask says what hc's schema says: its terminals keep running there");
  await press(p, null, "s6c-remove-confirm");
  // A fleet that is briefly empty mid-re-read is not "gone": the row is gone once hc's rm is on record.
  await settled(async () => writeCalls(hc).at(-1)?.method === "machine.rm" && !(await showsMachine(p, "vault")), "gone after hc confirms");
  assert.equal(writeCalls(hc).at(-1).method, "machine.rm");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "vault" });
  assert.equal(writeCalls(hc).filter(({ method }) => method === "machine.exec").length, 0, "no exec path exists in this UI");
  // Exercise the new table's own controls as well as the retained detailed fleet dialog above.
  await p.until(() => !!document.querySelector('dialog[open] [data-testid="s6c-machine"]'), "fleet dialog reopens", 8000);
  await p.textClick("Close", 'dialog[open] button');
  await p.click('[data-testid="x4-detail-back"]');
  await p.until(() => !!document.querySelector('tr[data-kind="fleet"]'), "fleet table restored", 8000);
  // Firefox 152: fleet row old is Offline with Connect now; the add entry is below the table.
  await p.textClick("Add SSH machine", '[data-testid="s6-fleet-add"] button');
  await set(p, "Target", "table@10.0.0.8:2222");
  await press(p, "Add machine");
  await p.until(() => !!document.querySelector('[data-testid="s6c-identity"]'), "table add identity", 8000);
  assert.deepEqual(writeCalls(hc).at(-1).params, { target: "table@10.0.0.8:2222" });
  await press(p, null, "s6c-confirm-identity");
  const tableHas = (name) => p.eval((name) => [...document.querySelectorAll('tr[data-kind="fleet"]')]
    .some((r) => r.querySelector('h2')?.textContent === name), name);
  await settled(() => tableHas("10.0.0.8"), "table add drawn");
  const tableMenu = async (name, action) => {
    await p.eval((name) => {
      const row = [...document.querySelectorAll('tr[data-kind="fleet"]')].find((r) => r.querySelector('h2')?.textContent === name);
      const button = row?.querySelector('[data-testid="s6-row-menu"]');
      if (!button) throw new Error(`No menu for ${name}`);
      button.click();
    }, name);
    await p.textClick(action, '[role="menuitem"]');
  };
  await tableMenu("10.0.0.8", "Connect now");
  await settled(() => writeCalls(hc).at(-1)?.method === "machine.connect", "table dial sent");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "10.0.0.8" });
  await tableMenu("10.0.0.8", "Rename");
  await set(p, "New name", "table-vault");
  await press(p, "Rename machine");
  await renameDialogGone(p, "the rename dialog closed");
  await settled(async () => writeCalls(hc).at(-1)?.method === "machine.rename" && await tableHas("table-vault"), "table rename");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "10.0.0.8", new_name: "table-vault" });
  await tableMenu("table-vault", "Remove");
  await p.until(() => document.querySelector('dialog[open]')?.textContent.includes('Remove table-vault'), "table remove confirmation", 4000);
  await press(p, null, "s6c-remove-confirm");
  await settled(async () => writeCalls(hc).at(-1)?.method === "machine.rm" && !(await tableHas("table-vault")), "table removal");
  assert.deepEqual(writeCalls(hc).at(-1).params, { machine: "table-vault" });
  await p.close();
  bridge.close();

  // --- read scope: the writes are not offered, and none reach the core ---
  const readHc = new FakeHcBackend();
  readHc.seed(fakeHcMachine({ name: "vps", target: "vps.example" }));
  const readBridge = createBridge({ core: new HerdviewCore({ backends: [readHc] }), dist, vendor, scope: "read", token: null, loopback: true });
  readBridge.server.listen(0, "127.0.0.1");
  await once(readBridge.server, "listening");
  const read = await browser.page(`http://127.0.0.1:${readBridge.server.address().port}/`, { width: 1280, height: 860 });
  await openMachines(read);
  await read.until((name) => [...document.querySelectorAll('[data-testid="s6c-machine"]')]
    .some((item) => item.querySelector(".hv-s6c-name")?.textContent === name), "the read connection lists hc's fleet", 8000, "vps");
  const addDisabled = await read.eval(() => [...document.querySelectorAll('dialog[open] button')]
    .find((b) => b.textContent.includes("Add SSH machine"))?.disabled);
  assert.equal(addDisabled, true, "read scope offers no add");
  const rowWrites = await read.eval(() => [...document.querySelectorAll('[data-testid="s6c-machine"] button')]
    .map((b) => ({ label: b.textContent.trim(), disabled: b.disabled })));
  for (const button of rowWrites) assert.equal(button.disabled, true, `${button.label} is read-only`);
  await rowButton(read, "vps", "Rename").catch(() => {}); // a forced click must still do nothing
  assert.equal(writeCalls(readHc).length, 0, "read scope sent zero machine writes");
  assert.ok(readHc.rpcCalls.some(({ method }) => method === "machine.list"), "the read itself still answers");
  assert.match(await read.eval(() => document.querySelector("dialog[open]").innerText),
    /read only|Machine changes stay unavailable/, "the section says why the writes are unavailable");
  await read.textClick("Close", 'dialog[open] button');
  await read.click('[data-testid="x4-detail-back"]');
  await read.until(() => !!document.querySelector('tr[data-kind="fleet"]'), "read fleet table", 8000);
  await read.click('tr[data-kind="fleet"] [data-testid="s6-row-menu"]');
  // Firefox 152: the menu remains accessible in read scope, but all three writes are aria-disabled.
  const readTable = await read.eval(() => ({
    menu: [...document.querySelectorAll('[role="menuitem"]')].map((b) => ({ label: b.innerText.trim(), disabled: b.getAttribute('aria-disabled') })),
    add: document.querySelector('[data-testid="s6-fleet-add"] button')?.disabled,
  }));
  assert.equal(readTable.add, true, "table add is disabled in read scope");
  for (const label of ["Connect now", "Rename", "Remove"]) {
    assert.equal(readTable.menu.find((item) => item.label === label)?.disabled, "true", `table ${label} is disabled`);
  }
  await read.eval(() => [...document.querySelectorAll('[role="menuitem"]')].find((b) => b.innerText.trim() === "Rename")?.click());
  assert.equal(writeCalls(readHc).length, 0, "read scope sends no writes from table actions either");
  await read.close();
  readBridge.close();
  // --- 390 × 740: the same fleet dialog on a phone (a sheet, still opaque, still the fleet) ---
  const phoneHc = new FakeHcBackend();
  phoneHc.seed(fakeHcMachine({ name: "vps", target: "vps.example", state: "connected" }));
  const phoneBridge = createBridge({ core: new HerdviewCore({ backends: [phoneHc] }), dist, vendor, scope: "read", token: null, loopback: true });
  phoneBridge.server.listen(0, "127.0.0.1");
  await once(phoneBridge.server, "listening");
  const phone = await browser.page(`http://127.0.0.1:${phoneBridge.server.address().port}/`, { width: 390, height: 740 });
  // Compact frames hide the header's palette button, so the chord §2.7 gives Machines is the way in.
  await phone.until(() => !!document.querySelector("main"), "phone app", 12_000);
  await phone.eval(() => globalThis.dispatchEvent(new KeyboardEvent("keydown", { key: "3", metaKey: true, bubbles: true })));
  await phone.until(() => !!document.querySelector('section[aria-label="Machines"]'), "phone machines view", 8000);
  // Firefox 152: phone kit Rows expose Local host's Open details action, which leads to the fleet dialog.
  await phone.until(() => document.querySelectorAll('.hv-s6-rows .hv-row').length >= 2, "phone machine rows", 8000);
  await phone.click('.hv-s6-rows .hv-row:first-child [data-testid="s6-row-detail"]');
  await phone.until(() => !!document.querySelector('[data-testid="s6c-machines"]'), "the phone fleet entry", 6000);
  await phone.eval(() => document.querySelector('[data-testid="s6c-machines"] button')?.click());
  await phone.until(() => !!document.querySelector('dialog[open] [data-testid="s6c-machine"]'), "the phone fleet dialog", 6000);
  await phone.until((name) => [...document.querySelectorAll('[data-testid="s6c-machine"]')]
    .some((item) => item.querySelector(".hv-s6c-name")?.textContent === name), "the phone fleet lists hc's machines", 8000, "vps");
  const phoneBox = await dialogBox(phone);
  assert.ok(phoneBox.width >= 340 && phoneBox.width <= 390, `the phone sheet stays inside the frame, got ${phoneBox.width}`);
  assert.equal(/rgba\(.*0\.\d+\)$/.test(phoneBox.surface), false, `the phone sheet is opaque too, got ${phoneBox.surface}`);
  const phoneRow = await phone.eval(() => {
    const item = [...document.querySelectorAll('[data-testid="s6c-machine"]')][0];
    return { text: item.innerText.replace(/\s+/g, " "), state: item.dataset.state, disabled: [...item.querySelectorAll("button")].every((b) => b.disabled) };
  });
  assert.match(phoneRow.text, /Connected/, "the state is a word, not only a colour");
  assert.equal(phoneRow.disabled, true, "a read connection offers no machine write on a phone either");
  assert.equal(await phone.eval(() => document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth + 1), true,
    "the phone sheet does not make the frame scroll sideways");
  assert.deepEqual(phone.err(), []);
  await phone.close();
  phoneBridge.close();
  console.log(`Firefox ${browser.ver}: S6c table and detail add with identity confirm, connect, rename and remove; E10 fields and no-fingerprint note; read scope disables table and detail writes; a phone shows the fleet in an opaque sheet`);
} finally {
  await browser?.close();
}
