import { ArrowUpRight, Bot, Terminal as TerminalIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { useSession } from "@/lib/client/session";
import type { buildRoster } from "@/lib/client/roster";

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  blocked: { label: "Waiting", tone: "warning" },
  working: { label: "Working", tone: "info" },
  idle: { label: "Idle", tone: "neutral" },
  done: { label: "Done", tone: "success" },
};

function PaneRow({ terminal, meta, onOpen, rechecking = false }: { terminal: Terminal; meta?: TerminalMeta; onOpen?: () => void; rechecking?: boolean }) {
  const title = displayTitle(terminal, meta);
  const state = onOpen || rechecking ? STATUS[terminal.status?.state ?? ""] : undefined;
  const waiting = state?.label === "Waiting";
  const agent = meta?.agentName ?? terminal.status?.app;
  return (
    <li className={`flex items-start gap-2.5 rounded-(--aui-radius) border p-2.5 sm:p-3 ${waiting ? "border-(--aui-warning)/35 bg-(--aui-warning-soft)" : "border-(--aui-border) bg-(--hv-rail)"}`}>
      {state || agent ? <Bot size={16} className="mt-0.5 shrink-0 text-(--aui-primary)" aria-hidden="true" /> : <TerminalIcon size={16} className="mt-0.5 shrink-0 text-(--aui-muted)" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="wrap-anywhere text-sm font-semibold">{title}</h3>
          {state && <Badge size="sm" tone={state.tone}>{state.label}</Badge>}
          {rechecking && <Badge size="sm">Re-checking</Badge>}
        </div>
        <p className="mt-0.5 wrap-anywhere text-xs text-(--aui-muted)">
          {[meta?.workspaceLabel ?? terminal.workspaceId ?? terminal.machine, agent, terminal.backend, terminal.id].filter(Boolean).join(" · ")}
        </p>
        {onOpen && (terminal.status?.msg || waiting) && (
          <p className="mt-1.5 wrap-anywhere text-xs text-(--aui-ink)">{terminal.status?.msg || "The backend reports this pane is waiting. Open it to inspect the request."}</p>
        )}
      </div>
      {onOpen && <Button variant={waiting ? "primary" : "secondary"} size="sm" className="min-h-10 shrink-0" icon={<ArrowUpRight size={14} aria-hidden="true" />} aria-label={`Open pane: ${title}`} onClick={onOpen}>
        Open pane
      </Button>}
    </li>
  );
}

export function AgentsView({ roster, onOpenTerminal }: { roster: ReturnType<typeof buildRoster>; onOpenTerminal: (key: string) => void }) {
  const { terminals, metaByKey, status, inventory } = useSession();
  const { groups, waitingKeys, openableKeys, recheckingKeys } = roster;
  const current = terminals.filter((terminal) => openableKeys.has(terminal.key));
  const rechecking = Object.values(inventory).includes("revalidating");
  const incomplete = Object.values(inventory).some((value) => value !== "current" && value !== "unavailable" && value !== "revalidating") ||
    groups.some((group) => group.reachability === "Offline");
  const rows = (panes: Terminal[], canOpen = true) => panes.map((terminal) => (
    <PaneRow key={terminal.key} terminal={terminal} meta={metaByKey[terminal.key]} onOpen={canOpen ? () => onOpenTerminal(terminal.key) : undefined} rechecking={recheckingKeys.has(terminal.key)} />
  ));
  const summary = status !== "online" ? "Connect to check which panes are waiting."
    : incomplete ? "Some sources are not current. Only confirmed waiting panes are shown here."
    : !Object.values(inventory).includes("current") ? "No inventory is available from this connection."
    : rechecking && recheckingKeys.size > 0 ? "Re-checking the host's latest snapshot; these panes were waiting a moment ago."
    : rechecking && waitingKeys.size > 0 ? "Re-checking one source; the waiting panes below are confirmed by the other."
    : rechecking ? "Re-checking the host's latest snapshot."
    : waitingKeys.size === 0 ? "No waiting panes in the latest snapshot."
    : "Check the pane’s output before replying. Use pane text or keys, not a new agent prompt.";

  return (
    <section className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-label="Agents">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-3 sm:p-5">
        <section aria-labelledby="hv-needs-you">
          <div className="flex items-center gap-2">
            <h1 id="hv-needs-you" className="text-lg font-semibold">Needs you</h1>
            {!!waitingKeys.size && <Badge tone="warning">{waitingKeys.size}</Badge>}
          </div>
          <p role="status" className="mt-1 mb-3 text-sm text-(--aui-muted)">{summary}</p>
          {groups.map((group) => {
            const waiting = group.terminals.filter((terminal) => waitingKeys.has(terminal.key));
            return waiting.length > 0 && (
              <div key={group.key} className="mb-3" role="group" aria-label={`${group.label} · ${group.source}`}>
                <h2 className="mb-1 wrap-anywhere text-sm font-medium">{group.label} <span className="text-xs text-(--aui-muted)">· {group.source}</span></h2>
                <ul className="space-y-2">{rows(waiting)}</ul>
              </div>
            );
          })}
          {groups.map((group) => {
            const pending = group.terminals.filter((terminal) => recheckingKeys.has(terminal.key));
            return pending.length > 0 && (
              <div key={`${group.key}:rechecking`} className="mb-3" role="group" aria-label={`Re-checking · ${group.label}`}>
                <h2 className="mb-1 wrap-anywhere text-sm font-medium">{group.label} <span className="text-xs text-(--aui-muted)">· {group.source} · re-checking</span></h2>
                <ul className="space-y-2">{rows(pending, false)}</ul>
              </div>
            );
          })}
        </section>
        <section aria-labelledby="hv-machines">
          <h2 id="hv-machines" className="text-base font-semibold">Machines</h2>
          <p className="mt-1 mb-3 text-sm text-(--aui-muted)">Read-only inventory from the connected host, not a network scan.</p>
          {groups.length > 0 ? <ul className="grid gap-2 sm:grid-cols-2">{groups.map((group) => {
            const freshness = inventory[group.backend];
            // While re-checking, every row is simply the last reported one; nothing is "unavailable" yet.
            const cached = freshness === "revalidating" ? [] : group.terminals.filter((terminal) => !openableKeys.has(terminal.key));
            return (
              <li key={group.key} className="min-w-0 rounded-(--aui-radius) border border-(--aui-border) bg-(--hv-rail) p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="wrap-anywhere text-sm font-semibold">{group.label}</h3>
                  <Badge size="sm" tone={group.reachability === "Online" ? "success" : "neutral"}>{group.reachability}</Badge>
                  {freshness === "stale" && <Badge size="sm" tone="warning">Not current</Badge>}
                  {freshness === "pending" && <Badge size="sm">Syncing</Badge>}
                  {freshness === "revalidating" && <Badge size="sm">Re-checking</Badge>}
                </div>
                <p className="mt-1 wrap-anywhere text-xs text-(--aui-muted)">{group.source} · {group.terminals.length} {freshness === "current" ? "reported" : freshness === "revalidating" ? "last reported" : "cached"} panes</p>
                {cached.length > 0 && <details className="mt-2 text-sm"><summary className="cursor-pointer">Unavailable panes · {cached.length}</summary><ul className="mt-2 space-y-2">{rows(cached, false)}</ul></details>}
              </li>
            );
          })}</ul> : <p className="text-sm text-(--aui-muted)">No machine or session inventory yet.</p>}
        </section>
        {([
          ["Working", current.filter((p) => p.status?.state === "working")],
          ["Idle or done", current.filter((p) => p.status?.state === "idle" || p.status?.state === "done")],
          ["Shells and panes without a reported status", current.filter((p) => !p.status || p.status.state === "unknown")],
        ] as const).map(([label, panes]) => panes.length > 0 && (
          <section key={label} aria-label={label}>
            <h2 className="mb-2 text-sm font-semibold text-(--aui-muted)">{label} · {panes.length}</h2>
            <ul className="space-y-2">{rows(panes)}</ul>
          </section>
        ))}
      </div>
    </section>
  );
}
