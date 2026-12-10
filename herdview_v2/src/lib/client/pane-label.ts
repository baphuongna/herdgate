/*
 * Tên đọc được cho một pane trong sidebar. Tiêu đề terminal thô thường là prompt của shell
 * ("bom@máy: ~/source/my_pi"), đường dẫn tới file chạy ("C:\…\powershell.exe") hoặc chỉ một con số
 * (tab "1"); người đọc cần biết *pane này làm gì, ở đâu*. Hàm thuần, không biết ngôn ngữ UI.
 *
 * Ví dụ:
 *   "bom@host: ~/source/my_pi"             → { primary: "my_pi", secondary: "~/source" }
 *   "C:\…\powershell.exe", cwd E:\work\AI\x → { primary: "powershell", secondary: "…\AI\x" }
 *   tab "1", agent "claude"                  → { primary: "claude", secondary: <cwd> }
 */
import { displayTitle, type Terminal, type TerminalMeta } from "../model.ts";

export interface PaneLabel {
  /** Tên chính: tên riêng, agent, chương trình hoặc thư mục. */
  primary: string;
  /** Dòng phụ mờ: thư mục đang đứng (rút gọn); null khi không có gì thêm. */
  secondary: string | null;
  /** Không có gì để gọi tên (chỉ một số hay id): UI tự viết "Shell N" bằng ngôn ngữ của nó. */
  untitled?: true;
}

/** Số đoạn cuối của đường dẫn giữ lại khi rút gọn. */
const KEPT_SEGMENTS = 2;
/** `user@host: path` – prompt mặc định của bash/zsh mà nhiều terminal lấy làm tiêu đề. */
const PROMPT_TITLE = /^[\w.-]+@[\w.-]+:\s*(.+)$/;
/** Đường dẫn tuyệt đối tới một file chạy (Windows hoặc POSIX), không có khoảng trắng sau tên. */
const EXECUTABLE_PATH = /^(?:[A-Za-z]:[\\/]|\/)(?:[^\s\\/]+[\\/])*([^\s\\/]+?)(?:\.exe)?$/i;
const ONLY_DIGITS = /^\d+$/;
/** Id pane của Herdr ("w1:p6", "wG:p1") lọt ra làm tiêu đề. */
const PANE_ID = /^[\w-]+:p\d+$/;

const separatorOf = (path: string): string => (path.includes("\\") && !path.includes("/") ? "\\" : "/");
const segmentsOf = (path: string): string[] => path.split(/[\\/]+/).filter((part) => part !== "");

/** "/home/bom/source/my_pi" → "…/source/my_pi"; đường dẫn ngắn giữ nguyên. */
export function shortPath(path: string): string {
  const trimmed = path.trim();
  const parts = segmentsOf(trimmed);
  if (parts.length <= KEPT_SEGMENTS) return trimmed;
  const sep = separatorOf(trimmed);
  return `…${sep}${parts.slice(-KEPT_SEGMENTS).join(sep)}`;
}

const baseName = (path: string): string => segmentsOf(path).at(-1) ?? path;

/** Thư mục cha, rút gọn; null khi đường dẫn chỉ có một đoạn ("~", "/tmp"). */
function parentOf(path: string): string | null {
  const trimmed = path.trim();
  const parts = segmentsOf(trimmed);
  if (parts.length <= 1) return null;
  const sep = separatorOf(trimmed);
  const lead = trimmed.startsWith(sep) ? sep : "";
  return shortPath(lead + parts.slice(0, -1).join(sep));
}

/** Tên chính từ cwd: thư mục cuối, dòng phụ là thư mục cha. */
function fromCwd(cwd: string): PaneLabel {
  return { primary: baseName(cwd), secondary: parentOf(cwd) };
}

export function paneLabel(terminal: Terminal, meta?: TerminalMeta): PaneLabel {
  const cwd = meta?.foregroundCwd?.trim() || null;
  const where = cwd ? shortPath(cwd) : null;
  const title = displayTitle(terminal, meta).trim();

  // Tên do người dùng đặt luôn thắng; cwd chỉ là dòng phụ.
  if (meta?.name?.trim()) return { primary: meta.name.trim(), secondary: where };

  const prompt = PROMPT_TITLE.exec(title);
  if (prompt) return fromCwd(prompt[1]!.trim());

  const executable = EXECUTABLE_PATH.exec(title);
  const agent = meta?.agentName?.trim() || null;
  // Tiêu đề không nói gì (rỗng, một con số, id kiểu "w1:p6", đường dẫn file chạy): agent → cwd → chương trình.
  const bare = ONLY_DIGITS.test(title) || PANE_ID.test(title);
  const meaningless = title === "" || bare || title === terminal.id;
  if (meaningless || executable) {
    if (agent) return { primary: agent, secondary: where };
    if (executable) return { primary: executable[1]!, secondary: where };
    if (cwd) return fromCwd(cwd);
    // Một id hc như "t1" là tên người đặt, giữ nguyên; chỉ con số / id Herdr mới là "chưa có tên".
    return bare ? { primary: title, secondary: null, untitled: true } : { primary: title || terminal.id, secondary: null };
  }
  return { primary: title, secondary: where };
}

/** Số để gọi một pane chưa có tên: "1" → 1, "wG:p3" → 3; null khi không có số. */
export function untitledNumber(label: string): number | null {
  const digits = /(\d+)$/.exec(label);
  return digits ? Number(digits[1]) : null;
}
