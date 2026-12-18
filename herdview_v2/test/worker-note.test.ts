// learn-orca-paseo-3 ticket 02 target 7: a note the page hands to the service worker carries the push's own data.
import { test } from "node:test";
import { noteTarget, workerNote } from "../src/lib/client/worker-note.ts";
import assert from "node:assert/strict";

test("the options the worker shows: bounded body, the push's icon and tag, data a click routes by", () => {
  const note = workerNote({ title: "Needs you", body: "x".repeat(400), tag: "local:tui:w1:p1", host: "local", pane: "tui:w1:p1" });
  assert.equal(note.body?.length, 300);
  assert.equal(note.tag, "local:tui:w1:p1");
  assert.equal(note.renotify, true);
  assert.deepEqual(note.data, { url: "/#pane=tui%3Aw1%3Ap1", host: "local", pane: "tui:w1:p1", entry: "" }, "the local host is not a fingerprint: the pane-only link");
  assert.equal(note.icon, "/icon-192.png");
});

test("without a pane the click opens the app's root and the note never re-notifies", () => {
  const note = workerNote({ title: "Disconnected", body: "gone", tag: "disconnected" });
  assert.deepEqual(note.data, { url: "/", host: "", pane: "", entry: "" });
  assert.equal(note.renotify, false);
  assert.equal(noteTarget({ title: "", body: "", tag: "", host: "local" }), "/", "a host without a pane is not a target");
});

test("a host or pane with reserved characters is encoded, not concatenated raw", () => {
  assert.equal(noteTarget({ title: "", body: "", tag: "", host: "a&b", pane: "tui:x y/z" }), "/#pane=tui%3Ax%20y%2Fz", "a host that is not a fingerprint is left out of the link");
  const target = noteTarget({ title: "", body: "", tag: "", host: "0123456789ab", pane: "tui:x y/z", entry: "a:12" });
  assert.equal(target, "/#host=0123456789ab&pane=tui%3Ax%20y%2Fz&entry=a%3A12", "a fingerprint names the host; the entry rides along (ticket 03)");
});
