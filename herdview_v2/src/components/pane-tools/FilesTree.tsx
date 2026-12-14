"use client";

/*
 * The Files tool's left side (split out of `FilesTool.tsx`, markup and test ids unchanged): the head row (filter, sort, new
 * file, refresh, count), the new-file form, and the lazy tree. The filter, the sort and the new-file form are this side's
 * own state; which folders are open, the selected file and every read are the tool's, passed in.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useMemo, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { joinPath, newFileProblem } from "@/lib/client/files";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { readFsSearch, type FsEntry, type FsSearchHit } from "@/lib/protocol/fs";
import { matchCount, matchesDeep, shownEntries, type TreeSort } from "@/ui/files/tree-model";
import { fsCall, fsFailureText, type Listing } from "@/ui/files/useFiles";

/** A tree row's left padding: a base plus one step per level of depth. */
const TREE_BASE_INDENT_PX = 12;
const TREE_LEVEL_INDENT_PX = 14;
const indentOf = (depth: number): number => TREE_BASE_INDENT_PX + depth * TREE_LEVEL_INDENT_PX;
const NOTE_ROW = "px-3 py-1 text-xs";

export interface FilesTreeProps {
  root: string;
  rootLabel?: string;
  isRepo?: boolean;
  listings: Readonly<Record<string, Listing>>;
  expanded: readonly string[];
  folder: string;
  selectedFile: string | null;
  canWrite: boolean;
  onToggle(dir: string): void;
  onOpenFile(rel: string, line?: number): void;
  onRefresh(): void;
  /** A new file was written: the tool refreshes the listings and opens it. */
  onCreated(rel: string): Promise<void>;
  /** A file or folder was renamed or deleted: update open tabs/editor if affected. */
  onMutated?(event: { kind: "rename"; from: string; to: string } | { kind: "delete"; target: string }): void;
}

/** Same shape the original inline catch built; `code` stays optional as before. */
const failureOf = (failure: unknown): Parameters<typeof fsFailureText>[1] => ({
  code: (failure as { code?: string } | null)?.code,
  message: failure instanceof Error ? failure.message : String(failure),
} as Parameters<typeof fsFailureText>[1]);

interface RowOps {
  onRename(rel: string): void;
  onDelete(rel: string, isDir: boolean): void;
}

/** The tree's rows for one folder, recursing into the open ones. */
function TreeRows({ dir, depth, props, filter, sort, ops }: { dir: string; depth: number; props: FilesTreeProps; filter: string; sort: TreeSort; ops: RowOps }): ReactNode {
  const { t } = useT();
  const { listings, expanded, selectedFile } = props;
  const listing: Listing | undefined = listings[dir];
  const note = (tone: string, text: string): ReactNode => (
    <li role="none" className={`${NOTE_ROW} ${tone}`} style={{ paddingLeft: indentOf(depth) }}>{text}</li>
  );
  if (!listing || listing.phase === "loading") return note("text-(--aui-muted)", t("files.loading"));
  if (listing.phase === "error") return note("text-(--aui-danger)", fsFailureText(t, listing.failure));
  const entries = shownEntries(listing.data.entries, sort).filter((entry) => matchesDeep(entry, dir, listings, filter));
  if (entries.length === 0) return note("text-(--aui-muted)", dir === "" ? t("files.filterNone") : t("files.emptyDir"));
  return entries.map((entry: FsEntry) => {
    const rel = joinPath(dir, entry.name);
    const isDir = entry.kind === "dir";
    const open = expanded.includes(rel);
    const selected = selectedFile === rel;
    return (
      <li key={rel} role="none">
        <div className={`group flex items-center pr-1 ${selected ? "bg-(--aui-subtle)" : ""}`}>
          <button
            type="button"
            role="treeitem"
            aria-expanded={isDir ? open : undefined}
            aria-selected={selected}
            data-testid={TESTID.files.row}
            data-key={rel}
            data-kind={entry.kind}
            data-health={selected ? "open" : "ok"}
            disabled={entry.kind === "other"}
            onClick={() => (isDir ? props.onToggle(rel) : props.onOpenFile(rel))}
            style={{ paddingLeft: indentOf(depth) }}
            className={`flex min-w-0 flex-1 items-center gap-2 py-1 pr-2 text-left text-sm pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${selected ? "font-medium" : ""}`}
          >
            <span aria-hidden="true" className="w-3 text-xs text-(--aui-muted)">{isDir ? (open ? "v" : ">") : ""}</span>
            <span className="truncate">{entry.name}</span>
          </button>
          {props.canWrite && entry.kind !== "other" ? (
            <span className="flex shrink-0 items-center gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                aria-label={`${t("files.rename")} ${entry.name}`}
                data-testid={TESTID.files.rowRename}
                data-key={rel}
                onClick={() => ops.onRename(rel)}
                className="rounded px-1.5 py-0.5 text-xs text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
              >
                {t("files.rename")}
              </button>
              <button
                type="button"
                aria-label={`${t("files.delete")} ${entry.name}`}
                data-testid={TESTID.files.rowDelete}
                data-key={rel}
                onClick={() => ops.onDelete(rel, isDir)}
                className="rounded px-1.5 py-0.5 text-xs text-(--aui-danger) hover:bg-(--aui-subtle)"
              >
                ×
              </button>
            </span>
          ) : null}
        </div>
        {isDir && open ? <ul role="group" className="m-0 list-none p-0"><TreeRows dir={rel} depth={depth + 1} props={props} filter={filter} sort={sort} ops={ops} /></ul> : null}
      </li>
    );
  });
}

/** New-file or new-folder form: validated with `newFileProblem` before calling fs.write / fs.mkdir. */
function CreateEntryForm({ mode, props, taken, onDone }: { mode: "file" | "folder"; props: FilesTreeProps; taken: string[]; onDone: () => void }) {
  const { t } = useT();
  const session = useHost();
  const [name, setName] = useState("");
  const problem = newFileProblem(name, taken);
  const create = async (): Promise<void> => {
    if (problem !== null) return;
    const rel = joinPath(props.folder, name.trim());
    try {
      if (mode === "file") {
        await fsCall(session, "fs.write", props.root, { file: rel, text: "", baseMtimeMs: null });
        toast({ tone: "ok", message: t("files.created", { file: rel }) });
        setName("");
        onDone();
        await props.onCreated(rel);
      } else {
        await fsCall(session, "fs.mkdir", props.root, { dir: rel });
        toast({ tone: "ok", message: t("files.folderCreated", { dir: rel }) });
        setName("");
        onDone();
        props.onRefresh();
      }
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    }
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void create(); }}>
      <TextField
        label={t(mode === "file" ? "files.newFileIn" : "files.newFolderIn", { dir: props.folder === "" ? "/" : props.folder })}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={name !== "" && problem ? t(`files.problem.${problem}`) : undefined}
        data-testid={TESTID.files.newName}
      />
      {name === "" ? <span data-testid={TESTID.files.problem} className="sr-only">{t("files.problem.empty")}</span> : null}
      <div><Button type="submit" size="sm" disabled={problem !== null || !props.canWrite} data-testid={TESTID.files.create}>{t("files.create")}</Button></div>
    </form>
  );
}

/** Repo-wide search (by path or inside text files) via `fs.search`. */
function RepoSearch({ root, onOpenFile }: { root: string; onOpenFile: (rel: string, line?: number) => void }) {
  const { t } = useT();
  const session = useHost();
  const [query, setQuery] = useState("");
  const [content, setContent] = useState(false);
  const [hits, setHits] = useState<FsSearchHit[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (): Promise<void> => {
    const q = query.trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      const res = readFsSearch(await fsCall(session, "fs.search", root, { query: q, content }));
      setHits(res.hits);
      setTruncated(res.truncated);
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 border-t border-(--aui-border) pt-2">
      <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <TextField
          placeholder={t("files.searchPlaceholder")}
          value={query}
          onChange={(e) => { setQuery(e.target.value); if (e.target.value === "") setHits(null); }}
          data-testid={TESTID.files.searchInput}
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="sm" variant="secondary" disabled={busy || query.trim() === ""}>{t("files.searchRun")}</Button>
      </form>
      <Checkbox label={t("files.searchContent")} checked={content} onChange={(e) => setContent(e.target.checked)} />
      {hits !== null && (
        <div data-testid={TESTID.files.searchResults} className="max-h-40 overflow-auto rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface)">
          {hits.length === 0 ? (
            <p className="m-0 p-2 text-xs text-(--aui-muted)">{t("files.searchEmpty")}</p>
          ) : (
            <ul className="m-0 list-none divide-y divide-(--aui-border) p-0">
              {hits.map((hit, idx) => (
                <li key={`${hit.file}:${hit.line ?? idx}`}>
                  <button
                    type="button"
                    disabled={hit.kind !== "file"}
                    onClick={() => onOpenFile(hit.file, hit.line)}
                    className="flex w-full flex-col px-2 py-1 text-left text-xs hover:bg-(--aui-subtle)"
                  >
                    <span className="truncate font-mono text-(--aui-ink)">{hit.file}{hit.line ? `:${hit.line}` : ""}</span>
                    {hit.snippet ? <span className="truncate text-(--aui-muted)">{hit.snippet}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {truncated ? <p className="m-0 px-2 py-1 text-xs text-(--aui-muted)">{t("files.searchTruncated", { n: hits.length })}</p> : null}
        </div>
      )}
    </div>
  );
}

export function FilesTree(props: FilesTreeProps) {
  const { t } = useT();
  const session = useHost();
  const { listings, folder, canWrite } = props;
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<TreeSort>("name");
  const [creating, setCreating] = useState<null | "file" | "folder">(null);
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [deleting, setDeleting] = useState<{ target: string; isDir: boolean; recursive: boolean } | null>(null);
  const rootListing = listings[""];
  const taken = useMemo(() => {
    const here = listings[folder];
    return here?.phase === "ready" ? here.data.entries.map((entry) => entry.name) : [];
  }, [listings, folder]);
  const total = rootListing?.phase === "ready" ? rootListing.data.entries.length : 0;
  const shown = rootListing?.phase === "ready" ? matchCount(rootListing.data.entries, "", listings, filter) : 0;
  const countText = filter.trim() === "" ? t("files.count", { n: total }) : t("files.countOf", { shown, n: total });
  const coarse = "pointer-coarse:min-h-11";

  const submitRename = async (): Promise<void> => {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (!to || to === renaming.from) return;
    try {
      await fsCall(session, "fs.rename", props.root, { from: renaming.from, to });
      toast({ tone: "ok", message: t("files.renamed", { path: to }) });
      const done = { kind: "rename" as const, from: renaming.from, to };
      setRenaming(null);
      props.onRefresh();
      props.onMutated?.(done);
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await fsCall(session, "fs.delete", props.root, { target: deleting.target, recursive: deleting.recursive });
      toast({ tone: "ok", message: t("files.deleted", { path: deleting.target }) });
      const done = { kind: "delete" as const, target: deleting.target };
      setDeleting(null);
      props.onRefresh();
      props.onMutated?.(done);
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    }
  };

  return (
    <>
      {props.rootLabel ? (
        <header className="flex items-center gap-2 border-b border-(--aui-border) px-3 py-1.5 text-xs">
          <span className="min-w-0 flex-1 truncate font-medium text-(--aui-ink)" title={props.root}>{props.rootLabel}</span>
          {props.isRepo === false ? <Badge>{t("files.nonGitBadge")}</Badge> : null}
        </header>
      ) : null}
      <div className="flex flex-col gap-2 border-b border-(--aui-border) p-2">
        <TextField label={t("files.filter")} placeholder={t("files.filterHint")} value={filter} onChange={(event) => setFilter(event.target.value)} data-testid={TESTID.files.filter} />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="secondary" className={coarse} data-testid={TESTID.files.sort} onClick={() => setSort((now) => (now === "name" ? "name-desc" : "name"))}>
            {sort === "name" ? t("files.sortName") : t("files.sortNameDesc")}
          </Button>
          <Button size="sm" variant="secondary" className={coarse} disabled={!canWrite} data-testid={TESTID.files.newFile} onClick={() => setCreating((now) => (now === "file" ? null : "file"))}>
            {t("files.newFile")}
          </Button>
          <Button size="sm" variant="secondary" className={coarse} disabled={!canWrite} data-testid={TESTID.files.newFolder} onClick={() => setCreating((now) => (now === "folder" ? null : "folder"))}>
            {t("files.newFolder")}
          </Button>
          <Button size="sm" variant="ghost" className={coarse} onClick={props.onRefresh}>{t("files.refresh")}</Button>
          <span data-testid={TESTID.files.count} className="ml-auto text-xs tabular-nums text-(--aui-muted)">{countText}</span>
        </div>
        {creating ? <CreateEntryForm mode={creating} props={props} taken={taken} onDone={() => setCreating(null)} /> : null}
        <RepoSearch root={props.root} onOpenFile={props.onOpenFile} />
      </div>
      <ul role="tree" aria-label={t("files.tree")} data-testid={TESTID.files.tree} className="m-0 min-h-0 flex-1 list-none overflow-auto p-0">
        <TreeRows
          dir="" depth={0} props={props} filter={filter} sort={sort}
          ops={{
            onRename: (rel) => setRenaming({ from: rel, to: rel }),
            onDelete: (rel, isDir) => setDeleting({ target: rel, isDir, recursive: false }),
          }}
        />
      </ul>
      {rootListing?.phase === "ready" && rootListing.data.truncated ? (
        <p data-testid={TESTID.files.truncatedNote} className="border-t border-(--aui-border) p-2 text-xs text-(--aui-muted)">
          {t("files.truncated", { n: rootListing.data.entries.length })}
        </p>
      ) : null}

      <Dialog open={renaming !== null} onOpenChange={(open) => { if (!open) setRenaming(null); }} title={t("files.renameTitle", { path: renaming?.from ?? "" })} size="sm">
        {renaming && (
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submitRename(); }}>
            <TextField
              label={t("files.renameLabel")}
              value={renaming.to}
              onChange={(e) => setRenaming({ ...renaming, to: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)}>{t("kit.confirm.cancel")}</Button>
              <Button type="submit" size="sm" variant="primary" disabled={!renaming.to.trim() || renaming.to.trim() === renaming.from}>{t("files.rename")}</Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmGate
        open={deleting !== null}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title={t("files.deleteTitle", { path: deleting?.target ?? "" })}
        description={t("files.deleteBody", { path: deleting?.target ?? "" })}
        confirmLabel={t("files.delete")}
        danger
        onConfirm={() => void confirmDelete()}
      >
        {deleting?.isDir ? (
          <Checkbox
            label={t("files.deleteRecursive")}
            checked={deleting.recursive}
            onChange={(e) => setDeleting({ ...deleting, recursive: e.target.checked })}
          />
        ) : null}
      </ConfirmGate>
    </>
  );
}
