/*
 * Kit recipe 20b — SelectableAgentBoard: the AgentBoard (recipe 20) with a selection callback, so a
 * screen can open its own detail panel when a card is picked (blueprint §13.6). The
 * `agent-inbox` base has no select event — a card's main button only folds the card open — so the
 * recipe listens for that click on the board and reports the card's id. The vendor class names
 * stay inside the kit. Hiding Approve/Reject without handlers is the AgentBoard's own rule.
 */
import type { MouseEvent } from "react";
import { AgentBoard, type AgentBoardProps } from "./AgentBoard.tsx";

export type SelectableAgentBoardProps = AgentBoardProps & {
  /** The card whose main button was pressed (the vendor also folds it open). */
  onSelect?: (id: string) => void;
  className?: string;
};

/** The id of the card whose main button holds `target`, or null for any other click. */
function pickedCardId(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const main = target.closest(".ui-aic__card-main");
  const card = main?.closest<HTMLElement>("li[data-id]");
  return card?.dataset["id"] ?? null;
}

export function SelectableAgentBoard({ onSelect, className, ...board }: SelectableAgentBoardProps) {
  const onClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (onSelect == null) return;
    const id = pickedCardId(event.target);
    if (id != null && id !== "") onSelect(id);
  };
  return (
    // The click is the vendor card button's own; this wrapper only listens for it (no new target).
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className={["hv-agent-board-select", className].filter(Boolean).join(" ")} onClick={onClick}>
      <AgentBoard {...board} />
    </div>
  );
}
