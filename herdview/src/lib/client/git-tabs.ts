/*
 * Tab Git của Workbench (đợt 6) — phần thuần, không React: mỗi workspace có tối đa một tab Git
 * (mở từ menu ⋯ của một pane, gắn với thư mục của pane đó). Tab nằm cuối hàng tab Herdr của
 * workspace; khi đang được chọn, thân pane hiện Git thay cho terminal.
 *
 * "Đang chọn" gắn với pane đang hiện lúc bấm (`shownFor`): chọn pane khác (cây bên trái, tab Herdr)
 * thì terminal quay lại, tab Git vẫn còn trên hàng để bấm lại.
 *
 * Ví dụ:
 *   let s = openGitTab(NO_GIT_TABS, "w1", "tui:p1", { cwd: "/r/app/src", title: "π" });
 *   gitTabShown(s, "w1", "tui:p1")  → { cwd: "/r/app/src", title: "π" }
 *   gitTabShown(s, "w1", "tui:p2")  → null   (người dùng đã sang pane khác)
 *   s = closeGitTab(s, "w1")        → tab biến khỏi hàng
 * Mọi hàm trả bản mới, không sửa bản cũ.
 */

export interface GitTabTarget {
  /** Thư mục làm việc của pane đã mở Git. */
  cwd: string;
  /** Tên pane, làm chú thích cho tab. */
  title: string;
}

export interface GitTabs {
  /** workspace → tab Git đang mở. */
  open: Readonly<Record<string, GitTabTarget>>;
  /** workspace → pane mà tab Git đang hiện đè lên (không có = đang hiện terminal). */
  shownFor: Readonly<Record<string, string>>;
}

export const NO_GIT_TABS: GitTabs = { open: {}, shownFor: {} };

const without = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const { [key]: _dropped, ...rest } = record;
  return rest;
};

/** Mở (hoặc trỏ lại) tab Git của workspace và hiện nó ngay trên pane `paneKey`. */
export function openGitTab(tabs: GitTabs, workspaceId: string, paneKey: string, target: GitTabTarget): GitTabs {
  return {
    open: { ...tabs.open, [workspaceId]: target },
    shownFor: { ...tabs.shownFor, [workspaceId]: paneKey },
  };
}

/** Bấm vào tab Git: hiện lại nó trên pane đang chọn. Không có tab thì giữ nguyên. */
export function showGitTab(tabs: GitTabs, workspaceId: string, paneKey: string): GitTabs {
  if (!(workspaceId in tabs.open)) return tabs;
  return { ...tabs, shownFor: { ...tabs.shownFor, [workspaceId]: paneKey } };
}

/** Bấm vào một tab Herdr: terminal quay lại, tab Git vẫn còn trên hàng. */
export function hideGitTab(tabs: GitTabs, workspaceId: string): GitTabs {
  if (!(workspaceId in tabs.shownFor)) return tabs;
  return { ...tabs, shownFor: without(tabs.shownFor, workspaceId) };
}

/** Nút ✕ của tab Git. */
export function closeGitTab(tabs: GitTabs, workspaceId: string): GitTabs {
  if (!(workspaceId in tabs.open)) return tabs;
  return { open: without(tabs.open, workspaceId), shownFor: without(tabs.shownFor, workspaceId) };
}

/** Git cần hiện trong thân pane `paneKey` của workspace không (và cho thư mục nào). */
export function gitTabShown(tabs: GitTabs, workspaceId: string | undefined, paneKey: string): GitTabTarget | null {
  if (workspaceId === undefined || tabs.shownFor[workspaceId] !== paneKey) return null;
  return tabs.open[workspaceId] ?? null;
}
