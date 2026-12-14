/*
 * Tab Files — phần nối với backend: mỗi lời gọi `fs.*` (adapter đọc/ghi trên host, xem adapter/fs.ts)
 * và các bộ truyền phân mảnh (chunked read/write/binary/list) để không bao giờ vượt trần frame 256 KiB.
 *
 * Ví dụ: mở file 600 KiB → `readFileText` lặp `fs.read` theo `nextOffset` (mỗi mảnh ~96 KiB)
 *   → ghép thành văn bản đủ; bấm Lưu → `writeFileText` tự chuyển sang `fs.writeChunk` nếu vượt
 *   `MAX_FS_WRITE_INLINE_BYTES`, giữ kiểm tra mtime `fs_conflict` và không bao giờ đóng socket 1009.
 */
import { useEffect, useRef, useState } from "react";
import { type HostSession, useHost } from "@/lib/client/hosts";
import { jsonStringBytes, knownFsError, splitTextForWire } from "@/lib/client/files";
import {
  FS_BINARY_CHUNK_RAW_BYTES,
  MAX_FS_BINARY_BYTES,
  MAX_FS_FILE_BYTES,
  MAX_FS_WRITE_INLINE_BYTES,
  readFsBinaryChunk,
  readFsFile,
  readFsListing,
  readFsWritten,
  type FsEntry,
  type FsFile,
  type FsListing,
  type FsMethod,
  type FsWritten,
} from "@/lib/protocol/fs";
import type { Translator } from "@/lib/i18n";
import { failureOf, type GitFailure } from "@/ui/git/useGit";

export type FsFailure = GitFailure;
export { failureOf };

export type Listing = { phase: "loading" } | { phase: "ready"; data: FsListing } | { phase: "error"; failure: FsFailure };

/** Một lời gọi `fs.*` thô trong thư mục gốc `root` (thiết bị tự đọc lại kết quả bằng `readFs*`). */
export async function fsCall(session: HostSession, method: FsMethod, root: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return session.rpc("tui", method, { ...params, path: root });
}

/** Chữ cho người đọc từ một lỗi file: câu riêng cho mã đã biết, lời adapter cho phần còn lại. */
export function fsFailureText(t: Translator["t"], failure: FsFailure): string {
  const known = knownFsError(failure.code);
  return known ? t(`files.error.${known}`) : failure.message || t("files.error.generic");
}

const MAX_LIST_PAGES = 6;

/** Đọc một thư mục, tự nối các trang `nextOffset` (khi thư mục có tên dài) để không vỡ frame 256 KiB. */
export async function listDirectory(session: HostSession, root: string, dir: string): Promise<FsListing> {
  const first = readFsListing(await fsCall(session, "fs.list", root, { dir }));
  if (!first.truncated || typeof first.nextOffset !== "number") return first;

  const entries: FsEntry[] = [...first.entries];
  let nextOffset: number | null | undefined = first.nextOffset;
  let total = first.total;
  let truncated: boolean = first.truncated;

  for (let page = 1; page < MAX_LIST_PAGES && typeof nextOffset === "number"; page += 1) {
    const more = readFsListing(await fsCall(session, "fs.list", root, { dir, offset: nextOffset }));
    entries.push(...more.entries);
    total = more.total ?? total;
    truncated = more.truncated;
    nextOffset = more.nextOffset;
    if (!more.truncated || typeof more.nextOffset !== "number") break;
  }
  return { entries, truncated, ...(total !== undefined ? { total } : {}), ...(nextOffset !== undefined ? { nextOffset } : {}) };
}

/** Đọc trọn file văn bản (tự ghép nhiều mảnh `fs.read` nếu vượt 1 frame; tương thích adapter cũ). */
export async function readFileText(session: HostSession, root: string, file: string, attempt = 0): Promise<FsFile> {
  const first = readFsFile(await fsCall(session, "fs.read", root, { file }));
  if (typeof first.nextOffset !== "number") return first;

  const parts: string[] = [first.text];
  let offset: number | null | undefined = first.nextOffset;
  let mtimeMs = first.mtimeMs;
  let size = first.size;

  for (let guard = 0; guard < 128 && typeof offset === "number"; guard += 1) {
    const chunk = readFsFile(await fsCall(session, "fs.read", root, { file, offset }));
    if (Math.abs(chunk.mtimeMs - mtimeMs) > 1) {
      // File đổi giữa chừng: đọc lại từ đầu một lần để tránh ghép 2 phiên bản.
      if (attempt < 1) return readFileText(session, root, file, attempt + 1);
    }
    parts.push(chunk.text);
    mtimeMs = chunk.mtimeMs;
    size = chunk.size;
    offset = chunk.nextOffset;
  }
  return { text: parts.join(""), size, mtimeMs, offset: 0, nextOffset: null };
}

const makeUploadId = (): string => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Trần an toàn khi lùi về `fs.write` trên adapter cũ (dưới trần frame 256 KiB, không bao giờ sập socket 1009). */
export const OLD_ADAPTER_MAX_WIRE_BYTES = 240 * 1024;

const isUnknownMethodError = (failure: unknown): boolean => failureOf(failure).code === "unknown_method";

function makeCodedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

/** Ghi file văn bản: tự chọn `fs.write` cho file nhỏ hoặc `fs.writeChunk` cho file lớn để không sập socket 1009. */
export async function writeFileText(
  session: HostSession,
  root: string,
  file: string,
  text: string,
  baseMtimeMs: number | null,
  force: boolean,
): Promise<FsWritten> {
  const utf8Bytes = new TextEncoder().encode(text).byteLength;
  if (utf8Bytes > MAX_FS_FILE_BYTES) {
    throw makeCodedError("fs_too_large", "The file is over 4 MiB");
  }
  const wireBytes = jsonStringBytes(text);
  if (wireBytes <= MAX_FS_WRITE_INLINE_BYTES) {
    return readFsWritten(await fsCall(session, "fs.write", root, { file, text, baseMtimeMs, force }));
  }

  const chunks = splitTextForWire(text, 160 * 1024);
  const uploadId = makeUploadId();
  let lastRaw: unknown;
  for (let index = 0; index < chunks.length; index += 1) {
    const done = index === chunks.length - 1;
    try {
      lastRaw = await fsCall(session, "fs.writeChunk", root, {
        file,
        uploadId,
        index,
        chunk: chunks[index]!,
        done,
        ...(done ? { baseMtimeMs, force } : {}),
      });
    } catch (error) {
      if (index === 0 && isUnknownMethodError(error)) {
        // Adapter bản cũ chưa có `fs.writeChunk`: lùi về `fs.write` nếu lọt dưới 240 KiB, còn vượt trần thì chặn trước khi gửi để không bao giờ sập WebSocket 1009.
        if (wireBytes <= OLD_ADAPTER_MAX_WIRE_BYTES) {
          return readFsWritten(await fsCall(session, "fs.write", root, { file, text, baseMtimeMs, force }));
        }
        throw makeCodedError("fs_old_adapter", "Remote host runs an older adapter and cannot receive writes over 240 KiB");
      }
      throw error;
    }
  }
  return readFsWritten(lastRaw);
}

export interface BinaryFileData {
  readonly base64: string;
  readonly mime: string;
  readonly size: number;
  readonly mtimeMs: number;
  readonly truncated: boolean;
}

/** Đọc file nhị phân / ảnh theo mảnh 96 KiB (128 KiB base64) qua `fs.readBinary`. */
export async function readFileBinary(
  session: HostSession,
  root: string,
  file: string,
  maxBytes = MAX_FS_BINARY_BYTES,
): Promise<BinaryFileData> {
  const parts: string[] = [];
  let offset: number | null = 0;
  let mime = "application/octet-stream";
  let size = 0;
  let mtimeMs = 0;
  let truncated = false;

  for (let guard = 0; guard < 128 && offset !== null; guard += 1) {
    const remaining = maxBytes - offset;
    if (remaining <= 0) {
      truncated = offset < size;
      break;
    }
    const want = Math.min(FS_BINARY_CHUNK_RAW_BYTES, remaining);
    let rawChunk: unknown;
    try {
      rawChunk = await fsCall(session, "fs.readBinary", root, offset === 0 && want === FS_BINARY_CHUNK_RAW_BYTES ? { file } : { file, offset, maxBytes: want });
    } catch (error) {
      if (offset === 0 && isUnknownMethodError(error)) {
        throw makeCodedError("fs_old_adapter", "Remote host runs an older adapter without binary file preview");
      }
      throw error;
    }
    const chunk = readFsBinaryChunk(rawChunk);
    parts.push(chunk.data);
    mime = chunk.mime;
    size = chunk.size;
    mtimeMs = chunk.mtimeMs;
    if (chunk.nextOffset === null) {
      offset = null;
      break;
    }
    if (chunk.nextOffset >= maxBytes) {
      truncated = chunk.nextOffset < size;
      break;
    }
    offset = chunk.nextOffset;
  }

  return { base64: parts.join(""), mime, size, mtimeMs, truncated };
}

/** Danh sách của gốc ("") và mọi thư mục `dirs` đang mở; đọc lại hết khi `version` đổi. */
export function useListings(root: string, dirs: readonly string[], version: number): Readonly<Record<string, Listing>> {
  const session = useHost();
  const [listings, setListings] = useState<Record<string, Listing>>({});
  // Thư mục → lượt `version` đã hỏi, để mỗi thư mục chỉ được hỏi một lần mỗi lượt.
  const asked = useRef(new Map<string, number>());
  const prevRoot = useRef(root);
  if (prevRoot.current !== root) {
    prevRoot.current = root;
    asked.current = new Map();
  }
  const dirsKey = ["", ...dirs].join("\n");
  useEffect(() => {
    let cancelled = false;
    for (const dir of new Set(dirsKey.split("\n"))) {
      if (asked.current.get(dir) === version) continue;
      asked.current.set(dir, version);
      setListings((current) => (current[dir] ? current : { ...current, [dir]: { phase: "loading" } }));
      void listDirectory(session, root, dir).then(
        (data) => {
          if (!cancelled) setListings((current) => ({ ...current, [dir]: { phase: "ready", data } }));
        },
        (error: unknown) => {
          if (!cancelled) setListings((current) => ({ ...current, [dir]: { phase: "error", failure: failureOf(error) } }));
        },
      );
    }
    return () => { cancelled = true; };
  }, [session, root, dirsKey, version]);
  return listings;
}
