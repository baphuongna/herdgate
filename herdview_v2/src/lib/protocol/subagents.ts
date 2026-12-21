/*
 * Subagent của Herdgate Agents (plugin `dev.herdgate.agents`, plugin/agents/README.md) trên giao thức hv.
 *
 * Plugin cho một Pi "cha" giao việc cho các Pi "con" (advisor / committee rca+critic / handoff) và giữ
 * registry của chúng trong thư mục state của plugin, trên máy chạy Herdr. Herdview đọc và điều khiển
 * registry đó như panel `dev.herdgate.agents.open` của người vận hành — qua chính code của bản plugin
 * đang bật (adapter/subagents.ts), không tự đọc SQLite hay tự viết lại luật của plugin.
 *
 * File này là phần dùng chung server ↔ client: tên lệnh, kiểu tham số và bản ghi đã lọc. Bản ghi của
 * plugin có đường dẫn tuyệt đối (cwd, worktree, report, transcript) và text tự do; `toSubagent` chỉ giữ
 * những trường giao diện cần, theo danh sách trắng, để máy ghép đôi qua Gate không thấy thư mục nhà.
 *
 * Ví dụ: { id: "3f2a…", role: "rca", status: "working", request: { phase: "submitted", … } }
 *   → hàng "rca · đang chạy · đã gửi" dưới workflow committee của pane cha w1:p1.
 */

/** Lệnh điều khiển (cần scope `act`). Đúng tập panel người vận hành có — không có `verdict`/`retire`
 * (chỉ Pi cha gốc được làm), không có `restore`/`start` (cần chỗ đặt pane từ một pane cha cụ thể).
 *
 * Ticket 21 (Batch 3 — agent control from the web): thêm các lệnh cha Pi được làm qua CLI, với cùng luật:
 * `delegate` (start workflow từ một pane cha đang mở), `results`/`reply`/`recall` (đọc bằng chứng), `verdict`, `forget`,
 * `retire`, `verify`, `diff`/`log` (checkout của worker). Tất cả đều cần `act`.
 */
export const SUBAGENT_WRITE_METHODS = [
  "agents.send", "agents.interrupt", "agents.close", "agents.hold", "agents.unhold",
  "agents.delegate", "agents.verdict", "agents.forget", "agents.retire", "agents.verify",
] as const;
export const SUBAGENT_READ_METHODS = [
  "agents.list", "agents.report", "agents.history", "agents.read", "agents.timeline", "agents.review",
  "agents.results", "agents.reply", "agents.recall", "agents.view",
] as const;
export type SubagentMethod = (typeof SUBAGENT_READ_METHODS)[number] | (typeof SUBAGENT_WRITE_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set([...SUBAGENT_READ_METHODS, ...SUBAGENT_WRITE_METHODS]);
export const isSubagentMethod = (method: string): method is SubagentMethod => METHODS.has(method);

/** Giới hạn brief của plugin (control.mjs `MAX_BRIEF`): 12 KiB. */
export const MAX_SUBAGENT_TEXT_BYTES = 12 * 1024;
/** ID worker plugin nhận: tiền tố hex ≥ 4 ký tự của một UUID. */
const WORKER_ID = /^[0-9a-f]{4}[0-9a-f-]{0,32}$/;
const REQUEST_ID = /^[0-9a-f][0-9a-f-]{3,40}$/;
/** `agents.timeline`: con trỏ là eventId của plugin — `<entry id>` hoặc `<entry id>#<block>`. */
const EVENT_CURSOR = /^[A-Za-z0-9#@._-]{1,80}$/;
/** Spec 2026-12-19-herdview-v2-performance 02: con trỏ của một trang `agents.list` — rỗng (từ đầu) hoặc `<id ảnh>:<vị trí>` (`next` của trang trước). */
const LIST_CURSOR = /^(?:[0-9a-f]{8,64}:\d{1,7})?$/;
/** Ticket 06: bản sửa đổi của danh sách — 16..64 chữ số hex thường; adapter đưa 20 ký tự đầu của sha1. */
const LIST_REVISION = /^[0-9a-f]{16,64}$/;
/** `agents.review` (O9-2): con trỏ của plugin — `<startedAt epoch-ms>:<request id>`. */
const REVIEW_CURSOR = /^\d+:[0-9a-f][0-9a-f-]{0,63}$/;
/** Bốn phán quyết của cha (`plugin/agents/server/control.mjs` `DECISIONS`); khác thì null, không bịa. */
const REVIEW_DECISIONS = ["accept", "reject", "need evidence", "defer"] as const;
const REVIEW_ROWS_MAX = 200;
export const HOLD_MODES = ["manual", "next-result", "until"] as const;
export type HoldMode = (typeof HOLD_MODES)[number];
/** `hold … until`: các dạng plugin nhận (`+90m`, `13:30`, `2026-12-03 13:30`), không có ký tự lạ. */
const HOLD_UNTIL = /^(\+\d{1,4}[mhd]|\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2} \d{1,2}:\d{2})$/;
/** Workflow plugin nhận (`control.mjs` `workflows`). */
export const DELEGATE_MODES = ["advisor", "committee", "handoff"] as const;
export type DelegateMode = (typeof DELEGATE_MODES)[number];
/** Tên nhánh an toàn như plugin (`BRANCH`): chữ/số đầu, rồi chữ số `_./-`, tối đa 120. */
const BRANCH = /^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,119}$/;
/** Model `provider/model-id` như plugin `MODEL`. */
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\/[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;
/** Mức thinking plugin nhận (`THINKING` dưới): một nguồn cho cả kiểm tra lẫn danh sách form Delegate chọn. */
export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
const THINKING = new Set<string>(THINKING_LEVELS);
const RECALL_MODES = ["touched", "range", "expand", "query"] as const;
export type RecallMode = (typeof RECALL_MODES)[number];

export class SubagentParamError extends Error {
  readonly code = "invalid_params";
}

/** Pane cha mà một workflow mới được đặt từ: đúng 4 id Herdr của một pane đang mở (không bao giờ là thiết bị tự chọn đường dẫn). */
export interface DelegateParent {
  pane: string;
  workspace: string;
  terminal: string;
  tab: string;
}

export type SubagentCall =
  | { method: "agents.list"; cursor?: string; known?: string }
  | { method: "agents.report"; id: string; requestId?: string }
  | { method: "agents.timeline"; id: string; requestId?: string; cursor?: string; limit?: number }
  | { method: "agents.history"; id: string }
  | { method: "agents.read"; id: string }
  | { method: "agents.review"; cursor?: string; limit?: number }
  | { method: "agents.results"; id?: string; all?: boolean; verify?: boolean }
  | { method: "agents.reply"; id: string; requestId?: string; full?: boolean }
  | { method: "agents.recall"; id: string; mode: RecallMode; from?: number; to?: number; page?: number; ids?: number[]; text?: string }
  | { method: "agents.view"; id: string; view: "diff" | "log"; stat?: boolean; base?: string; n?: number }
  | { method: "agents.send"; id: string; text: string; replace: boolean }
  | { method: "agents.interrupt"; id: string }
  | { method: "agents.close"; id: string; yes: boolean }
  | { method: "agents.hold"; id: string; mode: HoldMode; until?: string }
  | { method: "agents.unhold"; id: string }
  | {
      method: "agents.delegate"; parent: DelegateParent; mode: DelegateMode; text: string;
      model?: string; thinking?: string; branch?: string; base?: string; setup?: string; space?: boolean; keep?: boolean;
    }
  | { method: "agents.verdict"; id: string; decision: (typeof REVIEW_DECISIONS)[number]; note: string; requestId?: string }
  | { method: "agents.forget"; id: string; requestId?: string; note?: string; dryRun?: boolean }
  | { method: "agents.retire"; id: string; requestId?: string }
  | { method: "agents.verify"; id: string; command?: string[]; attach?: string; requestId?: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const CONTROL = /[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/;

function workerId(params: Record<string, unknown>): string {
  const id = params["id"];
  if (typeof id !== "string" || !WORKER_ID.test(id)) throw new SubagentParamError("id must be a worker ID (at least 4 hex characters)");
  return id;
}

/** Kiểm tham số ở biên server, trước khi chạm plugin. Ném `SubagentParamError` với lý do ngắn. */
export function parseSubagentCall(method: string, raw: unknown): SubagentCall {
  if (!isSubagentMethod(method)) throw new SubagentParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  switch (method) {
    case "agents.list": {
      // Không có `cursor`: client từ trước khi chia trang — một frame như cũ. Có `cursor` (kể cả rỗng): đọc theo trang.
      const cursor = params["cursor"];
      if (cursor !== undefined && (typeof cursor !== "string" || !LIST_CURSOR.test(cursor))) throw new SubagentParamError("cursor must be a list cursor: empty, or the next of a page");
      const known = params["known"];
      if (known !== undefined && (typeof known !== "string" || !LIST_REVISION.test(known))) throw new SubagentParamError("known must be a list revision (16 to 64 lower-case hex characters)");
      return {
        method,
        ...(typeof cursor === "string" ? { cursor } : {}),
        ...(typeof known === "string" ? { known } : {}),
      };
    }
    case "agents.report": {
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      return { method, id: workerId(params), ...(typeof requestId === "string" ? { requestId } : {}) };
    }
    case "agents.timeline": {
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      const cursor = params["cursor"];
      if (cursor !== undefined && (typeof cursor !== "string" || !EVENT_CURSOR.test(cursor))) throw new SubagentParamError("cursor must be an event ID (1 to 80 of letters, digits, # @ . _ -)");
      const limit = params["limit"];
      if (limit !== undefined && !(typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && limit <= 100)) throw new SubagentParamError("limit must be a whole number from 1 to 100");
      return { method, id: workerId(params), ...(typeof requestId === "string" ? { requestId } : {}), ...(typeof cursor === "string" ? { cursor } : {}), ...(typeof limit === "number" ? { limit } : {}) };
    }
    case "agents.review": {
      const cursor = params["cursor"];
      if (cursor !== undefined && (typeof cursor !== "string" || !REVIEW_CURSOR.test(cursor))) throw new SubagentParamError("cursor must be <startedAt>:<requestId>, as `nextCursor` gave it");
      const limit = params["limit"];
      if (limit !== undefined && !(typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && limit <= 200)) throw new SubagentParamError("limit must be a whole number from 1 to 200");
      return { method, ...(typeof cursor === "string" ? { cursor } : {}), ...(typeof limit === "number" ? { limit } : {}) };
    }
    case "agents.results": {
      const id = params["id"];
      if (id !== undefined && (typeof id !== "string" || !WORKER_ID.test(id))) throw new SubagentParamError("id must be a worker ID (at least 4 hex characters)");
      return { method, ...(typeof id === "string" ? { id } : {}), all: params["all"] === true, verify: params["verify"] === true };
    }
    case "agents.reply": {
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      return { method, id: workerId(params), ...(typeof requestId === "string" ? { requestId } : {}), full: params["full"] === true };
    }
    case "agents.recall": {
      const rawMode = params["mode"] ?? "touched";
      if (typeof rawMode !== "string" || !(RECALL_MODES as readonly string[]).includes(rawMode)) throw new SubagentParamError("mode must be touched, range, expand or query");
      const mode = rawMode as RecallMode;
      const positive = (key: "from" | "to" | "page"): number | undefined => {
        const value = params[key];
        if (value === undefined) return undefined;
        if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 1_000_000) throw new SubagentParamError(`${key} must be a positive whole number`);
        return value;
      };
      const from = positive("from");
      const to = positive("to");
      if ((from === undefined) !== (to === undefined)) throw new SubagentParamError("range needs both from and to");
      if (from !== undefined && to !== undefined && to < from) throw new SubagentParamError("to must not be before from");
      const ids = params["ids"];
      if (ids !== undefined && (!Array.isArray(ids) || ids.length === 0 || ids.length > 16 || !ids.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0))) {
        throw new SubagentParamError("ids must be 1..16 entry numbers");
      }
      const text = params["text"];
      if (mode === "query" && (typeof text !== "string" || text.trim() === "" || text.length > 200)) throw new SubagentParamError("query needs text of at most 200 characters");
      return {
        method, id: workerId(params), mode,
        ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}),
        ...(positive("page") !== undefined ? { page: positive("page") } : {}),
        ...(Array.isArray(ids) ? { ids: ids as number[] } : {}),
        ...(typeof text === "string" ? { text } : {}),
      };
    }
    case "agents.view": {
      const view = params["view"] ?? "diff";
      if (view !== "diff" && view !== "log") throw new SubagentParamError("view must be diff or log");
      const base = params["base"];
      if (base !== undefined && (typeof base !== "string" || !/^[A-Za-z0-9_./@^-]{1,120}$/.test(base))) throw new SubagentParamError("base must be a Git ref");
      const n = params["n"];
      if (n !== undefined && !(typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 500)) throw new SubagentParamError("n must be 1..500");
      return { method, id: workerId(params), view, stat: params["stat"] === true, ...(typeof base === "string" ? { base } : {}), ...(typeof n === "number" ? { n } : {}) };
    }
    case "agents.history":
    case "agents.read":
    case "agents.interrupt":
    case "agents.unhold":
      return { method, id: workerId(params) };
    case "agents.send": {
      const text = params["text"];
      if (typeof text !== "string" || text.trim() === "") throw new SubagentParamError("text must be a nonempty brief");
      if (new TextEncoder().encode(text).byteLength > MAX_SUBAGENT_TEXT_BYTES) throw new SubagentParamError("text is over 12 KiB");
      return { method, id: workerId(params), text, replace: params["replace"] === true };
    }
    case "agents.close":
      return { method, id: workerId(params), yes: params["yes"] === true };
    case "agents.hold": {
      const mode = params["mode"] ?? "manual";
      if (typeof mode !== "string" || !(HOLD_MODES as readonly string[]).includes(mode)) throw new SubagentParamError("mode must be manual, next-result or until");
      if (mode !== "until") return { method, id: workerId(params), mode: mode as HoldMode };
      const until = params["until"];
      if (typeof until !== "string" || !HOLD_UNTIL.test(until)) throw new SubagentParamError("until must be +<n>m|h|d, HH:MM or YYYY-MM-DD HH:MM");
      return { method, id: workerId(params), mode, until };
    }
    case "agents.delegate": {
      const parent = params["parent"];
      const idOf = (key: keyof DelegateParent): string => {
        const value = isRecord(parent) ? parent[key] : undefined;
        if (typeof value !== "string" || value === "" || value.length > 128 || CONTROL.test(value)) throw new SubagentParamError(`parent.${key} must be a Herdr id`);
        return value;
      };
      const mode = params["mode"];
      if (typeof mode !== "string" || !(DELEGATE_MODES as readonly string[]).includes(mode)) throw new SubagentParamError("mode must be advisor, committee or handoff");
      const text = params["text"];
      if (typeof text !== "string" || text.trim() === "") throw new SubagentParamError("text must be a nonempty brief");
      if (new TextEncoder().encode(text).byteLength > MAX_SUBAGENT_TEXT_BYTES) throw new SubagentParamError("text is over 12 KiB");
      const model = params["model"];
      if (model !== undefined && (typeof model !== "string" || !MODEL.test(model))) throw new SubagentParamError("model must be provider/model-id");
      const thinking = params["thinking"];
      if (thinking !== undefined && (typeof thinking !== "string" || !THINKING.has(thinking))) throw new SubagentParamError("thinking must be off, minimal, low, medium, high, xhigh or max");
      const branch = params["branch"];
      if (branch !== undefined && (typeof branch !== "string" || !BRANCH.test(branch))) throw new SubagentParamError("branch must be a safe Git name");
      const base = params["base"];
      if (base !== undefined && (typeof base !== "string" || branch === undefined || !BRANCH.test(base))) throw new SubagentParamError("base needs branch and must be a safe Git ref");
      const setup = params["setup"];
      if (setup !== undefined && (typeof setup !== "string" || setup.trim() === "" || setup.length > 1_000 || CONTROL.test(setup))) throw new SubagentParamError("setup must be one shell command of at most 1000 characters");
      if (setup !== undefined && branch === undefined) throw new SubagentParamError("setup prepares a --worktree checkout; give branch too");
      return {
        method, parent: { pane: idOf("pane"), workspace: idOf("workspace"), terminal: idOf("terminal"), tab: idOf("tab") },
        mode: mode as DelegateMode, text,
        ...(typeof model === "string" ? { model } : {}), ...(typeof thinking === "string" ? { thinking } : {}),
        ...(typeof branch === "string" ? { branch } : {}), ...(typeof base === "string" ? { base } : {}),
        ...(typeof setup === "string" ? { setup: setup.trim() } : {}),
        space: params["space"] === true, keep: params["keep"] === true,
      };
    }
    case "agents.verdict": {
      const decision = params["decision"];
      if (typeof decision !== "string" || !(REVIEW_DECISIONS as readonly string[]).includes(decision)) throw new SubagentParamError("decision must be accept, reject, need evidence or defer");
      const note = params["note"];
      if (typeof note !== "string" || note.length > 2_000 || CONTROL.test(note.replace(/\n/g, ""))) throw new SubagentParamError("note must be text of at most 2000 characters");
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      return { method, id: workerId(params), decision: decision as (typeof REVIEW_DECISIONS)[number], note, ...(typeof requestId === "string" ? { requestId } : {}) };
    }
    case "agents.forget": {
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      const note = params["note"];
      if (note !== undefined && (typeof note !== "string" || note.length > 400)) throw new SubagentParamError("note must be text of at most 400 characters");
      return { method, id: workerId(params), ...(typeof requestId === "string" ? { requestId } : {}), ...(typeof note === "string" ? { note } : {}), dryRun: params["dryRun"] === true };
    }
    case "agents.retire": {
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      return { method, id: workerId(params), ...(typeof requestId === "string" ? { requestId } : {}) };
    }
    case "agents.verify": {
      const command = params["command"];
      if (command !== undefined && (!Array.isArray(command) || command.length === 0 || command.length > 32 || !command.every((part) => typeof part === "string" && part !== ""))) {
        throw new SubagentParamError("command must be 1..32 arguments, {out} for its report directory");
      }
      const attach = params["attach"];
      if (attach !== undefined && (typeof attach !== "string" || !attach.startsWith("/") || attach.length > 512 || CONTROL.test(attach))) throw new SubagentParamError("attach must be an absolute local directory");
      const requestId = params["requestId"];
      if (requestId !== undefined && (typeof requestId !== "string" || !REQUEST_ID.test(requestId))) throw new SubagentParamError("requestId must be a request ID");
      return { method, id: workerId(params), ...(Array.isArray(command) ? { command: command as string[] } : {}), ...(typeof attach === "string" ? { attach } : {}), ...(typeof requestId === "string" ? { requestId } : {}) };
    }
  }
}

// ---- bản ghi đã lọc ----

export interface SubagentRequest {
  id: string;
  /** dispatching / submitted / settled / response_observed / unverified / rejected … (plugin) */
  phase: string;
  startedAt: number | null;
  /** reply / provider_error / interrupted / unverified_reply … khi đã có kết quả */
  outcome: string | null;
  /** Lớp lỗi provider (rate_limit, usage_limit, …) và mốc reset nếu provider nêu. Không bao giờ có text lỗi gốc. */
  errorClass: string | null;
  resetAt: string | null;
  /** Model đúng lượt này chạy, nếu Pi đã ghi. */
  model: string | null;
  delivery: string | null;
  /** parent_gone / parent_session: kết quả đang chờ vì hội thoại cha không còn ở đó. */
  waiting: string | null;
  retirement: string | null;
  retiredBy: string | null;
  /** Hạn tự đóng (ms epoch) khi plugin đã tính; null khi không có hạn. */
  autoRetireAt: number | null;
  /** Lý do lần quét tự đóng bị giữ lại hoặc dừng hẳn. */
  autoRetireHeld: string | null;
  retry: { phase: string; n: number | null; of: number | null } | null;
  verdict: string | null;
  /** Cây git của request (plugin đọc bằng `git -C <cwd>`); null khi plugin chưa đọc. Không có `cwd`: đường dẫn máy cha không đi qua đây. */
  tree?: SubagentTree | null;
  /** Bằng chứng kiểm chuẩn gắn vào request, bản gọn (không có `suites`); null khi chưa có. */
  verification?: SubagentVerification | null;
}

// ---- O.7: cây git của request và bằng chứng kiểm chuẩn (VerifyProof) ----
//
// Plugin đọc cây git của request lúc bắt đầu/kết thúc (§1) và gắn vào request bằng chứng của một lần
// kiểm chuẩn (§2: `herdgate agents verify`, `--attach`): hash của report.json được plugin tính lại;
// `verified` là phát biểu về báo cáo (nguyên vẹn, mọi job được chọn đều chạy và pass), không phải phán
// quyết. Hai cỡ: gọn (request trong ls/status, callback) và đầy đủ (chỉ `report`, có `suites`). Đây
// vẫn là biên: sha 40 hex hoặc null, hash sha256 hoặc null, status ngoài 5 giá trị → unbound, skipKind
// ngoài 5 giá trị → null, suites ≤ 400, findings ≤ 50, chuỗi cắt 240; dòng sai dạng bỏ, không văng.

export interface SubagentTree {
  branch: string | null;
  headAtStart: string | null;
  headAtEnd: string | null;
  dirtyAtEnd: boolean | null;
}
export const VERIFY_STATUSES = ["verified", "partial", "failed", "dry_run", "unbound"] as const;
export type VerifyStatus = (typeof VERIFY_STATUSES)[number];
export const VERIFY_SKIP_KINDS = ["selected", "builds", "known_fail", "real_fixture", "changed"] as const;
type VerifySkipKind = (typeof VERIFY_SKIP_KINDS)[number];
const VERIFY_SOURCES = ["run", "attach"] as const;
const SUITE_STATUSES = ["pass", "fail", "timeout", "refused", "skipped"] as const;
const FINDING_STATUSES = ["fail", "timeout", "refused"] as const;
export interface VerifySummary { pass: number; fail: number; timeout: number; refused: number; skipped: number; total: number }
/** Một job fail/timeout/refused: lý do (dòng lỗi đầu của log) và log, nếu runner ghi. */
export interface VerifyFinding { suite: string; build: string | null; status: (typeof FINDING_STATUSES)[number]; reason: string | null; log: string | null }
export interface SubagentVerification {
  status: VerifyStatus;
  /** `run`: chạy trong checkout của worker; `attach`: cha gắn một lần chạy ở nơi khác. */
  source: (typeof VERIFY_SOURCES)[number] | null;
  headSha: string | null;
  /** headSha có bằng HEAD của request lúc kết thúc không; null khi không biết cây của request. */
  headMatch: boolean | null;
  reportHash: string | null;
  exit: number | null;
  summary: VerifySummary | null;
  findings: VerifyFinding[];
}
export interface VerifySuite {
  name: string;
  build: string | null;
  status: (typeof SUITE_STATUSES)[number];
  exit: number | null;
  durationMs: number | null;
  skipKind: VerifySkipKind | null;
  reason: string | null;
}
/** Bản đầy đủ, chỉ ở `report`. Không có `worktree` (đường dẫn máy cha). */
export interface SubagentVerificationFull extends SubagentVerification {
  v: 1 | null;
  request: { workflowId: string | null; workerId: string | null; requestId: string | null } | null;
  dirty: boolean | null;
  at: string | null;
  dryRun: boolean;
  ranAt: string | null;
  finishedAt: string | null;
  runner: { node: string | null; platform: string | null } | null;
  suites: VerifySuite[];
  suitesTruncated: boolean;
  boundAt: string | null;
}

export interface Subagent {
  id: string;
  workflowId: string;
  /** advisor / committee / handoff */
  mode: string;
  /** advisor / rca / critic / handoff */
  role: string;
  /** Trạng thái Herdr (idle, working, blocked, done, unknown) hoặc binding (gone, exited, closed, different_agent, planned…). */
  status: string;
  paneId: string | null;
  tabId: string | null;
  workspaceId: string | null;
  parentPaneId: string | null;
  parentTabId: string | null;
  createdAt: number | null;
  /** Model phiên đang dùng thật (đọc từ transcript), rồi model của profile. */
  model: string | null;
  thinking: string | null;
  modelSource: string | null;
  profileModel: string | null;
  branch: string | null;
  worktree: { branch: string | null; state: string | null } | null;
  hold: { mode: string; until: number | null } | null;
  keep: boolean;
  /** blocked_too_long / request_too_long */
  attention: string | null;
  /** Lỗi của plugin khi bố trí (không phải lỗi provider) và bước hỏng. */
  error: string | null;
  errorStage: string | null;
  /** Herdr không trả snapshot: trạng thái đang là bản cũ. */
  stale: boolean;
  evidence: { head: string | null; reportHash: string | null; exit: number | null } | null;
  takesOver: string | null;
  handedOff: string | null;
  request: SubagentRequest | null;
}

export interface SubagentList {
  online: boolean;
  workers: Subagent[];
  /** Spec 2026-12-19-herdview-v2-performance 02: con trỏ của phần còn lại khi danh sách đến theo trang; vắng nếu đây là trang cuối. */
  next?: string;
  /** Ticket 06: bản sửa đổi của lần đọc (20 hex đầu của sha1 trên workers + online); mọi trang của lần đọc mới đều mang nó. */
  revision?: string;
  /** Ticket 06: `known` của client đã khớp — danh sách không đổi, không có `workers`/`next` để đọc. */
  unchanged?: boolean;
}

const text = (value: unknown, max = 200): string | null => (typeof value === "string" && value !== "" ? stripControls(value).slice(0, max) : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
/** Ký tự điều khiển C0/C1 và bidi không bao giờ tới giao diện (giống `plain` của plugin). */
export const stripControls = (value: string): string => value.replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g, "");

const SHA1 = /^[0-9a-f]{40}$/;
const SHA256 = /^sha256:[0-9a-f]{64}$/;
const MAX_SUITES = 400;
const MAX_FINDINGS = 50;
const MAX_COMPACT_FINDINGS = 20;
const TEXT_MAX = 240;
const sha = (value: unknown): string | null => (typeof value === "string" && SHA1.test(value) ? value : null);
const flagOf = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);
const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);
const count = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);
/** Một chuỗi trong danh sách cho trước, else null. */
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  (typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null);

function toSummary(raw: unknown): VerifySummary | null {
  if (!isRecord(raw)) return null;
  const out = { pass: count(raw["pass"]), fail: count(raw["fail"]), timeout: count(raw["timeout"]), refused: count(raw["refused"]), skipped: count(raw["skipped"]), total: count(raw["total"]) };
  return Object.values(out).every((n) => n !== null) ? (out as VerifySummary) : null;
}

function toFindings(raw: unknown, max: number): VerifyFinding[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): VerifyFinding[] => {
    if (!isRecord(item)) return [];
    const status = oneOf(item["status"], FINDING_STATUSES);
    const suite = text(item["suite"], TEXT_MAX);
    if (status === null || suite === null) return [];
    return [{ suite, build: text(item["build"], TEXT_MAX), status, reason: text(item["reason"], TEXT_MAX), log: text(item["log"], TEXT_MAX) }];
  }).slice(0, max);
}

/** Bản gọn: những trường đi khắp nơi, không có `suites`. Cùng một hàm đọc bản plugin gửi (adapter) và bản adapter đã lọc (thiết bị): hình hai bản như nhau. */
export function toVerification(raw: unknown): SubagentVerification | null {
  if (!isRecord(raw)) return null;
  return {
    status: oneOf(raw["status"], VERIFY_STATUSES) ?? "unbound",
    source: oneOf(raw["source"], VERIFY_SOURCES),
    headSha: sha(raw["headSha"]),
    headMatch: flagOf(raw["headMatch"]),
    reportHash: typeof raw["reportHash"] === "string" && SHA256.test(raw["reportHash"]) ? raw["reportHash"] : null,
    exit: int(raw["exit"]),
    summary: toSummary(raw["summary"]),
    findings: toFindings(raw["findings"], MAX_COMPACT_FINDINGS),
  };
}

/** Bản đầy đủ của `report`: thêm request, runner và các suite (≤ 400; `suitesTruncated` khi bị cắt). */
export function toVerificationFull(raw: unknown): SubagentVerificationFull | null {
  const base = toVerification(raw);
  if (!base || !isRecord(raw)) return null;
  const request = isRecord(raw["request"]) ? raw["request"] : null;
  const runner = isRecord(raw["runner"]) ? raw["runner"] : null;
  const suites = Array.isArray(raw["suites"])
    ? raw["suites"].flatMap((item): VerifySuite[] => {
      if (!isRecord(item)) return [];
      const status = oneOf(item["status"], SUITE_STATUSES);
      const name = text(item["name"], TEXT_MAX);
      if (status === null || name === null) return [];
      return [{
        name,
        build: text(item["build"], TEXT_MAX),
        status,
        exit: int(item["exit"]),
        durationMs: num(item["durationMs"]),
        skipKind: oneOf(item["skipKind"], VERIFY_SKIP_KINDS),
        reason: text(item["reason"], TEXT_MAX),
      }];
    }).slice(0, MAX_SUITES)
    : [];
  return {
    ...base,
    findings: toFindings(raw["findings"], MAX_FINDINGS),
    v: raw["v"] === 1 ? 1 : null,
    request: request ? { workflowId: text(request["workflowId"], 64), workerId: text(request["workerId"], 64), requestId: text(request["requestId"], 64) } : null,
    dirty: flagOf(raw["dirty"]),
    at: sha(raw["at"]),
    dryRun: raw["dryRun"] === true,
    ranAt: text(raw["ranAt"], 40),
    finishedAt: text(raw["finishedAt"], 40),
    runner: runner ? { node: text(runner["node"], 40), platform: text(runner["platform"], 40) } : null,
    suites,
    suitesTruncated: raw["suitesTruncated"] === true,
    boundAt: text(raw["boundAt"], 40),
  };
}

export function toTree(raw: unknown): SubagentTree | null {
  if (!isRecord(raw)) return null;
  return { branch: text(raw["branch"], TEXT_MAX), headAtStart: sha(raw["headAtStart"]), headAtEnd: sha(raw["headAtEnd"]), dirtyAtEnd: flagOf(raw["dirtyAtEnd"]) };
}

function toRequest(raw: unknown): SubagentRequest | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  const error = isRecord(raw["error"]) ? raw["error"] : null;
  const delivery = isRecord(raw["delivery"]) ? raw["delivery"] : null;
  const retirement = isRecord(raw["retirement"]) ? raw["retirement"] : null;
  const auto = isRecord(raw["autoRetire"]) ? raw["autoRetire"] : null;
  const retry = isRecord(raw["retry"]) ? raw["retry"] : null;
  const verdict = isRecord(raw["verdict"]) ? raw["verdict"] : null;
  const model = isRecord(raw["model"]) ? raw["model"] : null;
  return {
    id: raw["id"],
    phase: text(raw["phase"], 40) ?? "unknown",
    startedAt: num(raw["startedAt"]),
    outcome: text(raw["outcome"], 40),
    errorClass: text(error?.["class"], 40),
    resetAt: text(error?.["resetAt"], 40),
    model: text(model?.["model"], 160),
    delivery: text(delivery?.["phase"], 40),
    waiting: text(delivery?.["waiting"], 40),
    retirement: text(retirement?.["phase"], 40),
    retiredBy: text(retirement?.["by"], 40),
    autoRetireAt: num(auto?.["dueAt"]),
    autoRetireHeld: text(auto?.["stopped"] ?? auto?.["skipped"] ?? auto?.["waiting"], 80),
    retry: retry ? { phase: text(retry["phase"], 40) ?? "unknown", n: num(retry["n"]), of: num(retry["of"]) } : null,
    verdict: text(verdict?.["decision"], 40),
    tree: toTree(raw["tree"]),
    verification: toVerification(raw["verification"]),
  };
}

/** Bản ghi `publicWorker` của plugin → bản ghi giao diện, theo danh sách trắng. Trả null khi không phải worker. */
export function toSubagent(raw: unknown): Subagent | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string" || typeof raw["role"] !== "string") return null;
  const parent = isRecord(raw["parent"]) ? raw["parent"] : null;
  const session = isRecord(raw["sessionModel"]) ? raw["sessionModel"] : null;
  const profile = isRecord(raw["profile"]) ? raw["profile"] : null;
  const worktree = isRecord(raw["worktree"]) ? raw["worktree"] : null;
  const hold = isRecord(raw["hold"]) ? raw["hold"] : null;
  const evidence = isRecord(raw["evidence"]) ? raw["evidence"] : null;
  const takes = isRecord(raw["takesOver"]) ? raw["takesOver"] : null;
  const handed = isRecord(raw["handedOff"]) ? raw["handedOff"] : null;
  return {
    id: raw["id"],
    workflowId: text(raw["workflowId"], 64) ?? raw["id"],
    mode: text(raw["mode"], 40) ?? raw["role"],
    role: text(raw["role"], 40) ?? "worker",
    status: text(raw["status"], 40) ?? "unknown",
    paneId: text(raw["paneId"], 64),
    tabId: text(raw["tabId"], 64),
    workspaceId: text(raw["workspaceId"], 64),
    parentPaneId: text(parent?.["paneId"], 64),
    parentTabId: text(parent?.["tabId"], 64),
    createdAt: num(raw["createdAt"]),
    model: text(session?.["model"], 160),
    thinking: text(session?.["thinking"], 40),
    modelSource: text(session?.["source"], 40),
    profileModel: text(profile?.["model"], 160),
    branch: text(raw["branch"], 200),
    worktree: worktree ? { branch: text(worktree["branch"], 200), state: text(worktree["state"], 40) } : null,
    hold: hold ? { mode: text(hold["mode"], 40) ?? "manual", until: num(hold["until"]) } : null,
    keep: raw["keep"] === true,
    attention: text(raw["attention"], 40),
    error: text(raw["error"], 200),
    errorStage: text(raw["errorStage"], 40),
    stale: raw["stale"] === true,
    evidence: evidence ? { head: text(evidence["head"], 64), reportHash: text(evidence["reportHash"], 80), exit: num(evidence["exit"]) } : null,
    takesOver: text(takes?.["id"], 64),
    handedOff: text(handed?.["to"], 64),
    request: toRequest(raw["request"]),
  };
}

export function toSubagentList(raw: unknown): SubagentList {
  const value = isRecord(raw) ? raw : {};
  const workers = Array.isArray(value["workers"]) ? value["workers"].map(toSubagent).filter((item): item is Subagent => item !== null) : [];
  return { online: value["online"] !== false, workers };
}

// ---- O.7 §3: RunUsage và RunEvent (`agents.timeline`, CLI `trace`) ----
//
// Plugin đọc một request trong transcript Pi mà cha của worker không bao giờ thấy: dòng thời gian sự kiện
// (lượt, lần gọi tool, nén ngữ cảnh, đổi model/thinking) chỉ có id, thời điểm, tên tool, trạng thái — không
// bao giờ chữ, args, kết quả, thinking; và tổng token/chi phí **Pi tự tính** (bảng giá của Pi trừ khi
// provider ghi `totalFromProvider`), không phải hoá đơn. Biên: sự kiện ≤ 100/trang, kind/status ngoài danh
// sách → bỏ dòng / `unknown`, thời điểm ISO hoặc null, số hữu hạn ≥ 0 hoặc null, chuỗi cắt 240.

export const RUN_EVENT_KINDS = ["message", "tool", "compaction", "model_change", "thinking_change"] as const;
export type RunEventKind = (typeof RUN_EVENT_KINDS)[number];
export const RUN_EVENT_STATUSES = ["ok", "error", "aborted", "limit", "running", "unknown"] as const;
export type RunEventStatus = (typeof RUN_EVENT_STATUSES)[number];
export const RUN_COST_BASES = ["pi-price-table", "provider", "mixed"] as const;
export type RunCostBasis = (typeof RUN_COST_BASES)[number];
export interface SubagentRunEvent {
  eventId: string;
  kind: RunEventKind;
  role: "user" | "assistant" | "toolResult" | null;
  toolName: string | null;
  status: RunEventStatus;
  startAt: string | null;
  endAt: string | null;
  durationMs: number | null;
  parentEventId: string | null;
  /** `<file>#<entry id>`: nơi đọc lại mục này, không phải nội dung của nó. */
  detailRef: string;
  /** chỉ `compaction` */
  tokensBefore?: number | null;
  /** chỉ `model_change`: "provider/model" */
  model?: string | null;
  /** chỉ `thinking_change` */
  thinking?: string | null;
}
export interface SubagentEventPage { events: SubagentRunEvent[]; next: string | null; truncated: boolean; inFlight: boolean }
export interface SubagentRunUsage {
  v: 1 | null;
  /** Đọc trọn đoạn của request và request đã kết thúc. */
  complete: boolean;
  model: string | null;
  thinking: string | null;
  turns: number | null;
  turnsWithoutUsage: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  reasoningTokens: number | null;
  totalTokens: number | null;
  cost: { total: number; basis: RunCostBasis; fromProvider: boolean } | null;
  contextUsed: number | null;
  contextLimit: number | null;
  toolCalls: number | null;
  toolErrors: number | null;
  compactions: number | null;
  startedAt: string | null;
  endedAt: string | null;
  observedAt: string | null;
}
export interface SubagentRunTrace {
  requestId: string | null;
  workflowId: string | null;
  workerId: string | null;
  usage: SubagentRunUsage | null;
  page: SubagentEventPage;
  /** no_proof / no_file / busy / lineage / prompt / structure / entry_type / tool_result, hoặc null. */
  reason: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const MAX_EVENTS = 100;
const EVENT_ROLES = ["user", "assistant", "toolResult"] as const;
const at = (value: unknown): string | null => (typeof value === "string" && ISO.test(value) ? value : null);
const unit = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

const detailRefOf = (value: unknown): string => { const ref = text(value, TEXT_MAX); return ref === null ? "" : ref.slice(Math.max(ref.lastIndexOf("/"), ref.lastIndexOf("\\")) + 1); };

function toRunEvent(raw: unknown): SubagentRunEvent | null {
  if (!isRecord(raw)) return null;
  const eventId = text(raw["eventId"], 80);
  const kind = oneOf(raw["kind"], RUN_EVENT_KINDS);
  if (eventId === null || kind === null) return null;
  return {
    eventId,
    kind,
    role: oneOf(raw["role"], EVENT_ROLES),
    toolName: text(raw["toolName"], TEXT_MAX),
    status: oneOf(raw["status"], RUN_EVENT_STATUSES) ?? "unknown",
    startAt: at(raw["startAt"]),
    endAt: at(raw["endAt"]),
    durationMs: unit(raw["durationMs"]),
    parentEventId: text(raw["parentEventId"], 80),
    // `<file>#<entry id>`: only the file's name, should a plugin ever name a directory.
    detailRef: detailRefOf(raw["detailRef"]),
    ...(kind === "compaction" ? { tokensBefore: unit(raw["tokensBefore"]) } : {}),
    ...(kind === "model_change" ? { model: text(raw["model"], TEXT_MAX) } : {}),
    ...(kind === "thinking_change" ? { thinking: text(raw["thinking"], TEXT_MAX) } : {}),
  };
}

function toEventPage(raw: unknown): SubagentEventPage {
  if (!isRecord(raw)) return { events: [], next: null, truncated: false, inFlight: false };
  return {
    events: Array.isArray(raw["events"]) ? raw["events"].map(toRunEvent).filter((e): e is SubagentRunEvent => e !== null).slice(0, MAX_EVENTS) : [],
    next: text(raw["next"], 80),
    truncated: raw["truncated"] === true,
    inFlight: raw["inFlight"] === true,
  };
}

/** Usage của một request như plugin đã đọc từ transcript: số hữu hạn ≥ 0 hoặc null, chi phí theo đúng một cơ sở. */
export function toRunUsage(raw: unknown): SubagentRunUsage | null {
  if (!isRecord(raw)) return null;
  const cost = isRecord(raw["cost"]) ? raw["cost"] : null;
  const basis = oneOf(cost?.["basis"], RUN_COST_BASES);
  const total = unit(cost?.["total"]);
  return {
    v: raw["v"] === 1 ? 1 : null,
    complete: raw["complete"] === true,
    model: text(raw["model"], 160),
    thinking: text(raw["thinking"], 40),
    turns: count(raw["turns"]),
    turnsWithoutUsage: count(raw["turnsWithoutUsage"]),
    inputTokens: unit(raw["inputTokens"]),
    outputTokens: unit(raw["outputTokens"]),
    cacheReadTokens: unit(raw["cacheReadTokens"]),
    cacheWriteTokens: unit(raw["cacheWriteTokens"]),
    reasoningTokens: unit(raw["reasoningTokens"]),
    totalTokens: unit(raw["totalTokens"]),
    cost: basis !== null && total !== null ? { total, basis, fromProvider: cost?.["fromProvider"] === true } : null,
    contextUsed: unit(raw["contextUsed"]),
    contextLimit: unit(raw["contextLimit"]),
    toolCalls: count(raw["toolCalls"]),
    toolErrors: count(raw["toolErrors"]),
    compactions: count(raw["compactions"]),
    startedAt: at(raw["startedAt"]),
    endedAt: at(raw["endedAt"]),
    observedAt: at(raw["observedAt"]),
  };
}

/** `agents.timeline`: một trang sự kiện và usage của một request; bản rỗng khi dữ liệu không phải bản ghi. */
export function toRunTrace(raw: unknown): SubagentRunTrace {
  const value = isRecord(raw) ? raw : {};
  const request = isRecord(value["request"]) ? value["request"] : null;
  return {
    requestId: text(value["requestId"] ?? request?.["requestId"], 64),
    workflowId: text(value["workflowId"] ?? request?.["workflowId"], 64),
    workerId: text(value["workerId"] ?? request?.["workerId"], 64),
    usage: toRunUsage(value["usage"]),
    page: toEventPage(value["page"]),
    reason: text(value["reason"], 40),
  };
}
/** Phía thiết bị đọc lại bản adapter đã lọc: cùng một bộ kiểm, hình đã phẳng. */
export const readRunTrace = toRunTrace;

/** Câu trả lời của một request: đã xác minh thì có `reply`; Pi chết giữa chừng thì chỉ có `progress`. */
export interface SubagentReport {
  requestId: string | null;
  phase: string | null;
  outcome: string | null;
  reply: string | null;
  truncated: boolean;
  errorClass: string | null;
  /** Đoạn assistant cuối khi Pi dừng giữa chừng — không phải kết quả hoàn tất. */
  progress: string | null;
  verdict: { decision: string; note: string | null } | null;
  /** Bằng chứng kiểm chuẩn gắn vào request, bản đầy đủ (có `suites`); null khi chưa có. */
  verification?: SubagentVerificationFull | null;
  tree?: SubagentTree | null;
  /** Usage của request (O.7 §3), plugin đọc lại từ transcript lúc `report`; null khi không đọc được. */
  usage?: SubagentRunUsage | null;
}

/** Trần text hiển thị: reply của plugin tối đa 4.000 ký tự, progress 2.000. */
const REPLY_MAX = 4_000;
const PROGRESS_MAX = 2_000;

export function toSubagentReport(raw: unknown): SubagentReport {
  const value = isRecord(raw) ? raw : {};
  const result = isRecord(value["result"]) ? value["result"] : null;
  const progress = isRecord(value["progress"]) ? value["progress"] : null;
  const verdict = isRecord(value["verdict"]) ? value["verdict"] : null;
  const error = isRecord(result?.["error"]) ? (result!["error"] as Record<string, unknown>) : null;
  return {
    requestId: text(value["requestId"], 64),
    phase: text(value["phase"], 40),
    outcome: text(result?.["status"], 40),
    reply: text(result?.["reply"], REPLY_MAX),
    truncated: result?.["truncated"] === true,
    errorClass: text(error?.["class"], 40),
    progress: text(progress?.["lastAssistantText"], PROGRESS_MAX),
    verdict: verdict && typeof verdict["decision"] === "string" ? { decision: text(verdict["decision"], 40)!, note: text(verdict["note"], 400) } : null,
    verification: toVerificationFull(value["verification"]),
    tree: toTree(value["tree"]),
    usage: toRunUsage(value["usage"]),
  };
}

/** Một mốc trên dòng thời gian `history` của plugin. */
export interface SubagentEvent {
  at: number;
  /** spawn / request / model_change / thinking_level_change / hold / unhold / close / … */
  kind: string;
  phase: string | null;
  /** Kết quả của request; với một mốc `verify` (O.7) là trạng thái của bằng chứng gắn vào (verified, partial, …). */
  outcome: string | null;
  model: string | null;
  verdict: string | null;
  errorClass: string | null;
  source: string | null;
  /** Chỉ mốc `request` (O7-4a): id của request đó, còn hiện tại hay không, giờ kết thúc (epoch ms) — null khi không biết. */
  requestId: string | null;
  current: boolean | null;
  endedAt: number | null;
}

/** `current` của plugin là `true` (request hiện tại) / `false` (request cũ); vắng hoặc lạ → null. */
const flagOrNull = (value: unknown): boolean | null => (value === true ? true : value === false ? false : null);

export function toSubagentHistory(raw: unknown): SubagentEvent[] {
  const value = isRecord(raw) ? raw : {};
  if (!Array.isArray(value["events"])) return [];
  return value["events"].flatMap((event): SubagentEvent[] => {
    if (!isRecord(event) || num(event["at"]) === null || typeof event["kind"] !== "string") return [];
    const error = isRecord(event["error"]) ? event["error"] : null;
    return [{
      at: event["at"] as number,
      kind: text(event["kind"], 40)!,
      phase: text(event["phase"], 40),
      outcome: text(event["outcome"] ?? event["status"], 40),
      model: text(event["model"], 160),
      verdict: text(event["verdict"], 40),
      errorClass: text(error?.["class"], 40),
      source: text(event["source"], 40) ?? text(event["by"], 40),
      requestId: text(event["requestId"], 64),
      current: flagOrNull(event["current"]),
      endedAt: num(event["endedAt"]),
    }];
  }).slice(-200);
}

/** Các pha của một cạnh handoff (O.7 §4), đúng như plugin ghi (`handoffs.mjs`). */
/** `adopted` (A2): a turn typed in the worker's pane, taken over as a request — the edge a `dispatched` one would be, with origin `pane`. */
export const HANDOFF_PHASES = ["dispatched", "adopted", "replied", "delivery_waiting", "delivery_uncertain", "accepted", "taken_over", "resumed", "closed"] as const;
export const HANDOFF_ORIGINS = ["cli", "plugin", "auto", "pane"] as const;
const HANDOFF_WAITING = ["parent_gone", "parent_session"] as const;
const MAX_HANDOFFS = 200;

/** Một cạnh handoff trên `history` của plugin (O.7 §4): ai gửi gì cho ai, lúc nào, bằng tay ai. `at` là ISO
 *  hoặc null khi thời điểm chưa từng được ghi; lanes là `parent:<terminalId>` và `worker:<workerId>`. */
export interface SubagentHandoff {
  eventId: string;
  workflowId: string | null;
  workerId: string | null;
  requestId: string | null;
  fromId: string;
  toId: string;
  phase: (typeof HANDOFF_PHASES)[number];
  at: string | null;
  origin: (typeof HANDOFF_ORIGINS)[number];
  /** Chỉ `delivery_waiting`: vì sao kết quả chưa tới cuộc hội thoại của pane cha. */
  waiting: (typeof HANDOFF_WAITING)[number] | null;
  /** Chỉ `replied`: loại kết quả (reply, provider_error, …). */
  outcome: string | null;
  /** Chỉ `resumed`: ghi chú của một lần restore (send, resume, …). */
  note: string | null;
  /** Chỉ `closed`: mã lý do của một lần retire (pane_gone). */
  reason: string | null;
  /** Chỉ `closed`: pane cha đóng bằng --yes. */
  forced: boolean;
}

/** Bản ghi `history` của plugin qua adapter: các mốc sự kiện và (từ O7-3) các cạnh handoff; một bundle cũ cho mảng rỗng. */
export interface SubagentHistory {
  events: SubagentEvent[];
  handoffs: SubagentHandoff[];
}

function toHandoff(raw: unknown): SubagentHandoff | null {
  if (!isRecord(raw)) return null;
  const phase = oneOf(raw["phase"], HANDOFF_PHASES), origin = oneOf(raw["origin"], HANDOFF_ORIGINS);
  const fromId = text(raw["fromId"], 120), toId = text(raw["toId"], 120);
  if (phase === null || origin === null || fromId === null || toId === null) return null;
  // `at` là ISO hoặc null; một giá trị lạ làm cạnh rơi, không bị bịa thành null.
  if (raw["at"] !== null && raw["at"] !== undefined && at(raw["at"]) === null) return null;
  const time = at(raw["at"]), requestId = text(raw["requestId"], 80);
  return {
    eventId: text(raw["eventId"], 160) ?? `${phase}:${time ?? "-"}:${requestId ?? "-"}`,
    workflowId: text(raw["workflowId"], 80),
    workerId: text(raw["workerId"], 80),
    requestId,
    fromId,
    toId,
    phase,
    at: time,
    origin,
    waiting: oneOf(raw["waiting"], HANDOFF_WAITING),
    outcome: text(raw["outcome"], 40),
    note: text(raw["note"], 40),
    reason: text(raw["reason"], 40),
    forced: raw["forced"] === true,
  };
}

/** ≤ 200 cạnh cuối, mỗi cạnh đủ pha/lane/origin hợp lệ; không có chữ của brief hay câu trả lời. */
export function toSubagentHandoffs(raw: unknown): SubagentHandoff[] {
  const value = isRecord(raw) ? raw : {};
  return Array.isArray(value["handoffs"]) ? value["handoffs"].map(toHandoff).filter((e): e is SubagentHandoff => e !== null).slice(-MAX_HANDOFFS) : [];
}

/** `read`: phần terminal đang thấy của pane worker, đã bỏ ký tự điều khiển, tối đa 16 KiB. */
export function toSubagentScreen(raw: unknown): string {
  const value = isRecord(raw) ? raw : {};
  return typeof value["text"] === "string" ? stripControls(value["text"]).slice(-16 * 1024) : "";
}

// ---- O9-2 (D11-C1): chỉ mục duyệt theo host, có con trỏ (`agents.review`) ----
//
// Mỗi hàng là MỘT request của máy này (mọi report đọc được + request hiện tại của worker còn trong
// registry): ba dữ kiện độc lập — delivery của plugin, verify của runner, verdict của cha — không có
// đường dẫn, reply, brief hay session (chi tiết là việc của `agents.report`). Danh sách trắng như
// `toSubagent`: chuỗi cắt 240, sha 40 hex hoặc null, hash sha256 hoặc null, decision ∈ 4 giá trị của
// cha (khác → null, không bịa), số nguyên ≥ 0 hoặc null; dòng sai dạng bỏ, không văng.

export interface ReviewRequestRef {
  workflowId: string | null;
  workerId: string | null;
  requestId: string | null;
}
export interface ReviewDelivery {
  phase: string | null;
  outcome: string | null;
  acceptedAt: number | null;
}
/** Phán quyết của cha: chỉ 4 quyết định chuẩn; null khi report tự ghi quyết định lạ (không bịa, cũng không lấy làm "pending"). */
export interface ReviewVerdict {
  decision: (typeof REVIEW_DECISIONS)[number] | null;
  note: string | null;
  at: number | null;
  by: string | null;
}
/** Bằng chứng kiểm của request, dạng gọn nhất (bỏ cả summary/findings của bản compact). */
export interface ReviewProof {
  status: VerifyStatus;
  source: (typeof VERIFY_SOURCES)[number] | null;
  headSha: string | null;
  headMatch: boolean | null;
  reportHash: string | null;
  exit: number | null;
}
export interface ReviewSummary {
  requestRef: ReviewRequestRef;
  /** Mốc đọc (epoch ms) của trang, plugin ghi lúc dựng chỉ mục. */
  asOf: number | null;
  startedAt: number | null;
  endedAt: number | null;
  outcome: string | null;
  mode: string | null;
  role: string | null;
  delivery: ReviewDelivery | null;
  verdict: ReviewVerdict | null;
  proof: ReviewProof | null;
  /** SHA candidate: `verification.headSha` ?? `tree.headAtEnd` của plugin; 40 hex hoặc null. */
  candidateSha: string | null;
  dirtyAtEnd: boolean | null;
  /** Nhánh để ghim worktree (§1); không đường dẫn. */
  worktreeRef: { branch: string | null } | null;
  retired: boolean;
}
export interface ReviewSourceState {
  reports: number;
  skipped: number;
  live: number;
  since: string | null;
}
export interface ReviewPage {
  rows: ReviewSummary[];
  nextCursor: string | null;
  sourceState: ReviewSourceState;
}

function toReviewSummary(raw: unknown): ReviewSummary | null {
  if (!isRecord(raw)) return null;
  const ref = isRecord(raw["requestRef"]) ? raw["requestRef"] : null;
  const requestId = text(ref?.["requestId"], 64);
  if (requestId === null) return null;   // một hàng không có id request không phải hàng của chỉ mục
  const delivery = isRecord(raw["delivery"]) ? raw["delivery"] : null;
  const verdict = isRecord(raw["verdict"]) ? raw["verdict"] : null;
  const proof = isRecord(raw["proof"]) ? raw["proof"] : null;
  const worktree = isRecord(raw["worktreeRef"]) ? raw["worktreeRef"] : null;
  return {
    requestRef: { workflowId: text(ref?.["workflowId"], 64), workerId: text(ref?.["workerId"], 64), requestId },
    asOf: num(raw["asOf"]),
    startedAt: num(raw["startedAt"]),
    endedAt: num(raw["endedAt"]),
    outcome: text(raw["outcome"], 40),
    mode: text(raw["mode"], 40),
    role: text(raw["role"], 40),
    delivery: delivery ? { phase: text(delivery["phase"], 40), outcome: text(delivery["outcome"], 40), acceptedAt: num(delivery["acceptedAt"]) } : null,
    verdict: verdict
      ? { decision: oneOf(verdict["decision"], REVIEW_DECISIONS), note: text(verdict["note"], TEXT_MAX), at: num(verdict["at"]), by: text(verdict["by"], 40) }
      : null,
    proof: proof
      ? {
        status: oneOf(proof["status"], VERIFY_STATUSES) ?? "unbound",
        source: oneOf(proof["source"], VERIFY_SOURCES),
        headSha: sha(proof["headSha"]),
        headMatch: flagOf(proof["headMatch"]),
        reportHash: typeof proof["reportHash"] === "string" && SHA256.test(proof["reportHash"]) ? proof["reportHash"] : null,
        exit: int(proof["exit"]),
      }
      : null,
    candidateSha: sha(raw["candidateSha"]),
    dirtyAtEnd: flagOf(raw["dirtyAtEnd"]),
    worktreeRef: worktree ? { branch: text(worktree["branch"], 80) } : null,
    retired: flag(raw["retired"]),
  };
}

function toReviewSource(raw: unknown): ReviewSourceState {
  const value = isRecord(raw) ? raw : {};
  const count = (n: unknown): number => (typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : 0);
  const since = value["since"];
  return { reports: count(value["reports"]), skipped: count(value["skipped"]), live: count(value["live"]),
    since: typeof since === "string" && /^[0-9]+\.[0-9]+\.[0-9]+$/.test(since) ? since : null };
}

/** Một trang chỉ mục: hàng đã lọc (≤ 200), con trỏ chỉ khi đúng hình `<startedAt>:<requestId>`. */
export function toReviewPage(raw: unknown): ReviewPage {
  const value = isRecord(raw) ? raw : {};
  const rows = Array.isArray(value["rows"]) ? value["rows"].map(toReviewSummary).filter((row): row is ReviewSummary => row !== null).slice(0, REVIEW_ROWS_MAX) : [];
  const next = value["nextCursor"];
  return { rows, nextCursor: typeof next === "string" && REVIEW_CURSOR.test(next) ? next : null, sourceState: toReviewSource(value["sourceState"]) };
}

// ---- phía thiết bị: đọc lại bản ghi adapter đã lọc ----
//
// Adapter gửi dạng PHẲNG ở trên (`parentPaneId`, `reply`…), không phải dạng thô của plugin
// (`parent.paneId`, `result.reply`). Thiết bị vẫn kiểm từng trường vì dữ liệu đi qua mạng, nhưng
// theo đúng hình đã lọc — chạy lại `toSubagent` ở đây sẽ làm mất pane cha, model, câu trả lời.

const flag = (value: unknown): boolean => value === true;
const recordOr = <T>(value: unknown, read: (record: Record<string, unknown>) => T): T | null => (isRecord(value) ? read(value) : null);

function readRequest(raw: unknown): SubagentRequest | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: text(raw["id"], 64) ?? "",
    phase: text(raw["phase"], 40) ?? "unknown",
    startedAt: num(raw["startedAt"]),
    outcome: text(raw["outcome"], 40),
    errorClass: text(raw["errorClass"], 40),
    resetAt: text(raw["resetAt"], 40),
    model: text(raw["model"], 160),
    delivery: text(raw["delivery"], 40),
    waiting: text(raw["waiting"], 40),
    retirement: text(raw["retirement"], 40),
    retiredBy: text(raw["retiredBy"], 40),
    autoRetireAt: num(raw["autoRetireAt"]),
    autoRetireHeld: text(raw["autoRetireHeld"], 80),
    retry: recordOr(raw["retry"], (retry) => ({ phase: text(retry["phase"], 40) ?? "unknown", n: num(retry["n"]), of: num(retry["of"]) })),
    verdict: text(raw["verdict"], 40),
    tree: toTree(raw["tree"]),
    verification: toVerification(raw["verification"]),
  };
}

/** Một `Subagent` adapter đã gửi; null khi không phải. */
export function readSubagent(raw: unknown): Subagent | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string" || typeof raw["role"] !== "string") return null;
  const id = text(raw["id"], 64);
  if (id === null) return null;
  return {
    id,
    workflowId: text(raw["workflowId"], 64) ?? id,
    mode: text(raw["mode"], 40) ?? "advisor",
    role: text(raw["role"], 40) ?? "worker",
    status: text(raw["status"], 40) ?? "unknown",
    paneId: text(raw["paneId"], 64),
    tabId: text(raw["tabId"], 64),
    workspaceId: text(raw["workspaceId"], 64),
    parentPaneId: text(raw["parentPaneId"], 64),
    parentTabId: text(raw["parentTabId"], 64),
    createdAt: num(raw["createdAt"]),
    model: text(raw["model"], 160),
    thinking: text(raw["thinking"], 40),
    modelSource: text(raw["modelSource"], 40),
    profileModel: text(raw["profileModel"], 160),
    branch: text(raw["branch"], 200),
    worktree: recordOr(raw["worktree"], (tree) => ({ branch: text(tree["branch"], 200), state: text(tree["state"], 40) })),
    hold: recordOr(raw["hold"], (hold) => ({ mode: text(hold["mode"], 40) ?? "manual", until: num(hold["until"]) })),
    keep: flag(raw["keep"]),
    attention: text(raw["attention"], 40),
    error: text(raw["error"], 200),
    errorStage: text(raw["errorStage"], 40),
    stale: flag(raw["stale"]),
    evidence: recordOr(raw["evidence"], (ev) => ({ head: text(ev["head"], 64), reportHash: text(ev["reportHash"], 80), exit: num(ev["exit"]) })),
    takesOver: text(raw["takesOver"], 64),
    handedOff: text(raw["handedOff"], 64),
    request: readRequest(raw["request"]),
  };
}

export function readSubagentList(raw: unknown): SubagentList {
  const value = isRecord(raw) ? raw : {};
  const workers = Array.isArray(value["workers"]) ? value["workers"].map(readSubagent).filter((item): item is Subagent => item !== null) : [];
  // A cursor that is there but not a cursor would cut the list short without a word: said, not dropped.
  const next = value["next"];
  if (next !== undefined && (typeof next !== "string" || next === "" || !LIST_CURSOR.test(next))) throw new Error("the list cursor for the rest is malformed");
  const revision = value["revision"];
  if (revision !== undefined && (typeof revision !== "string" || !LIST_REVISION.test(revision))) throw new Error("the list revision is malformed");
  const unchanged = value["unchanged"];
  if (unchanged !== undefined && unchanged !== true) throw new Error("the list's unchanged flag must be true");
  if (unchanged === true && next !== undefined) throw new Error("an unchanged list has no cursor for the rest");
  if (unchanged === true && workers.length > 0) throw new Error("an unchanged list carries no workers");
  return {
    online: value["online"] !== false,
    workers,
    ...(typeof next === "string" ? { next } : {}),
    ...(typeof revision === "string" ? { revision } : {}),
    ...(unchanged === true ? { unchanged: true } : {}),
  };
}

export function readSubagentReport(raw: unknown): SubagentReport {
  const value = isRecord(raw) ? raw : {};
  const verdict = isRecord(value["verdict"]) ? value["verdict"] : null;
  return {
    requestId: text(value["requestId"], 64),
    phase: text(value["phase"], 40),
    outcome: text(value["outcome"], 40),
    reply: text(value["reply"], REPLY_MAX),
    truncated: flag(value["truncated"]),
    errorClass: text(value["errorClass"], 40),
    progress: text(value["progress"], PROGRESS_MAX),
    verdict: verdict && typeof verdict["decision"] === "string" ? { decision: text(verdict["decision"], 40)!, note: text(verdict["note"], 400) } : null,
    verification: toVerificationFull(value["verification"]),
    tree: toTree(value["tree"]),
    usage: toRunUsage(value["usage"]),
  };
}

export function readSubagentHistory(raw: unknown): SubagentEvent[] {
  const value = isRecord(raw) ? raw : {};
  if (!Array.isArray(value["events"])) return [];
  return value["events"].flatMap((event): SubagentEvent[] => {
    if (!isRecord(event) || num(event["at"]) === null || typeof event["kind"] !== "string") return [];
    return [{
      at: event["at"] as number,
      kind: text(event["kind"], 40) ?? "event",
      phase: text(event["phase"], 40),
      outcome: text(event["outcome"] ?? event["status"], 40),
      model: text(event["model"], 160),
      verdict: text(event["verdict"], 40),
      errorClass: text(event["errorClass"], 40),
      source: text(event["source"], 40),
      requestId: text(event["requestId"], 64),
      current: flagOrNull(event["current"]),
      endedAt: num(event["endedAt"]),
    }];
  }).slice(-200);
}

/** Các cạnh handoff đã gửi qua mạng: hình đã phẳng (cùng keys với bản ghi adapter gửi), nên kiểm lại bằng cùng một bộ luật. */
export function readSubagentHandoffs(raw: unknown): SubagentHandoff[] {
  return toSubagentHandoffs(raw);
}

/** O9-2: trang chỉ mục duyệt đã gửi qua mạng — hình đã phẳng, cùng một bộ luật. */
export const readReviewPage = toReviewPage;

// ---- Ticket 21 (Batch 3): các lệnh cha Pi được làm từ web — bản ghi đã lọc ----
//
// Cùng luật whitelist như trên: không đường dẫn máy host (reportPath/transcriptPath/out/worktree.path),
// không text lỗi gốc của provider; chuỗi cắt ngắn, số nguyên hoặc null, sai dạng bỏ.


const verdictOf = (value: unknown): { decision: string; note: string | null } | null => {
  if (!isRecord(value) || typeof value["decision"] !== "string") return null;
  const decision = text(value["decision"], 40);
  return decision ? { decision, note: text(value["note"], 400) } : null;
};

/** Một câu trả lời đang chờ cha (`results`): đã lọc bỏ đường dẫn; `verification` dạng gọn. */
export interface SubagentAnswer {
  workerId: string | null;
  requestId: string | null;
  role: string | null;
  status: string | null;
  phase: string | null;
  outcome: string | null;
  reply: string | null;
  truncated: boolean;
  progress: string | null;
  verdict: { decision: string; note: string | null } | null;
  proof: SubagentVerification | null;
  retired: boolean;
  delivery: { phase: string | null; outcome: string | null; waiting: string | null } | null;
}
export interface SubagentResults {
  online: boolean;
  reason: string | null;
  waiting: number;
  answers: SubagentAnswer[];
}

export function toSubagentResults(raw: unknown): SubagentResults {
  const value = isRecord(raw) ? raw : {};
  const rows = Array.isArray(value["workers"]) ? value["workers"].slice(0, 50) : [];
  const answers = rows.flatMap((row): SubagentAnswer[] => {
    if (!isRecord(row)) return [];
    const request = isRecord(row["request"]) ? row["request"] : null;
    const delivery = isRecord(request?.["delivery"]) ? request!["delivery"] as Record<string, unknown> : null;
    const verification = request?.["verification"];
    // The plugin's `results` puts the answer in `request.result` as an object (`{ reply, truncated, replyPath }`); only
    // `reply` and `truncated` travel, never `replyPath`. An adapter already flattened to a string is read the same.
    const result = request?.["result"];
    const resultObj = isRecord(result) ? result : null;
    const replyText = typeof result === "string" ? result : text(resultObj?.["reply"], REPLY_MAX);
    const progressRaw = request?.["progress"];
    const progressText = isRecord(progressRaw) ? text(progressRaw["lastAssistantText"], PROGRESS_MAX) : text(progressRaw, PROGRESS_MAX);
    return [{
      workerId: text(row["id"], 64),
      requestId: text(request?.["requestId"] ?? request?.["id"], 64),
      role: text(row["role"], 40),
      status: text(row["status"], 40),
      phase: text(request?.["phase"], 40),
      outcome: text(request?.["outcome"] ?? resultObj?.["status"], 40),
      reply: replyText,
      truncated: flagOrNull(resultObj?.["truncated"]) === true,
      progress: progressText,
      verdict: verdictOf(request?.["verdict"]),
      proof: isRecord(verification) ? toVerification(verification) : null,
      retired: Boolean(request?.["retirement"]),
      delivery: delivery ? { phase: text(delivery["phase"], 40), outcome: text(delivery["outcome"], 40), waiting: text(delivery["waiting"], 40) } : null,
    }];
  });
  return {
    online: value["online"] !== false,
    reason: text(value["reason"], 160),
    waiting: num(value["waiting"]) ?? answers.length,
    answers,
  };
}

/** Phía thiết bị đọc lại kết quả `agents.results` đã lọc (`answers`); vẫn chấp nhận hình plugin thô (`workers`) trong test. */
export function readSubagentResults(raw: unknown): SubagentResults {
  const value = isRecord(raw) ? raw : {};
  if (!Array.isArray(value["answers"])) return toSubagentResults(raw);
  const answers = value["answers"].slice(0, 50).flatMap((row): SubagentAnswer[] => {
    if (!isRecord(row)) return [];
    const delivery = isRecord(row["delivery"]) ? row["delivery"] : null;
    return [{
      workerId: text(row["workerId"], 64),
      requestId: text(row["requestId"], 64),
      role: text(row["role"], 40),
      status: text(row["status"], 40),
      phase: text(row["phase"], 40),
      outcome: text(row["outcome"], 40),
      reply: text(row["reply"], REPLY_MAX),
      truncated: flag(row["truncated"]),
      progress: text(row["progress"], PROGRESS_MAX),
      verdict: verdictOf(row["verdict"]),
      proof: isRecord(row["proof"]) ? toVerification(row["proof"]) : null,
      retired: flag(row["retired"]),
      delivery: delivery ? { phase: text(delivery["phase"], 40), outcome: text(delivery["outcome"], 40), waiting: text(delivery["waiting"], 40) } : null,
    }];
  });
  return {
    online: value["online"] !== false,
    reason: text(value["reason"], 160),
    waiting: num(value["waiting"]) ?? answers.length,
    answers,
  };
}

/** `reply`: câu trả lời cuối của một request, nguyên văn (tối đa 16 KiB). */
export interface SubagentReply {
  workerId: string | null;
  requestId: string | null;
  phase: string | null;
  status: string | null;
  source: string | null;
  verified: boolean | null;
  reply: string | null;
  truncated: boolean;
  reason: string | null;
}
export function toSubagentReply(raw: unknown): SubagentReply {
  const value = isRecord(raw) ? raw : {};
  return {
    workerId: text(value["workerId"], 64),
    requestId: text(value["requestId"], 64),
    phase: text(value["phase"], 40),
    status: text(value["status"], 40),
    source: text(value["source"], 40),
    verified: flagOrNull(value["verified"]),
    reply: text(value["reply"], 16 * 1024),
    truncated: flag(value["truncated"]),
    reason: text(value["reason"], 240),
  };
}

/** `recall touched`: file mà các tool call của worker nêu và commit nó tạo (không đường dẫn tuyệt đối ra ngoài repo). */
export interface RecallFile { n: number; path: string; tool: string | null }
export interface RecallCommit { n: number; sha: string | null; subject: string | null }
export interface SubagentRecallTouched {
  workerId: string | null;
  mode: "touched";
  entryCount: number | null;
  read: RecallFile[];
  modified: RecallFile[];
  created: RecallFile[];
  commits: RecallCommit[];
}
export interface RecallEntry { n: number; role: string | null; summary: string | null }
export interface SubagentRecallPage {
  workerId: string | null;
  mode: "range" | "expand" | "query";
  entryCount: number | null;
  total: number | null;
  page: number | null;
  pages: number | null;
  entries: RecallEntry[];
}
export type SubagentRecall = SubagentRecallTouched | SubagentRecallPage;

const relPath = (value: unknown): string => {
  const p = text(value, 400) ?? "";
  // Only repo-relative paths travel; an absolute path is reduced to its last two segments.
  return p.startsWith("/") ? p.split("/").slice(-2).join("/") : p;
};
const recallFile = (value: unknown): RecallFile | null => {
  if (!isRecord(value)) return null;
  const n = num(value["n"]);
  const path = value["path"] ?? value["file"];
  if (n === null || typeof path !== "string" || path === "") return null;
  return { n, path: relPath(path), tool: text(value["tool"], 40) };
};
/** Real `recall.mjs` wraps each file list in `{ files, more? }`; the flattened wire form is a bare array. */
const list = (value: unknown, max: number): RecallFile[] => {
  const raw = Array.isArray(value) ? value : isRecord(value) && Array.isArray(value["files"]) ? value["files"] : [];
  return raw.slice(0, max).flatMap((row) => { const f = recallFile(row); return f ? [f] : []; });
};

export function toSubagentRecall(raw: unknown): SubagentRecall {
  const value = isRecord(raw) ? raw : {};
  const workerId = text(value["workerId"] ?? (isRecord(value["worker"]) ? value["worker"]["id"] : null), 64);
  const entryCount = num(value["entryCount"]);
  if (value["mode"] === "touched" || value["mode"] === undefined) {
    const commits = Array.isArray(value["commits"]) ? value["commits"].slice(0, 12).flatMap((row): RecallCommit[] => {
      if (!isRecord(row)) return [];
      return [{ n: num(row["n"]) ?? 0, sha: text(row["sha"] ?? row["hash"], 40), subject: text(row["subject"], 240) }];
    }) : [];
    return { workerId, mode: "touched", entryCount, read: list(value["read"], 60), modified: list(value["modified"], 60), created: list(value["created"], 60), commits };
  }
  const mode = value["mode"] === "range" || value["mode"] === "expand" || value["mode"] === "query" ? value["mode"] : "query";
  const entries = Array.isArray(value["entries"]) ? value["entries"].slice(0, 20).flatMap((row): RecallEntry[] => {
    if (!isRecord(row)) return [];
    return [{ n: num(row["n"]) ?? 0, role: text(row["role"], 40), summary: text(row["text"] ?? row["summary"], 16 * 1024) }];
  }) : [];
  return { workerId, mode, entryCount, total: num(value["total"]), page: num(value["page"]), pages: num(value["pages"]), entries };
}

/** `view diff|log`: văn bản git của checkout worker (cắt 64 KiB) — không đường dẫn. */
export interface SubagentView {
  workerId: string | null;
  view: "diff" | "log";
  branch: string | null;
  base: string | null;
  text: string;
  truncated: boolean;
}
export function toSubagentView(raw: unknown, view: "diff" | "log"): SubagentView {
  const value = isRecord(raw) ? raw : {};
  const full = typeof value["text"] === "string" ? stripControls(value["text"]) : "";
  const cap = 64 * 1024;
  return {
    workerId: text(value["workerId"] ?? (isRecord(value["worker"]) ? value["worker"]["id"] : null), 64),
    view,
    branch: text(value["branch"], 120),
    base: text(value["base"], 120),
    text: full.slice(0, cap),
    truncated: full.length > cap,
  };
}

/** Kết quả một lệnh ghi (`verdict`/`forget`/`retire`/`verify`): chỉ `ok`, các cờ và con số; không đường dẫn. */
export interface SubagentDone {
  ok: boolean;
  changed: boolean | null;
  already: boolean | null;
  dryRun: boolean | null;
  exit: number | null;
  timedOut: boolean | null;
  durationMs: number | null;
  status: string | null;
  reason: string | null;
  worker: Subagent | null;
  verification: SubagentVerification | null;
}
export function toSubagentDone(raw: unknown): SubagentDone {
  const value = isRecord(raw) ? raw : {};
  const verification = isRecord(value["verification"]) ? toVerification(value["verification"]) : null;
  return {
    ok: !(value["ok"] === false),
    changed: flagOrNull(value["changed"]),
    already: flagOrNull(value["already"]),
    dryRun: flagOrNull(value["dryRun"]),
    exit: num(value["exit"]),
    timedOut: flagOrNull(value["timedOut"]),
    durationMs: num(value["durationMs"]),
    status: text(value["status"], 40),
    reason: text(value["reason"], 240),
    worker: isRecord(value["worker"]) ? toSubagent(value["worker"]) : null,
    verification,
  };
}

/** Kết quả `delegate`: workflow mới và các worker của nó. */
export interface SubagentDelegated {
  ok: boolean;
  workflowId: string | null;
  workers: Subagent[];
}
export function toSubagentDelegated(raw: unknown): SubagentDelegated {
  const value = isRecord(raw) ? raw : {};
  const workers = Array.isArray(value["workers"]) ? value["workers"].map(toSubagent).filter((w): w is Subagent => w !== null).slice(0, 6) : [];
  return { ok: !(value["ok"] === false), workflowId: text(value["workflowId"], 64), workers };
}

/** Phía thiết bị đọc lại bản adapter đã lọc (hình đã phẳng). */
export const readSubagentReply = toSubagentReply;
export const readSubagentRecall = toSubagentRecall;
export const readSubagentView = toSubagentView;
export function readSubagentDone(raw: unknown): SubagentDone {
  const done = toSubagentDone(raw);
  if (!isRecord(raw) || !isRecord(raw["worker"])) return done;
  // Already flattened by the adapter (`parentPaneId` in worker) → readSubagent; raw plugin shape → toSubagent.
  const worker = "parentPaneId" in raw["worker"] ? readSubagent(raw["worker"]) : toSubagent(raw["worker"]);
  return { ...done, worker };
}
export function readSubagentDelegated(raw: unknown): SubagentDelegated {
  const value = isRecord(raw) ? raw : {};
  const workers = Array.isArray(value["workers"])
    ? value["workers"].map((item) => (isRecord(item) && "parentPaneId" in item ? readSubagent(item) : toSubagent(item))).filter((w): w is Subagent => w !== null).slice(0, 6)
    : [];
  return { ok: !(value["ok"] === false), workflowId: text(value["workflowId"], 64), workers };
}
