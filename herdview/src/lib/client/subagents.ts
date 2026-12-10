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

/**
 * Việc kiểm chuẩn của request, đúng như `verification.summary` của plugin đếm: mấy bộ đã xanh trên tổng số
 * bộ request đã chọn. Chỉ có khi nguồn có bằng chứng — không có thì nút không vẽ vòng, không vẽ 0/0.
 */
export interface SubagentChecks {
  pass: number;
  fail: number;
  timeout: number;
  refused: number;
  skipped: number;
  total: number;
}

/** Một chỗ worker đang đứng mà dòng cây gọi được tên (nhánh, commit, báo cáo đã kiểm). */
export interface SubagentFact {
  kind: "branch" | "head" | "report";
  /** Phần hiện trên dòng; `title` giữ chuỗi đầy đủ khi `value` đã cắt. */
  value: string;
  title: string;
}

/** Nút cây theo đúng hình vendor nhận; `extra` (ReactNode) do component gắn sau. */
export interface SubagentNode {
  id: string;
  name: string;
  model?: string;
  task?: string;
  status: TreeStatus;
  started?: number;
  /** Bằng chứng của request (worker) hoặc tổng của các con (nút nhóm, nút gốc); vắng khi chưa có. */
  checks?: SubagentChecks;
  /** Lần thử lại plugin đã hẹn: `n` trên `of`. Vắng khi không có gì đang thử lại. */
  attempt?: { n: number; of: number | null };
  /** Nhánh / commit / báo cáo của chính worker, theo nguồn; rỗng khi nguồn chưa nói. */
  facts?: SubagentFact[];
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
/** Trạng thái một lần kiểm chuẩn đã chạy; `unbound` là chưa gắn bằng chứng nào, không có gì để vẽ vòng. */
const RAN: ReadonlySet<string> = new Set(["verified", "partial", "failed", "dry_run"]);

/**
 * Bằng chứng kiểm chuẩn của request, nếu request đã được chạy kiểm. Nguồn là `request.verification.summary`
 * (plugin đếm lúc chạy `verify`); `unbound` không có bộ nào, nên không có vòng tiến độ để vẽ.
 */
export function checksOf(worker: Subagent): SubagentChecks | undefined {
  const proof = worker.request?.verification;
  if (proof == null || proof.summary == null || !RAN.has(proof.status)) return undefined;
  const { pass, fail, timeout, refused, skipped, total } = proof.summary;
  return { pass, fail, timeout, refused, skipped, total };
}

/** Cộng bằng chứng của các nút con: nút nhóm và nút gốc trả lời cùng câu hỏi với con của nó. */
export function sumChecks(checks: readonly SubagentChecks[]): SubagentChecks | undefined {
  if (checks.length === 0) return undefined;
  const add = (key: keyof SubagentChecks): number => checks.reduce((sum, item) => sum + item[key], 0);
  return { pass: add("pass"), fail: add("fail"), timeout: add("timeout"), refused: add("refused"), skipped: add("skipped"), total: add("total") };
}

/** Phần đã xanh trên tổng số bộ — bộ bỏ qua không phải bộ đã xanh, nên chỉ `pass` được tính. */
export function checkShare(checks: SubagentChecks): number {
  return checks.total <= 0 ? 0 : Math.max(0, Math.min(1, checks.pass / checks.total));
}

/** Nhánh, commit và báo cáo của chính worker — mỗi cái chỉ khi nguồn đã nói. */
function factsOf(worker: Subagent): SubagentFact[] {
  const branch = worker.worktree?.branch ?? worker.branch;
  const head = worker.request?.tree?.headAtEnd ?? worker.evidence?.head ?? null;
  const report = worker.request?.verification?.reportHash ?? worker.evidence?.reportHash ?? null;
  return [
    ...(branch ? [{ kind: "branch" as const, value: branch, title: branch }] : []),
    ...(head ? [{ kind: "head" as const, value: head.slice(0, 7), title: head }] : []),
    ...(report ? [{ kind: "report" as const, value: report.slice(0, 12), title: report }] : []),
  ];
}

function workerNode(worker: Subagent, words: SubagentWords): SubagentNode {
  const status = treeStatus(worker);
  const model = worker.model ?? worker.profileModel ?? undefined;
  const task = words.task(worker);
  // Vendor đếm thời gian từ `started`; chỉ worker đang chạy mới có đồng hồ (không có `ended` từ plugin).
  const started = LIVE.has(status) ? worker.request?.startedAt ?? worker.createdAt ?? undefined : undefined;
  const checks = checksOf(worker);
  const retry = worker.request?.retry;
  // Một lần thử lại đã hẹn (`scheduled`) mới là "lần n trên tổng"; lần đang chạy không tự nhận số.
  const attempt = retry != null && retry.phase === "scheduled" && retry.n != null ? { n: retry.n, of: retry.of } : undefined;
  const facts = factsOf(worker);
  return {
    id: worker.id,
    name: `${words.role(worker.role)} · ${shortId(worker.id)}`,
    ...(model ? { model } : {}),
    ...(task ? { task } : {}),
    status,
    ...(started != null ? { started } : {}),
    ...(checks ? { checks } : {}),
    ...(attempt ? { attempt } : {}),
    ...(facts.length > 0 ? { facts } : {}),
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
      // Nút nhóm cộng bằng chứng của các con: cùng một câu hỏi, cùng một câu trả lời.
      const checks = sumChecks(kids.flatMap((kid) => (kid.checks ? [kid.checks] : [])));
      return {
        id: `flow:${flow}`,
        name: words.mode(members[0]!.mode),
        status: groupStatus(kids.map((kid) => kid.status)),
        ...(checks ? { checks } : {}),
        children: kids,
      };
    });
    const parentPaneId = key === "" ? null : key;
    const rootChecks = sumChecks(children.flatMap((child) => (child.checks ? [child.checks] : [])));
    return {
      parentPaneId,
      workers: sorted,
      root: {
        id: `parent:${key}`,
        name: words.parent(paneLabel(parentPaneId)),
        status: groupStatus(children.map((child) => child.status)),
        ...(rootChecks ? { checks: rootChecks } : {}),
        children,
      },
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
