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

export const FS_METHODS = [
  "fs.list",
  "fs.read",
  "fs.readBinary",
  "fs.write",
  "fs.writeChunk",
  "fs.mkdir",
  "fs.rename",
  "fs.delete",
  "fs.search",
] as const;
export type FsMethod = (typeof FS_METHODS)[number];

const METHODS: ReadonlySet<string> = new Set(FS_METHODS);
export const isFsMethod = (method: string): method is FsMethod => METHODS.has(method);

/** Ceiling for UTF-8 text files opened/saved in the editor (transferred in chunks below MAX_FRAME_BYTES). */
export const MAX_FS_FILE_BYTES = 4 * 1024 * 1024;
/** Ceiling for binary/image previews and downloads via `fs.readBinary`. */
export const MAX_FS_BINARY_BYTES = 8 * 1024 * 1024;
/** Default raw UTF-8 chunk size per `fs.read` reply; adapter trims further if JSON escaping expands it. */
export const FS_TEXT_CHUNK_BYTES = 96 * 1024;
/** Raw byte chunk per `fs.readBinary` reply: 96 KiB (multiple of 3 → exact 128 KiB base64, zero mid-stream padding). */
export const FS_BINARY_CHUNK_RAW_BYTES = 96 * 1024;
/** Hard JSON reply ceiling inside the adapter so no `fs.*` reply ever exceeds MAX_FRAME_BYTES (256 KiB). */
export const MAX_FS_REPLY_BYTES = 200 * 1024;
/** Client switches from single `fs.write` to `fs.writeChunk` above this JSON-encoded text size. */
export const MAX_FS_WRITE_INLINE_BYTES = 180 * 1024;
/** Max chunk index accepted in one `fs.writeChunk` upload (512 × ~96 KiB >> 4 MiB). */
export const MAX_FS_WRITE_CHUNKS = 512;
/** Một thư mục trả tối đa chừng này mục mỗi trang; quá thì `truncated` (và có `nextOffset`). */
export const MAX_FS_ENTRIES = 2_000;
/** Số kết quả tìm kiếm tối đa mỗi lượt `fs.search`. */
export const MAX_FS_SEARCH_RESULTS = 100;
export const MAX_FS_SEARCH_QUERY = 200;
/** Image MIME types rendered safely inside `<img src="data:...">`. */
export const FS_IMAGE_MIMES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/bmp",
  "image/x-icon",
  "image/svg+xml",
];

export class FsParamError extends Error {
  readonly code = "invalid_params";
}

const CONTROL = /[\x00-\x1F\x7F-\x9F‪-‮⁦-⁩]/;
const UPLOAD_ID = /^[A-Za-z0-9_-]{4,64}$/;

/** Có đoạn `.git` nào không — kho của git không bao giờ đọc/ghi qua tab Files. */
export const touchesGitDir = (rel: string): boolean => rel.split(/[\\/]/).some((part) => part.toLowerCase() === ".git");

export type FsCall =
  | { method: "fs.list"; path: string; dir: string; offset?: number }
  | { method: "fs.read"; path: string; file: string; offset?: number; maxBytes?: number }
  | { method: "fs.readBinary"; path: string; file: string; offset?: number; maxBytes?: number }
  /**
   * `baseMtimeMs`: mtime lúc đọc — file đã đổi trên đĩa thì `fs_conflict`; null = tạo file mới
   * (đã có thì `fs_exists`). `force` bỏ qua cả hai (người dùng chọn ghi đè sau khi được hỏi).
   */
  | { method: "fs.write"; path: string; file: string; text: string; baseMtimeMs: number | null; force: boolean }
  | {
      method: "fs.writeChunk";
      path: string;
      file: string;
      uploadId: string;
      index: number;
      chunk: string;
      done: boolean;
      baseMtimeMs: number | null;
      force: boolean;
    }
  | { method: "fs.mkdir"; path: string; dir: string }
  | { method: "fs.rename"; path: string; from: string; to: string }
  | { method: "fs.delete"; path: string; target: string; recursive: boolean }
  | { method: "fs.search"; path: string; query: string; content: boolean; limit: number };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function repoPath(params: Record<string, unknown>): string {
  const path = params["path"];
  if (typeof path !== "string" || path.length === 0 || path.length > 4096 || CONTROL.test(path)) throw new FsParamError("path must be a folder path Herdr knows");
  return path;
}

function relative(params: Record<string, unknown>, key: "dir" | "file" | "from" | "to" | "target", allowEmpty = key === "dir"): string {
  const value = params[key];
  if (allowEmpty && (value === undefined || value === "")) return "";
  if (!isRepoFile(value)) throw new FsParamError(`${key} must be a path inside the worktree`);
  if (touchesGitDir(value)) throw new FsParamError(`${key} must not be inside .git`);
  return value.replace(/[\\/]+$/, "");
}

function optionalOffset(params: Record<string, unknown>, max: number): number | undefined {
  const value = params["offset"];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max) {
    throw new FsParamError("offset must be a non-negative integer");
  }
  return value === 0 ? undefined : value;
}

function optionalMaxBytes(params: Record<string, unknown>, max: number): number | undefined {
  const value = params["maxBytes"];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
    throw new FsParamError(`maxBytes must be an integer between 1 and ${max}`);
  }
  return value;
}

function optionalBaseMtime(params: Record<string, unknown>): number | null {
  const base = params["baseMtimeMs"];
  if (base !== undefined && base !== null && (typeof base !== "number" || !Number.isFinite(base) || base < 0)) {
    throw new FsParamError("baseMtimeMs must be a time");
  }
  return typeof base === "number" ? base : null;
}

/** Kiểm tham số ở biên server. Ném FsParamError (code invalid_params). */
export function parseFsCall(method: string, raw: unknown): FsCall {
  if (!isFsMethod(method)) throw new FsParamError(`unknown method ${method}`);
  const params = isRecord(raw) ? raw : {};
  const path = repoPath(params);
  switch (method) {
    case "fs.list": {
      const offset = optionalOffset(params, 1_000_000);
      return { method, path, dir: relative(params, "dir", true), ...(offset !== undefined ? { offset } : {}) };
    }
    case "fs.read": {
      const offset = optionalOffset(params, MAX_FS_FILE_BYTES);
      const maxBytes = optionalMaxBytes(params, FS_TEXT_CHUNK_BYTES);
      return {
        method,
        path,
        file: relative(params, "file", false),
        ...(offset !== undefined ? { offset } : {}),
        ...(maxBytes !== undefined ? { maxBytes } : {}),
      };
    }
    case "fs.readBinary": {
      const offset = optionalOffset(params, MAX_FS_BINARY_BYTES);
      const maxBytes = optionalMaxBytes(params, FS_BINARY_CHUNK_RAW_BYTES);
      return {
        method,
        path,
        file: relative(params, "file", false),
        ...(offset !== undefined ? { offset } : {}),
        ...(maxBytes !== undefined ? { maxBytes } : {}),
      };
    }
    case "fs.write": {
      const text = params["text"];
      if (typeof text !== "string") throw new FsParamError("text must be a string");
      if (new TextEncoder().encode(text).byteLength > MAX_FS_FILE_BYTES) throw new FsParamError("text is over 4 MiB");
      return { method, path, file: relative(params, "file", false), text, baseMtimeMs: optionalBaseMtime(params), force: params["force"] === true };
    }
    case "fs.writeChunk": {
      const uploadId = params["uploadId"];
      if (typeof uploadId !== "string" || !UPLOAD_ID.test(uploadId)) throw new FsParamError("uploadId must be an identifier");
      const index = params["index"];
      if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= MAX_FS_WRITE_CHUNKS) {
        throw new FsParamError("index must be a valid chunk number");
      }
      const chunk = params["chunk"];
      if (typeof chunk !== "string") throw new FsParamError("chunk must be a string");
      if (new TextEncoder().encode(chunk).byteLength > MAX_FS_WRITE_INLINE_BYTES) {
        throw new FsParamError("chunk exceeds inline frame budget");
      }
      return {
        method,
        path,
        file: relative(params, "file", false),
        uploadId,
        index,
        chunk,
        done: params["done"] === true,
        baseMtimeMs: optionalBaseMtime(params),
        force: params["force"] === true,
      };
    }
    case "fs.mkdir":
      return { method, path, dir: relative(params, "dir", false) };
    case "fs.rename": {
      const from = relative(params, "from", false);
      const to = relative(params, "to", false);
      if (from === to) throw new FsParamError("to must differ from from");
      return { method, path, from, to };
    }
    case "fs.delete":
      return { method, path, target: relative(params, "target", false), recursive: params["recursive"] === true };
    case "fs.search": {
      const query = params["query"];
      if (typeof query !== "string" || query.trim() === "" || query.length > MAX_FS_SEARCH_QUERY || CONTROL.test(query)) {
        throw new FsParamError("query must be non-empty text");
      }
      const rawLimit = params["limit"];
      const limit = typeof rawLimit === "number" && Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= MAX_FS_SEARCH_RESULTS
        ? rawLimit
        : MAX_FS_SEARCH_RESULTS;
      return { method, path, query: query.trim(), content: params["content"] === true, limit };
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
  total?: number;
  nextOffset?: number | null;
}

export interface FsFile {
  text: string;
  size: number;
  mtimeMs: number;
  offset?: number;
  nextOffset?: number | null;
}

export interface FsBinaryChunk {
  data: string;
  mime: string;
  size: number;
  mtimeMs: number;
  offset: number;
  nextOffset: number | null;
}

export interface FsWritten {
  size: number;
  mtimeMs: number;
}

export interface FsSearchHit {
  file: string;
  kind: "file" | "dir";
  /** 1-based line number when `content` search matched inside the file. */
  line?: number;
  snippet?: string;
}

export interface FsSearchResult {
  hits: FsSearchHit[];
  truncated: boolean;
}

const KINDS: ReadonlySet<string> = new Set(["dir", "file", "other"]);
const finite = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const safeMime = (value: unknown): string =>
  typeof value === "string" && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(value) ? value.toLowerCase() : "application/octet-stream";

export function readFsListing(raw: unknown): FsListing {
  const record = isRecord(raw) ? raw : {};
  const rows = Array.isArray(record["entries"]) ? record["entries"] : [];
  const entries = rows.flatMap((row): FsEntry[] => {
    if (!isRecord(row) || typeof row["name"] !== "string" || row["name"] === "" || CONTROL.test(row["name"])) return [];
    const kind = typeof row["kind"] === "string" && KINDS.has(row["kind"]) ? (row["kind"] as FsEntryKind) : "other";
    return [{ name: row["name"], kind }];
  });
  const total = typeof record["total"] === "number" && Number.isInteger(record["total"]) && record["total"] >= 0 ? record["total"] : undefined;
  const nextRaw = record["nextOffset"];
  const nextOffset = nextRaw === null ? null : typeof nextRaw === "number" && Number.isInteger(nextRaw) && nextRaw >= 0 ? nextRaw : undefined;
  return {
    entries,
    truncated: record["truncated"] === true,
    ...(total !== undefined ? { total } : {}),
    ...(nextOffset !== undefined ? { nextOffset } : {}),
  };
}

export function readFsFile(raw: unknown): FsFile {
  const record = isRecord(raw) ? raw : {};
  const offset = typeof record["offset"] === "number" && Number.isInteger(record["offset"]) && record["offset"] >= 0 ? record["offset"] : undefined;
  const nextRaw = record["nextOffset"];
  const nextOffset = nextRaw === null ? null : typeof nextRaw === "number" && Number.isInteger(nextRaw) && nextRaw >= 0 ? nextRaw : undefined;
  return {
    text: typeof record["text"] === "string" ? record["text"] : "",
    size: finite(record["size"]),
    mtimeMs: finite(record["mtimeMs"]),
    ...(offset !== undefined ? { offset } : {}),
    ...(nextOffset !== undefined ? { nextOffset } : {}),
  };
}

export function readFsBinaryChunk(raw: unknown): FsBinaryChunk {
  const record = isRecord(raw) ? raw : {};
  const nextRaw = record["nextOffset"];
  const nextOffset = typeof nextRaw === "number" && Number.isInteger(nextRaw) && nextRaw >= 0 ? nextRaw : null;
  return {
    data: typeof record["data"] === "string" ? record["data"] : "",
    mime: safeMime(record["mime"]),
    size: finite(record["size"]),
    mtimeMs: finite(record["mtimeMs"]),
    offset: typeof record["offset"] === "number" && Number.isInteger(record["offset"]) && record["offset"] >= 0 ? record["offset"] : 0,
    nextOffset,
  };
}

export function readFsWritten(raw: unknown): FsWritten {
  const record = isRecord(raw) ? raw : {};
  return { size: finite(record["size"]), mtimeMs: finite(record["mtimeMs"]) };
}

export function readFsSearch(raw: unknown): FsSearchResult {
  const record = isRecord(raw) ? raw : {};
  const rows = Array.isArray(record["hits"]) ? record["hits"] : [];
  const hits = rows.flatMap((row): FsSearchHit[] => {
    if (!isRecord(row) || typeof row["file"] !== "string" || row["file"] === "" || CONTROL.test(row["file"])) return [];
    const kind = row["kind"] === "dir" ? "dir" : "file";
    const line = typeof row["line"] === "number" && Number.isInteger(row["line"]) && row["line"] > 0 ? row["line"] : undefined;
    const snippet = typeof row["snippet"] === "string" ? row["snippet"].replace(/[\x00-\x1F\x7F-\x9F]/g, " ").slice(0, 200) : undefined;
    return [{ file: row["file"], kind, ...(line ? { line } : {}), ...(snippet !== undefined ? { snippet } : {}) }];
  });
  return { hits, truncated: record["truncated"] === true };
}
