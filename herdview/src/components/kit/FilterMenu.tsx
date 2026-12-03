/*
 * Kit recipe 18 — FilterMenu: grouped filters with chips (Explorer and Agents: state, machine).
 * Free base: `filter-menu`. The value is a plain record of group id → option ids, so it can be
 * stored or put in the URL as is.
 */
import { FilterMenu as FreeFilterMenu, type FilterGroup, type FilterValue } from "@confluence/components/filter-menu/index";
import "@confluence/components/filter-menu/index.css";

export type { FilterGroup, FilterValue };

export type FilterMenuProps = {
  title: string;
  groups: FilterGroup[];
  value: FilterValue;
  onChange: (value: FilterValue) => void;
  testId?: string;
};

/** True when no group has a selected option. */
export function isFilterEmpty(value: FilterValue): boolean {
  return Object.values(value).every((ids) => ids.length === 0);
}

export function FilterMenu({ title, groups, value, onChange, testId }: FilterMenuProps) {
  return (
    <span className="hv-filter-menu" data-testid={testId}>
      <FreeFilterMenu title={title} groups={groups} value={value} onChange={onChange} hints={false} />
    </span>
  );
}
