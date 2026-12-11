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

interface BranchRowProps {
  ctx: GitCtx;
  branch: GitBranch;
  onDelete: (branch: GitBranch) => void;
}

function BranchRow({ ctx, branch, onDelete }: BranchRowProps) {
  const { t } = useT();
  return (
    <li data-testid={TESTID.git.branchRow} data-key={branch.name} data-kind={branch.remote ? "remote" : "local"} data-health={branch.current ? "current" : "ok"} className="flex items-center gap-2 px-3 py-1.5 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{branch.remote ? `${branch.remote}/${branch.name}` : branch.name}</span>
      {branch.current ? <span data-testid={TESTID.git.branchCurrent}><Badge>{t("git.branches.current")}</Badge></span> : null}
      {branch.upstream && (branch.ahead > 0 || branch.behind > 0) ? <span className="text-xs tabular-nums text-(--aui-muted)">{t("git.aheadBehind", { ahead: branch.ahead, behind: branch.behind })}</span> : null}
      {!branch.current && !branch.remote ? (
        <>
          <ActButton ctx={ctx} label={t("git.branches.checkout")} testId={TESTID.git.branchCheckout} onPress={() => void ctx.act(branch.name, "git.checkout", { branch: branch.name })} />
          <ActButton ctx={ctx} variant="ghost" label={t("git.branches.delete")} testId={TESTID.git.branchDelete} onPress={() => onDelete(branch)} />
        </>
      ) : null}
    </li>
  );
}

interface BranchListsProps {
  ctx: GitCtx;
  local: GitBranch[];
  remote: GitBranch[];
  onDelete: (branch: GitBranch) => void;
}

function BranchLists({ ctx, local, remote, onDelete }: BranchListsProps) {
  const { t } = useT();
  const rowKey = (branch: GitBranch): string => `${branch.remote ?? ""}/${branch.name}`;
  const rows = (list: GitBranch[]) => list.map((branch) => <BranchRow key={rowKey(branch)} ctx={ctx} branch={branch} onDelete={onDelete} />);
  return (
    <section aria-label={t("git.branches.aria")}>
      <h3 className="px-3 py-1.5 text-xs font-medium text-(--aui-muted)">{t("git.branches.local")}</h3>
      {local.length === 0 ? <p className="px-3 py-2 text-sm text-(--aui-muted)">{t("git.branches.empty")}</p> : <ul className="divide-y divide-(--aui-border)">{rows(local)}</ul>}
      {remote.length > 0 ? (
        <>
          <h3 className="px-3 py-1.5 text-xs font-medium text-(--aui-muted)">{t("git.branches.remote")}</h3>
          <ul className="divide-y divide-(--aui-border)">{rows(remote)}</ul>
        </>
      ) : null}
    </section>
  );
}

/** The new-branch draft lives above LoadGate so a re-read never wipes the typed name. */
function useNewBranchDraft() {
  const [name, setName] = useState("");
  const [switchToIt, setSwitchToIt] = useState(true);
  return { name, setName, switchToIt, setSwitchToIt };
}

type NewBranchDraft = ReturnType<typeof useNewBranchDraft>;

interface NewBranchFormProps {
  ctx: GitCtx;
  branches: GitBranch[];
  draft: NewBranchDraft;
}

function NewBranchForm({ ctx, branches, draft }: NewBranchFormProps) {
  const { t } = useT();
  const { name, setName, switchToIt, setSwitchToIt } = draft;
  const problem = branchProblem(name, branches, isBranchName);
  const submit = (): void => {
    if (problem !== null) return;
    void ctx.act(name, "git.branchCreate", { name: name.trim(), checkout: switchToIt }, t("git.branches.created")).then((ok) => { if (ok) setName(""); });
  };
  return (
    <form className="flex flex-col gap-2 border-t border-(--aui-border) p-3" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <TextField label={t("git.branches.new")} value={name} onChange={(event) => setName(event.target.value)} error={name !== "" && problem ? t(`git.branches.problem.${problem}`) : undefined} data-testid={TESTID.git.branchName} />
      <Checkbox label={t("git.branches.switchToIt")} checked={switchToIt} onChange={(event) => setSwitchToIt(event.target.checked)} />
      <div><Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null || problem !== null} data-testid={TESTID.git.branchCreate}>{t("git.branches.create")}</Button></div>
    </form>
  );
}

interface DeleteGateProps {
  ctx: GitCtx;
  target: GitBranch | null;
  force: boolean;
  onForce: (force: boolean) => void;
  onClose: () => void;
}

function DeleteGate({ ctx, target, force, onForce, onClose }: DeleteGateProps) {
  const { t } = useT();
  return (
    <ConfirmGate
      open={target !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t("git.branches.deleteTitle", { name: target?.name ?? "" })}
      description={t("git.branches.deleteBody")}
      confirmLabel={t("git.branches.delete")}
      danger
      onConfirm={async () => { if (target) await ctx.act(target.name, "git.branchDelete", { name: target.name, force }, t("git.branches.deleted")); }}
    >
      <Checkbox label={t("git.branches.force")} checked={force} onChange={(event) => onForce(event.target.checked)} />
    </ConfirmGate>
  );
}

export function GitBranches({ ctx }: { ctx: GitCtx }) {
  const load = useGitQuery(ctx.path, "git.branches", {}, readGitBranches, ctx.version);
  const draft = useNewBranchDraft();
  const [deleting, setDeleting] = useState<GitBranch | null>(null);
  const [force, setForce] = useState(false);
  const askDelete = (branch: GitBranch): void => { setForce(false); setDeleting(branch); };

  return (
    <LoadGate load={load}>
      {(branches) => {
        const { local, remote } = splitBranches(branches);
        return (
          <div data-testid={TESTID.git.branches} className="flex flex-col">
            <BranchLists ctx={ctx} local={local} remote={remote} onDelete={askDelete} />
            <NewBranchForm ctx={ctx} branches={branches} draft={draft} />
            <DeleteGate ctx={ctx} target={deleting} force={force} onForce={setForce} onClose={() => setDeleting(null)} />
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
