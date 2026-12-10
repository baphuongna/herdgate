/*
 * Kit recipe — StatCard: one number, one quiet label, exactly one action (blueprint §8.5, §6.1 Machines).
 * Two tiers, because a shared recipe must not reshape a view that pinned its own look:
 *
 * - `variant="plain"` (the default) is `card` + `button`, unchanged: the number is one line of text.
 *   Insights › Trends draws its summary cards this way and its look is pinned (O9-6b), so this tier
 *   stays exactly as it was.
 * - `variant="catalog"` is the catalog's own Stat Card (`@tavrix/components/stat-card`, T1 free), the card
 *   the catalog's dashboards put on a KPI row (`screens/analytics/index.tsx:34–39`). Opt in where the
 *   card sits on a KPI row and the extras are worth having: a number that rolls to its new count while
 *   assistive tech hears only the final one, a skeleton that holds the card's exact size while the count
 *   is unconfirmed, and a footer slot above a hairline for the card's one action.
 *
 * What the catalog card must NOT bring is its own sample data, so the catalog tier suppresses both
 * defaults deliberately:
 * - `change` defaults to 16.5, which would print "up 16.5% vs last week" about a number nobody
 *   measured. Herdview has no baseline per machine, so `change` is `NaN` — the item's own test is
 *   `Number.isFinite`, so no badge and no sentence are drawn;
 * - `chart` defaults to a seven-day sample (435, 412, … labelled "Mar 3"–"Mar 9"). A caller's real
 *   series is drawn as given; with none, an empty node is passed so no sample is ever drawn.
 *
 * In both tiers the card is never the button: the action is a real button, so the number stays plain
 * readable text (§10). No domain logic: the caller owns the count, the label and the action.
 */
import type { ReactNode } from "react";
import { Card, CardContent } from "@tavrix/components/card/index";
import "@tavrix/components/card/index.css";
import { StatCard as CatalogStatCard } from "@tavrix/components/stat-card/index";
import "@tavrix/components/stat-card/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";

export type StatCardAction = {
  /** Verb-first, from t() */
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
};

export type StatCardProps = {
  /** The number the card states; a string is allowed for a non-numeric fact ("2/3") */
  value: number | string;
  /** The quiet name of what is counted, from t() */
  label: string;
  /** The card's one action; omit it for a purely informational card */
  action?: StatCardAction;
  /** `catalog` opts into the catalog's Stat Card; `plain` (default) is the quiet text card */
  variant?: "plain" | "catalog";
  /** Catalog tier only: a chart for a series the caller really has; never a sample */
  chart?: ReactNode;
  /** Catalog tier only: a mark before the label, 16 px */
  icon?: ReactNode;
  /** Catalog tier only: the count is not confirmed yet, so the card holds its size with a skeleton */
  loading?: boolean;
  testId?: string;
};

/** `countStyle` is the item's default for money; a count must never read "$1.2k". */
const formatCount = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

/** No change is known: `NaN` is the item's own "draw no badge" value (`Number.isFinite`). */
const NO_CHANGE = Number.NaN;
/** No series is known: an empty node, so the item's seven-day sample is never drawn. */
const NO_CHART = <span className="hv-statcard__chart-empty" aria-hidden="true" />;

export function StatCard({ value, label, action, variant = "plain", chart, icon, loading, testId }: StatCardProps) {
  if (variant === "catalog") {
    const card = (
      <CatalogStatCard
        className="hv-statcard"
        label={label}
        value={value}
        format={formatCount}
        change={NO_CHANGE}
        changeLabel={undefined}
        icon={icon}
        chart={chart ?? NO_CHART}
        loading={loading}
        footer={action != null && (
          <Button
            variant="secondary"
            size="sm"
            className="hv-statcard__act"
            icon={action.icon}
            disabled={action.disabled}
            onClick={action.onSelect}
          >
            {action.label}
          </Button>
        )}
      />
    );
    // The catalog card spreads no unknown props onto its root (it destructures its own), so the caller's
    // test id rides a wrapper. Every rule for this card keys off `.hv-statcard` inside, which the wrapper
    // does not change.
    return testId != null ? <div className="hv-statcard-slot" data-testid={testId}>{card}</div> : card;
  }
  return (
    <Card className="hv-statcard" data-testid={testId}>
      <CardContent className="hv-statcard__body">
        <p className="hv-statcard__value">{value}</p>
        <p className="hv-statcard__label">{label}</p>
        {action != null && (
          <Button
            variant="secondary"
            size="sm"
            className="hv-statcard__action"
            icon={action.icon}
            disabled={action.disabled}
            onClick={action.onSelect}
          >
            {action.label}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
