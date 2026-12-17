// learn-orca-paseo-3 ticket 03: a deep link may name a transcript entry (`&entry=<id>`), for a push or a clicked note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDeepLink } from "../src/lib/client/back-layers.ts";

test("`entry` rides along on both pane links, and a link without a host is the pane-only form", () => {
  assert.deepEqual(parseDeepLink("#host=0123456789ab&pane=tui%3Aw1%3Ap1&entry=a%3A36926"), { kind: "host-pane", host: "0123456789ab", target: "tui:w1:p1", entry: "a:36926" });
  assert.deepEqual(parseDeepLink("#pane=tui%3Aw1%3Ap1&entry=a%3A36926"), { kind: "pane", target: "tui:w1:p1", entry: "a:36926" }, "the push's own link names the pane and the entry, not the host");
  assert.deepEqual(parseDeepLink("#host=0123456789ab&pane=tui%3Aw1%3Ap1"), { kind: "host-pane", host: "0123456789ab", target: "tui:w1:p1" }, "no entry: the link is as before");
});

test("an empty or over-long entry, or a host that is no fingerprint with a pane and an entry, is not a link", () => {
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&entry="), null);
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&entry=" + "e".repeat(257)), null);
  assert.equal(parseDeepLink("#host=local&pane=tui%3Aw1%3Ap1&entry=a%3A1"), null, "the host form still wants a fingerprint");
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&entry=a%3A1&extra=x"), null, "no other field is accepted");
});
