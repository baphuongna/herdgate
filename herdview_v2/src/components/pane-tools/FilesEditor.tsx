"use client";

/*
 * The Files tool's right side (split out of `FilesTool.tsx`, markup and test ids unchanged): the opened file with a back
 * button (phones), a breadcrumb, copy path, the "Unsaved" marker, Save and a plain editor. Ctrl/Cmd+S saves while the
 * editor has the focus. The open file itself, its text and its save are the tool's `useOpenFile`, passed in.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useMemo, useState, type KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { ancestorsOf, indentUnit, joinPath, lineCount, parentOf } from "@/lib/client/files";
import { useT } from "@/lib/i18n";
import { fsFailureText } from "@/ui/files/useFiles";
import type { useOpenFile } from "@/ui/files/useOpenFile";

const EDITOR_MIN_ROWS = 12;
const crumbMuted = "text-(--aui-muted) underline-offset-2 hover:underline";

export interface FilesEditorProps {
  root: string;
  editor: ReturnType<typeof useOpenFile>;
  dirty: boolean;
  canWrite: boolean;
  /** Open file tab bar (up to 8 recently opened files in this tool). */
  openTabs?: readonly string[];
  onSelectTab?(rel: string): void;
  onCloseTab?(rel: string): void;
  /** Back to the tree (phones): asks first when there are unsaved edits. */
  onBack(): void;
  /** A breadcrumb was chosen: show that folder, and open it when it is not the file itself. */
  onCrumb(folder: string, open: boolean): void;
}

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

function Breadcrumb({ file, onCrumb }: { file: string; onCrumb: FilesEditorProps["onCrumb"] }) {
  const { t } = useT();
  const nameOf = (crumb: string): string => crumb.slice(parentOf(crumb) === "" ? 0 : parentOf(crumb).length + 1);
  return (
    <nav aria-label={t("files.filePath")} data-testid={TESTID.files.breadcrumb} className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs">
      <button type="button" className={crumbMuted} data-testid={TESTID.files.crumb} data-key="" onClick={() => onCrumb("", false)}>{t("files.folderPath")}</button>
      {ancestorsOf(file).map((crumb) => {
        const last = crumb === file;
        return (
          <span key={crumb} className="flex items-center gap-1">
            <span aria-hidden="true" className="text-(--aui-muted)">/</span>
            <button
              type="button" aria-current={last ? "page" : undefined} data-testid={TESTID.files.crumb} data-key={crumb}
              className={last ? "font-medium" : crumbMuted}
              onClick={() => { if (!last) onCrumb(crumb, true); }}
            >
              {nameOf(crumb)}
            </button>
          </span>
        );
      })}
    </nav>
  );
}

/** Copy the absolute path of the open file; a failure is toasted with its cause. */
function useCopyPath(root: string, file: string): () => Promise<void> {
  const { t } = useT();
  return async () => {
    try {
      await navigator.clipboard.writeText(joinPath(root, file));
      toast({ tone: "ok", message: t("files.copyPath") });
    } catch (failure) {
      toast({ tone: "danger", message: messageOf(failure) });
    }
  };
}

interface ToolbarProps extends Pick<FilesEditorProps, "editor" | "dirty" | "canWrite" | "onBack" | "onCrumb"> {
  file: string;
  copyPath: () => Promise<void>;
}

function EditorToolbar({ editor, dirty, canWrite, onBack, onCrumb, file, copyPath }: ToolbarProps) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) px-2 py-1.5">
      <Button size="sm" variant="ghost" className="md:hidden pointer-coarse:min-h-11" data-testid={TESTID.files.back} onClick={onBack}>{t("files.backToTree")}</Button>
      <Breadcrumb file={file} onCrumb={onCrumb} />
      {dirty ? <span data-testid={TESTID.files.unsaved}><Badge>{t("files.unsaved")}</Badge></span> : null}
      <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.files.copyPath} onClick={() => void copyPath()}>{t("files.copyPath")}</Button>
      <Button size="sm" disabled={!dirty || !canWrite || editor.saving} data-testid={TESTID.files.save} onClick={() => void editor.save(false)}>{t("files.save")}</Button>
    </div>
  );
}

interface TextBodyProps extends Pick<FilesEditorProps, "editor" | "dirty" | "canWrite"> {
  file: string;
}

function EditorText({ editor, dirty, canWrite, file }: TextBodyProps) {
  const { t } = useT();
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);

  const matches = useMemo(() => {
    const q = query.toLowerCase();
    if (!q) return [] as number[];
    const lower = editor.text.toLowerCase();
    const out: number[] = [];
    let pos = 0;
    while (pos <= lower.length && out.length < 500) {
      const hit = lower.indexOf(q, pos);
      if (hit < 0) break;
      out.push(hit);
      pos = hit + Math.max(1, q.length);
    }
    return out;
  }, [editor.text, query]);

  const jumpMatch = (nextIdx: number): void => {
    if (matches.length === 0) return;
    const idx = ((nextIdx % matches.length) + matches.length) % matches.length;
    setMatchIdx(idx);
    const area = document.querySelector<HTMLTextAreaElement>(`[data-testid="${TESTID.files.editor}"] textarea, textarea[data-testid="${TESTID.files.editor}"]`);
    if (area) {
      area.focus();
      area.setSelectionRange(matches[idx]!, matches[idx]! + query.length);
    }
  };

  // Ctrl/Cmd+S saves, Ctrl/Cmd+F opens in-file find, Tab inserts file-consistent indent.
  const onKeyDown = (event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dirty && canWrite) void editor.save(false);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      setFindOpen((open) => !open);
      return;
    }
    if (event.key === "Tab" && canWrite && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const target = event.target as HTMLTextAreaElement | null;
      if (target && typeof target.selectionStart === "number") {
        event.preventDefault();
        const unit = indentUnit(editor.text);
        const start = target.selectionStart;
        const end = target.selectionEnd ?? start;
        const next = editor.text.slice(0, start) + unit + editor.text.slice(end);
        editor.setText(next);
        queueMicrotask(() => target.setSelectionRange(start + unit.length, start + unit.length));
      }
    }
  };

  const lines = lineCount(editor.text);
  const gutter = useMemo(() => {
    const cap = Math.min(lines, 5000);
    return Array.from({ length: cap }, (_, i) => String(i + 1)).join("\n");
  }, [lines]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!canWrite ? <p className="px-3 pt-2 text-xs text-(--aui-muted)">{t("files.readOnly")}</p> : null}
      {findOpen ? (
        <div data-testid={TESTID.files.editorFind} className="flex items-center gap-2 border-b border-(--aui-border) bg-(--aui-surface) px-2 py-1">
          <TextField
            placeholder={t("files.editorFind")}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setMatchIdx(0); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); jumpMatch(matchIdx + 1); } if (e.key === "Escape") setFindOpen(false); }}
            className="min-w-0 flex-1"
          />
          <span className="text-xs tabular-nums text-(--aui-muted)">
            {matches.length > 0 ? t("files.editorFindCount", { current: (matchIdx % matches.length) + 1, total: matches.length }) : "0/0"}
          </span>
          <Button size="sm" variant="secondary" disabled={matches.length === 0} onClick={() => jumpMatch(matchIdx + 1)}>{t("files.editorFindNext")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setFindOpen(false)}>×</Button>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 overflow-auto">
        <pre
          aria-hidden="true"
          className="m-0 shrink-0 select-none border-r border-(--aui-border) bg-(--aui-surface) px-2 py-2 text-right font-mono text-xs leading-5 text-(--aui-muted)"
        >
          {gutter}
        </pre>
        <div className="min-w-0 flex-1">
          <TextArea
            label={t("files.editor", { file })}
            value={editor.text}
            readOnly={!canWrite}
            spellCheck={false}
            minRows={EDITOR_MIN_ROWS}
            className="font-mono text-sm leading-5"
            onKeyDown={onKeyDown}
            onChange={(event) => editor.setText(event.target.value)}
            data-testid={TESTID.files.editor}
          />
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-(--aui-border) px-3 py-1 text-xs text-(--aui-muted)">
        <span>{t("files.lines", { n: lines })}</span>
        <Button size="sm" variant="ghost" onClick={() => setFindOpen((open) => !open)}>{t("files.editorFind")}</Button>
      </div>
    </div>
  );
}

export function FilesEditor({ root, editor, dirty, canWrite, openTabs, onSelectTab, onCloseTab, onBack, onCrumb }: FilesEditorProps) {
  const { t } = useT();
  const file = editor.file;
  const copyPath = useCopyPath(root, file ?? "");
  if (!file) {
    return <div className="p-4 text-sm"><p className="font-medium">{t("files.pick")}</p><p className="text-(--aui-muted)">{t("files.pickHint")}</p></div>;
  }
  return (
    <>
      {openTabs && openTabs.length > 1 ? (
        <div data-testid={TESTID.files.editorTabs} className="flex items-center gap-1 overflow-x-auto border-b border-(--aui-border) bg-(--aui-surface) px-2 py-1">
          {openTabs.map((tab) => {
            const name = tab.slice(tab.lastIndexOf("/") + 1);
            const active = tab === file;
            return (
              <span
                key={tab}
                className={`inline-flex items-center gap-1 rounded-(--aui-radius-sm) border px-2 py-0.5 text-xs ${active ? "border-(--aui-accent) bg-(--aui-subtle) font-medium text-(--aui-ink)" : "border-(--aui-border) text-(--aui-muted)"}`}
              >
                <button type="button" onClick={() => onSelectTab?.(tab)} className="truncate max-w-36">{name}</button>
                {onCloseTab ? (
                  <button
                    type="button"
                    aria-label={t("files.editorCloseTab", { file: name })}
                    onClick={() => onCloseTab(tab)}
                    className="text-(--aui-muted) hover:text-(--aui-ink)"
                  >
                    ×
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
      ) : null}
      <EditorToolbar editor={editor} dirty={dirty} canWrite={canWrite} onBack={onBack} onCrumb={onCrumb} file={file} copyPath={copyPath} />
      {editor.loading ? <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.loading")}</p> : null}
      {editor.error ? <p role="alert" className="p-3 text-sm text-(--aui-danger)">{fsFailureText(t, editor.error)}</p> : null}
      {!editor.loading && !editor.error && editor.opened ? <EditorText editor={editor} dirty={dirty} canWrite={canWrite} file={file} /> : null}
    </>
  );
}
