/*
 * Mô hình thuần của shell (ticket 11): danh sách view, view nào đang mở theo đường dẫn, phím tắt toàn cục và các
 * hành động "go" của palette. Không DOM, không React: `node --test` chạy thẳng (test/shell-model.test.ts).
 */
import type { MessageKey } from "../../lib/i18n.ts";
import type { PaletteAction } from "../../lib/client/palette-registry.ts";

export interface ViewItem {
  /** Đường dẫn Next (route tĩnh). */
  path: string;
  labelKey: MessageKey;
  /** Phím tắt `mod+N` trong shortcuts.ts. */
  digit: string;
}

/** Catalog không có phím tắt số: bảng phím tắt (shortcuts.ts) chỉ có bốn view đầu. */
export const VIEW_ITEMS: readonly ViewItem[] = [
  { path: "/w", labelKey: "view.workbench", digit: "1" },
  { path: "/needs-you", labelKey: "needsYou.title", digit: "2" },
  { path: "/machines", labelKey: "view.machines", digit: "3" },
  { path: "/activity", labelKey: "shell.activity", digit: "4" },
  { path: "/catalog", labelKey: "view.catalog", digit: "" },
  { path: "/search", labelKey: "palette.search", digit: "" },
];

/** `/` và `/w` là cùng một view (Workbench); `/agents` → `/needs-you`; `/insights` → `/activity`; `/machines/<id>` thuộc Machines. */
export function viewPathOf(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return "/w";
  if (clean === "/agents" || clean.startsWith("/agents/")) return "/needs-you";
  if (clean === "/insights" || clean.startsWith("/insights/")) return "/activity";
  const hit = VIEW_ITEMS.find((item) => clean === item.path || clean.startsWith(`${item.path}/`));
  return hit ? hit.path : clean;
}

export type ShellKey =
  | { kind: "palette" }
  | { kind: "explorer" }
  | { kind: "view"; path: string };

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

/** `mod+k`, `mod+b`, `mod+1..4`. Phím có Shift/Alt không phải của shell (mod+shift+r là refresh, chỗ khác lo). */
export function shellKeyOf(event: KeyLike): ShellKey | null {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (key === "k") return { kind: "palette" };
  if (key === "b") return { kind: "explorer" };
  const view = VIEW_ITEMS.find((item) => item.digit !== "" && item.digit === key);
  return view ? { kind: "view", path: view.path } : null;
}

export interface GoHandlers {
  go(path: string): void;
  toggleExplorer(): void;
  openSettings(): void;
  /** Chẩn đoán: ném lỗi trong view để thấy ranh giới lỗi bắt được (matrix `feedback`). */
  throwTest(): void;
}

/** Nhóm "go" và "app" của palette; 08 và 09 thêm nhóm của họ qua `registerPaletteActions`. */
export function shellPaletteActions({ go, toggleExplorer, openSettings, throwTest }: GoHandlers): PaletteAction[] {
  const views: PaletteAction[] = VIEW_ITEMS.map((item) => ({
    id: `go.${item.path.slice(1)}`,
    group: "go",
    labelKey: item.labelKey,
    keywords: [item.path.slice(1)],
    run: () => go(item.path),
  }));
  return [
    ...views,
    { id: "app.explorer", group: "app", labelKey: "palette.openExplorer", run: toggleExplorer },
    { id: "app.settings", group: "app", labelKey: "palette.openSettings", run: openSettings },
    { id: "app.testError", group: "app", labelKey: "about.testError", keywords: ["error", "boundary"], run: throwTest },
  ];
}
