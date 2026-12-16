/*
 * The concept audit (ticket 04): every concept the old kit had to name, and whether the base already covers it.
 * Data, not UI: the /kit gallery draws it as the table the ticket asks for, and test/kit-lint.test.ts checks it
 * against the folder (every `adapter` / `new` names a file that exists, every kit file is named here, `base` and
 * `deferred` never name one). Base: none, this is the kit's own ledger.
 *
 * Read for CONCEPTS only: the old kit (43 files, herdview/src/components/kit) was walked to learn what herdview
 * needs; nothing of how it was written is carried.
 */

export type Verdict = "base" | "adapter" | "new" | "deferred";

export interface Concept {
  concept: string;
  verdict: Verdict;
  /** The base item(s) (`@tavrix/components/...`) that cover it, or that the kit file adapts. */
  base: string;
  /** The kit file, for `adapter` and `new`. */
  file?: string;
  /** Why, in one line: what the base has or lacks. */
  note: string;
}

export const CONCEPTS: readonly Concept[] = [
  { concept: "dialog, sheet (bottom sheet on phones)", verdict: "base", base: "dialog", note: "native <dialog>, becomes a sheet on phones itself" },
  { concept: "menu, dropdown, context menu", verdict: "base", base: "dropdown-menu, context-menu", note: "item grouping and keys are the base's" },
  { concept: "picker / combobox / select", verdict: "base", base: "select, command-menu", note: "list, check, type-ahead; the host-specific part is HostPicker" },
  { concept: "toast / notice stack", verdict: "base", base: "toaster, notification-stack", note: "the store and the stack are the base's; only the call shape and the 3 s / 8 s rule are herdview's (toast.ts)" },
  { concept: "skeleton / loading / spinner / empty state", verdict: "base", base: "skeleton, spinner, thinking-loader, empty-state", note: "complete" },
  { concept: "segmented control, toggle group, switch, checkbox", verdict: "base", base: "segmented-control, toggle-group, switch, checkbox", note: "complete" },
  { concept: "text field, number field, tag input, form field", verdict: "base", base: "text-field, number-input, tag-input, form-field", note: "complete; the old per-field wrappers only renamed props" },
  { concept: "command palette", verdict: "base", base: "command-menu", note: "fed herdview actions by the screen; ranking is lib/client/picker-search.ts" },
  { concept: "stat card, kpi, trend", verdict: "base", base: "stat-card, kpi-chart, trend-chart", note: "complete" },
  { concept: "stepper (a step flow)", verdict: "base", base: "stepper-form", note: "fits; no kit file" },
  { concept: "settings shell (section, row)", verdict: "base", base: "setup-guide, form-field, switch, select", note: "layout in utilities on the screen, no wrapper" },
  { concept: "filter menu, hover peek, decision card, agent board, commit list", verdict: "base", base: "filter-menu, hover-card, popover, decision-card, agent-inbox, commit-trail", note: "screens (T3) borrow the base's; no kit rewrite" },
  { concept: "list row with state glyph, section header, breadcrumb", verdict: "base", base: "tree-view, data-table, separator, breadcrumb, badge", note: "a screen composes the base with StatusPill; a Row wrapper would only rename props" },
  { concept: "keyboard hint (kbd chord)", verdict: "base", base: "kbd", note: "complete" },
  { concept: "status pill for a pane lane", verdict: "adapter", base: "badge", file: "StatusPill.tsx", note: "binds the five lanes + off to a tone, a live dot and the lane word" },
  { concept: "toast call with tone/action and the settle rule", verdict: "adapter", base: "toaster", file: "toast.ts", note: "the three logic files (D6) call toast({ tone, message }) and dismissToast(id)" },
  { concept: "split pane geometry, drag dividers", verdict: "adapter", base: "resizable", file: "SplitPane.tsx", note: "Herdr's ratio and right/down over the base's percentages, with a minimum half" },
  { concept: "workspace tree (host -> space -> pane)", verdict: "adapter", base: "tree-view", file: "WorkspaceTree.tsx", note: "rows from explorer-model, lane and connection dots, waiting counts, readable ids" },
  { concept: "host / machine picker", verdict: "adapter", base: "select", file: "HostPicker.tsx", note: "HostChoice -> SelectOption with a connection dot" },
  { concept: "confirm gate, \"are you sure\" twice", verdict: "adapter", base: "dialog (AlertDialog, Dialog), text-field, button", file: "ConfirmGate.tsx", note: "the single gate is the base's AlertDialog; the typed-word second gate is herdview's" },
  { concept: "tabs strip with live badges", verdict: "new", base: "none (segmented-control is a fixed-option mode switch)", file: "TabStrip.tsx", note: "closable tabs with a lane dot and a waiting count, WAI-ARIA tabs" },
  { concept: "terminal key bar", verdict: "new", base: "none", file: "KeyBar.tsx", note: "Esc/Tab/Ctrl/arrows for a phone, sticky modifiers; keys come from lib/client/keys.ts" },
  { concept: "find bar (field, n/m, previous, next, close)", verdict: "new", base: "none as a bar; composes @tavrix/components/text-field and button", file: "FindBar.tsx", note: "the files editor and the chat share it (learn-05); Enter next, Shift+Enter previous, Escape close live here" },
  { concept: "page frame (title row, controls row, one-line notice, own scroller, one gutter)", verdict: "new", base: "none as a frame; composes @tavrix/components/badge, button and icon-button", file: "PageFrame.tsx", note: "the base has no page header at all (the fork's AppShell.header is the app-wide row); bands and the one band rule are pageFrameBands in model.ts" },
  { concept: "terminal viewport, IME handling", verdict: "deferred", base: "none", note: "wraps @xterm/xterm, a dependency D26 lets ticket 07 install; no screen uses it before 07, so no file yet" },
];

/** The kit files an audit row names, for the lint that compares them with the folder. */
export const AUDITED_FILES: readonly string[] = CONCEPTS.flatMap((row) => (row.file ? [row.file] : []));
