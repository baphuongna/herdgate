/*
 * Bằng chứng phát hành (O9-4) — phần dùng chung server ↔ thiết bị, thuần (không import `node:*`).
 *
 * Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O9-release-core.md` §1 (kho), §2 (hình dạng, luật
 * "đang phục vụ, đã kiểm"), §6 (phác O9-4); `02-design-release.md` §3.1–§3.2, §4–§5. Quyết định D12.
 *
 * Đường đi: thiết bị gọi RPC ĐỌC `release.list` / `release.read` (backend `tui`, scope `read`) → adapter
 * tự đọc kho `records/*.json` trên MÁY NÀY (adapter/release-records.ts), không qua socket Herdr — nên
 * câu trả lời có cả khi herdr-core/TUI chết. **Không có RPC nào chạy, duyệt, deploy, rollback hay sửa
 * file**: hai lệnh này chỉ đọc, và bộ lọc ở đây là chốt chặn thứ hai của kho (file do CLI ghi, nhưng
 * bridge không tin một file nằm trên đĩa).
 *
 * Hình dạng gửi đi là §2 đã lọc: đúng các trường §2; `facts`/`expected`/`observed`/`note` cắt ≤ 240 ký tự
 * và BỎ giá trị mang token đường dẫn tuyệt đối (`https://`, digest sha512 base64 vẫn giữ — chúng không
 * phải đường dẫn). `repo.origin` bỏ `user:pass@` nếu lỡ có.
 *
 * Trạng thái tính TỪ BẢN GHI, không từ đồng hồ: đồng hồ trôi không thể chuyển một bước sang "đạt".
 */

/** `herdgate.release-proof.v1` — phiên bản hình dạng của kho (§2). */
export const RELEASE_SCHEMA = "herdgate.release-proof.v1";

/** Hai lệnh đọc. Không có lệnh ghi: danh sách này là toàn bộ bề mặt `release.*`. */
export const RELEASE_READ_METHODS = ["release.read", "release.list"] as const;
export type ReleaseReadMethod = (typeof RELEASE_READ_METHODS)[number];
const METHODS: ReadonlySet<string> = new Set(RELEASE_READ_METHODS);
export const isReleaseMethod = (method: string): method is ReleaseReadMethod => METHODS.has(method);

/** Sáu bước của §3, đúng thứ tự (Stepper/ol đọc theo danh sách này). */
export const RELEASE_STEPS = ["bump", "tag", "package", "registry", "deploy", "probe"] as const;
export type ReleaseStepId = (typeof RELEASE_STEPS)[number];
/** Ba suite bắt buộc nằm DƯỚI bước Package (§2: mỗi suite một `StepProof` với `source.kind: "suite"`). */
export const RELEASE_SUITES = ["root-unit", "herdview-unit", "verify-full"] as const;
export type ReleaseSuite = (typeof RELEASE_SUITES)[number];
export const STEP_STATUSES = ["pass", "fail", "pending", "skipped"] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];
export const SOURCE_KINDS = ["git", "npm", "tarball", "file", "systemd", "http", "owner", "suite"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const PROBE_RESULTS = ["pass", "fail", "pending"] as const;

/** Giới hạn của §4: một giá trị ≤ 240 ký tự, một bản ghi ≤ 40 khoá `facts`. */
export const RELEASE_TEXT_MAX = 240;
export const RELEASE_FACTS_MAX = 40;
/** Một file trong kho (§1: cap 256 KiB). Trên ngưỡng này không phải bản ghi của kho. */
export const MAX_RECORD_BYTES = 256 * 1024;
/** Trần quét và trần trang của `release.list` (§3 của brief). */
export const MAX_RECORDS_SCAN = 200;
export const DEFAULT_RELEASE_LIMIT = 20;
export const MAX_RELEASE_LIMIT = 50;
/** Một file quá dài là file lạ: bỏ cả bản ghi, không cắt lịch sử của nó (§2 "lịch sử giữ nguyên"). */
export const MAX_RECORD_STEPS = 1000;
export const MAX_RECORD_DEPLOYS = 200;

const RELEASE_ID = /^rel_[0-9a-f]{7}_[0-9A-Za-z.+~-]+$/u;
const RELEASE_FILE = /^rel_[0-9a-f]{7}_[A-Za-z0-9.+~-]+\.json$/u;
const COMMIT = /^[0-9a-f]{40}$/u;
const FACT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/u;
const CONTROL = /[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/gu;
/** `sha512-…` / base64 88 ký tự của digest: có `/` bên trong, và KHÔNG phải đường dẫn. */
const DIGEST_BASE64 = /^(?:sha512-)?[A-Za-z0-9+/]{86}==$/u;
/**
 * Token đường dẫn tuyệt đối, đúng regex của brief §4: một `/` (không phải `//`), một `~/`, hoặc ổ đĩa
 * Windows. `https://host/…` không khớp (`/` đầu tiên đứng sau `:`, cái thứ hai sau `/`).
 */
const ABSOLUTE_TOKEN = /(?:^|[\s"'(=])(?:\/[^\s/]|~\/|[A-Za-z]:[\\/])/u;

export const isReleaseId = (value: unknown): value is string => typeof value === "string" && RELEASE_ID.test(value);
export const isReleaseFileName = (name: string): boolean => RELEASE_FILE.test(name);
export const isFullCommit = (value: unknown): value is string => typeof value === "string" && COMMIT.test(value);
const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u.test(value) && !Number.isNaN(Date.parse(value));
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(set: readonly T[], value: unknown): value is T => typeof value === "string" && (set as readonly string[]).includes(value);

// ---- hình dạng đã lọc (§2) ----

export type ReleaseFacts = Record<string, string | number | boolean | null>;
export interface StepSource {
  kind: SourceKind;
  /** commit, tag, URL origin, tên unit, tên suite — không bao giờ là đường dẫn. */
  ref: string;
}
export interface StepProof {
  step: ReleaseStepId;
  status: StepStatus;
  at: string;
  durationMs: number;
  expected: string | null;
  observed: string | null;
  source: StepSource;
  note: string | null;
  facts: ReleaseFacts;
}
export interface OwnerApproval {
  by: string;
  at: string;
  note: string;
}
export interface DeployRecord {
  deployId: string;
  environment: string;
  at: string;
  unit: string;
  facts: ReleaseFacts;
  ownerApproval: OwnerApproval | null;
  rollbackOf: string | null;
  probe: "pass" | "fail" | "pending";
}
export interface ReleaseRepo {
  origin: string | null;
  commit: string;
  tag: string;
  package: string;
  version: string;
}
export interface ReleaseRecord {
  schema: typeof RELEASE_SCHEMA;
  releaseId: string;
  repo: ReleaseRepo;
  firstRecordedAt: string;
  updatedAt: string;
  steps: StepProof[];
  deploys: DeployRecord[];
}

/** §2, luật "đang phục vụ, đã kiểm" — bốn trạng thái, không có trạng thái thứ năm. */
export const RELEASE_STATUSES = ["verified-serving", "approved-unprobed", "unproven", "failed"] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

/** Bản tóm tắt cho `release.list` (§6 của brief). */
export interface ReleaseSummary {
  releaseId: string;
  version: string;
  /** 40 hex của commit đã phát hành. */
  commit: string;
  tag: string;
  firstRecordedAt: string;
  updatedAt: string;
  status: ReleaseStatus;
  /** Nhãn bước đã fail (≤ 6), đọc được bằng chữ — không dựa vào màu. */
  failed: string[];
  /** Số `deploys[]` của bản ghi (mỗi lần deploy/rollback là một mục). */
  deploys: number;
}
export interface ReleaseRecordView extends ReleaseRecord {
  status: ReleaseStatus;
}

export type ReleaseListResult =
  | { ok: true; records: ReleaseSummary[]; nextCursor: string | null; skipped: number; source: "store" | "missing" }
  | { ok: false; error: "invalid" };
export type ReleaseReadResult =
  | { ok: true; record: ReleaseRecordView }
  | { ok: false; error: "not_found" | "invalid" };

// ---- bộ lọc ----

/** Chuỗi in được: cắt ≤ `max`, bỏ ký tự điều khiển, và từ chối nếu còn token đường dẫn tuyệt đối. */
export function releaseText(value: string, max = RELEASE_TEXT_MAX): string | null {
  const cut = value.replace(CONTROL, "").slice(0, max);
  // Digest base64 có `/` và vẫn là digest, không phải đường dẫn: kiểm cả chuỗi đã cắt.
  if (ABSOLUTE_TOKEN.test(cut) && !DIGEST_BASE64.test(cut.trim())) return null;
  return cut;
}

const textOrNull = (value: unknown, max = RELEASE_TEXT_MAX): string | null => (typeof value === "string" ? releaseText(value, max) : null);

/** Một giá trị `facts`: vô hướng in được, hoặc `null` khi mang đường dẫn (bỏ cặp khoá-giá trị). */
function factValue(value: unknown): { keep: true; value: string | number | boolean | null } | { keep: false } {
  if (value === null || typeof value === "boolean") return { keep: true, value };
  if (typeof value === "number") return Number.isFinite(value) ? { keep: true, value } : { keep: false };
  if (typeof value !== "string") return { keep: false };
  const text = releaseText(value);
  return text === null ? { keep: false } : { keep: true, value: text };
}

function factsOf(raw: unknown): ReleaseFacts {
  if (!isRecord(raw)) return {};
  const out: ReleaseFacts = {};
  let kept = 0;
  for (const key of Object.keys(raw).sort()) {
    if (kept >= RELEASE_FACTS_MAX) break;
    if (!FACT_KEY.test(key)) continue;
    const value = factValue(raw[key]);
    if (!value.keep) continue;
    out[key] = value.value;
    kept += 1;
  }
  return out;
}

/** `repo.origin`: bỏ `user:pass@` nếu lỡ có; chỉ nhận URL http(s)/ssh/git không query/fragment. */
export function releaseOrigin(raw: unknown): string | null {
  if (typeof raw !== "string" || raw === "") return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:" && url.protocol !== "ssh:" && url.protocol !== "git:") return null;
  if (url.search !== "" || url.hash !== "") return null;
  url.username = "";
  url.password = "";
  const href = url.href;
  const text = releaseText(href, 200);
  return text === null || text === "" ? null : text;
}

function stepOf(raw: unknown): StepProof | null {
  if (!isRecord(raw)) return null;
  const step = raw["step"];
  const status = raw["status"];
  const source = raw["source"];
  if (!oneOf(RELEASE_STEPS, step) || !oneOf(STEP_STATUSES, status)) return null;
  if (!isIsoDate(raw["at"])) return null;
  if (!isRecord(source) || !oneOf(SOURCE_KINDS, source["kind"])) return null;
  const ref = textOrNull(source["ref"], 200);
  if (ref === null || ref === "") return null;
  const duration = raw["durationMs"];
  const expected = raw["expected"] === undefined || raw["expected"] === null ? null : textOrNull(raw["expected"]);
  const observed = raw["observed"] === undefined || raw["observed"] === null ? null : textOrNull(raw["observed"]);
  const note = raw["note"] === undefined || raw["note"] === null ? null : textOrNull(raw["note"]);
  return {
    step,
    status,
    at: raw["at"],
    durationMs: typeof duration === "number" && Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : 0,
    expected,
    observed,
    source: { kind: source["kind"], ref },
    note,
    facts: factsOf(raw["facts"]),
  };
}

function approvalOf(raw: unknown): OwnerApproval | null {
  if (!isRecord(raw)) return null;
  const by = textOrNull(raw["by"], 64);
  const at = isIsoDate(raw["at"]) ? raw["at"] : null;
  const note = textOrNull(raw["note"], 400);
  if (by === null || by === "" || at === null) return null;
  return { by, at, note: note ?? "" };
}

function deployOf(raw: unknown): DeployRecord | null {
  if (!isRecord(raw)) return null;
  const deployId = textOrNull(raw["deployId"], 80);
  const environment = textOrNull(raw["environment"], 32);
  const unit = textOrNull(raw["unit"], 128);
  if (deployId === null || deployId === "" || environment === null || environment === "") return null;
  if (!isIsoDate(raw["at"]) || !oneOf(PROBE_RESULTS, raw["probe"])) return null;
  const rollbackOf = raw["rollbackOf"];
  if (rollbackOf !== null && rollbackOf !== undefined && !isReleaseId(rollbackOf)) return null;
  return {
    deployId,
    environment,
    at: raw["at"],
    unit: unit ?? "",
    facts: factsOf(raw["facts"]),
    ownerApproval: approvalOf(raw["ownerApproval"]),
    rollbackOf: typeof rollbackOf === "string" ? rollbackOf : null,
    probe: raw["probe"],
  };
}

/**
 * Một bản ghi đọc từ kho (hoặc từ câu trả lời của adapter), đã lọc; `null` khi không phải §2 — bản ghi
 * hỏng thì không có gì để vẽ, và một bước hỏng làm cả bản ghi không đáng tin (fail closed): lịch sử
 * thiếu một mục là lịch sử sai, không phải lịch sử ngắn.
 */
export function whitelistReleaseRecord(raw: unknown): ReleaseRecord | null {
  if (!isRecord(raw)) return null;
  if (raw["schema"] !== RELEASE_SCHEMA) return null;
  const releaseId = raw["releaseId"];
  if (!isReleaseId(releaseId)) return null;
  const repo = raw["repo"];
  if (!isRecord(repo) || !isFullCommit(repo["commit"])) return null;
  const tag = textOrNull(repo["tag"], 128);
  const name = textOrNull(repo["package"], 128);
  const version = textOrNull(repo["version"], 64);
  if (tag === null || tag === "" || name === null || name === "" || version === null || version === "") return null;
  if (!isIsoDate(raw["firstRecordedAt"]) || !isIsoDate(raw["updatedAt"])) return null;
  const steps = raw["steps"];
  const deploys = raw["deploys"];
  if (!Array.isArray(steps) || !Array.isArray(deploys)) return null;
  if (steps.length > MAX_RECORD_STEPS || deploys.length > MAX_RECORD_DEPLOYS) return null;
  const cleanSteps: StepProof[] = [];
  for (const step of steps) {
    const clean = stepOf(step);
    if (clean === null) return null;
    cleanSteps.push(clean);
  }
  const cleanDeploys: DeployRecord[] = [];
  for (const deploy of deploys) {
    const clean = deployOf(deploy);
    if (clean === null) return null;
    cleanDeploys.push(clean);
  }
  return {
    schema: RELEASE_SCHEMA,
    releaseId,
    repo: { origin: releaseOrigin(repo["origin"]), commit: repo["commit"], tag, package: name, version },
    firstRecordedAt: raw["firstRecordedAt"],
    updatedAt: raw["updatedAt"],
    steps: cleanSteps,
    deploys: cleanDeploys,
  };
}

// ---- trạng thái: tính từ bản ghi, không từ đồng hồ ----

const atMs = (step: { at: string }): number => Date.parse(step.at);

/** Mục MỚI NHẤT theo `at` (hoà thì mục sau trong mảng thắng — thứ tự kho đã ghi). */
function latestOf(steps: readonly StepProof[], match: (step: StepProof) => boolean): StepProof | null {
  let best: StepProof | null = null;
  for (const step of steps) {
    if (!match(step)) continue;
    if (best === null || atMs(step) >= atMs(best)) best = step;
  }
  return best;
}

const isSuiteStep = (step: StepProof): boolean => step.source.kind === "suite";
const isTarballStep = (step: StepProof): boolean => step.step === "package" && step.source.kind !== "suite";

/** Nhãn của một bằng chứng: tên bước, hoặc `package/<suite>` cho ba nhánh suite của bước Package. */
export function proofLabel(step: StepProof): string {
  return isSuiteStep(step) && step.step === "package" ? `package/${step.source.ref}` : step.step;
}

/** Sáu bước (Package tách tarball + ba suite) với bằng chứng mới nhất của mỗi nhánh; thiếu → `null`. */
export interface ReleaseProof {
  label: string;
  step: ReleaseStepId;
  suite: ReleaseSuite | null;
  proof: StepProof | null;
}
export function releaseProofs(record: ReleaseRecord): ReleaseProof[] {
  const plain = (step: ReleaseStepId): ReleaseProof => ({
    label: step,
    step,
    suite: null,
    proof: latestOf(record.steps, (candidate) => candidate.step === step && !(step === "package" && isSuiteStep(candidate))),
  });
  const suite = (ref: ReleaseSuite): ReleaseProof => ({
    label: `package/${ref}`,
    step: "package",
    suite: ref,
    proof: latestOf(record.steps, (candidate) => candidate.step === "package" && isSuiteStep(candidate) && candidate.source.ref === ref),
  });
  return [plain("bump"), plain("tag"), plain("package"), ...RELEASE_SUITES.map(suite), plain("registry"), plain("deploy"), plain("probe")];
}

/** Nhãn của mọi bằng chứng đang `fail` (mới nhất của mỗi nhánh), theo thứ tự sáu bước. */
export function releaseFailed(record: ReleaseRecord): string[] {
  const failed: string[] = [];
  for (const entry of releaseProofs(record)) if (entry.proof?.status === "fail" && !failed.includes(entry.label)) failed.push(entry.label);
  return failed;
}

/** Bốn bước "giấy tờ" mà §2 đòi pass trước khi bất cứ deploy nào được gọi là đã kiểm. */
const REQUIRED: readonly string[] = ["bump", "tag", "package", ...RELEASE_SUITES.map((suite) => `package/${suite}`), "registry"];

/**
 * Deploy chứng minh "đang phục vụ, đã kiểm" (§2): bản ghi deploy có `ownerApproval`, `probe` của nó
 * `pass`, VÀ một bước `probe` `pass` sau `deploy.at` gắn đúng `deployId`. Không có nó thì không có
 * trạng thái đó — một lần probe cũ không chứng minh bytes đang phục vụ hôm nay.
 */
function verifiedDeploy(record: ReleaseRecord): DeployRecord | null {
  for (const deploy of [...record.deploys].reverse()) {
    if (deploy.ownerApproval === null || deploy.probe !== "pass") continue;
    const proof = record.steps.findLast(
      (step) => step.step === "probe" && step.status === "pass" && step.facts["deployId"] === deploy.deployId && atMs(step) > Date.parse(deploy.at),
    );
    if (proof !== undefined) return deploy;
  }
  return null;
}

/**
 * §2 "đang phục vụ, đã kiểm", theo thứ tự: có bước fail → `failed`; bốn bước đầu + ba suite đều pass →
 * `verified-serving` khi có deploy được duyệt và probe pass, `approved-unprobed` khi mới có duyệt, còn
 * lại `unproven` (thiếu/skipped/pending). Đọc đúng bản ghi: `Date.now()` không có mặt ở đây.
 */
export function releaseStatusOf(record: ReleaseRecord): ReleaseStatus {
  if (releaseFailed(record).length > 0) return "failed";
  const proofs = new Map(releaseProofs(record).map((entry) => [entry.label, entry.proof]));
  const complete = REQUIRED.every((label) => proofs.get(label)?.status === "pass");
  if (!complete) return "unproven";
  if (verifiedDeploy(record) !== null) return "verified-serving";
  return record.deploys.some((deploy) => deploy.ownerApproval !== null) ? "approved-unprobed" : "unproven";
}

/**
 * §4 `offline`: mất kết nối thì KHÔNG nhãn nào được gọi là "đang phục vụ" — bản ghi vẫn là bản đã quan
 * sát, không phải trạng thái hiện tại. Một hàm thuần để luật này có test riêng, không nằm rải trong JSX.
 */
export function releaseStatusView(status: ReleaseStatus, online: boolean): ReleaseStatus | "observed" {
  return online ? status : "observed";
}

/** §6 của brief: hàng của `release.list` — đủ để đọc một dòng, không mang cả bản ghi. */
export function summarizeRelease(record: ReleaseRecord): ReleaseSummary {
  return {
    releaseId: record.releaseId,
    version: record.repo.version,
    commit: record.repo.commit,
    tag: record.repo.tag,
    firstRecordedAt: record.firstRecordedAt,
    updatedAt: record.updatedAt,
    status: releaseStatusOf(record),
    failed: releaseFailed(record).slice(0, 6),
    deploys: record.deploys.length,
  };
}

// ---- tham số ở biên server ----

export class ReleaseParamError extends Error {
  readonly code = "invalid_params";
}

export type ReleaseCall =
  | { method: "release.read"; releaseId: string }
  | { method: "release.list"; cursor?: string; limit: number };

/**
 * Kiểm tham số trước khi chạm kho: một `releaseId` không đúng dạng, một `cursor` không phải mốc ISO,
 * một `limit` ngoài 1..50 đều là `invalid` — không đoán, không kẹp im lặng.
 */
export function parseReleaseCall(method: string, raw: unknown): ReleaseCall {
  if (!isReleaseMethod(method)) throw new ReleaseParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  if (method === "release.read") {
    const releaseId = params["releaseId"];
    if (!isReleaseId(releaseId)) throw new ReleaseParamError("releaseId must look like rel_<commit 7>_<version>");
    return { method, releaseId };
  }
  const cursor = params["cursor"];
  if (cursor !== undefined && cursor !== null && !isIsoDate(cursor)) throw new ReleaseParamError("cursor must be an ISO 8601 timestamp as `nextCursor` gave it");
  const limit = params["limit"];
  if (limit !== undefined && !(typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && limit <= MAX_RELEASE_LIMIT)) {
    throw new ReleaseParamError(`limit must be a whole number from 1 to ${MAX_RELEASE_LIMIT}`);
  }
  return {
    method,
    ...(typeof cursor === "string" ? { cursor } : {}),
    limit: typeof limit === "number" ? limit : DEFAULT_RELEASE_LIMIT,
  };
}

// ---- phía thiết bị: đọc lại đúng dạng adapter gửi ----

/**
 * `release.list` như thiết bị đọc: mỗi hàng được kiểm LẠI hình dạng (không tin một câu trả lời dựng sẵn —
 * hàng thiếu commit 40 hex hay trạng thái lạ thì bỏ, không vẽ nửa vời). Trạng thái đi kèm hàng là của
 * adapter, tính từ bản ghi đầy đủ; thiết bị không có bản ghi để tính lại và không bịa.
 */
export function readReleaseList(raw: unknown): ReleaseListResult {
  if (!isRecord(raw) || raw["ok"] !== true || !Array.isArray(raw["records"])) return { ok: false, error: "invalid" };
  const records: ReleaseSummary[] = [];
  for (const row of raw["records"]) {
    const summary = summaryOf(row);
    if (summary !== null) records.push(summary);
  }
  const nextCursor = raw["nextCursor"];
  const skipped = raw["skipped"];
  return {
    ok: true,
    records,
    nextCursor: typeof nextCursor === "string" && isIsoDate(nextCursor) ? nextCursor : null,
    skipped: typeof skipped === "number" && Number.isInteger(skipped) && skipped > 0 ? skipped : 0,
    source: raw["source"] === "missing" ? "missing" : "store",
  };
}

const SUMMARY_STATUS = new Set<string>(RELEASE_STATUSES);

function summaryOf(raw: unknown): ReleaseSummary | null {
  if (!isRecord(raw)) return null;
  const releaseId = raw["releaseId"];
  const commit = raw["commit"];
  const version = textOrNull(raw["version"], 64);
  const tag = textOrNull(raw["tag"], 128);
  const status = raw["status"];
  if (!isReleaseId(releaseId) || !isFullCommit(commit) || version === null || version === "" || tag === null || tag === "") return null;
  if (typeof status !== "string" || !SUMMARY_STATUS.has(status)) return null;
  if (!isIsoDate(raw["firstRecordedAt"]) || !isIsoDate(raw["updatedAt"])) return null;
  const failed = Array.isArray(raw["failed"])
    ? raw["failed"].filter((label): label is string => typeof label === "string" && label.length > 0 && label.length <= 64).slice(0, 6)
    : [];
  const deploys = raw["deploys"];
  return {
    releaseId,
    version,
    commit,
    tag,
    firstRecordedAt: raw["firstRecordedAt"],
    updatedAt: raw["updatedAt"],
    status: status as ReleaseStatus,
    failed,
    deploys: typeof deploys === "number" && Number.isInteger(deploys) && deploys >= 0 ? deploys : 0,
  };
}

/** `release.read` như thiết bị đọc: bản ghi lọc lại, cộng trạng thái tính từ chính nó. */
export function readReleaseRecord(raw: unknown): ReleaseReadResult {
  if (!isRecord(raw) || raw["ok"] !== true) {
    const error = isRecord(raw) && (raw["error"] === "not_found" || raw["error"] === "invalid") ? raw["error"] : "invalid";
    return { ok: false, error };
  }
  const record = whitelistReleaseRecord(raw["record"]);
  if (record === null) return { ok: false, error: "invalid" };
  return { ok: true, record: { ...record, status: releaseStatusOf(record) } };
}
