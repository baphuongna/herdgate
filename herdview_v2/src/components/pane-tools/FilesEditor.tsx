"use client";

/*
 * The Files tool's right side (split out of `FilesTool.tsx`, markup and test ids unchanged): the opened file with a back
 * button (phones), a breadcrumb, copy path, the "Unsaved" marker, Save and a plain editor. Ctrl/Cmd+S saves while the
 * editor has the focus. The open file itself, its text and its save are the tool's `useOpenFile`, passed in.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextArea } from "@tavrix/components/text-area";
import type { KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { ancestorsOf, joinPath, lineCount, parentOf } from "@/lib/client/files";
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
      toast({ tone: "ok", message: t("pane.copyId") });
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
      <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.files.copyPath} onClick={() => void copyPath()}>{t("pane.copyId")}</Button>
      <Button size="sm" disabled={!dirty || !canWrite || editor.saving} data-testid={TESTID.files.save} onClick={() => void editor.save(false)}>{t("files.save")}</Button>
    </div>
  );
}

interface TextBodyProps extends Pick<FilesEditorProps, "editor" | "dirty" | "canWrite"> {
  file: string;
}

function EditorText({ editor, dirty, canWrite, file }: TextBodyProps) {
  const { t } = useT();
  // Ctrl+S / Cmd+S saves, only while the editor has the focus.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (dirty && canWrite) void editor.save(false);
  };
  return (
    <>
      {!canWrite ? <p className="px-3 pt-2 text-xs text-(--aui-muted)">{t("files.readOnly")}</p> : null}
      <TextArea
        label={t("files.editor", { file })}
        value={editor.text}
        readOnly={!canWrite}
        spellCheck={false}
        minRows={EDITOR_MIN_ROWS}
        className="font-mono text-sm"
        onKeyDown={onKeyDown}
        onChange={(event) => editor.setText(event.target.value)}
        data-testid={TESTID.files.editor}
      />
      <p className="px-3 pb-2 text-xs text-(--aui-muted)">{t("files.lines", { n: lineCount(editor.text) })}</p>
    </>
  );
}

export function FilesEditor({ root, editor, dirty, canWrite, onBack, onCrumb }: FilesEditorProps) {
  const { t } = useT();
  const file = editor.file;
  const copyPath = useCopyPath(root, file ?? "");
  if (!file) {
    return <div className="p-4 text-sm"><p className="font-medium">{t("files.pick")}</p><p className="text-(--aui-muted)">{t("files.pickHint")}</p></div>;
  }
  return (
    <>
      <EditorToolbar editor={editor} dirty={dirty} canWrite={canWrite} onBack={onBack} onCrumb={onCrumb} file={file} copyPath={copyPath} />
      {editor.loading ? <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.loading")}</p> : null}
      {editor.error ? <p role="alert" className="p-3 text-sm text-(--aui-danger)">{fsFailureText(t, editor.error)}</p> : null}
      {!editor.loading && !editor.error && editor.opened ? <EditorText editor={editor} dirty={dirty} canWrite={canWrite} file={file} /> : null}
    </>
  );
}
