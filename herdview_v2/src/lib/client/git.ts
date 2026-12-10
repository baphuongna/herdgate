/*
 * Màn Git (blueprint §13.9, đợt 6) — phần thuần, không React, không i18n: dữ liệu `git.*` đã đọc
 * (protocol/git.ts) → những gì màn vẽ. View dịch chữ rồi đưa vào qua `GitWords`.
 *
 * Ví dụ status { files: [a.ts staged M, b.ts unstaged M, c.ts conflict] } →
 *   changeGroups → [Conflicts (c.ts), Staged (a.ts), Changes (b.ts)] — xung đột luôn đứng đầu, nhóm
 *   rỗng bị bỏ; mỗi dòng mang id "staged:a.ts" / "work:b.ts" để màn biết mở diff nào.
 */
import type { GitBranch, GitFileChange, GitFileCode, GitStatus } from "../protocol/git.ts";

/** Hàng worktree mà màn chọn repo cần (cắt từ `WorktreeRef` của workbench/s5.ts). */
export interface RepoRef {
  path: string;
  label: string;
  branch: string | null;
  repoKey: string;
  repoName: string;
  isLinked: boolean;
}

export interface RepoGroup {
  repoKey: string;
  repoName: string;
  /** Checkout chính trước, worktree phụ sau, theo nhãn. */
  trees: RepoRef[];
}

/** Gom worktree theo repo; repo theo tên, mỗi repo checkout chính trước. */
export function repoGroups(trees: readonly RepoRef[]): RepoGroup[] {
  const groups = new Map<string, RepoGroup>();
  for (const tree of trees) {
    const group = groups.get(tree.repoKey) ?? { repoKey: tree.repoKey, repoName: tree.repoName, trees: [] };
    group.trees.push(tree);
    groups.set(tree.repoKey, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, trees: [...group.trees].sort((a, b) => Number(a.isLinked) - Number(b.isLinked) || a.label.localeCompare(b.label)) }))
    .sort((a, b) => a.repoName.localeCompare(b.repoName));
}

/**
 * Worktree chứa thư mục `cwd` của một pane (worktree sâu nhất nếu lồng nhau), hoặc null.
 * So theo từng đoạn thư mục, không theo tiền tố chuỗi: `/r/application` không thuộc `/r/app`.
 * Đường dẫn Windows được so sau khi đổi `\` thành `/` và không phân biệt hoa thường.
 *
 * Ví dụ: trees = [/r/app, /r/app/.worktrees/feat], cwd = /r/app/.worktrees/feat/src → /r/app/.worktrees/feat.
 */
export function repoForCwd(trees: readonly RepoRef[], cwd: string): string | null {
  const target = folderKey(cwd);
  if (target === "") return null;
  let best: RepoRef | null = null;
  for (const tree of trees) {
    const root = folderKey(tree.path);
    const inside = root !== "" && (target === root || target.startsWith(`${root}/`));
    if (inside && (best === null || root.length > folderKey(best.path).length)) best = tree;
  }
  return best?.path ?? null;
}

/** Khoá so sánh thư mục: dấu `/`, bỏ `/` cuối; đường dẫn có ký tự ổ đĩa thì về chữ thường. */
export function folderKey(path: string): string {
  const slashed = path.trim().replaceAll("\\", "/").replace(/\/+$/, "");
  return /^[A-Za-z]:/.test(slashed) ? slashed.toLowerCase() : slashed;
}

/** Path đã chọn còn trong danh sách thì giữ; không thì lấy checkout đầu tiên (hoặc null). */
export function pickRepo(trees: readonly RepoRef[], stored: string): string | null {
  if (trees.some((tree) => tree.path === stored)) return stored;
  return repoGroups(trees)[0]?.trees[0]?.path ?? null;
}

export type ChangeSide = "staged" | "work" | "conflict";

export interface ChangeRow {
  /** `${side}:${file}` — duy nhất trong một status. */
  id: string;
  side: ChangeSide;
  file: string;
  from: string | null;
  code: GitFileCode | "?";
}

export interface ChangeGroup {
  side: ChangeSide;
  rows: ChangeRow[];
}

/** Một file có thể nằm ở cả hai phía (đã stage một phần rồi sửa tiếp) — khi đó có hai dòng. */
export function changeGroups(status: GitStatus): ChangeGroup[] {
  const conflict: ChangeRow[] = [];
  const staged: ChangeRow[] = [];
  const work: ChangeRow[] = [];
  const row = (side: ChangeSide, change: GitFileChange, code: GitFileCode | "?"): ChangeRow =>
    ({ id: `${side}:${change.file}`, side, file: change.file, from: change.from, code });
  for (const change of status.files) {
    if (change.conflicted) { conflict.push(row("conflict", change, "U")); continue; }
    if (change.staged) staged.push(row("staged", change, change.staged));
    if (change.unstaged) work.push(row("work", change, change.unstaged));
  }
  return ([["conflict", conflict], ["staged", staged], ["work", work]] as const)
    .filter(([, rows]) => rows.length > 0)
    .map(([side, rows]) => ({ side, rows }));
}

/** `staged:src/a.ts` → { side, file }; null cho id không phải dòng file. */
export function parseChangeId(id: string): { side: ChangeSide; file: string } | null {
  const match = /^(staged|work|conflict):(.+)$/s.exec(id);
  return match ? { side: match[1] as ChangeSide, file: match[2]! } : null;
}

/** Tên file và thư mục tách ra để dòng cây đọc nhanh: "src/lib/a.ts" → { name: "a.ts", dir: "src/lib" }. */
export function splitPath(file: string): { name: string; dir: string } {
  const at = file.lastIndexOf("/");
  return at < 0 ? { name: file, dir: "" } : { name: file.slice(at + 1), dir: file.slice(0, at) };
}

/** Dòng nào trong diff là dòng thêm (để CodeBlock tô); bỏ dòng tiêu đề `+++`. Đếm từ 1. */
export function addedLines(diff: string): number[] {
  const lines = diff.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  return lines.flatMap((line, index) => (line.startsWith("+") && !line.startsWith("+++") ? [index + 1] : []));
}

export interface DiffStat {
  added: number;
  removed: number;
}

/**
 * "+N −M" của một text diff: đếm dòng thân, không đếm tiêu đề file (`+++`/`---`) hay dòng `diff --git`.
 * `\ No newline at end of file` không phải dòng thân nên cũng không đếm.
 */
export function diffStat(diff: string): DiffStat {
  const lines = diff.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("\\")) continue;
    if (line.startsWith("+")) added += 1;
    else if (line.startsWith("-")) removed += 1;
  }
  return { added, removed };
}

export type CommitProblem = "empty" | "tooLong" | null;
export const COMMIT_MAX = 16 * 1024;

/** Commit cần chữ, trừ khi sửa commit trước (amend giữ message cũ). */
export function commitProblem(message: string, amend: boolean): CommitProblem {
  if (message.length > COMMIT_MAX) return "tooLong";
  if (message.trim() === "" && !amend) return "empty";
  return null;
}

export type BranchProblem = "empty" | "invalid" | "exists" | null;

/** Kiểm tên nhánh mới phía thiết bị (adapter kiểm lại bằng cùng luật). */
export function branchProblem(name: string, branches: readonly GitBranch[], isValid: (name: string) => boolean): BranchProblem {
  const trimmed = name.trim();
  if (trimmed === "") return "empty";
  if (!isValid(trimmed)) return "invalid";
  if (branches.some((branch) => branch.remote === null && branch.name === trimmed)) return "exists";
  return null;
}

/** Nhánh local trước (nhánh hiện tại đầu tiên), nhánh remote sau, mỗi phần theo thời gian commit mới nhất. */
export function splitBranches(branches: readonly GitBranch[]): { local: GitBranch[]; remote: GitBranch[] } {
  const byRecent = (a: GitBranch, b: GitBranch) => Number(b.current) - Number(a.current) || b.at - a.at || a.name.localeCompare(b.name);
  return {
    local: branches.filter((branch) => branch.remote === null).sort(byRecent),
    remote: branches.filter((branch) => branch.remote !== null).sort(byRecent),
  };
}

/** Mã lỗi nghĩa là "không có git để hỏi ở đây" chứ không phải lỗi của một lệnh. */
const UNAVAILABLE: ReadonlySet<string> = new Set(["git_unavailable", "unknown_method", "no_socket", "socket", "backend_unavailable"]);
export const isGitUnavailable = (code: string | undefined): boolean => code !== undefined && UNAVAILABLE.has(code);

/** Lỗi nào có câu riêng trong i18n (`git.error.<code>`); lỗi khác dùng lời git. */
const KNOWN_ERRORS = ["git_forbidden", "git_timeout", "git_tool_missing", "invalid_params", "forbidden", "scope"] as const;
export type KnownGitError = (typeof KNOWN_ERRORS)[number];
export const knownGitError = (code: string | undefined): KnownGitError | null =>
  (KNOWN_ERRORS as readonly string[]).includes(code ?? "") ? code as KnownGitError : null;

/** "3 phút trước" cần đơn vị và số: giây Unix → đơn vị lớn nhất phù hợp. */
export function ageOf(at: number, nowMs: number): { unit: "now" | "m" | "h" | "d" | "y"; n: number } {
  const seconds = Math.max(0, Math.floor(nowMs / 1000) - at);
  if (at <= 0 || seconds < 60) return { unit: "now", n: 0 };
  if (seconds < 3600) return { unit: "m", n: Math.floor(seconds / 60) };
  if (seconds < 86_400) return { unit: "h", n: Math.floor(seconds / 3600) };
  if (seconds < 365 * 86_400) return { unit: "d", n: Math.floor(seconds / 86_400) };
  return { unit: "y", n: Math.floor(seconds / (365 * 86_400)) };
}

/** Hash ngắn để hiển thị. */
export const shortHash = (hash: string): string => hash.slice(0, 7);
