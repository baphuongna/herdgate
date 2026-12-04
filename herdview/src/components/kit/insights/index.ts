/*
 * The Insights kit (blueprint §13.6): recipes that wrap the Tavrix agent, everyday and visual
 * items for the lazy Insights view. A separate barrel on purpose — these modules carry vendor CSS,
 * and only the Insights chunk should load them. Same rules as the kit root: items TavrixUI flags `pro` stay here.
 */
export { FleetPanel, TimeSplitPanel, EventLedger, FindingsPanel, RecapPanel, DecisionPanel, PaneMonitor, EventCalls, type MonitorState, type MonitorStep } from "./AgentPanels.tsx";
export {
  Counter, RevealHeading, MachineAvatars, MetricChanges, SetupChecklist, NextSteps, Pager, DayField, TimeField, ColorField,
  ThumbsField, CopyAction, NoticeReactions, NoteThread, StatusDraft, PairingCode, ShortcutTips, OnboardingForm,
  type NoteMessage, type ShortcutTip,
} from "./Everyday.tsx";
export { ShelfCard, SampleScenes, SampleBadge, initialsImage } from "./Lab.tsx";
export { SHELF, SHELF_AREAS, type ShelfArea, type ShelfEntry } from "./shelf.ts";
