/*
 * Kit recipe 3 — StatusPill: the one 28 px status chip a header carries ("Cần bạn 3", blueprint
 * §6.1 #3, §5.2 one pill per header). Free base: `badge`.
 * `role="status"` so a change in the count is announced without moving focus.
 */
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";

export type StatusPillProps = {
  tone?: BadgeTone;
  /** The glossary word, e.g. t("kit.needsYou") — "Needs you" / "Cần bạn" */
  label: string;
  count?: number;
  /** Soft pulse for a live state (running) */
  live?: boolean;
  testId?: string;
};

export function StatusPill({ tone = "neutral", label, count, live, testId }: StatusPillProps) {
  return (
    <Badge className="hv-pill" role="status" tone={tone} dot live={live} data-testid={testId}>
      {label}
      {typeof count === "number" && <span className="hv-pill__count"> {count}</span>}
    </Badge>
  );
}
