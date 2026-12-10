/*
 * Tab Worktrees: các worktree của repo đang chọn (Herdr liệt kê), tạo worktree mới (lệnh
 * `worktree.create` của Herdr, như "Mở trong worktree mới" của hộp New) và xoá worktree phụ
 * (`git.worktreeRemove` — adapter chỉ cho xoá worktree phụ cùng repo, không bao giờ checkout chính).
 */
import { useState } from "react";
import { ArrowRight, Ellipsis, Trash2 } from "lucide-react";
import { ConfirmDialog, Menu, Row, RowAction, type MenuGroup } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { useHost } from "@/lib/client/hosts";
import { isBranchName } from "@/lib/protocol/git";
import type { RepoRef } from "@/lib/client/git";
import { gitCall } from "./useGit";
import { Btn, ReadOnlyNote, useReport } from "./shared";

interface Props {
  path: string;
  trees: RepoRef[];
  canAct: boolean;
  busy: string | null;
  run: (label: string, task: () => Promise<unknown>) => Promise<unknown>;
  /** Danh sách worktree đổi: màn đọc lại và (sau khi xoá) chọn lại repo. */
  onChanged: () => void;
  onPick: (path: string) => void;
}

export function WorktreesTab({ path, trees, canAct, busy, run, onChanged, onPick }: Props) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const current = trees.find((tree) => tree.path === path);
  const siblings = trees.filter((tree) => tree.repoKey === current?.repoKey);
  const [remove, setRemove] = useState<RepoRef | null>(null);
  const [force, setForce] = useState(false);
  const [branch, setBranch] = useState("");
  const branchOk = branch.trim() === "" || isBranchName(branch.trim());
  const main = siblings.find((tree) => !tree.isLinked) ?? current;

  // A worktree listed on this machine is a row (kit Row) with its two verbs beside it, and a ⋯ menu that
  // carries the same verbs for a thumb — the shape Explorer's machine rows already use.
  const actionsOf = (tree: RepoRef): MenuGroup[] => [
    { entries: [{ label: t("git.worktrees.open"), icon: <ArrowRight size={13} aria-hidden="true" />, disabled: tree.path === path, onSelect: () => onPick(tree.path) }] },
    { entries: canAct && tree.isLinked && main ? [{ label: t("git.worktrees.remove"), icon: <Trash2 size={13} aria-hidden="true" />, danger: true, disabled: busy !== null, onSelect: () => { setForce(false); setRemove(tree); } }] : [] },
  ];

  return (
    <div className="hv-git-split" data-testid="git-worktrees">
      <div className="hv-git-side">
        <ul className="hv-git-rows" aria-label={t("git.worktrees.aria")} data-testid="git-worktree-list">
          {siblings.map((tree) => (
            <li key={tree.path}>
              <Row
                label={tree.label}
                selected={tree.path === path}
                state={tree.isLinked ? undefined : "done"}
                meta={[tree.isLinked ? "" : t("git.worktrees.main"), tree.branch ?? t("git.worktrees.detached"), tree.path].filter(Boolean).join(" · ")}
                onPick={() => onPick(tree.path)}
                testId="git-worktree-row"
                actions={(
                  <>
                    {tree.path !== path && (
                      <RowAction label={t("git.worktrees.open")} icon={<ArrowRight size={14} aria-hidden="true" />}
                        onSelect={() => onPick(tree.path)} testId="git-worktree-open" />
                    )}
                    <Menu
                      label={t("git.worktrees.actionsFor", { name: tree.label })}
                      groups={actionsOf(tree)}
                      trigger={({ triggerProps }) => (
                        <button {...triggerProps} type="button" className="hv-row__action" aria-label={t("git.worktrees.actionsFor", { name: tree.label })} data-testid="git-worktree-menu">
                          <Ellipsis size={14} aria-hidden="true" />
                        </button>
                      )}
                    />
                  </>
                )}
              />
            </li>
          ))}
        </ul>
      </div>
      <div className="hv-git-main">
        {canAct ? (
          <form className="hv-git-form" data-testid="git-new-worktree" onSubmit={(event) => {
            event.preventDefault();
            if (!branchOk || branch.trim() === "") return;
            void run("worktree", () => session.createTuiWorktree({ branch: branch.trim(), label: branch.trim() }))
              .then(() => { report.ok({}, t("git.worktrees.created")); setBranch(""); onChanged(); }, report.fail);
          }}>
            <h3 className="hv-git-heading">{t("git.worktrees.new")}</h3>
            <p className="hv-git-note">{t("git.worktrees.newHint")}</p>
            <label className="hv-git-label" htmlFor="hv-git-wt-branch">{t("git.worktrees.branch")}</label>
            <input id="hv-git-wt-branch" className="hv-git-input" value={branch} spellCheck={false} autoComplete="off" onChange={(event) => setBranch(event.target.value)} />
            {!branchOk && <p className="hv-git-problem">{t("git.branches.problem.invalid")}</p>}
            <Btn type="submit" tone="primary" busy={busy === "worktree"} disabled={busy !== null || !branchOk || branch.trim() === ""}>{t("git.worktrees.create")}</Btn>
          </form>
        ) : <ReadOnlyNote />}
      </div>
      <ConfirmDialog
        open={remove !== null}
        onOpenChange={(open) => { if (!open) setRemove(null); }}
        title={t("git.worktrees.removeTitle", { name: remove?.label ?? "" })}
        description={t("git.worktrees.removeBody", { path: remove?.path ?? "" })}
        confirmLabel={t("git.worktrees.remove")}
        danger
        onConfirm={async () => {
          if (!remove || !main) return;
          await run("remove", () => gitCall(session, "git.worktreeRemove", main.path, { target: remove.path, force }))
            .then((raw) => { report.ok(raw, t("git.worktrees.removed")); if (remove.path === path) onPick(main.path); onChanged(); }, report.fail);
          setRemove(null);
        }}
        testId="git-worktree-remove"
      >
        <label className="hv-git-check"><input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />{t("git.worktrees.force")}</label>
      </ConfirmDialog>
    </div>
  );
}
