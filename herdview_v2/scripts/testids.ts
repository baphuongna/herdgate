/*
 * D24: the `data-testid` vocabulary is invented ONCE, here, and both sides read it — the screen that sets it and the
 * suite that finds it. No testid string is typed twice. Each screen ticket adds its own keys, grouped by screen.
 *
 *   TSX screen:   import { TESTID } from "../../../scripts/testids.ts";   <div data-testid={TESTID.agents.board} />
 *   .mjs suite:   import { TESTID, byTestId } from "../../scripts/testids.ts";   await page.waitFor(byTestId(TESTID.agents.board))
 *
 * Plain values and no Node import, so a client component and a Node suite (type stripping) load it alike.
 */

/** Add `screen: { name: "screen-name" }` groups, `as const`. `kit` is ticket 04: the kit's own parts and the /kit gallery. */
export const TESTID = {
  kit: {
    page: "kit-page",
    theme: "kit-theme",
    concepts: "kit-concepts",
    sectionPill: "kit-section-pill",
    sectionToast: "kit-section-toast",
    sectionTabs: "kit-section-tabs",
    sectionSplit: "kit-section-split",
    sectionTree: "kit-section-tree",
    sectionHost: "kit-section-host",
    sectionConfirm: "kit-section-confirm",
    sectionKeys: "kit-section-keys",
    pill: "kit-pill",
    tab: "kit-tab",
    tabClose: "kit-tab-close",
    tabLane: "kit-tab-lane",
    tabCount: "kit-tab-count",
    split: "kit-split",
    tree: "kit-tree",
    hostPicker: "kit-host-picker",
    confirm: "kit-confirm",
    confirmType: "kit-confirm-type",
    confirmAction: "kit-confirm-action",
    keyBar: "kit-key-bar",
    key: "kit-key",
    toastOk: "kit-toast-ok",
    toastDanger: "kit-toast-danger",
    openConfirm: "kit-open-confirm",
    openConfirmTyped: "kit-open-confirm-typed",
    lastEvent: "kit-last-event",
  },
  /** Ticket 06: the Machines screen. Rows carry `data-kind`, `data-health` and `data-key` beside the testid. */
  machines: {
    screen: "machines-screen",
    stats: "machines-stats",
    statConnected: "machines-stat-connected",
    statSaved: "machines-stat-saved",
    statUnreachable: "machines-stat-unreachable",
    search: "machines-search",
    table: "machines-table",
    row: "machines-row",
    rowName: "machines-row-name",
    rowHealth: "machines-row-health",
    rowLine: "machines-row-line",
    rowConnect: "machines-row-connect",
    rowDisconnect: "machines-row-disconnect",
    rowRetry: "machines-row-retry",
    rowForget: "machines-row-forget",
    forgetGate: "machines-forget-gate",
    empty: "machines-empty",
    pair: "machines-pair",
    gateError: "machines-gate-error",
    cachedNote: "machines-cached-note",
    dialog: "machines-dialog",
    dialogSubmit: "machines-dialog-submit",
    dialogRemoveConfirm: "machines-dialog-remove-confirm",
    dialogRemoveAsk: "machines-dialog-remove-ask",
    dialogIdentity: "machines-dialog-identity",
    dialogConfirmIdentity: "machines-dialog-confirm-identity",
    dialogError: "machines-dialog-error",
    fleet: "machines-fleet",
    fleetRefresh: "machines-fleet-refresh",
    fleetAdd: "machines-fleet-add",
    fleetGate: "machines-fleet-gate",
    fleetError: "machines-fleet-error",
    fleetAnswer: "machines-fleet-answer",
    fleetNone: "machines-fleet-none",
    fleetEmpty: "machines-fleet-empty",
    fleetRow: "machines-fleet-row",
    fleetName: "machines-fleet-name",
    fleetMenu: "machines-fleet-menu",
    herdr: "machines-herdr",
    herdrCount: "machines-herdr-count",
    herdrRefresh: "machines-herdr-refresh",
    herdrError: "machines-herdr-error",
    herdrSearch: "machines-herdr-search",
    herdrEmpty: "machines-herdr-empty",
    herdrList: "machines-herdr-list",
    herdrRow: "machines-herdr-row",
    herdrCopy: "machines-herdr-copy",
  },
} as const;

/** Every testid string, flattened (for a test that proves no two screens share one). */
export type TestId = string;

/** The CSS selector for a testid, so a suite never hand-writes `[data-testid="…"]`. */
export const byTestId = (id: TestId): string => `[data-testid="${id}"]`;

/** All the ids declared above, flat. */
export function allTestIds(table: Readonly<Record<string, Readonly<Record<string, TestId>>>> = TESTID): TestId[] {
  return Object.values(table).flatMap((group) => Object.values(group));
}
