/*
 * Real Cloud Gate + real WebSocket end-to-end tests for chunked `fs.*` AND backward compatibility
 * with remote hosts running an older herdgate adapter (pre-ticket-22, lacking `fs.writeChunk` /
 * `fs.readBinary` and still bound by `MAX_FRAME_BYTES = 262144`).
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import WS from "ws";
import { HerdviewCore } from "../adapter/core.ts";
import { createFs } from "../adapter/fs.ts";
import { AdapterError } from "../adapter/types.ts";
import { createCloudPairing, type PairState } from "../src/lib/client/cloudPairing.ts";
import { cloudOpener } from "../src/lib/client/cloudTransport.ts";
import type { HostSession } from "../src/lib/client/hosts.ts";
import { Session } from "../src/lib/client/session.ts";
import { MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import { listDirectory, readFileBinary, readFileText, writeFileText } from "../src/ui/files/useFiles.ts";
import { localCloud } from "./fixtures/cloud-local.ts";
import { FakeBackend, until } from "./helpers.ts";

const waitFor = (predicate: () => boolean) => until(predicate, 5_000);

async function connectViaCloud(
  t: test.TestContext,
  rpcHandler: (method: string, params: Record<string, unknown> | undefined) => Promise<unknown>,
) {
  const f = await localCloud();
  const tui = new FakeBackend("tui");
  tui.rpcHandler = rpcHandler;
  const core = new HerdviewCore({ backends: [tui] });
  await f.startHost(true, core);

  const session = new Session();
  const sockets: WS[] = [];
  const sentFrameSizes: number[] = [];
  const closeCodes: number[] = [];
  const flows: ReturnType<typeof createCloudPairing>[] = [];

  const mkSocket = (url: string, track: boolean) => {
    const ws = new WS(url);
    ws.on("error", () => {});
    if (track) {
      ws.on("close", (code) => closeCodes.push(code));
      const origSend = ws.send.bind(ws);
      ws.send = ((data: Parameters<WS["send"]>[0], ...rest: unknown[]) => {
        sentFrameSizes.push(Buffer.byteLength(typeof data === "string" ? data : String(data)));
        return (origSend as (...a: unknown[]) => void)(data, ...rest);
      }) as WS["send"];
    }
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };

  t.after(async () => {
    session.disconnect();
    for (const flow of flows) flow.close();
    for (const ws of sockets) ws.terminate();
    await f.close();
  });

  let pairState: PairState | undefined;
  const flow = createCloudPairing(f.endpoint, (s) => { pairState = s; }, { socket: (url) => mkSocket(url, false) });
  flows.push(flow);
  f.loadOwner(flow);
  await waitFor(() => pairState?.stage === "choose");
  flow.pair(f.roomId, "Old-adapter test device", "act");
  await waitFor(() => pairState?.stage === "paired");
  const device = flow.takeDevice()!;

  session.connect(f.endpoint, null, cloudOpener(device, {
    retryMs: () => 200,
    socket: (url) => mkSocket(url, true),
  }));
  await waitFor(() => session.state.status === "online" && session.state.hello?.scope === "act" && session.state.workspaces.length > 0);

  const hostSession = {
    rpc: (backend: "tui" | "hc", method: string, params?: Record<string, unknown>) => session.rpc(backend, method, params),
  } as unknown as HostSession;

  return { hostSession, session, sentFrameSizes, closeCodes };
}

test("Cloud Gate + old-adapter remote host (no fs.writeChunk / fs.readBinary): auto-fallback <=240 KiB, pre-block >240 KiB without WS 1009", { timeout: 25_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-old-adapter-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "small.txt"), "hello old host\n");
  writeFileSync(join(dir, "medium.txt"), "x".repeat(10));
  writeFileSync(join(dir, "big.txt"), "x".repeat(10));

  const realFs = createFs({ listWorktrees: async () => ({ worktrees: [{ path: dir }] }) });
  const seenMethods: string[] = [];

  // Simulate an older herdgate host (e.g. 0.17.2) whose HerdviewCore rejects fs.writeChunk and
  // fs.readBinary with `unknown_method` and returns legacy non-paginated fs.list / fs.read shapes.
  const { hostSession, sentFrameSizes, closeCodes } = await connectViaCloud(t, async (method, params) => {
    seenMethods.push(method);
    if (method === "session.snapshot") {
      return { snapshot: { workspaces: [{ workspace_id: "w1", label: "Old" }], tabs: [], panes: [] } };
    }
    if (method === "fs.writeChunk" || method === "fs.readBinary") {
      throw new AdapterError("unknown_method", method);
    }
    if (method === "fs.list") {
      const res = (await realFs.call(method, params)) as { entries: unknown[]; truncated: boolean };
      return { entries: res.entries, truncated: res.truncated };
    }
    if (method === "fs.read") {
      const res = (await realFs.call(method, params)) as { text: string; size: number; mtimeMs: number };
      return { text: res.text, size: res.size, mtimeMs: res.mtimeMs };
    }
    if (method.startsWith("fs.")) return await realFs.call(method, params);
    return { ok: true };
  });

  // 1. Legacy list & read work unchanged through Cloud Gate.
  const listed = await listDirectory(hostSession, dir, "");
  assert.ok(listed.entries.some((e) => e.name === "small.txt"));
  const read = await readFileText(hostSession, dir, "small.txt");
  assert.equal(read.text, "hello old host\n");

  // 2. 200 KiB write (> 180 KiB inline threshold, <= 240 KiB safe old-adapter cap):
  // tries fs.writeChunk -> gets unknown_method -> falls back to fs.write -> writes to disk cleanly!
  const mediumOpened = await readFileText(hostSession, dir, "medium.txt");
  const mediumText = "M".repeat(200 * 1024);
  const writtenMedium = await writeFileText(hostSession, dir, "medium.txt", mediumText, mediumOpened.mtimeMs, false);
  assert.equal(writtenMedium.size, 200 * 1024);
  assert.equal(readFileSync(join(dir, "medium.txt"), "utf8"), mediumText);
  assert.ok(seenMethods.includes("fs.writeChunk"), "client probed fs.writeChunk first");
  assert.ok(seenMethods.includes("fs.write"), "client fell back to fs.write");

  // 3. 300 KiB write (> 240 KiB safe cap):
  // tries fs.writeChunk -> gets unknown_method -> pre-blocked cleanly with fs_old_adapter -> ZERO 1009!
  const bigOpened = await readFileText(hostSession, dir, "big.txt");
  const bigText = "B".repeat(300 * 1024);
  await assert.rejects(
    () => writeFileText(hostSession, dir, "big.txt", bigText, bigOpened.mtimeMs, false),
    (err: unknown) => (err as { code?: string })?.code === "fs_old_adapter",
    "oversized write to old adapter is pre-blocked with fs_old_adapter",
  );
  assert.equal(readFileSync(join(dir, "big.txt"), "utf8"), "x".repeat(10), "disk file untouched");

  // 4. Binary preview on old adapter fails cleanly with fs_old_adapter (not raw unknown_method).
  await assert.rejects(
    () => readFileBinary(hostSession, dir, "small.txt"),
    (err: unknown) => (err as { code?: string })?.code === "fs_old_adapter",
  );

  // 5. Proof: NO frame ever exceeded MAX_FRAME_BYTES, WS NEVER closed (no 1009), session still alive!
  assert.deepEqual(closeCodes, [], `device WS stayed open (no 1009): ${JSON.stringify(closeCodes)}`);
  assert.ok(
    sentFrameSizes.every((n) => n <= MAX_FRAME_BYTES),
    `every outgoing WS frame <= ${MAX_FRAME_BYTES}: max=${Math.max(...sentFrameSizes)}`,
  );
  const afterRead = await readFileText(hostSession, dir, "small.txt");
  assert.equal(afterRead.text, "hello old host\n", "Cloud Gate session remains healthy after pre-block");
});

test("Cloud Gate + new chunked adapter: 360 KiB text round-trip and 250 KiB binary read stay under MAX_FRAME_BYTES", { timeout: 25_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-new-adapter-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const binPayload = Buffer.alloc(250 * 1024);
  binPayload.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  for (let i = 8; i < binPayload.length; i++) binPayload[i] = i & 0xff;
  writeFileSync(join(dir, "pic.png"), binPayload);
  writeFileSync(join(dir, "large.ts"), "init\n");

  const realFs = createFs({ listWorktrees: async () => ({ worktrees: [{ path: dir }] }) });

  const { hostSession, sentFrameSizes, closeCodes } = await connectViaCloud(t, async (method, params) => {
    if (method === "session.snapshot") {
      return { snapshot: { workspaces: [{ workspace_id: "w1", label: "New" }], tabs: [], panes: [] } };
    }
    if (method.startsWith("fs.")) return await realFs.call(method, params);
    return { ok: true };
  });

  const opened = await readFileText(hostSession, dir, "large.ts");
  const bigText = `${"export const row = 'hello\\nworld';\n".repeat(10_500)}`;
  assert.ok(Buffer.byteLength(bigText) > 350 * 1024);

  const written = await writeFileText(hostSession, dir, "large.ts", bigText, opened.mtimeMs, false);
  assert.equal(written.size, Buffer.byteLength(bigText));
  const readBack = await readFileText(hostSession, dir, "large.ts");
  assert.equal(readBack.text, bigText);

  const bin = await readFileBinary(hostSession, dir, "pic.png");
  assert.equal(bin.mime, "image/png");
  assert.equal(bin.truncated, false);
  assert.equal(Buffer.from(bin.base64, "base64").equals(binPayload), true);

  assert.deepEqual(closeCodes, [], `no WS close during chunked transfer: ${JSON.stringify(closeCodes)}`);
  assert.ok(
    sentFrameSizes.every((n) => n <= MAX_FRAME_BYTES),
    `every Cloud Gate WS frame <= ${MAX_FRAME_BYTES}: max=${Math.max(...sentFrameSizes)}`,
  );
});
