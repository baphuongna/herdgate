"use client";

/*
 * Settings → Agents (ticket 08 C): which agent kinds herdgate agents may launch on each host — pi, claude, codex,
 * opencode, agy — read from and written to that host's approved teams.json by the plugin's own code (team.settings,
 * team.act kinds). A kind without a herdgate driver shows so and cannot be switched on; whether its CLI is found on
 * the host is shown beside it. A switch is the owner's click, which the plugin records as a confirmed `config set`;
 * a device that cannot act, or a server that is not the owner's, sees the state and no switch.
 */
import { Switch } from "@tavrix/components/switch";
import { useCallback, useEffect, useState } from "react";
import { hostLabelOf, useHosts, type HostSession } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { readTeamActResult, readTeamSettings, type AgentKind, type TeamSettings } from "@/lib/protocol/teams";
import { Group, SettingBlockRow, SettingRow } from "./settings-ui.tsx";

const NONE = new Set(["teams_unavailable", "subagents_unavailable", "backend_unavailable", "unknown_method", "no_socket", "socket", "operator_method_denied", "scope"]);

function HostAgents({ host }: { host: HostSession }) {
  const { t } = useT();
  const [settings, setSettings] = useState<TeamSettings | null>(null);
  const [state, setState] = useState<"loading" | "none" | "ready">("loading");
  const [busy, setBusy] = useState<AgentKind | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const read = useCallback(async () => {
    try {
      setSettings(readTeamSettings(await host.rpc("tui", "team.settings", {})));
      setState("ready");
    } catch (error) {
      const code = String((error as { code?: unknown } | null)?.code ?? "");
      setState(NONE.has(code) ? "none" : "ready");
      if (!NONE.has(code)) setMessage(error instanceof Error ? error.message : String(error));
    }
  }, [host]);
  useEffect(() => { void read(); }, [read]);
  if (state === "loading") return <SettingBlockRow><span className="text-(length:--aui-text-12) text-(--aui-text)">{t("agents.kinds.loading")}</span></SettingBlockRow>;
  if (state === "none" || !settings) return <SettingBlockRow><span className="text-(length:--aui-text-12) text-(--aui-text)">{t("agents.kinds.none")}</span></SettingBlockRow>;
  if (!settings.owner) return <SettingBlockRow><span className="text-(length:--aui-text-12) text-(--aui-text)">{t("agents.kinds.notOwner")}</span></SettingBlockRow>;
  const enabled = settings.kinds.filter((k) => k.enabled).map((k) => k.kind);
  const toggle = async (kind: AgentKind, on: boolean): Promise<void> => {
    setBusy(kind);
    setMessage(null);
    try {
      const next = on ? [...enabled, kind] : enabled.filter((k) => k !== kind);
      const result = readTeamActResult(await host.rpc("tui", "team.act", { action: "kinds", kinds: next }));
      if (!result.ok) setMessage(result.output);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
      await read();
    }
  };
  return (
    <>
      {settings.kinds.map((k) => (
        <SettingRow
          key={k.kind}
          label={k.kind}
          settingId={`agents.kinds.${k.kind}`}
          hint={[k.driver ? t("agents.kinds.driver") : t("agents.kinds.noDriver"), k.installed ? t("agents.kinds.installed") : t("agents.kinds.notInstalled")].join(" · ")}
        >
          <Switch
            aria-label={k.kind}
            checked={k.enabled}
            disabled={!k.driver || !host.canAct || busy !== null}
            data-testid={`agents-kind-${k.kind}`}
            onChange={(event) => void toggle(k.kind, event.currentTarget.checked)}
          />
        </SettingRow>
      ))}
      {settings.models.allowed.length || settings.models.maxThinking ? (
        <SettingBlockRow settingId="agents.models">
          <span className="text-(length:--aui-text-12) text-(--aui-text)">
            {t("agents.models.allowed")}: {settings.models.allowed.length ? settings.models.allowed.join(", ") : t("agents.models.any")} · {t("agents.models.maxThinking")}: {settings.models.maxThinking ?? "max"}
          </span>
        </SettingBlockRow>
      ) : null}
      {message ? <SettingBlockRow><span role="alert" className="text-(length:--aui-text-12) text-(--aui-danger)">{message}</span></SettingBlockRow> : null}
    </>
  );
}

export function AgentsSection() {
  const { t } = useT();
  const fleet = useHosts();
  const hosts = fleet.hosts.filter((host) => host.getState().status === "online");
  if (!hosts.length) return <Group title={t("agents.kinds.title")} settingId="agents.kinds"><SettingBlockRow><span className="text-(length:--aui-text-12) text-(--aui-text)">{t("agents.kinds.offline")}</span></SettingBlockRow></Group>;
  return (
    <>
      {hosts.map((host) => (
        <Group key={host.id} title={`${t("agents.kinds.title")} · ${hostLabelOf(host)}`} hint={t("agents.kinds.hint")} settingId="agents.kinds">
          <HostAgents host={host} />
        </Group>
      ))}
    </>
  );
}
