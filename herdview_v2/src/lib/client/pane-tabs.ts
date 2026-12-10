/*
 * Tab công cụ của pane trong Workbench (đợt 6 Git, đợt 7 Files) — phần thuần, không React.
 *
 * Mỗi workspace có tối đa một tab cho mỗi công cụ (`git`, `files`), mở từ menu ⋯ của một pane và
 * gắn với thư mục của pane đó. Các tab nằm cuối hàng tab Herdr của workspace; tab đang được chọn
 * phủ lên thân pane thay cho terminal (terminal vẫn chạy bên dưới).
 *
 * "Đang chọn" gắn với pane đang hiện lúc bấm (`shownFor`): chọn pane khác (cây bên trái, tab Herdr)
 * thì terminal quay lại, các tab công cụ vẫn còn trên hàng để bấm lại.
 *
 * Ví dụ:
 *   let s = openPaneTab(NO_PANE_TABS, "w1", "git", "tui:p1", { cwd: "/r/app/src", title: "π" });
 *   paneTabShown(s, "w1", "tui:p1")   → { tool: "git", target: { cwd: "/r/app/src", title: "π" } }
 *   s = openPaneTab(s, "w1", "files", "tui:p1", { cwd: "/r/app/src", title: "π" })  → Files hiện, Git còn tab
 *   paneTabShown(s, "w1", "tui:p2")   → null   (người dùng đã sang pane khác)
 *   s = closePaneTab(s, "w1", "files") → tab Files biến khỏi hàng
 * Mọi hàm trả bản mới, không sửa bản cũ; không có gì đổi thì trả lại đúng bản cũ.
 */

export const PANE_TOOLS = ["git", "files"] as const;
export type PaneTool = (typeof PANE_TOOLS)[number];

export interface PaneToolTarget {
  /** Thư mục làm việc của pane đã mở công cụ. */
  cwd: string;
  /** Tên pane, làm chú thích cho tab. */
  title: string;
}

export interface PaneToolShown {
  tool: PaneTool;
  paneKey: string;
}

export interface PaneTabs {
  /** workspace → công cụ → tab đang mở. */
  open: Readonly<Record<string, Readonly<Partial<Record<PaneTool, PaneToolTarget>>>>>;
  /** workspace → công cụ đang phủ lên pane nào (không có = đang hiện terminal). */
  shownFor: Readonly<Record<string, PaneToolShown>>;
}

export const NO_PANE_TABS: PaneTabs = { open: {}, shownFor: {} };

const without = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const { [key]: _dropped, ...rest } = record;
  return rest;
};

/** Các tab công cụ đang mở của workspace, theo thứ tự cố định (Git rồi Files). */
export function openPaneTools(tabs: PaneTabs, workspaceId: string): { tool: PaneTool; target: PaneToolTarget }[] {
  const open = tabs.open[workspaceId] ?? {};
  return PANE_TOOLS.flatMap((tool) => {
    const target = open[tool];
    return target ? [{ tool, target }] : [];
  });
}

/** Mở (hoặc trỏ lại) tab công cụ của workspace và hiện nó ngay trên pane `paneKey`. */
export function openPaneTab(tabs: PaneTabs, workspaceId: string, tool: PaneTool, paneKey: string, target: PaneToolTarget): PaneTabs {
  return {
    open: { ...tabs.open, [workspaceId]: { ...tabs.open[workspaceId], [tool]: target } },
    shownFor: { ...tabs.shownFor, [workspaceId]: { tool, paneKey } },
  };
}

/** Bấm vào một tab công cụ: hiện lại nó trên pane đang chọn. Tab không mở thì giữ nguyên. */
export function showPaneTab(tabs: PaneTabs, workspaceId: string, tool: PaneTool, paneKey: string): PaneTabs {
  if (!tabs.open[workspaceId]?.[tool]) return tabs;
  const current = tabs.shownFor[workspaceId];
  if (current?.tool === tool && current.paneKey === paneKey) return tabs;
  return { ...tabs, shownFor: { ...tabs.shownFor, [workspaceId]: { tool, paneKey } } };
}

/** Bấm vào một tab Herdr: terminal quay lại, các tab công cụ vẫn còn trên hàng. */
export function hidePaneTab(tabs: PaneTabs, workspaceId: string): PaneTabs {
  if (!(workspaceId in tabs.shownFor)) return tabs;
  return { ...tabs, shownFor: without(tabs.shownFor, workspaceId) };
}

/** Nút ✕ của một tab công cụ. Đóng tab đang hiện thì terminal quay lại. */
export function closePaneTab(tabs: PaneTabs, workspaceId: string, tool: PaneTool): PaneTabs {
  const open = tabs.open[workspaceId];
  if (!open?.[tool]) return tabs;
  const rest = without(open as Record<string, PaneToolTarget>, tool);
  const shown = tabs.shownFor[workspaceId];
  return {
    open: Object.keys(rest).length > 0 ? { ...tabs.open, [workspaceId]: rest } : without(tabs.open, workspaceId),
    shownFor: shown?.tool === tool ? without(tabs.shownFor, workspaceId) : tabs.shownFor,
  };
}

/** Công cụ nào cần hiện trong thân pane `paneKey` của workspace (và cho thư mục nào). */
export function paneTabShown(tabs: PaneTabs, workspaceId: string | undefined, paneKey: string): { tool: PaneTool; target: PaneToolTarget } | null {
  if (workspaceId === undefined) return null;
  const shown = tabs.shownFor[workspaceId];
  if (!shown || shown.paneKey !== paneKey) return null;
  const target = tabs.open[workspaceId]?.[shown.tool];
  return target ? { tool: shown.tool, target } : null;
}
