/*
 * B10: input the pane did not take. A failed write is never replayed by itself — the terminal may
 * have half-run it — so the text stays here until the user decides: put it back in the draft to
 * edit and send again, or throw it away.
 */

import { Button } from "@confluence/components/button/index";

export type UnsentItem = {
  /** A key for React; the text and error are what the row shows. */
  id: string;
  text: string;
  error: string;
};

export function UnsentText({ item, canAct, onRetry, onDiscard }: {
  item: UnsentItem;
  canAct: boolean;
  /** Put the text back in the composer; it is not sent from here. */
  onRetry(): void;
  onDiscard(): void;
}) {
  return (
    <div className="hv-unsent" role="group" aria-label="Unsent input">
      <p className="m-0 text-[11px] text-(--aui-warning)">Not delivered — {item.error}</p>
      <p className="hv-unsent__text">{item.text}</p>
      <div className="hv-unsent__actions">
        <Button size="sm" variant="secondary" disabled={!canAct} onClick={onRetry}>Back to draft</Button>
        <Button size="sm" variant="ghost" onClick={onDiscard}>Discard</Button>
      </div>
    </div>
  );
}
