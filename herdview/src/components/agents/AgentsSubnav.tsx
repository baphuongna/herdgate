/*
 * Thanh điều hướng con của màn Agents (học `screens/agent-activity/agent-layout.tsx`: `agentNav` đặt SỐ lên
 * đúng mục có nguồn số — Inbox có, ba mục còn lại không; `agentGroups` gom mục thành một nhóm có NHÃN).
 *
 * Ba chế độ là ba mục của MỘT nhóm, một tab stop: Board · List · Subagents. Nhóm có nhãn riêng để thanh này
 * đọc được là "cách xem", không phải một dãy nút rời; Board/List/Subagents không tách thành hai nhóm vì đó là
 * ba cách xem của cùng một màn, và hai tablist mà một cái không có tab đang chọn là sai.
 *
 * Số chỉ nằm trên mục có nguồn số (Subagents — `navCount` của `lib/client/agents-nav.ts`): Board và List là
 * hai cách đọc cùng một bảng, bảng đã tự đếm.
 */
import { useT } from "@/lib/i18n";
import { NAV_VIEWS, navCount, type AgentsNavView } from "@/lib/client/agents-nav";
import { Segmented, type SegmentOption } from "@/components/kit";

const WORD: Record<AgentsNavView, "agents4.view.board" | "agents4.view.list" | "agents5.view.subagents"> = {
  board: "agents4.view.board",
  list: "agents4.view.list",
  subagents: "agents5.view.subagents",
};

export interface AgentsSubnavProps {
  view: AgentsNavView;
  onChange: (next: AgentsNavView) => void;
  /** Số worker của lần đọc `agents.list` đang giữ; `null` khi chưa biết (không vẽ số). */
  workers: number | null;
}

export function AgentsSubnav({ view, onChange, workers }: AgentsSubnavProps) {
  const { t } = useT();
  const options: SegmentOption<AgentsNavView>[] = NAV_VIEWS.map((id) => {
    const count = navCount(id, workers);
    return { value: id, label: t(WORD[id]), ...(count === null ? {} : { count }) };
  });
  return (
    <nav className="hv-a4-subnav" aria-label={t("agents4.subnav")} data-testid="agents4-subnav">
      <span className="hv-a4-subnav__label">{t("agents4.subnav.label")}</span>
      <Segmented<AgentsNavView> label={t("agents4.subnav")} options={options} value={view} onChange={onChange}
        kind="tabs" size="sm" testId="agents4-view" />
    </nav>
  );
}
