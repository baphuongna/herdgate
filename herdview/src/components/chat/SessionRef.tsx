/*
 * F06, the part with a source: the agent session a pane reports.
 *
 * `AgentInfo.agent_session{source, agent, kind, value}` (Herdr 0.9.5, protocol 22; `kind` is `id` or
 * `path`) is a pointer to the agent's own session, and `agent.get {target}` (read) is the method that
 * answers it for one pane. What it is *not* is the session's text: the socket API has no
 * `agent.session.read`, and `agent.read` answers `ReadSource = visible|recent|recent_unwrapped|detection`
 * — the pane's screen. Reading a transcript out of a screen, or a `turn[]` out of a turn counter, is
 * exactly what U06 forbids, so this panel shows the pointer and offers the pane's terminal instead of
 * inventing a transcript view.
 *
 * herdr-core has no `agent_session` field at all (`hc terminal.get`: `argv`, `cwd`, `foreground`, `state`,
 * … and no agent session), so an hc pane says that rather than showing an empty table.
 *
 * The read happens when the person opens the panel — a gesture — and never in the background: a page that
 * does not look at a session sends no `agent.get`.
 */
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Button } from "@tavrix/components/button/index";
import { Dialog } from "@tavrix/components/dialog/index";
import { useEffect, useState } from "react";
import { agentSessionOf, NO_TRANSCRIPT, NO_TRANSCRIPT_EN, type AgentSessionRef } from "@/lib/client/s7-agents.ts";
import { useHost, useSession } from "@/lib/client/hosts.ts";
import type { Terminal, TerminalMeta } from "@/lib/model.ts";
import { errorText } from "@/components/terminal/shared";
import "@/styles/s7b.css";

/** `agent.get`'s answer (`{type: "agent_info", agent: AgentInfo}`) → the pointer it carries, or null. */
export function sessionRefFromAgentGet(result: unknown): AgentSessionRef | null {
  if (typeof result !== "object" || result === null) return null;
  const record = result as Record<string, unknown>;
  const agent = typeof record["agent"] === "object" && record["agent"] !== null ? record["agent"] : record;
  return agentSessionOf(agent);
}

export interface SessionRefProps {
  terminal: Terminal;
  meta?: TerminalMeta;
  /** Open the pane's terminal — the honest fallback when there is no transcript to show. */
  onOpenTerminal?(): void;
}

/** What the panel may say, from the read it made and the metadata S7a already mapped. */
export interface SessionRefState {
  ref: AgentSessionRef | null;
  error: string | null;
  reading: boolean;
  /** `hc`: no field at all; `tui`: a read was made; `tui-offline`: nothing to ask. */
  source: "hc" | "tui" | "tui-offline";
}

export function SessionRef({ terminal, meta, onOpenTerminal }: SessionRefProps) {
  const session = useHost();
  const { hello, status } = useSession();
  const [state, setState] = useState<SessionRefState>({ ref: null, error: null, reading: false, source: terminal.backend === "hc" ? "hc" : "tui" });
  const tuiOnline = hello?.backends.some((backend) => backend.backend === "tui" && backend.online) ?? false;

  useEffect(() => {
    if (terminal.backend !== "tui" || status !== "online" || !tuiOnline) {
      setState({ ref: null, error: null, reading: false, source: terminal.backend === "hc" ? "hc" : "tui-offline" });
      return;
    }
    let live = true;
    setState((previous) => ({ ...previous, reading: true, error: null, source: "tui" }));
    session.rpc("tui", "agent.get", { target: terminal.id })
      .then((result) => { if (live) setState({ ref: sessionRefFromAgentGet(result), error: null, reading: false, source: "tui" }); })
      .catch((thrown) => { if (live) setState({ ref: null, error: errorText(thrown), reading: false, source: "tui" }); });
    return () => { live = false; };
  }, [terminal.backend, terminal.id, status, tuiOnline]);

  const ref = state.ref;
  return (
    <div className="hv-s7-panel" data-testid="s7b-session-ref" data-source={state.source}>
      <div className="hv-s7-row">
        <span className="hv-s7-row__label">agent_session</span>
        {state.reading ? <Badge size="sm" tone="neutral">reading…</Badge>
          : ref ? <Badge size="sm" tone="success">{ref.agent}</Badge>
            : <Badge size="sm" tone="neutral">none reported</Badge>}
        <code className="hv-s7b-mono ml-auto" title={terminal.key}>{terminal.backend}:{terminal.id}</code>
      </div>

      {state.source === "hc" ? (
        <p className="hv-s7-note" data-testid="s7b-session-ref-empty">
          herdr-core has no <code>agent_session</code> field (<code>hc terminal.get</code> reports <code>argv</code>,
          <code> cwd</code>, <code>foreground</code>, <code>state</code> — and no agent session), so an hc pane
          has no pointer to show. Herdr only sets one when its own detection recognised an agent in the pane.
        </p>
      ) : state.source === "tui-offline" ? (
        <p className="hv-s7-note" data-testid="s7b-session-ref-empty">
          Herdr TUI is not connected, and <code>agent.get</code> is its method: nothing was asked.
        </p>
      ) : ref ? (
        <dl className="hv-s7b-kv" data-testid="s7b-session-ref-value">
          <dt>kind</dt><dd><code>{ref.kind}</code></dd>
          <dt>value</dt><dd><code data-testid="s7b-session-ref-path">{ref.value}</code></dd>
          <dt>source</dt><dd><code>{ref.source}</code></dd>
        </dl>
      ) : (
        <p className="hv-s7-note" data-testid="s7b-session-ref-empty">
          {state.error
            ? <>The read failed: {state.error}</>
            : <>Herdr answered <code>agent.get</code> and the agent reports no <code>agent_session</code>{meta?.agentName ? ` (agent ${meta.agentName})` : ""}.</>}
        </p>
      )}

      <p className="hv-s7-fixed" data-testid="s7b-session-no-transcript">
        <strong>{NO_TRANSCRIPT}.</strong>
        <br />
        <span lang="en">{NO_TRANSCRIPT_EN}</span>
      </p>

      <div className="hv-s7-row">
        <Button size="sm" variant="secondary" disabled={!onOpenTerminal} onClick={() => onOpenTerminal?.()}>
          Mở terminal
        </Button>
        <span className="hv-s7-note">
          {onOpenTerminal
            ? "The pane's own terminal is what is available: it is a screen, not a transcript."
            : "The dock already sits beside this pane's terminal, so there is no second one to open here."}
        </span>
      </div>
    </div>
  );
}

/** The dock's entry point: a button whose label carries the pointer's kind, and the panel behind it. */
export function SessionRefButton({ terminal, meta, onOpenTerminal }: SessionRefProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-haspopup="dialog"
        aria-label="Agent session"
        onClick={() => setOpen(true)}
        icon={<ArrowUpRight className="size-3" aria-hidden="true" />}
      >
        Session
      </Button>
      <Dialog open={open} onOpenChange={setOpen} size="md" title="Agent session"
        description="The session the pane's agent reports, and why there is no transcript here.">
        <SessionRef terminal={terminal} meta={meta} onOpenTerminal={onOpenTerminal} />
      </Dialog>
    </>
  );
}
