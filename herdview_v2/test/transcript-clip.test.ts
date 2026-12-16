import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { it } from "node:test";
import { clip } from "../src/lib/protocol/transcript-parse.ts";

it("keeps short text whole and rejects blank text", () => {
  deepStrictEqual(clip("short note"), { text: "short note", truncated: false });
  equal(clip(" \r\n "), null);
  deepStrictEqual(clip("one\r\ntwo"), { text: "one\ntwo", truncated: false });
  const exact = "q".repeat(4_000);
  deepStrictEqual(clip(exact), { text: exact, truncated: false });
});

it("uses a line break within the final tenth of the budget", () => {
  const near = "row\n".repeat(1_100);
  const cut = clip(near);
  equal(cut?.text.length, 3_999);
  ok(cut?.text.endsWith("row"));
  const edge = "a".repeat(3_600) + "\n" + "b".repeat(400);
  equal(clip(edge)?.text.length, 3_600);
  const earlier = "a".repeat(3_599) + "\n" + "b".repeat(1_500);
  equal(clip(earlier)?.text.length, 4_000);
});

it("moves before a token of at most one kibibyte that starts before the cut", () => {
  const prefix = "a ".repeat(1_900);
  equal(clip(prefix + "x".repeat(300) + " tail")?.text, prefix);
  equal(clip(prefix + "x".repeat(1_024))?.text, prefix);
  const longer = clip(prefix + "x".repeat(1_025));
  equal(longer?.text.length, 4_000);
  ok(longer?.truncated);
  const past = clip("a ".repeat(2_000) + "x".repeat(10));
  equal(past?.text.length, 4_000);
});

it("leaving the cut unchanged leaves the clipped text unchanged", () => {
  for (const sample of [
    "row\n".repeat(1_001),
    "x".repeat(1_024).repeat(5),
    "a ".repeat(1_900) + "y".repeat(250),
    "q".repeat(5_000) + "\nrest",
  ]) {
    const once = clip(sample);
    ok(once?.truncated);
    const twice = clip(once.text);
    equal(twice?.text, once.text);
    equal(twice?.truncated, false);
  }
});
