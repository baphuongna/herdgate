"use client";

/*
 * Rename a pane, a tab or a space (ticket 12): the pane menu opens it for the selected pane, the Explorer's row actions
 * for a pane, tab or space row. Base: `dialog`, `text-field`, `button`. The field starts on the current name, selected;
 * Enter saves (never while an IME is composing), Escape and Cancel close without a write. An empty name is refused here
 * with the reason, an unchanged one closes without a write, and a write the backend refuses keeps the dialog open with
 * the backend's own words (`role=alert`), never swallowed. The caller owns one `request` value (the 2f471ce5 rule: the
 * menu that opened the dialog is already gone, and this dialog's own close cannot clear a newer request).
 * Words: i18n only. Nothing in the terminal frame moves: this is a layer over it.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useRef, useState, type KeyboardEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT, type MessageKey } from "@/lib/i18n";

export interface RenameRequest {
  readonly kind: "pane" | "tab" | "space";
  /** The name drawn now; the field starts on it. */
  readonly current: string;
  /** The write. A rejection is shown in the dialog. */
  submit(label: string): Promise<unknown>;
}

const TITLE: Readonly<Record<RenameRequest["kind"], MessageKey>> = {
  pane: "rename.paneTitle",
  tab: "rename.tabTitle",
  space: "rename.spaceTitle",
};

const reasonOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

export function RenameDialog({ request, onClose }: { request: RenameRequest | null; onClose(): void }) {
  const { t } = useT();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [shownFor, setShownFor] = useState<RenameRequest | null>(null);

  // Each request starts on its own current name, with no error left over from the last one. Set while rendering (not in
  // an effect) so the field already holds the name when the dialog focuses it, and the focus can select it.
  if (shownFor !== request) {
    setShownFor(request);
    setValue(request?.current ?? "");
    setError(null);
  }

  const dismiss = (): void => { if (!inFlight.current) onClose(); };
  const save = async (): Promise<void> => {
    if (!request || inFlight.current) return;
    const label = value.trim();
    if (!label) { setError(t("rename.empty", { name: request.current })); return; }
    if (label === request.current) { onClose(); return; }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await request.submit(label);
      onClose();
    } catch (failure) {
      setError(t("rename.refused", { reason: reasonOf(failure) }));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void save();
  };

  return (
    <Dialog
      open={request !== null}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={request ? t(TITLE[request.kind]) : ""}
      size="sm"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      closeLabel={t("common.close")}
      data-testid={TESTID.rename.dialog}
      data-kind={request?.kind}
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
          hint={request ? t("rename.hint", { name: request.current }) : undefined}
          value={value}
          error={error !== null}
          disabled={busy}
          autoComplete="off"
          spellCheck={false}
          data-autofocus
          data-testid={TESTID.rename.field}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => { setValue(event.currentTarget.value); if (error) setError(null); }}
          onKeyDown={onKeyDown}
        />
        {error && <p role="alert" data-testid={TESTID.rename.error} className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
    </Dialog>
  );
}
