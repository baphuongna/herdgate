/*
 * File trong adapter (đợt 7, tab Files + nâng cấp Mức 2): duyệt, đọc và ghi file trong worktree
 * hoặc thư mục làm việc (`cwd` của workspace/pane) mà Herdr TUI liệt kê.
 *
 * Hàng rào bảo mật:
 * - Mọi lệnh `fs.*` vẫn bắt buộc scope `act` (protocol/hv.ts).
 * - Thiết bị gửi `path` nằm trong danh sách gốc mà Herdr biết (`worktree.list` hoặc `cwd` của
 *   workspace/pane trong `session.snapshot`, nhớ 3 giây). Không thể tự chọn đường dẫn ngoài.
 * - Đường dẫn con luôn tương đối; adapter giải symlink (`realpath`) rồi kiểm lại đích nằm trong
 *   gốc và không chạm `.git`.
 * - Mọi gói trả về (`fs.list`, `fs.read`, `fs.readBinary`, `fs.search`) tự cắt theo ngân sách
 *   `MAX_FS_REPLY_BYTES` (200 KiB) để KHÔNG BAO GIỜ vượt `MAX_FRAME_BYTES` (256 KiB).
 * - Ghi file lớn dùng `fs.writeChunk` (đệm theo `uploadId`, có trần RAM & TTL 60 giây) và giữ
 *   nguyên kiểm tra `baseMtimeMs` / `force` như `fs.write`.
 *
 * Lỗi luôn là AdapterError có code:
 *   invalid_params · fs_forbidden · fs_unavailable · fs_not_found · fs_not_file · fs_not_dir ·
 *   fs_too_large · fs_binary · fs_conflict · fs_exists · fs_not_empty · fs_failed.
 */
import { lstat, mkdir, open, readdir, readFile, realpath, rename as fsRename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import {
  FS_BINARY_CHUNK_RAW_BYTES,
  FS_TEXT_CHUNK_BYTES,
  FsParamError,
  MAX_FS_BINARY_BYTES,
  MAX_FS_ENTRIES,
  MAX_FS_FILE_BYTES,
  MAX_FS_REPLY_BYTES,
  parseFsCall,
  touchesGitDir,
  type FsCall,
  type FsEntry,
  type FsSearchHit,
} from "../src/lib/protocol/fs.ts";
import { worktreeRows } from "./git.ts";
import { AdapterError } from "./types.ts";

const LIST_TTL_MS = 3_000;
/** mtime đọc qua JSON có thể lệch phần lẻ mili-giây trên một số hệ file. */
const MTIME_SLACK_MS = 1;
const UPLOAD_TTL_MS = 60_000;
const MAX_ACTIVE_UPLOADS = 8;
const MAX_UPLOAD_POOL_BYTES = 16 * 1024 * 1024;
const CONTROL = /[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/;

export interface FsOptions {
  /** `worktree.list` của Herdr TUI. */
  listWorktrees: () => Promise<unknown>;
  /** `session.snapshot` của Herdr TUI — cho phép duyệt `cwd` của workspace/pane ngoài Git repo. */
  listSession?: () => Promise<unknown>;
  now?: () => number;
  log?: (line: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const errnoOf = (error: unknown): string | undefined => (error as { code?: unknown } | null)?.code as string | undefined;

/** Lỗi hệ file → AdapterError có code; không bao giờ để lộ đường dẫn tuyệt đối của host ra ngoài. */
function mapFsError(error: unknown): AdapterError {
  if (error instanceof AdapterError) return error;
  switch (errnoOf(error)) {
    case "ENOENT": return new AdapterError("fs_not_found", "That file or folder does not exist");
    case "EACCES":
    case "EPERM": return new AdapterError("fs_forbidden", "The host user cannot open that");
    case "EISDIR": return new AdapterError("fs_not_file", "That is a folder, not a file");
    case "ENOTDIR": return new AdapterError("fs_not_dir", "That is not a folder");
    case "EEXIST": return new AdapterError("fs_exists", "That file or folder already exists");
    case "ENOTEMPTY": return new AdapterError("fs_not_empty", "That folder is not empty");
    default: return new AdapterError("fs_failed", "The file operation failed");
  }
}

/** `target` nằm trong `root` (cả hai đã là realpath). path.relative tự xử lý hoa thường trên Windows. */
const isInside = (root: string, target: string): boolean => {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

/** Trích các đường dẫn `cwd` hợp lệ từ `session.snapshot` của Herdr. */
export function sessionCwdRows(raw: unknown): string[] {
  const snapshot = isRecord(raw) && isRecord(raw["snapshot"]) ? raw["snapshot"] : isRecord(raw) ? raw : null;
  if (!snapshot) return [];
  const out: string[] = [];
  const push = (value: unknown) => {
    if (typeof value === "string" && value.length > 0 && value.length <= 4096 && !CONTROL.test(value)) out.push(value);
  };
  if (Array.isArray(snapshot["panes"])) {
    for (const pane of snapshot["panes"]) if (isRecord(pane)) push(pane["cwd"]);
  }
  if (Array.isArray(snapshot["workspaces"])) {
    for (const ws of snapshot["workspaces"]) {
      if (!isRecord(ws)) continue;
      push(ws["cwd"]);
      push(ws["root"]);
      push(ws["path"]);
    }
  }
  return out;
}

/**
 * Đường dẫn thật trên đĩa cho `rel` trong gốc `root`, sau khi giải symlink.
 * `mustExist = false` (tạo file mới): file có thể chưa có, nhưng thư mục cha thì phải có.
 */
async function locate(root: string, rel: string, mustExist: boolean): Promise<string> {
  const realRoot = await realpath(root);
  const target = resolve(realRoot, rel);
  let real: string;
  try {
    real = await realpath(target);
  } catch (error) {
    if (mustExist || errnoOf(error) !== "ENOENT") throw error;
    real = join(await realpath(dirname(target)), basename(target));
  }
  if (!isInside(realRoot, real) || touchesGitDir(relative(realRoot, real))) {
    throw new AdapterError("fs_forbidden", "That path leaves the allowed folder");
  }
  return real;
}

async function entryKind(dir: string, entry: { name: string; isDirectory(): boolean; isFile(): boolean; isSymbolicLink(): boolean }): Promise<FsEntry["kind"]> {
  if (entry.isDirectory()) return "dir";
  if (entry.isFile()) return "file";
  if (!entry.isSymbolicLink()) return "other";
  try {
    const target = await stat(join(dir, entry.name));
    return target.isDirectory() ? "dir" : target.isFile() ? "file" : "other";
  } catch {
    return "other"; // symlink gãy
  }
}

async function list(root: string, dir: string, offset = 0) {
  const real = await locate(root, dir, true);
  const rows = (await readdir(real, { withFileTypes: true })).filter((entry) => entry.name !== ".git");
  const all = await Promise.all(rows.map(async (entry) => ({ name: entry.name, kind: await entryKind(real, entry) })));
  // Thư mục trước, rồi theo tên (không phân biệt hoa thường) — như mọi cây file quen thuộc.
  all.sort((a, b) => (a.kind === "dir") === (b.kind === "dir") ? a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) : a.kind === "dir" ? -1 : 1);

  const start = Math.min(offset, all.length);
  const entries: FsEntry[] = [];
  let replyBytes = 96; // headroom cho vỏ JSON `{entries:[],truncated,total,nextOffset}`
  const limit = Math.min(all.length, start + MAX_FS_ENTRIES);
  let idx = start;
  for (; idx < limit; idx += 1) {
    const item = all[idx]!;
    const itemBytes = Buffer.byteLength(JSON.stringify(item), "utf8") + 1;
    if (entries.length > 0 && replyBytes + itemBytes > MAX_FS_REPLY_BYTES) break;
    entries.push(item);
    replyBytes += itemBytes;
  }
  const hasMore = idx < all.length;
  return {
    entries,
    truncated: hasMore,
    total: all.length,
    nextOffset: hasMore ? idx : null,
  };
}

/** Cắt lát UTF-8 theo byte `[start, end)` không xé giữa ký tự nhiều byte và giữ JSON reply ≤ MAX_FS_REPLY_BYTES. */
function sliceUtf8Chunk(bytes: Buffer, start: number, requestedMax: number): { text: string; end: number } {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  if (start >= bytes.length) return { text: "", end: bytes.length };
  let budget = Math.min(requestedMax, bytes.length - start);
  while (true) {
    let end = Math.min(bytes.length, start + budget);
    while (end > start && end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end -= 1;
    if (end === start) {
      end = start + 1;
      while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end += 1;
    }
    const text = decoder.decode(bytes.subarray(start, end));
    const jsonBytes = Buffer.byteLength(JSON.stringify(text), "utf8");
    if (jsonBytes <= MAX_FS_REPLY_BYTES - 256 || end - start <= 1024) {
      return { text, end };
    }
    budget = Math.max(1024, Math.floor((end - start) / 2));
  }
}

async function read(root: string, file: string, offset = 0, maxBytes = FS_TEXT_CHUNK_BYTES) {
  const real = await locate(root, file, true);
  const info = await stat(real);
  if (!info.isFile()) throw new AdapterError("fs_not_file", "That is not a file");
  if (info.size > MAX_FS_FILE_BYTES) throw new AdapterError("fs_too_large", "The file is over 4 MiB");
  const bytes = await readFile(real);
  if (bytes.includes(0)) throw new AdapterError("fs_binary", "The file is not text");
  if (offset > bytes.length) throw new AdapterError("invalid_params", "offset is past end of file");
  if (offset > 0 && offset < bytes.length && (bytes[offset]! & 0xc0) === 0x80) {
    throw new AdapterError("invalid_params", "offset is not on a UTF-8 boundary");
  }
  // Kiểm UTF-8 toàn file ngay lần đọc đầu để báo lỗi sớm nếu không phải UTF-8.
  if (offset === 0) {
    try {
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw new AdapterError("fs_binary", "The file is not UTF-8 text");
    }
  }
  const { text, end } = sliceUtf8Chunk(bytes, offset, Math.min(maxBytes, FS_TEXT_CHUNK_BYTES));
  return {
    text,
    size: info.size,
    mtimeMs: info.mtimeMs,
    offset,
    nextOffset: end < bytes.length ? end : null,
  };
}

/** Nhận diện MIME an toàn từ magic bytes (và đuôi .svg cho SVG text). */
function detectMime(file: string, head: Buffer): string {
  if (head.length >= 8 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a) {
    return "image/png";
  }
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head.length >= 6 && (head.subarray(0, 6).toString("ascii") === "GIF87a" || head.subarray(0, 6).toString("ascii") === "GIF89a")) return "image/gif";
  if (head.length >= 12 && head.subarray(0, 4).toString("ascii") === "RIFF" && head.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (head.length >= 2 && head[0] === 0x42 && head[1] === 0x4d) return "image/bmp";
  if (head.length >= 4 && head[0] === 0x00 && head[1] === 0x00 && head[2] === 0x01 && head[3] === 0x00) return "image/x-icon";
  if (head.length >= 5 && head.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (extname(file).toLowerCase() === ".svg") {
    const snippet = head.subarray(0, 256).toString("utf8").trimStart();
    if (snippet.startsWith("<svg") || snippet.startsWith("<?xml")) return "image/svg+xml";
  }
  return "application/octet-stream";
}

async function readBinary(root: string, file: string, offset = 0, maxBytes = FS_BINARY_CHUNK_RAW_BYTES) {
  const real = await locate(root, file, true);
  const info = await stat(real);
  if (!info.isFile()) throw new AdapterError("fs_not_file", "That is not a file");
  if (info.size > MAX_FS_BINARY_BYTES) throw new AdapterError("fs_too_large", "The file is over 8 MiB");
  if (offset > info.size) throw new AdapterError("invalid_params", "offset is past end of file");

  const chunkSize = Math.min(maxBytes, FS_BINARY_CHUNK_RAW_BYTES, Math.max(0, info.size - offset));
  const fh = await open(real, "r");
  try {
    const headBuf = Buffer.alloc(Math.min(256, info.size));
    if (headBuf.length > 0) await fh.read(headBuf, 0, headBuf.length, 0);
    const mime = detectMime(file, headBuf);
    const buf = Buffer.alloc(chunkSize);
    const { bytesRead } = chunkSize > 0 ? await fh.read(buf, 0, chunkSize, offset) : { bytesRead: 0 };
    const end = offset + bytesRead;
    return {
      data: buf.subarray(0, bytesRead).toString("base64"),
      mime,
      size: info.size,
      mtimeMs: info.mtimeMs,
      offset,
      nextOffset: end < info.size ? end : null,
    };
  } finally {
    await fh.close();
  }
}

async function writeTextAt(root: string, file: string, text: string, baseMtimeMs: number | null, force: boolean) {
  const real = await locate(root, file, false);
  const existing = await stat(real).catch((error: unknown) => {
    if (errnoOf(error) === "ENOENT") return null;
    throw error;
  });
  if (existing && !existing.isFile()) throw new AdapterError("fs_not_file", "That is not a file");
  if (!force) {
    if (baseMtimeMs === null && existing) throw new AdapterError("fs_exists", "A file with that name already exists");
    if (baseMtimeMs !== null && (!existing || Math.abs(existing.mtimeMs - baseMtimeMs) > MTIME_SLACK_MS)) {
      throw new AdapterError("fs_conflict", "The file changed on the host since it was opened");
    }
  }
  // Ghi đè giữ quyền và chủ của file cũ (writeFile không tạo inode mới).
  await writeFile(real, text, "utf8");
  const info = await stat(real);
  return { size: info.size, mtimeMs: info.mtimeMs };
}

const SKIP_SEARCH_DIRS = new Set([".git", "node_modules", ".next", "dist", "build", "target", ".turbo"]);
const MAX_SEARCH_VISITED = 4_000;
const MAX_SEARCH_CONTENT_BYTES = 1024 * 1024;
const MAX_HITS_PER_FILE = 5;

/** Walk up until an existing parent is found, verify it stays inside realRoot (and not inside .git). */
async function locateAllowNestedNew(root: string, rel: string): Promise<string> {
  const realRoot = await realpath(root);
  const candidate = resolve(realRoot, rel);
  let probe = candidate;
  const tail: string[] = [];
  while (true) {
    try {
      const existing = await realpath(probe);
      const finalPath = tail.length === 0 ? existing : join(existing, ...tail.reverse());
      if (!isInside(realRoot, finalPath) || touchesGitDir(relative(realRoot, finalPath))) {
        throw new AdapterError("fs_forbidden", "That path leaves the allowed folder");
      }
      return finalPath;
    } catch (error) {
      if (errnoOf(error) !== "ENOENT") throw error;
      const parent = dirname(probe);
      if (parent === probe) throw new AdapterError("fs_forbidden", "That path leaves the allowed folder");
      tail.push(basename(probe));
      probe = parent;
    }
  }
}

async function mkdirAt(root: string, dir: string) {
  const real = await locateAllowNestedNew(root, dir);
  const existing = await lstat(real).catch((error: unknown) => {
    if (errnoOf(error) === "ENOENT") return null;
    throw error;
  });
  if (existing) throw new AdapterError("fs_exists", "A file or folder with that name already exists");
  await mkdir(real, { recursive: true });
  return { ok: true as const };
}

async function renameAt(root: string, from: string, to: string) {
  const realFrom = await locate(root, from, true);
  const realTo = await locateAllowNestedNew(root, to);
  if (realFrom === await realpath(root)) throw new AdapterError("fs_forbidden", "Cannot rename the folder root");
  const existing = await lstat(realTo).catch((error: unknown) => {
    if (errnoOf(error) === "ENOENT") return null;
    throw error;
  });
  if (existing) throw new AdapterError("fs_exists", "A file or folder with that name already exists");
  await mkdir(dirname(realTo), { recursive: true });
  await fsRename(realFrom, realTo);
  return { ok: true as const };
}

async function deleteAt(root: string, target: string, recursive: boolean) {
  const realRoot = await realpath(root);
  const rawTarget = resolve(realRoot, target);
  // Check lstat first so deleting a symlink removes the link (inside root) rather than following it out.
  const parentReal = await realpath(dirname(rawTarget));
  const safePath = join(parentReal, basename(rawTarget));
  if (!isInside(realRoot, safePath) || safePath === realRoot || touchesGitDir(relative(realRoot, safePath))) {
    throw new AdapterError("fs_forbidden", "That path leaves the allowed folder");
  }
  const info = await lstat(safePath);
  if (info.isDirectory() && !recursive) {
    const inside = await readdir(safePath);
    if (inside.length > 0) throw new AdapterError("fs_not_empty", "That folder is not empty");
  }
  await rm(safePath, { recursive, force: false });
  return { ok: true as const };
}

async function searchAt(root: string, query: string, content: boolean, limit: number) {
  const realRoot = await realpath(root);
  const needle = query.toLowerCase();
  const hits: FsSearchHit[] = [];
  let replyBytes = 64;
  let visited = 0;
  let truncated = false;
  const queue: string[] = [""];

  const pushHit = (hit: FsSearchHit): boolean => {
    if (hits.length >= limit) { truncated = true; return false; }
    const bytes = Buffer.byteLength(JSON.stringify(hit), "utf8") + 1;
    if (hits.length > 0 && replyBytes + bytes > MAX_FS_REPLY_BYTES) { truncated = true; return false; }
    hits.push(hit);
    replyBytes += bytes;
    return true;
  };

  while (queue.length > 0 && !truncated) {
    const relDir = queue.shift()!;
    const absDir = relDir === "" ? realRoot : join(realRoot, relDir);
    let entries;
    try {
      entries = await readdir(absDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (hits.length >= limit) { truncated = true; break; }
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory() && SKIP_SEARCH_DIRS.has(entry.name)) continue;
      if (++visited > MAX_SEARCH_VISITED) { truncated = true; break; }
      const rel = relDir === "" ? entry.name : `${relDir}/${entry.name}`;
      if (touchesGitDir(rel)) continue;
      if (entry.isDirectory()) {
        if (!content && rel.toLowerCase().includes(needle)) {
          if (!pushHit({ file: rel, kind: "dir" })) break;
        }
        queue.push(rel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!content) {
        if (rel.toLowerCase().includes(needle) && !pushHit({ file: rel, kind: "file" })) break;
        continue;
      }
      const absFile = join(realRoot, rel);
      try {
        const info = await stat(absFile);
        if (info.size > MAX_SEARCH_CONTENT_BYTES) continue;
        const bytes = await readFile(absFile);
        if (bytes.includes(0)) continue;
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        const lines = text.split(/\r?\n/);
        let perFile = 0;
        for (let i = 0; i < lines.length; i++) {
          if (lines[i]!.toLowerCase().includes(needle)) {
            if (!pushHit({ file: rel, kind: "file", line: i + 1, snippet: lines[i]!.trim().slice(0, 180) })) break;
            if (++perFile >= MAX_HITS_PER_FILE) break;
          }
        }
      } catch {
        continue;
      }
    }
  }
  return { hits, truncated };
}

interface PendingUpload {
  root: string;
  file: string;
  chunks: string[];
  bytes: number;
  updatedAt: number;
}

export function createFs({ listWorktrees, listSession, now = Date.now, log = () => {} }: FsOptions) {
  let cached: { at: number; paths: string[] } | null = null;
  const uploads = new Map<string, PendingUpload>();

  const gcUploads = () => {
    const cutoff = now() - UPLOAD_TTL_MS;
    for (const [id, entry] of uploads) {
      if (entry.updatedAt < cutoff) uploads.delete(id);
    }
  };

  async function allowedRoots(): Promise<string[]> {
    if (cached && now() - cached.at < LIST_TTL_MS) return cached.paths;
    const found = new Set<string>();
    let ok = false;
    try {
      const raw = await listWorktrees();
      for (const row of worktreeRows(raw)) found.add(row.path);
      ok = true;
    } catch {
      // Nếu host chỉ có session.snapshot (thư mục không phải Git repo), thử nguồn đó trước khi báo lỗi.
    }
    if (listSession) {
      try {
        const raw = await listSession();
        for (const cwd of sessionCwdRows(raw)) found.add(cwd);
        ok = true;
      } catch {
        // Không bắt buộc khi worktree.list đã thành công.
      }
    }
    if (!ok) throw new AdapterError("fs_unavailable", "Herdr did not list its worktrees");
    cached = { at: now(), paths: [...found] };
    return cached.paths;
  }

  async function writeChunk(root: string, call: Extract<FsCall, { method: "fs.writeChunk" }>) {
    gcUploads();
    const chunkBytes = Buffer.byteLength(call.chunk, "utf8");
    const key = `${root}\0${call.uploadId}`;
    let entry = uploads.get(key);
    if (call.index === 0) {
      // Kiểm đích hợp lệ ngay từ mảnh đầu để không tích RAM cho path trái phép.
      await locate(root, call.file, false);
      if (!entry && uploads.size >= MAX_ACTIVE_UPLOADS) {
        throw new AdapterError("fs_failed", "Too many concurrent file uploads");
      }
      entry = { root, file: call.file, chunks: [], bytes: 0, updatedAt: now() };
      uploads.set(key, entry);
    } else if (!entry || entry.file !== call.file || entry.chunks.length !== call.index) {
      uploads.delete(key);
      throw new AdapterError("invalid_params", "Unexpected write chunk order");
    }

    const poolBytes = [...uploads.values()].reduce((sum, item) => sum + item.bytes, 0);
    if (entry.bytes + chunkBytes > MAX_FS_FILE_BYTES) {
      uploads.delete(key);
      throw new AdapterError("fs_too_large", "The file is over 4 MiB");
    }
    if (poolBytes + chunkBytes > MAX_UPLOAD_POOL_BYTES) {
      uploads.delete(key);
      throw new AdapterError("fs_failed", "Upload buffer limit reached");
    }
    entry.chunks.push(call.chunk);
    entry.bytes += chunkBytes;
    entry.updatedAt = now();

    if (!call.done) {
      return { ok: true as const, received: entry.bytes };
    }
    uploads.delete(key);
    return await writeTextAt(root, call.file, entry.chunks.join(""), call.baseMtimeMs, call.force);
  }

  return {
    /** Gọi một lệnh `fs.*`. Ném AdapterError có code (xem đầu file). */
    async call(method: string, params: unknown): Promise<unknown> {
      let call: FsCall;
      try {
        call = parseFsCall(method, params);
      } catch (error) {
        if (error instanceof FsParamError) throw new AdapterError(error.code, error.message);
        throw error;
      }
      const wanted = resolve(call.path);
      const root = (await allowedRoots()).find((path) => relative(resolve(path), wanted) === "");
      if (!root) throw new AdapterError("fs_forbidden", "That folder is not a folder Herdr knows");
      try {
        switch (call.method) {
          case "fs.list": return await list(root, call.dir, call.offset);
          case "fs.read": return await read(root, call.file, call.offset, call.maxBytes);
          case "fs.readBinary": return await readBinary(root, call.file, call.offset, call.maxBytes);
          case "fs.write": return await writeTextAt(root, call.file, call.text, call.baseMtimeMs, call.force);
          case "fs.writeChunk": return await writeChunk(root, call);
          case "fs.mkdir": return await mkdirAt(root, call.dir);
          case "fs.rename": return await renameAt(root, call.from, call.to);
          case "fs.delete": return await deleteAt(root, call.target, call.recursive);
          case "fs.search": return await searchAt(root, call.query, call.content, call.limit);
        }
      } catch (error) {
        const mapped = mapFsError(error);
        if (mapped.code === "fs_failed") log(`fs ${method}: ${errnoOf(error) ?? "error"}`);
        throw mapped;
      }
    },
  };
}
