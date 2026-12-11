"use client";

/*
 * The Files tool's left side (split out of `FilesTool.tsx`, markup and test ids unchanged): the head row (filter, sort, new
 * file, refresh, count), the new-file form, and the lazy tree. The filter, the sort and the new-file form are this side's
 * own state; which folders are open, the selected file and every read are the tool's, passed in.
 */
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useMemo, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { joinPath, newFileProblem } from "@/lib/client/files";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import type { FsEntry } from "@/lib/protocol/fs";
import { matchCount, matchesDeep, shownEntries, type TreeSort } from "@/ui/files/tree-model";
import { fsCall, fsFailureText, type Listing } from "@/ui/files/useFiles";

/** A tree row's left padding: a base plus one step per level of depth. */
const TREE_BASE_INDENT_PX = 12;
const TREE_LEVEL_INDENT_PX = 14;
const indentOf = (depth: number): number => TREE_BASE_INDENT_PX + depth * TREE_LEVEL_INDENT_PX;
const NOTE_ROW = "px-3 py-1 text-xs";

export interface FilesTreeProps {
  root: string;
  listings: Readonly<Record<string, Listing>>;
  expanded: readonly string[];
  folder: string;
  selectedFile: string | null;
  canWrite: boolean;
  onToggle(dir: string): void;
  onOpenFile(rel: string): void;
  onRefresh(): void;
  /** A new file was written: the tool refreshes the listings and opens it. */
  onCreated(rel: string): Promise<void>;
}

/** Same shape the original inline catch built; `code` stays optional as before. */
const failureOf = (failure: unknown): Parameters<typeof fsFailureText>[1] => ({
  code: (failure as { code?: string } | null)?.code,
  message: failure instanceof Error ? failure.message : String(failure),
} as Parameters<typeof fsFailureText>[1]);

/** The tree's rows for one folder, recursing into the open ones. */
function TreeRows({ dir, depth, props, filter, sort }: { dir: string; depth: number; props: FilesTreeProps; filter: string; sort: TreeSort }): ReactNode {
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
          className={`flex w-full items-center gap-2 py-1 pr-3 text-left text-sm pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${selected ? "bg-(--aui-subtle) font-medium" : ""}`}
        >
          <span aria-hidden="true" className="w-3 text-xs text-(--aui-muted)">{isDir ? (open ? "v" : ">") : ""}</span>
          <span className="truncate">{entry.name}</span>
        </button>
        {isDir && open ? <ul role="group" className="m-0 list-none p-0"><TreeRows dir={rel} depth={depth + 1} props={props} filter={filter} sort={sort} /></ul> : null}
      </li>
    );
  });
}

/** The new-file form: the name is checked by `newFileProblem` before anything is written. */
function NewFileForm({ props, taken }: { props: FilesTreeProps; taken: string[] }) {
  const { t } = useT();
  const session = useHost();
  const [name, setName] = useState("");
  const problem = newFileProblem(name, taken);
  const create = async (): Promise<void> => {
    if (problem !== null) return;
    const rel = joinPath(props.folder, name.trim());
    try {
      await fsCall(session, "fs.write", props.root, { file: rel, text: "", baseMtimeMs: null });
      toast({ tone: "ok", message: t("files.created", { file: rel }) });
      setName("");
      await props.onCreated(rel);
    } catch (failure) {
      toast({ tone: "danger", message: fsFailureText(t, failureOf(failure)) });
    }
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void create(); }}>
      <TextField
        label={t("files.newFileIn", { dir: props.folder === "" ? "/" : props.folder })}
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

export function FilesTree(props: FilesTreeProps) {
  const { t } = useT();
  const { listings, folder, canWrite } = props;
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<TreeSort>("name");
  const [creating, setCreating] = useState(false);
  const rootListing = listings[""];
  const taken = useMemo(() => {
    const here = listings[folder];
    return here?.phase === "ready" ? here.data.entries.map((entry) => entry.name) : [];
  }, [listings, folder]);
  const total = rootListing?.phase === "ready" ? rootListing.data.entries.length : 0;
  const shown = rootListing?.phase === "ready" ? matchCount(rootListing.data.entries, "", listings, filter) : 0;
  const countText = filter.trim() === "" ? t("files.count", { n: total }) : t("files.countOf", { shown, n: total });
  const coarse = "pointer-coarse:min-h-11";

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-(--aui-border) p-2">
        <TextField label={t("files.filter")} placeholder={t("files.filterHint")} value={filter} onChange={(event) => setFilter(event.target.value)} data-testid={TESTID.files.filter} />
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" className={coarse} data-testid={TESTID.files.sort} onClick={() => setSort((now) => (now === "name" ? "name-desc" : "name"))}>
            {sort === "name" ? t("files.sortName") : t("files.sortNameDesc")}
          </Button>
          <Button size="sm" variant="secondary" className={coarse} disabled={!canWrite} data-testid={TESTID.files.newFile} onClick={() => setCreating((now) => !now)}>
            {t("files.newFile")}
          </Button>
          <Button size="sm" variant="ghost" className={coarse} onClick={props.onRefresh}>{t("files.refresh")}</Button>
          <span data-testid={TESTID.files.count} className="ml-auto text-xs tabular-nums text-(--aui-muted)">{countText}</span>
        </div>
        {creating ? <NewFileForm props={{ ...props, onCreated: async (rel) => { setCreating(false); await props.onCreated(rel); } }} taken={taken} /> : null}
      </div>
      <ul role="tree" aria-label={t("files.tree")} data-testid={TESTID.files.tree} className="m-0 min-h-0 flex-1 list-none overflow-auto p-0">
        <TreeRows dir="" depth={0} props={props} filter={filter} sort={sort} />
      </ul>
      {rootListing?.phase === "ready" && rootListing.data.truncated ? <p className="p-2 text-xs text-(--aui-muted)">{t("files.truncated")}</p> : null}
    </>
  );
}
