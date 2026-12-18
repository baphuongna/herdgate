/*
 * learn-orca-paseo-3 ticket 04 — the ports model and the pure parsers: a `/proc/net/tcp` fixture (IPv4 + IPv6, a
 * wildcard, a loopback, an established socket that is not a listener), an `ss` fixture with two `users:` groups on
 * one line, `connectHost`, the kind, the confidences, `unavailableReason` when nothing reads, the 200 KiB law's cut,
 * the remote refusal and the loopback-only probe — refused before any socket.
 */
import { attribute, compressIpv6, decodeProcAddress, kindOf, parseAddrPort, parseHtmlHead, parseProcNet, parseSs, parseSsUsers } from "../adapter/ports.ts";
import assert from "node:assert/strict";
import { PORTS_LIMIT, connectHostOf, isLoopback, parsePortsListParams, parsePortsProbeParams, portUrl, sortPorts, toPort, toPortsProbeResult, toPortsResult, type Port } from "../src/lib/protocol/ports.ts";
import { test } from "node:test";

const HEAD = "  sl  local_address rem_address   st\n";
const ROW = (sl: number, local: string, remote: string, st: string): string => `   ${sl}: ${local} ${remote} ${st}\n`;
const PROC_V4 = HEAD
  + ROW(0, "0100007F:1F90", "00000000:0000", "0A")
  + ROW(1, "00000000:1705", "00000000:0000", "0A")
  + ROW(2, "0100007F:1F90", "0100007F:CB30", "01")
  + ROW(3, "0100007F:E53B", "0100007F:1F90", "06");
const PROC_V6 = HEAD
  + ROW(0, "00000000000000000000000000000000:1705", "00000000000000000000000000000000:0000", "0A")
  + ROW(1, "00000000000000000000000001000000:0277", "00000000000000000000000000000000:0000", "0A");
const SS = `LISTEN 0 5 0.0.0.0:5901 0.0.0.0:* users:(("Xtigervnc",pid=2122,fd=9))
LISTEN 0 100 0.0.0.0:6080 0.0.0.0:* users:(("websockify",pid=3861,fd=3),("websockify",pid=3862,fd=3))
LISTEN 0 4096 127.0.0.1:8080 0.0.0.0:* users:(("node",pid=4242,fd=20))
LISTEN 0 128 [::]:8080 [::]:* users:(("node",pid=4242,fd=21))
LISTEN 0 4096 127.0.0.1:1455 0.0.0.0:*
`;

test("addresses decode the kernel's little-endian words, IPv4 and IPv6, and compress", () => {
  assert.equal(decodeProcAddress("0100007F"), "127.0.0.1");
  assert.equal(decodeProcAddress("00000000"), "0.0.0.0");
  assert.equal(decodeProcAddress("00000000000000000000000001000000"), "::1");
  assert.equal(decodeProcAddress("00000000000000000000000000000000"), "::");
  assert.equal(decodeProcAddress("0000000000000000FFFF00000100007F"), "::ffff:7f00:1", "an IPv4-mapped loopback");
  assert.equal(decodeProcAddress("1234"), null);
  assert.equal(compressIpv6(["2001", "0db8", "0000", "0000", "0000", "0000", "0000", "0001"]), "2001:db8::1");
});

test("parseProcNet keeps only the LISTEN rows of both families", () => {
  const v4 = parseProcNet(PROC_V4);
  assert.deepEqual(v4, [{ bindHost: "127.0.0.1", port: 8080 }, { bindHost: "0.0.0.0", port: 5893 }]);
  const v6 = parseProcNet(PROC_V6);
  assert.deepEqual(v6, [{ bindHost: "::", port: 5893 }, { bindHost: "::1", port: 631 }]);
  assert.deepEqual(parseProcNet(""), []);
});

test("parseSs keys the first process of a line by port; two users groups on one line → the first", () => {
  assert.deepEqual(parseSsUsers('users:(("websockify",pid=3861,fd=3),("websockify",pid=3862,fd=3))'), { pid: 3861, processName: "websockify" });
  assert.equal(parseSsUsers(undefined), null);
  assert.equal(parseSsUsers("users:((\"x\",fd=3))"), null);
  assert.deepEqual(parseAddrPort("[::]:8080"), { bindHost: "::", port: 8080 });
  assert.deepEqual(parseAddrPort("127.0.0.1:1455"), { bindHost: "127.0.0.1", port: 1455 });
  assert.deepEqual(parseAddrPort("*:80"), { bindHost: "::", port: 80 });
  assert.equal(parseAddrPort("nope"), null);
  const map = parseSs(SS);
  assert.equal(map.size, 3, "v4 and v6 of one socket are one entry; a line without a process none");
  assert.deepEqual(map.get(6080), { pid: 3861, processName: "websockify" });
  assert.deepEqual(map.get(8080), { pid: 4242, processName: "node" }, "v4 first, v6 of the same socket does not replace it");
  assert.equal(map.has(1455), false, "a line without a process names none");
});

test("connectHost: wildcards become localhost; a named address stays; loopback is recognised", () => {
  assert.equal(connectHostOf("0.0.0.0"), "localhost");
  assert.equal(connectHostOf("::"), "localhost");
  assert.equal(connectHostOf(""), "localhost");
  assert.equal(connectHostOf("127.0.0.42"), "127.0.0.42");
  assert.equal(connectHostOf("192.168.1.9"), "192.168.1.9");
  assert.equal(isLoopback("localhost"), true);
  assert.equal(isLoopback("[::1]"), true);
  assert.equal(isLoopback("127.0.0.54"), true);
  for (const invalid of ["127.1", "127.0.0.256", "127.0.0.01", "127.0.0.1.1", "[localhost]"]) {
    assert.equal(isLoopback(invalid), false, invalid);
  }
  assert.equal(isLoopback("0.0.0.0"), false);
  assert.equal(isLoopback("example.com"), false);
});

test("kindOf: a container's cgroup, a pane's process, else outside", () => {
  assert.equal(kindOf({ cgroup: "0::/system.slice/docker-abc.scope", owned: false }), "container");
  assert.equal(kindOf({ cgroup: "0::/user.slice/user-1000.slice/session-2.scope", owned: true }), "workspace");
  assert.equal(kindOf({ cgroup: null, owned: false }), "external");
});

test("attribute: pid beats cwd beats command; nobody → null", () => {
  const panes = [
    { paneId: "wR:p1", title: "api", cwd: "/home/me/api", foregroundCwd: "/home/me/api", processes: [{ pid: 4242, name: "node", cwd: "/home/me/api" }] },
    { paneId: "wR:p2", title: "web", cwd: "/home/me/web", foregroundCwd: "/home/me/web", processes: [{ pid: 5151, name: "vite", cwd: "/home/me/web" }] },
  ];
  assert.deepEqual(attribute({ pid: 4242, processName: "node", pidCwd: "/home/me/web", panes }), { owner: panes[0], confidence: "pid" });
  assert.deepEqual(attribute({ pid: 9999, processName: "vite", pidCwd: "/home/me/web", panes }), { owner: panes[1], confidence: "cwd" });
  assert.deepEqual(attribute({ pid: 9999, processName: "vite", pidCwd: null, panes }), { owner: panes[1], confidence: "command" });
  assert.equal(attribute({ pid: 9999, processName: "sshd", pidCwd: "/", panes }), null);
  assert.deepEqual(attribute({ pidCwd: "/home/me/api", panes }), { owner: panes[0], confidence: "cwd" }, "cwd alone attributes by the pane's cwd");
});

test("the model: a wrong top-level shape is null, never an empty list; bad rows drop; the cut says truncated", () => {
  const row: Port = { port: 8080, bindHost: "127.0.0.1", connectHost: "127.0.0.1", protocol: "unknown", pid: 4242, processName: "node", kind: "workspace", owner: { hostId: "local", paneKey: "wR:p1", title: "api", confidence: "pid" } };
  const good = toPortsResult({ platform: "linux", scannedAt: 1_000, ports: [row, { port: "x" }, { ...row, kind: "nope" }] });
  assert.ok(good);
  assert.equal(good.ports.length, 1);
  assert.equal(toPortsResult(null), null);
  assert.equal(toPortsResult([]), null);
  assert.equal(toPortsResult({ platform: "linux", scannedAt: "now", ports: [] }), null);
  assert.equal(toPortsResult({ platform: "linux", scannedAt: 1, ports: "none" }), null);
  assert.equal(toPortsResult({ platform: "linux", scannedAt: 1, ports: [], unavailableReason: "/proc/net/tcp is not readable on this machine" })?.unavailableReason, "/proc/net/tcp is not readable on this machine");
  const many = Array.from({ length: PORTS_LIMIT + 5 }, (_, i) => ({ ...row, port: 8000 + i }));
  const cut = toPortsResult({ platform: "linux", scannedAt: 1, ports: many })!;
  assert.equal(cut.ports.length, PORTS_LIMIT);
  assert.equal(cut.truncated, true);
  assert.equal(toPort({ ...row, pid: -1 })?.pid, undefined, "a bad pid is dropped, the row stays");
  assert.equal(toPortsProbeResult({ ok: true, protocol: "http", title: null, icon: null })?.ok, true);
  assert.equal(toPortsProbeResult({ ok: false, reason: "later" }), null);
});

test("sorting: owned first by the strength of the match, then by port; the URL is honest about its scheme", () => {
  const base = { bindHost: "127.0.0.1", connectHost: "127.0.0.1", protocol: "unknown" as const, kind: "external" as const };
  const none = { ...base, port: 22 };
  const command = { ...base, port: 3000, owner: { hostId: "local", paneKey: "a", title: "a", confidence: "command" as const } };
  const pid = { ...base, port: 9000, owner: { hostId: "local", paneKey: "b", title: "b", confidence: "pid" as const } };
  assert.deepEqual(sortPorts([none, command, pid]).map((p) => p.port), [9000, 3000, 22]);
  assert.equal(portUrl({ ...base, port: 8080 }), "http://127.0.0.1:8080/");
  assert.equal(portUrl({ ...base, connectHost: "::1", port: 8080, protocol: "https" }), "https://[::1]:8080/");
  assert.equal(portUrl({ ...base, port: 8080, advertisedUrl: "http://localhost:8080/docs" }), "http://localhost:8080/docs");
  assert.equal(portUrl({ ...base, port: 8080, advertisedUrl: "javascript:alert(1)" }), "http://127.0.0.1:8080/", "an advertised URL that is not http(s) is ignored");
});

test("params: a remote machine is refused in words; a probe outside loopback is refused before any socket", () => {
  assert.deepEqual(parsePortsListParams(undefined), { ok: true, value: {} });
  assert.deepEqual(parsePortsListParams({}), { ok: true, value: {} });
  assert.equal(parsePortsListParams({ host: "local" }).ok, true);
  const remote = parsePortsListParams({ host: "cloud:gate:device" });
  assert.equal(remote.ok, false);
  if (!remote.ok) { assert.equal(remote.code, "ports_remote"); assert.match(remote.error, /through its own herdgate/); }
  assert.equal(parsePortsListParams("x").ok, false);
  const far = parsePortsProbeParams({ host: "192.168.1.9", port: 80, protocol: "http" });
  assert.equal(far.ok, false);
  if (!far.ok) assert.equal(far.code, "ports_not_loopback");
  assert.deepEqual(parsePortsProbeParams({ host: "localhost", port: 8080, protocol: "https" }), { ok: true, value: { host: "localhost", port: 8080, protocol: "https" } });
  assert.equal(parsePortsProbeParams({ host: "127.0.0.1", port: 0 }).ok, false);
  assert.equal(parsePortsProbeParams({ host: "127.0.0.1", port: 80, protocol: "ftp" }).ok, false);
});

test("parseHtmlHead: the title and the icon of a page; a non-page is null", () => {
  assert.deepEqual(parseHtmlHead("<!doctype html><html><head><title>My app</title><link rel=\"icon\" href=\"/f.ico\"></head>"), { title: "My app", icon: "/f.ico" });
  assert.equal(parseHtmlHead('{"json":true}'), null);
  assert.equal(parseHtmlHead("<title>Only</title>")?.title, "Only");
});
