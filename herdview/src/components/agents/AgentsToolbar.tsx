import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { useT } from "@/lib/i18n";
import { FilterMenu, Segmented, TextField, type AgentBoardView, type FilterGroup, type FilterValue, type SegmentOption } from "@/components/kit";

/**
 * The board's one toolbar (§13.6): the filter menu (state · machine · space), a search field, the
 * board/list switch, how many rows the filter leaves, and the options menu at the end.
 */
export function AgentsToolbar({ groups, filter, onFilter, query, onQuery, view, onView, shown, total, options }: {
  groups: FilterGroup[];
  filter: FilterValue;
  onFilter: (next: FilterValue) => void;
  query: string;
  onQuery: (next: string) => void;
  view: AgentBoardView;
  onView: (next: AgentBoardView) => void;
  shown: number;
  total: number;
  /** The options menu (alerts, chime) — owned by the view. */
  options: ReactNode;
}) {
  const { t } = useT();
  const views: SegmentOption<AgentBoardView>[] = [
    { value: "board", label: t("agents4.view.board") },
    { value: "list", label: t("agents4.view.list") },
  ];
  return (
    <div className="hv-a4-toolbar" role="toolbar" aria-label={t("agents4.filter")}>
      <FilterMenu title={t("agents4.filter")} groups={groups} value={filter} onChange={onFilter} testId="agents4-filter" />
      <div className="hv-a4-search">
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
      </div>
      <span className="hv-a4-count" aria-live="polite">{shown !== total ? t("agents4.shown", { shown, total }) : null}</span>
      <span className="hv-a4-view">
        <Segmented label={t("agents4.view")} options={views} value={view} onChange={onView} testId="agents4-view" />
      </span>
      {options}
    </div>
  );
}
