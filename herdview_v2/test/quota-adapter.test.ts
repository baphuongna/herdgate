/*
 * `quota` trong adapter (adapter/quota.ts): đọc qua hàm nạp được (không chạy đọc thật), nhớ 60 giây, ép đọc
 * bằng force, timeout một lần đọc treo, máy khác thì câu chữ nói chưa đọc từ đây; module thiếu → câu chữ.
 * TuiBackend dẫn `quota` tới nó (socketPath null — không cần Herdr). use-quota.ts: bộ nhớ 60 giây thuần.
 */
import assert from "node:assert/strict";
import { createQuota } from "../adapter/quota.ts";
import { test } from "node:test";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { createQuotaReader } from "../src/lib/client/quota-reader.ts";
import type { HostQuota } from "../src/lib/protocol/quota.ts";

const DOCUMENT: HostQuota = { host: "lab", herdgate: "0.19.0", readAt: 1_800_000_000_000, accounts: [] };
const settle = () => new Promise<void>(done => setImmediate(done));

function harness(options: { raw?: unknown; hang?: boolean; fail?: boolean } = {}) {
  const calls: { herdgate: string }[] = [];
  const load = async () => ({
    readHostQuota: async (args: { herdgate: string }) => {
      calls.push(args);
      if (options.fail) throw new Error("boom");
      if (options.hang) return new Promise<unknown>(() => {});
      return options.raw ?? DOCUMENT;
    },
  });
  let clock = 1_800_000_000_000;
  const quota = createQuota({ load, now: () => clock, hostname: "lab", timeoutMs: options.hang ? 50 : 5000 });
  return { calls, quota, advance: (ms: number) => { clock += ms; } };
}

test("the document comes back, is read once per minute per machine, and force reads again", async () => {
  const h = harness();
  assert.deepEqual(await h.quota.call({}), DOCUMENT);
  await h.quota.call({});
  assert.equal(h.calls.length, 1, "inside 60 s the remembered document answers");
  h.advance(59_000);
  await h.quota.call({});
  assert.equal(h.calls.length, 1);
  h.advance(1_000);
  await h.quota.call({});
  assert.equal(h.calls.length, 2, "after 60 s the machine is read again");
  await h.quota.call({ force: true });
  assert.equal(h.calls.length, 3, "force bypasses the minute");
  assert.equal(h.calls[0].herdgate, "");
});

test("another machine is refused in words; the local machine's name is accepted", async () => {
  const h = harness();
  await assert.rejects(h.quota.call({ host: "laptop" }), (error: Error & { code?: string }) => error.code === "quota_unavailable" && /read on that machine/.test(error.message));
  assert.equal(h.calls.length, 0);
  assert.deepEqual(await h.quota.call({ host: "lab" }), DOCUMENT);
});

test("a read that never answers is an error after the timeout; a bad shape and a failing module are errors too", async () => {
  const hanging = harness({ hang: true });
  const started = Date.now();
  await assert.rejects(hanging.quota.call({}), (error: Error & { code?: string }) => error.code === "quota_unavailable" && /did not answer in 0 s/.test(error.message));
  assert.ok(Date.now() - started < 2000, "the timeout is the adapter's, not the read's");
  const shaped = harness({ raw: { online: true } });
  await assert.rejects(shaped.quota.call({}), (error: Error & { code?: string }) => error.code === "quota_unavailable" && /unknown shape/.test(error.message));
  const failing = harness({ fail: true });
  await assert.rejects(failing.quota.call({}), (error: Error & { code?: string }) => error.code === "quota_unavailable" && /failed: boom/.test(error.message));
  const unloadable = createQuota({ load: async () => { throw new Error("no file"); }, hostname: "lab" });
  await assert.rejects(unloadable.call({}), (error: Error & { code?: string }) => error.code === "quota_unavailable" && /no usage read yet/.test(error.message));
});

test("TuiBackend answers `usage.quota` through the injected reader without a Herdr socket", async () => {
  const h = harness();
  const tui = new TuiBackend({ socketPath: null, quota: h.quota });
  const raw = await tui.rpc("usage.quota", { host: "lab" });
  assert.deepEqual(raw, DOCUMENT);
  assert.equal(h.calls.length, 1);
});

test("the reader remembers a machine for 60 s and shares one in-flight read", async () => {
  let clock = 0;
  const reads: string[] = [];
  let release: (quota: HostQuota) => void = () => {};
  const reader = createQuotaReader(async host => {
    reads.push(host);
    if (reads.length === 1) return new Promise<HostQuota>(resolve => { release = resolve; });
    return { ...DOCUMENT, host };
  }, { now: () => clock, cacheMs: 60_000 });
  const first = reader.load("lab");
  const second = reader.load("lab");
  assert.equal(reads.length, 1, "one in-flight read per machine");
  release({ ...DOCUMENT, host: "lab" });
  assert.equal((await first).host, "lab");
  assert.equal((await second).host, "lab");
  clock = 59_000;
  await reader.load("lab");
  assert.equal(reads.length, 1, "fresh inside the minute");
  clock = 60_000;
  await reader.load("lab");
  assert.equal(reads.length, 2, "read again after the minute");
  await reader.load("lab", true);
  assert.equal(reads.length, 3, "force reads");
  await settle();
});

test("the browser's \"local\" is this machine: read here, remembered under the hostname", async () => {
  let reads = 0;
  const quota = createQuota({ hostname: "lab", load: async () => ({ readHostQuota: async () => { reads += 1; return { ...DOCUMENT, host: "lab" }; } }) });
  const first = await quota.call({ host: "local" });
  const again = await quota.call({ host: "local" });
  assert.equal(first.host, "lab");
  assert.equal(again.host, "lab");
  assert.equal(reads, 1, "one read, then the 60 s memory");
  assert.equal((await quota.call({ host: "other" }).catch((error: unknown) => (error as { code: string }).code)), "quota_unavailable");
});
