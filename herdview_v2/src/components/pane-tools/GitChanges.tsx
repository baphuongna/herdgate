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

/** Banner shown while a merge is in progress, with the abort action. */
function MergingBanner({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  return (
    <p role="status" className="flex items-center gap-3 border-b border-(--aui-border) px-3 py-2 text-sm">
      <span className="flex-1">{t("git.changes.merging")}</span>
      <ActButton ctx={ctx} label={t("git.changes.abort")} onPress={() => void ctx.act("abort", "git.mergeAbort", {}, t("git.changes.abortDone"))} />
    </p>
  );
}

interface FileRowProps {
  ctx: GitCtx;
  row: ChangeRow;
  open: boolean;
  onToggle: () => void;
  onDiscard: () => void;
}

function FileRow({ ctx, row, open, onToggle, onDiscard }: FileRowProps) {
  const { t } = useT();
  const { name, dir } = splitPath(row.file);
  const staged = row.side === "staged";
  return (
    <li data-testid={TESTID.git.fileRow} data-key={row.file} data-kind={row.side} data-health={row.code}>
      <div className="flex items-center gap-2 px-3 py-1.5 text-sm">
        <button type="button" aria-expanded={open} onClick={onToggle}
          className="flex min-w-0 flex-1 items-baseline gap-2 text-left pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus)">
          <Badge title={row.code === "?" ? t("git.code.untracked") : t(`git.code.${row.code}`)}>{row.code}</Badge>
          <span className="truncate font-medium">{name}</span>
          {dir ? <span className="truncate text-xs text-(--aui-muted)">{dir}</span> : null}
          {row.from ? <span className="truncate text-xs text-(--aui-muted)">{t("git.changes.from", { from: row.from })}</span> : null}
        </button>
        {row.side === "work" ? (
          <ActButton ctx={ctx} variant="ghost" label={t("git.changes.discard")} testId={TESTID.git.discard} onPress={onDiscard} />
        ) : null}
        {row.side !== "conflict" ? (
          <ActButton ctx={ctx} label={staged ? t("git.changes.unstage") : t("git.changes.stage")} testId={staged ? TESTID.git.unstage : TESTID.git.stage}
            onPress={() => void ctx.act(row.file, staged ? "git.unstage" : "git.stage", { files: [row.file] })} />
        ) : null}
      </div>
      {open ? <FileDetail ctx={ctx} file={row.file} /> : null}
    </li>
  );
}

type ChangeGroupData = ReturnType<typeof changeGroups>[number];

interface ChangeGroupProps {
  ctx: GitCtx;
  group: ChangeGroupData;
  chosen: string | null;
  onChoose: (id: string | null) => void;
  onDiscard: (row: ChangeRow) => void;
}

function ChangeGroup({ ctx, group, chosen, onChoose, onDiscard }: ChangeGroupProps) {
  const { t } = useT();
  const staged = group.side === "staged";
  return (
    <section aria-label={t(`git.changes.${group.side}`)} data-testid={TESTID.git.group} data-side={group.side}>
      <header className="flex items-center justify-between px-3 py-1.5 text-xs font-medium text-(--aui-muted)">
        <span>{t(`git.changes.${group.side}`)} · {group.rows.length}</span>
        {group.side !== "conflict" ? (
          <ActButton ctx={ctx} variant="ghost" label={staged ? t("git.changes.unstageAll") : t("git.changes.stageAll")}
            onPress={() => void ctx.act("all", staged ? "git.unstage" : "git.stage", { files: "all" })} />
        ) : null}
      </header>
      <ul className="divide-y divide-(--aui-border)">
        {group.rows.map((row) => (
          <FileRow key={row.id} ctx={ctx} row={row} open={chosen === row.id}
            onToggle={() => onChoose(chosen === row.id ? null : row.id)} onDiscard={() => onDiscard(row)} />
        ))}
      </ul>
    </section>
  );
}

/** The commit box's draft lives above LoadGate so a failed re-read of the status does not wipe what was typed. */
function useCommitDraft() {
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  return { message, setMessage, amend, setAmend };
}

type CommitDraft = ReturnType<typeof useCommitDraft>;

interface CommitFormProps {
  ctx: GitCtx;
  stagedCount: number;
  draft: CommitDraft;
}

function CommitForm({ ctx, stagedCount, draft }: CommitFormProps) {
  const { t } = useT();
  const { message, setMessage, amend, setAmend } = draft;
  const problem = commitProblem(message, amend);
  const nothingStaged = stagedCount === 0 && !amend;

  const commit = async (): Promise<void> => {
    if (nothingStaged) return;
    if (await ctx.act("commit", "git.commit", { message, amend }, t("git.commit.done"))) setMessage("");
  };

  return (
    <form className="flex flex-col gap-2 border-t border-(--aui-border) p-3" onSubmit={(event) => { event.preventDefault(); void commit(); }}>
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
        <Button type="submit" size="sm" disabled={!ctx.canAct || ctx.busy !== null || problem !== null || nothingStaged} data-testid={TESTID.git.commit}>
          {amend ? t("git.commit.amendSubmit") : t("git.commit.submit")}
        </Button>
        {nothingStaged ? <span className="text-xs text-(--aui-muted)">{t("git.commit.nothingStaged")}</span> : null}
      </div>
    </form>
  );
}

interface DiscardGateProps {
  ctx: GitCtx;
  target: ChangeRow | null;
  onClose: () => void;
}

function DiscardGate({ ctx, target, onClose }: DiscardGateProps) {
  const { t } = useT();
  return (
    <ConfirmGate
      open={target !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t("git.changes.discardTitle")}
      description={target ? t(target.code === "?" ? "git.changes.discardNew" : "git.changes.discardBody", { file: target.file }) : undefined}
      confirmLabel={t("git.changes.discard")}
      danger
      onConfirm={async () => { if (target) await ctx.act(target.file, "git.discard", { files: [target.file] }, t("git.changes.discardDone")); }}
    />
  );
}

export function GitChanges({ ctx }: { ctx: GitCtx }) {
  const { t } = useT();
  const status = useGitQuery(ctx.path, "git.status", {}, readGitStatus, ctx.version);
  const [chosen, setChosen] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState<ChangeRow | null>(null);
  const draft = useCommitDraft();

  return (
    <LoadGate load={status}>
      {(data) => {
        const groups = changeGroups(data);
        const stagedCount = groups.find((group) => group.side === "staged")?.rows.length ?? 0;
        return (
          <div data-testid={TESTID.git.changes} className="flex flex-col">
            {data.merging ? <MergingBanner ctx={ctx} /> : null}
            {groups.length === 0 ? <p data-testid={TESTID.git.clean} className="p-3 text-sm text-(--aui-muted)">{t("git.changes.clean")}</p> : null}
            {data.truncated ? <p className="px-3 py-2 text-xs text-(--aui-muted)">{t("git.changes.truncated")}</p> : null}
            {groups.map((group) => (
              <ChangeGroup key={group.side} ctx={ctx} group={group} chosen={chosen} onChoose={setChosen} onDiscard={setDiscarding} />
            ))}
            <CommitForm ctx={ctx} stagedCount={stagedCount} draft={draft} />
            <DiscardGate ctx={ctx} target={discarding} onClose={() => setDiscarding(null)} />
          </div>
        );
      }}
    </LoadGate>
  );
}
