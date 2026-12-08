// O9-6c: Insights › Milestones — phần THUẦN (`src/lib/client/insights-milestones.ts`). Những gì file này ghim:
//   • nối trang theo keyset của protocol (`at` giảm, hoà thì `id` giảm), không sắp lại theo giờ đọc máy;
//   • hai trang góc ranh gửi lại cùng một dòng → một dòng; `id` của mốc deploy giữ NGUYÊN `gate@2574867` (C45);
//   • mô hình dòng: id ngắn 8 ký tự, id đầy đủ để chép, giờ ISO, nhóm lọc của bảy loại;
//   • lọc chỉ trong N dòng đã tải, không RPC; `canLoadMore` chỉ khi trang cuối đọc được và còn con trỏ;
//   • trang `invalid` KHÔNG phải dây rỗng: giữ dòng đã đọc, báo lỗi, không mời "tải thêm".
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MilestoneListResult, MilestoneRow, MilestoneSource } from "../src/lib/protocol/milestones.ts";
import {
  MILESTONE_GROUPS, SHORT_ID_LENGTH, canLoadMore, filterMilestoneLines, groupOfKind, lineOf, mergeMilestonePages,
  sheetTargetOf, subjectOf,
} from "../src/lib/client/insights-milestones.ts";
import { reviewSummaryOf } from "../src/components/agents/review/review-summary.ts";

const HOST = "4107fb0e1a7c26d4";
/** Máy thứ hai — cùng `id`, khác host, là hai mốc khác nhau (`hostId` nằm trong khoá khử trùng). */
const HOST_B = "00deadbeef00cafe";
/** `releaseId` đúng dạng `rel_<commit 7>_<version>`. */
const REL = "rel_463ad94_0.13.1";
const AS_OF = "2026-12-08T03:00:00.000Z";

const src = (agents: Partial<MilestoneSource["agents"]> = {}, release: Partial<MilestoneSource["release"]> = {}): MilestoneSource => ({
  agents: { workers: 3, reports: 40, skipped: 0, ...agents },
  release: { records: 11, skipped: 0, missing: 0, ...release },
});

const agentRow = (
  kind: "request" | "verdict" | "verify",
  requestId: string,
  at: string,
  over: Partial<MilestoneRow> = {},
): MilestoneRow => ({
  at, kind, id: `${kind}:${requestId}`,
  workflowId: "wf-01", workerId: "wr-01", requestId, releaseId: null,
  sourceRef: null, status: null, label: null, hostId: HOST, ...over,
});

const releaseRow = (
  kind: "release.recorded" | "release.proof" | "release.deploy" | "release.approval",
  suffix: string,
  at: string,
  over: Partial<MilestoneRow> = {},
): MilestoneRow => ({
  at, kind, id: `${kind}:${REL}:${suffix}`,
  workflowId: null, workerId: null, requestId: null, releaseId: REL,
  sourceRef: null, status: null, label: null, hostId: HOST, ...over,
});

const page = (
  rows: MilestoneRow[],
  over: { nextCursor?: string | null; asOf?: string; source?: MilestoneSource } = {},
): MilestoneListResult => ({
  ok: true,
  rows,
  nextCursor: over.nextCursor ?? null,
  asOf: over.asOf ?? AS_OF,
  source: over.source ?? src(),
});

const INVALID: MilestoneListResult = { ok: false, error: "invalid" };

/** Trang 1 của dây mẫu: mới nhất trước, `nextCursor` trỏ dòng cuối. */
const PAGE_1: MilestoneListResult = page([
  releaseRow("release.deploy", "gate@2574867", "2026-12-08T01:00:00.000Z", { status: "healthy", label: "gate", environment: "gate" }),
  releaseRow("release.proof", "package", "2026-12-07T22:00:00.000Z", { status: "pass", label: "package" }),
  agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z", { status: "accept" }),
], { nextCursor: "1796251200000:verdict:req-aaa1" });

/** Trang 2: dòng đầu là dòng cuối trang 1 gửi lại (góc ranh), rồi hai dòng cũ hơn. */
const PAGE_2: MilestoneListResult = page([
  agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z", { status: "accept" }),
  agentRow("request", "req-aaa1", "2026-12-07T19:00:00.000Z", { status: "reply" }),
  agentRow("verify", "req-aaa2", "2026-12-07T18:00:00.000Z", { status: "verified" }),
], { nextCursor: null });

describe("mergeMilestonePages — nối trang, khử trùng", () => {
  test("hai trang thành một dây, đúng thứ tự keyset mới nhất trước", () => {
    const stream = mergeMilestonePages([PAGE_1, PAGE_2]);
    assert.deepEqual(stream.lines.map((line) => line.at), [
      "2026-12-08T01:00:00.000Z",
      "2026-12-07T22:00:00.000Z",
      "2026-12-07T20:00:00.000Z",
      "2026-12-07T19:00:00.000Z",
      "2026-12-07T18:00:00.000Z",
    ]);
    assert.equal(stream.error, null);
  });

  test("dòng ở góc ranh của hai trang chỉ có một lần (khử trùng `id`)", () => {
    const stream = mergeMilestonePages([PAGE_1, PAGE_2]);
    assert.equal(stream.lines.length, 5);
    assert.deepEqual(stream.lines.map((line) => line.id), [
      `release.deploy:${REL}:gate@2574867`,
      `release.proof:${REL}:package`,
      "verdict:req-aaa1",
      "request:req-aaa1",
      "verify:req-aaa2",
    ]);
  });

  test("đọc lại chính trang đó không nhân đôi dòng", () => {
    const once = mergeMilestonePages([PAGE_1]);
    const twice = mergeMilestonePages([PAGE_1, PAGE_1]);
    assert.equal(twice.lines.length, once.lines.length);
  });

  test("cùng mili-giây thì tách theo `id` giảm dần", () => {
    const sameAt = "2026-12-07T20:00:00.000Z";
    const stream = mergeMilestonePages([page([
      agentRow("request", "req-aaa1", sameAt),
      agentRow("verify", "req-aaa1", sameAt),
      agentRow("verdict", "req-aaa1", sameAt),
    ])]);
    assert.deepEqual(stream.lines.map((line) => line.id), ["verify:req-aaa1", "verdict:req-aaa1", "request:req-aaa1"]);
  });

  test("sắp theo `at` trước, không theo `id` trước", () => {
    const stream = mergeMilestonePages([page([
      agentRow("verify", "req-aaa9", "2026-12-07T18:00:00.000Z"),
      agentRow("request", "req-aaa1", "2026-12-07T21:00:00.000Z"),
    ])]);
    assert.deepEqual(stream.lines.map((line) => line.id), ["request:req-aaa1", "verify:req-aaa9"]);
  });

  test("cùng `id` ở hai host là hai mốc — khoá khử trùng mang `hostId`", () => {
    const stream = mergeMilestonePages([page([
      agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z"),
      agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z", { hostId: HOST_B }),
    ])]);
    assert.equal(stream.lines.length, 2);
    assert.deepEqual(stream.lines.map((line) => line.hostId), [HOST, HOST_B]);
  });

  test("dây rỗng: không dòng, không lỗi — khác trang `invalid`", () => {
    const stream = mergeMilestonePages([page([])]);
    assert.deepEqual(stream.lines, []);
    assert.equal(stream.error, null);
    assert.equal(stream.nextCursor, null);
  });

  test("không có trang nào cũng là dây rỗng, không phải lỗi", () => {
    const stream = mergeMilestonePages([]);
    assert.deepEqual(stream.lines, []);
    assert.equal(stream.error, null);
    assert.equal(stream.nextCursor, null);
    assert.equal(stream.skipped, 0);
  });

  test("chỉ một trang `invalid`: không dòng, không con trỏ, `error: \"invalid\"`", () => {
    // Trang hỏng KHÔNG có con trỏ để cho: `nextCursor` rỗng là đúng, không phải dây đã hết.
    const stream = mergeMilestonePages([INVALID]);
    assert.deepEqual(stream.lines, []);
    assert.equal(stream.nextCursor, null);
    assert.equal(stream.error, "invalid");
    assert.equal(stream.skipped, 0);
  });

  test("trang `invalid` ở GIỮA: con trỏ và `asOf`/`source` là của trang đọc được CUỐI, không phải trang hỏng", () => {
    // Một trang hỏng không cắt dây: cả hai phía vẫn là dây của cùng một chỉ mục, và mẩu dây cuối cùng là
    // chỗ "tải thêm" phải tiếp. Nếu `error` chặn luôn việc lấy con trỏ thì nút "Tải thêm" đứng im ở con trỏ
    // cũ — quay lại đúng trang đã đọc xong.
    const older = page([agentRow("request", "req-aaa3", "2026-12-07T10:00:00.000Z")], {
      nextCursor: "1796233200000:request:req-aaa3",
      asOf: "2026-12-08T05:00:00.000Z",
      source: src({ skipped: 12 }, { skipped: 1 }),
    });
    const stream = mergeMilestonePages([PAGE_1, INVALID, older]);
    assert.equal(stream.error, "invalid");
    assert.equal(stream.nextCursor, "1796233200000:request:req-aaa3");
    assert.equal(stream.asOf, "2026-12-08T05:00:00.000Z");
    assert.equal(stream.skipped, 13);
    assert.equal(stream.lines.length, 4);
  });

  test("trang `invalid` sau trang hợp lệ: giữ dòng đã đọc, báo `invalid`, con trỏ vẫn của trang hợp lệ", () => {
    // Trang hỏng không "thừa hưởng" con trỏ (nó không có) mà cũng không xoá con trỏ của dây: con trỏ là
    // của DÂY. Người gọi ngừng "tải thêm" bằng `error`/`canLoadMore`, không bằng một con trỏ bị xoá.
    const stream = mergeMilestonePages([PAGE_1, INVALID]);
    assert.equal(stream.lines.length, 3);
    assert.equal(stream.error, "invalid");
    assert.equal(stream.nextCursor, "1796251200000:verdict:req-aaa1");
    assert.equal(canLoadMore(INVALID), false);
  });

  test("`asOf` và `source` lấy từ trang đọc được cuối cùng", () => {
    const older = page([agentRow("request", "req-aaa3", "2026-12-07T10:00:00.000Z")], {
      asOf: "2026-12-08T04:00:00.000Z",
      source: src({ skipped: 12 }, { skipped: 2 }),
    });
    const stream = mergeMilestonePages([PAGE_1, older]);
    assert.equal(stream.asOf, "2026-12-08T04:00:00.000Z");
    assert.equal(stream.source.agents.skipped, 12);
    assert.equal(stream.skipped, 14);
  });

  test("`skipped` = agents.skipped + release.skipped, cả hai nguồn đều đếm", () => {
    const stream = mergeMilestonePages([page([], { source: src({ skipped: 12 }, { skipped: 3 }) })]);
    assert.equal(stream.skipped, 15);
  });
});

describe("mô hình dòng", () => {
  test("id deploy giữ nguyên dạng CLI `gate@2574867` (C45)", () => {
    const line = lineOf(releaseRow("release.deploy", "gate@2574867", "2026-12-08T01:00:00.000Z", {
      label: "gate", environment: "gate", status: "healthy",
    }));
    assert.equal(line.id, `release.deploy:${REL}:gate@2574867`);
    assert.equal(line.id.includes("gate@2574867"), true);
    assert.equal(line.environment, "gate");
    assert.equal(line.label, "gate");
    assert.equal(line.status, "healthy");
  });

  test("id ngắn 8 ký tự của id chủ thể, id đầy đủ để chép", () => {
    const request = lineOf(agentRow("verdict", "req-aaa1bbb2", "2026-12-07T20:00:00.000Z"));
    assert.equal(SHORT_ID_LENGTH, 8);
    assert.equal(request.copyId, "req-aaa1bbb2");
    assert.equal(request.shortId, "req-aaa1");
    assert.equal(request.shortId.length, 8);

    const release = lineOf(releaseRow("release.recorded", REL, "2026-12-07T20:00:00.000Z"));
    assert.equal(release.copyId, REL);
    assert.equal(release.shortId, "rel_463a");
  });

  test("id chủ thể: `releaseId` trước, rồi `requestId`, rồi `workerId`", () => {
    assert.equal(subjectOf(releaseRow("release.proof", "package", AS_OF)), REL);
    assert.equal(subjectOf(agentRow("request", "req-aaa1", AS_OF)), "req-aaa1");
    assert.equal(subjectOf({ ...agentRow("request", "req-aaa1", AS_OF), requestId: null }), "wr-01");
    assert.equal(subjectOf({ ...agentRow("request", "req-aaa1", AS_OF), requestId: null, workerId: null }), "");
  });

  test("giờ ISO giữ nguyên văn và có `atMs` để hiển thị", () => {
    const line = lineOf(agentRow("verify", "req-aaa2", "2026-12-07T18:00:00.000Z"));
    assert.equal(line.at, "2026-12-07T18:00:00.000Z");
    assert.equal(line.atMs, Date.parse("2026-12-07T18:00:00.000Z"));
  });

  test("trường dây không có thì `null`, không suy", () => {
    const line = lineOf(agentRow("request", "req-aaa1", AS_OF));
    assert.equal(line.environment, null);
    assert.equal(line.status, null);
    assert.equal(line.label, null);
    assert.equal(line.sourceRef, null);
    assert.equal(line.releaseId, null);
  });

  test("bảy loại mốc rơi vào bốn nhóm sau `all`", () => {
    assert.deepEqual([...MILESTONE_GROUPS], ["all", "request", "verdict", "verify", "release"]);
    assert.equal(groupOfKind("request"), "request");
    assert.equal(groupOfKind("verdict"), "verdict");
    assert.equal(groupOfKind("verify"), "verify");
    assert.equal(groupOfKind("release.recorded"), "release");
    assert.equal(groupOfKind("release.proof"), "release");
    assert.equal(groupOfKind("release.deploy"), "release");
    assert.equal(groupOfKind("release.approval"), "release");
  });
});

describe("lọc theo nhóm trong N dòng đã tải", () => {
  const lines = mergeMilestonePages([PAGE_1, PAGE_2]).lines;

  test("`all` trả đủ 5 dòng đã tải; `release` trả 2; request/verdict/verify mỗi nhóm 1", () => {
    assert.equal(filterMilestoneLines(lines, "all").length, 5);
    assert.equal(filterMilestoneLines(lines, "release").length, 2);
    assert.equal(filterMilestoneLines(lines, "request").length, 1);
    assert.equal(filterMilestoneLines(lines, "verdict").length, 1);
    assert.equal(filterMilestoneLines(lines, "verify").length, 1);
  });

  test("lọc không đổi dây đã tải: mẫu số của “trong N dòng đã tải” vẫn là 5", () => {
    const before = lines.length;
    const filtered = filterMilestoneLines(lines, "verify");
    assert.equal(lines.length, before);
    assert.equal(filtered.length + filterMilestoneLines(lines, "release").length + 2, before);
  });

  test("lọc giữ nguyên thứ tự và chỉ trả dòng của nhóm đó", () => {
    const release = filterMilestoneLines(lines, "release");
    assert.deepEqual(release.map((line) => line.group), ["release", "release"]);
    assert.deepEqual(release.map((line) => line.at), ["2026-12-08T01:00:00.000Z", "2026-12-07T22:00:00.000Z"]);
  });

  test("`all` trả mảng mới: màn lọc không sửa được dây đã tải", () => {
    const all = filterMilestoneLines(lines, "all");
    assert.deepEqual(all, lines);
    assert.notEqual(all, lines);
  });

  test("nhóm không có dòng nào trong N dòng đã tải thì rỗng, không phải `all`", () => {
    const onlyAgents = mergeMilestonePages([page([
      agentRow("request", "req-aaa1", AS_OF),
      agentRow("verify", "req-aaa1", AS_OF),
    ])]).lines;
    assert.deepEqual(filterMilestoneLines(onlyAgents, "release"), []);
  });
});

describe("canLoadMore", () => {
  test("còn con trỏ thì tải thêm được", () => {
    assert.equal(canLoadMore(PAGE_1), true);
  });

  test("`nextCursor === null` là hết dây, không gọi nữa", () => {
    assert.equal(canLoadMore(PAGE_2), false);
  });

  test("trang `invalid` không mời tải thêm", () => {
    assert.equal(canLoadMore(INVALID), false);
  });

  test("chưa đọc trang nào thì không có gì để tải thêm", () => {
    assert.equal(canLoadMore(null), false);
    assert.equal(canLoadMore(undefined), false);
  });
});

describe("sheetTargetOf — sheet đúng ID của dòng", () => {
  test("bốn loại `release.*` mở đúng `releaseId` của dòng", () => {
    for (const kind of ["release.recorded", "release.proof", "release.deploy", "release.approval"] as const) {
      const target = sheetTargetOf(lineOf(releaseRow(kind, "bump", "2026-12-07T20:00:00.000Z")));
      assert.deepEqual(target, { kind: "release", releaseId: REL });
    }
  });

  test("mốc deploy `gate@2574867` (C45) vẫn mở đúng release của nó, không phải một release theo `deployId`", () => {
    // `deployId` nằm trong `id` của dòng, KHÔNG phải release: sheet phải nhận `releaseId`, và `id` giữ
    // nguyên `gate@2574867` cho việc chép/tra.
    const line = lineOf(releaseRow("release.deploy", "gate@2574867", "2026-12-08T01:00:00.000Z", { environment: "gate", label: "gate" }));
    assert.equal(line.id, `release.deploy:${REL}:gate@2574867`);
    assert.deepEqual(sheetTargetOf(line), { kind: "release", releaseId: REL });
  });

  test("ba loại của plugin mở đúng `{ workerId, requestId }`", () => {
    for (const kind of ["request", "verdict", "verify"] as const) {
      const target = sheetTargetOf(lineOf(agentRow(kind, "req-aaa1", "2026-12-07T20:00:00.000Z")));
      assert.deepEqual(target, { kind: "review", workerId: "wr-01", requestId: "req-aaa1" });
    }
  });

  test("verdict thiếu `requestId` → `null`, không mở sheet nào", () => {
    const line = lineOf(agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z", { requestId: null }));
    assert.equal(sheetTargetOf(line), null);
  });

  test("request thiếu `workerId` → `null`: `agents.report` hỏi bằng đúng hai id", () => {
    assert.equal(sheetTargetOf(lineOf(agentRow("request", "req-aaa1", AS_OF, { workerId: null }))), null);
  });

  test("release thiếu `releaseId` → `null`, KHÔNG rơi sang sheet request", () => {
    const line = lineOf(releaseRow("release.proof", "package", AS_OF, { releaseId: null }));
    assert.equal(line.group, "release");
    assert.equal(sheetTargetOf(line), null);
  });

  test("dòng `release` thiếu `releaseId` KHÔNG rơi sang nhánh review, dù có hai id request", () => {
    // Giao thức không phát ra dòng như thế (`toMilestoneRow` đòi `requestId === null` cho dòng phát hành),
    // nhưng hàm này là chỗ cuối cùng trước khi mở sheet: nhóm `release` mà mở `ReviewRequestSheet` là mở hộ
    // một hồ sơ khác — đúng thứ Luật 4 cấm.
    const line = { ...lineOf(releaseRow("release.proof", "package", AS_OF, { releaseId: null })), workerId: "wr-01", requestId: "req-aaa1" };
    assert.equal(sheetTargetOf(line), null);
  });

  test("không đoán id từ chuỗi: `shortId` và `id` của dòng không phải nguồn của `copyId`", () => {
    // Dòng có `id` đầy đủ nhưng thiếu `workerId`: `id` = `verdict:req-aaa1` vẫn KHÔNG được cắt ra làm id.
    const line = lineOf(agentRow("verdict", "req-aaa1", AS_OF, { workerId: null }));
    assert.equal(line.id, "verdict:req-aaa1");
    assert.equal(line.copyId, "req-aaa1");
    assert.equal(sheetTargetOf(line), null);
  });
});

describe("reviewSummaryOf — hàng cho sheet của đúng request", () => {
  test("hai id của mốc thành `requestRef`; mọi dữ kiện khác của hàng để `null`", () => {
    const line = lineOf(agentRow("verdict", "req-aaa1", "2026-12-07T20:00:00.000Z", { status: "accept" }));
    const target = sheetTargetOf(line);
    assert.ok(target !== null && target.kind === "review");
    const row = reviewSummaryOf({ workflowId: line.workflowId, workerId: target.workerId, requestId: target.requestId }, line.at);
    assert.deepEqual(row.requestRef, { workflowId: "wf-01", workerId: "wr-01", requestId: "req-aaa1" });
    // `status: "accept"` của dòng KHÔNG được thành `verdict`: một verdict cần quyết định + nguồn của nó,
    // và sheet tự đọc report bằng hai id. Bịa ở đây là nói hộ nguồn.
    assert.equal(row.verdict, null);
    assert.equal(row.delivery, null);
    assert.equal(row.proof, null);
    assert.equal(row.role, null);
    assert.equal(row.mode, null);
    assert.equal(row.outcome, null);
    assert.equal(row.candidateSha, null);
    assert.equal(row.asOf, null);
    assert.equal(row.worktreeRef, null);
  });

  test("`startedAt`/`endedAt` = mốc của dòng (`at`), không phải giờ đọc máy", () => {
    const row = reviewSummaryOf(
      { workflowId: null, workerId: "wr-01", requestId: "req-aaa1" },
      "2026-12-07T20:00:00.000Z",
    );
    assert.equal(row.startedAt, Date.parse("2026-12-07T20:00:00.000Z"));
    assert.equal(row.endedAt, Date.parse("2026-12-07T20:00:00.000Z"));
  });

  test("`at` không đọc được (hoặc không có) thì hai mốc là `null`, không phải `Date.now()`", () => {
    for (const at of [null, "", "not-a-time"]) {
      const row = reviewSummaryOf({ workflowId: null, workerId: "wr-01", requestId: "req-aaa1" }, at);
      assert.equal(row.startedAt, null);
      assert.equal(row.endedAt, null);
    }
  });
});
