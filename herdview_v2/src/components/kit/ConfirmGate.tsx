/*
 * Kit ConfirmGate: adapts the base `@tavrix/components/dialog` (`AlertDialog` for the ordinary "are you sure",
 * `Dialog` + `text-field` + `button` for the second gate). The AlertDialog already does the first gate (focus on the safe button, no
 * backdrop close, busy confirm, a red confirm for `danger`), so without `typedIntent` this file adds nothing and
 * simply renders it. What the base lacks is the gate for an action with no way back ("twice"): the confirm button
 * stays really `disabled` until the person types the word (`intentMatches`), the field takes the focus so a stray
 * Enter cannot press the destructive button, and a press outside is not a "no".
 */
"use client";

import { AlertDialog, Dialog } from "@tavrix/components/dialog";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "../../lib/i18n.ts";
import { intentMatches } from "./model.ts";

export interface ConfirmGateProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Say what happens: "Close tab", "Reset all settings". */
  confirmLabel: string;
  danger?: boolean;
  /** A promise keeps the dialog open with a busy button until it settles; a rejection leaves it open. */
  onConfirm: () => void | Promise<unknown>;
  /** The word to type before the button unlocks; omit for the single gate. */
  typedIntent?: string;
  children?: ReactNode;
}

type TypedGateProps = Omit<ConfirmGateProps, "typedIntent"> & { typedIntent: string };

/** Từ đã gõ + việc xác nhận: nút chỉ mở khi gõ đúng, đang bận thì không nhận thêm lần bấm. */
function useTypedConfirm({ open, onOpenChange, onConfirm, typedIntent }: Pick<TypedGateProps, "open" | "onOpenChange" | "onConfirm" | "typedIntent">) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  // A closed gate forgets what was typed: it is per confirmation, never remembered.
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);

  const unlocked = intentMatches(typed, typedIntent);
  const confirm = async () => {
    if (!unlocked || busy) return;
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // Stays open, like the AlertDialog: the person can try again or cancel.
    } finally {
      setBusy(false);
    }
  };
  return { typed, setTyped, busy, unlocked, confirm };
}

interface IntentFieldProps { readonly word: string; readonly typed: string; readonly unlocked: boolean; readonly onType: (value: string) => void }

function IntentField({ word, typed, unlocked, onType }: IntentFieldProps) {
  const { t } = useT();
  return (
    <div className="mt-4 flex flex-col gap-2">
      <TextField
        label={t("kit.confirm.type", { word })}
        value={typed}
        autoComplete="off"
        spellCheck={false}
        data-autofocus
        data-testid={TESTID.kit.confirmType}
        onChange={(event) => onType(event.currentTarget.value)}
      />
      <p role="status" className="text-sm text-muted">
        {unlocked ? t("kit.confirm.unlocked") : t("kit.confirm.locked")}
      </p>
    </div>
  );
}

/** Cổng thứ hai: nút xác nhận chỉ mở khi gõ đúng từ; ô nhập nhận focus để Enter lạc không bấm nhầm nút huỷ diệt. */
function TypedConfirmDialog({ open, onOpenChange, title, description, confirmLabel, danger, onConfirm, typedIntent, children }: TypedGateProps) {
  const { t } = useT();
  const { typed, setTyped, busy, unlocked, confirm } = useTypedConfirm({ open, onOpenChange, onConfirm, typedIntent });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      closeOnBackdrop={false}
      data-testid={TESTID.kit.confirm}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t("kit.confirm.cancel")}
          </Button>
          <Button variant={danger ? "destructive" : "primary"} size="sm" disabled={!unlocked} loading={busy} data-testid={TESTID.kit.confirmAction} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      <IntentField word={typedIntent} typed={typed} unlocked={unlocked} onType={setTyped} />
    </Dialog>
  );
}

export function ConfirmGate({ typedIntent, ...gate }: ConfirmGateProps) {
  const { t } = useT();
  if (typedIntent !== undefined) return <TypedConfirmDialog {...gate} typedIntent={typedIntent} />;
  const { open, onOpenChange, title, description, confirmLabel, danger, onConfirm, children } = gate;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange} title={title} description={description} confirmLabel={confirmLabel} cancelLabel={t("kit.confirm.cancel")} danger={danger} onConfirm={onConfirm} data-testid={TESTID.kit.confirm}>
      {children}
    </AlertDialog>
  );
}
