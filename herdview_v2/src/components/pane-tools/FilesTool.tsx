"use client";

/*
 * Files pane tool (ticket 09, six jobs). Layout borrowed from the base `file-tree` + `code-editor` screens (T3, read, not
 * imported): a head row (filter, sort, new file, count), a lazy tree, then the opened file with a breadcrumb, a back button,
 * copy path and a plain editor. Dropped: syntax colouring, tabs of open files. Built from T2: base button, text-field,
 * text-area, badge, select; kit ConfirmGate. Reads and writes go through the unchanged `ui/files/*` hooks; the opened
 * file survives a switch to the terminal and back through `filesMemory`.
 * Ctrl/Cmd+S saves; the "Unsaved" marker shows while the text differs from the host copy; a lost race (`fs_conflict`)
 * says so and asks before overwriting; Cancel writes nothing; a new file is checked by `newFileProblem` first.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { ancestorsOf, isDirty, joinPath, lineCount, newFileProblem, parentOf } from "@/lib/client/files";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { type FsEntry } from "@/lib/protocol/fs";
import { filesMemory } from "@/ui/files/filesMemory";
import { matchCount, matchesDeep, shownEntries, type TreeSort } from "@/ui/files/tree-model";
import { fsCall, fsFailureText, type Listing, useListings } from "@/ui/files/useFiles";
import { useOpenFile } from "@/ui/files/useOpenFile";

interface Props {
  workspaceId: string;
  /** Worktree root the tool reads and writes in. */
  root: string;
}

export function FilesTool({ workspaceId, root }: Props) {
  const { t } = useT();
  const session = useHost();
  const hostId = String(session.id);
  const remembered = filesMemory.get(hostId, workspaceId, root);
  const [expanded, setExpanded] = useState<readonly string[]>(remembered?.expanded ?? []);
  const [folder, setFolder] = useState(remembered?.folder ?? "");
  const [version, setVersion] = useState(0);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<TreeSort>("name");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [discarding, setDiscarding] = useState<string | null>(null);
  const editor = useOpenFile(root, { file: remembered?.file ?? null, opened: remembered?.opened ?? null, text: remembered?.text ?? "" });
  const listings = useListings(root, expanded, version);
  const dirty = isDirty(editor.opened, editor.text);
  const rootListing = listings[""];
  const canWrite = session.canAct;

  // Keep the session so a trip to the terminal and back returns to the same file, folder and edits.
  useEffect(() => {
    filesMemory.set(hostId, workspaceId, root, { expanded, folder, file: editor.file, opened: editor.opened, text: editor.text });
  }, [hostId, workspaceId, root, expanded, folder, editor.file, editor.opened, editor.text]);

  // Ctrl+S / Cmd+S saves, only while the editor has the focus.
  const area = useRef<HTMLTextAreaElement>(null);
  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    if (dirty && canWrite) void editor.save(false);
  };

  const toggle = (dir: string): void => {
    setFolder(dir);
    setExpanded((now) => (now.includes(dir) ? now.filter((item) => item !== dir) : [...now, dir]));
  };

  const openFile = (rel: string): void => {
    if (dirty && editor.file !== rel) { setDiscarding(rel); return; }
    void editor.open(rel);
  };

  const taken = useMemo(() => {
    const here = listings[folder];
    return here?.phase === "ready" ? here.data.entries.map((entry) => entry.name) : [];
  }, [listings, folder]);
  const problem = newFileProblem(newName, taken);

  const create = async (): Promise<void> => {
    if (problem !== null) return;
    const rel = joinPath(folder, newName.trim());
    try {
      await fsCall(session, "fs.write", root, { file: rel, text: "", baseMtimeMs: null });
      toast({ tone: "ok", message: t("files.created", { file: rel }) });
      setCreating(false);
      setNewName("");
      setVersion((n) => n + 1);
      await editor.open(rel);
    } catch (failure) {
      const known = (failure as { code?: string } | null)?.code;
      toast({ tone: "danger", message: fsFailureText(t, { code: known, message: failure instanceof Error ? failure.message : String(failure) }) });
    }
  };

  const copyPath = async (): Promise<void> => {
    if (!editor.file) return;
    try {
      await navigator.clipboard.writeText(joinPath(root, editor.file));
      toast({ tone: "ok", message: t("pane.copyId") });
    } catch (failure) {
      toast({ tone: "danger", message: failure instanceof Error ? failure.message : String(failure) });
    }
  };

  const rows = (dir: string, depth: number): React.ReactNode => {
    const listing: Listing | undefined = listings[dir];
    if (!listing || listing.phase === "loading") return <li role="none" className="px-3 py-1 text-xs text-(--aui-muted)" style={{ paddingLeft: 12 + depth * 14 }}>{t("files.loading")}</li>;
    if (listing.phase === "error") return <li role="none" className="px-3 py-1 text-xs text-(--aui-danger)" style={{ paddingLeft: 12 + depth * 14 }}>{fsFailureText(t, listing.failure)}</li>;
    const entries = shownEntries(listing.data.entries, sort).filter((entry) => matchesDeep(entry, dir, listings, filter));
    if (entries.length === 0) return <li role="none" className="px-3 py-1 text-xs text-(--aui-muted)" style={{ paddingLeft: 12 + depth * 14 }}>{dir === "" ? t("files.filterNone") : t("files.emptyDir")}</li>;
    return entries.map((entry: FsEntry) => {
      const rel = joinPath(dir, entry.name);
      const isDir = entry.kind === "dir";
      const open = expanded.includes(rel);
      return (
        <li key={rel} role="none">
          <button
            type="button"
            role="treeitem"
            aria-expanded={isDir ? open : undefined}
            aria-selected={editor.file === rel}
            data-testid={TESTID.files.row}
            data-key={rel}
            data-kind={entry.kind}
            data-health={editor.file === rel ? "open" : "ok"}
            disabled={entry.kind === "other"}
            onClick={() => (isDir ? toggle(rel) : openFile(rel))}
            style={{ paddingLeft: 12 + depth * 14 }}
            className={`flex w-full items-center gap-2 py-1 pr-3 text-left text-sm pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${editor.file === rel ? "bg-(--aui-subtle) font-medium" : ""}`}
          >
            <span aria-hidden="true" className="w-3 text-xs text-(--aui-muted)">{isDir ? (open ? "v" : ">") : ""}</span>
            <span className="truncate">{entry.name}</span>
          </button>
          {isDir && open ? <ul role="group" className="m-0 list-none p-0">{rows(rel, depth + 1)}</ul> : null}
        </li>
      );
    });
  };

  const total = rootListing?.phase === "ready" ? rootListing.data.entries.length : 0;
  const shown = rootListing?.phase === "ready" ? matchCount(rootListing.data.entries, "", listings, filter) : 0;
  const crumbs = editor.file ? ancestorsOf(editor.file) : [];

  return (
    <div data-testid={TESTID.files.tool} className="flex h-full min-h-0 flex-col md:flex-row">
      <section aria-label={t("files.tree")} className={`flex min-h-0 flex-col border-(--aui-border) md:w-72 md:border-r ${editor.file ? "hidden md:flex" : "flex-1"}`}>
        <div className="flex flex-col gap-2 border-b border-(--aui-border) p-2">
          <TextField label={t("files.filter")} placeholder={t("files.filterHint")} value={filter} onChange={(event) => setFilter(event.target.value)} data-testid={TESTID.files.filter} />
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" className="pointer-coarse:min-h-11" data-testid={TESTID.files.sort} onClick={() => setSort((now) => (now === "name" ? "name-desc" : "name"))}>
              {sort === "name" ? t("files.sortName") : t("files.sortNameDesc")}
            </Button>
            <Button size="sm" variant="secondary" className="pointer-coarse:min-h-11" disabled={!canWrite} data-testid={TESTID.files.newFile} onClick={() => setCreating((now) => !now)}>{t("files.newFile")}</Button>
            <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={() => setVersion((n) => n + 1)}>{t("files.refresh")}</Button>
            <span data-testid={TESTID.files.count} className="ml-auto text-xs tabular-nums text-(--aui-muted)">{filter.trim() === "" ? t("files.count", { n: total }) : t("files.countOf", { shown, n: total })}</span>
          </div>
          {creating ? (
            <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void create(); }}>
              <TextField label={t("files.newFileIn", { dir: folder === "" ? "/" : folder })} value={newName} onChange={(event) => setNewName(event.target.value)} error={newName !== "" && problem ? t(`files.problem.${problem}`) : undefined} data-testid={TESTID.files.newName} />
              {newName === "" ? <span data-testid={TESTID.files.problem} className="sr-only">{t("files.problem.empty")}</span> : null}
              <div><Button type="submit" size="sm" disabled={problem !== null || !canWrite} data-testid={TESTID.files.create}>{t("files.create")}</Button></div>
            </form>
          ) : null}
        </div>
        <ul role="tree" aria-label={t("files.tree")} data-testid={TESTID.files.tree} className="m-0 min-h-0 flex-1 list-none overflow-auto p-0">{rows("", 0)}</ul>
        {rootListing?.phase === "ready" && rootListing.data.truncated ? <p className="p-2 text-xs text-(--aui-muted)">{t("files.truncated")}</p> : null}
      </section>

      <section aria-label={t("files.editor", { file: editor.file ?? "" })} className={`min-h-0 min-w-0 flex-1 flex-col ${editor.file ? "flex" : "hidden md:flex"}`}>
        {!editor.file ? (
          <div className="p-4 text-sm"><p className="font-medium">{t("files.pick")}</p><p className="text-(--aui-muted)">{t("files.pickHint")}</p></div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-(--aui-border) px-2 py-1.5">
              <Button size="sm" variant="ghost" className="md:hidden pointer-coarse:min-h-11" data-testid={TESTID.files.back} onClick={() => (dirty ? setDiscarding("") : editor.close())}>{t("files.backToTree")}</Button>
              <nav aria-label={t("files.filePath")} data-testid={TESTID.files.breadcrumb} className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs">
                <button type="button" className="text-(--aui-muted) underline-offset-2 hover:underline" data-testid={TESTID.files.crumb} data-key="" onClick={() => { setFolder(""); }}>{t("files.folderPath")}</button>
                {crumbs.map((crumb) => {
                  const last = crumb === editor.file;
                  return (
                    <span key={crumb} className="flex items-center gap-1">
                      <span aria-hidden="true" className="text-(--aui-muted)">/</span>
                      <button type="button" aria-current={last ? "page" : undefined} data-testid={TESTID.files.crumb} data-key={crumb}
                        className={last ? "font-medium" : "text-(--aui-muted) underline-offset-2 hover:underline"}
                        onClick={() => { if (!last) { setFolder(crumb); setExpanded((now) => (now.includes(crumb) ? now : [...now, crumb])); } }}>
                        {crumb.slice(parentOf(crumb) === "" ? 0 : parentOf(crumb).length + 1)}
                      </button>
                    </span>
                  );
                })}
              </nav>
              {dirty ? <span data-testid={TESTID.files.unsaved}><Badge>{t("files.unsaved")}</Badge></span> : null}
              <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.files.copyPath} onClick={() => void copyPath()}>{t("pane.copyId")}</Button>
              <Button size="sm" disabled={!dirty || !canWrite || editor.saving} data-testid={TESTID.files.save} onClick={() => void editor.save(false)}>{t("files.save")}</Button>
            </div>
            {editor.loading ? <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.loading")}</p> : null}
            {editor.error ? <p role="alert" className="p-3 text-sm text-(--aui-danger)">{fsFailureText(t, editor.error)}</p> : null}
            {!editor.loading && !editor.error && editor.opened ? (
              <>
                {!canWrite ? <p className="px-3 pt-2 text-xs text-(--aui-muted)">{t("files.readOnly")}</p> : null}
                <TextArea
                  ref={area}
                  label={t("files.editor", { file: editor.file ?? "" })}
                  value={editor.text}
                  readOnly={!canWrite}
                  spellCheck={false}
                  minRows={12}
                  className="font-mono text-sm"
                  onKeyDown={onKeyDown}
                  onChange={(event) => editor.setText(event.target.value)}
                  data-testid={TESTID.files.editor}
                />
                <p className="px-3 pb-2 text-xs text-(--aui-muted)">{t("files.lines", { n: lineCount(editor.text) })}</p>
              </>
            ) : null}
          </>
        )}
      </section>

      <ConfirmGate
        open={editor.conflict}
        onOpenChange={(open) => { if (!open) editor.setConflict(false); }}
        title={t("files.conflictTitle")}
        description={t("files.conflictBody", { file: editor.file ?? "" })}
        confirmLabel={t("files.overwrite")}
        danger
        onConfirm={() => editor.save(true)}
      />
      <ConfirmGate
        open={discarding !== null}
        onOpenChange={(open) => { if (!open) setDiscarding(null); }}
        title={t("files.discardTitle")}
        description={t("files.discardBody", { file: editor.file ?? "" })}
        confirmLabel={t("files.discard")}
        danger
        onConfirm={() => { const next = discarding; setDiscarding(null); if (next) void editor.open(next); else editor.close(); }}
      />
    </div>
  );
}
