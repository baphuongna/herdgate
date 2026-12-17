// learn-orca-paseo-3 ticket 03: the server's verdict as the page reads it (`lib/client/notifier.ts` `parseAttentionNotify`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAttentionNotify } from "../src/lib/client/notifier.ts";

const verdict = { hostId: "local", paneKey: "tui:w1:p1", reason: "waiting", words: "waiting", at: 1, entry: "a:42", title: "Deploy", body: "Deploy needs your approval.", shouldNotify: true };

test("the message is read when it is the shape; the fields the page shows are bounded", () => {
  assert.deepEqual(parseAttentionNotify(verdict), { paneKey: "tui:w1:p1", reason: "waiting", entry: "a:42", title: "Deploy", body: "Deploy needs your approval.", shouldNotify: true });
  const long = parseAttentionNotify({ ...verdict, title: "t".repeat(500), body: "b".repeat(1_000), entry: "e".repeat(300) });
  assert.equal(long?.title.length, 200);
  assert.equal(long?.body.length, 300);
  assert.equal(long?.entry, "e".repeat(200));
});

test("anything else is nothing: no pane, an unknown reason, a non-object, a message with `shouldNotify` not true", () => {
  assert.equal(parseAttentionNotify(null), null);
  assert.equal(parseAttentionNotify("waiting"), null);
  assert.equal(parseAttentionNotify({ ...verdict, paneKey: "" }), null);
  assert.equal(parseAttentionNotify({ ...verdict, reason: "ended" }), null);
  assert.equal(parseAttentionNotify({ ...verdict, shouldNotify: "yes" })?.shouldNotify, false);
  assert.equal(parseAttentionNotify({ paneKey: "tui:w1:p1", reason: "finished" })?.body, "", "missing words are empty, never undefined");
});
