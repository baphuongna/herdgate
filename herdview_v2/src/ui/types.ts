/**
 * Types that `src/lib` and the catalog read, moved out of the old kit and terminal components (D6) so that
 * `lib/` never reaches into a component. Same shapes as in herdview: only the home changed.
 */

/** Per-pane composer drafts (was `components/terminal/shared.tsx`). */
export type Drafts = { values: Map<string, string>; pending: Map<string, "draft" | "keys">; changed(): void };

/** A link to another documented item: its caller-defined key and the name shown (was `kit/ItemDocs.tsx`). */
export interface DocRef { key: string; label: string }
/** One line that may point at the thing to use instead. */
export interface DocLine { text: string; link?: DocRef }
export interface DocProp { name: string; type: string | null; default: string | null; description: string }

export interface ItemDocsData {
  whenToUse: readonly string[];
  whenNotToUse: readonly DocLine[];
  /** A code snippet, copied as given */
  usage: string;
  props: readonly DocProp[];
  accessibility: readonly string[];
  /** "Enter / Space: Activate the button" — keys, a colon, what they do */
  keyboard: readonly string[];
  responsive: readonly string[];
  motion: readonly string[];
  requirements: readonly string[];
  notesForAi: readonly string[];
  related: readonly DocRef[];
}
