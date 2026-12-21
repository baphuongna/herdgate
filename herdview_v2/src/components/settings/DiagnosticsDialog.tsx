"use client";

/*
 * Diagnostics (ticket 09, Settings > About). Layout borrowed from the base `log-viewer` screen (T3, read, not imported):
 * three tabs (Live events, Adapter log, Keyboard), a monospace feed, a ghost "Copy" and "Clear feed" (learn-4 ticket
 * 06: the button says "Copy", its toasts say "Copied" / "Could not copy — select the text instead"; the shared
 * `diagnostics.copyFailed` stays for ViewErrorBoundary's own toast).
 * Built from T2: base dialog, segmented-control, button. The report is `buildReport` (Markdown, no secrets; the keyboard
 * tab holds event kinds, key codes and lengths, never characters). Clipboard failures are told, not swallowed.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { buildReport, extensionsLabel } from "@/lib/client/diagnostics-report";
import { useHost, useSession } from "@/lib/client/hosts";
import { clearImeLog, imeEnv, imeEnvLine, imeLine, useImeLog } from "@/lib/client/ime-log";
import { useT } from "@/lib/i18n";

type Tab = "events" | "log" | "keyboard";
const TABS: readonly Tab[] = ["events", "log", "keyboard"];
const VERSION = process.env.NEXT_PUBLIC_HV_VERSION ?? "unknown";

const clock = (at: number): string => new Date(at).toISOString().slice(11, 19);

const TAB_LABEL = { events: "diagnostics.events", log: "diagnostics.log", keyboard: "diagnostics.keyboard" } as const;

type Translate = ReturnType<typeof useT>["t"];

/** Báo cáo Markdown (không có bí mật) và hai việc của chân hộp thoại: sao chép, xoá feed. */
function useDiagnosticsActions(t: Translate) {
  const session = useHost();
  const state = useSession();
  const ime = useImeLog();

  const report = (): string => buildReport({
    version: VERSION,
    online: state.status === "online",
    scope: state.hello?.scope ?? null,
    backends: (state.hello?.backends ?? []).filter((backend) => backend.online).map((backend) => backend.backend),
    extensions: state.extensions,
    expiresAt: null,
    panes: state.terminals.length,
    events: state.events.map((event) => ({ at: event.at, backend: event.backend, type: event.type })),
    userAgent: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    ...(ime.length > 0 ? { ime: { env: imeEnv(), entries: [...ime] } } : {}),
  });

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(report());
      toast({ tone: "ok", message: t("diagnostics.copied") });
    } catch {
      toast({ tone: "danger", message: t("diagnostics.copyHint") });
    }
  };
  const clear = (): void => { session.clearLog(); clearImeLog(); };
  return { copy, clear };
}

function EventsFeed() {
  const { t } = useT();
  const { events } = useSession();
  if (events.length === 0) return <Empty title={t("diagnostics.emptyEvents")} hint={t("diagnostics.emptyEventsHint")} />;
  return <ul>{events.map((event) => <li key={event.id}>{clock(event.at)} {event.backend} {event.type}{event.summary ? ` ${event.summary}` : ""}</li>)}</ul>;
}

function LogFeed() {
  const { t } = useT();
  const { log } = useSession();
  if (log.length === 0) return <Empty title={t("diagnostics.emptyLog")} hint={t("diagnostics.emptyLogHint")} />;
  return <ul>{log.map((line, index) => <li key={index}>{line}</li>)}</ul>;
}

function KeyboardFeed() {
  const { t } = useT();
  const ime = useImeLog();
  return (
    <div data-testid={TESTID.settings.diagnosticsKeyboard}>
      {ime.length === 0
        ? <Empty title={t("diagnostics.emptyKeyboard")} hint={t("diagnostics.keyboardHint")} />
        : (
          <>
            <p className="mb-2 text-(--aui-muted)">{imeEnvLine(imeEnv())}</p>
            <ul>{ime.map((entry, index) => <li key={index}>{imeLine(entry)}</li>)}</ul>
          </>
        )}
    </div>
  );
}

export function DiagnosticsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useT();
  const state = useSession();
  const [tab, setTab] = useState<Tab>("events");
  const { copy, clear } = useDiagnosticsActions(t);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("diagnostics.title")}
      description={t("diagnostics.desc")}
      size="lg"
      data-testid={TESTID.settings.diagnostics}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={clear}>{t("diagnostics.clear")}</Button>
          <Button variant="ghost" size="sm" data-testid={TESTID.settings.diagnosticsCopy} onClick={() => void copy()}>{t("diagnostics.copy")}</Button>
        </>
      }
    >
      <p className="mb-2 font-mono text-xs text-(--aui-muted)">{t("diagnostics.extensions")}: {extensionsLabel(state.extensions)}</p>
      <SegmentedControl
        kind="tabs"
        variant="underline"
        aria-label={t("diagnostics.feed")}
        value={tab}
        onChange={(value) => setTab(value as Tab)}
        options={TABS.map((id) => ({ value: id, label: t(TAB_LABEL[id]) }))}
      />
      <div className="mt-3 max-h-80 overflow-auto font-mono text-xs leading-5">
        {tab === "events" ? <EventsFeed /> : null}
        {tab === "log" ? <LogFeed /> : null}
        {tab === "keyboard" ? <KeyboardFeed /> : null}
      </div>
    </Dialog>
  );
}

function Empty({ title, hint }: { title: string; hint: string }) {
  return <div className="font-sans text-sm"><p className="font-medium">{title}</p><p className="text-(--aui-muted)">{hint}</p></div>;
}
