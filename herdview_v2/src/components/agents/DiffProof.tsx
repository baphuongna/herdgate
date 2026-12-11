"use client";

/*
 * Diff proof (job 6): what the verified commit changed against where the request started — head / full / dirty / changed.
 *   head    = the pinned base and candidate SHAs, `full` = the whole `git.diffRange` text (cut at 256 KiB, said so),
 *   dirty   = the request's tree was dirty at the end (the diff is between two commits, not the working tree),
 *   changed = the host resolved other SHAs than the pair pinned here: nothing is drawn, "verify again".
 * Hand-built text view, and why: the base `inline-diff` compares two strings word by word and `diff-timeline` draws a
 * history of edits; neither renders a unified diff of a git range, so this is a coloured `<pre>` (gutter by line prefix).
 * The target rule (which worktree holds the branch) is `ui/agents/evidence/diff-proof.ts`, unchanged.
 */
import { Button } from "@tavrix/components/button";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT, type MessageKey } from "@/lib/i18n";
import { useDiffProofTarget } from "@/ui/agents/evidence/use-diff-proof";
import type { DiffProofReason } from "@/ui/agents/evidence/diff-proof";
import { useGitQuery } from "@/ui/git/useGit";
import { readDiffRange, type GitDiffRange } from "@/lib/protocol/git";
import type { SubagentReport } from "@/lib/protocol/subagents";

const REASON_KEY: Record<Exclude<DiffProofReason, "no_tree" | "no_candidate">, MessageKey> = {
  no_worktree: "ux.review.noWorktree", ambiguous_worktree: "ux.review.ambiguousWorktree", offline: "ux.review.offline",
};

const lineClass = (line: string): string =>
  line.startsWith("+") && !line.startsWith("+++") ? "text-(--aui-success)"
    : line.startsWith("-") && !line.startsWith("---") ? "text-(--aui-danger)"
      : line.startsWith("@@") ? "text-(--aui-muted)" : "";

function DiffBody({ path, baseSha, candidateSha, dirty }: { path: string; baseSha: string; candidateSha: string; dirty: boolean }) {
  const { t } = useT();
  const load = useGitQuery<GitDiffRange | null>(path, "git.diffRange", { baseSha, candidateSha }, readDiffRange, 0);
  const state = load.phase === "ready" ? (load.data === null ? "error" : load.data.candidateSha !== candidateSha || load.data.baseSha !== baseSha ? "changed" : "ready") : load.phase === "loading" ? "loading" : "error";
  return (
    <div className="flex flex-col gap-2" data-testid={TESTID.agents.diff} data-state={state}>
      <p className="m-0 text-xs text-(--aui-muted)" data-testid={TESTID.agents.diffState}>
        {t("ux.review.range", { base: baseSha.slice(0, 7), candidate: candidateSha.slice(0, 7) })}
      </p>
      {dirty && <p className="m-0 text-xs text-(--aui-warning)" data-testid={TESTID.agents.diffDirty}>{t("ux.review.dirtyEnd")}</p>}
      {state === "loading" && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.review.loading")}</p>}
      {state === "error" && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{t("ux.review.readError")}</p>}
      {state === "changed" && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{t("ux.review.changed")}</p>}
      {state === "ready" && load.phase === "ready" && load.data !== null && (
        <>
          {load.data.truncated && <p className="m-0 text-xs text-(--aui-warning)" data-testid={TESTID.agents.diffTruncated}>{t("ux.review.truncated")}</p>}
          <pre className="m-0 max-h-96 overflow-auto rounded-md bg-(--aui-subtle) p-2 text-xs leading-snug" data-testid={TESTID.agents.diffLines}>
            {load.data.text.split("\n").map((line, index) => <div key={index} className={lineClass(line)}>{line || " "}</div>)}
          </pre>
        </>
      )}
    </div>
  );
}

export function DiffProof({ report, requestId, workerId }: { report: SubagentReport; requestId: string; workerId: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const target = useDiffProofTarget({ requestId, workerId, tree: report.tree ?? null, verification: report.verification ?? null, active: true });
  const why = target !== null && !target.ok
    ? target.reason === "no_tree" ? t("ux.evidence.missing", { field: "tree" })
      : target.reason === "no_candidate" ? t("ux.evidence.missing", { field: "headSha" }) : t(REASON_KEY[target.reason])
    : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={target === null || !target.ok} aria-expanded={open} data-testid={TESTID.agents.diffOpen} onClick={() => setOpen(!open)}>
          {t("ux.review.inspect")}
        </Button>
        {why !== null && <span className="text-xs text-(--aui-muted)">{why}</span>}
      </div>
      {open && target !== null && target.ok && (
        <DiffBody path={target.path} baseSha={target.baseSha} candidateSha={target.candidateSha} dirty={report.tree?.dirtyAtEnd === true} />
      )}
    </div>
  );
}
