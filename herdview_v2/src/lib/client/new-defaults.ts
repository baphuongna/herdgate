/*
 * S2e: which of the four "New…" kinds the one dialog opens on, decided by where the operator
 * stands when they open it (blueprint §8.9). Pure on purpose — the unit test covers the rules,
 * the openers pass the answer as the dialog's `kind` prop:
 *   - no Space yet (the Explorer is empty) → a Space must come first;
 *   - opened from the Machines view with herdr-core online → Terminal (the only kind that
 *     ever defaults there, and only then);
 *   - the Workbench with a writable Herdr pane focused → Pane;
 *   - anything else → a Tab in the current Space.
 * The tab strip's own "+" passes `kind: "tab"` itself; it never asks this function.
 */

/** The four things the one "New…" dialog creates. */
export type NewKind = "space" | "tab" | "pane" | "terminal";

export type NewDialogContext = {
  /** The view the app is showing when "New…" opens. */
  view: "workbench" | "agents" | "machines" | "insights" | "catalog";
  /** Spaces the host reports; 0 means the Explorer is empty. */
  spaces: number;
  /** The focused pane is a Herdr pane this host can split right now. */
  canSplit: boolean;
  /** herdr-core is online. */
  hcOnline: boolean;
};

export function defaultKind({ view, spaces, canSplit, hcOnline }: NewDialogContext): NewKind {
  if (spaces === 0) return "space";
  if (view === "machines" && hcOnline) return "terminal";
  if (view === "workbench" && canSplit) return "pane";
  return "tab";
}
