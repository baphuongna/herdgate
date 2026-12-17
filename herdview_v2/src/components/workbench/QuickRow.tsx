"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the Quick row under the key bar. A leading Quick chip toggles the list;
 * a tap on a saved chip runs it once; nothing here runs on mount, on a pref change or on expanding.
 */
import { useMemo } from "react";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { useShellChrome } from "@/components/shell/shell-chrome";
import type { HostSession } from "../../lib/client/hosts.ts";
import type { Terminal } from "../../lib/model.ts";
import { useT } from "../../lib/i18n";
import { usePrefState } from "../../ui/settings/shared";
import { QUICK_OPEN_PREF, quickCommandsFromRaw, quickListPrefKey } from "../../ui/quick/quick-prefs.ts";
import { useQuickCommand } from "../../ui/quick/use-quick-command.ts";

export interface QuickRowProps {
  host: HostSession;
  terminal: Terminal | null;
  workspaceId: string;
  disabled: boolean;
  onEdit: () => void;
}

export function QuickRow({ host, terminal, workspaceId, disabled, onEdit }: QuickRowProps) {
  const { t } = useT();
  const chrome = useShellChrome();
  const [open, setOpen] = usePrefState<boolean>(QUICK_OPEN_PREF, !chrome.phone);
  const [raw] = usePrefState<string>(quickListPrefKey(host.id), "");
  const commands = useMemo(() => quickCommandsFromRaw(raw, host.id), [raw, host.id]);
  const { busy, error, run, cancel } = useQuickCommand({ host, terminal, workspaceId });
  const off = disabled || busy;

  return (
    <div data-testid={TESTID.keybar.quickRow} className="flex min-w-0 items-center gap-1">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        data-testid={TESTID.keybar.quick}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t("quick.title")}
      </Button>
      {open && (
        <>
          {commands.length === 0 && (
            <span className="text-(length:--aui-text-12) text-(--aui-muted)">{t("quick.empty")}</span>
          )}
          {commands.map((command) => (
            <Button
              key={command.id}
              type="button"
              size="sm"
              variant="secondary"
              data-testid={TESTID.keybar.quickChip}
              title={command.text}
              disabled={off}
              onClick={() => { run(command); }}
            >
              {command.label}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            data-testid={TESTID.keybar.quickEdit}
            disabled={off}
            onClick={onEdit}
          >
            {t("quick.edit")}
          </Button>
          {busy && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              data-testid={TESTID.keybar.quickStop}
              disabled={!busy}
              onClick={cancel}
            >
              {t("quick.stop")}
            </Button>
          )}
          {error && (
            <p role="alert" data-testid={TESTID.keybar.quickAlert} className="m-0 text-(length:--aui-text-12) text-(--aui-danger)">
              {t(error.key)}{error.detail ? ` — ${error.detail}` : ""}
            </p>
          )}
        </>
      )}
    </div>
  );
}
