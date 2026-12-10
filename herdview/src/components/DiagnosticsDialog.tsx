/*
 * Diagnostics: the live hv frame feed (events, adapter log). S3e (blueprint §8.10) keeps the feed
 * and adds the report: "Copy report" (primary) puts one Markdown blob on the clipboard — build id,
 * backend/scope, operator expiry, pane count, the last 20 events, user agent and viewport — and
 * "Download" saves the same blob as a file. The pure half is lib/client/diagnostics-report.ts;
 * backend messages and target IDs stay in the local feed. The shell is the kit Dialog (560 rung),
 * which is the Sheet recipe on ≤ 560 px frames.
 * V2 (09/12/2026): a third tab, Keyboard — what the soft keyboard sent to a pane (ime-log.ts).
 */
import { useEffect, useState } from "react";
import { Activity, Copy, Download, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { DialogSurface, Empty, Segmented, toast, type SegmentOption } from "@/components/kit";
import "@/styles/kit.css";
import { useHost, useHosts, useSession, type HostSession } from "@/lib/client/hosts";
import { buildReport, type ReportHost, type ReportInput } from "@/lib/client/diagnostics-report.ts";
import { clearImeLog, imeEntries, imeEnv, imeEnvLine, imeLine, useImeLog } from "@/lib/client/ime-log.ts";
import { readShareExpiry } from "@/lib/client/session-expiry.ts";
import { useT } from "@/lib/i18n";

declare const __HV_VERSION__: string;

type FeedTab = "events" | "log" | "keyboard";

/** The frames the ladder turns into a Sheet (§5.4: every dialog ≤ 560 px). */
const SHEET_QUERY = "(max-width: 560px)";

/** `/shell.json`'s build id, fetched once per page load; dev without it falls back to the build define. */
let shellVersion: string | null | undefined;

async function shellVersionOf(): Promise<string | null> {
  if (shellVersion !== undefined) return shellVersion;
  try {
    const res = await fetch("/shell.json");
    const body: { version?: unknown } | null = res.ok ? await res.json() as { version?: unknown } : null;
    shellVersion = typeof body?.version === "string" ? body.version : null;
  } catch {
    shellVersion = null;
  }
  return shellVersion;
}

/** What the report may say about one host: its kind and its connection's facts, never its name or address. */
function hostFacts(host: HostSession): ReportHost {
  const live = host.state;
  return {
    kind: host.kind,
    online: live.status === "online",
    scope: live.hello?.scope ?? null,
    backends: (live.hello?.backends ?? []).filter((backend) => backend.online).map((backend) => backend.backend),
    panes: live.terminals.length,
  };
}

/** V2: the keyboard log, newest first like the feed above. Mounted only while its tab is open: a closed dialog must not re-render per keystroke. */
function KeyboardFeed() {
  const ime = useImeLog();
  const { t } = useT();
  if (ime.length === 0) return <Empty message={t("diagnostics.emptyKeyboard")} text={t("diagnostics.keyboardHint")} />;
  return (
    <div className="flex flex-col gap-2 p-3 font-(--aui-font-mono) text-xs" data-testid="s3e-diagnostics-keyboard">
      <div className="whitespace-pre-wrap break-words text-(--aui-muted)">{imeEnvLine(imeEnv())}{"\n"}{t("diagnostics.keyboardHint")}</div>
      <div className="whitespace-pre-wrap break-words text-(--aui-ink)">{[...ime].reverse().map(imeLine).join("\n")}</div>
    </div>
  );
}

export function DiagnosticsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const session = useHost();
  const { events, log, hello, status, terminals } = useSession();
  // Đợt 5: the report speaks for the whole fleet — the facts above are the host on screen's.
  const fleet = useHosts();
  const { t } = useT();
  const [tab, setTab] = useState<FeedTab>("events");
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET_QUERY).matches);
  const [version, setVersion] = useState(__HV_VERSION__);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    const media = window.matchMedia(SHEET_QUERY);
    const onChange = () => setSheet(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // The report's facts are gathered when the dialog opens (and cached), not on every render.
  useEffect(() => {
    if (!open) return;
    let live = true;
    void shellVersionOf().then((value) => { if (live) setVersion(value ?? __HV_VERSION__); });
    void readShareExpiry().then((result) => { if (live) setExpiresAt(result.kind === "at" ? new Date(result.at).toISOString() : null); });
    return () => { live = false; };
  }, [open]);

  const options: SegmentOption<FeedTab>[] = [
    { value: "events", label: t("diagnostics.events"), count: events.length },
    { value: "log", label: t("diagnostics.log"), count: log.length },
    { value: "keyboard", label: t("diagnostics.keyboard"), count: imeEntries().length },
  ];

  const reportInput = (): ReportInput => {
    const live = session.state;
    return {
      version,
      online: live.status === "online",
      scope: live.hello?.scope ?? null,
      backends: (live.hello?.backends ?? []).filter((backend) => backend.online).map((backend) => backend.backend),
      expiresAt,
      panes: live.terminals.length,
      events: live.events,
      userAgent: navigator.userAgent,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      fleet: fleet.hosts.map((host) => hostFacts(host)),
      ime: imeEntries().length > 0 ? { env: imeEnv(), entries: [...imeEntries()] } : undefined,
    };
  };

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildReport(reportInput()));
      toast({ tone: "ok", message: t("diagnostics.copied") });
    } catch {
      toast({ tone: "danger", message: t("diagnostics.copyFailed") });
    }
  };

  const downloadReport = () => {
    const blob = new Blob([buildReport(reportInput())], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "herdview-diagnostics.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DialogSurface
      open={open}
      onOpenChange={onOpenChange}
      title={t("diagnostics.title")}
      description={
        hello
          ? t("diagnostics.helloLine", {
            hv: hello.hv,
            kb: Math.round(hello.limits.frameBytes / 1024),
            mps: hello.limits.msgPerS,
            burst: hello.limits.burst,
          })
          : t("diagnostics.desc")
      }
      size="md"
      sheet={sheet}
      testId="s3e-diagnostics"
      closeOnBackdrop
      hints={[{ keys: "esc", label: t("kit.dialog.hint.close") }]}
      footerSecondary={
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 className="size-3.5" aria-hidden="true" />}
          onClick={() => { session.clearLog(); clearImeLog(); }}
          disabled={events.length === 0 && log.length === 0 && imeEntries().length === 0}
        >
          {t("diagnostics.clear")}
        </Button>
      }
      footerPrimary={
        <>
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            onClick={() => void session.refresh()}
          >
            {t("diagnostics.refresh")}
          </Button>
          <Button variant="secondary" size="sm" icon={<Download className="size-3.5" aria-hidden="true" />} onClick={downloadReport}>
            {t("diagnostics.download")}
          </Button>
          <Button variant="primary" size="sm" icon={<Copy className="size-3.5" aria-hidden="true" />} onClick={() => void copyReport()}>
            {t("diagnostics.copyReport")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Segmented<FeedTab> label={t("diagnostics.feed")} options={options} value={tab} onChange={setTab} testId="s3e-diagnostics-tabs" />

        <div className="max-h-[52vh] overflow-y-auto rounded-(--aui-radius) border border-(--aui-border) bg-(--hv-page)">
          {tab === "events" ? (
            events.length === 0 ? (
              <Empty message={t("diagnostics.emptyEvents")} />
            ) : (
              <div className="divide-y divide-(--aui-border) text-xs">
                {[...events].reverse().map((ev) => (
                  <div key={ev.id} className="flex items-center gap-2 px-3 py-2 font-(--aui-font-mono)">
                    <span className="shrink-0 text-(--aui-muted)">{new Date(ev.at).toISOString().slice(11, 19)}</span>
                    <Badge tone={ev.backend === "hc" ? "info" : "neutral"}>{ev.backend}</Badge>
                    <span className="font-medium text-(--aui-ink)">{ev.type}</span>
                    {ev.target && <code className="truncate text-(--aui-primary)">{ev.target}</code>}
                    {ev.summary && <span className="ml-auto truncate text-(--aui-muted)">{ev.summary}</span>}
                  </div>
                ))}
              </div>
            )
          ) : tab === "log" ? (
            log.length === 0 ? (
              <Empty message={t("diagnostics.emptyLog")} />
            ) : (
              <pre className="m-0 p-3 font-(--aui-font-mono) text-xs leading-relaxed whitespace-pre-wrap text-(--aui-ink)">
                {[...log].reverse().join("\n")}
              </pre>
            )
          ) : (
            <KeyboardFeed />
          )}
        </div>
      </div>
    </DialogSurface>
  );
}
