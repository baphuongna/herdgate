/*
 * Agent thật trên màn Agents (blueprint §13.6, đợt 4c). Một terminal chỉ là agent khi backend nói vậy:
 *   - Herdr: pane có mục trong `snapshot.agents[]` (model đã đọc ra `meta.agentName`);
 *   - herdr-core: terminal có `status.app`, hoặc đang chạy một chương trình agent đã biết (`argv`).
 * Shell, Space, terminal rảnh không phải agent và không lên màn này. Hàm thuần, không biết ngôn ngữ UI.
 *
 * Ví dụ:
 *   hc argv ["pi"], cwd "D:\Ecom", title "npm config get cache"
 *     → { program: "pi", project: "Ecom", path: "D:\Ecom", activity: "npm config get cache" }
 *   tui agents[] { agent: "claude" }, cwd "/home/bom/source/my_pi", title "✳ Claude Code"
 *     → { program: "claude", project: "my_pi", path: "…/source/my_pi", activity: null }
 */
import { displayTitle, type Terminal, type TerminalMeta } from "../model.ts";
import { shortPath } from "./pane-label.ts";

/** Chương trình agent CLI phổ biến; so khớp theo tên file chạy (bỏ đuôi .exe/.cmd/.js…). */
export const KNOWN_AGENT_PROGRAMS: ReadonlySet<string> = new Set([
  "pi", "claude", "codex", "gemini", "opencode", "aider", "amp", "goose", "qwen", "crush",
  "cursor-agent", "droid", "copilot", "kimi", "kiro", "cline", "openhands", "auggie",
]);

/** Chỉ xét vài đối số đầu: `node …/claude/cli.js`, `npx codex` vẫn ra tên agent. */
const ARGV_SCAN = 3;
const EXTENSION = /\.(exe|cmd|bat|ps1|js|mjs|cjs|sh)$/i;
const ONLY_DIGITS = /^\d+$/;
/** Prompt shell `user@host: path` — không phải việc agent đang làm. */
const PROMPT_TITLE = /^[\w.-]+@[\w.-]+:/;
/** Đường dẫn tuyệt đối (Windows hoặc POSIX) — tên file chạy, không phải việc đang làm. */
const ABSOLUTE_PATH = /^(?:[A-Za-z]:[\\/]|\/)/;

const segmentsOf = (path: string): string[] => path.split(/[\\/]+/).filter((part) => part !== "");
/** File vào chung chung của một gói (`…/claude/cli.js`): tên gói là thư mục chứa nó. */
const GENERIC_ENTRY: ReadonlySet<string> = new Set(["cli", "index", "main", "bin"]);

function programName(token: string): string {
  const parts = segmentsOf(token);
  const file = (parts.at(-1) ?? token).replace(EXTENSION, "").toLowerCase();
  return GENERIC_ENTRY.has(file) && parts.length > 1 ? parts.at(-2)!.toLowerCase() : file;
}

/** Tên chương trình agent của một terminal; null khi không có bằng chứng nó là agent. */
export function agentProgramOf(terminal: Terminal, meta: TerminalMeta | undefined): string | null {
  const reported = meta?.agentName?.trim();
  if (reported) return reported.toLowerCase();
  // herdr-core không có danh sách agent: chương trình nó đang chạy là bằng chứng duy nhất.
  if (terminal.backend !== "hc") return null;
  for (const token of (meta?.argv ?? []).slice(0, ARGV_SCAN)) {
    const name = programName(token);
    if (KNOWN_AGENT_PROGRAMS.has(name)) return name;
  }
  return null;
}

export interface AgentEntry {
  /** Chương trình agent: "pi", "claude"… */
  program: string;
  /** Dự án (thư mục cwd cuối) hay tên người đặt; null khi không có gì để gọi nơi chạy. */
  project: string | null;
  /** cwd rút gọn. */
  path: string | null;
  /** Việc agent đang làm, khi tiêu đề terminal nói được điều đó. */
  activity: string | null;
}

/** Tiêu đề terminal có nói việc đang làm không (không phải số, prompt, đường dẫn, hay chỉ tên agent/dự án). */
function activityOf(title: string, program: string, project: string | null): string | null {
  const text = title.trim();
  if (text === "" || ONLY_DIGITS.test(text) || PROMPT_TITLE.test(text) || ABSOLUTE_PATH.test(text)) return null;
  const lower = text.toLowerCase();
  if (lower === program || (project !== null && lower === project.toLowerCase())) return null;
  // "π - herdgate", "claude - my_pi": chỉ lặp lại agent + dự án.
  const tail = lower.split(" - ").at(-1)?.trim();
  if (project !== null && tail === project.toLowerCase()) return null;
  return text;
}

/** Một agent thật, hoặc null khi terminal không phải agent. */
export function agentEntryOf(terminal: Terminal, meta: TerminalMeta | undefined): AgentEntry | null {
  const program = agentProgramOf(terminal, meta);
  if (program === null) return null;
  const cwd = meta?.foregroundCwd?.trim() || terminal.cwd?.trim() || null;
  const named = meta?.name?.trim();
  const tab = meta?.tabLabel?.trim();
  const candidates = [
    named && named.toLowerCase() !== program ? named : undefined,
    cwd ? segmentsOf(cwd).at(-1) : undefined,
    tab && !ONLY_DIGITS.test(tab) ? tab : undefined,
    meta?.workspaceLabel?.trim(),
  ];
  const project = candidates.find((text): text is string => !!text && text.toLowerCase() !== program) ?? null;
  return {
    program,
    project,
    path: cwd ? shortPath(cwd) : null,
    // Tiêu đề sống của terminal (hc: lệnh agent đang chạy) trước; displayTitle ưu tiên tên đặt nên không dùng trước.
    activity: activityOf(meta?.terminalTitle ?? displayTitle(terminal, meta), program, project),
  };
}

/** Tên thẻ: "pi · Ecom"; chỉ "pi" khi không biết nơi chạy. */
export function agentTitle(entry: AgentEntry): string {
  return entry.project ? `${entry.program} · ${entry.project}` : entry.program;
}
