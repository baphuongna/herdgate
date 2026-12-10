/*
 * Thanh điều hướng con của màn Agents (học `screens/agent-activity/agent-layout.tsx`: `agentNav` đặt SỐ lên
 * đúng mục có nguồn số — Inbox — còn mục không có số thì không có; `agentGroups` gom mục thành một nhóm có
 * NHÃN thay vì để thành dãy phẳng).
 *
 * Ba chế độ là ba mục của MỘT nhóm, một tab stop, đúng thứ tự trong hình: Board · List · Subagents. Một nhóm
 * chứ không hai: tách "Board · List" khỏi "Subagents" sẽ thành hai tablist mà một trong hai không có tab nào
 * đang chọn — sai cả aria lẫn nghĩa, vì đó là ba cách xem của cùng một màn.
 *
 * Số chỉ nằm trên mục có nguồn số: Subagents. Board và List là hai cách đọc CÙNG một bảng, và bảng đã tự đếm
 * (bộ lọc làn, dòng "n/M" khi đang lọc) — thêm số vào đó là đếm cùng một thứ hai lần.
 *
 * Số của Subagents chỉ có khi danh sách đứng sau nó ĐÃ trả lời; đang đọc, lỗi, máy không có plugin, và cả khi
 * chế độ cây không mở (không poll cho một cây không ai nhìn) đều là "chưa biết". "Chưa biết" KHÔNG có số —
 * không phải 0 worker; chỉ một danh sách rỗng đã đọc mới là 0.
 */

/** Ba chế độ của màn Agents, đúng thứ tự thanh này vẽ. */
export type AgentsNavView = "board" | "list" | "subagents";

export const NAV_VIEWS: readonly AgentsNavView[] = ["board", "list", "subagents"];

/**
 * Số của một mục: chỉ mục có nguồn số mới có, và chỉ khi nguồn đã nói (`loaded`), nếu không thì `null`.
 */
export function navCount(mode: AgentsNavView, loaded: number | null): number | null {
  return mode === "subagents" ? loaded : null;
}

/**
 * Số worker đứng sau mục Subagents: chỉ khi cây đang mở VÀ lần đọc `agents.list` đang giữ đã trả lời. `null`
 * (chưa đọc, đang đọc, lỗi, không có plugin) không vẽ số; một danh sách rỗng thật thì vẽ 0.
 */
export function workerCount(open: boolean, workers: number | null): number | null {
  return open ? workers : null;
}
