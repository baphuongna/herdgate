// O9-4 (brief §2, O9-release-core.md §1): adapter đọc kho bằng chứng phát hành trên máy này —
// thư mục đúng như CLI (`bin/release-proof.mjs`), mỗi file ≤ 256 KiB, tên file phải khớp `releaseId`,
// sắp `firstRecordedAt` giảm dần, cursor loại trừ, và KHÔNG ghi gì vào kho.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createReleaseStore, readReleaseStore, releaseRecordsDir, type ReleaseStore } from "../adapter/release-records.ts";
import type { ReleaseListResult, ReleaseReadResult } from "../src/lib/protocol/release.ts";

/** The two answers, typed: `call` is `unknown` on the wire, these are the shapes the device reads. */
const listOf = async (store: ReleaseStore, params: Record<string, unknown>): Promise<ReleaseListResult> =>
  (await store.call("release.list", params)) as ReleaseListResult;
const readOf = async (store: ReleaseStore, params: Record<string, unknown>): Promise<ReleaseReadResult> =>
  (await store.call("release.read", params)) as ReleaseReadResult;

const COMMIT = "7d98c58af547c84929e839db6a84f94d259520b8";

/** Một bản ghi hợp lệ tối thiểu nhưng đủ §2 (ba suite pass, deploy chưa duyệt). */
function record(id: string, version: string, firstRecordedAt: string, commit = id.slice(4, 11).padEnd(7, "0")) {
  const full = `${commit}${"0".repeat(40 - commit.length)}`;
  return {
    schema: "herdgate.release-proof.v1",
    releaseId: id,
    repo: { origin: "https://github.com/baphuongna/herdgate.git", commit: full, tag: `v${version}`, package: "@bom0792/herdgate", version },
    firstRecordedAt,
    updatedAt: firstRecordedAt,
    steps: [
      { step: "bump", status: "pass", at: firstRecordedAt, durationMs: 1, expected: version, observed: version, source: { kind: "git", ref: full }, note: null, facts: {} },
      { step: "tag", status: "pass", at: firstRecordedAt, durationMs: 1, expected: full, observed: full, source: { kind: "git", ref: `v${version}` }, note: null, facts: {} },
      { step: "package", status: "pass", at: firstRecordedAt, durationMs: 1, expected: version, observed: version, source: { kind: "tarball", ref: "pkg.tgz" }, note: null, facts: {} },
      { step: "package", status: "pass", at: firstRecordedAt, durationMs: 1, expected: "exit 0", observed: "exit 0", source: { kind: "suite", ref: "root-unit" }, note: null, facts: {} },
      { step: "package", status: "pass", at: firstRecordedAt, durationMs: 1, expected: "exit 0", observed: "exit 0", source: { kind: "suite", ref: "herdview-unit" }, note: null, facts: {} },
      { step: "package", status: "pass", at: firstRecordedAt, durationMs: 1, expected: "exit 0", observed: "exit 0", source: { kind: "suite", ref: "verify-full" }, note: null, facts: {} },
      { step: "registry", status: "pass", at: firstRecordedAt, durationMs: 1, expected: "sha1 sha512", observed: "sha1 sha512", source: { kind: "npm", ref: `@bom0792/herdgate@${version}` }, note: null, facts: {} },
    ],
    deploys: [],
  };
}

/** A scratch store; every test gets its own and removes it. */
function store(t: { after: (fn: () => void) => void }): string {
  const root = mkdtempSync(join(tmpdir(), "hv-release-"));
  const dir = join(root, "records");
  mkdirSync(dir, { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return dir;
}

const env = (dir: string): NodeJS.ProcessEnv => ({ HERDGATE_RELEASE_RECORDS_DIR: dir });
const idOf = (version: string): string => `rel_${COMMIT.slice(0, 7)}_${version}`;

test("thư mục kho giải đúng như CLI: HERDGATE_RELEASE_RECORDS_DIR, rồi XDG_STATE_HOME, rồi ~/.local/state", () => {
  assert.equal(releaseRecordsDir({ env: env("/tmp/x"), home: "/home/u" }), "/tmp/x");
  assert.equal(releaseRecordsDir({ env: { XDG_STATE_HOME: "/state" }, home: "/home/u" }), "/state/herdgate/release-proof/records");
  assert.equal(releaseRecordsDir({ env: {}, home: "/home/u", platform: "linux" }), "/home/u/.local/state/herdgate/release-proof/records");
  assert.equal(releaseRecordsDir({ env: {}, home: "/home/u", platform: "darwin" }), "/home/u/Library/Application Support/herdgate/release-proof/records");
  assert.equal(releaseRecordsDir({ env: { LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" }, home: "/home/u", platform: "win32" }).endsWith("herdgate/release-proof/records"), true);
  // Đường dẫn tương đối trong env là tương đối với HOME, không phải với cwd của tiến trình.
  assert.equal(releaseRecordsDir({ env: env("state/records"), home: "/home/u" }), "/home/u/state/records");
});

test("thiếu thư mục là 'chưa có nguồn': records rỗng + source 'missing', không ném, không tạo thư mục", async () => {
  const root = mkdtempSync(join(tmpdir(), "hv-release-none-"));
  try {
    const dir = join(root, "not-there");
    const answer = await listOf(createReleaseStore({ env: env(dir) }), {});
    assert.deepEqual(answer, { ok: true, records: [], nextCursor: null, skipped: 0, source: "missing" });
    assert.equal(readdirSync(root).includes("not-there"), false, "adapter không tạo thư mục kho");
    assert.deepEqual(await readOf(createReleaseStore({ env: env(dir) }), { releaseId: idOf("0.16.11") }), { ok: false, error: "not_found" });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("file hỏng, file không phải schema v1, và file tên không khớp: bỏ và đếm `skipped`, không đoán", async (t) => {
  const dir = store(t);
  writeFileSync(join(dir, `${idOf("0.16.11")}.json`), JSON.stringify(record(idOf("0.16.11"), "0.16.11", "2026-12-07T16:53:37.208Z")));
  writeFileSync(join(dir, `${idOf("0.16.12")}.json`), "{not json");
  writeFileSync(join(dir, `${idOf("0.16.13")}.json`), JSON.stringify({ ...record(idOf("0.16.13"), "0.16.13", "2026-12-08T00:00:00.000Z"), schema: "herdgate.release-proof.v2" }));
  // Tên file và `releaseId` trong file phải trùng nhau: file bị đổi tên không được kể dưới id khác.
  writeFileSync(join(dir, `${idOf("0.16.14")}.json`), JSON.stringify(record(idOf("0.16.15"), "0.16.15", "2026-12-08T01:00:00.000Z")));
  // Tên không khớp luật `rel_<7 hex>_<version>` (ví dụ `.json` rơi vào đó) — cũng là `skipped`.
  writeFileSync(join(dir, "notes.json"), JSON.stringify({ hello: "world" }));
  const answer = await listOf(createReleaseStore({ env: env(dir) }), {});
  assert.equal(answer.ok, true);
  assert.ok(answer.ok);
  assert.deepEqual(answer.records.map((row) => row.releaseId), [idOf("0.16.11")], "chỉ bản ghi đúng §2 sống sót");
  assert.equal(answer.skipped, 4, "bốn file bị bỏ, đếm được — không im lặng");
  assert.equal(answer.source, "store");
});

test("một file quá 256 KiB là file lạ: bỏ, không đọc phần đầu", async (t) => {
  const dir = store(t);
  const good = record(idOf("0.16.11"), "0.16.11", "2026-12-07T16:53:37.208Z");
  writeFileSync(join(dir, `${idOf("0.16.11")}.json`), JSON.stringify(good));
  const huge = { ...record(idOf("0.16.12"), "0.16.12", "2026-12-08T00:00:00.000Z"), pad: "x".repeat(257 * 1024) };
  writeFileSync(join(dir, `${idOf("0.16.12")}.json`), JSON.stringify(huge));
  assert.ok(statSync(join(dir, `${idOf("0.16.12")}.json`)).size > 256 * 1024, "file thử thật sự quá ngưỡng");
  const answer = await listOf(createReleaseStore({ env: env(dir) }), {});
  assert.ok(answer.ok);
  assert.deepEqual(answer.records.map((row) => row.releaseId), [idOf("0.16.11")]);
  assert.equal(answer.skipped, 1);
  // Một symlink trỏ ra ngoài kho cũng không kéo nội dung vào câu trả lời.
  const outside = join(dir, "..", "outside.json");
  writeFileSync(outside, JSON.stringify(record(idOf("0.16.13"), "0.16.13", "2026-12-09T00:00:00.000Z")));
  symlinkSync(outside, join(dir, `${idOf("0.16.13")}.json`));
  const again = await listOf(createReleaseStore({ env: env(dir) }), {});
  assert.ok(again.ok);
  assert.deepEqual(again.records.map((row) => row.releaseId).sort(), [idOf("0.16.11")], "symlink không thành một bản ghi");
});

test("sắp `firstRecordedAt` GIẢM dần, `limit` là trần trang, `cursor` loại trừ hàng cuối", async (t) => {
  const dir = store(t);
  const dates = ["2026-12-05T00:00:00.000Z", "2026-12-08T00:00:00.000Z", "2026-12-06T00:00:00.000Z", "2026-12-07T00:00:00.000Z"];
  dates.forEach((when, index) => {
    const version = `0.16.1${index}`;
    writeFileSync(join(dir, `${idOf(version)}.json`), JSON.stringify(record(idOf(version), version, when)));
  });
  const store1 = createReleaseStore({ env: env(dir) });
  const first = await listOf(store1, { limit: 2 });
  assert.ok(first.ok);
  assert.deepEqual(first.records.map((row) => row.firstRecordedAt), ["2026-12-08T00:00:00.000Z", "2026-12-07T00:00:00.000Z"], "mới nhất trước");
  assert.equal(first.nextCursor, "2026-12-07T00:00:00.000Z");
  const second = await listOf(store1, { limit: 2, cursor: first.nextCursor });
  assert.ok(second.ok);
  assert.deepEqual(second.records.map((row) => row.firstRecordedAt), ["2026-12-06T00:00:00.000Z", "2026-12-05T00:00:00.000Z"], "cursor loại trừ, không lặp hàng đã đọc");
  assert.equal(second.nextCursor, null, "hết trang thì không có cursor");
  // Trang cuối đúng bằng phần còn lại: không cursor thừa.
  const exact = await listOf(store1, { limit: 2, cursor: "2026-12-06T00:00:00.000Z" });
  assert.ok(exact.ok);
  assert.equal(exact.records.length, 1);
  assert.equal(exact.nextCursor, null);
  // Trần limit: 51 bị từ chối ở biên server, không kẹp im lặng.
  assert.deepEqual(await listOf(store1, { limit: 51 }), { ok: false, error: "invalid" });
  assert.deepEqual(await listOf(store1, { cursor: "hôm qua" }), { ok: false, error: "invalid" });
  // `release.read` đúng id: đọc cả bản ghi + trạng thái; sai id: not_found, không fallback bản gần nhất.
  const read = await readOf(store1, { releaseId: idOf("0.16.12") });
  assert.ok(read.ok);
  assert.equal(read.record.releaseId, idOf("0.16.12"));
  assert.equal(read.record.status, "unproven", "bảy bước pass, không deploy: chưa phải đang phục vụ");
  assert.deepEqual(await readOf(store1, { releaseId: idOf("9.9.9") }), { ok: false, error: "not_found" });
  assert.deepEqual(await readOf(store1, {}), { ok: false, error: "invalid" });
});

test("một bản ghi có đúng hình dạng bản ghi thật 0.16.11 (dựng trong kho tạm): trạng thái `failed` với đúng hai suite", async (t) => {
  const dir = store(t);
  // Bản ghi thật chỉ có trên máy chủ; ở đây dựng đúng hình dạng của nó từ file, không chép nội dung kho.
  const real = record(idOf("0.16.11"), "0.16.11", "2026-12-07T16:53:37.208Z", COMMIT);
  real.steps = real.steps.map((part) => (part.source.kind === "suite" && part.source.ref !== "verify-full"
    ? { ...part, status: "fail", expected: "exit 0; 0 fail", observed: "exit 1; 2 fail", facts: { fail: 2 } } : part));
  writeFileSync(join(dir, `${idOf("0.16.11")}.json`), JSON.stringify(real));
  const read = await readOf(createReleaseStore({ env: env(dir) }), { releaseId: idOf("0.16.11") });
  assert.ok(read.ok);
  assert.equal(read.record.status, "failed");
  assert.equal(read.record.repo.commit, COMMIT);
  assert.deepEqual(read.record.steps.filter((part) => part.status === "fail").map((part) => part.source.ref), ["root-unit", "herdview-unit"]);
});

test("chỉ đọc: không ghi, không đụng mtime — so sha256 + mtime từng file trước và sau", async (t) => {
  const dir = store(t);
  const files = ["0.16.11", "0.16.12"].map((version) => {
    const path = join(dir, `${idOf(version)}.json`);
    writeFileSync(path, JSON.stringify(record(idOf(version), version, `2026-12-0${version.endsWith("11") ? 7 : 8}T00:00:00.000Z`)));
    // Một mốc cũ để một lần ghi lại lộ ra ngay.
    utimesSync(path, new Date("2026-01-01T00:00:00.000Z"), new Date("2026-01-01T00:00:00.000Z"));
    return { path, sha: createHash("sha256").update(readFileSync(path)).digest("hex"), mtime: statSync(path).mtimeMs };
  });
  const dirBefore = readdirSync(dir).sort();
  const store1 = createReleaseStore({ env: env(dir) });
  await listOf(store1, { limit: 50 });
  await readOf(store1, { releaseId: idOf("0.16.11") });
  await readOf(store1, { releaseId: idOf("7.7.7") });
  await listOf(store1, { limit: 51 });
  assert.deepEqual(readdirSync(dir).sort(), dirBefore, "không file nào được thêm hay bớt");
  for (const file of files) {
    assert.equal(createHash("sha256").update(readFileSync(file.path)).digest("hex"), file.sha, `${file.path} không đổi nội dung`);
    assert.equal(statSync(file.path).mtimeMs, file.mtime, `${file.path} không đổi mtime`);
  }
  assert.equal(statSync(dir).mtimeMs > 0, true);
});

test("readReleaseStore đếm `skipped` và giữ thứ tự; quét có trần 200 file", (t) => {
  const dir = store(t);
  for (let index = 0; index < 205; index++) {
    const version = `1.0.${index}`;
    writeFileSync(join(dir, `${idOf(version)}.json`), JSON.stringify(record(idOf(version), version, `2026-11-${String((index % 28) + 1).padStart(2, "0")}T00:00:00.000Z`)));
  }
  const read = readReleaseStore({ env: env(dir) });
  assert.equal(read.records.length, 200, "quét tối đa 200 file *.json, không đọc cả thư mục khổng lồ");
  assert.equal(read.missing, false);
  const sorted = read.records.map((entry) => entry.first);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => b - a), "giảm dần theo firstRecordedAt");
});
test("một file không thường (FIFO) mang tên bản ghi là file lạ: bỏ, không mở — bridge không bị treo", { skip: process.platform === "win32" }, (t) => {
  const dir = store(t);
  writeFileSync(join(dir, `${idOf("0.16.11")}.json`), JSON.stringify(record(idOf("0.16.11"), "0.16.11", "2026-12-07T16:53:37.208Z")));
  execFileSync("mkfifo", [join(dir, `${idOf("0.16.14")}.json`)]);
  // `open(O_RDONLY)` trên một FIFO không có bên ghi chờ mãi mãi. Adapter chạy đồng bộ trên vòng sự kiện của
  // bridge, nên không đồng hồ nào trong CÙNG tiến trình cứu được (kể cả timeout của test): đọc trong một
  // tiến trình con và giết nó sau 5 s — còn sống sau giờ đó là adapter đã mở FIFO.
  const program = [
    `import { readReleaseStore } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "adapter", "release-records.ts")).href)};`,
    `const { records, skipped } = readReleaseStore({ env: ${JSON.stringify(env(dir))} });`,
    "console.log(JSON.stringify({ ids: records.map((entry) => entry.record.releaseId), skipped }));",
  ].join("\n");
  const child = spawnSync(process.execPath, ["--input-type=module", "--eval", program], { encoding: "utf8", timeout: 5_000 });
  assert.equal(child.error, undefined, `adapter không được treo trên FIFO: ${child.error ?? ""} ${child.stderr ?? ""}`);
  assert.equal(child.status, 0, `tiến trình con kết thúc sạch: ${child.stderr ?? ""}`);
  assert.deepEqual(JSON.parse(child.stdout), { ids: [idOf("0.16.11")], skipped: 1 }, "chỉ bản ghi thật được đọc; FIFO bị bỏ và đếm");
});
test("kho tự từ chối mọi lệnh không phải hai lệnh đọc — kể cả khi bridge bị bypass", async () => {
  const store1 = createReleaseStore({ env: env("/nonexistent-release-store-for-test") });
  for (const method of ["release.approve", "release.run", "release.deploy", "release.rollback", "release.record", "release", ""]) {
    assert.deepEqual(await store1.call(method, { releaseId: idOf("0.16.11"), limit: 50 }), { ok: false, error: "invalid" }, method);
  }
});
