/*
 * Tab Files (đợt 7) — phần thuần phía thiết bị: dòng xuống, đường dẫn trong cây, trạng thái lưu, lỗi.
 *
 * Textarea luôn đổi `\r\n` thành `\n`. Vì vậy editor giữ văn bản dạng `\n` và nhớ kiểu dòng xuống
 * của file trên đĩa; lúc lưu thì đổi lại, để một file Windows không bị đổi toàn bộ chỉ vì mở/lưu.
 *
 * Ví dụ:
 *   const opened = openedFile("a\r\nb\r\n", 1764720000000)  → { text: "a\nb\n", eol: "\r\n", … }
 *   diskText({ ...opened, text: "a\nc\n" })                   → "a\r\nc\r\n"
 *   isDirty(opened, "a\nb\n")                                  → false
 */
import { folderKey, repoForCwd, type RepoRef } from "./git.ts";
import { MAX_FS_WRITE_INLINE_BYTES } from "../protocol/fs.ts";

export type Eol = "\n" | "\r\n";

export interface OpenedFile {
  /** Văn bản đã đổi về `\n` (như textarea giữ). */
  text: string;
  /** Kiểu dòng xuống trên đĩa. */
  eol: Eol;
  /** mtime lúc đọc / lần lưu gần nhất — gửi kèm khi lưu để phát hiện người khác vừa sửa. */
  mtimeMs: number;
}

/** File có `\r\n` thì coi cả file là CRLF (đa số file Windows), không thì LF. */
export const detectEol = (text: string): Eol => (text.includes("\r\n") ? "\r\n" : "\n");

export function openedFile(diskText: string, mtimeMs: number): OpenedFile {
  return { text: diskText.replace(/\r\n/g, "\n"), eol: detectEol(diskText), mtimeMs };
}

/** Văn bản để ghi lên đĩa từ nội dung editor. */
export function diskText(file: Pick<OpenedFile, "eol">, editorText: string): string {
  const flat = editorText.replace(/\r\n/g, "\n");
  return file.eol === "\r\n" ? flat.replace(/\n/g, "\r\n") : flat;
}

export const isDirty = (file: OpenedFile | null, editorText: string): boolean => file !== null && file.text !== editorText;

/** Số dòng để vẽ cột số dòng (văn bản rỗng vẫn có dòng 1). */
export const lineCount = (text: string): number => text.split("\n").length;

/** Nối đường dẫn tương đối trong worktree; gốc là "". */
export const joinPath = (dir: string, name: string): string => (dir === "" ? name : `${dir}/${name}`);

/** Thư mục cha của một đường dẫn tương đối ("" là gốc). */
export const parentOf = (rel: string): string => {
  const cut = rel.lastIndexOf("/");
  return cut < 0 ? "" : rel.slice(0, cut);
};

/** "src/a/b" → ["src", "src/a", "src/a/b"]: các thư mục cần mở để thấy nó trong cây. */
export function ancestorsOf(rel: string): string[] {
  if (rel === "") return [];
  const parts = rel.split("/");
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}

/**
 * Thư mục của pane, tương đối với gốc worktree ("" là chính gốc; null nếu không nằm trong).
 * Giữ nguyên hoa thường của `cwd` — đó là tên thật trên đĩa.
 */
export function dirInWorktree(root: string, cwd: string): string | null {
  const rootKey = folderKey(root);
  const cwdKey = folderKey(cwd);
  if (rootKey === "" || cwdKey === "") return null;
  if (cwdKey === rootKey) return "";
  if (!cwdKey.startsWith(`${rootKey}/`)) return null;
  const slashed = cwd.trim().replaceAll("\\", "/").replace(/\/+$/, "");
  return slashed.slice(rootKey.length + 1);
}

/** Tên file mới hợp lệ trong một thư mục: một đoạn, không rỗng, không `.`/`..`, không `/` `\`. */
export function newFileProblem(name: string, taken: readonly string[]): "empty" | "invalid" | "exists" | null {
  const trimmed = name.trim();
  if (trimmed === "") return "empty";
  if (/[\\/\x00-\x1F]/.test(trimmed) || trimmed === "." || trimmed === ".." || trimmed.toLowerCase() === ".git") return "invalid";
  return taken.some((entry) => entry.toLowerCase() === trimmed.toLowerCase()) ? "exists" : null;
}

/** Lỗi nào có câu riêng trong i18n (`files.error.<code>`); lỗi khác dùng lời của adapter. */
const KNOWN_ERRORS = [
  "fs_forbidden", "fs_not_found", "fs_not_file", "fs_too_large", "fs_old_adapter", "fs_binary", "fs_conflict", "fs_exists", "fs_not_empty", "fs_unavailable", "forbidden", "scope",
] as const;
export type KnownFsError = (typeof KNOWN_ERRORS)[number];
export const knownFsError = (code: string | undefined): KnownFsError | null =>
  (KNOWN_ERRORS as readonly string[]).includes(code ?? "") ? (code as KnownFsError) : null;

/** Thụt lề mà phím Tab chèn: file đã dùng tab thì tab, không thì hai dấu cách. */
export const indentUnit = (text: string): string => (/^\t/m.test(text) ? "\t" : "  ");

/** Resolved root folder for Files: prefers the Git worktree holding `cwd`, else `cwd` itself. */
export interface FilesRootTarget {
  readonly root: string;
  readonly isRepo: boolean;
  readonly initialDir: string;
}

export function filesRootForCwd(repos: readonly RepoRef[], cwd: string): FilesRootTarget | null {
  const repo = repoForCwd(repos, cwd);
  if (repo !== null) {
    return { root: repo, isRepo: true, initialDir: dirInWorktree(repo, cwd) ?? "" };
  }
  const trimmed = cwd.trim();
  if (trimmed === "") return null;
  return { root: trimmed, isRepo: false, initialDir: "" };
}

/** Lowercase extension without the leading dot ("src/a.TSX" → "tsx", "Makefile" → ""). */
export function fileExtension(rel: string): string {
  const name = rel.slice(rel.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "svg"]);
const MD_EXTS = new Set(["md", "mdx", "markdown"]);

export const isImageFile = (rel: string): boolean => IMAGE_EXTS.has(fileExtension(rel));
export const isSvgFile = (rel: string): boolean => fileExtension(rel) === "svg";
export const isMarkdownFile = (rel: string): boolean => MD_EXTS.has(fileExtension(rel));

/** Human-readable byte size ("512 B", "14.2 KB", "1.8 MB"). */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const encoder = new TextEncoder();

/** UTF-8 byte length of a JSON-stringified text string (matches what travels inside a JSON RPC frame). */
export const jsonStringBytes = (text: string): number => encoder.encode(JSON.stringify(text)).byteLength;

/**
 * Splits `text` into UTF-16-safe slices whose JSON-encoded UTF-8 byte size is ≤ `maxJsonBytes`.
 * Never splits a surrogate pair so every chunk is valid UTF-8 on the wire.
 */
export function splitTextForWire(text: string, maxJsonBytes = MAX_FS_WRITE_INLINE_BYTES): string[] {
  if (text.length === 0) return [""];
  if (jsonStringBytes(text) <= maxJsonBytes) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    // Start with a generous guess in code units, then binary-shrink if JSON escaping expands it.
    let end = Math.min(text.length, start + Math.max(1024, Math.floor(maxJsonBytes / 2)));
    // Keep surrogate pairs intact.
    if (end < text.length && text.charCodeAt(end - 1) >= 0xd800 && text.charCodeAt(end - 1) <= 0xdbff) {
      end -= 1;
    }
    while (end > start + 1 && jsonStringBytes(text.slice(start, end)) > maxJsonBytes) {
      end = start + Math.max(1, Math.floor((end - start) / 2));
      if (end < text.length && text.charCodeAt(end - 1) >= 0xd800 && text.charCodeAt(end - 1) <= 0xdbff) {
        end -= 1;
      }
    }
    if (end <= start) end = Math.min(text.length, start + 1);
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

/** Formats up to `maxBytes` of a binary buffer as an offset + 16-byte hex + ASCII dump. */
export function hexDump(bytes: Uint8Array, maxBytes = 4096): string {
  const len = Math.min(bytes.length, maxBytes);
  const lines: string[] = [];
  for (let off = 0; off < len; off += 16) {
    const hex: string[] = [];
    let ascii = "";
    for (let i = 0; i < 16; i += 1) {
      if (off + i < len) {
        const b = bytes[off + i]!;
        hex.push(b.toString(16).padStart(2, "0"));
        ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : ".";
      } else {
        hex.push("  ");
      }
    }
    lines.push(`${off.toString(16).padStart(8, "0")}  ${hex.slice(0, 8).join(" ")}  ${hex.slice(8).join(" ")}  |${ascii}|`);
  }
  return lines.join("\n");
}
