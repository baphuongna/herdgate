"use client";

/*
 * Center Diff tab (VS Code-style): shows full-height file diffs (staged + working tree) or commit
 * diffs (`git.show`), with Unified / Split (side-by-side) toggle, line numbers, per-side +N −M
 * stats, Stage / Unstage actions, and "Open file" jump into the File editor tab.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { buildSplitRows, parseUnifiedDiff, splitCommitShow, type DiffLine } from "@/lib/client/diff-model";
import { diffStat, formatDiffBytes, shortHash } from "@/lib/client/git";
import { usePhone } from "@/lib/client/use-phone";
import type { DiffTarget } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { useGitText, type GitTextData } from "@/ui/git/useGit";
import { ActButton, LoadGate, useGitCtx } from "./git-common.tsx";

type DiffViewMode = "unified" | "split";

function lineBg(kind: DiffLine["kind"]): string {
  switch (kind) {
    case "add": return "bg-(--aui-success-soft) text-(--aui-ink)";
    case "del": return "bg-(--aui-danger-soft) text-(--aui-danger)";
    case "hunk": return "bg-(--aui-info-soft) text-(--aui-info) font-medium";
    case "meta": return "bg-(--aui-side) text-(--aui-muted)";
    default: return "text-(--aui-text)";
  }
}

function DiffFooter({ data }: { readonly data: GitTextData }) {
  const { t } = useT();
  if (data.hasMore) {
    const label = data.loadingMore
      ? t("git.diff.loadingMore")
      : data.totalBytes !== null
        ? t("git.diff.loadMore", { loaded: formatDiffBytes(data.loadedBytes), total: formatDiffBytes(data.totalBytes) })
        : t("git.diff.loadMoreUnknown");
    return (
      <div className="border-t border-(--aui-border) px-4 py-2">
        <Button size="sm" variant="secondary" data-testid={TESTID.git.diffMore} disabled={data.loadingMore} onClick={data.loadMore}>
          {label}
        </Button>
      </div>
    );
  }
  return data.truncated ? <p className="px-4 py-2 text-xs text-(--aui-muted)">{t("git.diffTruncated")}</p> : null;
}

function UnifiedDiffBody({ text }: { readonly text: string }) {
  const { t } = useT();
  const lines = useMemo(() => parseUnifiedDiff(text), [text]);
  if (text.trim() === "") return <p className="px-4 py-3 text-xs text-(--aui-muted)">{t("git.changes.noDiff")}</p>;
  return (
    <div data-testid={TESTID.git.diff} className="overflow-x-auto font-mono text-xs leading-5">
      {lines.map((line, i) => (
        <div key={i} data-kind={line.kind} className={`flex min-w-max ${lineBg(line.kind)}`}>
          <span className="w-11 shrink-0 select-none border-r border-(--aui-border) px-1.5 text-right tabular-nums text-(--aui-muted)">
            {line.oldLine ?? ""}
          </span>
          <span className="w-11 shrink-0 select-none border-r border-(--aui-border) px-1.5 text-right tabular-nums text-(--aui-muted)">
            {line.newLine ?? ""}
          </span>
          <span className="w-5 shrink-0 select-none text-center text-(--aui-muted)">
            {line.kind === "add" ? "+" : line.kind === "del" ? "-" : " "}
          </span>
          <span className="flex-1 whitespace-pre pr-4">{line.text || " "}</span>
        </div>
      ))}
    </div>
  );
}

function SplitDiffBody({ text }: { readonly text: string }) {
  const { t } = useT();
  const rows = useMemo(() => buildSplitRows(parseUnifiedDiff(text)), [text]);
  if (text.trim() === "") return <p className="px-4 py-3 text-xs text-(--aui-muted)">{t("git.changes.noDiff")}</p>;
  return (
    <div data-testid={TESTID.git.diff} className="overflow-x-auto font-mono text-xs leading-5">
      {rows.map((row, i) => {
        if (row.kind === "meta" || row.kind === "hunk") {
          return (
            <div key={i} className={`px-3 py-0.5 whitespace-pre ${lineBg(row.kind)}`}>
              {row.text}
            </div>
          );
        }
        const l = row.left!;
        const r = row.right!;
        const lCls = l.kind === "del" ? "bg-(--aui-danger-soft) text-(--aui-danger)" : l.kind === "empty" ? "bg-(--aui-side)" : "text-(--aui-text)";
        const rCls = r.kind === "add" ? "bg-(--aui-success-soft) text-(--aui-ink)" : r.kind === "empty" ? "bg-(--aui-side)" : "text-(--aui-text)";
        return (
          <div key={i} className="grid grid-cols-2 divide-x divide-(--aui-border)">
            <div className={`flex min-w-0 ${lCls}`}>
              <span className="w-10 shrink-0 select-none border-r border-(--aui-border) px-1 text-right tabular-nums text-(--aui-muted)">{l.line ?? ""}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words px-2">{l.text || " "}</span>
            </div>
            <div className={`flex min-w-0 ${rCls}`}>
              <span className="w-10 shrink-0 select-none border-r border-(--aui-border) px-1 text-right tabular-nums text-(--aui-muted)">{r.line ?? ""}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words px-2">{r.text || " "}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FileDiffContent({
  root,
  file,
  mode,
  onOpenFile,
}: {
  readonly root: string;
  readonly file: string;
  readonly mode: DiffViewMode;
  readonly onOpenFile: (file: string) => void;
}) {
  const { t } = useT();
  const ctx = useGitCtx(root);
  const staged = useGitText(ctx.path, "git.diff", { file, staged: true }, ctx.version);
  const work = useGitText(ctx.path, "git.diff", { file, staged: false }, ctx.version);

  const renderSide = (label: string, load: typeof staged, id: "staged" | "work") => (
    <section data-testid={TESTID.git.fileDetailSide} data-side={id} className="border-b border-(--aui-border)">
      <LoadGate load={load}>
        {(data) => {
          const stat = diffStat(data.text);
          const hasDiff = data.text.trim() !== "";
          return (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) bg-(--aui-side) px-3 py-1.5 text-xs">
                <span className="font-medium text-(--aui-ink)">{label}</span>
                <span data-testid={TESTID.git.fileStat}><Badge>{`+${stat.added} −${stat.removed}`}</Badge></span>
                {hasDiff ? (
                  <div className="ml-auto">
                    <ActButton
                      ctx={ctx}
                      label={id === "staged" ? t("git.changes.unstage") : t("git.changes.stage")}
                      onPress={() => void ctx.act(file, id === "staged" ? "git.unstage" : "git.stage", { files: [file] })}
                    />
                  </div>
                ) : null}
              </div>
              {mode === "split" ? <SplitDiffBody text={data.text} /> : <UnifiedDiffBody text={data.text} />}
              <DiffFooter data={data} />
            </>
          );
        }}
      </LoadGate>
    </section>
  );

  return (
    <div data-testid={TESTID.git.fileDetail} data-key={file} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) px-3 py-1.5 text-xs">
        <span className="min-w-0 flex-1 truncate font-mono font-medium text-(--aui-ink)">{file}</span>
        <Button size="sm" variant="ghost" data-testid={TESTID.git.diffOpenFile} onClick={() => onOpenFile(file)}>
          {t("git.diff.openFile")}
        </Button>
        <Button size="sm" variant="ghost" onClick={ctx.bump}>
          {t("git.diff.refresh")}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {renderSide(t("git.changes.statStaged"), staged, "staged")}
        {renderSide(t("git.changes.statWork"), work, "work")}
      </div>
    </div>
  );
}

function CommitDiffContent({ root, hash, mode }: { readonly root: string; readonly hash: string; readonly mode: DiffViewMode }) {
  const { t } = useT();
  const ctx = useGitCtx(root);
  const show = useGitText(ctx.path, "git.show", { commit: hash }, ctx.version);
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <LoadGate load={show}>
        {(data) => {
          const { header, patch } = splitCommitShow(data.text);
          return (
            <div className="flex flex-col">
              {header ? (
                <pre className="m-0 border-b border-(--aui-border) bg-(--aui-side) px-4 py-3 font-mono text-xs leading-5 whitespace-pre-wrap text-(--aui-text)">
                  {header}
                </pre>
              ) : null}
              {patch ? (
                mode === "split" ? <SplitDiffBody text={patch} /> : <UnifiedDiffBody text={patch} />
              ) : (
                <p className="p-4 text-xs text-(--aui-muted)">{t("git.diff.empty")}</p>
              )}
              <DiffFooter data={data} />
            </div>
          );
        }}
      </LoadGate>
    </div>
  );
}

export function DiffTabView({
  root,
  target,
  onOpenFile,
}: {
  readonly root: string;
  readonly target: DiffTarget;
  readonly onOpenFile: (file: string) => void;
}) {
  const { t } = useT();
  const phone = usePhone();
  const [mode, setMode] = useState<DiffViewMode>("unified");
  const effectiveMode: DiffViewMode = phone ? "unified" : mode;

  return (
    <div data-testid={TESTID.git.diffTab} className="flex h-full min-h-0 flex-col bg-(--aui-page) text-(--aui-ink)">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--aui-border) bg-(--aui-side) px-3 py-1.5">
        <span className="min-w-0 truncate text-xs font-medium">
          {target.kind === "file"
            ? t("git.diff.title", { file: target.file })
            : t("git.diff.commitTitle", { hash: shortHash(target.hash) })}
        </span>
        {!phone ? (
          <div data-testid={TESTID.git.diffMode}>
            <SegmentedControl
              size="sm"
              aria-label={t("git.diff.unified")}
              value={mode}
              onChange={(v) => setMode(v as DiffViewMode)}
              options={[
                { value: "unified", label: t("git.diff.unified") },
                { value: "split", label: t("git.diff.split") },
              ]}
            />
          </div>
        ) : null}
      </header>
      {target.kind === "file" ? (
        <FileDiffContent root={root} file={target.file} mode={effectiveMode} onOpenFile={onOpenFile} />
      ) : (
        <CommitDiffContent root={root} hash={target.hash} mode={effectiveMode} />
      )}
    </div>
  );
}
