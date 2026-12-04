/*
 * Tab Worktrees: các worktree của repo đang chọn (Herdr liệt kê), tạo worktree mới (lệnh
 * `worktree.create` của Herdr, như "Mở trong worktree mới" của hộp New) và xoá worktree phụ
 * (`git.worktreeRemove` — adapter chỉ cho xoá worktree phụ cùng repo, không bao giờ checkout chính).
 */
import { useState } from "react";
import { ConfirmDialog } from "@/components/kit";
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
  return (
    <div className="hv-git-split" data-testid="git-worktrees">
      <div className="hv-git-side">
        <ul className="hv-git-list">
          {siblings.map((tree) => (
            <li key={tree.path} className="hv-git-item" data-current={tree.path === path || undefined}>
              <span className="hv-git-item__main">
                <button type="button" className="hv-git-link" onClick={() => onPick(tree.path)}>{tree.label}</button>
                {!tree.isLinked && <span className="hv-git-ref">{t("git.worktrees.main")}</span>}
              </span>
              <span className="hv-git-dir">{[tree.branch ?? t("git.worktrees.detached"), tree.path].join(" · ")}</span>
              {canAct && tree.isLinked && main && (
                <Btn tone="danger" disabled={busy !== null} onClick={() => { setForce(false); setRemove(tree); }}>{t("git.worktrees.remove")}</Btn>
              )}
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
