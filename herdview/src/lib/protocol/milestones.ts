/*
 * Chỉ mục mốc (O9-5, D13 `04-decisions.md:572–588`) — phần dùng chung server ↔ thiết bị, THUẦN
 * (không `node:*`): kiểu, luật gộp, sắp, lọc, cắt trang, và `hostId` của máy.
 *
 * Một câu: sau reload vẫn tìm lại đúng hồ sơ **theo ID** — request → verify → verdict, release →
 * probe → duyệt — bằng một RPC ĐỌC gộp, không đoán từ tên pane hay "release gần nhất".
 *
 * Ba nguồn, hai nơi đếm:
 *   • Agents — plugin đếm (`plugin/agents/server/milestone-index.mjs`, hàm thuần, đọc đúng những gì
 *     `reviewIndex()` đọc), đi lên dưới dạng mốc epoch-ms.
 *   • Phát hành — adapter đếm từ bản ghi đã whitelist của kho (`adapter/release-records.ts`), hàm thuần
 *     `milestonesOfRelease(record)` ở đây, đi lên dưới dạng ISO.
 *   • `hostId` — adapter tính, ở đây chỉ có hàm thuần nhận giống đã đọc sẵn.
 *
 * Luật cứng (§3): `at` **chỉ là thời gian ai đó đã ghi**, không bao giờ `Date.now()`; thiếu giờ → không
 * có dòng, đếm `skipped`. Một request chưa có verdict vẫn có dòng `request`; một release chưa deploy
 * thì không có dòng deploy — không có dòng cho thứ không tồn tại.
 *
 * §4: dòng là whitelist 11 khoá cố định + `environment` chỉ khi mốc có môi trường. Không đường dẫn,
 * không `note` của verdict, không reply, không brief, không tên pane, không session, không token.
 */

import { RELEASE_SUITES, isReleaseId, releaseProofs, releaseStatusOf, type ReleaseRecord } from "./release.ts";

/** Một lệnh đọc. Không có lệnh ghi: đây là toàn bộ bề mặt `milestone.*`. */
export const MILESTONE_READ_METHODS = ["milestone.list"] as const;
export type MilestoneReadMethod = (typeof MILESTONE_READ_METHODS)[number];
const METHODS: ReadonlySet<string> = new Set(MILESTONE_READ_METHODS);
export const isMilestoneMethod = (method: string): method is MilestoneReadMethod => METHODS.has(method);

/** Bảy mốc của §3. Ba loại Agents do plugin đếm; bốn loại phát hành do adapter đếm. */
export const MILESTONE_KINDS = ["request", "verdict", "verify", "release.recorded", "release.proof", "release.deploy", "release.approval"] as const;
export type MilestoneKind = (typeof MILESTONE_KINDS)[number];
const KIND_SET: ReadonlySet<string> = new Set(MILESTONE_KINDS);
export const isMilestoneKind = (value: unknown): value is MilestoneKind => typeof value === "string" && KIND_SET.has(value);
/** Ba loại của plugin — dòng của chúng mang bộ ba id request, không mang `releaseId`. */
export const AGENT_KINDS = ["request", "verdict", "verify"] as const;
const AGENT_KIND_SET: ReadonlySet<string> = new Set(AGENT_KINDS);

export const DEFAULT_MILESTONE_LIMIT = 50;
export const MAX_MILESTONE_LIMIT = 200;
/** Trần một trang đọc lại được ở phía thiết bị: quá số này là câu trả lời của người khác. */
export const MAX_MILESTONE_ROWS = 200;
/** `hostId` = 16 hex đầu của SHA-256 giống của máy (§5). Giống thô không bao giờ rời host. */
const HOST_ID = /^[0-9a-f]{16}$/;
export const isHostId = (value: unknown): value is string => typeof value === "string" && HOST_ID.test(value);

const COMMIT = /^[0-9a-f]{40}$/u;
/** `deployId` đúng như CLI ghi (`bin/release-proof.mjs:148`): `<environment>@<MainPID>` — id này đi vào `id` của dòng, tức vào con trỏ. */
const DEPLOY_ID = /^[a-z0-9][a-z0-9-]{0,31}@[0-9]+$/u;
/** Một tên nhánh/ref: chữ in được, không khoảng trắng, không bắt đầu bằng `/` hay `~`, không ổ đĩa, không `..` — tức không phải đường dẫn. */
const REF_NAME = /^(?!\/)(?!~)(?![A-Za-z]:)(?!.*(?:\.\.|\/\/))[\x21-\x7E]{1,80}$/u;
/** `sourceRef`: SHA 40 hex, hoặc một tên ref; một giá trị giống đường dẫn tuyệt đối là `null` (dòng vẫn còn). */
const sourceRefOf = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  if (COMMIT.test(value)) return value;
  return REF_NAME.test(value) ? value : null;
};
/** Id request/workflow/worker của plugin: hex và gạch nối, dài 1..64 (`subagents.ts` cùng luật). */
const REQUEST_ID = /^[0-9a-f][0-9a-f-]{0,63}$/u;
const TEXT_MAX = 80;
const STATUS_MAX = 40;
const CONTROL = /[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/gu;
/** Con trỏ keyset `<at-ms>:<id>`; id có thể chứa `:` (`release.proof:rel_x:package/tag`) nên chỉ cắt ở `:` đầu. */
/** Con trỏ = `<at-ms>:<id>`; `id` của mốc deploy mang `deployId` đúng dạng CLI (`gate@2574867`) nên phải nhận `@`. */
const CURSOR = /^\d{1,16}:[A-Za-z][A-Za-z0-9._:@/-]{0,180}$/u;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** ISO 8601 UTC như `at` được ghi: mili-giây tuỳ chọn (`whitelistReleaseRecord` cho phép thiếu). */
const ISO_ANY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u;

/**
 * Một mốc **chưa có `hostId`**: hai nửa (plugin, kho phát hành) đều dựng dạng này, adapter gắn
 * `hostId` lúc gộp. `at` là ISO để mọi mốc đi lên một dạng duy nhất.
 */
export interface MilestoneMoment {
  at: string;
  kind: MilestoneKind;
  id: string;
  workflowId: string | null;
  workerId: string | null;
  requestId: string | null;
  releaseId: string | null;
  sourceRef: string | null;
  status: string | null;
  label: string | null;
  /** Chỉ mốc `release.deploy` / `release.approval` mới có. */
  environment?: string;
}

/** Một dòng trên dây (§4): `MilestoneMoment` + `hostId` của máy đã gộp nó. */
export interface MilestoneRow extends MilestoneMoment {
  hostId: string;
}

export interface MilestoneSource {
  agents: { workers: number; reports: number; skipped: number };
  release: { records: number; skipped: number; missing: number };
}

export type MilestoneListResult =
  | { ok: true; rows: MilestoneRow[]; nextCursor: string | null; asOf: string; source: MilestoneSource }
  | { ok: false; error: "invalid" };

// ---- dựng dòng ----

const text = (value: unknown, max = TEXT_MAX): string | null => {
  if (typeof value !== "string" || value === "") return null;
  const cut = value.replace(CONTROL, "").slice(0, max);
  return cut === "" ? null : cut;
};
const status = (value: unknown): string | null => text(value, STATUS_MAX);
const sha = (value: unknown): string | null => (typeof value === "string" && COMMIT.test(value) ? value : null);
/**
 * Một mốc thời gian AI ĐÓ ĐÃ GHI, chuẩn hoá về ISO có mili-giây. Nhận cả dạng thiếu mili-giây
 * (`2026-12-06T01:00:00Z` — `whitelistReleaseRecord` cho phép) và chuẩn hoá, vì một mốc ghi tới giây vẫn
 * là mốc đã ghi: bỏ nó đi là mất một dòng thật. Chuỗi không phải ngày → `null`.
 */
const time = (value: unknown): string | null => {
  if (typeof value !== "string" || !ISO_ANY.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

/**
 * `id` bền của một mốc (§4): `${kind}:${requestId|releaseId}` cho mốc có đúng một cái, thêm
 * `${suffix}` khi hai mốc cùng kind cùng release khác nhau ở một chiều. Bền = cùng nguồn, cùng id;
 * hai mốc cùng mili-giây vẫn tách được, nên hai trang không bao giờ tráo dòng.
 */
const agentId = (kind: MilestoneKind, requestId: string): string => `${kind}:${requestId}`;
const releaseIdOf = (kind: MilestoneKind, release: string, suffix: string): string => `${kind}:${release}:${suffix}`;

/** Một dòng Agents từ mốc plugin gửi lên (epoch-ms) — sai dạng thì `null`, người gọi đếm `skipped`. */
function fromAgentMoment(raw: unknown): MilestoneMoment | null {
  if (!isRecord(raw)) return null;
  const kind = raw["kind"];
  if (typeof kind !== "string" || !AGENT_KIND_SET.has(kind)) return null;
  const requestId = raw["requestId"];
  if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) return null;
  const ms = raw["at"];
  // `at` của plugin là epoch ms; một số không hữu hạn hay âm không phải mốc.
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return null;
  const at = time(new Date(ms).toISOString());
  if (at === null) return null;
  const id = agentId(kind as MilestoneKind, requestId);
  if (raw["id"] !== id) return null;   // id phải đúng dạng của kind, không nhận id lạ
  return {
    at,
    kind: kind as MilestoneKind,
    id,
    workflowId: text(raw["workflowId"], 64),
    workerId: text(raw["workerId"], 64),
    requestId,
    releaseId: null,
    sourceRef: sourceRefOf(raw["sourceRef"]),
    status: status(raw["status"]),
    label: text(raw["label"]),
  };
}

/**
 * Bốn mốc của một bản ghi phát hành (§3): lần ghi đầu, bằng chứng MỚI NHẤT của mỗi nhãn, mỗi deploy,
 * và phê duyệt owner của mỗi deploy. Không có dòng cho thứ bản ghi không có: chưa deploy thì không có
 * dòng deploy, chưa duyệt thì không có dòng duyệt. `at` lấy từ bản ghi, không từ đồng hồ.
 */
export function milestonesOfRelease(record: ReleaseRecord): MilestoneMoment[] {
  const releaseId = isReleaseId(record.releaseId) ? record.releaseId : null;
  if (releaseId === null) return [];
  const sourceRef = sha(record.repo?.commit);
  const rows: MilestoneMoment[] = [];
  const base = { workflowId: null, workerId: null, requestId: null, releaseId, sourceRef };
  const recordedAt = time(record.firstRecordedAt);
  if (recordedAt !== null) {
    rows.push({ at: recordedAt, kind: "release.recorded", id: releaseIdOf("release.recorded", releaseId, releaseId), ...base,
      status: releaseStatusOf(record), label: null });
  }
  // `releaseProofs` trả đúng 9 nhánh — 6 bước, ba suite dưới Package — mỗi nhánh là bằng chứng MỚI NHẤT
  // của nó. Một nhánh chưa có bằng chứng thì không có mốc, không có dòng "pending" bịa ra.
  for (const entry of releaseProofs(record)) {
    const proof = entry.proof;
    if (proof === null) continue;
    const at = time(proof.at);
    if (at === null) continue;
    rows.push({ at, kind: "release.proof", id: releaseIdOf("release.proof", releaseId, entry.label), ...base,
      status: status(proof.status), label: text(entry.label) });
  }
  for (const deploy of record.deploys ?? []) {
    const at = time(deploy.at);
    const deployId = text(deploy.deployId, 64);
    // Chỉ deploy do CLI ghi (`<environment>@<MainPID>`): `deployId` là một phần của `id` dòng, tức của con trỏ —
    // bộ ký tự phải khép kín. Một deploy mang id khác không phải của CLI: không dòng, và đếm (xem `skippedDeploys`).
    if (at === null || deployId === null || !DEPLOY_ID.test(deployId)) continue;
    const environment = text(deploy.environment, 64);
    // Mốc deploy định danh bằng `deployId`, không bằng môi trường: hai lần deploy vào cùng một môi
    // trường là hai mốc, và nhãn (môi trường) làm id thì chúng nuốt nhau.
    rows.push({ at, kind: "release.deploy", id: releaseIdOf("release.deploy", releaseId, deployId), ...base,
      status: status(deploy.probe), label: environment, ...(environment === null ? {} : { environment }) });
    const approval = deploy.ownerApproval;
    if (approval === null || approval === undefined) continue;
    const approvedAt = time(approval.at);
    if (approvedAt === null) continue;
    rows.push({ at: approvedAt, kind: "release.approval", id: releaseIdOf("release.approval", releaseId, deployId), ...base,
      status: status(approval.by), label: environment, ...(environment === null ? {} : { environment }) });
  }
  return rows;
}

/**
 * Số deploy của bản ghi không dựng được mốc (thiếu `at`, hoặc `deployId` không đúng dạng CLI): không dòng, nhưng
 * phải đếm — `release.skipped` của trang nói "mấy mục không đọc được", không im.
 */
export function skippedDeploys(record: ReleaseRecord): number {
  return (record.deploys ?? []).filter((deploy) => !isRecord(deploy) || time(deploy.at) === null
    || typeof deploy.deployId !== "string" || !DEPLOY_ID.test(deploy.deployId)).length;
}

// ---- gộp, sắp ----

export interface MergeMilestonesInput {
  /** Dòng thô của plugin (`milestonesOf` trong `plugin/agents/server/milestone-index.mjs`). */
  agents?: { rows?: unknown; source?: unknown } | null;
  /** Bản ghi đã whitelist của kho phát hành, đúng thứ tự kho trả về. */
  releases?: readonly ReleaseRecord[] | null;
  /** 16 hex của máy — adapter tính bằng `hostIdOf`, ở đây chỉ nhận. */
  hostId: string;
  /** Bản ghi kho đọc không được (file hỏng, quá lớn): đếm, không im. */
  releaseSkipped?: number;
  releaseMissing?: number;
}

export interface MergedMilestones {
  /** Mới nhất trước, hoà thì `id` giảm — thứ tự của §6, và là thứ tự `pageMilestones` cần. */
  rows: MilestoneRow[];
  source: MilestoneSource;
}

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Gộp hai nguồn thành một chuỗi mốc: chuẩn hoá `at` về ISO, gắn `hostId`, bỏ dòng trùng id (nguồn đọc
 * hai lần vẫn là một mốc), sắp mới nhất trước. Dòng nào sai dạng thì đếm `skipped` của nguồn nó —
 * chỉ mục là cảnh của nguồn, không phải chỗ bịa.
 */
export function mergeMilestones(input: MergeMilestonesInput): MergedMilestones {
  const hostId = input.hostId;
  if (!isHostId(hostId)) throw new Error("hostId must be 16 lowercase hex digits");
  const seen = new Set<string>();
  const moments: MilestoneMoment[] = [];
  const take = (made: MilestoneMoment[]): void => {
    for (const moment of made) {
      if (seen.has(moment.id)) continue;   // cùng id = cùng mốc, đọc lại không nhân đôi
      seen.add(moment.id);
      moments.push(moment);
    }
  };

  const agentSource = isRecord(input.agents) ? input.agents : {};
  const rawRows = agentSource["rows"];
  const agentRows = Array.isArray(rawRows) ? rawRows : [];
  let agentDropped = 0;
  const agentMoments: MilestoneMoment[] = [];
  for (const raw of agentRows) {
    const moment = fromAgentMoment(raw);
    if (moment === null) { agentDropped += 1; continue; }
    agentMoments.push(moment);
  }
  take(agentMoments);
  const pluginSource = isRecord(agentSource["source"]) ? agentSource["source"] : {};
  const count = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

  let releaseDropped = 0;
  let releaseUndatable = 0;
  for (const record of input.releases ?? []) {
    const made = isRecord(record) ? milestonesOfRelease(record as unknown as ReleaseRecord) : [];
    if (isRecord(record)) releaseUndatable += skippedDeploys(record as unknown as ReleaseRecord);
    // Một bản ghi không dựng được mốc nào (releaseId sai dạng) là một bản ghi bị bỏ, không phải im lặng.
    if (made.length === 0) { releaseDropped += 1; continue; }
    take(made);
  }

  const rows: MilestoneRow[] = moments.map((moment) => ({ ...moment, hostId }));
  rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || byString(b.id, a.id));
  return {
    rows,
    source: {
      agents: { workers: count(pluginSource["workers"]), reports: count(pluginSource["reports"]), skipped: count(pluginSource["skipped"]) + agentDropped },
      release: { records: (input.releases ?? []).length, skipped: count(input.releaseSkipped) + releaseDropped + releaseUndatable, missing: count(input.releaseMissing) },
    },
  };
}

// ---- tham số ở biên server ----

export class MilestoneParamError extends Error {
  readonly code = "invalid_params";
}

export interface MilestoneCall {
  method: "milestone.list";
  kind?: MilestoneKind;
  workflowId?: string;
  workerId?: string;
  requestId?: string;
  releaseId?: string;
  since?: string;
  until?: string;
  cursor?: string;
  limit: number;
}

const idParam = (value: unknown, what: string): string | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || !REQUEST_ID.test(value)) throw new MilestoneParamError(`${what} must be a request/workflow/worker ID (hex and dashes, up to 64)`);
  return value;
};

/**
 * Kiểm tham số trước khi chạm nguồn: `kind` ngoài bảy loại, một id sai dạng, một mốc ISO hỏng, một
 * `limit` ngoài 1..200, một con trỏ không phải `<at-ms>:<id>` — đều `invalid`. Không đoán, không kẹp
 * im lặng.
 */
export function parseMilestoneCall(method: string, raw: unknown): MilestoneCall {
  if (!isMilestoneMethod(method)) throw new MilestoneParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  const call: MilestoneCall = { method, limit: DEFAULT_MILESTONE_LIMIT };
  const kind = params["kind"];
  if (kind !== undefined && kind !== null) {
    if (!isMilestoneKind(kind)) throw new MilestoneParamError(`kind must be one of ${MILESTONE_KINDS.join(", ")}`);
    call.kind = kind;
  }
  const workflowId = idParam(params["workflowId"], "workflowId");
  if (workflowId !== undefined) call.workflowId = workflowId;
  const workerId = idParam(params["workerId"], "workerId");
  if (workerId !== undefined) call.workerId = workerId;
  const requestId = idParam(params["requestId"], "requestId");
  if (requestId !== undefined) call.requestId = requestId;
  const releaseId = params["releaseId"];
  if (releaseId !== undefined && releaseId !== null) {
    if (!isReleaseId(releaseId)) throw new MilestoneParamError("releaseId must look like rel_<commit 7>_<version>");
    call.releaseId = releaseId;
  }
  for (const field of ["since", "until"] as const) {
    const value = params[field];
    if (value === undefined || value === null) continue;
    if (time(value) === null) throw new MilestoneParamError(`${field} must be an ISO 8601 UTC timestamp as \`at\` is written`);
    call[field] = value as string;
  }
  const cursor = params["cursor"];
  if (cursor !== undefined && cursor !== null) {
    if (typeof cursor !== "string" || !CURSOR.test(cursor)) throw new MilestoneParamError("cursor must be `<at-ms>:<id>`, as `nextCursor` gave it");
    call.cursor = cursor;
  }
  const limit = params["limit"];
  if (limit !== undefined && limit !== null) {
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > MAX_MILESTONE_LIMIT) {
      throw new MilestoneParamError(`limit must be a whole number from 1 to ${MAX_MILESTONE_LIMIT}`);
    }
    call.limit = limit;
  }
  return call;
}

// ---- lọc, cắt trang (§6, §7) ----

export interface MilestonePage {
  rows: MilestoneRow[];
  nextCursor: string | null;
}

const matches = (row: MilestoneRow, call: MilestoneCall): boolean => {
  if (call.kind !== undefined && row.kind !== call.kind) return false;
  // Bộ lọc id so ĐÚNG id, không tiền tố và không "gần nhất".
  if (call.workflowId !== undefined && row.workflowId !== call.workflowId) return false;
  if (call.workerId !== undefined && row.workerId !== call.workerId) return false;
  if (call.requestId !== undefined && row.requestId !== call.requestId) return false;
  if (call.releaseId !== undefined && row.releaseId !== call.releaseId) return false;
  const at = Date.parse(row.at);
  if (call.since !== undefined && at < Date.parse(call.since)) return false;
  if (call.until !== undefined && at > Date.parse(call.until)) return false;
  return true;
};

/** `cursorOf` là dạng mà `nextCursor` đã gửi đi: `<at-ms>:<id>` của dòng cuối trang trước. */
export const cursorOf = (row: MilestoneRow): string => `${Date.parse(row.at)}:${row.id}`;

/**
 * Một trang của §6: mới nhất trước. Con trỏ **keyset** — vị trí là dòng đầu tiên đứng ngay sau cặp
 * `<at-ms>:<id>` trong thứ tự đó, nên một mốc mới xuất hiện giữa hai trang KHÔNG đẩy dòng nào ra khỏi
 * trang sau, và một con trỏ trỏ vào mốc đã mất vẫn cắt đúng chỗ (không có lỗi "unknown cursor" —
 * khác `review-index.mjs` có chủ đích). `rows` phải đã ở thứ tự `mergeMilestones`.
 */
export function pageMilestones(rows: readonly MilestoneRow[], call: MilestoneCall): MilestonePage {
  let start = 0;
  if (call.cursor !== undefined) {
    const cut = call.cursor.indexOf(":");
    const atMs = Number(call.cursor.slice(0, cut));
    const id = call.cursor.slice(cut + 1);
    // Dòng đứng sau con trỏ: khóa của nó nhỏ hơn khóa của con trỏ (at giảm, hoà thì id giảm).
    start = rows.findIndex((row) => {
      const rowAt = Date.parse(row.at);
      return rowAt < atMs || (rowAt === atMs && byString(row.id, id) < 0);
    });
    if (start === -1) return { rows: [], nextCursor: null };
  }
  const page: MilestoneRow[] = [];
  let nextCursor: string | null = null;
  for (let i = start; i < rows.length; i++) {
    const row = rows[i];
    if (!matches(row, call)) continue;
    if (page.length === call.limit) { nextCursor = cursorOf(page[page.length - 1]); break; }
    page.push(row);
  }
  return { rows: page, nextCursor };
}

// ---- hostId (§5) ----

/**
 * `hostId` = 16 hex đầu của SHA-256 **giống** của máy. Giống thô (`HERDGATE_HOST_ID`, nội dung
 * `/etc/machine-id`, hay hostname) không bao giờ rời host: nó đi vào hàm này và chỉ 16 hex đi ra —
 * cắt còn 64 bit nên không đọc ngược được, và hai máy trùng `hostId` là chuyện của 2^64.
 *
 * Hàm thuần: người gọi đọc giống theo thứ tự env → `/etc/machine-id` → `os.hostname()` (adapter), ở
 * đây không đọc gì cả. Giống rỗng → `null`: một máy không tên được thì không được gán bừa một cái tên.
 */
export function hostIdOf(seed: string): string | null {
  const trimmed = typeof seed === "string" ? seed.trim() : "";
  if (trimmed === "") return null;
  return sha256Hex(`herdgate.host.v1\n${trimmed}`).slice(0, 16);
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (word: number, bits: number): number => (word >>> bits) | (word << (32 - bits));

/**
 * SHA-256 của chuỗi UTF-8, 64 hex. Bản JS đồng bộ, thuần, tự chứa: file này phải chạy được cả trên
 * adapter (không `crypto.subtle` đồng bộ) lẫn thiết bị, và `src/lib/client/host-fingerprint.ts` có bản
 * tương đương nhưng import prefs (localStorage) — protocol không được kéo theo đường đó.
 */
function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLength = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(padded.length - 4, bitLength >>> 0, false);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e;
      e = (d + t1) >>> 0;
      d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  return Array.from(h, (word) => word.toString(16).padStart(8, "0")).join("");
}

// ---- phía thiết bị: đọc lại đúng dạng adapter gửi (§9) ----

const oneOf = <T extends string>(set: readonly T[], value: unknown): T | null =>
  (typeof value === "string" && (set as readonly string[]).includes(value) ? (value as T) : null);

/** Một dòng trên dây, kiểm LẠI từng trường: thiếu khoá bắt buộc hay sai dạng thì bỏ, không vẽ nửa vời. */
function toMilestoneRow(raw: unknown): MilestoneRow | null {
  if (!isRecord(raw)) return null;
  const kind = oneOf(MILESTONE_KINDS, raw["kind"]);
  if (kind === null) return null;
  const at = time(raw["at"]);
  if (at === null) return null;
  const hostId = raw["hostId"];
  if (!isHostId(hostId)) return null;
  const id = text(raw["id"], 200);
  if (id === null) return null;
  const requestId = raw["requestId"];
  const releaseId = raw["releaseId"];
  if (AGENT_KIND_SET.has(kind)) {
    // Dòng Agents: bộ ba id request, và id đúng dạng `${kind}:${requestId}`.
    if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) return null;
    if (releaseId !== null) return null;
    if (id !== agentId(kind, requestId)) return null;
  } else {
    // Dòng phát hành: id release hợp lệ, không mang id request.
    if (!isReleaseId(releaseId)) return null;
    if (requestId !== null) return null;
    if (!id.startsWith(`${kind}:${releaseId}:`)) return null;
  }
  const environment = raw["environment"];
  return {
    at,
    kind,
    id,
    hostId,
    workflowId: text(raw["workflowId"], 64),
    workerId: text(raw["workerId"], 64),
    requestId: typeof requestId === "string" ? requestId : null,
    releaseId: typeof releaseId === "string" ? releaseId : null,
    sourceRef: sourceRefOf(raw["sourceRef"]),
    status: status(raw["status"]),
    label: text(raw["label"]),
    ...(typeof environment === "string" ? { environment: text(environment, 64) ?? undefined } : {}),
  };
}

function toMilestoneSource(raw: unknown): MilestoneSource {
  const value = isRecord(raw) ? raw : {};
  const agents = isRecord(value["agents"]) ? value["agents"] : {};
  const release = isRecord(value["release"]) ? value["release"] : {};
  const count = (n: unknown): number => (typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : 0);
  return {
    agents: { workers: count(agents["workers"]), reports: count(agents["reports"]), skipped: count(agents["skipped"]) },
    release: { records: count(release["records"]), skipped: count(release["skipped"]), missing: count(release["missing"]) },
  };
}

/**
 * `milestone.list` như thiết bị đọc: mỗi dòng kiểm lại hình dạng (không tin một câu trả lời dựng sẵn),
 * dòng sai bỏ chứ không vẽ nửa vời, `nextCursor` rác → `null`. `asOf` không phải ISO → chuỗi rỗng: màn
 * không được nói "đọc lúc …" bằng một mốc nó không hiểu.
 *
 * Một câu trả lời dài hơn trần trang là câu trả lời KHÔNG phải của adapter này (nó không bao giờ gửi quá
 * `MAX_MILESTONE_ROWS`) → `invalid`, không cắt im lặng: cắt rồi để `nextCursor: null` là nói "chỉ mục hết
 * ở đây" trong khi còn dòng phía sau — đúng kiểu đoán mà chỉ mục này sinh ra để tránh.
 */
export function toMilestonePage(raw: unknown): MilestoneListResult {
  if (!isRecord(raw) || raw["ok"] !== true || !Array.isArray(raw["rows"])) return { ok: false, error: "invalid" };
  if (raw["rows"].length > MAX_MILESTONE_ROWS) return { ok: false, error: "invalid" };
  const rows: MilestoneRow[] = [];
  for (const row of raw["rows"]) {
    const parsed = toMilestoneRow(row);
    if (parsed !== null) rows.push(parsed);
  }
  const next = raw["nextCursor"];
  const asOf = time(raw["asOf"]);
  return {
    ok: true,
    rows: rows,
    nextCursor: typeof next === "string" && CURSOR.test(next) ? next : null,
    asOf: asOf ?? "",
    source: toMilestoneSource(raw["source"]),
  };
}

/** Nhãn của ba suite nằm dưới bước Package — màn đọc §3 mà không phải tự ghép chuỗi. */
export const RELEASE_PROOF_LABELS: readonly string[] = ["bump", "tag", "package", ...RELEASE_SUITES.map((suite) => `package/${suite}`), "registry", "deploy", "probe"];
