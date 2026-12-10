/*
 * Màn Subagents trong Agents (blueprint §13.9 đợt 5): mỗi pane Pi đã giao việc qua Herdgate Agents
 * là một cây (vendor `agent-tree` qua recipe SubagentTree); chọn một worker mở panel chi tiết.
 *
 * Luồng dữ liệu: useSubagents → `agents.list` (5 s/lần) → buildSubagentTrees → SubagentTree.
 * Mọi thao tác đi qua `agents.*` (scope act); plugin là nơi giữ luật, màn này chỉ hỏi và hiển thị.
 */
import { useEffect, useMemo, useState } from "react";
import { useT, type MessageKey } from "@/lib/i18n";
import { useHost, useSession } from "@/lib/client/hosts";
import { requestLine } from "@/lib/client/request-words";
import { Empty, ErrorState, Loading, SubagentTree } from "@/components/kit";
import { buildSubagentTrees, subagentCounts, workerOfNode, type SubagentWords } from "@/lib/client/subagents";
import type { Subagent } from "@/lib/protocol/subagents";
import { useSubagents } from "./useSubagents";
import { SubagentDetailPanel } from "./SubagentDetail";

type Translate = ReturnType<typeof useT>["t"];

const KNOWN_ROLES = new Set(["advisor", "rca", "critic", "handoff"]);
const KNOWN_MODES = new Set(["committee", "advisor", "handoff"]);

export function subagentWords(t: Translate): SubagentWords {
  return {
    parent: (pane) => pane,
    role: (role) => (KNOWN_ROLES.has(role) ? t(`agents5.role.${role}` as MessageKey) : role),
    mode: (mode) => (KNOWN_MODES.has(mode) ? t(`agents5.mode.${mode}` as MessageKey) : mode),
    // D05: dòng của cây dùng bộ từ kết quả request (request-outcome.ts), không phải trạng thái pane.
    task: (worker) => requestLine(t, worker),
  };
}

/**
 * `onCount` báo lên màn cha số worker của lần đọc đang giữ (thanh điều hướng con vẽ số của mục Subagents).
 * Chỉ báo khi con số ĐỔI; "chưa biết" là `null`, không phải 0 — cùng luật với `navCount`.
 */
export function SubagentsView({ onOpenTerminal, onCount }: { onOpenTerminal: (key: string) => void; onCount: (workers: number | null) => void }) {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  const online = state.status === "online";
  const { load, refresh, act } = useSubagents(online);
  const [selected, setSelected] = useState<string | null>(null);
  const words = useMemo(() => subagentWords(t), [t]);

  // Tên pane cha: tên terminal herdview đang biết, không thì ID pane của Herdr.
  const paneLabel = (paneId: string | null): string => {
    if (paneId == null) return t("agents5.parentGone");
    const terminal = state.terminals.find((item) => item.key === `tui:${paneId}`);
    return terminal && terminal.label !== paneId ? `${terminal.label} · ${paneId}` : t("agents5.parent", { pane: paneId });
  };
  const workers = load.phase === "ready" ? load.list.workers : [];
  // Số của lần đọc đang giữ: `ready` mới có (kể cả 0 của một danh sách rỗng thật); đang đọc/lỗi/không có
  // plugin là chưa biết. Báo lên cha để nhãn Subagents không giữ một con số cũ.
  const ready = load.phase === "ready" ? load.list.workers.length : null;
  useEffect(() => {
    onCount(ready);
  }, [onCount, ready]);
  // Rời màn thì nhãn không còn số: số của cây thuộc về cây đang mở.
  useEffect(() => () => onCount(null), [onCount]);
  const trees = buildSubagentTrees(workers, words, paneLabel);
  const worker = selected === null ? null : workerOfNode(selected, workers) ?? null;
  const openable = (paneId: string | null): boolean => paneId != null && state.terminals.some((item) => item.key === `tui:${paneId}`);

  if (!online) return <Empty art="offline" message={t("agents4.empty.offline")} text={t("agents4.empty.offlineText")} testId="subagents-offline" />;
  if (load.phase === "loading") return <Loading rows={4} testId="subagents-loading" />;
  if (load.phase === "unavailable") return <Empty art="quiet" message={t("agents5.unavailable")} text={t("agents5.unavailableText")} testId="subagents-unavailable" />;
  if (load.phase === "error") {
    return <ErrorState what={t("agents5.error")} why={load.message}
      next={<button type="button" className="hv-a4-btn" onClick={() => void refresh()}>{t("agents5.retry")}</button>} testId="subagents-error" />;
  }
  if (trees.length === 0) return <Empty art="quiet" message={t("agents5.empty")} text={t("agents5.emptyText")} testId="subagents-empty" />;

  const counts = subagentCounts(workers);
  return (
    <div className="hv-a4-body" data-has-detail={worker !== null || undefined}>
      <div className="hv-a4-main hv-sa-main" role="region" aria-label={t("agents5.title")} data-testid="subagents-panel">
        <p className="hv-a4-muted hv-sa-lead">{t("agents5.lead")}</p>
        <p className="hv-sa-summary" role="status">{t("agents5.summary", counts)}</p>
        {trees.map((tree) => (
          <SubagentTree key={tree.root.id} root={tree.root} title={tree.root.name}
            selected={selected ?? undefined}
            onSelect={(id) => setSelected(workerOfNode(id, workers) ? id : null)}
            testId="subagents-tree" />
        ))}
      </div>
      <SubagentDetailPanel
        worker={worker}
        title={worker ? `${words.role(worker.role)} · ${worker.id.slice(0, 8)}` : t("agents5.title")}
        task={worker ? words.task(worker) : undefined}
        canAct={session.canAct}
        onOpen={worker && openable(worker.paneId) ? () => onOpenTerminal(`tui:${worker.paneId}`) : undefined}
        act={act}
        onClose={() => setSelected(null)}
        workerIds={workers.map((item) => item.id)}
      />
    </div>
  );
}
