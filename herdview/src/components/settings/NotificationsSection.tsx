/*
 * Settings → Notifications (§13.5, new in round 4): OS notifications (with the browser permission
 * shown and requested here), the global chime with a test, which events notify, and quiet hours.
 * The chime switch is the existing `s4.sound` the Agents view already obeys; the rest is stored
 * under `s9.notify.*` and read by the app-wide notifier (lib/client/notifier.ts, useNotifier).
 */
import { useId, useState } from "react";
import { SettingRow, SettingsSection, StatusPill, Switch, TextField, toast } from "@/components/kit";
import { chime, unlockSound } from "@/lib/client/alerts";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS, isQuietNow, parseClock, permissionWord, type PermissionWord } from "@/lib/client/settings-data";
import { useT, type MessageKey } from "@/lib/i18n";
import { errorText, usePrefState, useSaved } from "./shared";

/** Shared with the Agents view (it plays the chime when this is on). */
const SOUND_KEY = "s4.sound";

const PERMISSION: Record<PermissionWord, { label: MessageKey; tone: "success" | "danger" | "neutral" | "warning" }> = {
  granted: { label: "set4.notify.permGranted", tone: "success" },
  denied: { label: "set4.notify.permDenied", tone: "danger" },
  default: { label: "set4.notify.permAsk", tone: "warning" },
  unsupported: { label: "set4.notify.permNone", tone: "neutral" },
};

export function NotificationsSection() {
  const { t } = useT();
  const saved = useSaved();
  const [permission, setPermission] = useState<PermissionWord>(() => permissionWord());
  const [os, setOs] = usePrefState<boolean>(NOTIFY_KEYS.os, NOTIFY_DEFAULTS.os);
  const [sound, setSound] = usePrefState<boolean>(SOUND_KEY, false);
  // UI-only (core later) for `failed`: no backend reports a failed agent yet, so nothing raises it.
  const [waiting, setWaiting] = usePrefState<boolean>(NOTIFY_KEYS.waiting, NOTIFY_DEFAULTS.waiting);
  const [failed, setFailed] = usePrefState<boolean>(NOTIFY_KEYS.error, NOTIFY_DEFAULTS.error);
  const [dropped, setDropped] = usePrefState<boolean>(NOTIFY_KEYS.disconnected, NOTIFY_DEFAULTS.disconnected);
  const [quiet, setQuiet] = usePrefState<boolean>(NOTIFY_KEYS.quiet, NOTIFY_DEFAULTS.quiet);
  const [quietStart, setQuietStart] = usePrefState<string>(NOTIFY_KEYS.quietStart, NOTIFY_DEFAULTS.quietStart);
  const [quietEnd, setQuietEnd] = usePrefState<string>(NOTIFY_KEYS.quietEnd, NOTIFY_DEFAULTS.quietEnd);
  const startId = useId();
  const endId = useId();
  const meta = PERMISSION[permission];

  const requestPermission = async () => {
    const api = globalThis.Notification;
    if (api === undefined || typeof api.requestPermission !== "function") {
      toast({ tone: "warning", message: t("set4.notify.permNone") });
      return;
    }
    try {
      const result = await api.requestPermission();
      const word = permissionWord({ Notification: { permission: result } });
      setPermission(word);
      if (word === "granted") toast({ tone: "ok", message: t("set4.notify.permGranted") });
      else toast({ tone: "warning", message: t("set4.notify.permRefused") });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.notify.permFailed", { reason: errorText(error) }) });
    }
  };

  const toggleOs = (next: boolean) => {
    setOs(next);
    saved("set4.notify.os");
    if (next && permission === "default") void requestPermission();
  };

  const testChime = async () => {
    try {
      const ready = await unlockSound();
      if (!ready || !chime("blocked")) toast({ tone: "warning", message: t("set4.notify.chimeBlocked") });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.notify.chimeFailed", { reason: errorText(error) }) });
    }
  };

  const setClock = (write: (value: string) => void, what: MessageKey) => (value: string) => {
    // A half-typed time is not stored; the field keeps showing what was typed.
    if (parseClock(value) !== null) {
      write(value);
      saved(what);
    }
  };

  const quietNow = quiet && isQuietNow(quietStart, quietEnd, new Date());

  return (
    <>
      <SettingsSection title={t("set4.notify.delivery")} testId="set4-notify-delivery">
        <SettingRow label={t("set4.notify.os")} hint={permission === "denied" ? t("set4.notify.permDeniedHint") : t("set4.notify.osHint")}>
          <span className="hv-set4-actions">
            <StatusPill label={t(meta.label)} tone={meta.tone} testId="set4-notify-permission" />
            {permission === "default" && (
              <button type="button" className="hv-set4-btn" onClick={() => void requestPermission()} data-testid="set4-notify-request">
                {t("set4.notify.request")}
              </button>
            )}
            <Switch label={t("set4.notify.os")} checked={os} onChange={toggleOs} disabled={permission === "unsupported"} testId="set4-notify-os" />
          </span>
        </SettingRow>
        <SettingRow label={t("alerts.sound")} hint={t("set4.notify.soundHint")}>
          <span className="hv-set4-actions">
            <button type="button" className="hv-set4-btn" onClick={() => void testChime()} data-testid="set4-notify-test">
              {t("set4.notify.test")}
            </button>
            <Switch
              label={t("alerts.sound")}
              checked={sound}
              onChange={(next) => { if (next) void unlockSound(); setSound(next); saved("alerts.sound"); }}
              testId="s8-alert-sound"
            />
          </span>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("set4.notify.events")} description={t("set4.notify.eventsHint")} testId="set4-notify-events">
        <SettingRow label={t("set4.notify.waiting")}>
          <Switch label={t("set4.notify.waiting")} checked={waiting} onChange={(next) => { setWaiting(next); saved("set4.notify.waiting"); }} testId="set4-notify-waiting" />
        </SettingRow>
        <SettingRow label={t("set4.notify.error")} hint={t("set4.notify.errorPending")}>
          <Switch label={t("set4.notify.error")} checked={failed} onChange={(next) => { setFailed(next); saved("set4.notify.error"); }} testId="set4-notify-error" />
        </SettingRow>
        <SettingRow label={t("set4.notify.disconnected")}>
          <Switch label={t("set4.notify.disconnected")} checked={dropped} onChange={(next) => { setDropped(next); saved("set4.notify.disconnected"); }} testId="set4-notify-disconnected" />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("set4.notify.quiet")} description={t("set4.notify.quietHint")} testId="set4-notify-quiet">
        <SettingRow label={t("set4.notify.quietOn")} hint={quietNow ? t("set4.notify.quietNow") : undefined}>
          <Switch label={t("set4.notify.quietOn")} checked={quiet} onChange={(next) => { setQuiet(next); saved("set4.notify.quietOn"); }} testId="set4-notify-quiet-on" />
        </SettingRow>
        <SettingRow label={t("set4.notify.quietFrom")} htmlFor={startId}>
          <TextField id={startId} type="time" className="hv-set4-time" defaultValue={quietStart} disabled={!quiet}
            onChange={(event) => setClock(setQuietStart, "set4.notify.quietFrom")(event.currentTarget.value)} testId="set4-notify-quiet-start" />
        </SettingRow>
        <SettingRow label={t("set4.notify.quietTo")} htmlFor={endId}>
          <TextField id={endId} type="time" className="hv-set4-time" defaultValue={quietEnd} disabled={!quiet}
            onChange={(event) => setClock(setQuietEnd, "set4.notify.quietTo")(event.currentTarget.value)} testId="set4-notify-quiet-end" />
        </SettingRow>
      </SettingsSection>
    </>
  );
}
