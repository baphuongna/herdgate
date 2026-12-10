/*
 * Phân tích output máy-đọc-được của git → bản ghi đã lọc (protocol/git.ts). Thuần, có test.
 *
 * Mỗi lệnh đọc chọn định dạng không mơ hồ: `status --porcelain=v2 -z` (NUL tách bản ghi, tên file
 * có dấu cách vẫn đúng), `log`/`for-each-ref`/`stash list` với dấu phân cách \x1f (trường) và \x1e
 * (bản ghi) — ký tự không thể có trong subject commit.
 */
import {
  MAX_STATUS_FILES, redactCredentials, stripGitControls,
  type GitBranch, type GitCommit, type GitFileChange, type GitFileCode, type GitPullRequest, type GitRemote, type GitStash, type GitStatus,
} from "../src/lib/protocol/git.ts";

const FIELD = "\x1f";
const RECORD = "\x1e";
/** `--format` dùng chung giữa adapter (lệnh) và parser (đọc) để hai bên không lệch. */
export const LOG_FORMAT = "%H%x1f%P%x1f%an%x1f%at%x1f%D%x1f%s%x1e";
export const BRANCH_FORMAT = "%(refname)%1f%(HEAD)%1f%(upstream:short)%1f%(upstream:track,nobracket)%1f%(objectname)%1f%(committerdate:unix)%1f%(subject)%1e";
export const STASH_FORMAT = "%gd%x1f%ct%x1f%gs%x1e";

const CODES: ReadonlySet<string> = new Set(["M", "A", "D", "R", "C", "U", "T"]);
const toCode = (ch: string | undefined): GitFileCode | null => (ch !== undefined && CODES.has(ch) ? (ch as GitFileCode) : null);
const clean = (value: string, max: number): string => stripGitControls(value).slice(0, max);
const int = (value: string | undefined): number => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : 0;
};

/**
 * `git status --porcelain=v2 --branch -z --untracked-files=all`.
 * Ví dụ: "# branch.head main\0# branch.ab +1 -0\01 .M N... 100644 100644 100644 a b src/a.ts\0? new.txt\0"
 *   → branch main, ahead 1, files [{file:"src/a.ts", unstaged:"M"}, {file:"new.txt", unstaged:"?"}].
 */
export function parseStatus(raw: string, merging: boolean): GitStatus {
  const status: GitStatus = { branch: null, head: null, upstream: null, ahead: 0, behind: 0, merging, files: [], truncated: false };
  const fields = raw.split("\0");
  const files: GitFileChange[] = [];
  for (let i = 0; i < fields.length; i += 1) {
    const line = fields[i]!;
    if (line === "") continue;
    if (line.startsWith("# ")) {
      const [key, ...rest] = line.slice(2).split(" ");
      const value = rest.join(" ");
      if (key === "branch.oid") status.head = value === "(initial)" ? null : clean(value, 64);
      else if (key === "branch.head") status.branch = value === "(detached)" ? null : clean(value, 200);
      else if (key === "branch.upstream") status.upstream = clean(value, 200);
      else if (key === "branch.ab") {
        const [ahead, behind] = value.split(" ");
        status.ahead = Math.abs(int(ahead));
        status.behind = Math.abs(int(behind));
      }
      continue;
    }
    if (files.length >= MAX_STATUS_FILES) { status.truncated = true; continue; }
    const kind = line[0];
    if (kind === "?") {
      files.push({ file: clean(line.slice(2), 1024), from: null, staged: null, unstaged: "?", conflicted: false });
    } else if (kind === "1" || kind === "2" || kind === "u") {
      // "1 XY sub mH mI mW hH hI path" · "2 XY … Xscore path\0origPath" · "u XY sub m1 m2 m3 mW h1 h2 h3 path"
      const skip = kind === "1" ? 8 : kind === "2" ? 9 : 10;
      const parts = line.split(" ");
      const xy = parts[1] ?? "..";
      const file = parts.slice(skip).join(" ");
      const from = kind === "2" ? fields[++i] ?? null : null;
      files.push({
        file: clean(file, 1024),
        from: from === null ? null : clean(from, 1024),
        staged: kind === "u" ? "U" : toCode(xy[0]),
        unstaged: kind === "u" ? "U" : toCode(xy[1]),
        conflicted: kind === "u",
      });
    }
    // "! ignored" không bao giờ được yêu cầu (không có --ignored); bỏ qua mọi dòng lạ khác.
  }
  status.files = files;
  return status;
}

/** `git log --format=LOG_FORMAT`. */
export function parseLog(raw: string): GitCommit[] {
  return raw.split(RECORD).flatMap((record): GitCommit[] => {
    const trimmed = record.replace(/^\n+/, "");
    if (trimmed === "") return [];
    const [hash, parents, author, at, refs, subject] = trimmed.split(FIELD);
    if (!hash || !/^[0-9a-f]{4,64}$/.test(hash)) return [];
    return [{
      hash,
      parents: (parents ?? "").split(" ").filter((p) => /^[0-9a-f]{4,64}$/.test(p)),
      author: clean(author ?? "", 120),
      at: int(at),
      subject: clean(subject ?? "", 400),
      refs: (refs ?? "").split(", ").map((ref) => clean(ref.trim(), 200)).filter(Boolean).slice(0, 20),
    }];
  });
}

/** `git for-each-ref --format=BRANCH_FORMAT refs/heads refs/remotes`. Bỏ `origin/HEAD`. */
export function parseBranches(raw: string): GitBranch[] {
  return raw.split(RECORD).flatMap((record): GitBranch[] => {
    const trimmed = record.replace(/^\n+/, "");
    if (trimmed === "") return [];
    const [ref, head, upstream, track, object, at, subject] = trimmed.split(FIELD);
    if (!ref) return [];
    let name: string;
    let remote: string | null = null;
    if (ref.startsWith("refs/heads/")) {
      name = ref.slice("refs/heads/".length);
    } else if (ref.startsWith("refs/remotes/")) {
      name = ref.slice("refs/remotes/".length);
      if (name.endsWith("/HEAD")) return [];
      remote = name.split("/")[0] ?? null;
    } else {
      return [];
    }
    const ahead = /ahead (\d+)/.exec(track ?? "");
    const behind = /behind (\d+)/.exec(track ?? "");
    return [{
      name: clean(name, 200),
      remote,
      current: head === "*",
      upstream: upstream ? clean(upstream, 200) : null,
      ahead: ahead ? int(ahead[1]) : 0,
      behind: behind ? int(behind[1]) : 0,
      head: clean(object ?? "", 64),
      at: int(at),
      subject: clean(subject ?? "", 400),
    }];
  });
}

/** `git stash list --format=STASH_FORMAT` — `stash@{2}` → index 2. */
export function parseStashes(raw: string): GitStash[] {
  return raw.split(RECORD).flatMap((record): GitStash[] => {
    const [ref, at, message] = record.replace(/^\n+/, "").split(FIELD);
    const index = /^stash@\{(\d+)\}$/.exec(ref ?? "");
    return index ? [{ index: int(index[1]), at: int(at), message: clean(message ?? "", 400) }] : [];
  });
}

/** `git remote -v`: lấy URL fetch của mỗi remote, đã che thông tin đăng nhập. */
export function parseRemotes(raw: string): GitRemote[] {
  const seen = new Map<string, string>();
  for (const line of raw.split("\n")) {
    const match = /^(\S+)\s+(\S+)\s+\(fetch\)$/.exec(line.trim());
    if (match && !seen.has(match[1]!)) seen.set(match[1]!, redactCredentials(clean(match[2]!, 400)));
  }
  return [...seen].map(([name, url]) => ({ name: clean(name, 64), url }));
}

/** `gh pr list --json number,title,headRefName,baseRefName,state,isDraft,author,url`. */
export function parsePullRequests(raw: string): GitPullRequest[] {
  let items: unknown;
  try { items = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(items)) return [];
  return items.slice(0, 100).flatMap((item): GitPullRequest[] => {
    if (typeof item !== "object" || item === null) return [];
    const record = item as Record<string, unknown>;
    const number = typeof record["number"] === "number" ? record["number"] : 0;
    if (number <= 0) return [];
    const author = record["author"] as Record<string, unknown> | null | undefined;
    const url = typeof record["url"] === "string" && record["url"].startsWith("https://") ? record["url"] : "";
    const s = (value: unknown, max: number): string => (typeof value === "string" ? clean(value, max) : "");
    return [{
      number,
      title: s(record["title"], 256),
      branch: s(record["headRefName"], 200),
      base: s(record["baseRefName"], 200),
      state: s(record["state"], 40) || "OPEN",
      draft: record["isDraft"] === true,
      author: s(author?.["login"], 120),
      url: clean(url, 400),
    }];
  });
}

/** Thông điệp git/gh cho người đọc: một vài dòng cuối có nghĩa, đã che token, ≤ 600 ký tự. */
export function gitMessage(stdout: string, stderr: string): string {
  const lines = `${stderr}\n${stdout}`.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "" && !/^hint:/i.test(line));
  return redactCredentials(clean(lines.slice(-6).join("\n"), 600));
}
