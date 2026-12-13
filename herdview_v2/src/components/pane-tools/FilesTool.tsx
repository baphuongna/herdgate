"use client";

/*
 * Files pane tool (ticket 09, six jobs). Layout borrowed from the base `file-tree` + `code-editor` screens (T3, read, not
 * imported): a head row (filter, sort, new file, count), a lazy tree, then the opened file with a breadcrumb, a back button,
 * copy path and a plain editor. Dropped: syntax colouring, tabs of open files. Built from T2: base button, text-field,
 * text-area, badge, select; kit ConfirmGate. Reads and writes go through the unchanged `ui/files/*` hooks; the opened
 * file survives a switch to the terminal and back through `filesMemory`.
 * Ctrl/Cmd+S saves; the "Unsaved" marker shows while the text differs from the host copy; a lost race (`fs_conflict`)
 * says so and asks before overwriting; Cancel writes nothing; a new file is checked by `newFileProblem` first.
 * This file owns the state the two sides share and the two confirmations; `FilesTree` and `FilesEditor` draw the sides.
 */
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { isDirty } from "@/lib/client/files";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { filesMemory } from "@/ui/files/filesMemory";
import { useListings } from "@/ui/files/useFiles";
import { useOpenFile } from "@/ui/files/useOpenFile";
import { FilesEditor } from "./FilesEditor";
import { FilesTree } from "./FilesTree";

interface Props {
  workspaceId: string;
  /** Worktree root the tool reads and writes in. */
  root: string;
}

type OpenFile = ReturnType<typeof useOpenFile>;

/** The state both sides share: expanded folders, the chosen folder, listings, the open file and the remembered session. */
function useFilesToolState(workspaceId: string, root: string) {
  const session = useHost();
  const hostId = String(session.id);
  const remembered = filesMemory.get(hostId, workspaceId, root);
  const [expanded, setExpanded] = useState<readonly string[]>(remembered?.expanded ?? []);
  const [folder, setFolder] = useState(remembered?.folder ?? "");
  const [version, setVersion] = useState(0);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>(() => (remembered?.file ? [remembered.file] : []));
  const editor = useOpenFile(root, { file: remembered?.file ?? null, opened: remembered?.opened ?? null, text: remembered?.text ?? "" });
  const listings = useListings(root, expanded, version);
  const dirty = isDirty(editor.opened, editor.text);

  // Keep the session so a trip to the terminal and back returns to the same file, folder and edits.
  useEffect(() => {
    filesMemory.set(hostId, workspaceId, root, { expanded, folder, file: editor.file, opened: editor.opened, text: editor.text });
  }, [hostId, workspaceId, root, expanded, folder, editor.file, editor.opened, editor.text]);

  const rememberTab = (rel: string): void => {
    setOpenTabs((now) => (now.includes(rel) ? now : [...now.slice(-7), rel]));
  };
  const openFolder = (dir: string): void => setExpanded((now) => (now.includes(dir) ? now : [...now, dir]));
  const toggle = (dir: string): void => {
    setFolder(dir);
    setExpanded((now) => (now.includes(dir) ? now.filter((item) => item !== dir) : [...now, dir]));
  };
  const openFile = (rel: string): void => {
    if (dirty && editor.file !== rel) { setDiscarding(rel); return; }
    rememberTab(rel);
    void editor.open(rel);
  };
  const closeTab = (rel: string): void => {
    setOpenTabs((now) => {
      const rest = now.filter((item) => item !== rel);
      if (editor.file === rel) {
        if (rest.length > 0) void editor.open(rest[rest.length - 1]!);
        else editor.close();
      }
      return rest;
    });
  };
  const refresh = (): void => setVersion((n) => n + 1);
  const created = async (rel: string): Promise<void> => {
    refresh();
    rememberTab(rel);
    await editor.open(rel);
  };
  const onMutated = (event: { kind: "rename"; from: string; to: string } | { kind: "delete"; target: string }): void => {
    if (event.kind === "delete") {
      const matches = (p: string) => p === event.target || p.startsWith(`${event.target}/`);
      setOpenTabs((now) => now.filter((p) => !matches(p)));
      if (editor.file && matches(editor.file)) editor.close();
      return;
    }
    const remap = (p: string) => (p === event.from ? event.to : p.startsWith(`${event.from}/`) ? `${event.to}${p.slice(event.from.length)}` : p);
    setOpenTabs((now) => now.map(remap));
    if (editor.file) {
      const next = remap(editor.file);
      if (next !== editor.file) void editor.open(next);
    }
  };
  const onCrumb = (dir: string, open: boolean): void => { setFolder(dir); if (open) openFolder(dir); };

  return { canWrite: session.canAct, expanded, folder, openTabs, discarding, setDiscarding, editor, listings, dirty, toggle, openFile, closeTab, refresh, created, onMutated, onCrumb };
}

/** The two confirmations: overwrite after a lost save race, and discard unsaved edits. */
function FilesGates({ editor, discarding, setDiscarding }: { editor: OpenFile; discarding: string | null; setDiscarding: (next: string | null) => void }) {
  const { t } = useT();
  return (
    <>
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
    </>
  );
}

export function FilesTool({ workspaceId, root }: Props) {
  const { t } = useT();
  const state = useFilesToolState(workspaceId, root);
  const { editor, dirty, canWrite } = state;

  return (
    <div data-testid={TESTID.files.tool} className="flex h-full min-h-0 flex-col md:flex-row">
      <section aria-label={t("files.tree")} className={`flex min-h-0 flex-col border-(--aui-border) md:w-72 md:border-r ${editor.file ? "hidden md:flex" : "flex-1"}`}>
        <FilesTree
          root={root} listings={state.listings} expanded={state.expanded} folder={state.folder} selectedFile={editor.file} canWrite={canWrite}
          onToggle={state.toggle} onOpenFile={state.openFile} onRefresh={state.refresh} onCreated={state.created} onMutated={state.onMutated}
        />
      </section>

      <section aria-label={t("files.editor", { file: editor.file ?? "" })} className={`min-h-0 min-w-0 flex-1 flex-col ${editor.file ? "flex" : "hidden md:flex"}`}>
        <FilesEditor
          root={root} editor={editor} dirty={dirty} canWrite={canWrite}
          openTabs={state.openTabs}
          onSelectTab={state.openFile}
          onCloseTab={state.closeTab}
          onBack={() => (dirty ? state.setDiscarding("") : editor.close())}
          onCrumb={state.onCrumb}
        />
      </section>

      <FilesGates editor={editor} discarding={state.discarding} setDiscarding={state.setDiscarding} />
    </div>
  );
}
