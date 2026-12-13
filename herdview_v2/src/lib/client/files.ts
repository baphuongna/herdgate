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
import { folderKey } from "./git.ts";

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
  "fs_forbidden", "fs_not_found", "fs_not_file", "fs_too_large", "fs_binary", "fs_conflict", "fs_exists", "fs_not_empty", "fs_unavailable", "forbidden", "scope",
] as const;
export type KnownFsError = (typeof KNOWN_ERRORS)[number];
export const knownFsError = (code: string | undefined): KnownFsError | null =>
  (KNOWN_ERRORS as readonly string[]).includes(code ?? "") ? (code as KnownFsError) : null;

/** Thụt lề mà phím Tab chèn: file đã dùng tab thì tab, không thì hai dấu cách. */
export const indentUnit = (text: string): string => (/^\t/m.test(text) ? "\t" : "  ");
