/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useState, type CSSProperties } from "react";
import { Button } from "../../components/button";
import type { FilterGroup, FilterValue } from "../../components/filter-menu";
import {
  AppShell,
  EmptyState,
  FilterButton,
  Icon,
  Loading,
  SearchField,
  SectionHead,
  Skeleton,
  SortButton,
  Tabs,
  TemplateCard,
  UserMultiple02Icon,
  ViewToggle,
  fileKinds,
  type AppShellProps,
} from "../app-shell";
import { File02Icon, Folder01Icon, PlusSignIcon } from "../app-shell/icons";
import { FolderMark, SquareLock02Icon, sampleFolders, type FileType, type FolderItem } from "./folders";

/*
 * Files – the Folders page in the App Shell: folder cards (All · Shared · Private, sort, grid/list, search,
 * Create folder) and file templates (All · Mine · Shared with me, a Type filter, sort, search, Add template).
 * Each list re-plays its rise animation when a control changes. Folder cards navigate to the folder.
 */

export type { FileType, FolderItem };

/** A file template; owner decides Mine vs Shared with me, shared its access line */
export type FileTemplate = { name: string; type: FileType; owner?: string; shared?: boolean };

export const sampleTemplates: FileTemplate[] = [
  { name: "Design-Book", type: "DOC", owner: "Alex Morgan" },
  { name: "Brand-Guidelines", type: "PDF", owner: "Jonas Weber", shared: true },
  { name: "Campaign-Budget", type: "XLS", owner: "Jonas Weber", shared: true },
  { name: "Weekly-Report", type: "XLS", owner: "Alex Morgan" },
];

const TYPE_FILTER: FilterGroup[] = [
  {
    id: "type",
    label: "Type",
    options: [
      { id: "DOC", label: "Document" },
      { id: "PDF", label: "PDF" },
      { id: "XLS", label: "Spreadsheet" },
    ],
  },
];

type Sort = "asc" | "desc";
const byName = (sort: Sort) => (a: { name: string }, b: { name: string }) =>
  (sort === "asc" ? 1 : -1) * a.name.localeCompare(b.name);
const count = new Intl.NumberFormat("en-US");
const matches = (name: string, query: string) => name.toLowerCase().includes(query.trim().toLowerCase());

/* The shell chunk's icons come untyped */
const SharedIcon = UserMultiple02Icon;

export type FilesScreenProps = Partial<AppShellProps> & {
  folders?: FolderItem[];
  templates?: FileTemplate[];
  /** Skeleton cards while the page loads */
  loading?: boolean;
  /** Start with no folders and no templates */
  empty?: boolean;
  /** Called with a folder's name when its card is clicked (any folder, created ones too); default `onNavigate(name)` */
  onOpenFolder?: (name: string) => void;
};

export function FilesScreen({
  folders = sampleFolders,
  templates = sampleTemplates,
  loading,
  empty,
  onOpenFolder,
  ...shell
}: FilesScreenProps) {
  const me = shell.user?.name ?? "Alex Morgan";
  const isEmpty = !!empty && !loading;

  const [folderList, setFolderList] = useState(() => (isEmpty ? [] : folders));
  const [access, setAccess] = useState("All");
  const [folderSort, setFolderSort] = useState<Sort>("asc");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [folderQuery, setFolderQuery] = useState("");
  const shownFolders = folderList
    .filter((f) => access === "All" || f.access === access)
    .filter((f) => matches(f.name, folderQuery))
    .sort(byName(folderSort));
  const createFolder = () => {
    const names = new Set(folderList.map((f) => f.name));
    let name = "Untitled folder";
    for (let n = 2; names.has(name); n++) name = `Untitled folder ${n}`;
    setFolderList((list) => [...list, { name, access: "Private", files: [] }]);
    setAccess("All");
    setFolderQuery("");
  };

  const [templateList, setTemplateList] = useState(() => (isEmpty ? [] : templates));
  const [owner, setOwner] = useState("All");
  const [filter, setFilter] = useState<FilterValue>({});
  const [templateSort, setTemplateSort] = useState<Sort>("asc");
  const [templateQuery, setTemplateQuery] = useState("");

  /* Switching to or from the empty state resets both lists (adjusting state during render, like upstream) */
  const [wasEmpty, setWasEmpty] = useState(isEmpty);
  if (wasEmpty !== isEmpty) {
    setWasEmpty(isEmpty);
    setFolderList(isEmpty ? [] : folders);
    setTemplateList(isEmpty ? [] : templates);
  }

  const types = filter.type ?? [];
  const shownTemplates = templateList
    .filter((t) => owner === "All" || (owner === "Mine" ? t.owner === me : t.owner !== me))
    .filter((t) => !types.length || types.includes(t.type))
    .filter((t) => matches(t.name, templateQuery))
    .sort(byName(templateSort));
  const addTemplate = () => {
    const names = new Set(templateList.map((t) => t.name));
    let name = "Untitled";
    for (let n = 2; names.has(name); n++) name = `Untitled-${n}`;
    setTemplateList((list) => [...list, { name, type: "DOC", owner: me }]);
    setOwner("All");
    setFilter({});
    setTemplateQuery("");
  };

  const plus = <Icon icon={PlusSignIcon} size={15} />;

  return (
    <AppShell active="Folders" {...shell}>
      <div className="ui-as-page">
        <h1 className="ui-as-page-title">Files</h1>
        <p className="ui-as-page-sub">
          See files you recently used in chats and manage files saved in folders. <a href="#learn-more">Learn more</a>
        </p>

        <SectionHead
          title="Folders"
          count={loading ? undefined : shownFolders.length}
          left={<Tabs items={["All", "Shared", "Private"]} value={access} onChange={setAccess} />}
          right={
            <>
              <SortButton value={folderSort} onChange={setFolderSort} />
              <ViewToggle value={view} onChange={setView} />
              <SearchField placeholder="Search folders..." width={172} value={folderQuery} onChange={setFolderQuery} />
              <Button size="sm" icon={plus} onClick={createFolder}>
                Create folder
              </Button>
            </>
          }
        />
        {loading ? (
          <Loading label="Loading folders" className="ui-as-folders">
            {[96, 72, 112, 84].map((width, i) => (
              <div key={i} className="ui-as-folder-card" data-skel="">
                <Skeleton width={26} height={22} radius={6} />
                <span className="ui-as-folder-card__lines">
                  <Skeleton width={width} height={10} />
                  <Skeleton width={64} height={8} />
                </span>
              </div>
            ))}
          </Loading>
        ) : shownFolders.length ? (
          <div key={`${access}|${folderSort}|${view}|${folderQuery}`} className="ui-as-folders" data-view={view}>
            {shownFolders.map((folder, i) => (
              <button
                key={`${folder.name}-${i}`}
                type="button"
                className="ui-as-folder-card ui-as-rise"
                style={{ "--i": i } as CSSProperties}
                onClick={() => (onOpenFolder ? onOpenFolder(folder.name) : shell.onNavigate?.(folder.name))}
              >
                <FolderMark className="ui-as-folder-card__mark" />
                <span className="ui-as-folder-card__text">
                  <b title={folder.name}>{folder.name}</b>
                  <span className="ui-as-meta">
                    <Icon icon={folder.access === "Shared" ? SharedIcon : SquareLock02Icon} size={12} />
                    {folder.access} · {count.format(folder.files.length)} {folder.files.length === 1 ? "file" : "files"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : folderList.length ? (
          <div className="ui-as-rise ui-as-files-empty">
            <EmptyState
              icon={Folder01Icon}
              title="No folders found"
              text={folderQuery ? `Nothing matches “${folderQuery}”.` : `There are no ${access.toLowerCase()} folders yet.`}
            />
          </div>
        ) : (
          <div className="ui-as-rise ui-as-files-empty">
            <EmptyState
              icon={Folder01Icon}
              title="No folders yet"
              text="Folders keep the files you work on in chats together. Create one to get started."
              action={
                <Button variant="secondary" size="sm" icon={plus} onClick={createFolder}>
                  New folder
                </Button>
              }
            />
          </div>
        )}

        <SectionHead
          title="File templates"
          count={loading ? undefined : shownTemplates.length}
          left={<Tabs items={["All", "Mine", "Shared with me"]} value={owner} onChange={setOwner} />}
          right={
            <>
              <FilterButton label="Type" groups={TYPE_FILTER} value={filter} onChange={setFilter} />
              <SortButton value={templateSort} onChange={setTemplateSort} />
              <SearchField placeholder="Search templates..." width={172} value={templateQuery} onChange={setTemplateQuery} />
              <Button size="sm" variant="secondary" icon={plus} onClick={addTemplate}>
                Add template
              </Button>
            </>
          }
        />
        {loading ? (
          <Loading label="Loading templates" className="ui-as-templates ui-as-file-grid">
            {[120, 96, 136, 104].map((width, i) => (
              <div key={i} className="ui-as-template" data-skel="">
                <span className="ui-as-template__preview" />
                <Skeleton className="ui-as-files-skel-name" width={width} height={10} />
                <Skeleton className="ui-as-files-skel-meta" width={88} height={8} />
              </div>
            ))}
          </Loading>
        ) : shownTemplates.length ? (
          <div key={`${owner}|${types.join()}|${templateSort}|${templateQuery}`} className="ui-as-templates ui-as-file-grid">
            {shownTemplates.map((template, i) => (
              <div key={`${template.name}-${i}`} className="ui-as-rise" style={{ "--i": i } as CSSProperties} title={template.name}>
                <TemplateCard
                  file={template}
                  meta={
                    <>
                      <span className="ui-as-files-meta">
                        {fileKinds[template.type]}
                        {template.owner?.trim() && <> · {template.owner}</>}
                      </span>
                      <span className="ui-as-files-access">
                        <Icon icon={template.shared ? SharedIcon : SquareLock02Icon} size={12} />
                        {template.shared ? "Shared" : "Private"}
                      </span>
                    </>
                  }
                />
              </div>
            ))}
          </div>
        ) : templateList.length ? (
          <div className="ui-as-rise ui-as-files-empty">
            <EmptyState title="No templates found" text="Try another tab, type or search." />
          </div>
        ) : (
          <div className="ui-as-rise ui-as-files-empty">
            <EmptyState
              icon={File02Icon}
              title="No templates yet"
              text="Templates are documents your team starts from again and again. Add the first one here."
              action={
                <Button variant="secondary" size="sm" icon={plus} onClick={addTemplate}>
                  Add template
                </Button>
              }
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
