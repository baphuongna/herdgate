"use client";

/*
 * learn-10: one machine's page (04-spec §5, README decision L7). Identity, Connection, Alerts for this machine, Terminal
 * on this machine — in that order, each card of `SettingRow`s, the same components on a desk and on a phone (on a phone
 * this is the Settings layer: the chip row above, this header's back button here).
 *
 * Everything it says is read, not remembered: the machine is a node of the tree (`useMachineSources`, the source the
 * Explorer draws), so "last seen", "the backend" and "the mute" are the values those surfaces already show, and the mute
 * writes the id the tree's own row menu writes. The writes are `use-machine-actions.ts`'s four, each with its row hint:
 * no control here runs without its line, and no control stays enabled while its write runs.
 *
 * A row that cannot mean anything on this machine is absent rather than disabled: the local bridge has no pairing key to
 * verify or forget, and a paired device has no bridge to restart (its link goes through a Cloud Gate).
 */
import { Button } from "@tavrix/components/button";
import { Switch } from "@tavrix/components/switch";
import { useState } from "react";
import { ArrowLeft01Icon, Icon } from "@/screens/app-shell";
import { TESTID } from "../../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { MachineDialog, type MachineDialogRequest } from "@/components/machines/MachineDialog.tsx";
import { Group, SettingBlockRow, SettingRow } from "@/components/settings/settings-ui.tsx";
import { attention } from "@/lib/client/attention-store";
import type { MachineNode } from "@/lib/client/explorer-model";
import { useT } from "@/lib/i18n";
import { compactAge } from "@/components/shell/AgentMark";
import { useAttention } from "@/ui/attention/useAttention";
import { machineShortLabel, STATE_WORD } from "@/ui/explorer/labels";
import type { LiveSource } from "@/ui/explorer/useMachineSources";
import { useHcMachines } from "@/ui/machines/useHcMachines";
import { MachineAttempts } from "./machine-attempts.tsx";
import { pendingHint, type RowHintView } from "./hint-state.ts";
import { useMachineActions, type MachineActionId } from "./use-machine-actions.ts";
import { useMachineAttempts } from "./use-machine-attempts.ts";

/** The kind word a machine's card carries above it. */
const KIND_WORD = { herdr: "settings.machine.kind.herdr", fleet: "settings.machine.kind.fleet", saved: "settings.machine.kind.saved" } as const;

/** A settled or idle line: no status, no action. */
const plain = (text: string): RowHintView => ({ status: null, text, retry: false });

export interface MachinePageProps {
  readonly node: MachineNode;
  /** The live session of the host this machine belongs to; null when it is saved but not open. */
  readonly live: LiveSource | null;
  readonly onBack: () => void;
  /** Leave for another Settings section (quiet hours, terminal options). */
  readonly onSection: (section: "alerts" | "terminal") => void;
}

export function MachinePage({ node, live, onBack, onSection }: MachinePageProps) {
  const { t } = useT();
  const now = Date.now();
  const muted = useAttention();
  const store = attention();
  const attempts = useMachineAttempts(node.id, live?.host ?? null);
  const state = live?.state ?? null;
  const status = state?.status ?? null;
  const [restartAsked, setRestartAsked] = useState(false);
  const [forgetAsked, setForgetAsked] = useState(false);
  const [forgetAgain, setForgetAgain] = useState(false);

  const statusWord = status === "online" || status === "reconnecting" || status === "connecting" ? t(STATE_WORD[status === "online" ? "online" : "connecting"]) : t(STATE_WORD[node.state]);
  const actions = useMachineActions({ saved: node.saved, host: live?.host ?? null, liveWord: statusWord });
  const name = machineShortLabel(node, t);
  const isBridge = node.kind === "herdr" && node.transport === "local" && live !== null;
  const isPaired = node.saved !== null;
  const mutedHere = muted.mutedMachines.includes(node.id);
  const sawAge = node.state === "online" || status === "online" ? null : compactAge(node.lastSeenAt, now);
  const backends = node.versions.map((version) => [version.backend, version.detail].filter(Boolean).join(" ")).join(" · ");
  const pairedAge = node.saved?.pairedAt ?? null;
  /** This row's line: its own action's hint while that action runs (or settled on it), its standing hint otherwise. */
  const line = (id: MachineActionId, idle: string): RowHintView => (actions.id === id ? actions.hint : plain(idle));

  const reconnect = line("reconnect", t("settings.machine.reconnectWhy"));
  const restart = line("restart", t("settings.machine.restartWhy"));
  const verify = line("verify", pairedAge === null ? t("settings.machine.pairedAgeUnknown") : t("settings.machine.pairedAge", { age: compactAge(pairedAge, now) ?? "—" }));
  const forget = line("forget", t("settings.machine.forgetWhy"));

  return (
    <div data-testid={TESTID.settings.machinePage} data-machine-id={node.id} className="flex flex-col gap-5">
      <header className="flex items-center gap-2">
        {/* The arrow goes through the kit's `icon` slot: as a child the label's width morph squeezes it and the
            text stacks under it on the phone (44 px button, 28 × 30 content). */}
        <Button size="sm" variant="secondary" icon={<Icon icon={ArrowLeft01Icon} size={14} />} onClick={onBack}>
          {t("settings.back")}
        </Button>
        <h3 className="min-w-0 flex-1 truncate text-(length:--aui-text-13) font-semibold text-(--aui-ink)">{t("settings.machinePage", { name })}</h3>
      </header>

      <Group title={t("settings.machine.identity")} hint={t(KIND_WORD[node.kind])}>
        <SettingRow label={t("settings.machine.name")} hint={node.name || node.address || undefined} settingId="machine.name">
          {node.kind === "fleet" && live ? <RenameButton node={node} live={live} /> : null}
        </SettingRow>
        <SettingRow label={t("settings.machine.lastSeen")} hint={sawAge === null ? t(STATE_WORD[node.state]) : t("shell.offlineAgo", { age: sawAge })} settingId="machine.lastSeen" />
        <SettingRow label={t("settings.machine.host")} hint={node.address ?? t("settings.machine.hostNone")} settingId="machine.host" />
      </Group>

      <div data-testid={TESTID.settings.machineConnection}>
        <Group title={t("settings.machine.connection")} hint={t("settings.machine.connectionWhy")}>
          <SettingRow
            label={t("settings.machine.backend")}
            hint={status === "connecting" && state?.snapshotAt === null ? pendingHint(t("settings.machine.backendPending")).text : backends || t("settings.machine.backendNone")}
            hintStatus={status === "connecting" && state?.snapshotAt === null ? "pending" : undefined}
            settingId="machine.backend"
          />
          <SettingRow
            label={t("settings.machine.reconnect")}
            hint={reconnect.text}
            hintStatus={reconnect.status ?? undefined}
            onHintRetry={actions.id === "reconnect" && reconnect.retry ? actions.retry : undefined}
            settingId="machine.reconnect"
          >
            <Button size="sm" variant="secondary" disabled={actions.busy || live === null} onClick={() => actions.start("reconnect")}>
              {t("settings.machine.reconnect")}
            </Button>
          </SettingRow>
          {isBridge ? (
            <SettingRow
              label={t("settings.machine.restart")}
              hint={restart.text}
              hintStatus={restart.status ?? undefined}
              onHintRetry={actions.id === "restart" && restart.retry ? actions.retry : undefined}
              settingId="machine.restart"
            >
              <Button size="sm" variant="secondary" disabled={actions.busy} onClick={() => setRestartAsked(true)}>
                {t("settings.machine.restart")}
              </Button>
            </SettingRow>
          ) : null}
          {isPaired ? (
            <SettingRow
              label={t("settings.machine.verify")}
              hint={verify.text}
              hintStatus={verify.status ?? undefined}
              onHintRetry={actions.id === "verify" && verify.retry ? actions.retry : undefined}
              settingId="machine.verify"
            >
              <Button size="sm" variant="secondary" disabled={actions.busy} onClick={() => actions.start("verify")}>
                {t("settings.machine.verify")}
              </Button>
            </SettingRow>
          ) : null}
          <SettingBlockRow settingId="machine.attempts">
            <p className="text-(length:--aui-text-13) font-medium text-(--aui-ink)">{t("settings.machine.attempts")}</p>
            <MachineAttempts attempts={attempts} now={now} />
          </SettingBlockRow>
          {isPaired ? (
            <SettingRow
              label={t("settings.machine.forget")}
              hint={forget.text}
              hintStatus={forget.status ?? undefined}
              onHintRetry={actions.id === "forget" && forget.retry ? actions.retry : undefined}
              settingId="machine.forget"
            >
              <Button size="sm" variant="secondary" disabled={actions.busy} onClick={() => setForgetAsked(true)}>
                {t("settings.machine.forget")}
              </Button>
            </SettingRow>
          ) : null}
        </Group>
      </div>

      <Group title={t("settings.machine.alerts")} hint={t("settings.machine.alertsWhy")}>
        <SettingRow label={t("settings.machine.muteAlerts")} settingId="machine.muteAlerts">
          <Switch
            label={t("settings.machine.muteAlerts")}
            checked={mutedHere}
            data-testid={TESTID.settings.machineMuteAlerts}
            onChange={(event) => store.toggleMachine(node.id, event.currentTarget.checked)}
          />
        </SettingRow>
        <SettingRow label={t("settings.machine.quiet")} hint={t("settings.machine.quietWhy")}>
          <Button size="sm" variant="ghost" onClick={() => onSection("alerts")}>
            {t("settings.machine.openAlerts")}
          </Button>
        </SettingRow>
      </Group>

      <Group title={t("settings.machine.terminal")}>
        <SettingRow label={t("settings.machine.terminalSame")} hint={t("settings.machine.terminalWhy")} settingId="machine.terminal">
          <Button size="sm" variant="ghost" onClick={() => onSection("terminal")}>
            {t("settings.machine.openTerminal")}
          </Button>
        </SettingRow>
      </Group>

      <ConfirmGate
        open={restartAsked}
        onOpenChange={setRestartAsked}
        title={t("settings.machine.restart")}
        description={t("settings.machine.restartGate")}
        confirmLabel={t("settings.machine.restart")}
        onConfirm={() => { setRestartAsked(false); actions.start("restart"); }}
      />
      <ConfirmGate
        open={forgetAsked}
        onOpenChange={setForgetAsked}
        title={t("settings.machine.forget")}
        description={t("settings.machine.forgetGate")}
        confirmLabel={t("settings.machine.forgetContinue")}
        onConfirm={() => { setForgetAsked(false); setForgetAgain(true); }}
      />
      <ConfirmGate
        open={forgetAgain}
        onOpenChange={setForgetAgain}
        title={t("settings.machine.forgetAgain")}
        description={t("settings.machine.forgetGate2")}
        confirmLabel={t("settings.machine.forget")}
        danger
        onConfirm={() => { setForgetAgain(false); actions.start("forget"); }}
      />
    </div>
  );
}

/**
 * "Rename" on a herdr-core machine: the ticket-12 machine dialog's rename command, not a copy of it (its own model, its own
 * refusal). Its rows come from `machine.list` on the host that owns the machine, read when this page draws.
 */
function RenameButton({ node, live }: { node: MachineNode; live: LiveSource }) {
  const { t } = useT();
  const hc = useHcMachines(live.host, live.state);
  const [request, setRequest] = useState<MachineDialogRequest | null>(null);
  const machine = hc.machines.find((item) => item.name === node.fleetName || item.id === node.fleetName) ?? null;
  if (!machine) return null;
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setRequest({ mode: "rename", machine })}>
        {t("settings.machine.rename")}
      </Button>
      {request ? <MachineDialog host={live.host} request={request} onClose={() => setRequest(null)} onDone={() => { setRequest(null); hc.reload(); }} /> : null}
    </>
  );
}
