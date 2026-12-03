/*
 * Kit recipe 17 — ConfirmDialog: the one "are you sure" (replaces window.confirm and ad-hoc
 * AlertDialogs). Free base: `dialog` (AlertDialog): no backdrop close, focus on the safe button,
 * a busy confirm button while `onConfirm`'s promise runs, and it stays open if that promise fails.
 */
import type { ReactNode } from "react";
import { AlertDialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { useT } from "@/lib/i18n";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Say what happens: "Close tab", "Reset all settings" */
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<unknown>;
  children?: ReactNode;
  testId?: string;
};

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, danger, onConfirm, children, testId }: ConfirmDialogProps) {
  const { t } = useT();
  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel ?? t("kit.confirm.cancel")}
      danger={danger}
      onConfirm={onConfirm}
      {...(testId != null ? { "data-testid": testId } : {})}
    >
      {children}
    </AlertDialog>
  );
}
