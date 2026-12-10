/*
 * Settings → Machines & connection (§13.5): the hosts this browser knows (the active connection and
 * every saved device, from `machines.ts`/`cloudHosts.ts`, the same rows the Machines view draws),
 * the default machine, auto-reconnect, forgetting a saved device and clearing the host cache.
 */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog, Empty, Row, RowAction, Select, SettingRow, SettingsSection, Switch, toast, type RowState } from "@/components/kit";
import { credentialStorage } from "@/lib/client/credential-sync";
import { savedDevice } from "@/lib/client/cloudHosts";
import { HOST_CACHE_KEY, type HostHealth, type HostRow } from "@/lib/client/machines";
import { clearPref, getPref } from "@/lib/client/prefs";
import { forgetDevice } from "@/lib/client/fleet-boot";
import { useMachineSources } from "@/components/explorer/useMachineSources";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { useT } from "@/lib/i18n";
import { errorText, usePrefState, useSaved } from "./shared";

const HEALTH_STATE: Record<HostHealth, RowState> = { online: "running", checking: "idle", offline: "off", unknown: "idle" };

/** A paired device this browser can forget: its row, and where its saved record lives. */
interface Forgettable { key: string; label: string; gate: string; deviceId: string }

export function MachinesSection() {
  const { t } = useT();
  const saved = useSaved();
  const [forgetting, setForgetting] = useState<Forgettable | null>(null);
  const [clearing, setClearing] = useState(false);
  // UI-only (core later): the connection layer does not pick a default host or reconnect on its own yet.
  const [defaultMachine, setDefaultMachine] = usePrefState<string>(SETTINGS_KEYS.defaultMachine, "");
  const [autoReconnect, setAutoReconnect] = usePrefState<boolean>(SETTINGS_KEYS.autoReconnect, true);

  // Đợt 5: the same rows the Machines view draws — every host of the fleet (the local one included)
  // and every saved device not open right now; re-read on any pref write or storage event.
  const { rows, cached, active } = useMachineSources();
  const forgettableOf = (row: HostRow): Forgettable | null => {
    if (row.kind === "saved" && row.saved) return { key: row.key, label: row.label, gate: row.saved.gate, deviceId: row.saved.deviceId };
    if (row.kind === "active" && row.active?.kind === "cloud" && row.active.gate && row.active.identity) {
      return { key: row.key, label: row.label, gate: row.active.gate, deviceId: row.active.identity };
    }
    return null;
  };
  /** Every paired host: the fleet's cloud hosts and the saved devices not open right now. */
  const paired = rows.flatMap((row) => {
    const device = forgettableOf(row);
    return device ? [{ ...device, where: row.kind === "saved" && row.saved ? row.saved.gateHost : row.active?.where ?? "" }] : [];
  });

  const forget = (device: Forgettable) => {
    try {
      const saved = savedDevice(device.gate, device.deviceId);
      const ok = saved ? forgetDevice(saved, credentialStorage()) : false;
      saved?.discard();
      if (defaultMachine === device.key) setDefaultMachine("");
      toast(ok ? { tone: "ok", message: t("devices.forgotten") } : { tone: "danger", message: t("set4.machines.forgetFailed", { name: device.label }) });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.machines.forgetFailed", { name: `${device.label}: ${errorText(error)}` }) });
    }
  };

  const clearCache = () => {
    clearPref(HOST_CACHE_KEY);
    toast({ tone: "ok", message: t("set4.machines.cacheCleared") });
  };

  return (
    <>
      <SettingsSection title={t("set4.machines.list")} description={t("set4.machines.listHint")} testId="set4-machines-list">
        {rows.length === 0 ? (
          <Empty message={t("devices.empty")} testId="s8-devices-empty" />
        ) : (
          <ul className="hv-set4-hosts" data-testid="s8-devices">
            {rows.map((row) => {
              const device = forgettableOf(row);
              return (
                <li key={row.key}>
                  <Row
                    label={row.label}
                    meta={row.kind === "active" ? (row.active === active ? t("set4.machines.current") : t("set4.machines.connected")) : row.detail}
                    state={HEALTH_STATE[row.health]}
                    selected={row.kind === "active" && row.active === active}
                    testId="set4-machine-row"
                    actions={device ? (
                      <RowAction label={t("set4.machines.forget", { name: row.label })} icon={<Trash2 size={14} aria-hidden="true" />} danger
                        onSelect={() => setForgetting(device)} testId="s8-device-forget" />
                    ) : undefined}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection title={t("set4.machines.connection")} testId="set4-machines-connection">
        <SettingRow label={t("set4.machines.default")} hint={t("set4.machines.defaultHint")}>
          <Select
            aria-label={t("set4.machines.default")}
            value={paired.some((row) => row.key === defaultMachine) ? defaultMachine : ""}
            onChange={(value) => { setDefaultMachine(value); saved("set4.machines.default"); }}
            options={[
              { value: "", label: t("set4.machines.lastUsed") },
              ...paired.map((row) => ({ value: row.key, label: row.label, description: row.where })),
            ]}
            testId="set4-machines-default"
          />
        </SettingRow>
        <SettingRow label={t("set4.machines.reconnect")} hint={t("set4.machines.reconnectHint")}>
          <Switch label={t("set4.machines.reconnect")} checked={autoReconnect} onChange={(next) => { setAutoReconnect(next); saved("set4.machines.reconnect"); }} testId="set4-machines-reconnect" />
        </SettingRow>
        <SettingRow label={t("set4.machines.cache")} hint={t("set4.machines.cacheHint", { n: cached.length })}>
          <button type="button" className="hv-set4-btn" data-tone="danger" disabled={cached.length === 0}
            onClick={() => setClearing(true)} data-testid="set4-machines-clear">
            {t("set4.machines.cacheClear")}
          </button>
        </SettingRow>
      </SettingsSection>

      <ConfirmDialog
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) setForgetting(null); }}
        title={t("set4.machines.forgetTitle")}
        description={forgetting ? t("devices.forgetConfirm", { name: forgetting.label }) : undefined}
        confirmLabel={t("devices.forget")}
        danger
        onConfirm={() => { if (forgetting) forget(forgetting); setForgetting(null); }}
        testId="s8-device-forget-confirm"
      />
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title={t("set4.machines.cacheClear")}
        description={t("set4.machines.cacheConfirm")}
        confirmLabel={t("set4.machines.cacheClear")}
        danger
        onConfirm={() => { clearCache(); setClearing(false); }}
        testId="set4-machines-clear-confirm"
      />
    </>
  );
}
