/*
 * File trên giao thức hv (đợt 7, tab Files) — phần dùng chung server ↔ client.
 *
 * herdr-core có `file.read/write/edit` nhưng không có `file.list`, và nó mở bất kỳ path nào user
 * của host đọc được. Tab Files cần duyệt cây, nên herdview tự làm trong adapter (adapter/fs.ts) với
 * cùng hàng rào như Git: thiết bị gửi `path` của một hàng `worktree.list` và một đường dẫn TƯƠNG ĐỐI
 * trong đó; adapter hỏi lại Herdr, giải symlink và từ chối mọi thứ ra ngoài worktree hoặc vào `.git`.
 *
 * Cả ba lệnh cần scope `act`: một worktree vẫn có thể chứa `.env` hay khoá, và thiết bị `read` ghép
 * đôi không cần host duyệt (cùng lý do `file.read` nằm với lệnh ghi, xem hv.ts).
 *
 * Ví dụ: device gửi rpc tui `fs.read { path: "/home/u/app", file: "src/a.ts" }`
 *   → parseFsCall kiểm path/file → adapter thấy "/home/u/app" trong worktree.list
 *   → { text: "export const a = 1;\n", size: 20, mtimeMs: 1764720000000 }.
 */
import { isRepoFile } from "./git.ts";

export const FS_METHODS = ["fs.list", "fs.read", "fs.write"] as const;
export type FsMethod = (typeof FS_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set(FS_METHODS);
export const isFsMethod = (method: string): method is FsMethod => METHODS.has(method);

/** File lớn hơn thì không mở trong editor (textarea chậm hẳn từ cỡ này). */
export const MAX_FS_FILE_BYTES = 1024 * 1024;
/** Một thư mục trả tối đa chừng này mục; quá thì `truncated`. */
export const MAX_FS_ENTRIES = 2_000;

export class FsParamError extends Error {
  readonly code = "invalid_params";
}

const CONTROL = /[\x00-\x1F\x7F-\x9F‪-‮⁦-⁩]/;

/** Có đoạn `.git` nào không — kho của git không bao giờ đọc/ghi qua tab Files. */
export const touchesGitDir = (rel: string): boolean => rel.split(/[\\/]/).some((part) => part.toLowerCase() === ".git");

export type FsCall =
  | { method: "fs.list"; path: string; dir: string }
  | { method: "fs.read"; path: string; file: string }
  /**
   * `baseMtimeMs`: mtime lúc đọc — file đã đổi trên đĩa thì `fs_conflict`; null = tạo file mới
   * (đã có thì `fs_exists`). `force` bỏ qua cả hai (người dùng chọn ghi đè sau khi được hỏi).
   */
  | { method: "fs.write"; path: string; file: string; text: string; baseMtimeMs: number | null; force: boolean };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function repoPath(params: Record<string, unknown>): string {
  const path = params["path"];
  if (typeof path !== "string" || path.length === 0 || path.length > 4096 || CONTROL.test(path)) throw new FsParamError("path must be a worktree path from worktree.list");
  return path;
}

function relative(params: Record<string, unknown>, key: "dir" | "file"): string {
  const value = params[key];
  if (key === "dir" && (value === undefined || value === "")) return "";
  if (!isRepoFile(value)) throw new FsParamError(`${key} must be a path inside the worktree`);
  if (touchesGitDir(value)) throw new FsParamError(`${key} must not be inside .git`);
  return value.replace(/[\\/]+$/, "");
}

/** Kiểm tham số ở biên server. Ném FsParamError (code invalid_params). */
export function parseFsCall(method: string, raw: unknown): FsCall {
  if (!isFsMethod(method)) throw new FsParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  const path = repoPath(params);
  switch (method) {
    case "fs.list":
      return { method, path, dir: relative(params, "dir") };
    case "fs.read":
      return { method, path, file: relative(params, "file") };
    case "fs.write": {
      const text = params["text"];
      if (typeof text !== "string") throw new FsParamError("text must be a string");
      if (new TextEncoder().encode(text).byteLength > MAX_FS_FILE_BYTES) throw new FsParamError("text is over 1 MiB");
      const base = params["baseMtimeMs"];
      if (base !== undefined && base !== null && (typeof base !== "number" || !Number.isFinite(base) || base < 0)) throw new FsParamError("baseMtimeMs must be a time");
      return { method, path, file: relative(params, "file"), text, baseMtimeMs: typeof base === "number" ? base : null, force: params["force"] === true };
    }
  }
}

// ---- kết quả (thiết bị đọc lại, không tin dạng) ----

export type FsEntryKind = "dir" | "file" | "other";

export interface FsEntry {
  name: string;
  kind: FsEntryKind;
}

export interface FsListing {
  entries: FsEntry[];
  truncated: boolean;
}

export interface FsFile {
  text: string;
  size: number;
  mtimeMs: number;
}

export interface FsWritten {
  size: number;
  mtimeMs: number;
}

const KINDS: ReadonlySet<string> = new Set(["dir", "file", "other"]);
const finite = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function readFsListing(raw: unknown): FsListing {
  const record = isRecord(raw) ? raw : {};
  const rows = Array.isArray(record["entries"]) ? record["entries"] : [];
  const entries = rows.flatMap((row): FsEntry[] => {
    if (!isRecord(row) || typeof row["name"] !== "string" || row["name"] === "" || CONTROL.test(row["name"])) return [];
    const kind = typeof row["kind"] === "string" && KINDS.has(row["kind"]) ? (row["kind"] as FsEntryKind) : "other";
    return [{ name: row["name"], kind }];
  });
  return { entries, truncated: record["truncated"] === true };
}

export function readFsFile(raw: unknown): FsFile {
  const record = isRecord(raw) ? raw : {};
  return { text: typeof record["text"] === "string" ? record["text"] : "", size: finite(record["size"]), mtimeMs: finite(record["mtimeMs"]) };
}

export function readFsWritten(raw: unknown): FsWritten {
  const record = isRecord(raw) ? raw : {};
  return { size: finite(record["size"]), mtimeMs: finite(record["mtimeMs"]) };
}
