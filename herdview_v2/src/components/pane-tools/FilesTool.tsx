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

export function FilesTool({ workspaceId, root }: Props) {
  const { t } = useT();
  const session = useHost();
  const hostId = String(session.id);
  const remembered = filesMemory.get(hostId, workspaceId, root);
  const [expanded, setExpanded] = useState<readonly string[]>(remembered?.expanded ?? []);
  const [folder, setFolder] = useState(remembered?.folder ?? "");
  const [version, setVersion] = useState(0);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const editor = useOpenFile(root, { file: remembered?.file ?? null, opened: remembered?.opened ?? null, text: remembered?.text ?? "" });
  const listings = useListings(root, expanded, version);
  const dirty = isDirty(editor.opened, editor.text);
  const canWrite = session.canAct;

  // Keep the session so a trip to the terminal and back returns to the same file, folder and edits.
  useEffect(() => {
    filesMemory.set(hostId, workspaceId, root, { expanded, folder, file: editor.file, opened: editor.opened, text: editor.text });
  }, [hostId, workspaceId, root, expanded, folder, editor.file, editor.opened, editor.text]);

  const openFolder = (dir: string): void => setExpanded((now) => (now.includes(dir) ? now : [...now, dir]));
  const toggle = (dir: string): void => {
    setFolder(dir);
    setExpanded((now) => (now.includes(dir) ? now.filter((item) => item !== dir) : [...now, dir]));
  };
  const openFile = (rel: string): void => {
    if (dirty && editor.file !== rel) { setDiscarding(rel); return; }
    void editor.open(rel);
  };
  const created = async (rel: string): Promise<void> => {
    setVersion((n) => n + 1);
    await editor.open(rel);
  };

  return (
    <div data-testid={TESTID.files.tool} className="flex h-full min-h-0 flex-col md:flex-row">
      <section aria-label={t("files.tree")} className={`flex min-h-0 flex-col border-(--aui-border) md:w-72 md:border-r ${editor.file ? "hidden md:flex" : "flex-1"}`}>
        <FilesTree
          root={root} listings={listings} expanded={expanded} folder={folder} selectedFile={editor.file} canWrite={canWrite}
          onToggle={toggle} onOpenFile={openFile} onRefresh={() => setVersion((n) => n + 1)} onCreated={created}
        />
      </section>

      <section aria-label={t("files.editor", { file: editor.file ?? "" })} className={`min-h-0 min-w-0 flex-1 flex-col ${editor.file ? "flex" : "hidden md:flex"}`}>
        <FilesEditor
          root={root} editor={editor} dirty={dirty} canWrite={canWrite}
          onBack={() => (dirty ? setDiscarding("") : editor.close())}
          onCrumb={(dir, open) => { setFolder(dir); if (open) openFolder(dir); }}
        />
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
