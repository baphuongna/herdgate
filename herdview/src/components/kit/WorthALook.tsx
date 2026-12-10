/*
 * Kit recipe — WorthALook: the "Worth a look" block (blueprint §13.6, learned from
 * `screens/agent-usage/index.tsx:917–1003`). One row per thing that deserves a look, each with a mark
 * for its kind, the line that says what happened, a quieter second line with where, a count badge and
 * exactly one action — open it.
 *
 * What the vendor screen does that this keeps: the row is a single line plus a detail (never a card), the
 * mark's tint is the only colour and the kind is also a word in the badge, and the list is a plain list so a
 * screen reader reads "3 items" before it reads them. What it does not keep: its `Loading` skeleton rows are
 * the vendor's own placeholders, and its notes come from invented spend figures. Here the rows are the
 * caller's real findings, and the skeleton is the kit's own `Loading` (a status region, not a picture).
 *
 * `onOpen` is the row's one action. A row with no pane to open (a notice about the backend, a machine that
 * answered nothing) has no action at all — the recipe never draws a button that would do nothing.
 */
import { AlertTriangle, BadgeCheck, Bell, CircleSlash, TriangleAlert } from "lucide-react";
import type { WorthKind } from "@/lib/client/insights-worth.ts";
import { Empty, Loading } from "./Feedback.tsx";
import { SectionHeader } from "./SectionHeader.tsx";
import { useT } from "@/lib/i18n";

export type { WorthKind };

/** One row. `WorthEntry` (lib/client/insights-worth.ts) is the data shape; this adds the one action. */
export type WorthRow = {
  id: string;
  kind: WorthKind;
  /** The line: what happened, in the screen's language */
  line: string;
  /** Where it happened — a pane, a host, a machine's word for its own state */
  detail?: string;
  /** A short count or state word; the kind's word is drawn when this is absent */
  badge?: string;
  /** Opens what the row names; a row without one is information, not an action */
  onOpen?: () => void;
  /** Names the action's target for assistive tech ("Open pi-worker"); the visible word is the label */
  openLabel?: string;
};

const MARK = {
  critical: CircleSlash,
  warning: TriangleAlert,
  note: Bell,
  good: BadgeCheck,
  unknown: AlertTriangle,
} as const;

const KIND_KEY = {
  critical: "kit.worth.kind.critical",
  warning: "kit.worth.kind.warning",
  note: "kit.worth.kind.note",
  good: "kit.worth.kind.good",
  unknown: "kit.worth.kind.unknown",
} as const;

export function WorthALook({
  rows,
  title,
  emptyMessage,
  emptyText,
  loading,
  testId,
}: {
  rows: readonly WorthRow[];
  /** The heading, from t() */
  title: string;
  /** What the empty state says when there is nothing to look at */
  emptyMessage: string;
  emptyText?: string;
  loading?: boolean;
  testId?: string;
}) {
  const { t } = useT();
  return (
    <section className="hv-ins-section" aria-label={title} data-testid={testId}>
      <SectionHeader as="h3" label={title} count={loading ? undefined : rows.length} />
      {loading ? (
        <Loading rows={3} testId={testId == null ? undefined : `${testId}-loading`} />
      ) : rows.length === 0 ? (
        <Empty message={emptyMessage} text={emptyText} testId={testId == null ? undefined : `${testId}-empty`} />
      ) : (
        <ul className="hv-worth">
          {rows.map((row) => {
            const Mark = MARK[row.kind];
            return (
              <li key={row.id} className="hv-worth__row" data-kind={row.kind}>
                <span className="hv-worth__mark" aria-hidden="true"><Mark size={14} /></span>
                <span className="hv-worth__text">
                  {/* Both lines carry a `title`: a narrow frame cuts them, and the full sentence stays
                      reachable by hover. The row's accessible name repeats them in full. */}
                  <span className="hv-worth__line" title={row.line}>{row.line}</span>
                  {row.detail != null && <span className="hv-worth__detail" title={row.detail}>{row.detail}</span>}
                </span>
                <span className="hv-worth__badge" data-kind={row.kind}>{row.badge ?? t(KIND_KEY[row.kind])}</span>
                {row.onOpen != null && (
                  <button
                    type="button"
                    className="hv-worth__open"
                    aria-label={row.openLabel == null ? `${t("kit.worth.open")}: ${row.line}` : row.openLabel}
                    onClick={row.onOpen}
                  >
                    {t("kit.worth.open")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
