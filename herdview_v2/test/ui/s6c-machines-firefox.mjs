// Matrix row `s6c-machines` (ticket 06): herdr-core's own fleet on the Machines screen: add, connect, rename, remove
// with a second ask, over a real /ws to the real adapter whose fake hc keeps a machine list and records every call.
//   FIREFOX_BIN=... node test/ui/s6c-machines-firefox.mjs
// Includes the 2f471ce5 regression: the removal dialog must not close before its menu does (a rename closing must not
// clear the next ask, and the menu that opened it must be gone while it stays open).
import assert from "node:assert/strict";
import { firefox } from "./firefox.mjs";
import { FIREFOX, M, PHONE, clickText, count, delay, fakeHcApp, id, machine, shot, text, theme, waitFor, waitGone } from "./machines-harness.mjs";

const app = await fakeHcApp({ machines: [machine("rohan"), machine("tol", { state: "unreachable", why: "connection refused" })] });
const browser = await firefox();
const menu = (page, name) => page.eval((sel, who) => document.querySelector(`${sel}`.replace("X", who))?.click(), `[data-name="X"] ${id(M.fleetMenu)}`, name);
const pick = async (page, name, label) => {
  await menu(page, name);
  await waitFor(page, "[role=menu]");
  await clickText(page, "[role=menuitem]", label);
};
try {
  const page = await browser.page(`${app.origin}/machines`, FIREFOX, { firstRun: true });
  await waitFor(page, `${id(M.fleetRow)}[data-name=rohan]`);

  // 1. The fleet is hc's own list, drawn in hc's words; an unreachable machine says why.
  assert.equal(await count(page, id(M.fleetRow)), 2);
  assert.equal(await page.eval(() => document.querySelector('[data-name="tol"]').dataset.state), "unreachable");
  assert.equal(await count(page, id(M.fleetError)), 0);

  // 2. Add: empty submit says what is missing; then exactly {target, temporary} is sent, and the identity is shown
  //    with the standing no-fingerprint note before Confirm.
  await click(page, id(M.addMachine));
  await waitFor(page, id(M.dialog));
  await click(page, id(M.dialogSubmit));
  await waitFor(page, id(M.dialogError));
  assert.equal(app.calls("machine.add").length, 0, "nothing written for an empty form");
  await shot(page, "machines-add-1440-dark");
  const inputs = await page.eval(() => [...document.querySelectorAll('[data-testid="machines-dialog"] input')].map((el) => el.type));
  assert.ok(inputs.length >= 5, "four fields and the temporary checkbox");
  await page.eval(() => {
    const [, target] = document.querySelectorAll('[data-testid="machines-dialog"] input[type=text], [data-testid="machines-dialog"] input:not([type])');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(target, "can@10.0.0.9");
    target.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector('[data-testid="machines-dialog"] input[type=checkbox]').click();
  });
  await click(page, id(M.dialogSubmit));
  await waitFor(page, id(M.dialogIdentity));
  const identity = await text(page, id(M.dialogIdentity));
  assert.match(identity, /0\.1\.21/, "hc version shown");
  assert.match(identity, /hc returns no fingerprint/);
  assert.deepEqual(app.calls("machine.add").map((call) => call.params), [{ target: "can@10.0.0.9", temporary: true }]);
  await click(page, id(M.dialogConfirmIdentity));
  await waitGone(page, id(M.dialog));

  // 3. Connect now: {machine}; hc's answer is drawn.
  await pick(page, "rohan", /Connect now/);
  await waitFor(page, id(M.fleetAnswer));
  assert.deepEqual(app.calls("machine.connect").map((call) => call.params), [{ machine: "rohan" }]);

  // 4. Rename: {machine, new_name}; the row takes hc's new name.
  await pick(page, "rohan", /Rename/);
  await waitFor(page, `${id(M.dialog)}[data-mode=rename]`);
  await page.eval(() => {
    const input = document.querySelector('[data-testid="machines-dialog"] input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "rohan2");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(page, id(M.dialogSubmit));
  await waitGone(page, id(M.dialog));
  assert.deepEqual(app.calls("machine.rename").map((call) => call.params), [{ machine: "rohan", new_name: "rohan2" }]);
  await waitFor(page, `${id(M.fleetRow)}[data-name=rohan2]`);

  // 5. Regression 2f471ce5: rename opened and cancelled, then Remove picked at once. The menu that opened it is gone
  //    and the remove dialog is still open half a second later.
  await pick(page, "rohan2", /Rename/);
  await waitFor(page, `${id(M.dialog)}[data-mode=rename]`);
  await clickText(page, `${id(M.dialog)} button`, /Cancel/);
  await waitGone(page, id(M.dialog));
  await pick(page, "tol", /Remove/);
  await waitFor(page, `${id(M.dialog)}[data-mode=remove]`);
  await delay(600);
  assert.equal(await count(page, "[role=menu]"), 0, "the menu closed before the dialog took over");
  assert.equal(await count(page, `${id(M.dialog)}[data-mode=remove]`), 1, "the remove dialog stayed open");

  // 6. Removal asks again: the dialog names the machine and says its terminals keep running; nothing is sent until
  //    the confirm button.
  const ask = await text(page, id(M.dialogRemoveAsk));
  assert.match(ask, /tol/);
  assert.match(await text(page, id(M.dialog)), /keep running/i);
  assert.equal(app.calls("machine.rm").length, 0, "not sent before the second ask is confirmed");
  await shot(page, "machines-remove-1440-dark");
  await click(page, id(M.dialogRemoveConfirm));
  await waitGone(page, id(M.dialog));
  assert.deepEqual(app.calls("machine.rm").map((call) => call.params), [{ machine: "tol" }]);
  await waitGone(page, `${id(M.fleetRow)}[data-name=tol]`);

  // 7. Shots of the fleet board: 1440 and 390, dark and light. (A refused write is checked in the second app below.)
  for (const mode of ["dark", "light"]) { await theme(page, mode); await shot(page, `machines-fleet-1440-${mode}`); }
  const phone = await browser.page(`${app.origin}/machines`, PHONE);
  await waitFor(phone, id(M.fleetRow));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  for (const mode of ["dark", "light"]) { await theme(phone, mode); await delay(150); await shot(phone, `machines-fleet-390-${mode}`); }
  // 8. A refused write says why in hc's own words and keeps the dialog open.
  app.fail["machine.rm"] = "hc refuses";
  await theme(page, "dark");
  await pick(page, "rohan2", /Remove/);
  await waitFor(page, `${id(M.dialog)}[data-mode=remove]`);
  await click(page, id(M.dialogRemoveConfirm));
  await waitFor(page, id(M.dialogError));
  assert.match(await text(page, id(M.dialogError)), /backend failed/, "the adapter's own refusal, shown not swallowed");
  assert.equal(await count(page, `${id(M.dialog)}[data-mode=remove]`), 1, "the dialog stays open after a refusal");
  console.log("s6c-machines ok");
} finally {
  await browser.close();
  await app.close();
}

function click(page, selector) { return page.eval((s) => document.querySelector(s).click(), selector); }
