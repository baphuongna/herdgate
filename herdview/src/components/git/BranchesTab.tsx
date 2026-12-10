/*
 * Tab Branches: nhánh local và remote (`tree-view` của book), các thao tác trên nhánh chọn
 * (chuyển, merge vào nhánh hiện tại, xoá) và ô tạo nhánh mới; cuối tab là stash.
 *
 * Ví dụ: chọn "feat/x" → Merge → git.merge {branch:"feat/x"} → xung đột thì lời git ("CONFLICT …")
 *   hiện trong toast và tab Changes thấy nhóm Xung đột + nút Huỷ merge.
 */
import { useState } from "react";
import { Check, Ellipsis, GitMerge, Trash2 } from "lucide-react";
import { ConfirmDialog, Empty, Menu, Row, RowAction, SectionHeader, type MenuGroup } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { branchProblem, splitBranches } from "@/lib/client/git";
import { isBranchName, readGitBranches, readGitStashes, type GitBranch } from "@/lib/protocol/git";
import { gitCall, useGitQuery } from "./useGit";
import { Btn, Loaded, ReadOnlyNote, useAge, useReport } from "./shared";
import { useHost } from "@/lib/client/hosts";

interface Props {
  path: string;
  canAct: boolean;
  version: number;
  busy: string | null;
  run: (label: string, task: () => Promise<unknown>) => Promise<unknown>;
}

export function BranchesTab(props: Props) {
  const { t } = useT();
  const load = useGitQuery(props.path, "git.branches", {}, readGitBranches, props.version);
  return (
    <div className="hv-git-split" data-testid="git-branches">
      <Loaded load={load} testId="git-branches">
        {(branches) => <Branches {...props} branches={branches} />}
      </Loaded>
      <section className="hv-git-side" aria-label={t("git.stash.title")}>
        <Stashes {...props} />
      </section>
    </div>
  );
}

function Branches({ path, canAct, busy, run, branches }: Props & { branches: GitBranch[] }) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const age = useAge();
  const { local, remote } = splitBranches(branches);
  const [picked, setPicked] = useState<string | null>(null);
  const [remove, setRemove] = useState<GitBranch | null>(null);
  const [force, setForce] = useState(false);
  const [merge, setMerge] = useState<{ source: GitBranch; target: GitBranch } | null>(null);
  const [allowMergeCommit, setAllowMergeCommit] = useState(false);
  const current = branches.find((branch) => branch.current) ?? null;
  const selected = branches.find((branch) => branch.name === picked) ?? null;
  const doIt = (label: string, method: "git.checkout" | "git.merge", params: Record<string, unknown>) =>
    void run(label, () => gitCall(session, method, path, params)).then((raw) => report.ok(raw, label), report.fail);

  // A branch is a row (kit Row: 26 px fine / 40 px coarse, one button); its actions are siblings of that
  // button, never nested inside it (RowAction), and a ⋯ menu carries the rest for a thumb (§14 A4).
  const actionsOf = (branch: GitBranch): MenuGroup[] => {
    const switchable = !branch.current && branch.remote === null;
    return [
      {
        entries: [
          switchable ? { label: t("git.branches.checkout"), icon: <Check size={13} aria-hidden="true" />, disabled: busy !== null, onSelect: () => doIt(t("git.branches.checkout"), "git.checkout", { branch: branch.name }) } : null,
          !branch.current && current ? { label: t("git.branches.merge"), icon: <GitMerge size={13} aria-hidden="true" />, disabled: busy !== null, onSelect: () => { setAllowMergeCommit(false); setMerge({ source: branch, target: current }); } } : null,
        ],
      },
      {
        entries: switchable ? [{ label: t("git.branches.delete"), icon: <Trash2 size={13} aria-hidden="true" />, danger: true, disabled: busy !== null, onSelect: () => { setForce(false); setRemove(branch); } }] : [],
      },
    ];
  };

  const rowOf = (branch: GitBranch) => (
    <li key={branch.name}>
      <Row
        label={branch.name}
        selected={picked === branch.name}
        // The word goes into the row's own second reading: Row's glyph words are the pane lanes, and "done"
        // for the branch you are on would be a different sentence than "current".
        meta={[branch.current ? t("git.branches.current") : "", branch.ahead || branch.behind ? t("git.aheadBehind", { ahead: branch.ahead, behind: branch.behind }) : "", age(branch.at)].filter(Boolean).join(" \u00b7 ")}
        onPick={() => setPicked(branch.name)}
        testId="git-branch-row"
        actions={canAct && !branch.current && branch.remote === null ? (
          <>
            <RowAction label={t("git.branches.checkout")} icon={<Check size={14} aria-hidden="true" />}
              onSelect={() => doIt(t("git.branches.checkout"), "git.checkout", { branch: branch.name })} testId="git-branch-checkout" />
            <Menu
              label={t("git.branches.actionsFor", { name: branch.name })}
              groups={actionsOf(branch)}
              trigger={({ triggerProps }) => (
                <button {...triggerProps} type="button" className="hv-row__action" aria-label={t("git.branches.actionsFor", { name: branch.name })} data-testid="git-branch-menu">
                  <Ellipsis size={14} aria-hidden="true" />
                </button>
              )}
            />
          </>
        ) : undefined}
      />
    </li>
  );

  return (
    <div className="hv-git-side">
      {branches.length === 0 ? <Empty message={t("git.branches.empty")} /> : (
        <>
          <SectionHeader label={t("git.branches.local")} count={local.length} testId="git-branches-local" />
          <ul className="hv-git-rows" role="list" aria-label={t("git.branches.local")} data-testid="git-branch-list">{local.map(rowOf)}</ul>
          {remote.length > 0 && (
            <>
              <SectionHeader label={t("git.branches.remote")} count={remote.length} testId="git-branches-remote" />
              <ul className="hv-git-rows" role="list" aria-label={t("git.branches.remote")}>{remote.map(rowOf)}</ul>
            </>
          )}
        </>
      )}
      {selected?.subject && <p className="hv-git-note">{selected.subject}</p>}
      {canAct ? <NewBranch path={path} branches={branches} busy={busy} run={run} /> : <ReadOnlyNote />}
      <ConfirmDialog
        open={merge !== null}
        onOpenChange={(open) => { if (!open) setMerge(null); }}
        title={t("git.branches.mergeTitle", { source: merge?.source.name ?? "", target: merge?.target.name ?? "" })}
        description={t("git.branches.mergeBody", { source: merge?.source.head.slice(0, 7) ?? "", target: merge?.target.head.slice(0, 7) ?? "" })}
        confirmLabel={t("git.branches.merge")}
        onConfirm={async () => {
          if (!merge) return;
          await run("merge", () => gitCall(session, "git.merge", path, { branch: merge.source.name, expectedTargetSha: merge.target.head, expectedSourceSha: merge.source.head, ffOnly: !allowMergeCommit })).then((raw) => report.ok(raw, t("git.branches.merge")), report.fail);
          setMerge(null);
        }}
        testId="git-branch-merge"
      >
        <p title={merge?.source.head}>{merge?.source.head}</p><p title={merge?.target.head}>{merge?.target.head}</p>
        <label className="hv-git-check"><input type="checkbox" checked={allowMergeCommit} onChange={(event) => setAllowMergeCommit(event.target.checked)} />{t("git.branches.allowMergeCommit")}</label>
      </ConfirmDialog>
      <ConfirmDialog
        open={remove !== null}
        onOpenChange={(open) => { if (!open) setRemove(null); }}
        title={t("git.branches.deleteTitle", { name: remove?.name ?? "" })}
        description={t("git.branches.deleteBody")}
        confirmLabel={t("git.branches.delete")}
        danger
        onConfirm={async () => {
          if (!remove) return;
          await run("delete", () => gitCall(session, "git.branchDelete", path, { name: remove.name, force })).then((raw) => report.ok(raw, t("git.branches.deleted")), report.fail);
          setRemove(null);
          setPicked(null);
        }}
        testId="git-branch-delete"
      >
        <label className="hv-git-check"><input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />{t("git.branches.force")}</label>
      </ConfirmDialog>
    </div>
  );
}

function NewBranch({ path, branches, busy, run }: Pick<Props, "path" | "busy" | "run"> & { branches: GitBranch[] }) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const [name, setName] = useState("");
  const [checkout, setCheckout] = useState(true);
  const problem = branchProblem(name, branches, isBranchName);
  return (
    <form className="hv-git-form" data-testid="git-new-branch" onSubmit={(event) => {
      event.preventDefault();
      if (problem) return;
      void run("branch", () => gitCall(session, "git.branchCreate", path, { name: name.trim(), checkout })).then((raw) => { report.ok(raw, t("git.branches.created")); setName(""); }, report.fail);
    }}>
      <label className="hv-git-label" htmlFor="hv-git-branch">{t("git.branches.new")}</label>
      <input id="hv-git-branch" className="hv-git-input" value={name} autoComplete="off" spellCheck={false} placeholder="feat/…" onChange={(event) => setName(event.target.value)} />
      {name !== "" && problem && problem !== "empty" && <p className="hv-git-problem">{t(`git.branches.problem.${problem}`)}</p>}
      <label className="hv-git-check"><input type="checkbox" checked={checkout} onChange={(event) => setCheckout(event.target.checked)} />{t("git.branches.switchToIt")}</label>
      <Btn type="submit" tone="primary" busy={busy === "branch"} disabled={busy !== null || problem !== null}>{t("git.branches.create")}</Btn>
    </form>
  );
}

function Stashes({ path, canAct, version, busy, run }: Props) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const age = useAge();
  const load = useGitQuery(path, "git.stashes", {}, readGitStashes, version);
  const [message, setMessage] = useState("");
  const [untracked, setUntracked] = useState(true);
  const [drop, setDrop] = useState<number | null>(null);
  const stashAct = (label: string, method: "git.stashApply" | "git.stashPop", index: number) =>
    void run(label, () => gitCall(session, method, path, { index })).then((raw) => report.ok(raw, label), report.fail);
  return (
    <div data-testid="git-stash">
      <h3 className="hv-git-heading">{t("git.stash.title")}</h3>
      <Loaded load={load} testId="git-stash">
        {(stashes) => stashes.length === 0 ? <p className="hv-git-note">{t("git.stash.empty")}</p> : (
          <ul className="hv-git-list">
            {stashes.map((stash) => (
              <li key={stash.index} className="hv-git-item">
                <span className="hv-git-item__main">{stash.message || `stash@{${stash.index}}`}</span>
                <span className="hv-git-dir">{age(stash.at)}</span>
                {canAct && (
                  <span className="hv-git-row">
                    <Btn disabled={busy !== null} onClick={() => stashAct(t("git.stash.apply"), "git.stashApply", stash.index)}>{t("git.stash.apply")}</Btn>
                    <Btn disabled={busy !== null} onClick={() => stashAct(t("git.stash.pop"), "git.stashPop", stash.index)}>{t("git.stash.pop")}</Btn>
                    <Btn tone="danger" disabled={busy !== null} onClick={() => setDrop(stash.index)}>{t("git.stash.drop")}</Btn>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      {canAct && (
        <form className="hv-git-form" onSubmit={(event) => {
          event.preventDefault();
          void run("stash", () => gitCall(session, "git.stashPush", path, { message: message.trim() || undefined, untracked })).then((raw) => { report.ok(raw, t("git.stash.saved")); setMessage(""); }, report.fail);
        }}>
          <label className="hv-git-label" htmlFor="hv-git-stash">{t("git.stash.message")}</label>
          <input id="hv-git-stash" className="hv-git-input" value={message} onChange={(event) => setMessage(event.target.value)} />
          <label className="hv-git-check"><input type="checkbox" checked={untracked} onChange={(event) => setUntracked(event.target.checked)} />{t("git.stash.untracked")}</label>
          <Btn type="submit" busy={busy === "stash"} disabled={busy !== null}>{t("git.stash.save")}</Btn>
        </form>
      )}
      <ConfirmDialog
        open={drop !== null}
        onOpenChange={(open) => { if (!open) setDrop(null); }}
        title={t("git.stash.dropTitle")}
        description={t("git.stash.dropBody")}
        confirmLabel={t("git.stash.drop")}
        danger
        onConfirm={async () => {
          if (drop === null) return;
          await run("drop", () => gitCall(session, "git.stashDrop", path, { index: drop })).then((raw) => report.ok(raw, t("git.stash.dropped")), report.fail);
          setDrop(null);
        }}
        testId="git-stash-drop"
      />
    </div>
  );
}
