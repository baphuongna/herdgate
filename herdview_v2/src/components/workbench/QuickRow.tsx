"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the Quick chips under the key bar. A leading Quick chip toggles the list;
 * a tap on a saved chip runs it once. Nothing here runs on mount, on a pref change or on expanding. What a
 * run says while it goes, and when it did not go through, is QuickNotice under the whole key bar, so it stays
 * in view when these chips are collapsed.
 */
import { useMemo } from "react";
import { Button } from "@tavrix/components/button";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { useT } from "@/lib/i18n";
import { usePrefState } from "@/ui/settings/shared";
import type { HostSession } from "../../lib/client/hosts.ts";
import { quickRowNames, type QuickCommand } from "../../lib/protocol/quick-commands.ts";
import { QUICK_OPEN_PREF, quickCommandsFromRaw, quickListPrefKey } from "../../ui/quick/quick-prefs.ts";
import { TESTID } from "../../../scripts/testids.ts";

export interface QuickRowProps {
  host: HostSession;
  /** Nothing can be sent right now: no act, or the pane is not live. */
  disabled: boolean;
  /** A run is going, so the chips wait for it. */
  busy: boolean;
  onRun: (command: QuickCommand) => void;
  onEdit: () => void;
}

export function QuickRow({ host, disabled, busy, onRun, onEdit }: QuickRowProps) {
  const { t } = useT();
  const chrome = useShellChrome();
  const [open, setOpen] = usePrefState<boolean>(QUICK_OPEN_PREF, !chrome.phone);
  const [raw] = usePrefState<string>(quickListPrefKey(host.id), "");
  // Every saved row is a chip, a nameless one too (it is named "…"): it says why it sends nothing, and the
  // sheet lists it, so it can be deleted. The names are the sheet's, so a row is called the same in both.
  const commands = useMemo(() => quickCommandsFromRaw(raw, host.id), [raw, host.id]);
  const names = quickRowNames(commands);
  const waiting = disabled || busy;
  const toggle = (
    <Button
      variant="secondary"
      size="sm"
      data-testid={TESTID.keybar.quick}
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      {t("quick.title")} <span aria-hidden="true">{open ? "▾" : "▸"}</span>
    </Button>
  );
  const chips = open ? (
    <>
      {commands.length === 0 && (
        <span className="text-(length:--aui-text-12) text-(--aui-muted)">{t("quick.empty")}</span>
      )}
      {commands.map((command, index) => (
        <Button
          key={command.id}
          variant="secondary"
          size="sm"
          data-testid={TESTID.keybar.quickChip}
          title={command.text}
          disabled={waiting}
          onClick={() => onRun(command)}
        >
          {names[index]}
        </Button>
      ))}
      <Button variant="ghost" size="sm" data-testid={TESTID.keybar.quickEdit} disabled={busy} onClick={onEdit}>
        {t("quick.editChip")}
      </Button>
    </>
  ) : null;
  // The phone's bottom chrome is one row at rest (WorkbenchComposer's own law, no taller than v1's 47 px): there
  // the toggle stands in the key row, and the chips, only while open, take a line under the keys. This element
  // itself is no box (`contents`), so the key row lays its children out. The desktop has the room for one line.
  if (chrome.phone) {
    return (
      <div data-testid={TESTID.keybar.quickRow} className="contents">
        {toggle}
        {/* last in the row's order, so the keyboard toggle after it in the DOM stays on the line of the keys */}
        {chips && <div className="order-last flex basis-full flex-wrap gap-1 pt-1 min-w-0 items-center">{chips}</div>}
      </div>
    );
  }
  return (
    <div data-testid={TESTID.keybar.quickRow} className="flex flex-wrap gap-1 min-w-0 items-center">
      {toggle}
      {chips}
    </div>
  );
}
