// learn-12: the pairing form as a plain model (ticket 12, Paseo's form law `paseo/docs/forms.md:31-58`). No React:
// every assertion here is one of the lifecycle rules the ticket's audit found violated in the dialog.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PRESET, applyPair, applyRooms, begin, canBegin, close, openPairingForm, pickRoom, remember, roomOptions,
  setGate, setName, setOwnerToken, setPreset, setScope, start, stop, retry,
} from "../src/lib/client/pairing-model.ts";
import type { GateRoom } from "../src/lib/client/cloudProtocol.ts";

const HOSTS: GateRoom[] = [
  { roomId: "room-a", name: "Alpha host", online: true, scope: null },
  { roomId: "room-b", name: "Beta host", online: false, scope: null },
];

test("an open starts on the declared preset, not on whatever the last open used", () => {
  assert.equal(DEFAULT_PRESET, "gate");
  assert.equal(openPairingForm().getState().preset, "gate", "the Gate tab is the declared default");
  // The dialog used to keep `preset` in `useState("gate")` in a component mounted for the app's life
  // (ConnectionDialog.tsx:55) and only re-read the bridge URL on open (:62-64), so a reopen landed on Bridge.
  const form = openPairingForm();
  setPreset(form, "bridge");
  assert.equal(form.getState().preset, "bridge", "a pick still switches the tab");
  close(form);
  assert.equal(form.closed, true);
  assert.equal(openPairingForm().getState().preset, DEFAULT_PRESET, "the next open is a new form");
});

test("close ends the form: nothing typed or picked survives into the next open", () => {
  const form = openPairingForm({ preset: "bridge", bridgeUrl: "ws://127.0.0.1:7474/ws" });
  setGate(form, "gate.example.com");
  setOwnerToken(form, "owner-token-1");
  setName(form, "Laptop");
  remember(form, true);
  applyRooms(form, HOSTS);
  pickRoom(form, "room-a");
  assert.equal(form.getState().ownerToken, "owner-token-1");
  close(form);
  const next = openPairingForm();
  const state = next.getState();
  assert.equal(state.ownerToken, "", "the previous owner token is gone");
  assert.equal(state.gateUrl, "", "and so is the previous Gate address");
  assert.equal(state.deviceName, "Herdview browser", "and the previous device name");
  assert.equal(state.remember, false);
  assert.deepEqual(state.rooms, [], "and the host list of the previous socket");
  assert.equal(state.roomId, "", "and the picked host");
});

test("applyRooms after a pick keeps the picked host and the name it was picked under", () => {
  const form = openPairingForm();
  applyRooms(form, HOSTS);
  pickRoom(form, "room-a");
  assert.equal(form.getState().roomId, "room-a");
  assert.equal(form.getState().room?.name, "Alpha host");
  // A later list — a fresh hello, a room renamed or gone — must not blank the choice (`ConnectionPanes.tsx:72-74`
  // and `useConnectionPairing.ts:90-91` used to look the label up in the live list on every render).
  applyRooms(form, [{ roomId: "room-b", name: "Beta host", online: false }]);
  const state = form.getState();
  assert.equal(state.roomId, "room-a", "the pick is still the pick");
  assert.equal(state.room?.name, "Alpha host", "with the name captured at the pick");
  assert.deepEqual(roomOptions(state).map((entry) => entry.roomId), ["room-b", "room-a"], "and it is still drawn");
});

test("stop clears the pick and the host list; the typed code stays for a retry", () => {
  const form = openPairingForm();
  setGate(form, "gate.example.com");
  setOwnerToken(form, "owner-token-1");
  applyPair(form, { stage: "choose", rooms: [HOSTS[0]!] });
  assert.equal(form.getState().roomId, "room-a", "one host needs no choice");
  assert.equal(form.getState().stage, "approve");
  stop(form);
  const state = form.getState();
  assert.equal(state.roomId, "", "stop() used to leave roomId set (useConnectionPairing.ts:81,93)");
  assert.equal(state.room, null);
  assert.deepEqual(state.rooms, []);
  assert.equal(state.resolution, "idle");
  assert.equal(state.stage, "code");
});

test("start hands the socket the address and the token, and refuses an address that does not parse", () => {
  const form = openPairingForm();
  setGate(form, "not a gate");
  setOwnerToken(form, "owner-token-1");
  assert.equal(start(form), null, "no socket for an address that cannot be dialled");
  assert.match(String(form.getState().error), /Enter a Gate hostname|wss:\/\//);
  setGate(form, "gate.example.com");
  assert.equal(form.getState().error, null, "typing a new address drops the old refusal");
  const request = start(form);
  assert.equal(request?.endpoint, "wss://gate.example.com/v1/device/ws");
  assert.equal(request?.token, "owner-token-1");
  assert.equal(form.getState().resolution, "pending", "the host list is being waited on, as a value");
});

test("the flow's states are model values: pending, complete, then an error that drops the choice", () => {
  const form = openPairingForm();
  setGate(form, "gate.example.com");
  setOwnerToken(form, "owner-token-1");
  start(form);
  assert.equal(form.getState().resolution, "pending");
  applyPair(form, { stage: "choose", rooms: HOSTS });
  assert.equal(form.getState().resolution, "complete");
  assert.equal(form.getState().stage, "approve");
  assert.equal(form.getState().ownerToken, "", "the Gate spent the code: the field is cleared with it");
  assert.equal(canBegin(form.getState()), false, "two hosts and none picked: nothing to pair with");
  pickRoom(form, "room-a");
  assert.equal(canBegin(form.getState()), true);
  setScope(form, "act");
  pickRoom(form, "room-b");
  assert.equal(canBegin(form.getState()), false, "an offline host cannot be paired with act");
  applyPair(form, { stage: "error", message: "The Gate refused pairing." });
  const state = form.getState();
  assert.equal(state.stage, "code", "a failed pair is back at the code step");
  assert.equal(state.roomId, "", "and the choice made for a socket that is gone goes with it");
  assert.equal(state.room, null);
});

test("a code that was never spent is kept for Try again, and an error after it keeps it too", () => {
  const form = openPairingForm();
  setGate(form, "gate.example.com");
  setOwnerToken(form, "owner-token-1");
  start(form);
  applyPair(form, { stage: "error", message: "The pairing connection closed. Start again to pair a device." });
  assert.equal(form.getState().ownerToken, "owner-token-1", "`machines.pairErrorKeep`: the code is kept");
  const again = retry(form);
  assert.equal(again?.token, "owner-token-1", "and Try again sends it without retyping");
});

test("begin refuses a pick that is not the drawn one, and names the device the form falls back to", () => {
  const form = openPairingForm();
  applyPair(form, { stage: "choose", rooms: HOSTS });
  pickRoom(form, "room-a");
  assert.deepEqual(begin(form), { roomId: "room-a", name: "Herdview browser", scope: "read" });
  setName(form, "  Laptop  ");
  assert.equal(begin(form)?.name, "Laptop");
  applyPair(form, { stage: "choose", rooms: [HOSTS[1]!] });
  pickRoom(form, "room-a");
  assert.equal(begin(form), null, "the pick is not in the list the flow is offering");
});
