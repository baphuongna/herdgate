/*
 * learn-orca-paseo-3 ticket 04 — the ports adapter behind `TuiBackend`: `ports.list` from injected readers with the
 * owner attributed from pane facts, `unavailableReason` when `/proc` reads nothing, `ports.probe` through an
 * injected fetch (loopback only; a redirect that leaves loopback is not-page), the RPC classified (list at any
 * scope, probe needs act) and answered with no Herdr socket, and a remote machine refused in words.
 */
import { TuiBackend } from "../adapter/tui-backend.ts";
import assert from "node:assert/strict";
import { createPorts, paneFacts, type HerdrCall, type PaneFacts, type PortsOptions } from "../adapter/ports.ts";
import { PORTS_LIST_METHOD, PORTS_PROBE_METHOD, isPortsMethod } from "../src/lib/protocol/ports.ts";
import { test } from "node:test";
import { classify } from "../src/lib/protocol/hv.ts";

const HEAD = "  sl  local_address rem_address   st\n";
const ROW = (sl: number, local: string, remote: string, st: string): string => `   ${sl}: ${local} ${remote} ${st}\n`;
const PROC_V4 = HEAD
  + ROW(0, "0100007F:1F90", "00000000:0000", "0A")
  + ROW(1, "00000000:1705", "00000000:0000", "0A")
  + ROW(2, "0100007F:05AF", "00000000:0000", "0A");
const SS = `LISTEN 0 5 0.0.0.0:5893 0.0.0.0:* users:(("Xtigervnc",pid=2122,fd=9))
LISTEN 0 4096 127.0.0.1:8080 0.0.0.0:* users:(("node",pid=4242,fd=20))
LISTEN 0 4096 127.0.0.1:1455 0.0.0.0:*
`;
const PANES: PaneFacts[] = [
  { paneId: "wR:p1", title: "api", cwd: "/home/me/api", foregroundCwd: "/home/me/api", processes: [{ pid: 4242, name: "node", cwd: "/home/me/api" }] },
  { paneId: "wR:p2", title: "shell", cwd: "/home/me", foregroundCwd: "/home/me", processes: [{ pid: 5151, name: "bash", cwd: "/home/me" }] },
];
const CGROUPS: Record<number, string> = { 2122: "0::/user.slice/user-1000.slice/session-2.scope", 4242: "0::/system.slice/docker-9f2.scope" };
const redirect = (location: string): Response => new Response(null, { status: 302, headers: { location } });

const readers = (over: Partial<PortsOptions> = {}): PortsOptions => ({
  platform: "linux", now: () => 5_000,
  readProcNet: async (family) => (family === "tcp" ? PROC_V4 : ""),
  readSs: async () => SS,
  procCwd: async (pid) => (pid === 4242 ? "/home/me/api" : pid === 2122 ? "/tmp" : null),
  procCgroup: async (pid) => CGROUPS[pid] ?? null,
  panes: async () => PANES,
  ...over,
});

test("ports.list reads /proc and ss, attributes the owner and names the kind", async () => {
  const ports = createPorts(readers());
  const result = await ports.list();
  assert.equal(result.platform, "linux");
  assert.equal(result.scannedAt, 5_000);
  assert.equal(result.unavailableReason, undefined);
  assert.deepEqual(result.ports.map((p) => [p.port, p.kind, p.owner?.confidence ?? null, p.owner?.paneKey ?? null]), [
    [8080, "container", "pid", "wR:p1"],
    [1455, "external", null, null],
    [5893, "external", null, null],
  ], "owned first (pid), then by port; the dev server is in a container's cgroup; Xtigervnc binds a wildcard nobody owns");
  assert.equal(result.ports[0]!.connectHost, "127.0.0.1");
  assert.equal(result.ports[2]!.connectHost, "localhost", "0.0.0.0 reaches this machine as localhost");
  assert.equal(result.ports[2]!.pid, 2122);
  assert.equal(result.ports[2]!.processName, "Xtigervnc");
  assert.equal(result.ports[1]!.pid, undefined, "a listener ss names no process for has none");
});

test("without /proc the result says so in words; without ss it goes on without pids; without panes nobody is owned", async () => {
  const none = await createPorts(readers({ readProcNet: async () => null })).list();
  assert.deepEqual(none.ports, []);
  assert.match(none.unavailableReason ?? "", /not readable/);
  const noSs = await createPorts(readers({ readSs: async () => null })).list();
  assert.equal(noSs.ports.length, 3);
  assert.ok(noSs.ports.every((p) => p.pid === undefined && p.owner === undefined));
  const noPanes = await createPorts(readers({ panes: async () => { throw new Error("herdr away"); } })).list();
  assert.ok(noPanes.ports.every((p) => p.owner === undefined), "a Herdr that is away leaves nobody owned, the list still answers");
  const cut = await createPorts(readers({ limit: 2 })).list();
  assert.equal(cut.ports.length, 2);
  assert.equal(cut.truncated, true);
});

test("paneFacts reads the snapshot then process_info per pane; a failing process read leaves the pane's processes empty", async () => {
  const asked: Array<[string, Record<string, unknown> | undefined]> = [];
  const herdr: HerdrCall = async (method, params) => {
    asked.push([method, params]);
    if (method === "session.snapshot") return { snapshot: { panes: [{ pane_id: "wR:p1", terminal_title: "● api", terminal_title_stripped: "api", cwd: "/home/me/api", foreground_cwd: "/home/me/api" }, { pane_id: "wR:p2" }] } };
    if (method === "pane.process_info" && params?.["pane_id"] === "wR:p1") return { process_info: { pane_id: "wR:p1", shell_pid: 11, foreground_processes: [{ pid: 4242, name: "node", argv: ["node"], cmdline: "node", cwd: "/home/me/api" }] } };
    throw new Error("no such pane");
  };
  const facts = await paneFacts(herdr);
  assert.equal(facts.length, 2);
  assert.deepEqual(facts[0], { paneId: "wR:p1", title: "api", cwd: "/home/me/api", foregroundCwd: "/home/me/api", processes: [{ pid: 4242, name: "node", cwd: "/home/me/api" }] });
  assert.deepEqual(facts[1], { paneId: "wR:p2", title: "wR:p2", cwd: null, foregroundCwd: null, processes: [] }, "an untitled pane is named by its id; a failed process read leaves []");
  assert.deepEqual(asked[0], ["session.snapshot", {}]);
  assert.deepEqual(asked.slice(1).map(([m, p]) => [m, p?.["pane_id"]]).sort(), [["pane.process_info", "wR:p1"], ["pane.process_info", "wR:p2"]]);
});

test("ports.probe: a page's title through an injected fetch; a non-page, a redirect away from loopback, a refused socket", async () => {
  let asked: string[] = [];
  const page = new Response("<!doctype html><html><head><title>Dev</title></head></html>", { headers: { "content-type": "text/html" } });
  const fetchImpl = (async (input: string | URL) => { asked.push(String(input)); return page; }) as typeof fetch;
  const ports = createPorts(readers({ fetch: fetchImpl }));
  assert.deepEqual(await ports.probe({ host: "127.0.0.1", port: 8080, protocol: "http" }), { ok: true, protocol: "http", title: "Dev", icon: null });
  assert.equal(asked[0], "http://127.0.0.1:8080/");
  assert.deepEqual(await createPorts(readers({ fetch: (async () => new Response("{\"no\":1}", { headers: { "content-type": "application/json" } })) as typeof fetch })).probe({ host: "localhost", port: 8080, protocol: "http" }), { ok: false, reason: "not-page" });
  asked = [];
  const away = (async (input: string | URL) => { asked.push(String(input)); return redirect("https://example.com/"); }) as typeof fetch;
  assert.deepEqual(await createPorts(readers({ fetch: away })).probe({ host: "localhost", port: 8080, protocol: "http" }), { ok: false, reason: "not-page" });
  assert.equal(asked.length, 1, "a redirect that leaves loopback is not followed");
  const home = (async (input: string | URL) => {
    if (String(input) === "http://localhost:8080/") return redirect("/app/");
    return new Response("<title>App</title>", { headers: { "content-type": "text/html" } });
  }) as typeof fetch;
  assert.deepEqual(await createPorts(readers({ fetch: home })).probe({ host: "localhost", port: 8080, protocol: "http" }), { ok: true, protocol: "http", title: "App", icon: null }, "a redirect inside loopback is followed once");
  const refused = (async () => { throw new TypeError("connect ECONNREFUSED"); }) as typeof fetch;
  assert.deepEqual(await createPorts(readers({ fetch: refused })).probe({ host: "localhost", port: 1, protocol: "http" }), { ok: false, reason: "refused" });
  const slow = (async () => { const e = new Error("aborted"); e.name = "TimeoutError"; throw e; }) as typeof fetch;
  assert.deepEqual(await createPorts(readers({ fetch: slow })).probe({ host: "localhost", port: 1, protocol: "http" }), { ok: false, reason: "timeout" });
});

test("a page probe stops at 8 KiB and cancels the rest, without waiting for the end", async () => {
  let cancelled = false;
  const pageStream = new ReadableStream<Uint8Array>({
    start(stream) {
      stream.enqueue(new TextEncoder().encode("<title>Found</title>".padEnd(8192)));
    },
    pull(stream) { stream.error(new Error("the rest must not be read")); },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const fetch = async () => new Response(pageStream, { headers: { "content-type": "text/html" } });
  const answer = await createPorts(readers({ fetch })).probe({ host: "localhost", port: 8080, protocol: "http" });
  assert.deepEqual(answer, { ok: true, protocol: "http", title: "Found", icon: null });
  assert.equal(cancelled, true);
});

test("a relative redirect keeps HTTPS and the same deadline; an upgrade reports the final scheme", async () => {
  for (const protocol of ["http", "https"] as const) {
    const calls: string[] = [];
    const signals: unknown[] = [];
    const fetch: typeof globalThis.fetch = async (input, init) => {
      calls.push(String(input));
      signals.push(init?.signal);
      if (calls.length === 1) return redirect(protocol === "https" ? "/app/" : "https://localhost:8080/app/");
      return new Response("<title>App</title>", { headers: { "content-type": "text/html" } });
    };
    const reply = await createPorts(readers({ fetch })).probe({ host: "localhost", port: 8080, protocol });
    assert.deepEqual(calls, [`${protocol}://localhost:8080/`, "https://localhost:8080/app/"]);
    assert.ok(signals[0] && signals[0] === signals[1]);
    assert.deepEqual(reply, { ok: true, protocol: "https", title: "App", icon: null });
  }
});

test("through TuiBackend with no Herdr socket: list is a read at any scope, probe needs act; a remote machine and a non-loopback host are refused in words", async () => {
  assert.equal(isPortsMethod("ports.list"), true);
  assert.equal(classify("tui", PORTS_LIST_METHOD), "read");
  assert.equal(classify("tui", PORTS_PROBE_METHOD), "write");
  let sockets = 0;
  const tui = new TuiBackend({ socketPath: null, ports: createPorts(readers({ fetch: (async () => { sockets += 1; return new Response("<title>x</title>", { headers: { "content-type": "text/html" } }); }) as typeof fetch })) });
  const result = (await tui.rpc(PORTS_LIST_METHOD, {})) as { ports: unknown[] };
  assert.equal(result.ports.length, 3);
  await assert.rejects(tui.rpc(PORTS_LIST_METHOD, { host: "cloud:g:d" }), /through its own herdgate/);
  await assert.rejects(tui.rpc(PORTS_PROBE_METHOD, { host: "10.0.0.5", port: 80, protocol: "http" }), /Only a page on this machine is probed/);
  assert.equal(sockets, 0, "refused before any socket");
  const probe = (await tui.rpc(PORTS_PROBE_METHOD, { host: "127.0.0.1", port: 8080, protocol: "http" })) as { ok: boolean; title: string };
  assert.deepEqual(probe, { ok: true, protocol: "http", title: "x", icon: null });
  assert.equal(sockets, 1);
});
