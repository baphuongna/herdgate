/*
 * Kit recipe — StatCard: one number, one 11 px label, exactly one action (blueprint §8.5, §6.1
 * Machines). Free bases: `card` + `button`. The card itself is never a button: the action is a
 * real button inside it, so the number stays plain readable text (§10). No domain logic: the
 * caller owns the count, the label and the action.
 */
import type { ReactNode } from "react";
import { Card, CardContent } from "@confluence/components/card/index";
import "@confluence/components/card/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";

export type StatCardAction = {
  /** Verb-first, from t() */
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
};

export type StatCardProps = {
  /** The number the card states; a string is allowed for a non-numeric fact */
  value: number | string;
  /** The 11 px muted name of what is counted, from t() */
  label: string;
  /** The card's one action; omit it for a purely informational card */
  action?: StatCardAction;
  testId?: string;
};

export function StatCard({ value, label, action, testId }: StatCardProps) {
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
