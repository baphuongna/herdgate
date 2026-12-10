// `milestone.list` phía thuần (O9-5, D13): dựng mốc từ một bản ghi phát hành, gộp với mốc Agents, sắp
// mới nhất trước, lọc, cắt trang bằng con trỏ keyset, và `hostId` không mang giống thô. Những gì file
// này ghim, ngoài danh sách trường:
//   • `at` chỉ là giờ ai đó đã ghi — bản ghi thiếu `at` thì không có dòng, không lấy `Date.now()`;
//   • `release.proof` lấy bằng chứng MỚI NHẤT của mỗi nhãn, và đủ 9 nhãn (6 bước + 3 suite);
//   • không deploy → không dòng deploy; không `ownerApproval` → không dòng duyệt (không bịa);
//   • con trỏ keyset chịu được một mốc mới chèn giữa hai trang (khác `review-index.mjs`), và không có
//     lỗi "unknown cursor";
//   • dòng là whitelist 11 khoá + `environment`, không đường dẫn, không `note`, không reply;
//   • `hostId` là 16 hex của SHA-256 giống, giống thô không xuất hiện trong đầu ra.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  AGENT_KINDS, DEFAULT_MILESTONE_LIMIT, MAX_MILESTONE_LIMIT, MILESTONE_KINDS, MILESTONE_READ_METHODS,
  cursorOf, hostIdOf, isMilestoneMethod, mergeMilestones, milestonesOfRelease, pageMilestones, parseMilestoneCall,
  toMilestonePage, skippedDeploys, type MilestoneCall, type MilestoneRow,
} from "../src/lib/protocol/milestones.ts";
import type { ReleaseRecord } from "../src/lib/protocol/release.ts";

const HOST = "0123456789abcdef";
const COMMIT = "595dceb141a038788efa5578fa73f428de97f50c";
const RELEASE_ID = `rel_${COMMIT.slice(0, 7)}_0.16.11`;
const AT = (iso: string) => iso;

/** Một bản ghi phát hành đã whitelist, đủ 9 nhánh bằng chứng (mỗi nhánh một mục). */
function record(extra: Partial<ReleaseRecord> = {}): ReleaseRecord {
  const step = (label: string, at: string, status: "pass" | "fail" | "pending" | "skipped" = "pass") => {
    if (label.startsWith("package/")) {
      return { step: "package" as const, status, at, durationMs: 1200, expected: null, observed: null,
        source: { kind: "suite" as const, ref: label.slice("package/".length) }, note: "/home/someone/repo note", facts: {} };
    }
    return { step: label as ReleaseRecord["steps"][number]["step"], status, at, durationMs: 900, expected: null, observed: null,
      source: { kind: "git" as const, ref: COMMIT }, note: null, facts: {} };
  };
  // Bằng chứng CŨ và MỚI ở hai nhãn: chỉ mục phải lấy mục mới, không lấy mục cũ.
  const steps = [
    step("bump", AT("2026-12-06T01:00:00.000Z")), step("bump", AT("2026-12-07T01:00:00.000Z")),
    step("tag", AT("2026-12-06T01:01:00.000Z")),
    step("package", AT("2026-12-06T01:02:00.000Z")),
    step("package/root-unit", AT("2026-12-06T01:03:00.000Z")),
    step("package/herdview-unit", AT("2026-12-06T01:04:00.000Z")),
    step("package/verify-full", AT("2026-12-06T01:05:00.000Z"), "fail"),
    step("registry", AT("2026-12-06T01:06:00.000Z")),
    step("deploy", AT("2026-12-06T01:07:00.000Z")),
    step("probe", AT("2026-12-06T01:08:00.000Z")),
  ];
  return {
    schema: "herdgate.release-proof.v1",
    releaseId: RELEASE_ID,
    repo: { origin: "https://example.test/repo", commit: COMMIT, tag: "v0.16.11", package: "herdgate", version: "0.16.11" },
    firstRecordedAt: AT("2026-12-06T00:59:00.000Z"),
    updatedAt: AT("2026-12-07T01:00:00.000Z"),
    steps,
    deploys: [],
    ...extra,
  } as ReleaseRecord;
}

test("một bản ghi phát hành cho mốc ghi + 9 nhánh bằng chứng, mỗi nhãn lấy mục MỚI NHẤT, không mốc nào bịa", () => {
  const rows = milestonesOfRelease(record());
  const labels = rows.filter((row) => row.kind === "release.proof").map((row) => row.label);
  assert.deepEqual(labels, ["bump", "tag", "package", "package/root-unit", "package/herdview-unit", "package/verify-full", "registry", "deploy", "probe"], "đủ 9 nhãn, đúng thứ tự §3");
  const bump = rows.find((row) => row.label === "bump");
  assert.equal(bump?.at, "2026-12-07T01:00:00.000Z", "bằng chứng mới nhất của nhãn, không phải mục đầu tiên");
  assert.deepEqual(rows.map((row) => row.kind).filter((kind) => kind !== "release.proof"), ["release.recorded"], "chưa deploy → không dòng deploy, chưa duyệt → không dòng duyệt");
  const recorded = rows[0];
  assert.deepEqual(recorded, { at: "2026-12-06T00:59:00.000Z", kind: "release.recorded", id: `release.recorded:${RELEASE_ID}:${RELEASE_ID}`,
    workflowId: null, workerId: null, requestId: null, releaseId: RELEASE_ID, sourceRef: COMMIT, status: "failed", label: null });
  assert.doesNotMatch(JSON.stringify(rows), /someone|repo note|http/, "không đường dẫn, không note");
});

test("deploy và phê duyệt: mỗi lần deploy một mốc riêng (id theo deployId, không theo môi trường), duyệt thiếu `at` thì không có dòng", () => {
  const deploys = [
    { deployId: "gate@2574867", environment: "prod", at: AT("2026-12-06T02:00:00.000Z"), unit: "herdgate.service", facts: {}, ownerApproval: { by: "owner", at: AT("2026-12-06T02:05:00.000Z"), note: "ok" }, rollbackOf: null, probe: "pass" as const },
    { deployId: "gate@2574868", environment: "prod", at: AT("2026-12-06T03:00:00.000Z"), unit: "herdgate.service", facts: {}, ownerApproval: null, rollbackOf: null, probe: "pending" as const },
  ];
  const rows = milestonesOfRelease(record({ deploys }));
  const deployRows = rows.filter((row) => row.kind === "release.deploy");
  assert.deepEqual(deployRows.map((row) => row.id), [`release.deploy:${RELEASE_ID}:gate@2574867`, `release.deploy:${RELEASE_ID}:gate@2574868`], "hai lần deploy cùng môi trường = hai mốc");
  assert.deepEqual(deployRows.map((row) => [row.status, row.label, row.environment]), [["pass", "prod", "prod"], ["pending", "prod", "prod"]]);
  const approvalRows = rows.filter((row) => row.kind === "release.approval");
  assert.deepEqual(approvalRows.map((row) => [row.id, row.status, row.at]), [[`release.approval:${RELEASE_ID}:gate@2574867`, "owner", "2026-12-06T02:05:00.000Z"]], "chỉ lần deploy có duyệt mới có dòng duyệt");
  // Bản ghi thật trên máy này có 1 deploy, 0 ownerApproval: đúng 0 dòng duyệt.
  assert.deepEqual(milestonesOfRelease(record({ deploys: [{ ...deploys[1]!, ownerApproval: null }] })).filter((row) => row.kind === "release.approval"), []);
  // `at` không phải ISO → không phải mốc.
  assert.deepEqual(milestonesOfRelease(record({ firstRecordedAt: "2026-12-06" })).filter((row) => row.kind === "release.recorded"), []);
  assert.deepEqual(milestonesOfRelease(record({ firstRecordedAt: null as never })).filter((row) => row.kind === "release.recorded"), []);
  // Một bằng chứng không có `at` (kho cho phép `at: null` ở proof gắn tay) thì KHÔNG có dòng — không lấy
  // `Date.now()`, không lấy `updatedAt` thế vào.
  const undated = milestonesOfRelease(record({ steps: record().steps.map((step) => ({ ...step, at: step.step === "tag" ? null as never : step.at })) }));
  assert.equal(undated.some((row) => row.kind === "release.proof" && row.label === "tag"), false, "bằng chứng thiếu `at` → không dòng");
  assert.equal(undated.filter((row) => row.kind === "release.proof").length, 8, "tám nhãn còn lại vẫn có");
  // Một mốc ghi tới GIÂY (thiếu mili-giây) vẫn là mốc đã ghi: chuẩn hoá, không bỏ.
  const seconds = milestonesOfRelease(record({ firstRecordedAt: "2026-12-06T00:59:00Z" }));
  assert.equal(seconds[0]?.at, "2026-12-06T00:59:00.000Z", "ISO thiếu mili-giây được chuẩn hoá, không bị mất");
  assert.deepEqual(milestonesOfRelease(record({ releaseId: "not-a-release" })), [], "releaseId sai dạng → không dòng nào");
});

test("gộp: mốc Agents (epoch-ms) + mốc phát hành (ISO) thành một chuỗi mới-nhất-trước, hoà thì id giảm", () => {
  const agents = { rows: [
    { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: "request:aaa1", workflowId: "wf", workerId: "w1", requestId: "aaa1", sourceRef: COMMIT, status: "reply", label: null },
    { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: "request:aaa2", workflowId: "wf", workerId: "w1", requestId: "aaa2", sourceRef: null, status: null, label: null },
    { at: 1, kind: "verify", id: "verify:nope", requestId: "nope", status: "verified" },   // at = 1 ms: không phải mốc
  ], source: { workers: 1, reports: 3, skipped: 2 } };
  const merged = mergeMilestones({ agents, releases: [record()], hostId: HOST, releaseSkipped: 1 });
  assert.equal(merged.rows[0].at, "2026-12-07T01:00:00.000Z", "mốc mới nhất đứng đầu");
  assert.deepEqual(merged.rows.filter((row) => row.kind === "request").map((row) => row.id), ["request:aaa2", "request:aaa1"], "hoà thời gian: id giảm");
  assert.deepEqual(merged.rows.map((row) => row.hostId), Array(merged.rows.length).fill(HOST), "mọi dòng mang cùng hostId của máy");
  assert.deepEqual(merged.source, { agents: { workers: 1, reports: 3, skipped: 3 }, release: { records: 1, skipped: 1, missing: 0 } }, "dòng sai dạng bị đếm, không im");
  // Cùng một nguồn đọc hai lần không nhân đôi mốc.
  const twice = mergeMilestones({ agents, releases: [record(), record()], hostId: HOST });
  assert.deepEqual(twice.rows.map((row) => row.id), merged.rows.map((row) => row.id));
  // Dòng Agents mang id không đúng dạng của kind mình, hay bộ ba id sai dạng, bị bỏ.
  const junk = mergeMilestones({ agents: { rows: [
    { at: 1_800_000_000_000, kind: "request", id: "verify:x", requestId: "x" },
    { at: 1_800_000_000_000, kind: "request", id: "request:x", requestId: "NOT A REQUEST ID" },
    { at: 1_800_000_000_000, kind: "release.deploy", id: "release.deploy:rel_a_b:c", releaseId: "rel_a_b" },
  ] }, hostId: HOST });
  assert.deepEqual([junk.rows.length, junk.source.agents.skipped], [0, 3]);
  assert.throws(() => mergeMilestones({ hostId: "not-a-host-id" as string }), /hostId/);
});

/** Dòng Agents dựng tay cho phần cắt trang. */
const agentRow = (n: number, atMs: number, kind = "request" as const): MilestoneRow => ({
  at: new Date(atMs).toISOString(), kind, hostId: HOST, id: `${kind}:${String(n).padStart(4, "0")}`,
  workflowId: "wf", workerId: "w1", requestId: String(n).padStart(4, "0"), releaseId: null,
  sourceRef: null, status: null, label: null,
});
const call = (extra: Partial<MilestoneCall> = {}): MilestoneCall => ({ method: "milestone.list", limit: DEFAULT_MILESTONE_LIMIT, ...extra });

test("cắt trang: con trỏ keyset bao gồm dòng cuối, và một mốc mới chèn giữa hai trang không làm hỏng trang sau", () => {
  const base = 1_800_000_000_000;
  const rows = Array.from({ length: 5 }, (_, i) => agentRow(i + 1, base - i * 1000));   // mới nhất trước
  const first = pageMilestones(rows, call({ limit: 2 }));
  assert.deepEqual(first.rows.map((row) => row.requestId), ["0001", "0002"]);
  assert.equal(first.nextCursor, `${base - 1000}:request:0002`, "con trỏ là khoá của dòng CUỐI trang");
  const second = pageMilestones(rows, call({ limit: 2, cursor: first.nextCursor! }));
  assert.deepEqual(second.rows.map((row) => row.requestId), ["0003", "0004"], "dòng cuối trang trước không lặp lại, cũng không bị mất");

  // Một mốc mới xuất hiện GIỮA hai trang: nằm trên con trỏ nên không đẩy dòng nào ra khỏi trang sau.
  const inserted = [agentRow(99, base + 5000), ...rows];
  assert.deepEqual(pageMilestones(inserted, call({ limit: 2, cursor: first.nextCursor! })).rows.map((row) => row.requestId), ["0003", "0004"]);

  // Dòng của con trỏ đã biến mất (forget/xoá): vẫn cắt đúng chỗ, không có lỗi "unknown cursor".
  const gone = rows.filter((row) => row.requestId !== "0002");
  assert.deepEqual(pageMilestones(gone, call({ limit: 5, cursor: first.nextCursor! })).rows.map((row) => row.requestId), ["0003", "0004", "0005"]);

  // Hết dòng thì `nextCursor` là null, và trang cuối vẫn chứa dòng cuối cùng.
  const all = pageMilestones(rows, call({ limit: 5 }));
  assert.equal(all.rows.length, 5);
  assert.equal(all.nextCursor, null);
  assert.equal(pageMilestones(rows, call({ limit: 5, cursor: cursorOf(rows[4]) })).rows.length, 0, "con trỏ ở dòng cuối → trang rỗng");
});

test("lọc đúng id (không tiền tố, không 'gần nhất'), theo kind, và theo since/until", () => {
  const base = 1_800_000_000_000;
  const rows = mergeMilestones({ hostId: HOST, agents: { rows: [
    { at: base, kind: "request", id: "request:aaa111", workflowId: "wf1", workerId: "w1", requestId: "aaa111", status: "reply" },
    { at: base - 1000, kind: "verdict", id: "verdict:aaa111", workflowId: "wf1", workerId: "w1", requestId: "aaa111", status: "accept" },
    { at: base - 2000, kind: "request", id: "request:aaa222", workflowId: "wf2", workerId: "w2", requestId: "aaa222" },
  ] } }).rows;
  assert.deepEqual(pageMilestones(rows, call({ requestId: "aaa111" })).rows.map((row) => row.kind), ["request", "verdict"]);
  assert.deepEqual(pageMilestones(rows, call({ workerId: "w2" })).rows.map((row) => row.requestId), ["aaa222"]);
  assert.deepEqual(pageMilestones(rows, call({ workflowId: "wf1" })).rows.map((row) => row.requestId), ["aaa111", "aaa111"]);
  assert.deepEqual(pageMilestones(rows, call({ requestId: "aaa" })).rows, [], "lọc đúng id: 'aaa' không khớp 'aaa111'");
  assert.deepEqual(pageMilestones(rows, call({ kind: "verdict" })).rows.map((row) => row.id), ["verdict:aaa111"]);
  assert.deepEqual(pageMilestones(rows, call({ since: new Date(base - 500).toISOString() })).rows.map((row) => row.id), ["request:aaa111"], "since cắt theo `at`");
  assert.deepEqual(pageMilestones(rows, call({ until: new Date(base - 1000).toISOString() })).rows.map((row) => row.id), ["verdict:aaa111", "request:aaa222"], "until cắt theo `at`, bao gồm chính mốc đó");
  assert.deepEqual(pageMilestones(rows, call({ releaseId: RELEASE_ID })).rows, [], "dòng Agents không mang releaseId");
});

test("tham số: sai dạng là `invalid`, không kẹp im lặng; mặc định 50, trần 200", () => {
  assert.deepEqual(parseMilestoneCall("milestone.list", { limit: 200 }), call({ limit: 200 }));
  assert.equal(parseMilestoneCall("milestone.list", undefined).limit, DEFAULT_MILESTONE_LIMIT);
  assert.equal(MAX_MILESTONE_LIMIT, 200);
  const bad: [unknown, RegExp][] = [
    [{ limit: 0 }, /limit/], [{ limit: 201 }, /limit/], [{ limit: 1.5 }, /limit/], [{ limit: "50" }, /limit/],
    [{ kind: "release.everything" }, /kind/], [{ requestId: "../etc" }, /requestId/], [{ workerId: "" }, /workerId/],
    [{ releaseId: "rel_zzz" }, /releaseId/], [{ since: "yesterday" }, /since/], [{ until: "2026-12-06" }, /until/], [{ until: "06/12/2026" }, /until/],
    [{ cursor: "12" }, /cursor/], [{ cursor: "abc:request:1" }, /cursor/],
  ];
  for (const [params, reason] of bad) assert.throws(() => parseMilestoneCall("milestone.list", params), reason);
  assert.throws(() => parseMilestoneCall("milestone.write", {}), /unknown method/);
  assert.deepEqual(MILESTONE_READ_METHODS, ["milestone.list"]);
  assert.equal(isMilestoneMethod("milestone.list"), true);
  assert.equal(isMilestoneMethod("milestone.run"), false);
  assert.deepEqual([...MILESTONE_KINDS], ["request", "verdict", "verify", "release.recorded", "release.proof", "release.deploy", "release.approval"]);
  assert.deepEqual([...AGENT_KINDS], ["request", "verdict", "verify"]);
  // Con trỏ có `:` trong id (nhãn `package/tag`) vẫn đọc được.
  assert.equal(parseMilestoneCall("milestone.list", { cursor: `1800000000000:release.proof:${RELEASE_ID}:package/tag` }).cursor, `1800000000000:release.proof:${RELEASE_ID}:package/tag`);
});

test("thiết bị đọc lại: dòng sai dạng bị bỏ, `nextCursor` rác → null, và dòng không lọt khoá lạ", () => {
  const rows = mergeMilestones({ agents: { rows: [
    { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: "request:aaa111", workflowId: "wf1", workerId: "w1", requestId: "aaa111", sourceRef: COMMIT, status: "reply" },
  ] }, releases: [record({ deploys: [{ deployId: "gate@2574867", environment: "prod", at: "2026-12-06T02:00:00.000Z", unit: "u", facts: {}, ownerApproval: { by: "owner", at: "2026-12-06T02:05:00.000Z", note: "x" }, rollbackOf: null, probe: "pass" }] })], hostId: HOST }).rows;
  const requestRow = rows.find((row) => row.kind === "request")!;
  const wire = { ok: true, rows, nextCursor: "garbage", asOf: "2026-12-07T00:00:00.000Z", source: { agents: { workers: 1, reports: 270, skipped: 0 }, release: { records: 1, skipped: 0, missing: 0 } } };
  const page = toMilestonePage(JSON.parse(JSON.stringify(wire)));
  assert.equal(page.ok, true);
  if (!page.ok) return;
  assert.equal(page.rows.length, rows.length, "dòng hợp lệ đi qua nguyên");
  assert.equal(page.nextCursor, null, "con trỏ rác → null, không đoán");
  assert.equal(page.asOf, "2026-12-07T00:00:00.000Z");
  assert.deepEqual(page.source.agents, { workers: 1, reports: 270, skipped: 0 });

  // Khoá lạ trên dây bị cắt: dòng chỉ còn đúng những khoá của §4.
  const smuggled = { ok: true, rows: [{ ...requestRow, note: "SECRET NOTE", path: "/home/someone/repo", reply: "SECRET REPLY", paneId: "w1:p1" }], nextCursor: null, asOf: "2026-12-07T00:00:00.000Z", source: {} };
  const clean = toMilestonePage(smuggled);
  assert.equal(clean.ok, true);
  if (!clean.ok) return;
  assert.doesNotMatch(JSON.stringify(clean.rows), /SECRET|someone|w1:p1/);

  // Dòng sai dạng bị bỏ: id lệch kind, thiếu hostId, at thiếu mili-giây, id release gán cho dòng Agents.
  const bad = (over: object) => toMilestonePage({ ok: true, rows: [{ ...requestRow, ...over }], nextCursor: null, asOf: "2026-12-07T00:00:00.000Z", source: {} });
  for (const over of [{ id: "verdict:aaa111" }, { hostId: "XYZ" }, { at: "2026-12-06" }, { at: "yesterday" }, { releaseId: RELEASE_ID }, { kind: "release.nope" }, { requestId: null }]) {
    const page2 = bad(over);
    assert.equal(page2.ok && page2.rows.length, 0, `bỏ dòng sai dạng: ${JSON.stringify(over)}`);
  }
  // Một mốc ghi tới giây trên dây vẫn đọc được — chuẩn hoá về mili-giây, không bỏ dòng thật.
  const seconds = bad({ at: "2026-12-06T01:00:00Z" });
  assert.equal(seconds.ok && seconds.rows.length, 1);
  assert.equal(seconds.ok && seconds.rows[0]!.at, "2026-12-06T01:00:00.000Z");
  assert.deepEqual(toMilestonePage({ ok: false, error: "invalid" }), { ok: false, error: "invalid" });
  assert.deepEqual(toMilestonePage({ ok: true, rows: "nope" }), { ok: false, error: "invalid" });
  // Một câu trả lời dài hơn trần trang là của người khác: `invalid`, KHÔNG cắt im lặng (cắt rồi để
  // `nextCursor: null` là nói "chỉ mục hết ở đây" trong khi còn dòng phía sau). Đúng 200 thì đi qua.
  assert.deepEqual(toMilestonePage({ ok: true, rows: Array(201).fill(requestRow), nextCursor: null, asOf: "2026-12-07T00:00:00.000Z", source: {} }), { ok: false, error: "invalid" });
  const full = toMilestonePage({ ok: true, rows: Array(200).fill(requestRow), nextCursor: "1800000000000:request:aaa111", asOf: "2026-12-07T00:00:00.000Z", source: {} });
  assert.equal(full.ok && full.rows.length, 200);
  assert.equal(full.ok && full.nextCursor, "1800000000000:request:aaa111", "đủ một trang thì con trỏ đi tiếp");
});

test("hostId: 16 hex của SHA-256 giống máy; giống thô không bao giờ lọt ra, giống rỗng không có hostId", () => {
  const seeds = ["hoster-xyz-9f2c", "/etc/machine-id content: 4c4c4544-0038-3510", "bom-laptop"];
  for (const seed of seeds) {
    const id = hostIdOf(seed);
    assert.match(id!, /^[0-9a-f]{16}$/);
    assert.doesNotMatch(id!, new RegExp(seed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "giống thô không xuất hiện trong hostId");
    assert.equal(hostIdOf(seed), id, "cùng giống → cùng hostId");
    assert.equal(hostIdOf(`  ${seed}\n`), id, "khoảng trắng hai đầu bị cắt, như /etc/machine-id");
  }
  assert.notEqual(hostIdOf("a-1"), hostIdOf("a-2"), "hai máy khác nhau không trùng hostId");
  assert.equal(hostIdOf(""), null);
  assert.equal(hostIdOf("   "), null);
  assert.equal(hostIdOf(undefined as unknown as string), null);
  // Khớp SHA-256 chuẩn: hostId là 16 hex đầu của digest của `herdgate.host.v1\n<seed>`.
  assert.equal(hostIdOf("abc"), createHash("sha256").update("herdgate.host.v1\nabc").digest("hex").slice(0, 16));
  assert.equal(hostIdOf("" ), null);
});

test("con trỏ đi QUA dòng deploy/phê duyệt: `id` mang `deployId` của CLI (`gate@2574867`, có `@`) nên con trỏ phải đọc lại được — không phải 'hết ở đây'", () => {
  // Cha đo 08/12: trang kết thúc ở dòng deploy hay duyệt thì `nextCursor` chứa `@`; regex con trỏ cũ không nhận `@` → thiết bị
  // đọc thành null → phần còn sau dòng đó không bao giờ tới được. Fixture của worker dùng `dep_1` nên không thấy.
  const deploys = [{ deployId: "gate@2574867", environment: "gate", at: AT("2026-12-08T03:10:00.000Z"), unit: "herdgate.service", facts: {},
    ownerApproval: { by: "bom", at: AT("2026-12-08T03:11:00.000Z"), note: "duyệt" }, rollbackOf: null, probe: "pass" as const }];
  const merged = mergeMilestones({ agents: null, releases: [record({ deploys })], hostId: HOST });
  for (const kind of ["release.approval", "release.deploy"] as const) {
    const at = merged.rows.findIndex((row) => row.kind === kind);
    assert.ok(at >= 0, `${kind} có trong chuỗi`);
    const first = pageMilestones(merged.rows, call({ limit: at + 1 }));
    assert.equal(first.rows.at(-1)!.kind, kind, `trang đầu kết thúc đúng ở dòng ${kind}`);
    assert.match(first.nextCursor!, new RegExp(`:${kind.replace(".", "\\.")}:.*:gate@2574867$`), "con trỏ là khoá của dòng, mang `@`");
    // Adapter nhận lại đúng con trỏ mình đã đưa (không `invalid`) và trang sau KHÔNG rỗng — không "hết ở đây".
    const again = parseMilestoneCall("milestone.list", { limit: at + 1, cursor: first.nextCursor });
    const second = pageMilestones(merged.rows, again);
    assert.ok(second.rows.length > 0, `sau ${kind} vẫn còn dòng cũ hơn`);
    assert.notEqual(second.rows[0]!.kind, kind, "trang sau bắt đầu bằng dòng kế tiếp, không lặp");
    const rest = merged.rows.slice(at + 1);
    assert.equal(second.rows.length, Math.min(at + 1, rest.length), "trang sau có đúng `limit` dòng, hoặc hết chuỗi");
    assert.ok(rest.slice(0, second.rows.length).every((row, i) => second.rows[i]?.id === row.id), "trang sau đúng là phần còn lại, kể cả dòng deploy/phê duyệt còn lại");
    // Thiết bị cũng giữ con trỏ đó (không thành null).
    const wire = toMilestonePage(JSON.parse(JSON.stringify({ ok: true, rows: first.rows, nextCursor: first.nextCursor, asOf: "2026-12-08T00:00:00.000Z", source: merged.source })));
    assert.equal(wire.ok && wire.nextCursor, first.nextCursor, `phía thiết bị giữ con trỏ mang @ của ${kind}`);
  }
});

test("deploy không phải của CLI (`dep_1`, không `<environment>@<MainPID>`): không dòng deploy/duyệt, và được ĐẾM vào `release.skipped`", () => {
  const deploys = [
    { deployId: "dep_1", environment: "prod", at: AT("2026-12-06T02:00:00.000Z"), unit: "herdgate.service", facts: {}, ownerApproval: { by: "owner", at: AT("2026-12-06T02:05:00.000Z"), note: "ok" }, rollbackOf: null, probe: "pass" as const },
    { deployId: "gate@2574867", environment: "gate", at: "không phải ngày" as never, unit: "herdgate.service", facts: {}, ownerApproval: null, rollbackOf: null, probe: "pass" as const },
  ];
  const rows = milestonesOfRelease(record({ deploys }));
  assert.deepEqual(rows.filter((row) => row.kind === "release.deploy" || row.kind === "release.approval"), [], "không dòng nào từ deploy lạ");
  assert.equal(skippedDeploys(record({ deploys })), 2, "một cái sai id, một cái sai `at` — cả hai được đếm");
  const merged = mergeMilestones({ agents: null, releases: [record({ deploys })], hostId: HOST });
  assert.deepEqual(merged.source.release, { records: 1, skipped: 2, missing: 0 }, "trang nói có hai mục không dựng được, không im");
});

test("`sourceRef` giống đường dẫn tuyệt đối là `null` ở cả hai phía — dòng vẫn còn, chỉ không mang đường dẫn", () => {
  for (const bad of ["/home/someone/repo", "~/repo", "C:\\repo", "a/../b", "/"]) {
    const merged = mergeMilestones({ agents: { rows: [
      { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: "request:aaa111", workflowId: "wf", workerId: "w1", requestId: "aaa111", sourceRef: bad, status: null, label: null },
    ] }, hostId: HOST });
    assert.equal(merged.rows.length, 1, `dòng còn: ${bad}`);
    assert.equal(merged.rows[0]!.sourceRef, null, `adapter bỏ sourceRef giống đường dẫn: ${bad}`);
    const wire = toMilestonePage({ ok: true, rows: [{ ...merged.rows[0]!, sourceRef: bad }], nextCursor: null, asOf: "2026-12-06T00:00:00.000Z", source: {} });
    assert.equal(wire.ok && wire.rows[0]!.sourceRef, null, `thiết bị bỏ sourceRef giống đường dẫn: ${bad}`);
  }
  const kept = mergeMilestones({ agents: { rows: [
    { at: Date.parse("2026-12-06T01:00:00.000Z"), kind: "request", id: "request:aaa111", requestId: "aaa111", sourceRef: "review/o9-5.fix", status: null, label: null },
  ] }, hostId: HOST });
  assert.equal(kept.rows[0]!.sourceRef, "review/o9-5.fix", "một tên nhánh thật vẫn đi qua");
});
