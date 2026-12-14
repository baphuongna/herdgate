/*
 * Git trong adapter (blueprint §13.9, đợt 6): đọc và thay đổi repo mà Herdr TUI đang biết.
 *
 * Herdr không có lệnh git; nó chỉ liệt kê worktree (`worktree.list`). Adapter dùng danh sách đó làm
 * hàng rào: mỗi lời gọi `git.*` mang `path` của một hàng, adapter hỏi lại Herdr (nhớ 3 giây) và chỉ
 * chạy git khi path đó có trong danh sách. `git.worktreeRemove` còn đòi đích là worktree PHỤ của
 * cùng repo — không bao giờ xoá được checkout chính.
 *
 * Ví dụ một lượt: device (scope act) gửi `git.commit { path: "/home/u/app", message: "fix: x" }`
 *   → parseGitCall → path có trong worktree.list → `git commit -F -` (message qua stdin)
 *   → { ok: true, message: "[main 3f2a91c] fix: x\n 1 file changed, 2 insertions(+)" }.
 *
 * Lỗi luôn là AdapterError có code:
 *   invalid_params · git_forbidden (path không do Herdr liệt kê) · git_unavailable (không có git /
 *   không có socket) · git_tool_missing (thiếu `gh`) · git_timeout · git_failed (git thoát ≠ 0,
 *   message là lời git đã lọc — ví dụ "CONFLICT (content): Merge conflict in a.ts").
 */
import { resolve } from "node:path";
import { GitParamError, MAX_DIFF_BYTES, parseGitCall, stripGitControls, GIT_REMOTE_METHODS, type GitCall } from "../src/lib/protocol/git.ts";
import { createRunner, type Runner, type RunResult } from "./git-run.ts";
import {
  BRANCH_FORMAT, gitMessage, LOG_FORMAT, parseBranches, parseLog, parsePullRequests, parseRemotes, parseStashes, parseStatus, STASH_FORMAT,
} from "./git-parse.ts";
import { AdapterError } from "./types.ts";

const READ_TIMEOUT_MS = 15_000;
const WRITE_TIMEOUT_MS = 60_000;
const REMOTE_TIMEOUT_MS = 120_000;
const LIST_TTL_MS = 3_000;
const SMALL_OUTPUT = 4 * 1024 * 1024;
const MESSAGE_MAX = 600;
/** SHA đầy đủ của repo SHA-1 (40) hoặc SHA-256 (64). */
const FULL_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

interface WorktreeRow {
  path: string;
  repoKey: string | null;
  linked: boolean;
}

export interface GitOptions {
  /** `worktree.list` của Herdr TUI (backend tự hỏi socket của nó). */
  listWorktrees: () => Promise<unknown>;
  run?: Runner;
  now?: () => number;
  log?: (line: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
/** So path theo dạng chuẩn của hệ điều hành; Windows không phân biệt hoa thường. */
const samePath = (a: string, b: string): boolean => {
  const norm = (p: string) => resolve(p).replace(/[\\/]+$/, "");
  return process.platform === "win32" ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b);
};

/** Hàng `worktree.list` (mảng trần hoặc `{worktrees, source?}`) → path + repo + là worktree phụ. */
export function worktreeRows(raw: unknown): WorktreeRow[] {
  const rows = Array.isArray(raw) ? raw : isRecord(raw) && Array.isArray(raw["worktrees"]) ? raw["worktrees"] : [];
  // Herdr 0.9.5 puts `repo_key` on `source` rather than repeating it on every row in `worktrees`.
  const source = isRecord(raw) && isRecord(raw["source"]) ? raw["source"] : null;
  const sourceKey = typeof source?.["repo_key"] === "string" && source["repo_key"] !== "" ? source["repo_key"] : null;
  return rows.flatMap((row): WorktreeRow[] => {
    if (!isRecord(row) || typeof row["path"] !== "string" || row["path"] === "") return [];
    const key = typeof row["repo_key"] === "string" && row["repo_key"] !== "" ? row["repo_key"] : sourceKey;
    return [{ path: row["path"], repoKey: key, linked: row["is_linked_worktree"] === true }];
  });
}

type Exec = (args: readonly string[], options?: { read?: boolean; input?: string; maxBytes?: number; okCodes?: readonly number[]; bin?: "git" | "gh" }) => Promise<RunResult>;

const outcome = (result: RunResult) => ({ ok: true as const, message: gitMessage(result.stdout, result.stderr) });

/** Một lệnh đã kiểm tham số → argv git → kết quả đã lọc. `cwd` đã được Herdr bảo lãnh. */
async function dispatch(call: GitCall, git: Exec, rows: WorktreeRow[]): Promise<unknown> {
  switch (call.method) {
    case "git.status": {
      const [status, merge] = await Promise.all([
        git(["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all"], { read: true, maxBytes: SMALL_OUTPUT }),
        git(["rev-parse", "-q", "--verify", "MERGE_HEAD"], { read: true, okCodes: [0, 1] }),
      ]);
      return parseStatus(status.stdout, merge.code === 0);
    }
    case "git.diff": {
      const args = ["diff", ...(call.staged ? ["--cached"] : []), "--no-ext-diff", "--no-textconv", "--find-renames"];
      const result = await git([...args, "--", ...(call.file ? [call.file] : [])], { read: true, maxBytes: MAX_DIFF_BYTES });
      if (result.stdout !== "" || call.staged || !call.file) return { text: result.stdout, truncated: result.truncated };
      // File chưa theo dõi: `git diff` không thấy nó; so với /dev/null để thấy nội dung mới.
      const untracked = await git(["ls-files", "--others", "--exclude-standard", "--", call.file], { read: true });
      if (untracked.stdout.trim() === "") return { text: "", truncated: false };
      const fresh = await git(["diff", "--no-index", "--no-ext-diff", "--no-textconv", "--", "/dev/null", call.file], { read: true, maxBytes: MAX_DIFF_BYTES, okCodes: [0, 1] });
      return { text: fresh.stdout, truncated: fresh.truncated };
    }
    case "git.log": {
      const args = ["log", `--format=${LOG_FORMAT}`, "-n", String(call.limit), "--skip", String(call.skip), "--no-ext-diff"];
      const result = await git([...args, ...(call.ref ? [call.ref] : []), "--"], { read: true, maxBytes: SMALL_OUTPUT, okCodes: [0, 128] });
      // 128: repo chưa có commit nào ("does not have any commits yet") — lịch sử rỗng, không phải lỗi.
      return { commits: result.code === 0 ? parseLog(result.stdout) : [] };
    }
    case "git.show": {
      const result = await git(["show", "--no-ext-diff", "--no-textconv", "--stat", "--patch", "--format=fuller", call.commit, "--"], { read: true, maxBytes: MAX_DIFF_BYTES });
      return { text: result.stdout, truncated: result.truncated };
    }
    case "git.diffRange": {
      // O9-1 (DiffProof, O9-review-core.md §2): so sánh ĐÚNG hai commit của request — base lúc bắt đầu và candidate lúc
      // kiểm. Resolve cả hai ref trong MỘT lệnh rev-parse (SHA đầy đủ, cùng cỡ 40/64; thiếu/lệch → git_failed, không chạy
      // diff), rồi MỘT lệnh diff giữa hai SHA đã resolve. Kết quả echo SHA đã resolve để thiết bị đối chiếu cặp đã ghim;
      // hai SHA bằng nhau là bản vá rỗng, không nói "truncated". Hai commit — cây làm việc chưa commit không thuộc phép
      // so sánh này; `truncated` chỉ nói đã cắt ở MAX_DIFF_BYTES, không khẳng định sạch.
      const rev = await git(["rev-parse", `${call.baseSha}^{commit}`, `${call.candidateSha}^{commit}`], { read: true, maxBytes: 4096 });
      const lines = rev.stdout.split("\n").filter((line) => line !== "");
      const full = lines.length === 2 && lines.every((line) => FULL_SHA.test(line)) && lines[0]!.length === lines[1]!.length;
      if (rev.truncated || !full) throw new AdapterError("git_failed", "rev-parse did not answer with two full commit SHAs of the same size");
      const [baseFull, candidateFull] = lines as [string, string];
      if (baseFull === candidateFull) return { baseSha: baseFull, candidateSha: candidateFull, text: "", truncated: false };
      const result = await git(["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--find-renames", baseFull, candidateFull, "--"], { read: true, maxBytes: MAX_DIFF_BYTES });
      return { baseSha: baseFull, candidateSha: candidateFull, text: result.stdout, truncated: result.truncated };
    }
    case "git.branches": {
      const result = await git(["for-each-ref", `--format=${BRANCH_FORMAT}`, "--sort=-committerdate", "refs/heads", "refs/remotes"], { read: true, maxBytes: SMALL_OUTPUT });
      return { branches: parseBranches(result.stdout) };
    }
    case "git.stashes": {
      const result = await git(["stash", "list", `--format=${STASH_FORMAT}`], { read: true });
      return { stashes: parseStashes(result.stdout) };
    }
    case "git.remotes":
      return { remotes: parseRemotes((await git(["remote", "-v"], { read: true })).stdout) };
    case "git.prs": {
      const result = await git(["pr", "list", "--limit", "50", "--json", "number,title,headRefName,baseRefName,state,isDraft,author,url"], { bin: "gh", read: true, maxBytes: SMALL_OUTPUT });
      return { prs: parsePullRequests(result.stdout) };
    }
    case "git.stage":
      return outcome(await git(call.files === "all" ? ["add", "--all"] : ["add", "--all", "--", ...call.files]));
    case "git.unstage":
      return outcome(await git(call.files === "all" ? ["reset", "-q"] : ["reset", "-q", "--", ...call.files]));
    case "git.discard": {
      // Tách file chưa theo dõi (xoá bằng clean) khỏi file đã theo dõi (khôi phục từ index).
      const untracked = (await git(["ls-files", "--others", "--exclude-standard", "-z", "--", ...call.files], { read: true })).stdout.split("\0").filter(Boolean);
      const tracked = call.files.filter((file) => !untracked.includes(file));
      if (untracked.length > 0) await git(["clean", "-f", "-q", "--", ...untracked]);
      if (tracked.length > 0) await git(["restore", "--worktree", "--", ...tracked]);
      return { ok: true, message: "" };
    }
    case "git.commit": {
      const args = ["commit", ...(call.amend ? ["--amend"] : [])];
      return outcome(call.message === "" ? await git([...args, "--no-edit"]) : await git([...args, "-F", "-"], { input: call.message }));
    }
    case "git.checkout":
      return outcome(await git(["switch", call.branch]));
    case "git.branchCreate":
      return outcome(await git(call.checkout
        ? ["switch", "-c", call.name, ...(call.from ? [call.from] : [])]
        : ["branch", call.name, ...(call.from ? [call.from] : [])]));
    case "git.branchDelete":
      return outcome(await git(["branch", call.force ? "-D" : "-d", call.name]));
    case "git.merge": {
      // Git's shell alias keeps checks and merge in one host-side shell. There remains a very short
      // race between check and merge; the default --ff-only is the primary protection against it.
      const script = `!f() {
        target=$(git rev-parse --verify 'HEAD^{commit}') || exit 1
        if test "$target" != "$2"; then printf 'HV_GUARD targetMoved %s\\n' "$target"; exit 97; fi
        source=$(git rev-parse --verify "$1^{commit}" 2>/dev/null) || source=
        if test "$source" != "$3"; then printf 'HV_GUARD sourceMoved %s\\n' "$source"; exit 98; fi
        if test "$4" = true; then git merge --no-edit --ff-only "$3"; else git merge --no-edit "$3"; fi || exit $?
        head=$(git rev-parse --verify HEAD) || exit 1
        source_sha=$3
        parents=$(git rev-list --parents -n 1 "$head") || exit 1
        set -- $parents
        if test "$head" != "$target" && test "$head" != "$source_sha" && test "$#" -gt 2 && test "$2" != "$target"; then printf 'HV_GUARD guardFailedAfterMerge %s\\n' "$2"; exit 99; fi
      }; f`;
      const result = await git(["-c", `alias.hvguard=${script}`, "hvguard", call.branch, call.expectedTargetSha, call.expectedSourceSha, String(call.ffOnly)], { okCodes: [0, 97, 98, 99] });
      if (result.code !== 0) {
        const marker = result.stdout.match(/(?:^|\n)HV_GUARD (targetMoved|sourceMoved|guardFailedAfterMerge) ([0-9a-f]*)\n?$/);
        if (marker) throw new AdapterError(marker[1]!, marker[2] || "unavailable");
        throw new AdapterError("git_failed", gitMessage(result.stdout, result.stderr) || `git exited with ${result.code}`);
      }
      return outcome(result);
    }
    case "git.mergeAbort":
      return outcome(await git(["merge", "--abort"]));
    case "git.stashPush":
      return outcome(await git(["stash", "push", ...(call.untracked ? ["--include-untracked"] : []), ...(call.message ? ["-m", call.message.split("\n")[0]!.slice(0, 200)] : [])]));
    case "git.stashApply":
    case "git.stashPop":
    case "git.stashDrop":
      return outcome(await git(["stash", call.method.slice("git.stash".length).toLowerCase(), `stash@{${call.index}}`]));
    case "git.fetch":
      return outcome(await git(["fetch", ...(call.prune ? ["--prune"] : []), ...(call.remote ? [call.remote] : ["--all"])]));
    case "git.pull":
      return outcome(await git(["pull", call.rebase ? "--rebase" : "--ff-only", ...(call.remote ? [call.remote] : call.branch ? ["origin"] : []), ...(call.branch ? [call.branch] : [])]));
    case "git.push": {
      const remote = call.remote ?? (call.branch || call.setUpstream ? "origin" : undefined);
      return outcome(await git(["push", ...(call.setUpstream ? ["--set-upstream"] : []), ...(call.forceWithLease ? ["--force-with-lease"] : []), ...(remote ? [remote] : []), ...(call.branch ? [call.branch] : [])]));
    }
    case "git.prCreate": {
      const args = ["pr", "create", "--title", call.title, "--body-file", "-", ...(call.base ? ["--base", call.base] : []), ...(call.draft ? ["--draft"] : [])];
      return outcome(await git(args, { bin: "gh", input: call.body ?? "" }));
    }
    case "git.worktreeRemove": {
      const source = rows.find((row) => samePath(row.path, call.path));
      const target = rows.find((row) => samePath(row.path, call.target));
      if (!target || !target.linked || source?.repoKey == null || target.repoKey !== source.repoKey || samePath(target.path, call.path)) {
        throw new AdapterError("git_forbidden", "Only a linked worktree of the same repository, listed by Herdr, can be removed");
      }
      return outcome(await git(["worktree", "remove", ...(call.force ? ["--force"] : []), target.path]));
    }
  }
}

export function createGit({ listWorktrees, run = createRunner(), now = Date.now, log = () => {} }: GitOptions) {
  let cached: { at: number; rows: WorktreeRow[] } | null = null;
  async function rows(): Promise<WorktreeRow[]> {
    if (cached && now() - cached.at < LIST_TTL_MS) return cached.rows;
    let raw: unknown;
    try {
      raw = await listWorktrees();
    } catch (error) {
      if (error instanceof AdapterError && error.code === "unknown_method") throw new AdapterError("git_unavailable", "This Herdr does not list worktrees");
      throw new AdapterError("git_unavailable", "Herdr did not list its worktrees");
    }
    cached = { at: now(), rows: worktreeRows(raw) };
    return cached.rows;
  }

  return {
    /** Gọi một lệnh `git.*`. Ném AdapterError có code (xem đầu file). */
    async call(method: string, params: unknown): Promise<unknown> {
      let call: GitCall;
      try {
        call = parseGitCall(method, params);
      } catch (error) {
        if (error instanceof GitParamError) throw new AdapterError(error.code, error.message);
        throw error;
      }
      let listed = await rows();
      // `worktree.create` goes straight to Herdr, so re-read once if a freshly created target is not in the 3 s cache yet.
      if (call.method === "git.worktreeRemove" && !listed.some((row) => samePath(row.path, call.target))) {
        cached = null;
        listed = await rows();
      }
      const repo = listed.find((row) => samePath(row.path, call.path));
      if (!repo) throw new AdapterError("git_forbidden", "That folder is not a worktree Herdr knows");
      const remote = GIT_REMOTE_METHODS.has(call.method);
      const git: Exec = async (args, options = {}) => {
        const read = options.read ?? false;
        const result = await run(options.bin ?? "git", args, {
          cwd: repo.path,
          read,
          timeoutMs: remote ? REMOTE_TIMEOUT_MS : read ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS,
          maxBytes: options.maxBytes ?? SMALL_OUTPUT,
          ...(options.input !== undefined ? { input: options.input } : {}),
        });
        if (!(options.okCodes ?? [0]).includes(result.code)) {
          const message = gitMessage(result.stdout, result.stderr) || `${options.bin ?? "git"} exited with ${result.code}`;
          throw new AdapterError("git_failed", message.slice(0, MESSAGE_MAX));
        }
        return result;
      };
      try {
        const result = await dispatch(call, git, listed);
        // Lệnh ghi đổi worktree (xoá) thì danh sách cũ không còn đúng.
        if (call.method === "git.worktreeRemove") cached = null;
        return result;
      } catch (error) {
        if (error instanceof AdapterError) {
          if (error.code !== "git_failed") log(`git ${method}: ${error.code}`);
          throw error;
        }
        log(`git ${method}: ${stripGitControls(error instanceof Error ? error.message : String(error)).slice(0, 200)}`);
        throw new AdapterError("git_failed", "git failed");
      }
    },
  };
}
