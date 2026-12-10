// O9-4 (O9-release-core.md §1–§2, §6; 02-design-release.md §3.1–§3.2, §4–§5; D12): hình dạng giao thức
// của bằng chứng phát hành — bộ lọc §2, luật "đang phục vụ, đã kiểm" tính TỪ bản ghi, tham số ở biên
// server, và cách thiết bị đọc lại câu trả lời. Thuần: không đụng đĩa, không Herdr, không mạng.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classify, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import {
  isReleaseFileName, isReleaseMethod, MAX_RELEASE_LIMIT, parseReleaseCall, proofLabel, readReleaseList, readReleaseRecord, releaseFailed, releaseOrigin,
  releaseProofs, releaseStatusView, RELEASE_READ_METHODS, RELEASE_STEPS, releaseStatusOf, releaseText, summarizeRelease, whitelistReleaseRecord,
  type ReleaseRecord, type StepProof,
} from "../src/lib/protocol/release.ts";

const COMMIT = "7d98c58af547c84929e839db6a84f94d259520b8";
const ID = "rel_7d98c58_0.16.11";
const SHA512 = "YKQn0pw14XoEsp1QdT4F0cfvonhlM3qhfaaH8PaRYnq093m5ljx/3DKs6Fs3BgQSd+b5oFm4lmBAkHpVzU+bug==";

/** Một bước như CLI ghi (§2), chỉ khác phần test cần. */
const step = (part: Partial<StepProof> & Pick<StepProof, "step" | "status" | "at">): StepProof => ({
  durationMs: 10, expected: null, observed: null, source: { kind: "git", ref: COMMIT }, note: null, facts: {}, ...part,
});

/**
 * Bản ghi 0.16.11 THẬT trên máy này (đọc 08/12), ba suite mang kết quả của lần chạy `verify-full`: hai
 * suite fail (`root-unit` 2 fail, `herdview-unit` 2 fail), `verify-full` pass. Đây là ca "có chứng từ
 * nhưng không đạt" — trạng thái phải là `failed`, và đọc được bằng chữ.
 */
function realRecord(): ReleaseRecord {
  return {
    schema: "herdgate.release-proof.v1",
    releaseId: ID,
    repo: { origin: "https://github.com/baphuongna/herdgate.git", commit: COMMIT, tag: "v0.16.11", package: "@bom0792/herdgate", version: "0.16.11" },
    firstRecordedAt: "2026-12-07T16:53:37.208Z",
    updatedAt: "2026-12-08T02:30:41.585Z",
    steps: [
      step({ step: "bump", status: "pass", at: "2026-12-08T02:19:00.769Z", expected: "0.16.11", observed: "0.16.11 / 0.16.11 / 0.16.11", facts: { manifest: "0.16.11" } }),
      step({ step: "tag", status: "pass", at: "2026-12-08T02:19:00.778Z", expected: COMMIT, observed: COMMIT, source: { kind: "git", ref: "v0.16.11" }, facts: { annotated: true } }),
      step({ step: "package", status: "pass", at: "2026-12-08T02:19:00.786Z", expected: "0.16.11", observed: "0.16.11", source: { kind: "tarball", ref: "bom0792-herdgate-0.16.11.tgz" },
        facts: { sha1: "1ab93c6bf7f7a8cefeb2344e4f98af6a29b4fb8b", sha512: SHA512, files: 869 } }),
      step({ step: "package", status: "fail", at: "2026-12-08T02:19:00.786Z", source: { kind: "suite", ref: "root-unit" },
        expected: "exit 0; 0 fail", observed: "exit 1; 2 fail", note: "Suite lỗi, thiếu kết quả, hoặc có retry; không tự chấp nhận flake.",
        facts: { tests: 741, pass: 723, fail: 2, skipped: 16, checkout: "shared-clone", failed1: "loop.status: state dir with state.json answers the capped shape" } }),
      step({ step: "package", status: "fail", at: "2026-12-08T02:19:00.786Z", source: { kind: "suite", ref: "herdview-unit" },
        expected: "exit 0; 0 fail", observed: "exit 1; 2 fail", note: "Suite lỗi, thiếu kết quả, hoặc có retry; không tự chấp nhận flake.", facts: { fail: 2 } }),
      step({ step: "package", status: "pass", at: "2026-12-08T02:19:00.786Z", source: { kind: "suite", ref: "verify-full" }, expected: "exit 0; 0 fail", observed: "exit 0; 0 fail", facts: { fail: 0 } }),
      step({ step: "registry", status: "pass", at: "2026-12-08T02:30:39.752Z", source: { kind: "npm", ref: "@bom0792/herdgate@0.16.11" },
        expected: "1ab93c6b… sha512-…", observed: "1ab93c6b… sha512-…", facts: { latest: "0.16.11", publishedAt: "2026-12-07T00:32:26.333Z" } }),
      step({ step: "deploy", status: "skipped", at: "2026-12-08T02:30:41.584Z", source: { kind: "systemd", ref: "unit" }, note: "Cần --unit và --pinned." }),
      step({ step: "probe", status: "skipped", at: "2026-12-08T02:30:41.585Z", source: { kind: "http", ref: "loopback" }, note: "Chưa có bản ghim để probe." }),
    ],
    deploys: [
      { deployId: "gate@2574867", environment: "gate", at: "2026-12-07T00:32:51.000Z", unit: "herdgate.service",
        facts: { environment: "gate", WorkingDirectory: "herdgate-cloud-0.16.11", NRestarts: 0, mainSha256: "cbc27a4e" },
        ownerApproval: null, rollbackOf: null, probe: "pass" },
    ],
  };
}

const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** Bản ghi 0.16.11 với ba suite pass và một deploy được owner duyệt + probe pass sau đó. */
function serving(): ReleaseRecord {
  const record = realRecord();
  record.steps = record.steps.map((part) => (part.source.kind === "suite" ? { ...part, status: "pass", at: "2026-12-08T03:00:00.000Z", note: null } : part));
  record.deploys = [{ ...record.deploys[0]!, at: "2026-12-08T03:10:00.000Z", ownerApproval: { by: "bom", at: "2026-12-08T03:09:00.000Z", note: "duyệt phát hành" }, probe: "pass" }];
  record.steps.push(step({ step: "probe", status: "pass", at: "2026-12-08T03:11:00.000Z", source: { kind: "http", ref: "gate.example.vn" }, facts: { deployId: "gate@2574867", matched: 17 } }));
  return record;
}

describe("danh sách phương thức", () => {
  test("hai lệnh đọc đi qua backend tui ở scope read, và KHÔNG có lệnh ghi nào trong họ release.*", () => {
    for (const method of RELEASE_READ_METHODS) {
      assert.ok((TUI_READ_METHODS as readonly string[]).includes(method), `${method} là lệnh đọc của backend tui`);
      assert.equal((TUI_WRITE_METHODS as readonly string[]).includes(method), false, `${method} không phải lệnh ghi`);
      assert.equal(classify("tui", method), "read", method);
      assert.equal(classify("hc", method), "unknown", "kho bằng chứng không nằm trên herdr-core");
    }
    // D12: "RPC đọc: bridge đọc kho … **không có RPC chạy**". Tập này là toàn bộ bề mặt.
    assert.deepEqual([...RELEASE_READ_METHODS], ["release.read", "release.list"]);
    for (const forbidden of ["release.run", "release.prove", "release.approve", "release.deploy", "release.rollback", "release.record"]) {
      assert.equal(isReleaseMethod(forbidden), false, `${forbidden} không tồn tại`);
      assert.equal(classify("tui", forbidden), "unknown", `${forbidden} không tới được backend`);
    }
  });
});

describe("tên file của kho — cổng thứ nhất (cổng thứ hai: `releaseId` trong file phải trùng tên)", () => {
  test("chỉ rel_<7 hex thường>_<version>.json; không hoa, không thiếu, không đường dẫn, không đuôi khác", () => {
    assert.equal(isReleaseFileName("rel_7d98c58_0.16.11.json"), true);
    assert.equal(isReleaseFileName("rel_101a719_0.17.0-rc.1+build.json"), true, "version theo semver: chữ số, dấu chấm, +, -, ~");
    for (const name of [
      "7d98c58_0.16.11.json", "rel_7D98C58_0.16.11.json", "rel_7d98c5_0.16.11.json", "rel_7d98c58a_0.16.11.json",
      "rel_7d98c58_0.16.11.json.bak", "rel_7d98c58_0.16.11", "rel_7d98c58_.json", "../rel_7d98c58_0.16.11.json", "rel_7d98c58_0.16.11.json\u0000",
    ]) {
      assert.equal(isReleaseFileName(name), false, name);
    }
  });
});

describe("parseReleaseCall — biên server", () => {
  test("release.read chỉ nhận releaseId đúng dạng rel_<7 hex>_<version>", () => {
    assert.deepEqual(parseReleaseCall("release.read", { releaseId: ID }), { method: "release.read", releaseId: ID });
    for (const bad of ["", "rel_7d98c5_0.16.11", "rel_7D98C58_0.16.11", "../../etc/passwd", "rel_7d98c58_0.16.11/x", null]) {
      assert.throws(() => parseReleaseCall("release.read", { releaseId: bad }), /releaseId/, String(bad));
    }
    assert.throws(() => parseReleaseCall("release.read", {}), /releaseId/);
  });

  test("release.list: limit 1..50 mặc định 20; cursor phải là mốc ISO như nextCursor đã đưa", () => {
    assert.deepEqual(parseReleaseCall("release.list", {}), { method: "release.list", limit: 20 });
    assert.deepEqual(parseReleaseCall("release.list", { cursor: "2026-12-07T16:53:37.208Z", limit: 3 }), { method: "release.list", cursor: "2026-12-07T16:53:37.208Z", limit: 3 });
    for (const bad of [0, 51, 2.5, "20", -1, MAX_RELEASE_LIMIT + 1]) assert.throws(() => parseReleaseCall("release.list", { limit: bad }), /limit/, String(bad));
    // Rác: chữ của người khác, một releaseId, một chuỗi không phải mốc — `invalid`, không kẹp thành mốc.
    for (const bad of ["", "abc", ID, "2026-13-45T99:99:99Z", "2026-12-07"]) assert.throws(() => parseReleaseCall("release.list", { cursor: bad }), /cursor/, bad);
    assert.throws(() => parseReleaseCall("release.nope", {}), /unknown method/);
  });
});

describe("bộ lọc §2", () => {
  test("bản ghi 0.16.11 thật giữ đúng các trường §2, không mang trường lạ nào", () => {
    const raw = { ...overTheWire(realRecord()) as Record<string, unknown>, extra: "must not travel", steps2: [] };
    const record = whitelistReleaseRecord(raw);
    assert.ok(record !== null);
    assert.deepEqual(Object.keys(record).sort(), ["deploys", "firstRecordedAt", "releaseId", "repo", "schema", "steps", "updatedAt"]);
    assert.deepEqual(Object.keys(record.repo).sort(), ["commit", "origin", "package", "tag", "version"]);
    assert.deepEqual(Object.keys(record.steps[0]!).sort(), ["at", "durationMs", "expected", "facts", "note", "observed", "source", "status", "step"]);
    assert.equal(record.steps.length, 9);
    assert.deepEqual(record.deploys[0]!.ownerApproval, null);
    assert.equal(JSON.stringify(record).includes("must not travel"), false);
  });

  test("một giá trị mang đường dẫn tuyệt đối bị BỎ; `https://` và digest sha512 base64 được GIỮ", () => {
    // (a) đường dẫn: cặp khoá-giá trị biến mất khỏi `facts`, chuỗi của `note` thành null.
    for (const path of ["/home/bom/apps/herdgate", "x = /etc/passwd", "~/source/herdgate", "C:\\Users\\bom\\app", "/tmp/hv-rel"]) {
      assert.equal(releaseText(path), null, `${path} là đường dẫn`);
    }
    const withPath = realRecord();
    withPath.steps[2]!.facts = { sha1: "1ab93c6b", root: "/home/bom/apps/herdgate-cloud", fine: 17 };
    withPath.steps[2]!.note = "đọc /home/bom/apps/x";
    const clean = whitelistReleaseRecord(overTheWire(withPath));
    assert.ok(clean !== null);
    assert.deepEqual(clean.steps[2]!.facts, { fine: 17, sha1: "1ab93c6b" }, "khoá mang đường dẫn bị bỏ, khoá khác giữ nguyên");
    assert.equal(clean.steps[2]!.note, null, "note mang đường dẫn bị bỏ");

    // (b) URL: `https://` không phải đường dẫn tuyệt đối — `/` đầu tiên đứng sau `:`.
    assert.equal(releaseOrigin("https://github.com/baphuongna/herdgate.git"), "https://github.com/baphuongna/herdgate.git");
    assert.equal(releaseText("đọc https://registry.npmjs.org/@bom0792/herdgate/-/herdgate-0.16.11.tgz"), "đọc https://registry.npmjs.org/@bom0792/herdgate/-/herdgate-0.16.11.tgz");
    // (c) digest sha512 base64: có `/` bên trong, vẫn là digest.
    assert.equal(SHA512.length, 88, "sha512 base64 = 86 ký tự + `==`");
    assert.equal(releaseText(SHA512), SHA512);
    assert.equal(releaseText(`sha512-${SHA512}`), `sha512-${SHA512}`);
    const withDigest = realRecord();
    withDigest.steps[6]!.facts = { integrity: `sha512-${SHA512}`, tarball: "herdgate-0.16.11.tgz" };
    assert.deepEqual(whitelistReleaseRecord(overTheWire(withDigest))!.steps[6]!.facts, { integrity: `sha512-${SHA512}`, tarball: "herdgate-0.16.11.tgz" });
    // Chuỗi dài cắt ≤ 240 ký tự; ký tự điều khiển bị bỏ, không thành dòng mới trong sheet.
    assert.equal(releaseText("a".repeat(400))!.length, 240);
    assert.equal(releaseText("dòng\u0000một\nhai"), "dòngmộthai");
  });

  test("repo.origin bỏ user:pass@ nếu lỡ có, và chỉ nhận URL http(s)/ssh/git", () => {
    assert.equal(releaseOrigin("https://user:secret@github.com/o/r.git"), "https://github.com/o/r.git");
    assert.equal(releaseOrigin("ssh://git@github.com/o/r.git"), "ssh://github.com/o/r.git");
    assert.equal(releaseOrigin("https://github.com/o/r.git?x=1"), null, "query không được đi");
    assert.equal(releaseOrigin("file:///home/bom/repo"), null, "remote cục bộ không có origin");
    assert.equal(releaseOrigin(null), null);
    const raw = realRecord() as unknown as { repo: Record<string, unknown> };
    raw.repo["origin"] = "https://bom:tok3n@github.com/baphuongna/herdgate.git";
    const record = whitelistReleaseRecord(raw);
    assert.equal(record!.repo.origin, "https://github.com/baphuongna/herdgate.git");
    assert.equal(JSON.stringify(record).includes("tok3n"), false, "mật khẩu không đi qua bridge");
  });

  test("một bản ghi hỏng là KHÔNG có bản ghi: sai schema, commit không 40 hex, một bước hỏng → null", () => {
    const bad = (mutate: (raw: Record<string, unknown>) => void): unknown => {
      const raw = overTheWire(realRecord()) as Record<string, unknown>;
      mutate(raw);
      return raw;
    };
    assert.equal(whitelistReleaseRecord(bad((raw) => { raw["schema"] = "herdgate.release-proof.v2"; })), null, "schema lạ");
    assert.equal(whitelistReleaseRecord(bad((raw) => { (raw["repo"] as Record<string, unknown>)["commit"] = "7d98c58"; })), null, "commit rút gọn");
    assert.equal(whitelistReleaseRecord(bad((raw) => { raw["releaseId"] = "rel_zzz_1.0.0"; })), null, "id lạ");
    assert.equal(whitelistReleaseRecord(bad((raw) => { raw["firstRecordedAt"] = "hôm qua"; })), null, "mốc không ISO");
    assert.equal(whitelistReleaseRecord(bad((raw) => { (raw["steps"] as unknown[])[0] = { step: "bump" }; })), null, "bước hỏng");
    assert.equal(whitelistReleaseRecord(bad((raw) => { (raw["steps"] as unknown[])[4] = { ...(raw["steps"] as unknown[])[4] as object, source: { kind: "disk", ref: "x" } }; })), null, "source.kind lạ");
    assert.equal(whitelistReleaseRecord(bad((raw) => { (raw["deploys"] as unknown[])[0] = { deployId: "x" }; })), null, "deploy hỏng");
    assert.equal(whitelistReleaseRecord(null), null);
    assert.equal(whitelistReleaseRecord([]), null);
  });
});

describe("trạng thái — tính từ bản ghi, không từ đồng hồ", () => {
  test("verified-serving: bốn bước + ba suite pass, deploy có ownerApproval, probe pass SAU deploy", () => {
    const record = serving();
    assert.equal(releaseStatusOf(record), "verified-serving");
    // Records deploy thật không tự mang `probe: pass` của bước probe: phải có bước probe sau `deploy.at`.
    const noStep = serving();
    noStep.steps = noStep.steps.filter((part) => part.step !== "probe");
    assert.equal(releaseStatusOf(noStep), "approved-unprobed", "deploy có duyệt mà chưa có bước probe đạt sau đó thì chưa phải đang phục vụ");
  });

  test("approved-unprobed: owner đã duyệt nhưng probe chưa pass (hoặc pass TRƯỚC deploy)", () => {
    const pending = serving();
    pending.deploys[0]!.probe = "pending";
    pending.steps = pending.steps.filter((part) => part.step !== "probe");
    assert.equal(releaseStatusOf(pending), "approved-unprobed");
    const before = serving();
    before.steps = before.steps.map((part) => (part.step === "probe" ? { ...part, at: "2026-12-08T03:09:30.000Z" } : part));
    // probe TRƯỚC `deploy.at` không chứng minh bytes đang phục vụ là của deploy này.
    before.deploys[0]!.probe = "pending";
    assert.equal(releaseStatusOf(before), "approved-unprobed");
    // Bản ghi deploy TỰ NÓI probe chưa đạt thì một bước probe đạt cũng không gồng được: hai điều kiện của §5,
    // thiếu một là chưa (Cha: mutant bỏ điều kiện `deploy.probe === "pass"` sống suốt file trước khi có dòng này).
    const deploySaysFailed = serving();
    deploySaysFailed.deploys[0]!.probe = "fail";
    assert.equal(releaseStatusOf(deploySaysFailed), "approved-unprobed", "`probe` trên bản ghi deploy phải là pass, không chỉ bước probe sau nó");
    // Không có duyệt: cùng một bản ghi, một trạng thái khác — và không phải "đang phục vụ".
    const unapproved = serving();
    unapproved.deploys[0]!.ownerApproval = null;
    assert.equal(releaseStatusOf(unapproved), "unproven");
  });

  test("unproven: thiếu/skipped/pending ở bất kỳ bước bắt buộc nào (kể cả một suite bị bỏ qua)", () => {
    const skippedSuite = serving();
    skippedSuite.steps = skippedSuite.steps.map((part) => (part.source.kind === "suite" && part.source.ref === "verify-full" ? { ...part, status: "skipped", note: "không chạy" } : part));
    assert.equal(releaseStatusOf(skippedSuite), "unproven");
    const pendingRegistry = serving();
    pendingRegistry.steps = pendingRegistry.steps.map((part) => (part.step === "registry" ? { ...part, status: "pending", note: "chưa lan truyền (E404)" } : part));
    assert.equal(releaseStatusOf(pendingRegistry), "unproven");
    const missingSuite = serving();
    missingSuite.steps = missingSuite.steps.filter((part) => part.source.ref !== "herdview-unit");
    assert.equal(releaseStatusOf(missingSuite), "unproven", "một suite không có mục nào là thiếu nguồn, không phải đạt");
  });

  test("failed: nêu đúng các bước fail (kể cả suite), và failed thắng mọi trạng thái khác", () => {
    const record = realRecord();
    assert.equal(releaseStatusOf(record), "failed");
    assert.deepEqual(releaseFailed(record), ["package/root-unit", "package/herdview-unit"], "hai suite fail của lần chạy cuối");
    // Thêm deploy được duyệt + probe đạt: một suite fail vẫn là failed — không có đường tắt sang "đang phục vụ".
    const approved = serving();
    approved.steps = approved.steps.map((part) => (part.source.ref === "root-unit" ? { ...part, status: "fail", note: "2 fail" } : part));
    assert.equal(releaseStatusOf(approved), "failed");
    assert.deepEqual(releaseFailed(approved), ["package/root-unit"]);
    // Bước fail CŨ bị lần chạy sau đè: chỉ mục MỚI NHẤT theo `at` mới nói.
    const recovered = realRecord();
    recovered.steps.push(step({ step: "package", status: "pass", at: "2026-12-09T00:00:00.000Z", source: { kind: "suite", ref: "root-unit" }, facts: { fail: 0 } }));
    assert.deepEqual(releaseFailed(recovered), ["package/herdview-unit"], "lần chạy sau đạt thì bước ấy không còn fail");
  });

  test("đồng hồ trôi không chuyển trạng thái: hai lần gọi cách nhau một ngày cho cùng kết quả", () => {
    const record = serving();
    const realNow = Date.now;
    try {
      // Trạng thái là hàm của bản ghi: đẩy "bây giờ" đi một năm cũng không đổi gì.
      Date.now = () => Date.parse("2026-12-09T00:00:00.000Z");
      const first = releaseStatusOf(record);
      Date.now = () => Date.parse("2027-12-09T00:00:00.000Z");
      const second = releaseStatusOf(record);
      assert.equal(first, "verified-serving");
      assert.equal(second, first, "một ngày (hay một năm) sau, cùng bản ghi, cùng trạng thái");
      // Và bản ghi chưa đủ thì thời gian không làm nó đủ: probe `pending` mãi là `pending`.
      const pending = serving();
      pending.deploys[0]!.probe = "pending";
      pending.steps = pending.steps.filter((part) => part.step !== "probe");
      Date.now = () => Date.parse("2030-01-01T00:00:00.000Z");
      assert.equal(releaseStatusOf(pending), "approved-unprobed");
    } finally {
      Date.now = realNow;
    }
    // Bản thân bộ tính trạng thái không đọc đồng hồ: nguồn phải không có `Date.now`/`new Date`.
    assert.equal(releaseStatusOf.toString().includes("Date.now"), false);
  });
});

describe("hình dạng cho UI", () => {
  test("sáu bước, ba suite nằm DƯỚI bước Package, đúng thứ tự §3", () => {
    assert.deepEqual([...RELEASE_STEPS], ["bump", "tag", "package", "registry", "deploy", "probe"]);
    const record = realRecord();
    const proofs = releaseProofs(record);
    assert.deepEqual(proofs.map((entry) => entry.label), ["bump", "tag", "package", "package/root-unit", "package/herdview-unit", "package/verify-full", "registry", "deploy", "probe"]);
    assert.deepEqual(proofs.filter((entry) => entry.suite !== null).map((entry) => entry.step), ["package", "package", "package"], "suite là nhánh của Package");
    assert.equal(proofLabel(record.steps[3]!), "package/root-unit");
    assert.equal(proofLabel(record.steps[0]!), "bump");
  });

  test("bản tóm tắt cho list: §6 đủ trường, `failed` ≤ 6, `deploys` đếm mục", () => {
    const summary = summarizeRelease(realRecord());
    assert.deepEqual(summary, {
      releaseId: ID, version: "0.16.11", commit: COMMIT, tag: "v0.16.11",
      firstRecordedAt: "2026-12-07T16:53:37.208Z", updatedAt: "2026-12-08T02:30:41.585Z",
      status: "failed", failed: ["package/root-unit", "package/herdview-unit"], deploys: 1,
    });
    const noisy = serving();
    noisy.steps = noisy.steps.map((part) => ({ ...part, status: "fail" as const, note: null }));
    assert.equal(summarizeRelease(noisy).failed.length, 6, "sáu nhãn là trần của một hàng");
  });
});

describe("thiết bị đọc lại câu trả lời", () => {
  test("release.list: hàng hỏng bị bỏ, `missing` đọc được, nextCursor rác thành null", () => {
    const good = summarizeRelease(realRecord());
    const list = readReleaseList({
      ok: true,
      records: [good, { ...good, releaseId: "not-an-id" }, { ...good, commit: "abc" }, { ...good, status: "serving" }, { ...good, version: "" }],
      nextCursor: "2026-12-07T16:53:37.208Z", skipped: 2, source: "store",
    });
    assert.equal(list.ok, true);
    assert.ok(list.ok);
    assert.deepEqual(list.records.map((row) => row.releaseId), [ID], "chỉ hàng đúng §6 được vẽ");
    assert.equal(list.nextCursor, "2026-12-07T16:53:37.208Z");
    assert.equal(list.skipped, 2);
    const missing = readReleaseList({ ok: true, records: [], nextCursor: null, skipped: 0, source: "missing" });
    assert.ok(missing.ok);
    assert.equal(missing.source, "missing", "thiếu thư mục kho là 'chưa có nguồn', không phải lỗi");
    assert.deepEqual(readReleaseList({ ok: true, records: [], nextCursor: "không phải mốc" }), { ok: true, records: [], nextCursor: null, skipped: 0, source: "store" });
    assert.deepEqual(readReleaseList({ ok: false, error: "invalid" }), { ok: false, error: "invalid" });
    assert.deepEqual(readReleaseList(null), { ok: false, error: "invalid" });
  });

  test("release.read: bản ghi lọc lại cộng trạng thái; `not_found` và `invalid` đọc thẳng", () => {
    const read = readReleaseRecord({ ok: true, record: overTheWire(realRecord()) });
    assert.equal(read.ok, true);
    assert.ok(read.ok);
    assert.equal(read.record.status, "failed");
    assert.equal(read.record.releaseId, ID);
    assert.deepEqual(readReleaseRecord({ ok: false, error: "not_found" }), { ok: false, error: "not_found" });
    assert.deepEqual(readReleaseRecord({ ok: false, error: "invalid" }), { ok: false, error: "invalid" });
    assert.deepEqual(readReleaseRecord({ ok: true, record: { schema: "x" } }), { ok: false, error: "invalid" }, "bản ghi hỏng không thành câu trả lời");
  });
});

// §4 `offline`: mất kết nối thì dữ liệu đã quan sát được GIỮ, nhưng không nhãn nào được gọi là "đang
// phục vụ" — trạng thái hiện tại cần một host trả lời được.
test("offline: trạng thái đổi thành 'observed', không nhãn nào còn nói đang phục vụ", () => {
  for (const status of ["verified-serving", "approved-unprobed", "unproven", "failed"] as const) {
    assert.equal(releaseStatusView(status, true), status, `${status} giữ nguyên khi còn kết nối`);
    assert.equal(releaseStatusView(status, false), "observed", `${status} thành 'đã quan sát' khi mất kết nối`);
  }
  // Hàm thuần: cùng đầu vào, cùng đầu ra, không đọc gì bên ngoài.
  assert.equal(releaseStatusView("verified-serving", false), releaseStatusView("verified-serving", false));
});
