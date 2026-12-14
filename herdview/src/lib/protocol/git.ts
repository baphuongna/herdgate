/*
 * Git trên giao thức hv (blueprint §13.9, đợt 6) — phần dùng chung server ↔ client.
 *
 * Không backend nào (Herdr TUI, herdr-core) có lệnh git; Herdr chỉ biết worktree (`worktree.list`
 * / `create` / `open`). Herdview tự chạy `git` trên máy host, trong adapter (adapter/git.ts), và chỉ
 * trong một repo mà Herdr đã liệt kê: thiết bị gửi `path` của một hàng `worktree.list`, adapter hỏi
 * lại Herdr và từ chối mọi path không có trong danh sách. Thiết bị không bao giờ chọn được thư mục.
 *
 * File này giữ: tên lệnh (đọc / ghi), kiểm tham số ở biên server (`parseGitCall`), kiểu bản ghi đã
 * lọc, và bộ đọc phía thiết bị (`readGit*`) — đọc lại đúng dạng phẳng adapter gửi (bài học đợt 5).
 *
 * Ví dụ: device gửi rpc tui `git.diff { path: "/home/u/app", file: "src/a.ts" }`
 *   → parseGitCall kiểm path/file → adapter thấy "/home/u/app" trong worktree.list
 *   → `git -c core.fsmonitor=false -c core.hooksPath= diff --no-ext-diff --no-textconv -- src/a.ts`
 *   → { text: "diff --git a/src/a.ts …", truncated: false }.
 */

/** Lệnh chỉ đọc (scope `read` dùng được). */
export const GIT_READ_METHODS = [
  "git.status", "git.diff", "git.log", "git.show", "git.diffRange", "git.branches", "git.stashes", "git.remotes", "git.prs",
] as const;
/** Lệnh thay đổi repo hoặc nói chuyện với remote (cần scope `act`). */
export const GIT_WRITE_METHODS = [
  "git.stage", "git.unstage", "git.discard", "git.commit",
  "git.checkout", "git.branchCreate", "git.branchDelete", "git.merge", "git.mergeAbort",
  "git.stashPush", "git.stashApply", "git.stashPop", "git.stashDrop",
  "git.fetch", "git.pull", "git.push", "git.prCreate", "git.worktreeRemove",
] as const;
export type GitMethod = (typeof GIT_READ_METHODS)[number] | (typeof GIT_WRITE_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set([...GIT_READ_METHODS, ...GIT_WRITE_METHODS]);
export const isGitMethod = (method: string): method is GitMethod => METHODS.has(method);
/** Lệnh nói chuyện với remote (mạng, thông tin đăng nhập của host) — chờ lâu hơn. */
export const GIT_REMOTE_METHODS: ReadonlySet<GitMethod> = new Set(["git.fetch", "git.pull", "git.push", "git.prs", "git.prCreate"]);

export class GitParamError extends Error {
  readonly code = "invalid_params";
}

// ---- kiểm tham số ----

/** Tối đa file trong một lần stage/unstage/discard. */
export const MAX_GIT_FILES = 500;
/** Commit message / thân PR: 16 KiB là quá đủ cho người viết tay. */
export const MAX_GIT_MESSAGE_BYTES = 16 * 1024;
export const MAX_LOG_LIMIT = 200;

/** Ký tự điều khiển C0/C1 và bidi — không bao giờ vào argv git hay tới giao diện. */
const CONTROL = /[\x00-\x1F\x7F-\x9F‪-‮⁦-⁩]/;
export const stripGitControls = (value: string): string => value.replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g, "");

/** Hash commit (rút gọn hoặc đủ). */
const HASH = /^[0-9a-f]{4,64}$/;
/** Tên remote: chữ, số, `._-`, không bắt đầu bằng `-`. */
const REMOTE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/;
/** Tham chiếu stash `stash@{n}` — chỉ nhận số n. */
const STASH_INDEX_MAX = 999;

/**
 * Tên nhánh theo luật `git check-ref-format --branch`, phần hay gặp: không `-` đầu, không `..`,
 * không `//`, không `@{`, không kết thúc bằng `/` `.` hay `.lock`, không ký tự đặc biệt của git.
 * `origin/main` (nhánh remote) cũng qua được.
 */
export function isBranchName(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) return false;
  if (!/^[A-Za-z0-9._/+-]+$/.test(value)) return false;
  if (value.startsWith("-") || value.startsWith("/") || value.startsWith(".")) return false;
  if (value.endsWith("/") || value.endsWith(".") || value.endsWith(".lock")) return false;
  if (value.includes("..") || value.includes("//") || value.includes("/.")) return false;
  return value !== "HEAD";
}

/**
 * Đường dẫn file tương đối với gốc repo, như `git status` in ra. Không tuyệt đối, không `..`, không
 * ký tự điều khiển, không bắt đầu bằng `-` hay `:` (pathspec magic). Luôn đi sau `--` trong argv.
 */
export function isRepoFile(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 1024) return false;
  if (CONTROL.test(value) || value.startsWith("-") || value.startsWith(":") || value.startsWith("/") || value.startsWith("\\")) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  return !value.split(/[\\/]/).some((part) => part === "..");
}

/** Path của repo như `worktree.list` trả về; adapter còn đối chiếu với Herdr. Ở đây chỉ chặn rác. */
function repoPath(params: Record<string, unknown>): string {
  const path = params["path"];
  if (typeof path !== "string" || path.length === 0 || path.length > 4096 || CONTROL.test(path)) throw new GitParamError("path must be a worktree path from worktree.list");
  return path;
}

function branch(params: Record<string, unknown>, key = "branch"): string {
  const value = params[key];
  if (!isBranchName(value)) throw new GitParamError(`${key} must be a branch name`);
  return value;
}

function optionalBranch(params: Record<string, unknown>, key: string): string | undefined {
  return params[key] === undefined || params[key] === "" ? undefined : branch(params, key);
}

function optionalRemote(params: Record<string, unknown>): string | undefined {
  const value = params["remote"];
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || !REMOTE.test(value)) throw new GitParamError("remote must be a remote name");
  return value;
}

function files(params: Record<string, unknown>, allowAll: boolean): string[] | "all" {
  const value = params["files"];
  if (allowAll && value === "all") return "all";
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_GIT_FILES || !value.every(isRepoFile)) {
    throw new GitParamError(`files must be 1..${MAX_GIT_FILES} repo-relative paths${allowAll ? ' or "all"' : ""}`);
  }
  return [...new Set(value)];
}

function text(params: Record<string, unknown>, key: string, required: boolean): string | undefined {
  const value = params[key];
  if (value === undefined || value === "") {
    if (required) throw new GitParamError(`${key} must be nonempty`);
    return undefined;
  }
  if (typeof value !== "string" || (required && value.trim() === "")) throw new GitParamError(`${key} must be text`);
  if (new TextEncoder().encode(value).byteLength > MAX_GIT_MESSAGE_BYTES) throw new GitParamError(`${key} is over 16 KiB`);
  // Giữ xuống dòng và tab; bỏ ký tự điều khiển khác (không ai gõ chúng vào commit message).
  return value.replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g, "");
}

function hash(params: Record<string, unknown>, key = "commit"): string {
  const value = params[key];
  if (typeof value !== "string" || !HASH.test(value)) throw new GitParamError(`${key} must be a commit hash`);
  return value;
}

/**
 * O9-1 (O9-review-core.md §2): một SHA của `git.diffRange` — cùng luật `HASH` (4–64 hex, rút gọn hoặc đủ), không nhận
 * tên nhánh/tag/`HEAD~1`; adapter mới resolve ra SHA đầy đủ. Lời lỗi theo hợp đồng.
 */
function rangeSha(params: Record<string, unknown>, key: "baseSha" | "candidateSha"): string {
  const value = params[key];
  if (typeof value !== "string" || !HASH.test(value)) throw new GitParamError(`${key} must be a commit SHA`);
  return value;
}

function stashIndex(params: Record<string, unknown>): number {
  const value = params["index"] ?? 0;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > STASH_INDEX_MAX) throw new GitParamError("index must be a stash number");
  return value;
}

const flag = (params: Record<string, unknown>, key: string): boolean => params[key] === true;

/** Tùy chọn đọc phân mảnh cho `git.diff` / `git.show` (bỏ qua khi không gửi để tương thích adapter cũ). */
function chunkRange(params: Record<string, unknown>): { offset?: number; maxBytes?: number } {
  const out: { offset?: number; maxBytes?: number } = {};
  if (params["offset"] !== undefined) {
    const offset = params["offset"];
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0 || offset > MAX_GIT_TOTAL_DIFF_BYTES) {
      throw new GitParamError(`offset must be 0..${MAX_GIT_TOTAL_DIFF_BYTES}`);
    }
    out.offset = offset;
  }
  if (params["maxBytes"] !== undefined) {
    const maxBytes = params["maxBytes"];
    if (typeof maxBytes !== "number" || !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_GIT_REPLY_BYTES) {
      throw new GitParamError(`maxBytes must be 1..${MAX_GIT_REPLY_BYTES}`);
    }
    out.maxBytes = maxBytes;
  }
  return out;
}

export type GitCall =
  | { method: "git.status" | "git.branches" | "git.stashes" | "git.remotes" | "git.prs" | "git.mergeAbort"; path: string }
  | { method: "git.diff"; path: string; file?: string; staged: boolean; offset?: number; maxBytes?: number }
  | { method: "git.log"; path: string; ref?: string; limit: number; skip: number }
  | { method: "git.show"; path: string; commit: string; offset?: number; maxBytes?: number }
  | { method: "git.diffRange"; path: string; baseSha: string; candidateSha: string }
  | { method: "git.stage" | "git.unstage"; path: string; files: string[] | "all" }
  | { method: "git.discard"; path: string; files: string[] }
  | { method: "git.commit"; path: string; message: string; amend: boolean }
  | { method: "git.checkout"; path: string; branch: string }
  | { method: "git.branchCreate"; path: string; name: string; from?: string; checkout: boolean }
  | { method: "git.branchDelete"; path: string; name: string; force: boolean }
  | { method: "git.merge"; path: string; branch: string; ffOnly: boolean; expectedTargetSha: string; expectedSourceSha: string }
  | { method: "git.stashPush"; path: string; message?: string; untracked: boolean }
  | { method: "git.stashApply" | "git.stashPop" | "git.stashDrop"; path: string; index: number }
  | { method: "git.fetch"; path: string; remote?: string; prune: boolean }
  | { method: "git.pull"; path: string; remote?: string; branch?: string; rebase: boolean }
  | { method: "git.push"; path: string; remote?: string; branch?: string; setUpstream: boolean; forceWithLease: boolean }
  | { method: "git.prCreate"; path: string; title: string; body?: string; base?: string; draft: boolean }
  | { method: "git.worktreeRemove"; path: string; target: string; force: boolean };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Kiểm tham số ở biên server, trước khi chạy git. Ném `GitParamError` với lý do ngắn. */
export function parseGitCall(method: string, raw: unknown): GitCall {
  if (!isGitMethod(method)) throw new GitParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  const path = repoPath(params);
  switch (method) {
    case "git.status": case "git.branches": case "git.stashes": case "git.remotes": case "git.prs": case "git.mergeAbort":
      return { method, path };
    case "git.diff": {
      const file = params["file"];
      if (file !== undefined && !isRepoFile(file)) throw new GitParamError("file must be a repo-relative path");
      return { method, path, ...(typeof file === "string" ? { file } : {}), staged: flag(params, "staged"), ...chunkRange(params) };
    }
    case "git.log": {
      const limit = params["limit"] ?? 50;
      const skip = params["skip"] ?? 0;
      if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > MAX_LOG_LIMIT) throw new GitParamError(`limit must be 1..${MAX_LOG_LIMIT}`);
      if (typeof skip !== "number" || !Number.isInteger(skip) || skip < 0 || skip > 100_000) throw new GitParamError("skip must be 0..100000");
      const ref = optionalBranch(params, "ref");
      return { method, path, ...(ref ? { ref } : {}), limit, skip };
    }
    case "git.show":
      return { method, path, commit: hash(params), ...chunkRange(params) };
    case "git.diffRange":
      return { method, path, baseSha: rangeSha(params, "baseSha"), candidateSha: rangeSha(params, "candidateSha") };
    case "git.stage": case "git.unstage":
      return { method, path, files: files(params, true) };
    case "git.discard":
      return { method, path, files: files(params, false) as string[] };
    case "git.commit":
      return { method, path, message: text(params, "message", !flag(params, "amend")) ?? "", amend: flag(params, "amend") };
    case "git.checkout":
      return { method, path, branch: branch(params) };
    case "git.branchCreate": {
      const from = optionalBranch(params, "from");
      return { method, path, name: branch(params, "name"), ...(from ? { from } : {}), checkout: params["checkout"] !== false };
    }
    case "git.branchDelete":
      return { method, path, name: branch(params, "name"), force: flag(params, "force") };
    case "git.merge": {
      const sha = (key: string): string => {
        const value = params[key];
        if (typeof value !== "string" || !/^[0-9a-f]{40}$/.test(value)) throw new GitParamError(`${key} must be a 40-character commit SHA`);
        return value;
      };
      return { method, path, branch: branch(params), ffOnly: params["ffOnly"] !== false, expectedTargetSha: sha("expectedTargetSha"), expectedSourceSha: sha("expectedSourceSha") };
    }
    case "git.stashPush": {
      const message = text(params, "message", false);
      return { method, path, ...(message ? { message } : {}), untracked: flag(params, "untracked") };
    }
    case "git.stashApply": case "git.stashPop": case "git.stashDrop":
      return { method, path, index: stashIndex(params) };
    case "git.fetch": {
      const remote = optionalRemote(params);
      return { method, path, ...(remote ? { remote } : {}), prune: flag(params, "prune") };
    }
    case "git.pull": {
      const remote = optionalRemote(params);
      const target = optionalBranch(params, "branch");
      return { method, path, ...(remote ? { remote } : {}), ...(target ? { branch: target } : {}), rebase: flag(params, "rebase") };
    }
    case "git.push": {
      const remote = optionalRemote(params);
      const target = optionalBranch(params, "branch");
      return { method, path, ...(remote ? { remote } : {}), ...(target ? { branch: target } : {}), setUpstream: flag(params, "setUpstream"), forceWithLease: flag(params, "forceWithLease") };
    }
    case "git.prCreate": {
      const body = text(params, "body", false);
      const base = optionalBranch(params, "base");
      const title = text(params, "title", true)!.split("\n")[0]!.slice(0, 256);
      return { method, path, title, ...(body ? { body } : {}), ...(base ? { base } : {}), draft: flag(params, "draft") };
    }
    case "git.worktreeRemove": {
      const target = params["target"];
      if (typeof target !== "string" || target.length === 0 || target.length > 4096 || CONTROL.test(target)) throw new GitParamError("target must be a worktree path from worktree.list");
      return { method, path, target, force: flag(params, "force") };
    }
  }
}

// ---- bản ghi đã lọc (adapter gửi đúng dạng này) ----

/** Một chữ của `git status`: M sửa, A thêm, D xoá, R đổi tên, C chép, U xung đột, ? chưa theo dõi. */
export type GitFileCode = "M" | "A" | "D" | "R" | "C" | "U" | "?" | "T";

export interface GitFileChange {
  file: string;
  /** Tên cũ khi đổi tên / chép. */
  from: string | null;
  /** Trạng thái trong index (đã stage), null khi không đổi. */
  staged: GitFileCode | null;
  /** Trạng thái trong cây làm việc (chưa stage), null khi không đổi. */
  unstaged: GitFileCode | null;
  conflicted: boolean;
}

export interface GitStatus {
  /** Nhánh hiện tại; null khi HEAD tách rời. */
  branch: string | null;
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  /** Đang merge dở (có MERGE_HEAD). */
  merging: boolean;
  files: GitFileChange[];
  /** Danh sách bị cắt ở `MAX_STATUS_FILES`. */
  truncated: boolean;
}

export interface GitCommit {
  hash: string;
  parents: string[];
  author: string;
  /** Giây epoch. */
  at: number;
  subject: string;
  /** Nhánh/tag trỏ vào commit này (`HEAD -> main`, `origin/main`, `tag: v1`). */
  refs: string[];
}

export interface GitBranch {
  name: string;
  /** `origin` với nhánh remote, null với nhánh local. */
  remote: string | null;
  current: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  head: string;
  at: number;
  subject: string;
}

export interface GitStash {
  index: number;
  at: number;
  message: string;
}

export interface GitRemote {
  name: string;
  /** URL đã che thông tin đăng nhập (`https://token@host/x` → `https://host/x`). */
  url: string;
}

export interface GitPullRequest {
  number: number;
  title: string;
  branch: string;
  base: string;
  state: string;
  draft: boolean;
  author: string;
  url: string;
}

export interface GitText {
  text: string;
  truncated: boolean;
}

/** Một lát phân mảnh của `git.diff` / `git.show` (mọi lát đều ≤ `MAX_GIT_REPLY_BYTES` sau khi mã hoá JSON). */
export interface GitTextChunk extends GitText {
  nextOffset: number | null;
  totalBytes: number | null;
}

/**
 * O9-1: kết quả `git.diffRange` — khác biệt giữa HAI COMMIT (`baseSha..candidateSha`, không phải cây làm việc). Hai SHA ở
 * đây là SHA đã resolve (đầy đủ) từ adapter: thiết bị so với cặp đã ghim, khác thì không vẽ. `truncated` nghĩa đã cắt ở
 * `MAX_DIFF_BYTES`: chưa khẳng định được gì về phần sau.
 */
export interface GitDiffRange extends GitText {
  baseSha: string;
  candidateSha: string;
}

/** Kết quả lệnh ghi: git nói gì (đã lọc, cắt ngắn) để hiện trong toast. */
export interface GitOutcome {
  ok: true;
  message: string;
}

export const MAX_STATUS_FILES = 2_000;
/** Trần tối đa một lát `readGitText` / `readDiffRange` phía thiết bị (O9-1 giữ hằng này = 256 KiB). */
export const MAX_DIFF_BYTES = 256 * 1024;
/** Trần byte JSON cứng trong adapter để MỌI câu trả lời `git.*` luôn ≤ MAX_FRAME_BYTES (256 KiB) trên mọi chặng. */
export const MAX_GIT_REPLY_BYTES = 200 * 1024;
/** Trần tổng kích thước diff/commit đọc phân mảnh qua nhiều khung (4 MiB, khớp với `MAX_FS_FILE_BYTES`). */
export const MAX_GIT_TOTAL_DIFF_BYTES = 4 * 1024 * 1024;
/** Kích thước lát UTF-8 mục tiêu mỗi khung `git.diff` / `git.show` (còn bị siết tiếp theo `MAX_GIT_REPLY_BYTES`). */
export const GIT_TEXT_CHUNK_BYTES = 160 * 1024;

/** Che `user:token@` trong URL và đoạn văn có URL (thông điệp lỗi push/fetch). */
export const redactCredentials = (value: string): string => value.replace(/([a-z][a-z0-9+.-]*:\/\/)[^@/\s]+@/gi, "$1");

// ---- phía thiết bị: đọc lại bản ghi đã lọc ----

const str = (value: unknown, max = 400): string | null => (typeof value === "string" && value !== "" ? stripGitControls(value).slice(0, max) : null);
const int = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0);
const CODES: ReadonlySet<string> = new Set(["M", "A", "D", "R", "C", "U", "?", "T"]);
const code = (value: unknown): GitFileCode | null => (typeof value === "string" && CODES.has(value) ? (value as GitFileCode) : null);
const list = <T>(value: unknown, read: (item: Record<string, unknown>) => T | null, max: number): T[] =>
  Array.isArray(value) ? value.slice(0, max).flatMap((item) => (isRecord(item) ? [read(item)].filter((x): x is T => x !== null) : [])) : [];

export function readGitStatus(raw: unknown): GitStatus {
  const value = isRecord(raw) ? raw : {};
  return {
    branch: str(value["branch"], 200),
    head: str(value["head"], 64),
    upstream: str(value["upstream"], 200),
    ahead: int(value["ahead"]),
    behind: int(value["behind"]),
    merging: value["merging"] === true,
    files: list(value["files"], (item) => {
      const file = str(item["file"], 1024);
      return file === null ? null : { file, from: str(item["from"], 1024), staged: code(item["staged"]), unstaged: code(item["unstaged"]), conflicted: item["conflicted"] === true };
    }, MAX_STATUS_FILES),
    truncated: value["truncated"] === true,
  };
}

export function readGitText(raw: unknown): GitText {
  const value = isRecord(raw) ? raw : {};
  const body = typeof value["text"] === "string" ? stripGitControlsKeepTabs(value["text"]).slice(0, MAX_DIFF_BYTES) : "";
  return { text: body, truncated: value["truncated"] === true };
}

/** Đọc một lát `git.diff` / `git.show`; adapter cũ (không có `nextOffset`) trả `nextOffset: null`. */
export function readGitTextChunk(raw: unknown): GitTextChunk {
  const value = isRecord(raw) ? raw : {};
  const base = readGitText(value);
  const nextRaw = value["nextOffset"];
  const totalRaw = value["totalBytes"];
  const nextOffset =
    typeof nextRaw === "number" && Number.isInteger(nextRaw) && nextRaw > 0 && nextRaw <= MAX_GIT_TOTAL_DIFF_BYTES
      ? nextRaw
      : null;
  const totalBytes =
    typeof totalRaw === "number" && Number.isInteger(totalRaw) && totalRaw >= 0 && totalRaw <= MAX_GIT_TOTAL_DIFF_BYTES
      ? totalRaw
      : null;
  return { ...base, nextOffset, totalBytes };
}

/** Diff cần tab; chỉ bỏ ký tự điều khiển khác. */
function stripGitControlsKeepTabs(value: string): string {
  return value.replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F‪-‮⁦-⁩]/g, (ch) => (ch === "\t" ? ch : ""));
}

/** Hex đầy đủ của một SHA-1 (40) hoặc SHA-256 (64) repo. */
const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * O9-1: đọc lại kết quả `git.diffRange`. Chỉ nhận khi hai SHA đã resolve là hex đầy đủ CÙNG cỡ (40 hoặc 64) — một đáp án
 * thiếu, rút gọn, lệch cỡ hay không phải hex là `null`, để giao diện nói lỗi thay vì vẽ diff như thể đúng cặp. Text lọc
 * như diff thường (giữ tab), cắt ở `MAX_DIFF_BYTES` và khi phải cắt thì nói `truncated`.
 */
export function readDiffRange(raw: unknown): GitDiffRange | null {
  if (!isRecord(raw)) return null;
  const baseSha = raw["baseSha"], candidateSha = raw["candidateSha"];
  if (typeof baseSha !== "string" || typeof candidateSha !== "string" || !FULL_SHA.test(baseSha) || !FULL_SHA.test(candidateSha) || baseSha.length !== candidateSha.length) return null;
  if (typeof raw["text"] !== "string") return null;
  const whole = stripGitControlsKeepTabs(raw["text"]);
  const text = whole.slice(0, MAX_DIFF_BYTES);
  return { baseSha, candidateSha, text, truncated: raw["truncated"] === true || text.length !== whole.length };
}

export function readGitCommits(raw: unknown): GitCommit[] {
  const value = isRecord(raw) ? raw : {};
  return list(value["commits"], (item) => {
    const commitHash = str(item["hash"], 64);
    if (commitHash === null || !HASH.test(commitHash)) return null;
    return {
      hash: commitHash,
      parents: Array.isArray(item["parents"]) ? item["parents"].filter((p): p is string => typeof p === "string" && HASH.test(p)) : [],
      author: str(item["author"], 120) ?? "",
      at: int(item["at"]),
      subject: str(item["subject"], 400) ?? "",
      refs: Array.isArray(item["refs"]) ? item["refs"].flatMap((r) => (typeof r === "string" ? [stripGitControls(r).slice(0, 200)] : [])).slice(0, 20) : [],
    };
  }, MAX_LOG_LIMIT);
}

export function readGitBranches(raw: unknown): GitBranch[] {
  const value = isRecord(raw) ? raw : {};
  return list(value["branches"], (item) => {
    const name = str(item["name"], 200);
    if (name === null) return null;
    return {
      name,
      remote: str(item["remote"], 64),
      current: item["current"] === true,
      upstream: str(item["upstream"], 200),
      ahead: int(item["ahead"]),
      behind: int(item["behind"]),
      head: str(item["head"], 64) ?? "",
      at: int(item["at"]),
      subject: str(item["subject"], 400) ?? "",
    };
  }, 1_000);
}

export function readGitStashes(raw: unknown): GitStash[] {
  const value = isRecord(raw) ? raw : {};
  return list(value["stashes"], (item) => ({ index: int(item["index"]), at: int(item["at"]), message: str(item["message"], 400) ?? "" }), 200);
}

export function readGitRemotes(raw: unknown): GitRemote[] {
  const value = isRecord(raw) ? raw : {};
  return list(value["remotes"], (item) => {
    const name = str(item["name"], 64);
    return name === null ? null : { name, url: redactCredentials(str(item["url"], 400) ?? "") };
  }, 50);
}

export function readGitPullRequests(raw: unknown): GitPullRequest[] {
  const value = isRecord(raw) ? raw : {};
  return list(value["prs"], (item) => {
    const number = int(item["number"]);
    const url = str(item["url"], 400);
    if (number <= 0) return null;
    return {
      number,
      title: str(item["title"], 256) ?? "",
      branch: str(item["branch"], 200) ?? "",
      base: str(item["base"], 200) ?? "",
      state: str(item["state"], 40) ?? "OPEN",
      draft: item["draft"] === true,
      author: str(item["author"], 120) ?? "",
      // Chỉ link https — thiết bị mở link này trong tab mới.
      url: url !== null && /^https:\/\//.test(url) ? url : "",
    };
  }, 100);
}

export function readGitOutcome(raw: unknown): GitOutcome {
  const value = isRecord(raw) ? raw : {};
  return { ok: true, message: redactCredentials(str(value["message"], 600) ?? "") };
}
