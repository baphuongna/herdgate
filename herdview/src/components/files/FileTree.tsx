/*
 * Cây thư mục của tab Files: TreeView của book, mỗi thư mục tải lười khi mở (xem useListings).
 * Id của nút: "d:<thư mục>" và "f:<file>" (đường dẫn tương đối với gốc worktree).
 *
 * Từ đợt rebuild 10/12/2026: hàng đầu của Files có ô lọc theo tên và một chiều sắp xếp, nên cây nhận
 * `filter` và `sort`. Lọc chỉ chạy trên những thư mục đã tải (`useListings` tải lười), và thư mục mẹ
 * của một mục khớp thì vẫn còn — nếu không, kết quả sẽ nằm sau một nút đang đóng. Cả hai đều là hàm
 * thuần trên dữ liệu đã có: không thêm lời gọi `fs.*` nào.
 */
import { File, Folder, FolderOpen } from "lucide-react";
import { TreeView, type TreeNode } from "@tavrix/components/tree-view/index";
import { useT, type Translator } from "@/lib/i18n";
import { joinPath } from "@/lib/client/files";
import { MAX_FS_ENTRIES } from "@/lib/protocol/fs";
import { matchesDeep, shownEntries, type TreeSort } from "./tree-model";
import { fsFailureText, type Listing } from "./useFiles";

export { matchesDeep, shownEntries, type TreeSort };

export const dirId = (dir: string): string => `d:${dir}`;
export const fileId = (file: string): string => `f:${file}`;

/** Id nút → loại + đường dẫn (null với nút phụ như "Đang tải…"). */
export function parseNodeId(id: string): { kind: "dir" | "file"; rel: string } | null {
  if (id.startsWith("d:")) return { kind: "dir", rel: id.slice(2) };
  if (id.startsWith("f:")) return { kind: "file", rel: id.slice(2) };
  return null;
}

/** Con của một thư mục: nút thật khi đã tải; một dòng mờ khi đang tải / lỗi / trống / bị cắt bớt. */
function childrenOf(dir: string, listings: Readonly<Record<string, Listing>>, t: Translator["t"], sort: TreeSort, filter: string): TreeNode[] {
  const listing = listings[dir];
  if (!listing || listing.phase === "loading") return [{ id: `l:${dir}`, label: t("files.loading"), disabled: true }];
  if (listing.phase === "error") return [{ id: `e:${dir}`, label: `${t("files.loadFailed")}: ${fsFailureText(t, listing.failure)}`, disabled: true }];
  const entries = shownEntries(listing.data.entries, sort).filter((entry) => matchesDeep(entry, dir, listings, filter));
  // The host answered with entries and the filter hid every one of them: say that, not "Empty folder".
  const nodes = entries.map((entry): TreeNode => {
    const rel = joinPath(dir, entry.name);
    return entry.kind === "dir"
      ? { id: dirId(rel), label: entry.name, icon: <Folder size={14} aria-hidden="true" />, openIcon: <FolderOpen size={14} aria-hidden="true" />, children: childrenOf(rel, listings, t, sort, filter) }
      : { id: fileId(rel), label: entry.name, icon: <File size={14} aria-hidden="true" />, disabled: entry.kind === "other" };
  });
  if (nodes.length === 0 && listing.data.entries.length > 0) nodes.push({ id: `m:${dir}`, label: t("files.filterNone"), disabled: true });
  if (listing.data.truncated) nodes.push({ id: `t:${dir}`, label: t("files.truncated", { n: MAX_FS_ENTRIES }), disabled: true });
  return nodes;
}

export interface FileTreeProps {
  rootLabel: string;
  listings: Readonly<Record<string, Listing>>;
  expanded: readonly string[];
  onExpandedChange: (dirs: string[]) => void;
  selected: string | null;
  onPick: (kind: "dir" | "file", rel: string) => void;
  /** The head row's order for what a folder lists. */
  sort?: TreeSort;
  /** The head row's name filter; folded into the tree's empty sentence. */
  filter?: string;
}

export function FileTree({ rootLabel, listings, expanded, onExpandedChange, selected, onPick, sort = "name", filter = "" }: FileTreeProps) {
  const { t } = useT();
  return (
    <TreeView
      items={childrenOf("", listings, t, sort, filter)}
      expanded={expanded.map(dirId)}
      onExpandedChange={(ids) => onExpandedChange(ids.flatMap((id) => {
        const node = parseNodeId(id);
        return node?.kind === "dir" ? [node.rel] : [];
      }))}
      selected={selected}
      onSelect={(id) => {
        const node = parseNodeId(id);
        if (node) onPick(node.kind, node.rel);
      }}
      emptyText={filter.trim() === "" ? t("files.emptyDir") : t("files.filterEmpty")}
      aria-label={t("files.tree", { root: rootLabel })}
      className="hv-files__treeview"
    />
  );
}
