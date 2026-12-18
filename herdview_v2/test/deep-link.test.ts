/*
 * D01 (O.5a) — links that carry their host: the fingerprint, the `#host=<fp>&pane=<key>` grammar and
 * the pure resolver. Every check here runs without a DOM; the Firefox suite (test/ui/deeplink-firefox.mjs)
 * covers the two entrances, the chooser and the address bar against two hosts that share a key.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test, type TestContext } from "node:test";
import {
  fleetProgressing, followDeepLink, hostSettled, paneLink, parseDeepLink, resolveDeepLink,
  type AskReason, type DeepLink, type DeepLinkResult, type LinkHost,
} from "../src/lib/client/back-layers.ts";
import { FINGERPRINT, INSTALL_ID_KEY, fingerprintOfHost, forgetInstallId, hostByFingerprint, hostFingerprint, isFingerprint, localInstallId } from "../src/lib/client/host-fingerprint.ts";
import { cloudHostId, hosts, type HostSession } from "../src/lib/client/hosts.ts";
import { getPref, setPref } from "../src/lib/client/prefs.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { LIMITS, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";
import { notificationTag } from "../src/lib/client/notifier.ts";
import { until } from "./helpers.ts";

/* ---------- a memory localStorage, as hosts.test.ts gives the fleet ---------- */

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, String(value)); },
    removeItem: (key: string) => { map.delete(key); },
    clear: () => map.clear(),
  } as Storage;
}

function withStorage(t: TestContext, installId?: string): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true, writable: true });
  if (installId) setPref(INSTALL_ID_KEY, installId);
  forgetInstallId();
  t.after(() => {
    forgetInstallId();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

const GATE = "wss://gate.example/v1/device/ws";
const LOCAL = "local";
const A = cloudHostId(GATE, "d_a");
const B = cloudHostId(GATE, "d_b");
const KEY = "tui:w8:p1";

/* ---------- the fingerprint ---------- */

test("a host fingerprint is 12 lowercase hex, the same on every device, and the SHA-256 of the host id cut short", (t) => {
  withStorage(t, "install-a");
  assert.equal(hostFingerprint(A), sha(`herdview.host.v1\n${A}`).slice(0, 12), "the pure SHA-256 is Node's");
  assert.equal(hostFingerprint(A), "c05c9e57065b", "pinned vector: cloud:wss%3A%2F%2Fgate.example%2Fv1%2Fdevice%2Fws:d_a");
  assert.equal(hostFingerprint("local", "install-a"), "6c2df534f368", "pinned vector: local on install a");
  assert.equal(hostFingerprint("local", "install-b"), "0cb722239376", "pinned vector: local on install b");
  for (const id of [LOCAL, A, B]) assert.match(hostFingerprint(id), FINGERPRINT, id);
  assert.equal(isFingerprint(hostFingerprint(A)), true);
  for (const bad of ["", "c05c9e57065", "C05C9E57065B", "c05c9e57065bb", "c05c9e57-g5b", "zzzzzzzzzzzz", 12, null, undefined]) {
    assert.equal(isFingerprint(bad), false, String(bad));
  }
  // Not derivable by eye: a fingerprint carries neither the Gate nor the device id.
  const fp = hostFingerprint(A);
  assert.ok(!fp.includes("gate") && !fp.includes("d_a") && !/wss/.test(fp));
});

test("the local host's fingerprint is salted with this install's id; a paired host's is not", (t) => {
  withStorage(t, "install-a");
  const fpA = hostFingerprint(LOCAL, "install-a");
  const fpB = hostFingerprint(LOCAL, "install-b");
  assert.notEqual(fpA, fpB, "the local host of one install is not the local host of another");
  assert.equal(hostFingerprint(A, "install-a"), hostFingerprint(A, "install-b"), "a paired host reads the same everywhere");
  assert.notEqual(hostFingerprint(LOCAL, "install-a"), hostFingerprint(cloudHostId(GATE, "install-a\nx")), "the two shapes never collide by construction of the seed");
});

test("the install id is made once, kept in prefs, and kept for the page when there is no storage", (t) => {
  withStorage(t);
  const first = localInstallId();
  assert.match(first, /^[0-9a-f]{32}$/);
  assert.equal(getPref<string>(INSTALL_ID_KEY, ""), first, "it is stored");
  assert.equal(localInstallId(), first, "and read back, not made again");
  assert.equal(hostFingerprint(LOCAL), hostFingerprint(LOCAL, first), "the local fingerprint is the one of the stored id");
  // Another install (another stored id) is another local host.
  forgetInstallId();
  setPref(INSTALL_ID_KEY, "0".repeat(32));
  assert.equal(hostFingerprint(LOCAL), hostFingerprint(LOCAL, "0".repeat(32)));
  forgetInstallId();
  // No storage at all: the id stays stable for the page, so links written here agree with each other.
  delete (globalThis as { localStorage?: unknown }).localStorage;
  const bare = localInstallId();
  assert.match(bare, /^[0-9a-f]{32}$/);
  assert.equal(localInstallId(), bare);
  t.after(() => forgetInstallId());
});

test("fingerprintOfHost and hostByFingerprint turn it back around inside one fleet", (t) => {
  withStorage(t, "install-a");
  const fleet = [{ id: LOCAL }, { id: A }, { id: B }];
  for (const host of fleet) {
    assert.deepEqual(hostByFingerprint(fingerprintOfHost(host), fleet).map((host) => host.id), [host.id], host.id);
  }
  assert.deepEqual(hostByFingerprint("000000000000", fleet), [], "a fingerprint no host has");
  assert.deepEqual(hostByFingerprint("nope", fleet), [], "not a fingerprint at all");
  // The same id twice (two entries for one host) is the one case that matches twice.
  assert.equal(hostByFingerprint(hostFingerprint(A), [...fleet, { id: A }]).length, 2);
});

/* ---------- the link grammar ---------- */

test("the D01 link round-trips: both fields, each encoded on its own, in any order", (t) => {
  withStorage(t, "install-a");
  const ref = { host: B, key: "tui:w8:p1" };
  const link = paneLink(ref);
  assert.equal(link, `#host=${hostFingerprint(B)}&pane=tui%3Aw8%3Ap1`);
  assert.deepEqual(parseDeepLink(link), { kind: "host-pane", host: hostFingerprint(B), target: "tui:w8:p1" });
  // Field order is free; a key with a space and an ampersand survives.
  const swapped = `#pane=${encodeURIComponent("hc:a b&c")}&host=${hostFingerprint(LOCAL)}`;
  assert.deepEqual(parseDeepLink(swapped), { kind: "host-pane", host: hostFingerprint(LOCAL), target: "hc:a b&c" });
  assert.deepEqual(parseDeepLink(paneLink({ host: LOCAL, key: "hc:a b&c" }).slice(1)), { kind: "host-pane", host: hostFingerprint(LOCAL), target: "hc:a b&c" }, "with or without the #");
  // The fingerprint of a PaneRef is the host's, never of the key.
  assert.equal(parseDeepLink(paneLink({ host: A, key: "x" }))?.kind === "host-pane" && (parseDeepLink(paneLink({ host: A, key: "x" })) as { host: string }).host, fingerprintOfHost({ id: A }));
});

test("a D01 link with a missing, repeated or unknown field, a bad fingerprint or a broken escape is not a deep link", () => {
  const fp = hostFingerprint(A, "install-a");
  const bad = [
    `#host=${fp}`,                                  // no pane
    `#host=${fp}&`,                                 // no pane, an empty field
    `#host=${fp}&pane=`,                            // an empty pane
    `#host=${fp}&pane=x&pane=y`,                    // repeated field
    `#host=${fp}&host=${fp}&pane=x`,                // repeated field
    `#host=${fp}&pane=x&split=1`,                   // unknown field
    `#host=${fp}&pane=x&`,                          // an empty field
    `#host=${fp}&=x`,                               // a nameless field
    `#host=${fp}&x`,                                // a field without a value
    `#host=${fp.toUpperCase()}&pane=x`,             // not lowercase hex
    `#host=${fp.slice(0, 11)}&pane=x`,              // 11 hex
    `#host=${fp}0&pane=x`,                          // 13 hex
    `#host=cloud%3Awss%3A%2F%2Fgate.example&pane=x`, // the raw host id, not a fingerprint
    `#host=${fp}&pane=%E0%A4%A`,                    // a broken escape
    `#host=%E0%A4%A&pane=x`,                        // a broken escape
    `#host=${fp}&pane=${"x".repeat(257)}`,          // over the length bound
  ];
  for (const hash of bad) assert.equal(parseDeepLink(hash), null, hash);
});

test("the old #pane= link and the #settings links read exactly as before", () => {
  assert.deepEqual(parseDeepLink("#pane=hc%3Aabc"), { kind: "pane", target: "hc:abc" });
  assert.deepEqual(parseDeepLink("pane=plain"), { kind: "pane", target: "plain" });
  assert.deepEqual(parseDeepLink("#pane=%E0%A4%A"), { kind: "pane", target: "%E0%A4%A" }, "a malformed escape is kept literally");
  const long = parseDeepLink(`#pane=${"x".repeat(400)}`);
  assert.equal(long?.kind === "pane" ? long.target.length : 0, 256);
  for (const hash of ["", "#", "#pane=", "#workbench", "#PANE=x", "#panes=1", "#host=x", "#/w", "#/agents"]) assert.equal(parseDeepLink(hash), null, hash);
  assert.deepEqual(parseDeepLink("#settings"), { kind: "settings", section: null });
  assert.deepEqual(parseDeepLink("#settings/terminal"), { kind: "settings", section: "terminal" });
  assert.deepEqual(parseDeepLink("#settings/nope"), { kind: "settings", section: null });
  assert.equal(parseDeepLink("#settings/terminal/extra"), null);
  assert.equal(parseDeepLink("#settings&host=x"), null);
});

/* ---------- the resolver ---------- */

const pane = (key: string, id = key.slice(key.indexOf(":") + 1)) => ({ key, id, backend: "tui" as const });

/** One host as the resolver reads it: online, settled on `tui`, no `hc`, holding `panes`. */
function host(id: string, panes: ReturnType<typeof pane>[] = [], over: Partial<LinkHost["state"]> = {}): LinkHost {
  return { id, state: { status: "online", hello: { hv: 1 }, inventory: { hc: "unavailable", tui: "current" }, terminals: panes, ...over } };
}
const offline = (id: string, status: TransportStatus = "offline"): LinkHost => host(id, [], { status, hello: null, inventory: { hc: "unavailable", tui: "offline" } });
const listing = (id: string, panes: ReturnType<typeof pane>[] = []): LinkHost => host(id, panes, { inventory: { hc: "unavailable", tui: "pending" } });
const hostLink = (id: string, target = KEY): DeepLink => ({ kind: "host-pane", host: hostFingerprint(id, "install-a"), target });
const legacy = (target = KEY): DeepLink => ({ kind: "pane", target });
const asks = (result: DeepLinkResult, reason: AskReason, matched: string[] = [], candidates: string[] = []) => {
  assert.equal(result.kind, "ask", JSON.stringify(result));
  if (result.kind !== "ask") return;
  assert.equal(result.reason, reason, JSON.stringify(result));
  assert.deepEqual([...result.matched], matched, "matched");
  assert.deepEqual(result.candidates.map((ref) => ref.host), candidates, "candidates");
};
const opens = (result: DeepLinkResult, id: string, key = KEY, note = "") => assert.deepEqual(result, { kind: "open", host: id, key }, note);
const rejects = (result: DeepLinkResult, reason: "not-found" | "not-a-link") => assert.deepEqual(result, { kind: "reject", reason });

test("hostSettled: online with every inventory current, or a backend the host does not have", () => {
  assert.equal(hostSettled(host(A)), true, "tui current, hc unavailable after hello");
  assert.equal(hostSettled(host(A, [], { inventory: { hc: "current", tui: "current" } })), true);
  assert.equal(hostSettled(listing(A)), false, "tui still pending");
  assert.equal(hostSettled(host(A, [], { inventory: { hc: "current", tui: "stale" } })), false, "a list that failed");
  assert.equal(hostSettled(host(A, [], { inventory: { hc: "current", tui: "offline" } })), false, "a backend that is there but offline may hold panes");
  assert.equal(hostSettled(host(A, [], { hello: null })), false, "online but no hello yet: unavailable means nothing");
  assert.equal(hostSettled(offline(A)), false);
  assert.equal(hostSettled(host(A, [], { status: "connecting" })), false);
});

test("fleetProgressing: waits for what is still moving, not for what has given up", () => {
  assert.equal(fleetProgressing([]), false);
  assert.equal(fleetProgressing([host(A)]), false, "settled");
  assert.equal(fleetProgressing([offline(A)]), false, "offline");
  assert.equal(fleetProgressing([offline(A, "idle")]), true, "idle: not opened yet, or waiting its turn");
  assert.equal(fleetProgressing([host(A, [], { status: "connecting" })]), true);
  assert.equal(fleetProgressing([host(A, [], { status: "reconnecting" })]), true);
  assert.equal(fleetProgressing([listing(A)]), true);
  assert.equal(fleetProgressing([host(A), offline(B), listing(LOCAL)]), true, "one moving host is enough");
});

test("the D01 link opens on the host its fingerprint names, even when another host holds the same key", (t) => {
  withStorage(t, "install-a");
  const fleet = [host(LOCAL, [pane("tui:w8:p1")]), host(A, [pane(KEY)]), host(B, [pane(KEY)])];
  opens(resolveDeepLink(hostLink(B), fleet), B, KEY);
  opens(resolveDeepLink(hostLink(A), fleet), A, KEY);
  opens(resolveDeepLink(hostLink(LOCAL), fleet), LOCAL, "tui:w8:p1");
  // By pane id, too: the open names the canonical key.
  opens(resolveDeepLink(hostLink(B, "w8:p1"), fleet), B, KEY);
  // A single-host fleet, and an unrelated host that is offline, change nothing.
  opens(resolveDeepLink(hostLink(B), [host(B, [pane(KEY)])]), B);
  opens(resolveDeepLink(hostLink(B), [offline(LOCAL), host(B, [pane(KEY)])]), B);
});

test("the D01 link asks — never opens — while its host cannot confirm the pane", (t) => {
  withStorage(t, "install-a");
  const fleet = [host(LOCAL, [pane(KEY)]), host(B, [pane(KEY)])];
  asks(resolveDeepLink(hostLink(B), [host(LOCAL, [pane(KEY)]), offline(B)]), "offline", [B], []);
  asks(resolveDeepLink(hostLink(B, "tui:other"), [offline(B)]), "offline", [B], []);
  asks(resolveDeepLink(hostLink(B), [host(LOCAL, [pane(KEY)]), offline(B, "idle")]), "offline", [B], []);
  asks(resolveDeepLink(hostLink(B), [offline(B, "connecting")]), "connecting", [B], []);
  asks(resolveDeepLink(hostLink(B), [host(B, [pane(KEY)], { status: "reconnecting" })]), "connecting", [B], []);
  asks(resolveDeepLink(hostLink(B), [host(LOCAL, [pane(KEY)]), listing(B, [pane(KEY)])]), "inventory", [B], []); // listed but not confirmed: no candidate
  asks(resolveDeepLink(hostLink(B), [host(B, [pane(KEY)], { inventory: { hc: "unavailable", tui: "stale" } })]), "inventory", [B], []);
  // A settled host without the pane: the pane is gone, nothing is asked.
  rejects(resolveDeepLink(hostLink(B), [host(B, [pane("tui:other")])]), "not-found");
  rejects(resolveDeepLink(hostLink(B), [host(B)]), "not-found");
  // The pane the fingerprint names never opens somewhere else, however obvious that would look.
  const elsewhere = resolveDeepLink(hostLink(B), [host(A, [pane(KEY)])]);
  asks(elsewhere, "unknown-host", [], []);
});

test("the D01 link names a host of *this* fleet: an unknown fingerprint, or the local host of another install", (t) => {
  withStorage(t, "install-b");
  // The fingerprint of `local` as it reads on install a.
  const foreignLocal = hostFingerprint(LOCAL, "install-a");
  assert.notEqual(foreignLocal, hostFingerprint(LOCAL), "the same local host, another install");
  asks(resolveDeepLink({ kind: "host-pane", host: foreignLocal, target: KEY }, [host(LOCAL, [pane(KEY)]), host(A, [pane(KEY)])]), "unknown-host", [], []);
  // A paired host this browser has not paired (or has forgotten).
  const forgotten = hostFingerprint(cloudHostId(GATE, "d_z"), "install-b");
  asks(resolveDeepLink({ kind: "host-pane", host: forgotten, target: KEY }, [host(LOCAL, [pane(KEY)])]), "unknown-host", [], []);
  // And the same link, on the install it was written for, opens.
  forgetInstallId();
  setPref(INSTALL_ID_KEY, "install-a");
  opens(resolveDeepLink({ kind: "host-pane", host: foreignLocal, target: KEY }, [host(LOCAL, [pane(KEY)])]), LOCAL, KEY);
});

test("the D01 link whose fingerprint matches two hosts asks, with both as candidates", (t) => {
  withStorage(t, "install-a");
  const twice = [host(B, [pane(KEY)]), host(B, [pane(KEY)])];
  const result = resolveDeepLink(hostLink(B), twice);
  asks(result, "ambiguous", [B, B], [B, B]);
  // ...and only the one that can open the pane is a candidate.
  asks(resolveDeepLink(hostLink(B), [host(B, [pane(KEY)]), listing(B)]), "ambiguous", [B, B], [B]);
});

test("the old #pane= link opens only when one host is certain: one holds the pane and every other has settled without it", () => {
  const fleet = [host(LOCAL, [pane(KEY)]), host(A), host(B)];
  opens(resolveDeepLink(legacy(), [host(A, [pane(KEY)])]), A);
  opens(resolveDeepLink(legacy(), [host(A, [pane(KEY)]), host(B)]), A); // the other settled without it
  opens(resolveDeepLink(legacy(), fleet), LOCAL); // the fleet order does not matter: here only the local host holds it
  opens(resolveDeepLink(legacy("w8:p1"), [host(B, [pane(KEY)])]), B, KEY, "by id, opened under its key");
  // Two hosts hold it: ask, both candidates, and the first host is never picked on its own.
  asks(resolveDeepLink(legacy(), [host(A, [pane(KEY)]), host(B, [pane(KEY)])]), "legacy", [], [A, B]);
  // One holds it, but another host cannot be ruled out.
  asks(resolveDeepLink(legacy(), [host(A, [pane(KEY)]), offline(B)]), "legacy", [], [A]);
  asks(resolveDeepLink(legacy(), [offline(LOCAL), host(A, [pane(KEY)])]), "legacy", [], [A]);
  asks(resolveDeepLink(legacy(), [host(A, [pane(KEY)]), listing(B)]), "legacy", [], [A]);
  asks(resolveDeepLink(legacy(), [host(A, [pane(KEY)]), host(B, [], { status: "connecting" })]), "legacy", [], [A]);
  // Nothing holds it.
  rejects(resolveDeepLink(legacy("tui:nope"), [host(A, [pane(KEY)]), host(B)]), "not-found");
  rejects(resolveDeepLink(legacy(), []), "not-found");
  // Nothing holds it yet, and some host cannot be ruled out: ask with no candidate, the most alive reason first.
  asks(resolveDeepLink(legacy(), [listing(A)]), "inventory", [A], []);
  asks(resolveDeepLink(legacy(), [offline(A)]), "offline", [A], []);
  asks(resolveDeepLink(legacy(), [offline(A, "connecting"), offline(B)]), "connecting", [A, B], []);
  asks(resolveDeepLink(legacy(), [offline(B), offline(A, "connecting")]), "connecting", [B, A], []);
  asks(resolveDeepLink(legacy(), [listing(A), offline(B)]), "inventory", [A, B], []);
});

test("a settings link or no link is rejected by the resolver, never opened", (t) => {
  withStorage(t);
  rejects(resolveDeepLink(null, [host(A, [pane(KEY)])]), "not-a-link");
  rejects(resolveDeepLink({ kind: "settings", section: null }, [host(A, [pane(KEY)])]), "not-a-link");
});

/* ---------- following a link against the real registry ---------- */

/** A fake transport: answers the reads a hello starts with `panes`, and lets a test move the status. */
function fakeLink(panes: string[]) {
  let handlers: TransportHandlers | null = null;
  let status: TransportStatus = "idle";
  const hello: Hello = { hv: 1, kind: "hello", scope: "act", limits: LIMITS, backends: [{ backend: "tui", online: true }] };
  const reply = (req: Rpc, result: unknown) => handlers?.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  const setStatus = (next: TransportStatus, detail?: string) => { status = next; handlers?.onStatus(next, detail); };
  return {
    setStatus,
    sendHello: () => handlers?.onHello(hello),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      setStatus("connecting");
      return {
        get status() { return status; },
        close() { setStatus("idle"); },
        send(payload: DevicePayload) {
          if (payload.kind !== "rpc" || status !== "online") return true;
          const req = payload as Rpc;
          reply(req, req.method === "session.snapshot"
            ? { snapshot: { focused_pane_id: panes[0] ?? null, panes: panes.map((id) => ({ pane_id: id, workspace_id: "w", tab_id: "t" })), workspaces: [{ workspace_id: "w" }], tabs: [{ tab_id: "t", workspace_id: "w" }] } }
            : req.method === "terminal.list" ? { terminals: [] } : {});
          return true;
        },
      };
    },
  };
}

async function fleet(t: TestContext, localPanes: string[], saved: { deviceId: string; panes: string[] }[] = []) {
  withStorage(t, "install-a");
  const links = new Map<HostSession, ReturnType<typeof fakeLink>>();
  hosts.start({
    localUrl: "ws://local/ws", offline: false,
    localOpener: (url, token, incoming) => { const link = fakeLink(localPanes); links.set(hosts.local, link); return link.opener(url, token, incoming); },
    openCloud: (host) => { const link = fakeLink(saved.find((item) => cloudHostId(GATE, item.deviceId) === host.id)?.panes ?? []); links.set(host, link); host.connect(GATE, null, link.opener); },
  });
  t.after(() => hosts.dispose());
  for (let i = 0; i < 60 && hosts.pending; i++) await new Promise((resolve) => setTimeout(resolve, 25));
  return links;
}

const online = (link: ReturnType<typeof fakeLink>) => { link.setStatus("online"); link.sendHello(); };

test("followDeepLink opens the pane once the host confirms it, and reports the result once", async (t) => {
  const links = await fleet(t, ["w8:p1"]);
  const results: DeepLinkResult[] = [];
  const stop = followDeepLink({ kind: "host-pane", host: hostFingerprint(LOCAL), target: KEY }, { onResult: (result) => results.push(result) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(results, [], "nothing is decided while the local host is still connecting");
  online(links.get(hosts.local)!);
  await until(() => results.length === 1);
  assert.deepEqual(results, [{ kind: "open", host: LOCAL, key: KEY }], "confirmed, opened, reported once");
  assert.equal(hosts.active, hosts.local);
  assert.equal(hosts.local.state.selected, KEY);
  stop();
});

test("followDeepLink asks after the timeout when the fleet stops short of an answer", async (t) => {
  const links = await fleet(t, []);
  const results: DeepLinkResult[] = [];
  // The host comes online but its inventory never turns current: the pane cannot be confirmed.
  const stop = followDeepLink({ kind: "host-pane", host: hostFingerprint(LOCAL), target: KEY }, { onResult: (result) => results.push(result), timeoutMs: 80 });
  const link = links.get(hosts.local)!;
  link.setStatus("online");
  await until(() => results.length === 1);
  stop();
  assert.equal(results.length, 1, JSON.stringify(results));
  if (results[0]?.kind !== "ask") return;
  assert.equal(results[0].reason, "inventory", JSON.stringify(results[0]));
  assert.deepEqual([...results[0].matched], [LOCAL]);
  assert.equal(hosts.local.state.selected, null, "nothing was opened on a guess");
});

test("a host that joins the fleet after the link arrived is read too (and the follow returns: no re-subscribe inside a notification)", async (t) => {
  await fleet(t, []);
  const results: DeepLinkResult[] = [];
  const stop = followDeepLink(hostLink(B), { onResult: (result) => results.push(result) });
  // The old applyPaneDeepLink looped forever here: it re-added its listener from inside that
  // listener's own notification, and a Set iterator visits a re-added entry again.
  const link = fakeLink([KEY.slice(4)]);
  const joined = hosts.openCloud({ gate: GATE, deviceId: "d_b", deviceName: "laptop-tui", roomId: "r_b", scope: "act" }, { opener: link.opener });
  online(link);
  await until(() => results.length === 1);
  stop();
  assert.deepEqual(results, [{ kind: "open", host: B, key: KEY }], "opened on the host that joined");
  assert.equal(joined.state.selected, KEY);
  assert.equal(hosts.active, joined);
});

test("followDeepLink stops at once for a link that is not one, and a stopped follow reports nothing", async (t) => {
  await fleet(t, ["w8:p1"]);
  const results: DeepLinkResult[] = [];
  followDeepLink(null, { onResult: (result) => results.push(result) });
  assert.deepEqual(results, [{ kind: "reject", reason: "not-a-link" }]);
  const stop = followDeepLink({ kind: "host-pane", host: hostFingerprint(LOCAL), target: KEY }, { onResult: (result) => results.push(result) });
  stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(results.length, 1, "a stopped follow is silent");
});

/* ---------- the OS notification's tag ---------- */

test("the notification tag carries the host, so two hosts with the same key never fold into one notification", () => {
  const waiting = { kind: "waiting" as const, terminalKey: "tui:w8:p1" };
  assert.equal(notificationTag(LOCAL, waiting), `${hostFingerprint(LOCAL)}|tui:w8:p1`);
  assert.notEqual(notificationTag(A, waiting), notificationTag(B, waiting), "same key, two hosts: two tags");
  assert.notEqual(notificationTag(A, waiting), notificationTag(LOCAL, waiting), "the local host and a paired one");
  assert.equal(notificationTag(A, waiting), notificationTag(A, waiting), "one host, one pane: repeats still fold");
  assert.equal(notificationTag(A, { kind: "disconnected" }), `${hostFingerprint(A)}|disconnected`, "a host-level event is tagged per host too");
  assert.notEqual(notificationTag(A, { kind: "disconnected" }), notificationTag(B, { kind: "disconnected" }));
  assert.equal(notificationTag(A, { kind: "waiting" }), `${hostFingerprint(A)}|waiting`, "an event without a pane keeps its kind");
});

test("`file` rides on both pane links, read by the prose's rule against the root, and with `entry` both ride", () => {
  const link = { rel: "docs/x.md", line: 12, column: null, endLine: null, endColumn: null };
  assert.deepEqual(parseDeepLink("#host=0123456789ab&pane=tui%3Aw1%3Ap1&file=docs%2Fx.md%3A12"), { kind: "host-pane", host: "0123456789ab", target: "tui:w1:p1", file: link });
  assert.deepEqual(parseDeepLink("#pane=tui%3Aw1%3Ap1&file=docs%2Fx.md"), { kind: "pane", target: "tui:w1:p1", file: { ...link, line: null } }, "no line: the top of the file");
  assert.deepEqual(parseDeepLink("#host=0123456789ab&pane=tui%3Aw1%3Ap1&entry=a%3A1&file=docs%2Fx.md%3A12%3A5"), { kind: "host-pane", host: "0123456789ab", target: "tui:w1:p1", entry: "a:1", file: { ...link, column: 5 } }, "both fields ride together");
  // A bad or over-long `file` makes the whole link null (the grammar's law for a bad field).
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&file="), null, "empty");
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&file=no-extension-here"), null, "not a path by the prose rule");
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&file=../outside.md"), null, "outside the root");
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&file=" + "a".repeat(260) + ".md"), null, "over-long");
  assert.equal(parseDeepLink("#host=local&pane=tui%3Aw1%3Ap1&file=docs%2Fx.md"), null, "the host form still wants a fingerprint");
});

test("`file` is a file of the pane's root, never an absolute path: read against `/` it would come back relative and open the wrong file", () => {
  assert.equal(parseDeepLink("#pane=tui%3Aw1%3Ap1&file=%2Fetc%2Fa.md"), null, "an absolute path is not a link");
  assert.equal(parseDeepLink("#host=0123456789ab&pane=tui%3Aw1%3Ap1&file=%2Fhome%2Fx%2Fa.ts%3A3"), null, "on the host form either");
});
