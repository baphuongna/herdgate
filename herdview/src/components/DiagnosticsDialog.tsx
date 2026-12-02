import { useState } from "react";
import { Activity, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { EmptyState } from "@confluence/components/empty-state/index";
import "@confluence/components/empty-state/index.css";
import { ScrollArea } from "@confluence/components/scroll-area/index";
import "@confluence/components/scroll-area/index.css";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";
import { session, useSession } from "@/lib/client/session";

type FeedTab = "events" | "log";

export function DiagnosticsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { events, log, hello } = useSession();
  const [tab, setTab] = useState<FeedTab>("events");

  const options: SegmentOption<FeedTab>[] = [
    { value: "events", label: "Live Events", count: events.length },
    { value: "log", label: "Adapter Log", count: log.length },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Protocol & Event Diagnostics"
      description={
        hello
          ? `hv v${hello.hv} · frame ≤ ${Math.round(hello.limits.frameBytes / 1024)} KB · ${hello.limits.msgPerS} msg/s (burst ${hello.limits.burst})`
          : "Live hv frame telemetry, backend notifications, and session errors."
      }
      width={680}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 className="size-3.5" aria-hidden="true" />}
            onClick={() => session.clearLog()}
            disabled={events.length === 0 && log.length === 0}
          >
            Clear feed
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={() => void session.refresh()}
            >
              Refresh snapshot
            </Button>
            <Button variant="primary" size="sm" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <SegmentedControl
          aria-label="Diagnostics feed"
          size="sm"
          variant="tray"
          options={options}
          value={tab}
          onChange={setTab}
        />

        <ScrollArea maxHeight="52vh" className="rounded-(--aui-radius) border border-(--aui-border) bg-(--hv-page)">
          {tab === "events" ? (
            events.length === 0 ? (
              <EmptyState
                icon={<Activity className="size-5" aria-hidden="true" />}
                title="No events recorded yet"
                text="Backend lifecycle events from herdr-core and the Herdr TUI server appear here in real time."
              />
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
          ) : log.length === 0 ? (
            <EmptyState
              icon={<Activity className="size-5" aria-hidden="true" />}
              title="No adapter or RPC errors"
              text="Errors from failed RPCs, unexpected attach closures, or protocol mismatches are logged here."
            />
          ) : (
            <pre className="m-0 p-3 font-(--aui-font-mono) text-xs leading-relaxed whitespace-pre-wrap text-(--aui-ink)">
              {[...log].reverse().join("\n")}
            </pre>
          )}
        </ScrollArea>
      </div>
    </Dialog>
  );
}
