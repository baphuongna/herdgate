/*
 * The Herdview kit barrel (blueprint §6, §13): one recipe per file, wrapping Tavrix items —
 * the MIT-licensed ones and, since f2f19d92, those TavrixUI flags `pro` (the conventions test keeps
 * the latter inside the kit and
 * rejects the empty upstream placeholders).
 * Screens compose recipes; importing a vendor primitive outside src/components/kit/ is legacy
 * and shrinks from wave to wave (the kit-conventions test reports the count).
 */
export { Row, RowAction, isPathLike, truncateMiddle, type RowProps, type RowState, type RowActionProps } from "./Row.tsx";
export { SectionHeader, type SectionHeaderProps } from "./SectionHeader.tsx";
export { StatusPill, type StatusPillProps } from "./StatusPill.tsx";
export { Segmented, type SegmentedProps, type SegmentOption } from "./Segmented.tsx";
export { Picker, type PickerProps, type PickerItem, type PickerGroup, type PickerPrefix } from "./Picker.tsx";
export { Menu, ContextMenu, type MenuProps, type ContextMenuProps } from "./Menu.tsx";
export { orderMenuItems, type MenuItem, type MenuSeparator, type MenuEntry, type MenuGroup } from "./menu-items.ts";
export { Dialog, DialogSurface, type DialogProps, type DialogSize, type DialogHint } from "./Dialog.tsx";
export { Sheet, type SheetProps } from "./Sheet.tsx";
export { Field, TextField, Select, Checkbox, type SelectOption, type FormFieldControlProps, type KitTextFieldProps, type KitSelectProps, type KitCheckboxProps } from "./Field.tsx";
export { Composer, type ComposerProps } from "./Composer.tsx";
export { DecisionCard, type DecisionCardProps, type DecisionOption } from "./DecisionCard.tsx";
export { Peek, type PeekSide, type PeekAlign } from "./Peek.tsx";
export { Toaster, useToast, toast, dismissToast, type ToastTone, type Toast, type ToastOptions, type ToastAction } from "./Toaster.tsx";
export { Empty, ErrorState, Loading, Spinner, type ErrorNext, type EmptyArt } from "./Feedback.tsx";
export { StatCard, type StatCardProps, type StatCardAction } from "./StatCard.tsx";
export { Stepper, type StepperProps, type StepperStep } from "./Stepper.tsx";
export { SettingsSection, SettingRow, type SettingsSectionProps, type SettingRowProps } from "./Settings.tsx";
export { Switch, ToggleGroup, type SwitchProps, type ToggleGroupProps, type ChoiceOption } from "./Choice.tsx";
export { NumberField, clampNumber, type NumberFieldProps } from "./NumberField.tsx";
export { TagField, tagProblem, type TagFieldProps } from "./TagField.tsx";
export { ConfirmDialog, type ConfirmDialogProps } from "./ConfirmDialog.tsx";
export { FilterMenu, isFilterEmpty, pickedCount, type FilterMenuProps, type FilterGroup, type FilterValue } from "./FilterMenu.tsx";
export { Notices, type NoticesProps, type Notice } from "./Notices.tsx";
export { AgentBoard, boardLane, boardWords, groupOf, toAgentTask, recheckingStatus, type AgentBoardProps, type AgentBoardItem, type AgentBoardState, type AgentBoardLane, type AgentBoardView, type BoardGroup } from "./AgentBoard.tsx";
export { SelectableAgentBoard, type SelectableAgentBoardProps } from "./AgentBoardSelect.tsx";
export { SubagentTree, treeWords, type SubagentTreeProps } from "./SubagentTree.tsx";
export { HostMenu, type HostMenuProps, type HostMenuItem, type HostMenuTone } from "./HostMenu.tsx";
export { ViewSkeleton, type ViewSkeletonProps, type SkeletonView } from "./ViewSkeleton.tsx";
export { CommitList, commitKind, commitScope, authorHue, authorInitials, splitRefs, type CommitListProps, type CommitItem, type CommitKind, type CommitRefs } from "./CommitList.tsx";
export { Crumbs, pathOf, type CrumbsProps } from "./Crumbs.tsx";
export { WorthALook, type WorthRow, type WorthKind } from "./WorthALook.tsx";
export { focusAfterRemove, focusRowAt, useReturnFocus } from "./Focus.ts";
export { SettingsSkeleton, type SettingsSkeletonProps } from "./SettingsSkeleton.tsx";
export { Keys, type KeysProps } from "./Keys.tsx";
export { ItemDocs, DocSection, PropsTable, splitKeys, keyCombos, type ItemDocsProps, type ItemDocsData, type DocLine, type DocProp, type DocRef } from "./ItemDocs.tsx";
export { ChangeStat, type ChangeStatProps } from "./ChangeStat.tsx";
