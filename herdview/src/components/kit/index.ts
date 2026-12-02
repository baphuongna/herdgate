/*
 * The Herdview kit barrel (blueprint §6): the 12 recipes, one file each, wrapping Confluence
 * Free items only (the conventions test gates this against vendor/confluence/catalog.json).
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
export { Dialog, DialogSurface, type DialogProps, type DialogSize } from "./Dialog.tsx";
export { Sheet, type SheetProps } from "./Sheet.tsx";
export { Field, TextField, Select, Checkbox, type SelectOption, type FormFieldControlProps, type KitTextFieldProps, type KitSelectProps, type KitCheckboxProps } from "./Field.tsx";
export { Composer, type ComposerProps } from "./Composer.tsx";
export { DecisionCard, type DecisionCardProps, type DecisionOption } from "./DecisionCard.tsx";
export { Peek, type PeekSide, type PeekAlign } from "./Peek.tsx";
export { Toaster, useToast, toast, dismissToast, type ToastTone, type Toast, type ToastOptions, type ToastAction } from "./Toaster.tsx";
export { Empty, ErrorState, Loading, Spinner, type ErrorNext } from "./Feedback.tsx";
export { StatCard, type StatCardProps, type StatCardAction } from "./StatCard.tsx";
export { Stepper, type StepperProps, type StepperStep } from "./Stepper.tsx";
