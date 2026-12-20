/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useRef, useState, type CSSProperties } from "react";
import { Button } from "../../components/button";
import {
  AppShell,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  TemplateCard,
  UserMultiple02Icon,
  fileKinds,
  useToast,
  type AppShellProps,
} from "../app-shell";
import { Delete02Icon, Folder01Icon, Link01Icon, MoreHorizontalIcon, PencilEdit02Icon } from "../app-shell/icons";
import { FolderMark, sampleFolders, type FileType, type FolderFile, type FolderItem } from "../files/folders";
import { ArrowLeft02Icon, ChatEdit01Icon, Upload04Icon } from "./icons";

/*
 * Folder – one folder's page in the App Shell: a breadcrumb (Files / name), a back link, the folder head (mark,
 * name, a More menu with Rename · Copy link · Delete folder, Share, Upload files) and the folder's files as
 * template cards. Uploaded files join the front of the list; an empty folder offers "Work in folder".
 */

export type { FileType, FolderFile, FolderItem };

export type FolderScreenProps = Partial<AppShellProps> & {
  /** Name of the folder to show; unknown names open an empty folder of that name, none opens the first */
  folder?: string;
  folders?: FolderItem[];
  /** Skeleton cards while the files load */
  loading?: boolean;
  /** Show the folder without its files */
  empty?: boolean;
};

const ShareIcon = UserMultiple02Icon;

const typeOf = (fileName: string): FileType =>
  /\.(xlsx?|csv|numbers)$/i.test(fileName) ? "XLS" : /\.pdf$/i.test(fileName) ? "PDF" : "DOC";

export function FolderScreen({ folder, folders = sampleFolders, loading, empty, ...shell }: FolderScreenProps) {
  const current =
    folders.find((f) => f.name === folder) ??
    (folder || !folders.length ? { name: folder || "Untitled folder", files: [] } : folders[0]);

  /* Uploads belong to the folder they were made in; opening another folder drops them */
  const [uploads, setUploads] = useState<{ folder: string; files: FolderFile[] }>({ folder: current.name, files: [] });
  const added = uploads.folder === current.name ? uploads.files : [];
  const files = [...added, ...(empty ? [] : current.files)];

  const input = useRef<HTMLInputElement>(null);
  const [toast, showToast] = useToast();

  const upload = (list: FileList | null) => {
    if (!list?.length) return;
    const next = [...list].map((file) => ({
      name: file.name.replace(/\.[^.]+$/, ""),
      type: typeOf(file.name),
      edited: "Just now",
    }));
    setUploads({ folder: current.name, files: [...next, ...added] });
    showToast(`${next.length} ${next.length === 1 ? "file" : "files"} uploaded`);
  };
  /* Upstream toasts "Link copied" even when the write fails; here only once it succeeded */
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href).then(
      () => showToast("Link copied"),
      () => {},
    );
  };
  const toFiles = () => shell.onNavigate?.("Folders");

  return (
    <AppShell active={current.name} {...shell}>
      <nav className="ui-as-crumbs" aria-label="Breadcrumb">
        <button type="button" onClick={toFiles}>
          Files
        </button>
        <i>/</i>
        <span aria-current="page" title={current.name}>
          {current.name}
        </span>
      </nav>
      <div className="ui-as-page ui-as-page--folder">
        <button type="button" className="ui-as-back" onClick={toFiles}>
          <Icon icon={ArrowLeft02Icon} size={14} />
          Files
        </button>
        <header className="ui-as-folder-head">
          <FolderMark className="ui-as-folder-head__mark" />
          <h1 className="ui-as-page-title">{current.name}</h1>
          <span className="ui-as-folder-head__actions">
            <ShellMenu
              align="end"
              items={[
                { label: "Rename", icon: PencilEdit02Icon, onSelect: () => showToast("Rename is coming soon") },
                { label: "Copy link", icon: Link01Icon, onSelect: copyLink },
                { label: "Delete folder", icon: Delete02Icon, danger: true, onSelect: toFiles },
              ]}
              trigger={({ toggle }) => (
                <Button variant="ghost" size="sm" aria-label="More" icon={<Icon icon={MoreHorizontalIcon} size={16} />} onClick={toggle} />
              )}
            />
            <Button variant="secondary" size="sm" icon={<Icon icon={ShareIcon} size={15} />} onClick={copyLink}>
              Share
            </Button>
            <Button size="sm" icon={<Icon icon={Upload04Icon} size={15} />} onClick={() => input.current?.click()}>
              Upload files
            </Button>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                upload(e.target.files);
                e.target.value = "";
              }}
            />
          </span>
        </header>
        {loading ? (
          <Loading label="Loading files" className="ui-as-folder-files ui-as-file-grid">
            {[112, 92, 120, 76, 104].map((width, i) => (
              <div key={i} data-skel="">
                <div className="ui-as-template">
                  <span className="ui-as-template__preview" />
                  <span className="ui-as-folder-skel-name">
                    <Skeleton width={width} height={10} />
                  </span>
                  <span className="ui-as-folder-skel-meta">
                    <Skeleton width={i % 2 ? 96 : 120} height={8} />
                  </span>
                </div>
              </div>
            ))}
          </Loading>
        ) : files.length > 0 ? (
          <div key={current.name} className="ui-as-folder-files ui-as-file-grid">
            {files.map((file, i) => (
              <div
                key={file.name + i}
                className="ui-as-rise"
                style={{ "--i": added.includes(file) ? 0 : i } as CSSProperties}
                title={file.name}
              >
                <TemplateCard
                  file={file}
                  meta={
                    <span className="ui-as-folder-meta">
                      {fileKinds[file.type]}
                      {file.edited?.trim() && <> · {file.edited}</>}
                    </span>
                  }
                />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Folder01Icon}
            title="No files yet"
            text="Start a chat to work with files here. The AI can read, edit and create them alongside you."
            action={
              <Button variant="secondary" size="sm" icon={<Icon icon={ChatEdit01Icon} size={15} />} onClick={() => shell.onNavigate?.("New chat")}>
                Work in folder
              </Button>
            }
          />
        )}
      </div>
      {toast}
    </AppShell>
  );
}
