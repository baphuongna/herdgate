/*
 * Settings → Machines & connection (§13.5): the hosts this browser knows (the active connection and
 * every saved device, from `machines.ts`/`cloudHosts.ts`, the same rows the Machines view draws),
 * the default machine, auto-reconnect, forgetting a saved device and clearing the host cache.
 */
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog, Empty, Row, RowAction, Select, SettingRow, SettingsSection, Switch, toast, type RowState } from "@/components/kit";
import { browserCredentialStorage } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import { HOST_CACHE_KEY, decodeCaches, hostRows, resolveActive, type HostHealth, type HostRow } from "@/lib/client/machines";
import { clearPref, getPref } from "@/lib/client/prefs";
import { useSession } from "@/lib/client/session";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { useT } from "@/lib/i18n";
import { errorText, usePrefState, usePrefsVersion } from "./shared";

const HEALTH_STATE: Record<HostHealth, RowState> = { online: "running", checking: "idle", offline: "off", unknown: "idle" };

export function MachinesSection() {
  const { t } = useT();
  const state = useSession();
  const prefsVersion = usePrefsVersion();
  const [storageVersion, bumpStorage] = useState(0);
  const [forgetting, setForgetting] = useState<Extract<HostRow, { kind: "saved" }> | null>(null);
  const [clearing, setClearing] = useState(false);
  // UI-only (core later): the connection layer does not pick a default host or reconnect on its own yet.
  const [defaultMachine, setDefaultMachine] = usePrefState<string>(SETTINGS_KEYS.defaultMachine, "");
  const [autoReconnect, setAutoReconnect] = usePrefState<boolean>(SETTINGS_KEYS.autoReconnect, true);

  // Storage has no change event: `storageVersion` re-reads it after a forget.
  const saved = useMemo(() => savedHosts(browserCredentialStorage()), [storageVersion]);
  const cached = useMemo(() => decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])), [prefsVersion]);
  const rows = hostRows({ active: resolveActive(state, saved), state, saved, cached });
  const savedRows = rows.filter((row): row is Extract<HostRow, { kind: "saved" }> => row.kind === "saved");

  const forget = (row: Extract<HostRow, { kind: "saved" }>) => {
    try {
      const device = savedDevice(row.saved.gate, row.saved.deviceId);
      const ok = device?.forget(browserCredentialStorage()) ?? false;
      device?.discard();
      if (defaultMachine === row.key) setDefaultMachine("");
      bumpStorage((n) => n + 1);
      toast(ok ? { tone: "ok", message: t("devices.forgotten") } : { tone: "danger", message: t("set4.machines.forgetFailed", { name: row.label }) });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.machines.forgetFailed", { name: `${row.label}: ${errorText(error)}` }) });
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
            {rows.map((row) => (
              <li key={row.key}>
                <Row
                  label={row.label}
                  meta={row.kind === "active" ? t("set4.machines.current") : row.detail}
                  state={HEALTH_STATE[row.health]}
                  selected={row.kind === "active"}
                  testId="set4-machine-row"
                  actions={row.kind === "saved" ? (
                    <RowAction label={t("set4.machines.forget", { name: row.label })} icon={<Trash2 size={14} aria-hidden="true" />} danger
                      onSelect={() => setForgetting(row)} testId="s8-device-forget" />
                  ) : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection title={t("set4.machines.connection")} testId="set4-machines-connection">
        <SettingRow label={t("set4.machines.default")} hint={t("set4.machines.defaultHint")}>
          <Select
            aria-label={t("set4.machines.default")}
            value={savedRows.some((row) => row.key === defaultMachine) ? defaultMachine : ""}
            onChange={(value) => setDefaultMachine(value)}
            options={[
              { value: "", label: t("set4.machines.lastUsed") },
              ...savedRows.map((row) => ({ value: row.key, label: row.label, description: row.saved.gateHost })),
            ]}
            testId="set4-machines-default"
          />
        </SettingRow>
        <SettingRow label={t("set4.machines.reconnect")} hint={t("set4.machines.reconnectHint")}>
          <Switch label={t("set4.machines.reconnect")} checked={autoReconnect} onChange={setAutoReconnect} testId="set4-machines-reconnect" />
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
