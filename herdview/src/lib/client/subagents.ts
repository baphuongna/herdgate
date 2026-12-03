/*
 * Màn Subagents (blueprint §13.9, đợt 5) — phần thuần: bản ghi worker đã lọc (`agents.list`) →
 * cây của vendor `agent-tree`, mỗi pane cha một cây.
 *
 * Ví dụ: Pi ở pane w1-1 mở một committee (rca + critic) và một advisor:
 *   Pane w1-1 (gốc)
 *   ├─ Committee            ← cùng workflowId, ≥ 2 worker thì có nút nhóm
 *   │  ├─ RCA · 3f2a
 *   │  └─ Critic · 9c01
 *   └─ Advisor · 51be       ← workflow một worker treo thẳng dưới gốc
 */
import type { Subagent } from "../protocol/subagents.ts";

/** Trạng thái mà `agent-tree` vẽ (vendor). */
export type TreeStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

/** Nút cây theo đúng hình vendor nhận; `extra` (ReactNode) do component gắn sau. */
export interface SubagentNode {
  id: string;
  name: string;
  model?: string;
  task?: string;
  status: TreeStatus;
  started?: number;
  children: SubagentNode[];
}

export interface SubagentTree {
  /** ID pane cha (Herdr pane_id), null khi plugin không còn biết. */
  parentPaneId: string | null;
  root: SubagentNode;
  workers: Subagent[];
}

/** Chữ hiển thị, do view dịch rồi đưa vào — model không gọi i18n. */
export interface SubagentWords {
  parent: (paneLabel: string) => string;
  role: (role: string) => string;
  mode: (mode: string) => string;
  /** Một dòng nói worker đang ở đâu (phase request, lỗi, cờ cần chú ý). */
  task: (worker: Subagent) => string | undefined;
}

/** Plugin: worker đã đóng hay hỏng khi mở — không còn gì để điều khiển trong pane. */
const FAILED = new Set(["launch_failed", "launch_uncertain", "exited", "gone", "different_agent"]);
const READY = new Set(["idle", "done"]);
const BUSY = new Set(["working", "blocked"]);

export function treeStatus(worker: Subagent): TreeStatus {
  if (worker.status === "closed") return "stopped";
  if (FAILED.has(worker.status)) return "failed";
  if (worker.status === "blocked" || worker.attention !== null) return "waiting";
  if (worker.status === "working") return "running";
  if (worker.status === "starting" || worker.status === "unknown") return "queued";
  if (READY.has(worker.status) && (worker.request?.errorClass != null || worker.error !== null)) return "failed";
  return "done";
}

/** Trạng thái của nút nhóm: cái cần người nhất thắng. */
const RANK: TreeStatus[] = ["waiting", "failed", "running", "queued", "done", "stopped"];
export function groupStatus(statuses: readonly TreeStatus[]): TreeStatus {
  return RANK.find((status) => statuses.includes(status)) ?? "done";
}

const shortId = (id: string): string => id.slice(0, 4);
const LIVE: ReadonlySet<TreeStatus> = new Set(["running", "waiting"]);

function workerNode(worker: Subagent, words: SubagentWords): SubagentNode {
  const status = treeStatus(worker);
  const model = worker.model ?? worker.profileModel ?? undefined;
  const task = words.task(worker);
  // Vendor đếm thời gian từ `started`; chỉ worker đang chạy mới có đồng hồ (không có `ended` từ plugin).
  const started = LIVE.has(status) ? worker.request?.startedAt ?? worker.createdAt ?? undefined : undefined;
  return {
    id: worker.id,
    name: `${words.role(worker.role)} · ${shortId(worker.id)}`,
    ...(model ? { model } : {}),
    ...(task ? { task } : {}),
    status,
    ...(started != null ? { started } : {}),
    children: [],
  };
}

const byCreated = (a: Subagent, b: Subagent): number => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id);

/** Một cây mỗi pane cha; cây có worker mới nhất lên đầu. */
export function buildSubagentTrees(workers: readonly Subagent[], words: SubagentWords, paneLabel: (paneId: string | null) => string): SubagentTree[] {
  const byParent = new Map<string, Subagent[]>();
  for (const worker of workers) {
    const key = worker.parentPaneId ?? "";
    byParent.set(key, [...(byParent.get(key) ?? []), worker]);
  }
  const trees = [...byParent.entries()].map(([key, group]): SubagentTree => {
    const sorted = [...group].sort(byCreated);
    const byFlow = new Map<string, Subagent[]>();
    for (const worker of sorted) byFlow.set(worker.workflowId, [...(byFlow.get(worker.workflowId) ?? []), worker]);
    const children = [...byFlow.entries()].map(([flow, members]): SubagentNode => {
      if (members.length === 1) return workerNode(members[0]!, words);
      const kids = members.map((worker) => workerNode(worker, words));
      return { id: `flow:${flow}`, name: words.mode(members[0]!.mode), status: groupStatus(kids.map((kid) => kid.status)), children: kids };
    });
    const parentPaneId = key === "" ? null : key;
    return {
      parentPaneId,
      workers: sorted,
      root: { id: `parent:${key}`, name: words.parent(paneLabel(parentPaneId)), status: groupStatus(children.map((child) => child.status)), children },
    };
  });
  const newest = (tree: SubagentTree): number => Math.max(...tree.workers.map((worker) => worker.createdAt ?? 0));
  return trees.sort((a, b) => newest(b) - newest(a));
}

/** Nút đang chọn có phải worker không (nút gốc và nút nhóm không mở chi tiết). */
export function workerOfNode(nodeId: string, workers: readonly Subagent[]): Subagent | undefined {
  return workers.find((worker) => worker.id === nodeId);
}

/** Thao tác nào có nghĩa với trạng thái hiện tại; plugin vẫn là nơi quyết định cuối. */
export interface SubagentAbilities {
  send: boolean;
  interrupt: boolean;
  hold: boolean;
  unhold: boolean;
  close: boolean;
}

export function subagentAbilities(worker: Subagent): SubagentAbilities {
  const open = worker.status !== "closed" && worker.status !== "gone";
  return {
    send: READY.has(worker.status),
    interrupt: BUSY.has(worker.status),
    hold: open && worker.hold === null,
    unhold: worker.hold !== null,
    close: open,
  };
}

/** Đếm cho dòng tóm tắt trên đầu màn. */
export function subagentCounts(workers: readonly Subagent[]): { total: number; running: number; waiting: number; failed: number } {
  const statuses = workers.map(treeStatus);
  const count = (status: TreeStatus): number => statuses.filter((item) => item === status).length;
  return { total: workers.length, running: count("running"), waiting: count("waiting"), failed: count("failed") };
}
