/*
 * Settings round 4 (§13.5): export/import validation, quiet hours and the ordered-list helper.
 * Pure functions only — no DOM, no store.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CACHE_PREF_KEYS, IMPORT_MAX_BYTES, PREFS_EXPORT, buildPrefsExport, collectPrefs, countCachedPrefs,
  hasCachedValue, importablePref, isQuietNow, moveItem, parseClock, parsePrefsImport, permissionWord,
} from "../src/lib/client/settings-data.ts";

const at = (hh: number, mm: number) => new Date(2026, 11, 3, hh, mm, 0);

test("importablePref keeps strings, booleans, finite numbers and string lists only", () => {
  assert.equal(importablePref("dark"), "dark");
  assert.equal(importablePref(false), false);
  assert.equal(importablePref(12.5), 12.5);
  assert.deepEqual(importablePref(["a", "b"]), ["a", "b"]);
  assert.equal(importablePref(Number.NaN), null);
  assert.equal(importablePref(Infinity), null);
  assert.equal(importablePref(null), null);
  assert.equal(importablePref({ a: 1 }), null);
  assert.equal(importablePref(["a", 1]), null);
});

test("collectPrefs skips missing and malformed entries", () => {
  const prefs = collectPrefs([["s8.theme", "\"dark\""], ["s2.lineHeight", "1.2"], ["bad", "{nope"], ["gone", null], ["obj", "{}"]]);
  assert.deepEqual(prefs, { "s8.theme": "dark", "s2.lineHeight": 1.2 });
});

test("an export round-trips through import", () => {
  const text = buildPrefsExport({ "s8.theme": "light", "s7.quickReplies": ["yes"] }, new Date("2026-12-03T00:00:00Z"));
  const doc = JSON.parse(text) as { format: string; exportedAt: string };
  assert.equal(doc.format, PREFS_EXPORT);
  assert.equal(doc.exportedAt, "2026-12-03T00:00:00.000Z");
  const result = parsePrefsImport(text);
  assert.deepEqual(result, { ok: true, prefs: { "s8.theme": "light", "s7.quickReplies": ["yes"] }, skipped: [] });
});

test("import rejects broken JSON, a foreign format and oversize files with a reason", () => {
  const json = parsePrefsImport("{oops");
  assert.equal(json.ok, false);
  assert.equal(!json.ok && json.problem, "json");
  assert.ok(!json.ok && typeof json.detail === "string" && json.detail.length > 0, "the parser's message is kept");
  assert.deepEqual(parsePrefsImport(JSON.stringify({ format: "other/1", prefs: {} })), { ok: false, problem: "format" });
  assert.deepEqual(parsePrefsImport(JSON.stringify({ format: PREFS_EXPORT, prefs: [] })), { ok: false, problem: "format" });
  assert.deepEqual(parsePrefsImport("[]"), { ok: false, problem: "format" });
  assert.deepEqual(parsePrefsImport(" ".repeat(IMPORT_MAX_BYTES + 1)), { ok: false, problem: "size" });
});

test("import writes only pref namespaces and reports the rest as skipped", () => {
  const text = JSON.stringify({
    format: PREFS_EXPORT,
    prefs: { "s9.notify.os": true, "cloud.token": "secret", "s8.uiScale": "NaN-ish", "s2.fontSize": Number.MAX_VALUE, "S8.theme": "x", "s3.bindings": { x: 1 } },
  });
  const result = parsePrefsImport(text);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.prefs, { "s9.notify.os": true, "s8.uiScale": "NaN-ish", "s2.fontSize": Number.MAX_VALUE });
  assert.deepEqual(result.skipped.sort(), ["S8.theme", "cloud.token", "s3.bindings"]);
});

test("import with nothing usable is an error that names the skipped keys", () => {
  const result = parsePrefsImport(JSON.stringify({ format: PREFS_EXPORT, prefs: { "cloud.token": "x" } }));
  assert.deepEqual(result, { ok: false, problem: "empty", detail: "cloud.token" });
});

test("parseClock reads 24 h HH:MM and rejects anything else", () => {
  assert.equal(parseClock("00:00"), 0);
  assert.equal(parseClock("7:05"), 425);
  assert.equal(parseClock("23:59"), 1439);
  assert.equal(parseClock("24:00"), null);
  assert.equal(parseClock("12:60"), null);
  assert.equal(parseClock("noon"), null);
  assert.equal(parseClock(""), null);
});

test("isQuietNow: a same-day window includes its start and excludes its end", () => {
  assert.equal(isQuietNow("13:00", "14:00", at(12, 59)), false);
  assert.equal(isQuietNow("13:00", "14:00", at(13, 0)), true);
  assert.equal(isQuietNow("13:00", "14:00", at(13, 59)), true);
  assert.equal(isQuietNow("13:00", "14:00", at(14, 0)), false);
});

test("isQuietNow: a window may cross midnight", () => {
  assert.equal(isQuietNow("22:00", "07:00", at(21, 59)), false);
  assert.equal(isQuietNow("22:00", "07:00", at(22, 0)), true);
  assert.equal(isQuietNow("22:00", "07:00", at(0, 30)), true);
  assert.equal(isQuietNow("22:00", "07:00", at(6, 59)), true);
  assert.equal(isQuietNow("22:00", "07:00", at(7, 0)), false);
  assert.equal(isQuietNow("22:00", "07:00", at(12, 0)), false);
});

test("isQuietNow: equal or invalid bounds never mean always quiet", () => {
  assert.equal(isQuietNow("08:00", "08:00", at(8, 0)), false);
  assert.equal(isQuietNow("bad", "07:00", at(3, 0)), false);
  assert.equal(isQuietNow("22:00", "", at(23, 0)), false);
});

test("moveItem moves within bounds and leaves the input untouched", () => {
  const list = ["a", "b", "c"];
  assert.deepEqual(moveItem(list, 0, 1), ["b", "a", "c"]);
  assert.deepEqual(moveItem(list, 2, -2), ["c", "a", "b"]);
  assert.deepEqual(moveItem(list, 0, -1), ["a", "b", "c"]);
  assert.deepEqual(moveItem(list, 2, 1), ["a", "b", "c"]);
  assert.deepEqual(moveItem(list, 5, -1), ["a", "b", "c"]);
  assert.deepEqual(list, ["a", "b", "c"], "no mutation");
});

test("permissionWord maps the Notification API to one word", () => {
  assert.equal(permissionWord({}), "unsupported");
  assert.equal(permissionWord({ Notification: { permission: "granted" } }), "granted");
  assert.equal(permissionWord({ Notification: { permission: "denied" } }), "denied");
  assert.equal(permissionWord({ Notification: { permission: "default" } }), "default");
  assert.equal(permissionWord({ Notification: { permission: "weird" } }), "unsupported");
});

test("hasCachedValue and countCachedPrefs count non-empty lists and the D14 Insights fleet cache string", () => {
  assert.equal(hasCachedValue(null), false);
  assert.equal(hasCachedValue("[]"), false);
  assert.equal(hasCachedValue('""'), false);
  assert.equal(hasCachedValue("{bad"), false);
  assert.equal(hasCachedValue('["host-a"]'), true);
  assert.equal(hasCachedValue(JSON.stringify(JSON.stringify({ v: 1, at: 1 }))), true);

  const store = new Map<string, string>([
    ["s6.cachedHosts", "[]"],
    ["s6.recentHosts", '["local"]'],
    ["insights.fleetCache", JSON.stringify('{"v":1,"at":1,"counts":{},"rows":[]}')],
  ]);
  assert.ok(CACHE_PREF_KEYS.includes("insights.fleetCache"));
  assert.equal(countCachedPrefs((key) => store.get(key) ?? null), 2, "counts non-empty list and fleet cache string, skips empty []");
  store.delete("s6.recentHosts");
  assert.equal(countCachedPrefs((key) => store.get(key) ?? null), 1, "counts the D14 fleet cache alone");
  store.delete("insights.fleetCache");
  assert.equal(countCachedPrefs((key) => store.get(key) ?? null), 0);
});
