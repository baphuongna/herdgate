import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { useT } from "@/lib/i18n";
import { FilterMenu, Segmented, TextField, type AgentBoardView, type FilterGroup, type FilterValue, type SegmentOption } from "@/components/kit";
import type { AgentsHosts } from "@/components/AgentsView";

/** Bảng/danh sách của vendor, hoặc màn Subagents (Herdgate Agents, đợt 5). */
export type AgentsMode = AgentBoardView | "subagents";

/**
 * The board's one toolbar (§13.6): the filter menu (state · machine · space), a search field, the
 * board/list switch, how many rows the filter leaves, and the options menu at the end.
 */
export function AgentsToolbar({ groups, filter, onFilter, query, onQuery, view, onView, shown, total, options, hosts }: {
  groups: FilterGroup[];
  filter: FilterValue;
  onFilter: (next: FilterValue) => void;
  query: string;
  onQuery: (next: string) => void;
  view: AgentsMode;
  onView: (next: AgentsMode) => void;
  shown: number;
  total: number;
  /** The options menu (alerts, chime) — owned by the view. */
  options: ReactNode;
  /** Đợt 5: the connected hosts, when several — the board is one host's; this switch picks it. */
  hosts?: AgentsHosts;
}) {
  const { t } = useT();
  const views: SegmentOption<AgentsMode>[] = [
    { value: "board", label: t("agents4.view.board") },
    { value: "list", label: t("agents4.view.list") },
    { value: "subagents", label: t("agents5.view.subagents") },
  ];
  // Bộ lọc và ô tìm áp cho các pane agent; cây subagent không dùng chúng.
  const filters = view !== "subagents";
  return (
    <div className="hv-a4-toolbar" role="toolbar" aria-label={t("agents4.filter")}>
      {hosts && <Segmented label={t("agents4.host")} options={hosts.options} value={hosts.value} onChange={hosts.onChange} kind="tabs" testId="agents4-host" />}
      {filters && <FilterMenu title={t("agents4.filter")} groups={groups} value={filter} onChange={onFilter} testId="agents4-filter" />}
      {filters && <div className="hv-a4-search">
        <TextField
          aria-label={t("agents4.search")}
          placeholder={t("agents4.searchPlaceholder")}
          type="search"
          value={query}
          onChange={(event) => onQuery(event.currentTarget.value)}
          onClear={() => onQuery("")}
          clearable
          prefix={<Search size={13} aria-hidden="true" />}
          testId="agents4-search"
        />
      </div>}
      <span className="hv-a4-count" aria-live="polite">{filters && shown !== total ? t("agents4.shown", { shown, total }) : null}</span>
      <span className="hv-a4-view">
        <Segmented label={t("agents4.view")} options={views} value={view} onChange={onView} testId="agents4-view" />
      </span>
      {filters && options}
    </div>
  );
}
