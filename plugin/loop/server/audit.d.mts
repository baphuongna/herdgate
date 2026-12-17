// dev.herdgate.loop — the cycle audit: the loop's guardrails ("no tag", "no version bump", "no token in output")
// against the git history of cfg.cwd. Read-only by construction; a git failure is not evidence of a violation.
export type AuditViolation =
  | { rule: "tag"; name: string }
  | { rule: "version-bump"; sha: string; subject: string }
  | { rule: "token"; sha: string | null; file: string | null; line: number };
export interface AuditWindow {
  ok: true;
  commits: { sha: string; subject: string }[];
  /** The tags created since the window opened, epoch milliseconds. */
  tags: { name: string; at: number }[];
  /** A token violation carries only the commit and the line: never the matched text. */
  violations: AuditViolation[];
  /** Token-looking lines in fixtures and prose, which the loop may hold. */
  skipped: number;
}
export interface AuditFailure { ok: false; error: string }
/** Audit the git window [since, until] of `cwd`; every failure is `{ ok: false, error }` with the error trimmed to 120 characters. */
export declare function auditWindow(window: { cwd: string; since: number | Date | string; until: number | Date | string }): AuditWindow | AuditFailure;
