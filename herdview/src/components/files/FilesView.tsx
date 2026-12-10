/*
 * Tab Files của một pane (đợt 7): cây thư mục của worktree bên trái, editor bên phải. Mở từ menu ⋯
 * của pane, cây mở sẵn tới thư mục của pane. Đọc/ghi qua adapter herdview (adapter/fs.ts), chỉ trong
 * worktree Herdr liệt kê; cả đọc cũng cần scope act (xem protocol/fs.ts).
 *
 * Đường dẫn mở ra thành mảnh bánh mì (`Crumbs` của kit — recipe 24, `breadcrumb` của Tavrix; W2 2026-12-10):
 * đầu sidebar nói thư mục đang đứng (nơi file mới sẽ vào), thanh editor nói đường dẫn của file; bấm một mẩu
 * mở thư mục đó trong cây.
 *
 * Trạng thái (thư mục đang mở, file, chỗ sửa dở) sống trong filesMemory, nên về terminal rồi quay
 * lại tab vẫn thấy y nguyên. Mọi việc làm mất chỗ sửa dở (mở file khác, tải lại) đều hỏi trước.
 * Điện thoại: một cột — cây, hoặc editor có nút quay về cây.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpDown, FilePlus, RefreshCw, RotateCcw, Save, Search, X } from "lucide-react";
import "@/styles/git.css";
import "@/styles/files.css";
import { ConfirmDialog, Crumbs, Empty, ErrorState, Loading } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { useHost } from "@/lib/client/hosts";
import { ancestorsOf, isDirty, lineCount, parentOf } from "@/lib/client/files";
import { Btn } from "@/components/git/shared";
import { filesMemory } from "./filesMemory";
import { FileTree, dirId, fileId, type TreeSort } from "./FileTree";
import { matchCount } from "./tree-model";
import { CodeEditor } from "./CodeEditor";
import { NewFileForm } from "./NewFileForm";
import { useOpenFile } from "./useOpenFile";
import { fsFailureText, useListings } from "./useFiles";

export interface FilesViewProps {
  /** Gốc worktree (một hàng `worktree.list`). */
  root: string;
  /** Thư mục của pane, tương đối với gốc. */
  startDir: string;
  workspaceId: string;
  /** Khoá bộ nhớ (thư mục của pane). */
  cwd: string;
}

type Pending = { kind: "open"; file: string } | { kind: "reload" } | { kind: "close" };

export function FilesView({ root, startDir, workspaceId, cwd }: FilesViewProps) {
  const { t } = useT();
  const host = useHost().id;
  const remembered = filesMemory.get(host, workspaceId, cwd);
  const [expanded, setExpanded] = useState<readonly string[]>(remembered?.expanded ?? ancestorsOf(startDir));
  const [folder, setFolder] = useState(remembered?.folder ?? startDir);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  // The head row's own two controls (screens/files :29–33: sort + search over the listing). Neither asks the
  // host anything: `shownEntries` reorders and filters what a folder already answered with.
  const [sort, setSort] = useState<TreeSort>("name");
  const [filter, setFilter] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const listings = useListings(root, expanded, version);
  const editor = useOpenFile(root, remembered ?? { file: null, opened: null, text: "" });
  const dirty = isDirty(editor.opened, editor.text);

  useEffect(() => {
    filesMemory.set(host, workspaceId, cwd, { expanded, folder, file: editor.file, opened: editor.opened, text: editor.text });
  }, [host, workspaceId, cwd, expanded, folder, editor.file, editor.opened, editor.text]);

  /** Mở file — hỏi trước nếu đang có chỗ sửa dở ở file khác. */
  const request = (next: Pending): void => {
    if (dirty) setPending(next);
    else void run(next);
  };
  const run = async (next: Pending): Promise<void> => {
    setPending(null);
    if (next.kind === "open") {
      setFolder(parentOf(next.file));
      await editor.open(next.file);
    } else if (next.kind === "close") {
      editor.close();
    } else if (editor.file !== null) {
      await editor.open(editor.file);
    }
  };

  const folderListing = listings[folder];
  const taken = folderListing?.phase === "ready" ? folderListing.data.entries.map((entry) => entry.name) : [];
  const rootName = root.replaceAll("\\", "/").split("/").filter(Boolean).pop() ?? root;
  /** Mở một thư mục từ mảnh bánh mì: cây mở sẵn tới đó, như khi bấm ngay trong cây. */
  const openFolder = (rel: string): void => {
    setFolder(rel);
    setExpanded((prev) => [...new Set([...prev, ...ancestorsOf(rel)])]);
  };
  const namesOf = (rel: string): string[] => rel.split("/").filter(Boolean);
  const openFileName = editor.file === null ? null : (namesOf(editor.file).pop() ?? editor.file);
  // The head row names the tree's root, because that is what the tree below it draws: `folder` only decides
  // where a new file lands and which row reads as selected. The count is the root listing after the filter —
  // a folder that has not been opened yet still counts, since `matchesDeep` cannot rule out what it has not read.
  const rootListing = listings[""];
  const total = rootListing?.phase === "ready" ? rootListing.data.entries.length : null;
  const shown = useMemo(() => rootListing?.phase === "ready"
    ? matchCount(rootListing.data.entries, "", listings, filter)
    : null, [rootListing, listings, filter]);

  return (
    <section className="hv-files" data-open={editor.file !== null || undefined} aria-label={t("files.title")} data-testid="files-view">
      <aside className="hv-files__side">
        {/* Kit 24 (crumbs) opens the head: where you are, and every crumb before the last opens that folder. The
         * count beside it is the root listing after the filter — the tree below is always drawn from the root, and a
         * folder that has not been opened yet still counts (`matchesDeep` cannot rule out what it has not read). Then
         * the two glyph buttons, and under them the controls that shape the listing (screens/folder, TavrixUI
         * :25–29) — never a bare tree. One row says the root's name once; a title under the trail said it twice. */}
        <header className="hv-files__head">
          <div className="hv-files__title-row">
            <Crumbs root={rootName} rootTitle={root} folder={namesOf(folder)} onOpen={openFolder} ariaLabel={t("files.folderPath")} testId="files-crumbs" />
            {total !== null && (
              <span className="hv-files__count" data-testid="files-folder-count">
                {filter.trim() === "" ? t("files.count", { n: total }) : t("files.countOf", { shown: shown ?? 0, n: total })}
              </span>
            )}
            <Btn aria-label={t("files.newFile")} title={t("files.newFile")} onClick={() => setCreating(true)} data-testid="files-new">
              <FilePlus size={14} aria-hidden="true" />
            </Btn>
            <Btn aria-label={t("files.refresh")} title={t("files.refresh")} onClick={() => setVersion((n) => n + 1)} data-testid="files-refresh">
              <RefreshCw size={14} aria-hidden="true" />
            </Btn>
          </div>
          <div className="hv-files__tools">
            <label className="hv-files__search">
              <Search size={13} aria-hidden="true" />
              <span className="hv-sr-only">{t("files.filter")}</span>
              <input
                type="search"
                className="hv-files__search-input"
                value={filter}
                placeholder={t("files.filterHint")}
                onChange={(event) => setFilter(event.target.value)}
                data-testid="files-filter"
              />
              {filter !== "" && (
                <button type="button" className="hv-files__search-clear" aria-label={t("files.filterClear")} onClick={() => setFilter("")} data-testid="files-filter-clear">
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </label>
            <button
              type="button"
              className="hv-git-btn hv-files__sort"
              aria-label={t("files.sort")}
              title={t("files.sort")}
              data-sort={sort}
              onClick={() => setSort((current) => (current === "name" ? "name-desc" : "name"))}
              data-testid="files-sort"
            >
              <ArrowUpDown size={13} aria-hidden="true" />
              {t(sort === "name" ? "files.sortName" : "files.sortNameDesc")}
            </button>
          </div>
        </header>
        {creating && (
          <NewFileForm
            root={root}
            folder={folder}
            taken={taken}
            onCancel={() => setCreating(false)}
            onCreated={(file) => {
              setCreating(false);
              setVersion((n) => n + 1);
              request({ kind: "open", file });
            }}
          />
        )}
        <div className="hv-files__tree" data-testid="files-tree">
          <FileTree
            rootLabel={rootName}
            listings={listings}
            expanded={expanded}
            onExpandedChange={setExpanded}
            selected={editor.file !== null ? fileId(editor.file) : folder !== "" ? dirId(folder) : null}
            onPick={(kind, rel) => (kind === "dir" ? setFolder(rel) : rel !== editor.file && request({ kind: "open", file: rel }))}
            sort={sort}
            filter={filter}
          />
        </div>
      </aside>
      <div className="hv-files__main">
        {editor.file === null ? (
          <Empty message={t("files.pick")} text={t("files.pickHint")} testId="files-pick" />
        ) : (
          <>
            <header className="hv-files__bar">
              <Btn className="hv-files__back" onClick={() => request({ kind: "close" })} data-testid="files-back">
                <ArrowLeft size={14} aria-hidden="true" />
                {t("files.backToTree")}
              </Btn>
              <Crumbs
                root={rootName}
                rootTitle={root}
                folder={namesOf(parentOf(editor.file))}
                file={openFileName}
                onOpen={openFolder}
                ariaLabel={t("files.filePath")}
                maxItems={8}
                testId="files-path"
              />
              {dirty && <span className="hv-files__badge" data-testid="files-unsaved">{t("files.unsaved")}</span>}
              {editor.opened && <span className="hv-git-dir">{t("files.lines", { n: lineCount(editor.text) })} · {editor.opened.eol === "\r\n" ? "CRLF" : "LF"}</span>}
              <Btn aria-label={t("files.revert")} title={t("files.revert")} disabled={editor.loading} onClick={() => request({ kind: "reload" })} data-testid="files-reload">
                <RotateCcw size={14} aria-hidden="true" />
              </Btn>
              <Btn tone="primary" busy={editor.saving} disabled={!dirty || editor.loading} onClick={() => void editor.save()} data-testid="files-save">
                <Save size={14} aria-hidden="true" />
                {t("files.save")}
              </Btn>
            </header>
            {editor.loading ? <Loading rows={6} testId="files-loading" />
              : editor.error ? <ErrorState what={t("files.loadFailed")} why={fsFailureText(t, editor.error)} testId="files-error" />
              : <CodeEditor value={editor.text} onChange={editor.setText} onSave={() => void editor.save()} label={t("files.editor", { file: editor.file })} />}
          </>
        )}
      </div>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={t("files.discardTitle")}
        description={t("files.discardBody", { file: editor.file ?? "" })}
        confirmLabel={t("files.discard")}
        danger
        onConfirm={() => { if (pending) void run(pending); }}
        testId="files-discard"
      />
      <ConfirmDialog
        open={editor.conflict}
        onOpenChange={editor.setConflict}
        title={t("files.conflictTitle")}
        description={t("files.conflictBody", { file: editor.file ?? "" })}
        confirmLabel={t("files.overwrite")}
        danger
        onConfirm={() => void editor.save(true)}
        testId="files-conflict"
      />
    </section>
  );
}
