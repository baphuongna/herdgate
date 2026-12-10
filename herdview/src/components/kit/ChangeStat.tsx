/*
 * Kit recipe — ChangeStat: how much a diff moved, as one compact line ("Added +12 · Removed −3").
 * Free/T1 base: `change-summary` (a self-contained card of metrics with a tinted trend mark each).
 *
 * The vendor card is a 480 px, 44 px-head, 48 px-row surface made to sit alone on a page. Above a diff
 * panel it would eat a third of the scroll box, so the recipe keeps the vendor's structure — the trend
 * mark, the two-column label/value pair, the reversed layout under 400 px — and re-rhythms it to one kit
 * row (`--hv-kit-row`, 26 fine / 40 coarse), transparent, no shadow: a reading, not a card.
 * No domain logic here: the caller counts the lines and owns the words.
 */
import { ChangeSummary, type MetricChange } from "@tavrix/components/change-summary/index";
import "@tavrix/components/change-summary/index.css";

export type ChangeStatProps = {
  /** What the numbers are (from t()) — the line's only heading */
  title: string;
  /** Small text on the right: which side of the change these numbers belong to (from t()) */
  period?: string;
  added: number;
  removed: number;
  /** Words for the two rows, from t() */
  addedLabel: string;
  removedLabel: string;
  testId?: string;
};

export function ChangeStat({ title, period, added, removed, addedLabel, removedLabel, testId }: ChangeStatProps) {
  const changes: MetricChange[] = [
    { label: addedLabel, change: `+${added}`, tone: "good", direction: "up" },
    { label: removedLabel, change: `−${removed}`, tone: "bad", direction: "down" },
  ];
  return (
    <div className="hv-changestat" data-testid={testId} role="group" aria-label={period ? `${title} · ${period}` : title}>
      <ChangeSummary title={title} changes={changes} className="hv-changestat__card" />
    </div>
  );
}
