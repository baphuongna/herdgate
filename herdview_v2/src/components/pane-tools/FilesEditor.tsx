"use client";

/*
 * Center File tab (VS Code-style): edits text files up to 4 MiB with lazy-loaded CodeMirror 6,
 * previews Markdown / SVG / raster images (up to 8 MiB) / binary hex dumps, and persists unsaved
 * drafts per open tab in `fileBuffers` so switching tabs or returning to Terminal never drops edits.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { detectEditorLang } from "@/lib/client/editor-lang";
import {
  ancestorsOf,
  diskText,
  formatByteSize,
  isDirty,
  isImageFile,
  isMarkdownFile,
  isSvgFile,
  joinPath,
  lineCount,
  openedFile,
  parentOf,
} from "@/lib/client/files";
import { useHost } from "@/lib/client/hosts";
import { getPref, setPref } from "@/lib/client/prefs";
import { usePhone } from "@/lib/client/use-phone";
import { baseNameOf } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { FS_IMAGE_MIMES, MAX_FS_BINARY_BYTES } from "@/lib/protocol/fs";
import { fileBuffers, useFileBuffersVersion } from "@/ui/files/filesMemory";
import {
  failureOf,
  fsFailureText,
  readFileBinary,
  readFileText,
  writeFileText,
  type BinaryFileData,
  type FsFailure,
} from "@/ui/files/useFiles";
import type { CodeEditorHandle, CursorInfo, SearchStats } from "./CodeMirrorEditor";
import { BinaryPreview, ImagePreview, MarkdownPreview } from "./FilePreview";

const WORD_WRAP_PREF = "files.wordWrap";
const crumbMuted = "text-(--aui-muted) underline-offset-2 hover:underline";

const CodeMirrorEditor = dynamic(() => import("./CodeMirrorEditor"), {
  ssr: false,
  loading: () => <EditorLoadingStub />,
});

function EditorLoadingStub() {
  const { t } = useT();
  return <p role="status" className="p-4 text-sm text-(--aui-muted)">{t("files.editorLoading")}</p>;
}

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

function Breadcrumb({ file, onCrumb }: { readonly file: string; readonly onCrumb: (dir: string, open: boolean) => void }) {
  const { t } = useT();
  const nameOf = (crumb: string): string => crumb.slice(parentOf(crumb) === "" ? 0 : parentOf(crumb).length + 1);
  return (
    <nav aria-label={t("files.filePath")} data-testid={TESTID.files.breadcrumb} className="flex min-w-44 flex-1 flex-wrap items-center gap-1 text-xs">
      <button type="button" className={crumbMuted} data-testid={TESTID.files.crumb} data-key="" onClick={() => onCrumb("", false)}>
        {t("files.folderPath")}
      </button>
      {ancestorsOf(file).map((crumb) => {
        const last = crumb === file;
        return (
          <span key={crumb} className="flex items-center gap-1">
            <span aria-hidden="true" className="text-(--aui-muted)">/</span>
            <button
              type="button"
              aria-current={last ? "page" : undefined}
              data-testid={TESTID.files.crumb}
              data-key={crumb}
              className={last ? "font-medium text-(--aui-ink)" : crumbMuted}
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

export interface FilesEditorProps {
  readonly workspaceId: string;
  readonly root: string;
  readonly file: string;
  readonly jumpLine?: number;
  readonly jumpSeq?: number;
  readonly onBack: () => void;
  readonly onCrumb: (folder: string, open: boolean) => void;
}

export function FilesEditor({ workspaceId, root, file, jumpLine, jumpSeq, onBack, onCrumb }: FilesEditorProps) {
  const { t } = useT();
  const phone = usePhone();
  const session = useHost();
  const hostId = String(session.id);
  const canWrite = session.canAct;
  useFileBuffersVersion();

  const rasterImage = isImageFile(file) && !isSvgFile(file);
  const previewableText = isMarkdownFile(file) || isSvgFile(file);
  const lang = useMemo(() => detectEditorLang(file), [file]);

  const buffer = fileBuffers.get(hostId, workspaceId, root, file);
  const [binary, setBinary] = useState<BinaryFileData | null>(null);
  const [binaryLoading, setBinaryLoading] = useState(false);
  const [binaryError, setBinaryError] = useState<FsFailure | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);

  const [wordWrap, setWordWrap] = useState<boolean>(() => getPref<boolean>(WORD_WRAP_PREF, false));
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, col: 1, selected: 0 });

  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [searchStats, setSearchStats] = useState<SearchStats>({ current: 0, total: 0, invalidRegex: false });

  const editorRef = useRef<CodeEditorHandle>(null);
  const turnRef = useRef(0);

  const loadBinary = useCallback(async (maxBytes = MAX_FS_BINARY_BYTES): Promise<void> => {
    const mine = ++turnRef.current;
    setBinaryLoading(true);
    setBinaryError(null);
    try {
      const data = await readFileBinary(session, root, file, maxBytes);
      if (mine !== turnRef.current) return;
      setBinary(data);
    } catch (failure) {
      if (mine !== turnRef.current) return;
      setBinary(null);
      setBinaryError(failureOf(failure));
    } finally {
      if (mine === turnRef.current) setBinaryLoading(false);
    }
  }, [session, root, file]);

  const loadText = useCallback(async (forceFresh: boolean): Promise<void> => {
    if (!forceFresh) {
      const cached = fileBuffers.get(hostId, workspaceId, root, file);
      if (cached && cached.opened !== null && !cached.loading) return;
    }
    const mine = ++turnRef.current;
    setBinary(null);
    setBinaryError(null);
    setConflict(false);
    fileBuffers.patch(hostId, workspaceId, root, file, { loading: true, error: null });
    try {
      const read = await readFileText(session, root, file);
      if (mine !== turnRef.current) return;
      const fresh = openedFile(read.text, read.mtimeMs);
      fileBuffers.set(hostId, workspaceId, root, file, {
        opened: fresh,
        text: fresh.text,
        size: read.size,
        loading: false,
        error: null,
      });
    } catch (failure) {
      if (mine !== turnRef.current) return;
      const known = failureOf(failure);
      if (known.code === "fs_binary") {
        // Not UTF-8 text: automatically inspect as binary / image instead of showing a dead error.
        fileBuffers.set(hostId, workspaceId, root, file, { opened: null, text: "", size: 0, loading: false, error: null });
        void loadBinary(64 * 1024);
        return;
      }
      fileBuffers.set(hostId, workspaceId, root, file, { opened: null, text: "", size: 0, loading: false, error: known });
    }
  }, [hostId, workspaceId, root, file, session, loadBinary]);

  useEffect(() => {
    setMode("edit");
    setBinary(null);
    setBinaryError(null);
    if (rasterImage) {
      void loadBinary(MAX_FS_BINARY_BYTES);
    } else {
      void loadText(false);
    }
  }, [rasterImage, loadBinary, loadText]);

  const dirty = Boolean(buffer && isDirty(buffer.opened, buffer.text));
  const text = buffer?.text ?? "";
  const lines = useMemo(() => lineCount(text), [text]);

  const save = useCallback(async (force = false): Promise<void> => {
    const cur = fileBuffers.get(hostId, workspaceId, root, file);
    if (!cur || cur.opened === null || saving || !canWrite) return;
    const snapshot = cur.text;
    setSaving(true);
    try {
      const written = await writeFileText(session, root, file, diskText(cur.opened, snapshot), cur.opened.mtimeMs, force);
      fileBuffers.set(hostId, workspaceId, root, file, {
        opened: { ...cur.opened, text: snapshot, mtimeMs: written.mtimeMs },
        text: snapshot,
        size: written.size,
        loading: false,
        error: null,
      });
      setConflict(false);
      toast({ tone: "ok", message: t("files.saved", { file }) });
    } catch (failure) {
      const known = failureOf(failure);
      if (known.code === "fs_conflict") setConflict(true);
      else toast({ tone: "danger", message: fsFailureText(t, known) });
    } finally {
      setSaving(false);
    }
  }, [hostId, workspaceId, root, file, saving, canWrite, session, t]);

  const copyPath = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(joinPath(root, file));
      toast({ tone: "ok", message: t("files.copyPath") });
    } catch (failure) {
      toast({ tone: "danger", message: messageOf(failure) });
    }
  };

  const toggleWrap = (): void => {
    setWordWrap((was) => {
      const next = !was;
      setPref(WORD_WRAP_PREF, next);
      return next;
    });
  };

  const requestReload = (): void => {
    if (rasterImage || binary) { void loadBinary(MAX_FS_BINARY_BYTES); return; }
    if (dirty) { setConfirmReload(true); return; }
    void loadText(true);
  };

  const downloadFullBinary = async (): Promise<void> => {
    setDownloading(true);
    try {
      const full = await readFileBinary(session, root, file, MAX_FS_BINARY_BYTES);
      setBinary(full);
      const a = document.createElement("a");
      a.href = `data:${full.mime};base64,${full.base64}`;
      a.download = baseNameOf(file);
      a.click();
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    } finally {
      setDownloading(false);
    }
  };

  const isBinaryImage = Boolean(binary && FS_IMAGE_MIMES.includes(binary.mime));
  const eolLabel = buffer?.opened?.eol === "\r\n" ? "CRLF" : "LF";

  return (
    <div className="flex h-full min-h-0 flex-col bg-(--aui-page) text-(--aui-ink)">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-(--aui-border) bg-(--aui-side) px-2 py-1.5">
        <div className="flex min-w-44 flex-1 items-center gap-1.5">
          {phone ? (
            <Button size="sm" variant="ghost" className="shrink-0 pointer-coarse:min-h-11" data-testid={TESTID.files.back} onClick={onBack}>
              {t("files.backToTree")}
            </Button>
          ) : null}
          <Breadcrumb file={file} onCrumb={onCrumb} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {previewableText && buffer?.opened ? (
            <div data-testid={TESTID.files.modeToggle}>
              <SegmentedControl
                size="sm"
                aria-label={t("files.modePreview")}
                value={mode}
                onChange={(v) => setMode(v as "edit" | "preview")}
                options={[
                  { value: "edit", label: t("files.modeEdit") },
                  { value: "preview", label: t("files.modePreview") },
                ]}
              />
            </div>
          ) : null}
          {dirty ? <span data-testid={TESTID.files.unsaved}><Badge>{t("files.unsaved")}</Badge></span> : null}
          <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.files.reload} onClick={requestReload}>
            {t("files.reload")}
          </Button>
          <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.files.copyPath} onClick={() => void copyPath()}>
            {t("files.copyPath")}
          </Button>
          {!rasterImage && !binary ? (
            <Button size="sm" disabled={!dirty || !canWrite || saving} data-testid={TESTID.files.save} onClick={() => void save(false)}>
              {t("files.save")}
            </Button>
          ) : null}
        </div>
      </div>

      {!canWrite && !rasterImage && !binary ? (
        <p className="border-b border-(--aui-border) bg-(--aui-surface) px-3 py-1 text-xs text-(--aui-muted)">{t("files.readOnly")}</p>
      ) : null}

      {findOpen && !rasterImage && !binary && mode === "edit" ? (
        <div data-testid={TESTID.files.editorFind} className="flex flex-col gap-1.5 border-b border-(--aui-border) bg-(--aui-surface) px-2.5 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <TextField
              placeholder={t("files.editorFind")}
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (e.shiftKey) editorRef.current?.findPrev();
                  else editorRef.current?.findNext();
                }
                if (e.key === "Escape") { setFindOpen(false); editorRef.current?.focus(); }
              }}
              className="min-w-40 flex-1"
            />
            <span className={`text-xs tabular-nums ${searchStats.invalidRegex ? "text-(--aui-danger)" : "text-(--aui-muted)"}`}>
              {searchStats.total > 0 ? t("files.editorFindCount", { current: searchStats.current, total: searchStats.total }) : "0/0"}
            </span>
            <Button size="sm" variant="ghost" disabled={searchStats.total === 0} onClick={() => editorRef.current?.findPrev()}>
              {t("files.editorFindPrev")}
            </Button>
            <Button size="sm" variant="secondary" disabled={searchStats.total === 0} onClick={() => editorRef.current?.findNext()}>
              {t("files.editorFindNext")}
            </Button>
            <Button size="sm" variant={caseSensitive ? "primary" : "ghost"} aria-pressed={caseSensitive} title={t("files.editorFindCase")} onClick={() => setCaseSensitive((v) => !v)}>
              {t("files.editorFindCase")}
            </Button>
            <Button size="sm" variant={useRegex ? "primary" : "ghost"} aria-pressed={useRegex} title={t("files.editorFindRegex")} onClick={() => setUseRegex((v) => !v)}>
              {t("files.editorFindRegex")}
            </Button>
            {canWrite ? (
              <Button size="sm" variant={replaceOpen ? "primary" : "ghost"} aria-pressed={replaceOpen} aria-label={t("files.editorReplaceToggle")} onClick={() => setReplaceOpen((v) => !v)}>
                {t("files.editorReplace")}
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" aria-label={t("common.close")} onClick={() => { setFindOpen(false); editorRef.current?.focus(); }}>×</Button>
          </div>
          {replaceOpen && canWrite ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <TextField
                placeholder={t("files.editorReplacePlaceholder")}
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); editorRef.current?.replaceOne(); }
                  if (e.key === "Escape") { setFindOpen(false); editorRef.current?.focus(); }
                }}
                data-testid={TESTID.files.replaceInput}
                className="min-w-40 flex-1"
              />
              <Button size="sm" variant="secondary" disabled={searchStats.total === 0} data-testid={TESTID.files.replaceOne} onClick={() => editorRef.current?.replaceOne()}>
                {t("files.editorReplace")}
              </Button>
              <Button size="sm" variant="secondary" disabled={searchStats.total === 0} data-testid={TESTID.files.replaceAll} onClick={() => editorRef.current?.replaceAll()}>
                {t("files.editorReplaceAll")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {binaryLoading || buffer?.loading ? (
        <p role="status" className="p-4 text-sm text-(--aui-muted)">{t("files.loading")}</p>
      ) : null}

      {binaryError ? <p role="alert" className="p-4 text-sm text-(--aui-danger)">{fsFailureText(t, binaryError)}</p> : null}
      {buffer?.error ? <p role="alert" className="p-4 text-sm text-(--aui-danger)">{fsFailureText(t, buffer.error)}</p> : null}

      {!binaryLoading && binary && isBinaryImage ? (
        <ImagePreview file={file} mime={binary.mime} base64={binary.base64} size={binary.size} />
      ) : null}

      {!binaryLoading && binary && !isBinaryImage ? (
        <BinaryPreview
          file={file}
          mime={binary.mime}
          base64={binary.base64}
          size={binary.size}
          truncated={binary.truncated}
          onDownloadFull={() => void downloadFullBinary()}
          downloading={downloading}
        />
      ) : null}

      {!rasterImage && !binary && !buffer?.loading && !buffer?.error && buffer?.opened ? (
        mode === "preview" && isMarkdownFile(file) ? (
          <MarkdownPreview text={text} />
        ) : mode === "preview" && isSvgFile(file) ? (
          <ImagePreview file={file} mime="image/svg+xml" base64={utf8ToBase64(text)} size={buffer.size} />
        ) : (
          <CodeMirrorEditor
            key={`${hostId}:${workspaceId}:${root}:${file}`}
            ref={editorRef}
            value={text}
            langId={lang.id}
            readOnly={!canWrite}
            wordWrap={wordWrap}
            ariaLabel={t("files.editor", { file })}
            jumpLine={jumpLine}
            jumpSeq={jumpSeq}
            findQuery={findOpen ? findQuery : ""}
            replaceQuery={replaceQuery}
            caseSensitive={caseSensitive}
            useRegex={useRegex}
            onChange={(next) => fileBuffers.patch(hostId, workspaceId, root, file, { text: next })}
            onCursor={setCursor}
            onSearchStats={setSearchStats}
            onSave={() => { if (dirty && canWrite) void save(false); }}
            onOpenFind={(withReplace) => { setFindOpen(true); if (withReplace) setReplaceOpen(true); }}
          />
        )
      ) : null}

      {!rasterImage && !binary && buffer?.opened ? (
        <footer
          data-testid={TESTID.files.statusBar}
          className="flex flex-wrap items-center justify-between gap-2 border-t border-(--aui-border) bg-(--aui-side) px-3 py-1 text-xs text-(--aui-muted)"
        >
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>
              {cursor.selected > 0
                ? t("files.cursorSel", { line: cursor.line, col: cursor.col, sel: cursor.selected })
                : t("files.cursorPos", { line: cursor.line, col: cursor.col })}
            </span>
            <span>{lang.label}</span>
            <span>{eolLabel}</span>
            <span>{formatByteSize(buffer.size)}</span>
            <span>{t("files.lines", { n: lines })}</span>
          </div>
          <div className="flex items-center gap-1">
            <Button size="sm" variant={wordWrap ? "secondary" : "ghost"} data-testid={TESTID.files.wrapToggle} onClick={toggleWrap}>
              {wordWrap ? t("files.wrapOn") : t("files.wrapOff")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setFindOpen((open) => !open)}>
              {t("files.editorFind")}
            </Button>
          </div>
        </footer>
      ) : null}

      <ConfirmGate
        open={conflict}
        onOpenChange={(open) => { if (!open) setConflict(false); }}
        title={t("files.conflictTitle")}
        description={t("files.conflictBody", { file })}
        confirmLabel={t("files.overwrite")}
        danger
        onConfirm={() => save(true)}
      />
      <ConfirmGate
        open={confirmReload}
        onOpenChange={setConfirmReload}
        title={t("files.reloadTitle")}
        description={t("files.reloadBody", { file })}
        confirmLabel={t("files.reload")}
        danger
        onConfirm={() => { setConfirmReload(false); void loadText(true); }}
      />
    </div>
  );
}
