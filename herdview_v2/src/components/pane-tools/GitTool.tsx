"use client";

/*
 * Git pane tool (ticket 09, six jobs). Layout borrowed from the base `git-panel` screen (T3, read, not imported): a header
 * with the repository and branch, five tabs (Changes, History, Branches, Sync, Worktrees), one panel at a time.
 * Built from T2: base segmented-control (tabs), badge, button. The panels live beside this file.
 * The repo is the worktree whose path holds the pane's cwd (`repoForCwd`); a cwd outside any repo says so.
 */
import { Badge } from "@tavrix/components/badge";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { repoForCwd } from "@/lib/client/git";
import { useHost, useSession } from "@/lib/client/hosts";
import type { DiffTarget } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { useGitRepos } from "@/ui/git/useGit";
import { GitBranches, GitWorktrees } from "./GitBranches.tsx";
import { GitChanges } from "./GitChanges.tsx";
import { LoadGate, useGitCtx } from "./git-common.tsx";
import { GitHistory } from "./GitHistory.tsx";
import { GitRemote } from "./GitRemote.tsx";
import { GitStashes } from "./GitStashes.tsx";

type GitTab = "changes" | "history" | "branches" | "stashes" | "sync" | "worktrees";
const TABS: readonly GitTab[] = ["changes", "history", "branches", "stashes", "sync", "worktrees"];

function GitBody({
  path,
  repos,
  onReposChanged,
  onOpenDiff,
}: {
  path: string;
  repos: Parameters<typeof GitWorktrees>[0]["repos"];
  onReposChanged: () => void;
  onOpenDiff?: (root: string, target: DiffTarget) => void;
}) {
  const { t } = useT();
  const ctx = useGitCtx(path);
  const [tab, setTab] = useState<GitTab>("changes");
  const label = repos.find((repo) => repo.path === path);
  const openDiff = onOpenDiff ? (target: DiffTarget) => onOpenDiff(path, target) : undefined;
  return (
    <div data-testid={TESTID.git.tool} className="flex h-full min-h-0 flex-col bg-(--aui-side) text-(--aui-text)">
      <header className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) px-3 py-2 text-sm">
        <span data-testid={TESTID.git.repo} className="font-medium text-(--aui-ink)">{label?.repoName ?? path}</span>
        {label?.branch ? <Badge>{label.branch}</Badge> : null}
        {!ctx.canAct ? <span className="text-xs text-(--aui-muted)">{t("git.readOnly")}</span> : null}
      </header>
      <div className="border-b border-(--aui-border) px-2 py-1" data-testid={TESTID.git.tabs}>
        <SegmentedControl
          kind="tabs"
          variant="underline"
          size="sm"
          className="w-full"
          aria-label={t("git.tabs")}
          value={tab}
          onChange={(value) => setTab(value as GitTab)}
          options={TABS.map((id) => ({ value: id, label: t(`git.tab.${id}` as "git.tab.sync") }))}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "changes" ? <GitChanges ctx={ctx} onOpenDiff={openDiff} /> : null}
        {tab === "history" ? <GitHistory ctx={ctx} onOpenDiff={openDiff} /> : null}
        {tab === "branches" ? <GitBranches ctx={ctx} /> : null}
        {tab === "stashes" ? <GitStashes ctx={ctx} /> : null}
        {tab === "sync" ? <GitRemote ctx={ctx} /> : null}
        {tab === "worktrees" ? <GitWorktrees ctx={ctx} repos={repos} current={path} onChanged={onReposChanged} /> : null}
      </div>
    </div>
  );
}

export function GitTool({ cwd, onOpenDiff }: { cwd: string; onOpenDiff?: (root: string, target: DiffTarget) => void }) {
  const { t } = useT();
  const state = useSession();
  const online = state.status === "online";
  useHost();
  const [repoVersion, setRepoVersion] = useState(0);
  const repos = useGitRepos(online, repoVersion);
  const notice = useMemo(() => (online ? null : t("git.offline")), [online, t]);
  if (notice) return <p role="status" className="p-3 text-sm text-(--aui-muted)">{notice}</p>;
  return (
    <LoadGate load={repos}>
      {(list) => {
        const path = repoForCwd(list, cwd);
        if (path === null) return <div role="status" className="p-3 text-sm"><p className="font-medium">{t("git.notRepo")}</p><p className="text-(--aui-muted)">{t("git.notRepoHint")}</p></div>;
        return <GitBody path={path} repos={list} onReposChanged={() => setRepoVersion((n) => n + 1)} onOpenDiff={onOpenDiff} />;
      }}
    </LoadGate>
  );
}
