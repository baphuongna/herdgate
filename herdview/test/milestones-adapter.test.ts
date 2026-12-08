// O9-5: adapter gộp hai nguồn của MÁY NÀY thành một chỉ mục mốc — plugin `milestoneIndex()` qua hàng đợi
// của `subagents.ts`, và kho phát hành đọc bằng `readReleaseStore()`. Những gì file này ghim:
//   • nguồn Agents chết (không socket/không plugin) KHÔNG làm mất dòng phát hành, và ngược lại;
//   • bundle cũ thiếu `milestoneIndex` → `subagents_unavailable`, không phải một trang rỗng;
//   • `hostId` theo đúng thứ tự env → /etc/machine-id → hostname, và giống thô không lọt ra;
//   • `milestone.list` trả lời được khi KHÔNG có socket Herdr (route đứng trước mọi `#connect()`);
//   • `milestone.write` / `milestone.run` → `unknown_method`; tham số sai → `invalid`.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { createMilestones, hostIdSource, type MilestonesOptions } from "../adapter/milestones.ts";
import { createSubagents, type PluginModules } from "../adapter/subagents.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { AdapterError } from "../adapter/types.ts";
import { classify } from "../src/lib/protocol/hv.ts";
import { hostIdOf, toMilestonePage, type MilestoneListResult } from "../src/lib/protocol/milestones.ts";

const COMMIT = "595dceb141a038788efa5578fa73f428de97f50c";
const RELEASE_ID = `rel_${COMMIT.slice(0, 7)}_0.16.11`;
const WF = "7d1a0a52-0000-4000-8000-000000000001";
const W1 = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
const R1 = "3711595e-c865-431a-94aa-e63acde63758";

/** Một mốc Agents như `milestoneIndex()` của plugin trả về. */
const agentRows = () => [
  { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: `request:${R1}`, workflowId: WF, workerId: W1, requestId: R1, sourceRef: COMMIT, status: "reply", label: null, cwd: "/home/someone/repo" },
  { at: Date.parse("2026-12-06T02:00:00.000Z"), kind: "verdict", id: `verdict:${R1}`, workflowId: WF, workerId: W1, requestId: R1, sourceRef: null, status: "accept", label: null, note: "SECRET NOTE" },
];

/** Một bản ghi phát hành đúng hình dạng kho (đủ 9 nhánh bằng chứng). */
function releaseRecord(extra: object = {}) {
  const step = (name: string, at: string) => name.startsWith("package/")
    ? { step: "package", status: "pass", at, durationMs: 1, expected: null, observed: null, source: { kind: "suite", ref: name.slice(8) }, note: null, facts: {} }
    : { step: name, status: "pass", at, durationMs: 1, expected: null, observed: null, source: { kind: "git", ref: COMMIT }, note: null, facts: {} };
  return {
    schema: "herdgate.release-proof.v1", releaseId: RELEASE_ID,
    repo: { origin: null, commit: COMMIT, tag: "v0.16.11", package: "herdgate", version: "0.16.11" },
    firstRecordedAt: "2026-12-05T00:00:00.000Z", updatedAt: "2026-12-07T00:00:00.000Z",
    steps: [step("bump", "2026-12-05T00:01:00.000Z"), step("tag", "2026-12-05T00:02:00.000Z"), step("package", "2026-12-05T00:03:00.000Z"),
      step("package/root-unit", "2026-12-05T00:04:00.000Z"), step("package/herdview-unit", "2026-12-05T00:05:00.000Z"),
      step("package/verify-full", "2026-12-05T00:06:00.000Z"), step("registry", "2026-12-05T00:07:00.000Z"),
      step("deploy", "2026-12-05T00:08:00.000Z"), step("probe", "2026-12-05T00:09:00.000Z")],
    deploys: [{ deployId: "prod@4821", environment: "prod", at: "2026-12-05T00:10:00.000Z", unit: "herdgate.service", facts: {},
      ownerApproval: { by: "owner", at: "2026-12-05T00:11:00.000Z", note: "ok" }, rollbackOf: null, probe: "pass" }],
    ...extra,
  };
}

/** Một thư mục kho phát hành tạm (ngoài repo). */
function storeDir(t: { after: (fn: () => void) => void }, records: object[] = [releaseRecord()]): { env: NodeJS.ProcessEnv } {
  const dir = mkdtempSync(join(tmpdir(), "hg-milestones-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(dir, { recursive: true });
  for (const record of records) {
    const file = record as { releaseId: string };
    writeFileSync(join(dir, `${file.releaseId}.json`), JSON.stringify(record));
  }
  return { env: envWith(dir) };
}

const ENV = { HERDGATE_HOST_ID: "unit-test-host", HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent-records-dir" };
/** Cùng host, kho khác: `ENV` + thư mục tạm. */
const envWith = (dir: string): NodeJS.ProcessEnv => ({ ...ENV, HERDGATE_RELEASE_RECORDS_DIR: dir });
const make = (options: Partial<MilestonesOptions> = {}) =>
  createMilestones({ agents: null, env: ENV, machineId: () => null, hostName: () => "unit-host", now: () => Date.parse("2026-12-08T00:00:00.000Z"), ...options });

describe("createMilestones", () => {
  test("gộp mốc Agents với mốc phát hành: mới nhất trước, một hostId, một asOf, dòng là whitelist", async (t) => {
    const { env } = storeDir(t);
    const ms = make({ agents: { milestoneIndex: async () => ({ rows: agentRows(), source: { workers: 1, reports: 270, skipped: 0 } }) }, env });
    const page = await ms.call("milestone.list", {}) as MilestoneListResult;
    assert.equal(page.ok, true);
    if (!page.ok) return;
    // 2 mốc Agents + 1 recorded + 9 bằng chứng + 1 deploy + 1 duyệt.
    assert.equal(page.rows.length, 14);
    assert.equal(page.rows[0]!.kind, "verdict", "mới nhất trước");
    assert.deepEqual(page.rows.map((row) => row.at), [...page.rows.map((row) => row.at)].sort().reverse(), "at giảm dần");
    assert.deepEqual(new Set(page.rows.map((row) => row.hostId)), new Set([hostIdOf("unit-test-host")]));
    assert.equal(page.asOf, "2026-12-08T00:00:00.000Z");
    assert.deepEqual(page.source, { agents: { workers: 1, reports: 270, skipped: 0 }, release: { records: 1, skipped: 0, missing: 0 } });
    assert.doesNotMatch(JSON.stringify(page.rows), /SECRET|someone|\/home\/|tmp/, "không note, không đường dẫn");
    // 11 khoá cố định + `environment` khi mốc có môi trường.
    for (const row of page.rows) {
      const allowed = row.environment === undefined || row.environment === null
        ? ["at", "kind", "id", "hostId", "workflowId", "workerId", "requestId", "releaseId", "sourceRef", "status", "label"]
        : ["at", "kind", "id", "hostId", "workflowId", "workerId", "requestId", "releaseId", "sourceRef", "status", "label", "environment"];
      assert.deepEqual(Object.keys(row).sort(), [...allowed].sort(), `${row.kind}: đúng bộ khoá của §4`);
    }
    // `toMilestonePage` đọc lại chính câu trả lời ấy: mọi dòng đi qua, `nextCursor` null khi hết.
    const round = toMilestonePage(JSON.parse(JSON.stringify(page)));
    assert.equal(round.ok && round.rows.length, page.rows.length);
    assert.equal(round.ok && round.nextCursor, null);
  });

  test("nguồn Agents chết không làm mất dòng phát hành; kho thiếu không làm mất dòng Agents", async (t) => {
    const { env: storeEnv } = storeDir(t);
    const reasons: string[] = [];
    const agentsDown = make({ agents: { milestoneIndex: async () => { throw new AdapterError("subagents_unavailable", "Herdgate Agents has no state for this Herdr session yet"); } }, env: storeEnv, log: (line) => reasons.push(line) });
    const page = await agentsDown.call("milestone.list", {}) as MilestoneListResult;
    assert.equal(page.ok, true);
    if (!page.ok) return;
    assert.equal(page.rows.length, 12, "1 ghi + 9 bằng chứng + deploy + duyệt");
    assert.deepEqual(page.source.agents, { workers: 0, reports: 0, skipped: 0 }, "nguồn Agents rỗng, không phải cả trang");
    assert.ok(reasons.some((line) => /milestones agents/.test(line)), "lý do vào log của máy, không vào câu trả lời");
    assert.doesNotMatch(JSON.stringify(page), /Herdgate Agents has no state/, "lý do nội bộ không đi lên thiết bị");

    const noStore = make({ agents: { milestoneIndex: async () => ({ rows: agentRows(), source: { workers: 1, reports: 3, skipped: 0 } }) }, env: { ...ENV, HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent/herdgate" } });
    const page2 = await noStore.call("milestone.list", {}) as MilestoneListResult;
    assert.equal(page2.ok, true);
    if (!page2.ok) return;
    assert.deepEqual(page2.rows.map((row) => row.kind), ["verdict", "request"], "chỉ mốc Agents");
    assert.deepEqual(page2.source.release, { records: 0, skipped: 0, missing: 1 }, "kho thiếu được đếm, màn nói 'chưa có nguồn'");
  });

  test("bundle cũ thiếu `milestoneIndex` → subagents_unavailable, không phải trang rỗng", async () => {
    const modules: PluginModules = {
      client: () => ({}),
      paths: async () => ({ config: "/c", state: "/s" }),
      Store: class { close() {} },
      databasePath: (state) => `${state}/workers.sqlite`,
      controller: () => ({ status: async () => ({ online: true }), run: async () => ({ ok: true }), report: async () => ({}), history: async () => ({}) }),
    };
    const subagents = createSubagents({ socketPath: "/tmp/sock", load: async () => modules });
    assert.equal(typeof subagents.milestoneIndex, "function");
    await assert.rejects(subagents.milestoneIndex(), (error: unknown) =>
      error instanceof AdapterError && error.code === "subagents_unavailable" && /no milestone index yet: install the new bundle/.test(error.message));
    // Cha (mutant Q16 sống 08/12): lỗi đó phải đi QUA `milestone.list` thành lỗi — màn nói "cần cài bản mới" —
    // không bị adapter nuốt thành một trang rỗng trông như "máy này không có mốc".
    const oldBundle = make({ agents: subagents, env: { ...ENV, HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent/herdgate" } });
    await assert.rejects(oldBundle.call("milestone.list", {}), (error: unknown) =>
      error instanceof AdapterError && error.code === "subagents_unavailable" && /no milestone index yet: install the new bundle/.test(error.message),
      "bundle cũ là lỗi của `milestone.list`, không phải trang rỗng");
    // Có hàm thì nó đi qua hàng đợi như mọi lệnh khác, và một lỗi không chặn lời gọi sau.
    let fail = true;
    const seen: unknown[] = [];
    const withIndex: PluginModules = { ...modules, controller: () => ({
      status: async () => ({ online: true }), run: async () => ({ ok: true }), report: async () => ({}), history: async () => ({}),
      milestoneIndex: () => { seen.push("call"); if (fail) { fail = false; throw new Error("registry locked"); } return { rows: [], source: { workers: 0, reports: 7, skipped: 0 } }; },
    }) };
    const api = createSubagents({ socketPath: "/tmp/sock", load: async () => withIndex });
    await assert.rejects(api.milestoneIndex(), (error: unknown) => error instanceof AdapterError && error.code === "subagents_refused");
    assert.deepEqual(await api.milestoneIndex(), { rows: [], source: { workers: 0, reports: 7, skipped: 0 } });
    assert.deepEqual(seen, ["call", "call"]);
    // Không socket: câu trả lời giống `agents.*` — `subagents_unavailable`, không phải TypeError.
    await assert.rejects(createSubagents({ socketPath: null, load: async () => modules }).milestoneIndex(),
      (error: unknown) => error instanceof AdapterError && error.code === "subagents_unavailable");
  });

  test("lọc, cắt trang qua adapter: cursor đi tiếp không lặp, limit có trần, since/until theo at", async (t) => {
    const { env } = storeDir(t);
    const ms = make({ agents: { milestoneIndex: async () => ({ rows: agentRows(), source: { workers: 1, reports: 2, skipped: 0 } }) }, env });
    const first = await ms.call("milestone.list", { limit: 5 }) as MilestoneListResult;
    assert.equal(first.ok && first.rows.length, 5);
    if (!first.ok) return;
    const second = await ms.call("milestone.list", { limit: 5, cursor: first.nextCursor }) as MilestoneListResult;
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.nextCursor !== null, true);
    const ids = new Set([...first.rows, ...second.rows].map((row) => row.id));
    assert.equal(ids.size, 10, "hai trang không tráo dòng");
    const all = await ms.call("milestone.list", { limit: 200 }) as MilestoneListResult;
    assert.equal(all.ok && all.rows.length, 14);
    assert.equal(all.ok && all.nextCursor, null);
    const onlyRelease = await ms.call("milestone.list", { kind: "release.proof" }) as MilestoneListResult;
    assert.equal(onlyRelease.ok && onlyRelease.rows.length, 9);
    const onlyRequest = await ms.call("milestone.list", { requestId: R1 }) as MilestoneListResult;
    assert.deepEqual(onlyRequest.ok && onlyRequest.rows.map((row) => row.kind), ["verdict", "request"], "lọc đúng id, cả hai nguồn cùng bộ ba id");
    const onlyReleaseId = await ms.call("milestone.list", { releaseId: RELEASE_ID }) as MilestoneListResult;
    assert.equal(onlyReleaseId.ok && onlyReleaseId.rows.length, 12);
    const window = await ms.call("milestone.list", { since: "2026-12-05T00:10:00.000Z", until: "2026-12-06T01:00:00.000Z" }) as MilestoneListResult;
    assert.deepEqual(window.ok && window.rows.map((row) => row.id), [`request:${R1}`, `release.approval:${RELEASE_ID}:prod@4821`, `release.deploy:${RELEASE_ID}:prod@4821`], "since/until bao gồm hai đầu");
  });

  test("tham số sai → invalid, không kẹp im lặng, và không đọc nguồn nào", async () => {
    let reads = 0;
    const ms = make({ agents: { milestoneIndex: async () => { reads += 1; return { rows: agentRows(), source: {} }; } }, env: ENV });
    for (const params of [{ limit: 0 }, { limit: 201 }, { kind: "nope" }, { releaseId: "x" }, { cursor: "abc" }, { since: "now" }, { workerId: "../x" }]) {
      assert.deepEqual(await ms.call("milestone.list", params), { ok: false, error: "invalid" }, JSON.stringify(params));
    }
    assert.equal(reads, 0, "biên server chặn trước khi chạm nguồn");
  });

  test("mỗi lần gọi đọc lại nguồn (không cache) — chỉ mục là cảnh của nguồn, không phải ảnh chụp cũ", async () => {
    let n = 0;
    const ms = make({ agents: { milestoneIndex: async () => { n += 1; return { rows: n === 1 ? agentRows() : [], source: { workers: 0, reports: n, skipped: 0 } }; } }, env: ENV });
    const once = await ms.call("milestone.list", {}) as MilestoneListResult;
    assert.equal(once.ok && once.rows.length, 2);
    const twice = await ms.call("milestone.list", {}) as MilestoneListResult;
    assert.equal(twice.ok && twice.rows.length, 0, "nguồn đã đổi thì chỉ mục đổi theo");
    assert.equal(twice.ok && twice.source.agents.reports, 2);
  });
});

describe("hostIdSource", () => {
  test("HERDGATE_HOST_ID → /etc/machine-id → hostname; giống thô không đi ra dưới dạng hostId", async () => {
    assert.equal(hostIdSource({ env: { HERDGATE_HOST_ID: " from-env " }, machineId: () => "from-machine", hostName: () => "from-host" }), "from-env");
    assert.equal(hostIdSource({ env: {}, machineId: () => " 4c4c4544-0038-3510 \n", hostName: () => "from-host" }), "4c4c4544-0038-3510");
    assert.equal(hostIdSource({ env: {}, machineId: () => null, hostName: () => "from-host" }), "from-host");
    assert.equal(hostIdSource({ env: { HERDGATE_HOST_ID: "   " }, machineId: () => "machine", hostName: () => "host" }), "machine", "env rỗng không phải một lựa chọn");
    // Máy không có giống nào: nói lỗi cấu hình, không bịa 16 hex.
    assert.throws(() => createMilestones({ agents: null, env: {}, machineId: () => null, hostName: () => "" }), (error: unknown) =>
      error instanceof AdapterError && error.code === "milestones_unavailable" && /HERDGATE_HOST_ID/.test(error.message));
  });

  test("hostId không chứa giống thô, và hai máy khác nhau không trùng", async () => {
    const a = await make({ env: { HERDGATE_HOST_ID: "laptop-work-42", HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent" }, agents: { milestoneIndex: async () => ({ rows: agentRows(), source: {} }) } }).call("milestone.list", {}) as MilestoneListResult;
    const b = await make({ env: { HERDGATE_HOST_ID: "desktop-home-7", HERDGATE_RELEASE_RECORDS_DIR: "/nonexistent" }, agents: { milestoneIndex: async () => ({ rows: agentRows(), source: {} }) } }).call("milestone.list", {}) as MilestoneListResult;
    assert.equal(a.ok && b.ok, true);
    if (!a.ok || !b.ok) return;
    assert.match(a.rows[0]!.hostId, /^[0-9a-f]{16}$/);
    assert.doesNotMatch(JSON.stringify(a.rows), /laptop-work-42/);
    assert.notEqual(a.rows[0]!.hostId, b.rows[0]!.hostId);
  });
});

describe("TuiBackend — route", () => {
  const fakeAgents = (rows: object[]) => {
    const seen: string[] = [];
    return {
      seen,
      call: async (method: string) => { seen.push(method); return {}; },
      milestoneIndex: async () => { seen.push("milestoneIndex"); return { rows, source: { workers: 1, reports: 1, skipped: 0 } }; },
    };
  };

  test("milestone.list trả lời được khi KHÔNG có socket Herdr: route đứng trước mọi lời gọi Herdr", async () => {
    const agents = fakeAgents(agentRows());
    const backend = new TuiBackend({ socketPath: null, subagents: agents, milestones: undefined, releaseEnv: ENV } as never);
    const out = await backend.rpc("milestone.list", { limit: 5 }) as MilestoneListResult;
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.rows.length, 2);
    assert.deepEqual(agents.seen, ["milestoneIndex"], "chỉ nguồn Agents, không có `#connect()` nào");
    // Một method của Herdr thì vẫn phải có socket — route này không mở đường cho thứ khác.
    await assert.rejects(backend.rpc("pane.list", {}), (error: unknown) => error instanceof AdapterError && error.code === "socket");
  });

  test("milestone.write / milestone.run không phải method đọc: `unknown_method`, và không chạm nguồn nào", async () => {
    const agents = fakeAgents(agentRows());
    const backend = new TuiBackend({ socketPath: null, subagents: agents, releaseEnv: ENV } as never);
    assert.equal(classify("tui", "milestone.list"), "read", "cổng scope: đọc");
    assert.equal(classify("tui", "milestone.write"), "unknown");
    assert.equal(classify("tui", "milestone.run"), "unknown");
    assert.deepEqual(agents.seen, []);
  });

  test("nguồn Agents vắng (backend không có milestoneIndex) vẫn trả mốc phát hành", async (t) => {
    const { env } = storeDir(t);
    const backend = new TuiBackend({ socketPath: null, releaseEnv: env } as never);
    const out = await backend.rpc("milestone.list", {}) as MilestoneListResult;
    assert.equal(out.ok, true);
    if (!out.ok) return;
    assert.equal(out.rows.length, 12, "mốc phát hành vẫn còn nguyên");
    assert.deepEqual(out.source.agents, { workers: 0, reports: 0, skipped: 0 });
  });
});
