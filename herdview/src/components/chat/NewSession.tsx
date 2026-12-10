/*
 * F26, the part with a source: the "new session" wizard.
 *
 * Three fields, and the schema settles two of them:
 *  - **agent**: `server.agent_manifests` (Herdr, already read for F27) names the definitions this Herdr
 *    knows; herdr-core has no manifest, so an hc-only host is offered the conventions in `s7-agents.ts`,
 *    labelled as conventions. The agent's own command starts the session.
 *  - **folder**: `terminal.run.cwd` on herdr-core ("Working directory (default: where hc runs…)") and the
 *    pane's own `cwd` as the default; `tab.create {cwd}` is Herdr's only folder-bearing creation.
 *  - **model**: **there is no field**. `terminal.run` takes `argv`/`line`, Herdr's `agent.start` takes
 *    `args: string[]`. A model therefore goes on the command line in the agent's own convention, and the
 *    wizard prints the exact command line the person is about to run — before any RPC.
 *
 * Nothing runs on `scope=read`: the wizard shows the command and refuses, which is the only honest thing a
 * viewer can do with a form that would start a program. Herdr's `agent.start` also needs a pane to start
 * into (it is "start this agent in that pane", not "make a pane"), so a TUI target is offered only when a
 * pane is already selected, and the panel says which of the two ways it will use.
 */
import { useMemo, useState } from "react";
import { Play, TerminalSquare } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Button } from "@tavrix/components/button/index";
import { Dialog } from "@tavrix/components/dialog/index";
import { TextField } from "@tavrix/components/text-field/index";
import { useHost, useSession } from "@/lib/client/hosts.ts";
import {
  agentChoices,
  commandLine,
  hcRunParams,
  launchArgv,
  launchRefusal,
  launchTargets,
  modelIsArgv,
  tuiAgentStartParams,
  type LaunchTarget,
} from "@/lib/client/s7-agents.ts";
import { errorText } from "@/components/terminal/shared";
import { useT } from "@/lib/i18n";
import "@/styles/s7b.css";

const TARGET_LABEL: Record<LaunchTarget, string> = {
  hc: "herdr-core terminal (terminal.run)",
  tui: "Herdr pane (agent.start)",
};
const selectClass = "mt-1 block min-h-10 w-full rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus)";

export interface NewSessionProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Called after a session started, so the workbench can follow it. */
  onCreated?(): void;
}

export function NewSessionDialog({ open, onOpenChange, onCreated }: NewSessionProps) {
  const session = useHost();
  const state = useSession();
  const { t } = useT();
  const { hello, status, terminals, metaByKey, selected, agentManifests } = state;
  const relational = terminals.find((terminal) => terminal.key === selected) ?? null;
  const paneCwd = (relational ? metaByKey[relational.key]?.foregroundCwd ?? relational.cwd : undefined) ?? "";
  const hcOnline = hello?.backends.some((backend) => backend.backend === "hc" && backend.online) ?? false;
  const tuiOnline = hello?.backends.some((backend) => backend.backend === "tui" && backend.online) ?? false;
  const targets = launchTargets({ hcOnline, tuiOnline, hasPane: relational !== null && relational.backend === "tui" });
  const [target, setTarget] = useState<LaunchTarget | null>(null);
  const [kind, setKind] = useState("");
  const [model, setModel] = useState("");
  const [extra, setExtra] = useState("");
  const [cwd, setCwd] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // The agent list is whatever S7a's manifest read already knows; a host with no Herdr TUI gets the
  // conventions, and the panel says which of the two it is looking at.
  const choices = useMemo(() => agentChoices(agentManifests.rows), [agentManifests.rows]);
  const chosenTarget = target && targets.includes(target) ? target : targets[0] ?? null;
  const choice = kind || choices[0]?.kind || "";
  const chosen = choices.find((row) => row.kind === choice) ?? null;
  const launch = { kind: choice, command: chosen?.command, model, extra, cwd: cwd ?? paneCwd, name };
  const argv = launchArgv(launch);
  const refusal = launchRefusal({ targets, scope: hello?.scope ?? null, canAct: session.canAct, argv });

  const close = (next: boolean): void => {
    if (busy) return;
    onOpenChange(next);
    if (!next) {
      setError(null);
      setDone(null);
    }
  };

  const start = async (): Promise<void> => {
    if (refusal || busy || !chosenTarget) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (chosenTarget === "hc") {
        // One `terminal.run` with the argv that was shown: `createHcTerminal` builds a shell `line`, and a
        // line is not what this wizard displayed, so it is not what it runs.
        const result = await session.rpc("hc", "terminal.run", hcRunParams(launch));
        await session.refresh();
        const address = (result as Record<string, unknown> | null)?.["address"];
        setDone(`Started on herdr-core: ${commandLine(argv)}${typeof address === "string" ? ` (${address})` : ""}`);
      } else if (relational) {
        const params = tuiAgentStartParams(launch, relational.id);
        await session.rpc("tui", "agent.start", params);
        await session.refresh();
        setDone(`Started in ${relational.key}: ${commandLine(argv)}`);
      }
      onCreated?.();
    } catch (thrown) {
      setError(`Could not start: ${errorText(thrown)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close} size="sm" title={t("session.new")} className="hv-workbench-dialog"
      aria-busy={busy || undefined} closeButton={!busy} closeOnBackdrop={!busy} closeLabel={t("common.close")}
      description={t("session.desc")}>
      <div className="flex flex-col gap-3 text-sm" data-testid="s7b-new-session">
        {targets.length > 1 && (
          <label className="font-medium">
            {t("session.startOn")}
            <select className={selectClass} value={chosenTarget ?? ""} disabled={busy}
              onChange={(event) => {
                const next = targets.find((item) => item === event.target.value);
                if (next) setTarget(next);
              }}>
              {targets.map((item) => <option key={item} value={item}>{TARGET_LABEL[item]}</option>)}
            </select>
          </label>
        )}
        {targets.length === 1 && chosenTarget && <p className="font-medium">{TARGET_LABEL[chosenTarget]}</p>}
        {targets.length === 0 && (
          <div className="hv-s7-first-step" role="status" data-testid="s7b-new-session-no-target">
            <p className="hv-s7-first-step__title">{t("session.noTargetTitle")}</p>
            <p className="hv-s7-first-step__body">{t("session.noTargetBody")}</p>
            <p className="hv-s7-note">
              <code>agent.start</code>
            </p>
          </div>
        )}

        <label className="font-medium">
          {t("session.agent")}
          <select className={selectClass} value={choice} disabled={busy || choices.length === 0}
            onChange={(event) => { setKind(event.target.value); setModel(""); }} data-testid="s7b-new-session-agent">
            {choices.length === 0 && <option value="">{t("session.noAgent")}</option>}
            {choices.map((row) => (
              <option key={`${row.source}:${row.kind}`} value={row.kind}>
                {row.kind}{row.version ? ` (${row.version})` : ""}{row.source === "convention" ? t("session.agentConvention") : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="m-0 text-[11px] text-(--aui-muted)" data-testid="s7b-new-session-agents-source">
          {chosen?.source === "manifest"
            ? "From Herdr's agent manifests (server.agent_manifests): this session knows these definitions. Installed on this machine is still not checkable."
            : "Herdr reported no manifests, so these are the agents' own command conventions; nothing on the host confirmed them."}
          {chosen?.warning ? ` — ${chosen.warning}` : ""}
        </p>

        <TextField label={t("session.folder")} optional placeholder={t("session.folderPlaceholder")} value={cwd ?? ""}
          disabled={busy || targets.length === 0} onChange={(event) => setCwd(event.target.value)} />
        <TextField label={t("session.model")} optional placeholder={t(modelIsArgv(choice) ? "session.modelExample" : "session.modelUnavailable")}
          value={model} disabled={busy || !modelIsArgv(choice)} onChange={(event) => setModel(event.target.value)} />
        <TextField label={t("session.extraArgs")} optional placeholder={t("session.extraArgsExample")} value={extra}
          disabled={busy || targets.length === 0} onChange={(event) => setExtra(event.target.value)} />
        {chosenTarget === "hc" && (
          <TextField label={t("session.name")} optional placeholder={t("session.nameHint")} value={name}
            disabled={busy} onChange={(event) => setName(event.target.value)} />
        )}

        <div className="hv-s7b-command" data-testid="s7b-new-session-command">
          <span className="hv-s7-row__label"><TerminalSquare className="mr-1 inline size-3" aria-hidden="true" />{t("session.willRun")}</span>
          <code>{argv.length > 0 ? commandLine(argv) : "—"}</code>
          {chosenTarget === "hc" && <span className="hv-s7-note">terminal.run {JSON.stringify({ argv, cwd: (cwd ?? paneCwd) || undefined })}</span>}
          {chosenTarget === "tui" && relational && <span className="hv-s7-note">agent.start {JSON.stringify(tuiAgentStartParams(launch, relational.id))}</span>}
        </div>
        <p className="hv-s7-fixed" data-testid="s7b-new-session-model-note">{t("session.modelNote")}</p>

        {refusal && <p role="status" className="text-xs text-(--aui-muted)" data-testid="s7b-new-session-refusal">{refusal}</p>}
        {done && <p role="status" className="text-xs text-(--aui-success)" data-testid="s7b-new-session-done">{done}</p>}
        {error && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
        {status !== "online" && <p className="text-xs text-(--aui-muted)">{t("session.offlineNote")}</p>}
        {terminalSummary(terminals.length, chosenTarget, relational?.key ?? null)}
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => close(false)}>{t("common.cancel")}</Button>
        <Button variant="primary" size="sm" loading={busy} disabled={busy || refusal !== null} icon={<Play className="size-3" />}
          onClick={() => void start()} data-testid="s7b-new-session-start">
          {busy ? t("session.starting") : t("session.start")}
        </Button>
      </div>
    </Dialog>
  );
}

/** A quiet line naming what the start will land in, so "which pane" is never a surprise. */
function terminalSummary(count: number, target: LaunchTarget | null, paneKey: string | null) {
  if (target === "tui") {
    return (
      <p className="m-0 text-[11px] text-(--aui-muted)" data-testid="s7b-new-session-target">
        <Badge size="sm" tone="info">agent.start</Badge>{" "}
        starts the agent in <code>{paneKey ?? "the selected pane"}</code>: Herdr has no "new pane with this agent",
        so a shell pane has to exist first (<code>tab.create</code> makes one).
      </p>
    );
  }
  return (
    <p className="m-0 text-[11px] text-(--aui-muted)" data-testid="s7b-new-session-target">
      <Badge size="sm" tone="info">terminal.run</Badge>{" "}
      starts a new herdr-core terminal (the host lists {count} pane{count === 1 ? "" : "s"} now).
    </p>
  );
}
