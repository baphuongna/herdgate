/*
 * Tab Changes: file đã đổi (cây `tree-view` của book, nhóm Xung đột / Đã stage / Thay đổi), diff
 * của file chọn (`code-block` của book, dòng thêm được tô), và ô commit.
 *
 * Ví dụ: chọn "work:src/a.ts" → git.diff {file:"src/a.ts"} → CodeBlock; bấm Stage → git.stage
 *   {files:["src/a.ts"]} → toast → status đọc lại → dòng chuyển sang nhóm "Đã stage".
 */
import { useState } from "react";
import { TreeView, type TreeNode } from "@tavrix/components/tree-view/index";
import "@tavrix/components/tree-view/index.css";
import { CodeBlock } from "@tavrix/components/code-block/index";
import "@tavrix/components/code-block/index.css";
import { ChangeStat, ConfirmDialog, Empty } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { addedLines, changeGroups, commitProblem, diffStat, parseChangeId, splitPath, type ChangeRow } from "@/lib/client/git";
import { readGitText, type GitStatus } from "@/lib/protocol/git";
import { gitCall, useGitQuery } from "./useGit";
import { Btn, Loaded, ReadOnlyNote, useReport } from "./shared";
import { useHost } from "@/lib/client/hosts";

interface Props {
  path: string;
  status: GitStatus;
  canAct: boolean;
  version: number;
  busy: string | null;
  run: (label: string, task: () => Promise<unknown>) => Promise<unknown>;
}

export function ChangesTab({ path, status, canAct, version, busy, run }: Props) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const groups = changeGroups(status);
  const rows = groups.flatMap((group) => group.rows);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === picked) ?? rows[0] ?? null;
  const [discard, setDiscard] = useState<ChangeRow | null>(null);

  const act = (label: string, method: "git.stage" | "git.unstage", files: string[] | "all") =>
    run(label, () => gitCall(session, method, path, { files })).then((raw) => report.ok(raw, label), report.fail);

  const items: TreeNode[] = groups.map((group) => ({
    id: `group:${group.side}`,
    label: t(`git.changes.${group.side}`),
    meta: <span className="hv-git-count">{group.rows.length}</span>,
    children: group.rows.map((row) => {
      const { name, dir } = splitPath(row.file);
      return {
        id: row.id,
        label: name,
        icon: <span className="hv-git-code" data-code={row.code} aria-label={t(`git.code.${row.code === "?" ? "untracked" : row.code}`)}>{row.code}</span>,
        ...(dir || row.from ? { meta: <span className="hv-git-dir">{row.from ? t("git.changes.from", { from: row.from }) : dir}</span> } : {}),
      };
    }),
  }));

  return (
    <div className="hv-git-split" data-testid="git-changes">
      <div className="hv-git-side">
        {status.merging && (
          <div className="hv-git-banner" role="status">
            <span>{t("git.changes.merging")}</span>
            {canAct && <Btn tone="danger" busy={busy === "abort"} disabled={busy !== null}
              onClick={() => void run("abort", () => gitCall(session, "git.mergeAbort", path)).then((raw) => report.ok(raw, t("git.changes.abortDone")), report.fail)}>{t("git.changes.abort")}</Btn>}
          </div>
        )}
        {rows.length === 0 ? (
          <Empty message={t("git.changes.clean")} testId="git-clean" />
        ) : (
          <TreeView
            items={items}
            defaultExpanded={groups.map((group) => `group:${group.side}`)}
            selected={selected?.id ?? null}
            onSelect={(id) => { if (parseChangeId(id)) setPicked(id); }}
            aria-label={t("git.changes.aria")}
          />
        )}
        {status.truncated && <p className="hv-git-note">{t("git.changes.truncated")}</p>}
        {canAct && rows.length > 0 && (
          <div className="hv-git-row">
            <Btn busy={busy === t("git.changes.stageAll")} disabled={busy !== null || !groups.some((g) => g.side === "work")} onClick={() => void act(t("git.changes.stageAll"), "git.stage", "all")}>{t("git.changes.stageAll")}</Btn>
            <Btn busy={busy === t("git.changes.unstageAll")} disabled={busy !== null || !groups.some((g) => g.side === "staged")} onClick={() => void act(t("git.changes.unstageAll"), "git.unstage", "all")}>{t("git.changes.unstageAll")}</Btn>
          </div>
        )}
        {canAct ? <Composer path={path} status={status} busy={busy} run={run} /> : <ReadOnlyNote />}
      </div>
      <div className="hv-git-main">
        {selected && (
          <>
            {canAct && (
              <div className="hv-git-row">
                {selected.side !== "staged" && <Btn tone="primary" disabled={busy !== null} onClick={() => void act(t("git.changes.stage"), "git.stage", [selected.file])}>{t("git.changes.stage")}</Btn>}
                {selected.side === "staged" && <Btn disabled={busy !== null} onClick={() => void act(t("git.changes.unstage"), "git.unstage", [selected.file])}>{t("git.changes.unstage")}</Btn>}
                {selected.side === "work" && <Btn tone="danger" disabled={busy !== null} onClick={() => setDiscard(selected)}>{t("git.changes.discard")}</Btn>}
              </div>
            )}
            <Diff path={path} row={selected} version={version} />
          </>
        )}
      </div>
      <ConfirmDialog
        open={discard !== null}
        onOpenChange={(open) => { if (!open) setDiscard(null); }}
        title={t("git.changes.discardTitle")}
        description={discard ? t(discard.code === "?" ? "git.changes.discardNew" : "git.changes.discardBody", { file: discard.file }) : undefined}
        confirmLabel={t("git.changes.discard")}
        danger
        onConfirm={async () => {
          if (!discard) return;
          await run("discard", () => gitCall(session, "git.discard", path, { files: [discard.file] })).then(() => report.ok({}, t("git.changes.discardDone")), report.fail);
          setDiscard(null);
        }}
        testId="git-discard-confirm"
      />
    </div>
  );
}

function Diff({ path, row, version }: { path: string; row: ChangeRow; version: number }) {
  const { t } = useT();
  const load = useGitQuery(path, "git.diff", { file: row.file, staged: row.side === "staged" }, readGitText, version);
  return (
    <Loaded load={load} testId="git-diff">
      {(diff) => {
        if (diff.text === "") return <Empty message={t("git.changes.noDiff")} />;
        // screens/crm (:42–47) reads a view as one head line over its table; here the head line is what the
        // viewed file moved. The numbers come from the diff already in hand — no extra call to the host.
        const stat = diffStat(diff.text);
        return (
          <>
            <div className="hv-git-diffhead">
              <ChangeStat
                title={t("git.changes.stat")}
                period={t(row.side === "staged" ? "git.changes.statStaged" : "git.changes.statWork")}
                added={stat.added}
                removed={stat.removed}
                addedLabel={t("git.changes.added")}
                removedLabel={t("git.changes.removed")}
                testId="git-diff-stat"
              />
            </div>
            <CodeBlock code={diff.text} language="diff" filename={row.file} highlightLines={addedLines(diff.text)} maxHeight="62vh" copyable />
            {diff.truncated && <p className="hv-git-note">{t("git.diffTruncated")}</p>}
          </>
        );
      }}
    </Loaded>
  );
}

function Composer({ path, status, busy, run }: Pick<Props, "path" | "status" | "busy" | "run">) {
  const session = useHost();
  const { t } = useT();
  const report = useReport();
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const problem = commitProblem(message, amend);
  const staged = status.files.some((file) => file.staged !== null && !file.conflicted);
  return (
    <form
      className="hv-git-form"
      data-testid="git-commit"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || (!staged && !amend)) return;
        void run("commit", () => gitCall(session, "git.commit", path, { message, amend })).then((raw) => {
          report.ok(raw, t("git.commit.done"));
          setMessage("");
          setAmend(false);
        }, report.fail);
      }}
    >
      <label className="hv-git-label" htmlFor="hv-git-message">{t("git.commit.label")}</label>
      <textarea id="hv-git-message" className="hv-git-input" rows={3} value={message} placeholder={t(amend ? "git.commit.amendPlaceholder" : "git.commit.placeholder")} onChange={(event) => setMessage(event.target.value)} />
      <label className="hv-git-check">
        <input type="checkbox" checked={amend} onChange={(event) => setAmend(event.target.checked)} />
        {t("git.commit.amend")}
      </label>
      {problem === "tooLong" && <p className="hv-git-problem">{t("git.commit.tooLong")}</p>}
      {!staged && !amend && <p className="hv-git-note">{t("git.commit.nothingStaged")}</p>}
      <Btn type="submit" tone="primary" busy={busy === "commit"} disabled={busy !== null || problem !== null || (!staged && !amend)}>{t(amend ? "git.commit.amendSubmit" : "git.commit.submit")}</Btn>
    </form>
  );
}
