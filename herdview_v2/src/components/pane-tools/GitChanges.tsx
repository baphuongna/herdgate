"use client";

/*
 * Git > Changes (ticket 09, jobs 1-3). Layout borrowed from the base `diff-viewer` + `commit-box` screens (T3, read, not
 * imported): staged and unstaged files in two groups, the chosen file's diff inline under its row, one commit box.
 * Dropped: syntax colours, split diff. Built from T2: base button, text-area, checkbox, badge; kit ConfirmGate.
 * Per-file stat: the chosen file shows "+N -M" for its staged side and for its unstaged side, counted from `git.diff`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { TextArea } from "@tavrix/components/text-area";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { type ChangeRow, changeGroups, commitProblem, diffStat, splitPath } from "@/lib/client/git";
import { useT } from "@/lib/i18n";
import { readGitStatus, readGitText } from "@/lib/protocol/git";
import { useGitQuery } from "@/ui/git/useGit";
import { ActButton, type GitCtx, LoadGate } from "./git-common.tsx";

/** One text diff, line by line: added lines carry weight, removed lines the danger colour. */
function DiffText({ text, truncated }: { text: string; truncated: boolean }) {
  const { t } = useT();
  if (text.trim() === "") return <p className="px-3 py-2 text-xs text-(--aui-muted)">{t("git.changes.noDiff")}</p>;
  return (
    <div>
      <pre data-testid={TESTID.git.diff} className="max-h-72 overflow-auto px-3 py-2 font-mono text-xs leading-5">
        {text.replace(/\n$/, "").split("\n").map((line, index) => (
          <span key={index} className={`block whitespace-pre ${line.startsWith("+") && !line.startsWith("+++") ? "bg-(--aui-subtle) font-medium" : line.startsWith("-") && !line.startsWith("---") ? "text-(--aui-danger)" : "text-(--aui-muted)"}`}>{line || " "}</span>
        ))}
      </pre>
      {truncated ? <p className="px-3 pb-2 text-xs text-(--aui-muted)">{t("git.diffTruncated")}</p> : null}
    </div>
  );
}

function FileDetail({ ctx, file }: { ctx: GitCtx; file: string }) {
  const { t } = useT();
  const staged = useGitQuery(ctx.path, "git.diff", { file, staged: true }, readGitText, ctx.version);
  const work = useGitQuery(ctx.path, "git.diff", { file, staged: false }, readGitText, ctx.version);
  const side = (label: string, load: typeof staged, id: string) => (
    <section data-testid={TESTID.git.fileDetailSide} data-side={id} className="border-t border-(--aui-border)">
      <LoadGate load={load}>
        {(data) => {
          const stat = diffStat(data.text);
          return (
            <>
              <p className="flex items-center gap-2 px-3 pt-2 text-xs text-(--aui-muted)">
                <span>{label}</span>
                <span data-testid={TESTID.git.fileStat}><Badge>{`+${stat.added} −${stat.removed}`}</Badge></span>
              </p>
              <DiffText text={data.text} truncated={data.truncated} />
            </>
          );
        }}
      </LoadGate>
    </section>
  );
  return (
    <div data-testid={TESTID.git.fileDetail} data-key={file}>
      <p className="px-3 pt-2 text-xs font-medium text-(--aui-muted)">{t("git.changes.stat")}</p>
      {side(t("git.changes.statStaged"), staged, "staged")}
      {side(t("git.changes.statWork"), work, "work")}
    </div>
  );
}

export function GitChanges({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  const status = useGitQuery(ctx.path, "git.status", {}, readGitStatus, ctx.version);
  const [chosen, setChosen] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [discarding, setDiscarding] = useState<ChangeRow | null>(null);
  const problem = commitProblem(message, amend);

  const commit = async (stagedCount: number): Promise<void> => {
    if (stagedCount === 0 && !amend) return;
    if (await ctx.act("commit", "git.commit", { message, amend }, t("git.commit.done"))) setMessage("");
  };

  return (
    <LoadGate load={status}>
      {(data) => {
        const groups = changeGroups(data);
        const stagedCount = groups.find((group) => group.side === "staged")?.rows.length ?? 0;
        return (
          <div data-testid={TESTID.git.changes} className="flex flex-col">
            {data.merging ? (
              <p role="status" className="flex items-center gap-3 border-b border-(--aui-border) px-3 py-2 text-sm">
                <span className="flex-1">{t("git.changes.merging")}</span>
                <ActButton ctx={ctx} label={t("git.changes.abort")} onPress={() => void ctx.act("abort", "git.mergeAbort", {}, t("git.changes.abortDone"))} />
              </p>
            ) : null}
            {groups.length === 0 ? <p data-testid={TESTID.git.clean} className="p-3 text-sm text-(--aui-muted)">{t("git.changes.clean")}</p> : null}
            {data.truncated ? <p className="px-3 py-2 text-xs text-(--aui-muted)">{t("git.changes.truncated")}</p> : null}
            {groups.map((group) => (
              <section key={group.side} aria-label={t(`git.changes.${group.side}`)} data-testid={TESTID.git.group} data-side={group.side}>
                <header className="flex items-center justify-between px-3 py-1.5 text-xs font-medium text-(--aui-muted)">
                  <span>{t(`git.changes.${group.side}`)} · {group.rows.length}</span>
                  {group.side !== "conflict" ? (
                    <ActButton ctx={ctx} variant="ghost" label={group.side === "staged" ? t("git.changes.unstageAll") : t("git.changes.stageAll")}
                      onPress={() => void ctx.act("all", group.side === "staged" ? "git.unstage" : "git.stage", { files: "all" })} />
                  ) : null}
                </header>
                <ul className="divide-y divide-(--aui-border)">
                  {group.rows.map((row) => {
                    const { name, dir } = splitPath(row.file);
                    const open = chosen === row.id;
                    return (
                      <li key={row.id} data-testid={TESTID.git.fileRow} data-key={row.file} data-kind={row.side} data-health={row.code}>
                        <div className="flex items-center gap-2 px-3 py-1.5 text-sm">
                          <button type="button" aria-expanded={open} onClick={() => setChosen(open ? null : row.id)}
                            className="flex min-w-0 flex-1 items-baseline gap-2 text-left pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus)">
                            <Badge title={row.code === "?" ? t("git.code.untracked") : t(`git.code.${row.code}`)}>{row.code}</Badge>
                            <span className="truncate font-medium">{name}</span>
                            {dir ? <span className="truncate text-xs text-(--aui-muted)">{dir}</span> : null}
                            {row.from ? <span className="truncate text-xs text-(--aui-muted)">{t("git.changes.from", { from: row.from })}</span> : null}
                          </button>
                          {row.side === "work" ? (
                            <ActButton ctx={ctx} variant="ghost" label={t("git.changes.discard")} testId={TESTID.git.discard} onPress={() => setDiscarding(row)} />
                          ) : null}
                          {row.side !== "conflict" ? (
                            <ActButton ctx={ctx} label={row.side === "staged" ? t("git.changes.unstage") : t("git.changes.stage")} testId={row.side === "staged" ? TESTID.git.unstage : TESTID.git.stage}
                              onPress={() => void ctx.act(row.file, row.side === "staged" ? "git.unstage" : "git.stage", { files: [row.file] })} />
                          ) : null}
                        </div>
                        {open ? <FileDetail ctx={ctx} file={row.file} /> : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            <form className="flex flex-col gap-2 border-t border-(--aui-border) p-3" onSubmit={(event) => { event.preventDefault(); void commit(stagedCount); }}>
              <TextArea
                label={t("git.commit.label")}
                placeholder={amend ? t("git.commit.amendPlaceholder") : t("git.commit.placeholder")}
                minRows={2}
                value={message}
                error={problem === "tooLong" ? t("git.commit.tooLong") : undefined}
                onChange={(event) => setMessage(event.target.value)}
                data-testid={TESTID.git.commitMessage}
              />
              <Checkbox label={t("git.commit.amend")} checked={amend} onChange={(event) => setAmend(event.target.checked)} />
              <div className="flex items-center gap-3">
                <Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null || problem !== null || (stagedCount === 0 && !amend)} data-testid={TESTID.git.commit}>
                  {amend ? t("git.commit.amendSubmit") : t("git.commit.submit")}
                </Button>
                {stagedCount === 0 && !amend ? <span className="text-xs text-(--aui-muted)">{t("git.commit.nothingStaged")}</span> : null}
              </div>
            </form>

            <ConfirmGate
              open={discarding !== null}
              onOpenChange={(open) => { if (!open) setDiscarding(null); }}
              title={t("git.changes.discardTitle")}
              description={discarding ? t(discarding.code === "?" ? "git.changes.discardNew" : "git.changes.discardBody", { file: discarding.file }) : undefined}
              confirmLabel={t("git.changes.discard")}
              danger
              onConfirm={async () => { if (discarding) await ctx.act(discarding.file, "git.discard", { files: [discarding.file] }, t("git.changes.discardDone")); }}
            />
          </div>
        );
      }}
    </LoadGate>
  );
}
