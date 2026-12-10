/*
 * Kit recipe 17 — ConfirmDialog: the one "are you sure" (replaces window.confirm and ad-hoc
 * AlertDialogs). Free base: `dialog` (AlertDialog): no backdrop close, focus on the safe button,
 * a busy confirm button while `onConfirm`'s promise runs, and it stays open if that promise fails.
 *
 * `typedIntent` is the danger zone's second gate (learned from `screens/settings-general/index.tsx:23–27`
 * at TavrixUI `main` 7a8b511: a danger zone that deletes a workspace asks you to type its name). It is
 * for an action that cannot be undone and has no copy to put back — resetting every preference — not
 * for clearing a cache that rebuilds itself. Under the gate the dialog is the kit `Dialog` with its own
 * footer rather than the vendor AlertDialog, because the confirm button has to be really `disabled`
 * (an AlertDialog's is only ever busy), and the focus opens in the field: the thing to do is type,
 * and a stray Enter must not be able to press the destructive button.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { AlertDialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Dialog } from "./Dialog.tsx";
import { TextField } from "./Field.tsx";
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
  /**
   * The exact word the person must type before the confirm button enables — for an action with no
   * way back. The field is labelled and announced; a near miss leaves the button disabled.
   */
  typedIntent?: string;
  /** What the field asks for, when `typedIntent` alone does not say it. */
  typedIntentLabel?: string;
  testId?: string;
};

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, danger, onConfirm, children, typedIntent, typedIntentLabel, testId }: ConfirmDialogProps) {
  const { t } = useT();
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  // A closed dialog forgets what was typed: the gate is per confirmation, never remembered.
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const cancel = cancelLabel ?? t("kit.confirm.cancel");

  if (typedIntent == null) {
    return (
      <AlertDialog
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        cancelLabel={cancel}
        danger={danger}
        onConfirm={onConfirm}
        {...(testId != null ? { "data-testid": testId } : {})}
      >
        {children}
      </AlertDialog>
    );
  }

  const locked = typed !== typedIntent;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      testId={testId}
      /* A press outside is not a "no" on an irreversible action: the buttons are the way out. */
      closeOnBackdrop={false}
      footerSecondary={<Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>{cancel}</Button>}
      footerPrimary={(
        <Button
          variant={danger ? "destructive" : "primary"}
          size="sm"
          disabled={locked}
          onClick={() => void onConfirm()}
          {...(testId != null ? { "data-testid": `${testId}-confirm` } : {})}
        >
          {confirmLabel}
        </Button>
      )}
    >
      {children}
      <div className="hv-confirm-gate">
        <label className="hv-confirm-gate__label" htmlFor={fieldId}>
          {typedIntentLabel ?? t("kit.confirm.type", { word: typedIntent })}
        </label>
        {/* The field takes the focus on open (the vendor Dialog's `[data-autofocus]`): typing is the task. */}
        <TextField
          id={fieldId}
          value={typed}
          autoComplete="off"
          spellCheck={false}
          data-autofocus
          onChange={(event) => setTyped(event.currentTarget.value)}
          testId="kit-confirm-type"
        />
        <p className="hv-confirm-gate__state" role="status" data-testid="kit-confirm-gate" data-open={locked || undefined}>
          {locked ? t("kit.confirm.locked") : t("kit.confirm.unlocked")}
        </p>
      </div>
    </Dialog>
  );
}
