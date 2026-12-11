/*
 * File trong adapter (đợt 7, tab Files): duyệt, đọc và ghi file trong worktree mà Herdr TUI biết.
 *
 * Hàng rào giống Git (adapter/git.ts): mỗi lời gọi `fs.*` mang `path` của một hàng `worktree.list`;
 * adapter hỏi lại Herdr (nhớ 3 giây) và chỉ làm việc khi path đó có trong danh sách. Đường dẫn con
 * luôn tương đối; adapter giải symlink (realpath) rồi kiểm lại rằng đích vẫn nằm trong worktree và
 * không ở trong `.git` — một symlink trỏ ra `~/.ssh` bị từ chối dù nằm trong repo.
 *
 * Ví dụ ghi: `fs.write { path: "/home/u/app", file: "a.ts", text: "x\n", baseMtimeMs: 1764720000000 }`
 *   → a.ts có mtime khác (ai đó vừa sửa) → AdapterError("fs_conflict")
 *   → người dùng chọn ghi đè → gửi lại với `force: true` → { size: 2, mtimeMs: 1764720005000 }.
 *
 * Lỗi luôn là AdapterError có code:
 *   invalid_params · fs_forbidden (ngoài worktree / trong .git / host không cho đọc) · fs_unavailable
 *   (Herdr không liệt kê worktree) · fs_not_found · fs_not_file · fs_not_dir · fs_too_large ·
 *   fs_binary (không phải văn bản UTF-8) · fs_conflict · fs_exists · fs_failed.
 */
import { readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { FsParamError, MAX_FS_ENTRIES, MAX_FS_FILE_BYTES, parseFsCall, touchesGitDir, type FsCall, type FsEntry } from "../src/lib/protocol/fs.ts";
import { worktreeRows } from "./git.ts";
import { AdapterError } from "./types.ts";

const LIST_TTL_MS = 3_000;
/** mtime đọc qua JSON có thể lệch phần lẻ mili-giây trên một số hệ file. */
const MTIME_SLACK_MS = 1;

export interface FsOptions {
  /** `worktree.list` của Herdr TUI. */
  listWorktrees: () => Promise<unknown>;
  now?: () => number;
  log?: (line: string) => void;
}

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
    default: return new AdapterError("fs_failed", "The file operation failed");
  }
}

/** `target` nằm trong `root` (cả hai đã là realpath). path.relative tự xử lý hoa thường trên Windows. */
const isInside = (root: string, target: string): boolean => {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

/**
 * Đường dẫn thật trên đĩa cho `rel` trong worktree `root`, sau khi giải symlink.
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
    throw new AdapterError("fs_forbidden", "That path leaves the worktree");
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

async function list(root: string, dir: string) {
  const real = await locate(root, dir, true);
  const rows = (await readdir(real, { withFileTypes: true })).filter((entry) => entry.name !== ".git");
  const entries = await Promise.all(rows.slice(0, MAX_FS_ENTRIES).map(async (entry) => ({ name: entry.name, kind: await entryKind(real, entry) })));
  // Thư mục trước, rồi theo tên (không phân biệt hoa thường) — như mọi cây file quen thuộc.
  entries.sort((a, b) => (a.kind === "dir") === (b.kind === "dir") ? a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) : a.kind === "dir" ? -1 : 1);
  return { entries, truncated: rows.length > MAX_FS_ENTRIES };
}

async function read(root: string, file: string) {
  const real = await locate(root, file, true);
  const info = await stat(real);
  if (!info.isFile()) throw new AdapterError("fs_not_file", "That is not a file");
  if (info.size > MAX_FS_FILE_BYTES) throw new AdapterError("fs_too_large", "The file is over 1 MiB");
  const bytes = await readFile(real);
  if (bytes.includes(0)) throw new AdapterError("fs_binary", "The file is not text");
  let text: string;
  try {
    // ignoreBOM: giữ BOM trong văn bản để lúc ghi lại file vẫn y như cũ.
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new AdapterError("fs_binary", "The file is not UTF-8 text");
  }
  return { text, size: info.size, mtimeMs: info.mtimeMs };
}

async function write(root: string, call: Extract<FsCall, { method: "fs.write" }>) {
  const real = await locate(root, call.file, false);
  const existing = await stat(real).catch((error: unknown) => {
    if (errnoOf(error) === "ENOENT") return null;
    throw error;
  });
  if (existing && !existing.isFile()) throw new AdapterError("fs_not_file", "That is not a file");
  if (!call.force) {
    if (call.baseMtimeMs === null && existing) throw new AdapterError("fs_exists", "A file with that name already exists");
    if (call.baseMtimeMs !== null && (!existing || Math.abs(existing.mtimeMs - call.baseMtimeMs) > MTIME_SLACK_MS)) {
      throw new AdapterError("fs_conflict", "The file changed on the host since it was opened");
    }
  }
  // Ghi đè giữ quyền và chủ của file cũ (writeFile không tạo inode mới).
  await writeFile(real, call.text, "utf8");
  const info = await stat(real);
  return { size: info.size, mtimeMs: info.mtimeMs };
}

export function createFs({ listWorktrees, now = Date.now, log = () => {} }: FsOptions) {
  let cached: { at: number; paths: string[] } | null = null;
  async function worktrees(): Promise<string[]> {
    if (cached && now() - cached.at < LIST_TTL_MS) return cached.paths;
    let raw: unknown;
    try {
      raw = await listWorktrees();
    } catch {
      throw new AdapterError("fs_unavailable", "Herdr did not list its worktrees");
    }
    cached = { at: now(), paths: worktreeRows(raw).map((row) => row.path) };
    return cached.paths;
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
      const root = (await worktrees()).find((path) => relative(resolve(path), wanted) === "");
      if (!root) throw new AdapterError("fs_forbidden", "That folder is not a worktree Herdr knows");
      try {
        switch (call.method) {
          case "fs.list": return await list(root, call.dir);
          case "fs.read": return await read(root, call.file);
          case "fs.write": return await write(root, call);
        }
      } catch (error) {
        const mapped = mapFsError(error);
        if (mapped.code === "fs_failed") log(`fs ${method}: ${errnoOf(error) ?? "error"}`);
        throw mapped;
      }
    },
  };
}
