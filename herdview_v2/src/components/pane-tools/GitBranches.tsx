"use client";

/*
 * Git > Branches and Worktrees (ticket 09, job 5). Layout borrowed from the base `branch-switcher` screen (T3, read, not
 * imported): local branches first (the current one marked), remote ones after, a new-branch form. Dropped: merge (it needs
 * both full SHAs and is not one of the six jobs). Built from T2: base button, badge, text-field, checkbox; kit ConfirmGate.
 * Switching reflects at once: the write bumps the version, so the branch list, the status and the worktree list read again.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { branchProblem, type RepoRef, splitBranches } from "@/lib/client/git";
import { useT } from "@/lib/i18n";
import { type GitBranch, isBranchName, readGitBranches } from "@/lib/protocol/git";
import { useGitQuery } from "@/ui/git/useGit";
import { ActButton, type GitCtx, LoadGate } from "./git-common.tsx";

export function GitBranches({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  const load = useGitQuery(ctx.path, "git.branches", {}, readGitBranches, ctx.version);
  const [name, setName] = useState("");
  const [switchToIt, setSwitchToIt] = useState(true);
  const [deleting, setDeleting] = useState<GitBranch | null>(null);
  const [force, setForce] = useState(false);

  return (
    <LoadGate load={load}>
      {(branches) => {
        const { local, remote } = splitBranches(branches);
        const problem = branchProblem(name, branches, isBranchName);
        const row = (branch: GitBranch) => (
          <li key={`${branch.remote ?? ""}/${branch.name}`} data-testid={TESTID.git.branchRow} data-key={branch.name} data-kind={branch.remote ? "remote" : "local"} data-health={branch.current ? "current" : "ok"} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{branch.remote ? `${branch.remote}/${branch.name}` : branch.name}</span>
            {branch.current ? <span data-testid={TESTID.git.branchCurrent}><Badge>{t("git.branches.current")}</Badge></span> : null}
            {branch.upstream && (branch.ahead > 0 || branch.behind > 0) ? <span className="text-xs tabular-nums text-(--aui-muted)">{t("git.aheadBehind", { ahead: branch.ahead, behind: branch.behind })}</span> : null}
            {!branch.current && !branch.remote ? (
              <>
                <ActButton ctx={ctx} label={t("git.branches.checkout")} testId={TESTID.git.branchCheckout} onPress={() => void ctx.act(branch.name, "git.checkout", { branch: branch.name })} />
                <ActButton ctx={ctx} variant="ghost" label={t("git.branches.delete")} testId={TESTID.git.branchDelete} onPress={() => { setForce(false); setDeleting(branch); }} />
              </>
            ) : null}
          </li>
        );
        return (
          <div data-testid={TESTID.git.branches} className="flex flex-col">
            <section aria-label={t("git.branches.aria")}>
              <h3 className="px-3 py-1.5 text-xs font-medium text-(--aui-muted)">{t("git.branches.local")}</h3>
              {local.length === 0 ? <p className="px-3 py-2 text-sm text-(--aui-muted)">{t("git.branches.empty")}</p> : <ul className="divide-y divide-(--aui-border)">{local.map(row)}</ul>}
              {remote.length > 0 ? (
                <>
                  <h3 className="px-3 py-1.5 text-xs font-medium text-(--aui-muted)">{t("git.branches.remote")}</h3>
                  <ul className="divide-y divide-(--aui-border)">{remote.map(row)}</ul>
                </>
              ) : null}
            </section>
            <form className="flex flex-col gap-2 border-t border-(--aui-border) p-3" onSubmit={(event) => {
              event.preventDefault();
              if (problem !== null) return;
              void ctx.act(name, "git.branchCreate", { name: name.trim(), checkout: switchToIt }, t("git.branches.created")).then((ok) => { if (ok) setName(""); });
            }}>
              <TextField label={t("git.branches.new")} value={name} onChange={(event) => setName(event.target.value)} error={name !== "" && problem ? t(`git.branches.problem.${problem}`) : undefined} data-testid={TESTID.git.branchName} />
              <Checkbox label={t("git.branches.switchToIt")} checked={switchToIt} onChange={(event) => setSwitchToIt(event.target.checked)} />
              <div><Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null || problem !== null} data-testid={TESTID.git.branchCreate}>{t("git.branches.create")}</Button></div>
            </form>
            <ConfirmGate
              open={deleting !== null}
              onOpenChange={(open) => { if (!open) setDeleting(null); }}
              title={t("git.branches.deleteTitle", { name: deleting?.name ?? "" })}
              description={t("git.branches.deleteBody")}
              confirmLabel={t("git.branches.delete")}
              danger
              onConfirm={async () => { if (deleting) await ctx.act(deleting.name, "git.branchDelete", { name: deleting.name, force }, t("git.branches.deleted")); }}
            >
              <Checkbox label={t("git.branches.force")} checked={force} onChange={(event) => setForce(event.target.checked)} />
            </ConfirmGate>
          </div>
        );
      }}
    </LoadGate>
  );
}

/** The worktrees Herdr lists for this machine; the one this tab works on is marked. */
export function GitWorktrees({ repos, current }: { repos: readonly RepoRef[]; current: string }) {
  const { t } = useT();
  return (
    <ul aria-label={t("git.worktrees.aria")} data-testid={TESTID.git.worktrees} className="divide-y divide-(--aui-border)">
      {repos.map((repo) => (
        <li key={repo.path} data-testid={TESTID.git.worktreeRow} data-key={repo.path} data-kind={repo.isLinked ? "linked" : "main"} data-health={repo.path === current ? "current" : "ok"} className="flex flex-col px-3 py-2 text-sm">
          <span className="flex items-center gap-2">
            <span className="font-medium">{repo.label}</span>
            <Badge>{repo.branch ?? t("git.worktrees.detached")}</Badge>
            {repo.path === current ? <Badge>{t("git.branches.current")}</Badge> : null}
            {!repo.isLinked ? <span className="text-xs text-(--aui-muted)">{t("git.worktrees.main")}</span> : null}
          </span>
          <span className="truncate text-xs text-(--aui-muted)">{repo.path}</span>
        </li>
      ))}
    </ul>
  );
}
