"use client";

/*
 * Rename a pane, a tab or a space (ticket 12): the pane menu opens it for the selected pane, the Explorer's row actions
 * for a pane, tab or space row. Base: `dialog`, `text-field`, `button`. The field starts on the current name, selected;
 * Enter saves (never while an IME is composing), Escape and Cancel close without a write. An empty name is refused here
 * with the reason, an unchanged one closes without a write, and a write the backend refuses keeps the dialog open with
 * the backend's own words (`role=alert`), never swallowed. The caller owns one `request` value (the 2f471ce5 rule: the
 * menu that opened the dialog is already gone, and this dialog's own close cannot clear a newer request).
 * Words: i18n only. Nothing in the terminal frame moves: this is a layer over it.
 *
 * Ticket 12: the form is `lib/client/rename-dialog-model.ts`, built once per open. This component is the seam: a request
 * mounts a keyed form, no request renders nothing, so one open's text, error and `busy` never reach the next — the render
 * phase reseed that used to cover `value`/`error` (and not `busy`) is gone with the instance it patched.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { openRenameForm, renameVerdict, type RenameFormModel, type RenameFormRequest } from "@/lib/client/rename-dialog-model";
import { useT, type MessageKey } from "@/lib/i18n";

export type RenameRequest = RenameFormRequest;

const TITLE: Readonly<Record<RenameFormRequest["kind"], MessageKey>> = {
  pane: "rename.paneTitle",
  tab: "rename.tabTitle",
  space: "rename.spaceTitle",
};

const reasonOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

export function RenameDialog({ request, onClose }: { request: RenameRequest | null; onClose(): void }) {
  if (!request) return null;
  // One instance per request: the kind and the name it renames are the identity of the open.
  return <RenameForm key={`${request.kind}\u0000${request.current}`} request={request} onClose={onClose} />;
}

function RenameForm({ request, onClose }: { request: RenameRequest; onClose(): void }) {
  const { t } = useT();
  const [model] = useState<RenameFormModel>(() => openRenameForm(request));
  const form = useSyncExternalStore(model.subscribe, model.getState, model.getState);
  const busy = form.busy;

  const dismiss = (): void => { if (busy) return; model.close(); onClose(); };
  const save = async (): Promise<void> => {
    if (busy) return;
    const verdict = renameVerdict(form.value, form.current);
    if (verdict.kind === "empty") { model.refuseEmpty(); return; }
    if (verdict.kind === "unchanged") { model.close(); onClose(); return; }
    if (!model.beginWrite()) return;
    try {
      await request.submit(verdict.label);
      model.close();
      onClose();
    } catch (failure) {
      model.failWrite(reasonOf(failure));
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void save();
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={t(TITLE[form.kind])}
      size="sm"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      closeLabel={t("common.close")}
      data-testid={TESTID.rename.dialog}
      data-kind={form.kind}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={busy} data-testid={TESTID.rename.cancel} onClick={dismiss}>{t("common.cancel")}</Button>
          <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.rename.save} onClick={() => void save()}>{t("rename.save")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <TextField
          label={t("rename.field")}
          hint={t("rename.hint", { name: form.current })}
          value={form.value}
          error={form.error !== null}
          disabled={busy}
          autoComplete="off"
          spellCheck={false}
          data-autofocus
          data-testid={TESTID.rename.field}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => model.setValue(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
        {form.error && (
          <p role="alert" data-testid={TESTID.rename.error} className="wrap-anywhere text-xs text-(--aui-danger)">
            {form.error.kind === "empty" ? t("rename.empty", { name: form.current }) : t("rename.refused", { reason: form.error.reason })}
          </p>
        )}
      </div>
    </Dialog>
  );
}
