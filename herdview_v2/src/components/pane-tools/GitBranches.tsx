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
import { ConfirmGate, toast } from "@/components/kit";
import { branchProblem, type RepoRef, splitBranches } from "@/lib/client/git";
import { useHost } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { useT } from "@/lib/i18n";
import { type GitBranch, isBranchName, readGitBranches } from "@/lib/protocol/git";
import { useGitQuery } from "@/ui/git/useGit";
import { ActButton, type GitCtx, LoadGate } from "./git-common.tsx";

interface BranchRowProps {
  ctx: GitCtx;
  branch: GitBranch;
  currentBranch: GitBranch | null;
  onDelete: (branch: GitBranch) => void;
  onMerge: (branch: GitBranch) => void;
}

function BranchRow({ ctx, branch, currentBranch, onDelete, onMerge }: BranchRowProps) {
  const { t } = useT();
  const canMerge = !branch.current && currentBranch !== null && currentBranch.head !== "" && branch.head !== "";
  return (
    <li data-testid={TESTID.git.branchRow} data-key={branch.name} data-kind={branch.remote ? "remote" : "local"} data-health={branch.current ? "current" : "ok"} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{branch.remote ? `${branch.remote}/${branch.name}` : branch.name}</span>
      {branch.current ? <span data-testid={TESTID.git.branchCurrent}><Badge>{t("git.branches.current")}</Badge></span> : null}
      {branch.upstream && (branch.ahead > 0 || branch.behind > 0) ? <span className="text-xs tabular-nums text-(--aui-muted)">{t("git.aheadBehind", { ahead: branch.ahead, behind: branch.behind })}</span> : null}
      {!branch.current && !branch.remote ? (
        <>
          <ActButton ctx={ctx} label={t("git.branches.checkout")} testId={TESTID.git.branchCheckout} onPress={() => void ctx.act(branch.name, "git.checkout", { branch: branch.name })} />
          {canMerge ? (
            <ActButton ctx={ctx} variant="ghost" label={t("git.branches.merge", { target: currentBranch.name })} testId={TESTID.git.branchMerge} onPress={() => onMerge(branch)} />
          ) : null}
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
  currentBranch: GitBranch | null;
  onDelete: (branch: GitBranch) => void;
  onMerge: (branch: GitBranch) => void;
}

function BranchLists({ ctx, local, remote, currentBranch, onDelete, onMerge }: BranchListsProps) {
  const { t } = useT();
  const rowKey = (branch: GitBranch): string => `${branch.remote ?? ""}/${branch.name}`;
  const rows = (list: GitBranch[]) => list.map((branch) => <BranchRow key={rowKey(branch)} ctx={ctx} branch={branch} currentBranch={currentBranch} onDelete={onDelete} onMerge={onMerge} />);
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
  const { t } = useT();
  const load = useGitQuery(ctx.path, "git.branches", {}, readGitBranches, ctx.version);
  const draft = useNewBranchDraft();
  const [deleting, setDeleting] = useState<GitBranch | null>(null);
  const [force, setForce] = useState(false);
  const [merging, setMerging] = useState<GitBranch | null>(null);
  const [ffOnly, setFfOnly] = useState(true);
  const askDelete = (branch: GitBranch): void => { setForce(false); setDeleting(branch); };
  const askMerge = (branch: GitBranch): void => { setFfOnly(true); setMerging(branch); };

  return (
    <LoadGate load={load}>
      {(branches) => {
        const { local, remote } = splitBranches(branches);
        const currentBranch = local.find((b) => b.current) ?? null;
        return (
          <div data-testid={TESTID.git.branches} className="flex flex-col">
            <BranchLists ctx={ctx} local={local} remote={remote} currentBranch={currentBranch} onDelete={askDelete} onMerge={askMerge} />
            <NewBranchForm ctx={ctx} branches={branches} draft={draft} />
            <DeleteGate ctx={ctx} target={deleting} force={force} onForce={setForce} onClose={() => setDeleting(null)} />
            <ConfirmGate
              open={merging !== null && currentBranch !== null}
              onOpenChange={(open) => { if (!open) setMerging(null); }}
              title={t("git.branches.mergeTitle", { source: merging?.name ?? "", target: currentBranch?.name ?? "" })}
              description={t("git.branches.mergeBody", { source: merging?.name ?? "", target: currentBranch?.name ?? "" })}
              confirmLabel={t("git.branches.merge", { target: currentBranch?.name ?? "" })}
              onConfirm={async () => {
                if (!merging || !currentBranch) return;
                await ctx.act(
                  `merge-${merging.name}`,
                  "git.merge",
                  {
                    branch: merging.name,
                    ffOnly,
                    expectedTargetSha: currentBranch.head,
                    expectedSourceSha: merging.head,
                  },
                  t("git.branches.merged", { source: merging.name, target: currentBranch.name }),
                );
                setMerging(null);
              }}
            >
              <Checkbox label={t("git.branches.mergeFfOnly")} checked={ffOnly} onChange={(event) => setFfOnly(event.target.checked)} />
            </ConfirmGate>
          </div>
        );
      }}
    </LoadGate>
  );
}

/** The worktrees Herdr lists for this machine: create a linked worktree via Herdr, or remove a linked one. */
export function GitWorktrees({ ctx, repos, current, onChanged }: { ctx: GitCtx; repos: readonly RepoRef[]; current: string; onChanged?: () => void }) {
  const { t } = useT();
  const host = useHost();
  const [branch, setBranch] = useState("");
  const [base, setBase] = useState("");
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<RepoRef | null>(null);
  const [forceRemove, setForceRemove] = useState(false);

  const currentRepo = repos.find((r) => r.path === current) ?? null;

  const createWorktree = async (): Promise<void> => {
    if (!branch.trim() || creating) return;
    setCreating(true);
    try {
      await host.createTuiWorktree({
        cwd: current,
        branch: branch.trim(),
        ...(base.trim() ? { base: base.trim() } : {}),
        select: false,
      });
      toast({ tone: "ok", message: t("git.worktrees.created") });
      setBranch("");
      setBase("");
      onChanged?.();
    } catch (error) {
      notifyError(error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div data-testid={TESTID.git.worktrees} className="flex flex-col">
      <ul aria-label={t("git.worktrees.aria")} className="divide-y divide-(--aui-border)">
        {repos.map((repo) => {
          const removable = repo.isLinked && repo.path !== current && currentRepo !== null && repo.repoKey === currentRepo.repoKey;
          return (
            <li key={repo.path} data-testid={TESTID.git.worktreeRow} data-key={repo.path} data-kind={repo.isLinked ? "linked" : "main"} data-health={repo.path === current ? "current" : "ok"} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{repo.label}</span>
                  <Badge>{repo.branch ?? t("git.worktrees.detached")}</Badge>
                  {repo.path === current ? <Badge>{t("git.branches.current")}</Badge> : null}
                  {!repo.isLinked ? <span className="text-xs text-(--aui-muted)">{t("git.worktrees.main")}</span> : null}
                </span>
                <span className="truncate text-xs text-(--aui-muted)">{repo.path}</span>
              </div>
              {removable ? (
                <ActButton
                  ctx={ctx}
                  variant="ghost"
                  label={t("git.worktrees.remove")}
                  testId={TESTID.git.worktreeRemove}
                  onPress={() => { setForceRemove(false); setRemoving(repo); }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      <form
        className="flex flex-col gap-2 border-t border-(--aui-border) p-3"
        onSubmit={(event) => { event.preventDefault(); void createWorktree(); }}
      >
        <p className="m-0 text-xs font-medium text-(--aui-muted)">{t("git.worktrees.createTitle")}</p>
        <TextField label={t("git.worktrees.branch")} value={branch} onChange={(e) => setBranch(e.target.value)} />
        <TextField label={t("git.worktrees.base")} value={base} onChange={(e) => setBase(e.target.value)} />
        <div>
          <Button type="submit" size="sm" disabled={!ctx.canAct || creating || branch.trim() === ""} data-testid={TESTID.git.worktreeCreate}>
            {t("git.worktrees.create")}
          </Button>
        </div>
      </form>

      <ConfirmGate
        open={removing !== null}
        onOpenChange={(open) => { if (!open) setRemoving(null); }}
        title={t("git.worktrees.removeTitle")}
        description={t("git.worktrees.removeBody", { path: removing?.path ?? "" })}
        confirmLabel={t("git.worktrees.remove")}
        danger
        onConfirm={async () => {
          if (!removing) return;
          const ok = await ctx.act("worktree-remove", "git.worktreeRemove", { target: removing.path, force: forceRemove }, t("git.worktrees.removed"));
          setRemoving(null);
          if (ok) onChanged?.();
        }}
      >
        <Checkbox label={t("git.worktrees.force")} checked={forceRemove} onChange={(e) => setForceRemove(e.target.checked)} />
      </ConfirmGate>
    </div>
  );
}
