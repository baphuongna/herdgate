/*
 * Kit recipe 18 — FilterMenu: grouped filters with removable chips (blueprint C5, §13.6), as one
 * trigger in a toolbar and the Free `filter-menu` card in a popover. The card is a 240–400 px column
 * by design; placed inline in a wrapping toolbar it shrank to nothing (measured: 0 px wide, 285 px
 * tall on desktop, 377 px on a phone — the filter could not be reached and pushed the board down),
 * so it opens from the trigger in the top layer instead. Escape, a press outside or tabbing away
 * closes it and the focus returns to the trigger; the trigger shows how many filters are active.
 */
import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { FilterMenu as FreeFilterMenu, type FilterGroup, type FilterValue } from "@confluence/components/filter-menu/index";
import "@confluence/components/filter-menu/index.css";
import { Popover } from "@confluence/components/popover/index";
import "@confluence/components/popover/index.css";
import { useT } from "@/lib/i18n";

export type { FilterGroup, FilterValue };

/** True when no group has a selected option. */
export function isFilterEmpty(value: FilterValue): boolean {
  return Object.values(value).every((ids) => ids.length === 0);
}

export type FilterMenuProps = {
  title: string;
  groups: FilterGroup[];
  value: FilterValue;
  onChange: (next: FilterValue) => void;
  testId?: string;
  /** The trigger's word; defaults to the kit's "Filter". */
  label?: ReactNode;
  /** An extra class for the whole control (the view's toolbar spacing). */
  className?: string;
};

/** How many options are picked across every group. */
export function pickedCount(value: FilterValue): number {
  return Object.values(value).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : 0), 0);
}

export function FilterMenu({ title, groups, value, onChange, testId, label, className }: FilterMenuProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const picked = pickedCount(value);
  const name = label ?? t("kit.filter.label");
  return (
    // The popover anchors to its parent: trigger and card live in this one element.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <span className={["hv-filter-menu", className].filter(Boolean).join(" ")} data-testid={testId} data-open={open || undefined}>
      <button
        type="button"
        className="hv-filter-menu__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={picked > 0 ? t("kit.filter.withCount", { title, n: picked }) : title}
        onClick={() => setOpen((now) => !now)}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span className="hv-filter-menu__label">{name}</span>
        {picked > 0 && <span className="hv-filter-menu__count" aria-hidden="true">{picked}</span>}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} width={280} className="hv-filter-menu__card" aria-label={title}>
        <FreeFilterMenu title={title} groups={groups} value={value} onChange={onChange} hints={false} />
      </Popover>
    </span>
  );
}
