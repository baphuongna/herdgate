/*
 * learn-orca-paseo-4 ticket 06 — the update offer's pure rules: only a strictly newer latest offers (never the
 * same version, never a downgrade, never when nothing is installed), "Not now" hides that version and only
 * that version, a new latest offers again after 24 h, and the stored memory survives bad shapes as empty.
 */
import {
  EMPTY_MEMORY, UPDATE_OFFER_DAY_MS, dismiss, memoryKey, parseMemory, remember, shouldOffer, type UpdateMemory,
} from "../src/ui/machines/update-offer.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const DAY = UPDATE_OFFER_DAY_MS;
const NOW = 10 * DAY;
const fresh = (over: Partial<UpdateMemory> = {}): UpdateMemory => ({ ...EMPTY_MEMORY, ...over });

test("the three conditions: newer latest, not dismissed, a day since the last offer", () => {
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: fresh(), now: NOW }), true);
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: fresh({ at: NOW - DAY + 1 }), now: NOW }), false, "within the day");
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: fresh({ at: NOW - DAY }), now: NOW }), true, "exactly a day");
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: fresh({ dismissed: ["2.1.351"] }), now: NOW }), false, "dismissed");
  assert.equal(shouldOffer({ installed: "2.1.348", latest: null, memory: fresh(), now: NOW }), false, "no registry answer");
});

test("the same version is not an offer; a downgrade is not an offer; no installed is not an offer", () => {
  assert.equal(shouldOffer({ installed: "1.10.0", latest: "1.10.0", memory: fresh(), now: NOW }), false);
  assert.equal(shouldOffer({ installed: "0.178.0", latest: "0.177.9", memory: fresh(), now: NOW }), false, "registry behind the machine");
  assert.equal(shouldOffer({ installed: null, latest: "1.10.0", memory: fresh(), now: NOW }), false, "not installed");
  assert.equal(shouldOffer({ installed: "1.0.0-beta.10", latest: "1.0.0-beta.2", memory: fresh(), now: NOW }), false);
  assert.equal(shouldOffer({ installed: "1.0.0", latest: "1.0.0+build.1", memory: fresh(), now: NOW }), false, "build metadata is not an update");
});

test("dismissed for that version only", () => {
  let memory = fresh();
  memory = dismiss(memory, "2.1.351");
  assert.deepEqual(memory.dismissed, ["2.1.351"]);
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory, now: NOW + DAY }), false, "the dismissed version stays hidden, even later");
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.360", memory, now: NOW + DAY }), true, "a newer version still offers");
  assert.deepEqual(dismiss(memory, "2.1.351"), memory, "dismissing twice keeps one entry");
});

test("a new latest offers again after 24 h; remember stamps the day and keeps dismissed", () => {
  const dismissed = dismiss(fresh(), "2.1.351");
  const remembered = remember(dismissed, "2.1.351", NOW);
  assert.equal(remembered.at, NOW);
  assert.equal(remembered.latest, "2.1.351");
  assert.deepEqual(remembered.dismissed, ["2.1.351"]);
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: remembered, now: NOW + 60_000 }), false, "the same version does not offer again today");
  const nextDay = nowPlus(NOW, DAY);
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.360", memory: remembered, now: nextDay }), true, "a newer latest after the day offers");
  assert.equal(shouldOffer({ installed: "2.1.348", latest: "2.1.351", memory: remembered, now: nextDay }), false, "the dismissed one still does not");
});

function nowPlus(at: number, by: number): number {
  return at + by;
}

test("parseMemory: wrong shapes become the empty memory; good shapes keep their fields", () => {
  assert.deepEqual(parseMemory(undefined), EMPTY_MEMORY);
  assert.deepEqual(parseMemory(null), EMPTY_MEMORY);
  assert.deepEqual(parseMemory("nope"), EMPTY_MEMORY);
  assert.deepEqual(parseMemory([]), EMPTY_MEMORY);
  assert.deepEqual(parseMemory({ at: "x", latest: 7, dismissed: "no" }), { at: 0, latest: null, dismissed: [] });
  assert.deepEqual(parseMemory({ at: 5, latest: "2.1.351", dismissed: ["2.1.351", 3, "2.1.351", ""] }), { at: 5, latest: "2.1.351", dismissed: ["2.1.351"] });
  assert.deepEqual(parseMemory({ latest: "1.0.0" }), { at: 0, latest: "1.0.0", dismissed: [] });
});

test("memoryKey names the host and the agent", () => {
  assert.equal(memoryKey("local", "claude"), "s9.update.local.claude");
  assert.equal(memoryKey("cloud:g:d", "pi"), "s9.update.cloud:g:d.pi");
});
