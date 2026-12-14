"use client";

/*
 * Git > History (ticket 09, job 4). Layout borrowed from the base `commit-trail` screen (T3, read, not imported): one row
 * per commit with its short hash, subject, author and age. Dropped: the graph rail. Built from T2: base button, badge.
 * "Show more" reads the next 50 with `skip`; the pages are kept apart by their own query so one page never redraws another.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ageOf, shortHash } from "@/lib/client/git";
import type { DiffTarget } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { type GitCommit, readGitCommits } from "@/lib/protocol/git";
import { useGitQuery } from "@/ui/git/useGit";
import { ageText, type GitCtx, LoadGate } from "./git-common.tsx";

const PAGE = 50;

function Page({ ctx, skip, last, onMore, onOpenCommit }: { ctx: GitCtx; skip: number; last: boolean; onMore: () => void; onOpenCommit?: (target: DiffTarget) => void }) {
  const { t } = useT();
  const load = useGitQuery(ctx.path, "git.log", { limit: PAGE, skip }, readGitCommits, ctx.version);
  return (
    <LoadGate load={load}>
      {(commits: GitCommit[]) => (
        <>
          {commits.length === 0 && skip === 0 ? <li className="p-3 text-sm text-(--aui-muted)">{t("git.history.empty")}</li> : null}
          {commits.map((commit) => (
            <li key={commit.hash} data-testid={TESTID.git.commitRow} data-key={commit.hash} data-kind="commit" data-health="ok">
              <button
                type="button"
                title={t("git.history.openCommit")}
                onClick={() => onOpenCommit?.({ kind: "commit", hash: commit.hash, subject: commit.subject })}
                className="flex w-full items-baseline gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-(--aui-subtle) pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
              >
                <code className="shrink-0 font-mono text-xs text-(--aui-muted)">{shortHash(commit.hash)}</code>
                <span className="min-w-0 flex-1 truncate">{commit.subject || t("git.history.noSubject")}</span>
                {commit.refs.slice(0, 2).map((ref) => <Badge key={ref}>{ref}</Badge>)}
                <span className="hidden shrink-0 text-xs text-(--aui-muted) sm:inline">{commit.author}</span>
                <time className="shrink-0 text-xs tabular-nums text-(--aui-muted)">{ageText(t, ageOf(commit.at, Date.now()))}</time>
              </button>
            </li>
          ))}
          {last && commits.length === PAGE ? (
            <li className="p-3"><Button size="sm" variant="secondary" onClick={onMore} data-testid={TESTID.git.historyMore}>{t("git.history.more")}</Button></li>
          ) : null}
        </>
      )}
    </LoadGate>
  );
}

export function GitHistory({ ctx, onOpenDiff }: { ctx: GitCtx; onOpenDiff?: (target: DiffTarget) => void }) {
  const { t } = useT();
  const [pages, setPages] = useState(1);
  return (
    <ul aria-label={t("git.history.aria")} data-testid={TESTID.git.history} className="divide-y divide-(--aui-border)">
      {Array.from({ length: pages }, (_, index) => (
        <Page key={index} ctx={ctx} skip={index * PAGE} last={index === pages - 1} onMore={() => setPages((n) => n + 1)} onOpenCommit={onOpenDiff} />
      ))}
    </ul>
  );
}
