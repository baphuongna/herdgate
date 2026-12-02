/*
 * Kit recipe 9 — DecisionCard: the one answer card above the composer when the focused pane is
 * waiting for you (blueprint §6.1 #11, §8.3; mock r3) — who + how long, the question, at most
 * three 36 px answer chips (44 px on coarse pointers) and "Open session".
 * Free bases: `badge` + `button`, built to the Free `decision-inbox` pattern (the item itself
 * answers two fixed questions per card, so the card composes the pattern, not the import).
 * `role="region"` named by the question, so the card is one readable, jumpable unit.
 */
import { useId } from "react";
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { useT } from "@/lib/i18n";

export type DecisionOption = {
  id: string;
  /** Verb-first, from t() */
  label: string;
  onSelect: () => void;
};

export type DecisionCardProps = {
  who: string;
  /** How long it has been waiting, e.g. "4 min" — 11 px muted, right-aligned (mock r3) */
  ago?: string;
  question: string;
  /** At most three answer chips; anything longer is ignored */
  options: readonly DecisionOption[];
  onOpenSession?: () => void;
  tone?: BadgeTone;
  testId?: string;
};

export function DecisionCard({ who, ago, question, options, onOpenSession, tone = "warning", testId }: DecisionCardProps) {
  const { t } = useT();
  const questionId = useId();
  const chips = options.slice(0, 3);
  return (
    <section className="hv-decision" role="region" aria-labelledby={questionId} data-testid={testId}>
      <div className="hv-decision__head">
        <Badge className="hv-decision__who" tone={tone} dot>{who}</Badge>
        {ago != null && <span className="hv-decision__ago">{ago}</span>}
      </div>
      <p className="hv-decision__q" id={questionId}>{question}</p>
      <div className="hv-decision__opts">
        {chips.map((option, index) => (
          <Button
            key={option.id}
            variant="ghost"
            size="sm"
            className="hv-decision__opt"
            onClick={option.onSelect}
          >
            {index + 1} {option.label}
          </Button>
        ))}
        {onOpenSession != null && (
          <Button variant="ghost" size="sm" className="hv-decision__open" onClick={onOpenSession}>
            {t("kit.decision.open")}
          </Button>
        )}
      </div>
    </section>
  );
}
