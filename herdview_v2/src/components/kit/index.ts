/*
 * The kit barrel: herdview's own layer over the base (04-base-ui.md section 4). One entry per kit file; a screen
 * imports `@/components/kit`, never a base item's internals through here. Base: none, this is the index.
 * (`concepts.ts` is the audit ledger and is imported by the /kit gallery directly, not exported from here.)
 */
export { toast, dismissToast, toastDuration, SETTLE_MS, PERSIST_MS, type ToastOptions, type ToastTone, type ToastAction } from "./toast.ts";
export { StatusPill, type StatusPillProps } from "./StatusPill.tsx";
export { TabStrip, type TabStripProps } from "./TabStrip.tsx";
export { SplitPane, type SplitPaneProps } from "./SplitPane.tsx";
export { WorkspaceTree, type WorkspaceTreeProps } from "./WorkspaceTree.tsx";
export { HostPicker, type HostPickerProps } from "./HostPicker.tsx";
export { ConfirmGate, type ConfirmGateProps } from "./ConfirmGate.tsx";
export { KeyBar, type KeyBarProps } from "./KeyBar.tsx";
export { FindBar, type FindBarLabels } from "./FindBar.tsx";
export { PageFrame, type PageFrameProps, type PageFrameNotice } from "./PageFrame.tsx";
export {
  ROW_STATES, PILL_LOOK, MACHINE_LOOK, PAGE_FRAME_BANDS, nextTabId, tabAfterClose, clampSplitRatio, ratioOfSizes, sizesOfRatio, rowsOfMachines, treeId,
  parseTreeId, hostOptions, intentMatches, pageFrameBands,
  type RowState, type TabItem, type SplitDirection, type TreeRow, type TreeNaming, type ParsedTreeId, type HostChoice, type PageFrameBand,
} from "./model.ts";
