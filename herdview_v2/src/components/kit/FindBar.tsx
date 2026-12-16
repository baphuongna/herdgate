/*
 * FindBar — NEW. The base has no find bar; this composes two base items, `@tavrix/components/text-field` and
 * `@tavrix/components/button`, into the one bar the files editor and the chat share (learn-05 lifted it out of
 * FilesEditor): the field, "n/m", Previous, Next, a slot for a view's own toggles, Close. Enter is next, Shift+Enter
 * previous, Escape closes; the keys stay here so the two views agree.
 */
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useT } from "@/lib/i18n";
import type { ReactNode } from "react";

export interface FindBarLabels {
  count(current: number, total: number): string;
  prev: string;
  next: string;
}

export function FindBar({ testId, ids, query, onQuery, placeholder, current, total, invalid = false, note, labels, onPrev, onNext, onClose, extra, children }: {
  testId: string;
  /** Test ids of the inner controls, when a view names them. */
  ids?: { input?: string; count?: string; prev?: string; next?: string };
  query: string;
  onQuery(value: string): void;
  placeholder: string;
  current: number;
  total: number;
  invalid?: boolean;
  /** A note after the count (what was searched). */
  note?: ReactNode;
  labels: FindBarLabels;
  onPrev(): void;
  onNext(): void;
  onClose(): void;
  /** The view's own toggles, between Next and Close. */
  extra?: ReactNode;
  /** A second row under the first (the editor's replace). */
  children?: ReactNode;
}): ReactNode {
  const { t } = useT();
  return (
    <div data-testid={testId} className="flex flex-col gap-1.5 border-b border-(--aui-border) bg-(--aui-surface) px-2.5 py-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <TextField
          data-testid={ids?.input}
          placeholder={placeholder}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
          className="min-w-40 flex-1"
        />
        <span data-testid={ids?.count} className={`text-xs tabular-nums ${invalid ? "text-(--aui-danger)" : "text-(--aui-muted)"}`}>
          {total > 0 ? labels.count(current, total) : labels.count(0, 0)}
        </span>
        {note}
        <Button data-testid={ids?.prev} size="sm" variant="ghost" disabled={total === 0} onClick={onPrev}>
          {labels.prev}
        </Button>
        <Button data-testid={ids?.next} size="sm" variant="secondary" disabled={total === 0} onClick={onNext}>
          {labels.next}
        </Button>
        {extra}
        <Button size="sm" variant="ghost" aria-label={t("common.close")} onClick={onClose}>×</Button>
      </div>
      {children}
    </div>
  );
}
