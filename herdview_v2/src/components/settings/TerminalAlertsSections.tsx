"use client";

/*
 * Settings > Terminal and Alerts (kit-first ticket 05, sketches/a-set.jpg):
 *   - Terminal grouped row cards:
 *     * Font size (per screen class), font family, line height
 *     * Open Chat view by default for agent panes (`SETTINGS_KEYS.chatDefaultForAgents`)
 *     * Key bar on desktop (`SETTINGS_KEYS.desktopKeyBar`), touch key bar on phone (`SETTINGS_KEYS.touchKeys`)
 *     * Scrollback history, cursor style, cursor blink
 *   - Alerts grouped row cards:
 *     * Notify when an agent waits (`NOTIFY_KEYS.waiting`), error, disconnected
 *     * OS notifications delivery + permission button + chime test
 *     * Quiet hours switch + From/To HH:MM clocks (`NOTIFY_KEYS.quiet`, `quietStart`, `quietEnd`)
 * Every control persists through `prefs.ts`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { NumberInput } from "@tavrix/components/number-input";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { hosts } from "@/lib/client/hosts";
import { PUSH_PREF_DEFAULTS, PUSH_PREF_KEYS } from "@/lib/client/push-client";
import { notePushPermission, usePushStatus, type PushStatus } from "@/ui/usePush";
import { chime, unlockSound } from "@/lib/client/alerts";
import { WAKE_LOCK_PREF } from "@/lib/client/input-mode";
import { probeWakeLock } from "@/lib/client/wake-lock";
import {
  clampFontSize,
  FONT_FAMILIES,
  FONT_MAX,
  FONT_STEP,
  fontMinFor,
  HISTORY_LINES,
  LINE_HEIGHT_MAX,
  LINE_HEIGHT_MIN,
  readCursor,
  readCursorBlink,
  readFontFamily,
  readFontSize,
  readHistoryLines,
  readLineHeight,
  screenClass,
  writeCursor,
  writeCursorBlink,
  writeFontFamily,
  writeFontSize,
  writeHistoryLines,
  writeLineHeight,
} from "@/lib/client/read-options";
import { SEND_SHORTCUT_PREF } from "@/lib/client/s7-prefs";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS, parseClock, permissionWord, SETTINGS_KEYS } from "@/lib/client/settings-data";
import { type MessageKey, useT } from "@/lib/i18n";
import { errorText, usePrefsVersion, usePrefState, useSaved } from "@/ui/settings/shared";
import { Group, PrefSwitch, SettingBlockRow, SettingRow } from "./settings-ui.tsx";

const CURSOR_STYLES = ["block", "bar", "underline"] as const;
const LINE_HEIGHT_STEP = 0.1;
/** learn-01: the Send shortcut choices, the order the segmented control shows them in. */
const SEND_SHORTCUTS = ["enter", "mod-enter"] as const;

function FontGroup() {
  const { t } = useT();
  const saved = useSaved();
  const screen = screenClass();
  return (
    <Group title={t("set4.term.font")} hint={t("set4.term.fontHint")}>
      <SettingRow
        label={t("terminal.fontSize")}
        hint={t(`set4.term.${screen}` as "set4.term.phone")}
        settingId="terminal.fontSize"
      >
        <NumberInput
          aria-label={`${t("terminal.fontSize")} · ${t(`set4.term.${screen}` as "set4.term.phone")}`}
          data-testid={TESTID.settings.fontSize}
          value={readFontSize(screen)}
          min={fontMinFor(screen)}
          max={FONT_MAX}
          step={FONT_STEP}
          unit="px"
          onValueChange={(value) => {
            if (value !== null) {
              writeFontSize(clampFontSize(value, screen), screen);
              saved("set4.term.font");
            }
          }}
        />
      </SettingRow>

      <SettingRow label={t("settings.term.fontFamily")} settingId="terminal.fontFamily">
        <Select
          aria-label={t("terminal.fontSize")}
          value={readFontFamily()}
          options={FONT_FAMILIES.map((family) => ({ value: family, label: family }))}
          onChange={(value) => {
            writeFontFamily(value);
            saved("set4.term.font");
          }}
        />
      </SettingRow>

      <SettingRow label={t("terminal.lineHeight")} settingId="terminal.lineHeight">
        <NumberInput
          aria-label={t("terminal.lineHeight")}
          data-testid={TESTID.settings.lineHeight}
          value={readLineHeight()}
          min={LINE_HEIGHT_MIN}
          max={LINE_HEIGHT_MAX}
          step={LINE_HEIGHT_STEP}
          formatOptions={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
          onValueChange={(value) => {
            if (value !== null) {
              writeLineHeight(value);
              saved("terminal.lineHeight");
            }
          }}
        />
      </SettingRow>
    </Group>
  );
}

function BehaviourGroup() {
  const { t } = useT();
  const saved = useSaved();
  const [storedShortcut, writeShortcut] = usePrefState<string>(SEND_SHORTCUT_PREF, "enter");
  const sendShortcut = storedShortcut === "mod-enter" ? "mod-enter" : "enter";
  const [wakeSupported, setWakeSupported] = useState(false);
  useEffect(() => {
    let alive = true;
    void probeWakeLock().then((ok) => { if (alive) setWakeSupported(ok); });
    return () => { alive = false; };
  }, []);
  return (
    <Group title={t("set4.term.behaviour")}>
      <PrefSwitch
        prefKey={SETTINGS_KEYS.chatDefaultForAgents}
        fallback={false}
        label={t("settings.term.chatDefault")}
        hint={t("settings.term.chatDefaultHint")}
        what="settings.term.chatDefault"
        testId={TESTID.settings.chatDefault} settingId="terminal.chatDefault"
      />
      <SettingRow label={t("composer.sendShortcut")} hint={t("composer.sendShortcut.hint")} settingId="terminal.sendShortcut">
        <div data-testid={TESTID.settings.sendShortcut}>
          <SegmentedControl
            aria-label={t("composer.sendShortcut")}
            size="sm"
            value={sendShortcut}
            onChange={(value) => {
              writeShortcut(value === "mod-enter" ? "mod-enter" : "enter");
              saved("composer.sendShortcut");
            }}
            options={SEND_SHORTCUTS.map((shortcut) => ({ value: shortcut, label: t(shortcut === "enter" ? "composer.sendShortcut.enter" : "composer.sendShortcut.modEnter") }))}
          />
        </div>
      </SettingRow>
      <PrefSwitch
        prefKey={SETTINGS_KEYS.desktopKeyBar}
        fallback
        label={t("settings.term.desktopKeyBar")}
        hint={t("settings.term.desktopKeyBarHint")}
        what="settings.term.desktopKeyBar"
        testId={TESTID.settings.desktopKeyBar} settingId="terminal.desktopKeyBar"
      />
      <PrefSwitch
        prefKey={SETTINGS_KEYS.touchKeys}
        fallback
        label={t("set4.term.touchKeys")}
        hint={t("set4.term.touchKeysHint")}
        what="set4.term.touchKeys" settingId="terminal.touchKeys"
      />
      {wakeSupported ? (
        <PrefSwitch
          prefKey={WAKE_LOCK_PREF}
          fallback
          label={t("set4.term.wakeLock")}
          hint={t("set4.term.wakeLockHint")}
          what="set4.term.wakeLock"
          testId={TESTID.settings.wakeLock} settingId="terminal.wakeLock"
        />
      ) : null}

      <SettingRow label={t("set4.term.scrollback")} hint={t("set4.term.scrollbackHint")} settingId="terminal.scrollback">
        <div data-testid={TESTID.settings.scrollback}>
          <SegmentedControl
            aria-label={t("set4.term.scrollback")}
            size="sm"
            value={String(readHistoryLines())}
            onChange={(value) => {
              writeHistoryLines(Number(value));
              saved("set4.term.scrollback");
            }}
            options={HISTORY_LINES.map((lines) => ({ value: String(lines), label: t("set4.term.lines", { n: lines }) }))}
          />
        </div>
      </SettingRow>

      <SettingRow label={t("set4.term.cursor")} settingId="terminal.cursor">
        <div data-testid={TESTID.settings.cursor}>
          <SegmentedControl
            aria-label={t("set4.term.cursor")}
            size="sm"
            value={readCursor()}
            onChange={(value) => {
              writeCursor(value as ReturnType<typeof readCursor>);
              saved("set4.term.cursor");
            }}
            options={CURSOR_STYLES.map((style) => ({
              value: style,
              label: t(`set4.term.cursor${style[0]!.toUpperCase()}${style.slice(1)}` as "set4.term.cursorBar"),
            }))}
          />
        </div>
      </SettingRow>

      <PrefSwitch
        prefKey="s2.cursorBlink"
        fallback={readCursorBlink()}
        label={t("set4.term.blink")}
        what="set4.term.cursor" settingId="terminal.cursorBlink"
      />
    </Group>
  );
}

export function TerminalSection() {
  usePrefsVersion();
  return (
    <div className="flex flex-col gap-5">
      <FontGroup />
      <BehaviourGroup />
    </div>
  );
}

/** Switch row for one notification event. */
const EventSwitch = ({ id, label }: { id: "waiting" | "error" | "disconnected"; label: string }) => (
  <PrefSwitch prefKey={NOTIFY_KEYS[id]} fallback={NOTIFY_DEFAULTS[id]} label={label} what="set4.notify.events" settingId={`alerts.${id}`} />
);

function ClockField({
  prefKey,
  fallback,
  label,
  testId,
  settingId,
}: {
  prefKey: string;
  fallback: string;
  label: string;
  testId: string;
  settingId: string;
}) {
  const { t } = useT();
  const saved = useSaved();
  const [value, setValue] = usePrefState<string>(prefKey, fallback);
  const bad = parseClock(value) === null;
  return (
    <div data-setting-id={settingId}>
      <TextField
        label={label}
        type="time"
        value={value}
        data-testid={testId}
        error={bad ? t("settings.noMatch", { q: value }) : undefined}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (parseClock(next) !== null) {
            setValue(next);
            saved("set4.notify.quiet");
          }
        }}
      />
    </div>
  );
}

const PERMISSION_LABEL = {
  granted: "set4.notify.permGranted",
  denied: "set4.notify.permDenied",
  default: "set4.notify.permAsk",
  unsupported: "set4.notify.permNone",
} as const;

function useNotifyActions() {
  const { t } = useT();
  const saved = useSaved();
  const ask = async (): Promise<void> => {
    try {
      const result = await Notification.requestPermission();
      if (result !== "granted") toast({ tone: "danger", message: t("set4.notify.permRefused") });
      else saved("set4.notify.os");
    } catch (error) {
      toast({ tone: "danger", message: t("set4.notify.permFailed", { reason: errorText(error) }) });
    }
  };
  const test = async (): Promise<void> => {
    try {
      if (!(await unlockSound()) || !chime("done")) toast({ tone: "danger", message: t("set4.notify.chimeBlocked") });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.notify.chimeFailed", { reason: errorText(error) }) });
    }
  };
  return { ask, test };
}

function DeliveryGroup() {
  const { t } = useT();
  const { ask, test } = useNotifyActions();
  const permission = permissionWord();
  return (
    <Group title={t("set4.notify.delivery")}>
      <PrefSwitch
        prefKey={NOTIFY_KEYS.os}
        fallback={NOTIFY_DEFAULTS.os}
        label={t("set4.notify.os")}
        hint={t("set4.notify.osHint")}
        what="set4.notify.os" settingId="alerts.os"
      />
      <SettingBlockRow>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{t(PERMISSION_LABEL[permission])}</Badge>
          {permission === "default" ? (
            <Button size="sm" variant="secondary" onClick={() => void ask()}>
              {t("set4.notify.request")}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void test()}>
            {t("set4.notify.test")}
          </Button>
        </div>
        {permission === "denied" ? (
          <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("set4.notify.permDeniedHint")}</p>
        ) : null}
      </SettingBlockRow>
    </Group>
  );
}

function QuietGroup() {
  const { t } = useT();
  return (
    <Group title={t("set4.notify.quiet")} hint={t("set4.notify.quietHint")}>
      <PrefSwitch
        prefKey={NOTIFY_KEYS.quiet}
        fallback={NOTIFY_DEFAULTS.quiet}
        label={t("set4.notify.quietOn")}
        what="set4.notify.quiet"
        testId={TESTID.settings.quiet} settingId="alerts.quiet"
      />
      <SettingBlockRow>
        <div className="grid grid-cols-2 gap-3">
          <ClockField
            prefKey={NOTIFY_KEYS.quietStart}
            fallback={NOTIFY_DEFAULTS.quietStart}
            label={t("set4.notify.quietFrom")}
            testId={TESTID.settings.quietFrom}
            settingId="alerts.quietStart"
          />
          <ClockField
            prefKey={NOTIFY_KEYS.quietEnd}
            fallback={NOTIFY_DEFAULTS.quietEnd}
            label={t("set4.notify.quietTo")}
            testId={TESTID.settings.quietTo}
            settingId="alerts.quietEnd"
          />
        </div>
      </SettingBlockRow>
    </Group>
  );
}

export function AlertsSection() {
  const { t } = useT();
  usePrefsVersion();
  return (
    <div className="flex flex-col gap-5" data-testid={TESTID.settings.notify}>
      <Group title={t("set4.notify.events")} hint={t("set4.notify.eventsHint")}>
        <EventSwitch id="waiting" label={t("set4.notify.waiting")} />
        <EventSwitch id="error" label={t("set4.notify.error")} />
        <EventSwitch id="disconnected" label={t("set4.notify.disconnected")} />
      </Group>
      <DeliveryGroup />
      <PushGroup />
      <QuietGroup />
    </div>
  );
}

const PUSH_STATE_WORD = {
  off: "set4.push.state.off",
  denied: "set4.push.state.denied",
  "needs-permission": "set4.push.state.needs-permission",
  subscribed: "set4.push.state.subscribed",
  unsynced: "set4.push.state.unsynced",
} as const;

const pushStateWord = (t: (key: MessageKey, args?: Record<string, string | number>) => string, status: PushStatus): string => {
  if (status.state === "subscribed") return t("set4.push.state.subscribed", { device: status.device });
  if (status.state === "unsupported") return "";
  return t(PUSH_STATE_WORD[status.state]);
};

/**
 * learn-orca-paseo-3 ticket 02 (N6): the switch, the opt-in for "finished", the state word, the
 * permission button when the browser has not been asked, and "Send a test push" once registered.
 * The test goes through the server (`push.test`), so it proves the whole path, not just this page.
 */
function PushGroup() {
  const { t } = useT();
  const status = usePushStatus();
  const [busy, setBusy] = useState(false);
  if (!status.supported) return null;
  const ask = async (): Promise<void> => {
    const result = await Notification.requestPermission();
    notePushPermission();
    if (result !== "granted") toast({ tone: "danger", message: t("set4.notify.permRefused") });
  };
  const test = async (): Promise<void> => {
    setBusy(true);
    try {
      const outcome = (await hosts.active.rpc("tui", "push.test", {})) as { sent: number; failed: { id: string; status: string }[] };
      toast({ tone: outcome.sent > 0 ? "ok" : "danger", message: t("set4.push.testResult", { sent: outcome.sent, failed: outcome.failed.length }) });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.push.testFailed", { reason: errorText(error) }) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group title={t("set4.push.title")} hint={t("set4.push.hint")}>
      <PrefSwitch
        prefKey={PUSH_PREF_KEYS.enabled}
        fallback={PUSH_PREF_DEFAULTS.enabled}
        label={t("set4.push.on")}
        what="set4.push.saved"
        testId={TESTID.settings.push}
        settingId="alerts.push"
      />
      <PrefSwitch
        prefKey={PUSH_PREF_KEYS.finished}
        fallback={PUSH_PREF_DEFAULTS.finished}
        label={t("set4.push.finished")}
        what="set4.push.saved"
        testId={TESTID.settings.pushFinished}
        settingId="alerts.pushFinished"
      />
      <SettingBlockRow settingId="alerts.push">
        <div className="flex items-center flex-wrap gap-2">
          <span data-testid={TESTID.settings.pushStatus}><Badge>{pushStateWord(t, status)}</Badge></span>
          {status.state === "needs-permission" ? (
            <Button size="sm" variant="secondary" onClick={() => void ask()}>
              {t("set4.notify.request")}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" data-testid={TESTID.settings.pushTest} disabled={status.state !== "subscribed" || busy} onClick={() => void test()}>
            {t("set4.push.test")}
          </Button>
        </div>
        {status.state === "denied" ? (
          <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("set4.notify.permDeniedHint")}</p>
        ) : null}
        {status.error && status.state !== "needs-permission" ? (
          <p className="text-(length:--aui-text-12) text-(--aui-text)">{status.error}</p>
        ) : null}
      </SettingBlockRow>
    </Group>
  );
}
