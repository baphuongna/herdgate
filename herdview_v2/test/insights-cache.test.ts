/*
 * D14: the Insights fleet cache — only what the screen draws, bounded, and kept or read under the notes switch.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fleetCacheBody, fleetCacheMayRead, fleetCacheMayWrite, MAX_CACHE_CHARS, MAX_CACHED_ROWS, MAX_CACHED_TEXT, parseFleetCache,
  serializeFleetCache, toCachedFleet,
} from "../src/lib/client/insights-cache.ts";
import type { FleetCounts, FleetRow } from "../src/lib/client/insights-map.ts";

const counts: FleetCounts = { panes: 2, working: 1, waiting: 1, done: 0, idle: 0, unknown: 0, machines: 0 };
const fleet: FleetRow[] = [
  { id: "0:w1:p1", name: "First pane", task: "secret build output", status: "waiting", ask: "Allow rm -rf?", model: "pi" },
  { id: "0:w1:p2", name: "Second pane", task: "In alpha", status: "running", started: 5 },
];

test("only names, lanes and chips are kept: no task line, no ask, no key, no start", () => {
  const cache = toCachedFleet(counts, fleet, 1000);
  assert.deepEqual(cache, { v: 1, at: 1000, counts, rows: [{ name: "First pane", status: "waiting", model: "pi" }, { name: "Second pane", status: "running" }] });
  const text = serializeFleetCache(cache);
  assert.ok(text);
  for (const leak of ["secret build output", "rm -rf", "0:w1:p1", "In alpha"]) assert.ok(!text.includes(leak), leak);
});

test("bounded: rows, text and the whole JSON", () => {
  const long = "x".repeat(500);
  const rows = Array.from({ length: 300 }, (_, n): FleetRow => ({ id: `${n}`, name: long, task: "", status: "stopped", model: long }));
  const cache = toCachedFleet(counts, rows, 1);
  assert.equal(cache.rows.length, MAX_CACHED_ROWS);
  assert.equal(cache.rows[0]!.name.length, MAX_CACHED_TEXT);
  const text = serializeFleetCache(cache);
  assert.ok(text !== null && text.length <= MAX_CACHE_CHARS, "the largest cache still fits");
  assert.equal(serializeFleetCache({ ...cache, rows: Array.from({ length: 2000 }, () => ({ name: long, status: "done" as const })) }), null, "past the bound nothing is written");
});

test("parse round-trips and refuses what is malformed, oversized or from the future", () => {
  const cache = toCachedFleet(counts, fleet, 1000);
  assert.deepEqual(parseFleetCache(serializeFleetCache(cache), 2000), cache);
  assert.equal(parseFleetCache(null), null);
  assert.equal(parseFleetCache(""), null);
  assert.equal(parseFleetCache("{oops"), null);
  assert.equal(parseFleetCache(JSON.stringify({ ...cache, v: 2 })), null);
  assert.equal(parseFleetCache(JSON.stringify({ ...cache, counts: { ...counts, panes: -1 } })), null);
  assert.equal(parseFleetCache(JSON.stringify(cache), 0 - 120_000), null, "a stamp ahead of the clock");
  assert.equal(parseFleetCache("x".repeat(MAX_CACHE_CHARS + 1)), null);
  const odd = parseFleetCache(JSON.stringify({ ...cache, rows: [...cache.rows, { name: 3, status: "running" }, { name: "n", status: "nope" }] }), 2000);
  assert.equal(odd?.rows.length, 2, "a malformed row is dropped, not the cache");
});

test("the body ignores the stamp", () => {
  assert.equal(fleetCacheBody(toCachedFleet(counts, fleet, 1)), fleetCacheBody(toCachedFleet(counts, fleet, 99)));
  assert.notEqual(fleetCacheBody(toCachedFleet(counts, fleet, 1)), fleetCacheBody(toCachedFleet({ ...counts, panes: 3 }, fleet, 1)));
});

test("the notes switch: written only where notes are saved; never read with consent off or in a known shared window", () => {
  const none = { known: true, value: { kind: "none" as const } };
  const unknown = { known: false, value: { kind: "none" as const } };
  const shared = { known: true, value: { kind: "at" as const, at: 5 } };
  const resident = { known: true, value: { kind: "resident" as const } };
  const offline = { known: true, value: { kind: "unreadable" as const, why: "network" as const } };
  const locked = { known: true, value: { kind: "unreadable" as const, why: "expired" as const } };
  assert.equal(fleetCacheMayWrite(true, none), true);
  for (const share of [unknown, shared, resident, offline, locked]) assert.equal(fleetCacheMayWrite(true, share), false);
  for (const share of [none, unknown, shared, offline]) assert.equal(fleetCacheMayWrite(false, share), false);
  assert.equal(fleetCacheMayRead(true, none), true);
  assert.equal(fleetCacheMayRead(true, unknown), true, "not known yet: the first frame may draw it");
  assert.equal(fleetCacheMayRead(true, offline), true, "no network: the case the cache is for");
  for (const share of [shared, resident, locked]) assert.equal(fleetCacheMayRead(true, share), false);
  for (const share of [none, unknown, offline]) assert.equal(fleetCacheMayRead(false, share), false);
});
