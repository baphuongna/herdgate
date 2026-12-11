"use client";

/*
 * Settings > Terminal and Notifications (ticket 09). Layout borrowed from the base `settings-general` screen (T3, read,
 * not imported). Built from T2: base number-input, segmented-control, select, text-field, button, badge.
 * Terminal: text size per screen class, line height, scrollback, cursor and blink, touch key row. Notifications: system
 * notifications (permission asked only on a press), chime test, which events notify, quiet hours (HH:MM, may cross midnight).
 * Every control writes through `prefs.ts`, so it survives a reload and the terminal slices read the same keys.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { NumberInput } from "@tavrix/components/number-input";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { chime, unlockSound } from "@/lib/client/alerts";
import {
  clampFontSize, FONT_FAMILIES, FONT_MAX, FONT_STEP, fontMinFor, HISTORY_LINES, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN,
  readCursor, readCursorBlink, readFontFamily, readFontSize, readHistoryLines, readLineHeight, screenClass, writeCursor,
  writeCursorBlink, writeFontFamily, writeFontSize, writeHistoryLines, writeLineHeight,
} from "@/lib/client/read-options";
import { NOTIFY_DEFAULTS, NOTIFY_KEYS, parseClock, permissionWord, SETTINGS_KEYS } from "@/lib/client/settings-data";
import { useT } from "@/lib/i18n";
import { errorText, usePrefsVersion, usePrefState, useSaved } from "@/ui/settings/shared";
import { Group, PrefSwitch } from "./settings-ui.tsx";

const CURSOR_STYLES = ["block", "bar", "underline"] as const;
const LINE_HEIGHT_STEP = 0.1;

function FontGroup() {
  const { t } = useT();
  const saved = useSaved();
  const screen = screenClass();
  return (
    <Group title={t("set4.term.font")} hint={t("set4.term.fontHint")}>
      <NumberInput
        label={`${t("terminal.fontSize")} · ${t(`set4.term.${screen}` as "set4.term.phone")}`}
        data-testid={TESTID.settings.fontSize}
        value={readFontSize(screen)}
        min={fontMinFor(screen)}
        max={FONT_MAX}
        step={FONT_STEP}
        onValueChange={(value) => { if (value !== null) { writeFontSize(clampFontSize(value, screen), screen); saved("set4.term.font"); } }}
      />
      <Select
        label={t("terminal.fontSize")}
        value={readFontFamily()}
        options={FONT_FAMILIES.map((family) => ({ value: family, label: family }))}
        onChange={(value) => { writeFontFamily(value); saved("set4.term.font"); }}
      />
      <NumberInput
        label={t("terminal.lineHeight")}
        data-testid={TESTID.settings.lineHeight}
        value={readLineHeight()}
        min={LINE_HEIGHT_MIN}
        max={LINE_HEIGHT_MAX}
        step={LINE_HEIGHT_STEP}
        formatOptions={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
        onValueChange={(value) => { if (value !== null) { writeLineHeight(value); saved("terminal.lineHeight"); } }}
      />
    </Group>
  );
}

function BehaviourGroup() {
  const { t } = useT();
  const saved = useSaved();
  return (
    <Group title={t("set4.term.behaviour")}>
      <div data-testid={TESTID.settings.scrollback}>
        <p className="mb-1 text-sm font-medium">{t("set4.term.scrollback")}</p>
        <SegmentedControl
          aria-label={t("set4.term.scrollback")}
          value={String(readHistoryLines())}
          onChange={(value) => { writeHistoryLines(Number(value)); saved("set4.term.scrollback"); }}
          options={HISTORY_LINES.map((lines) => ({ value: String(lines), label: t("set4.term.lines", { n: lines }) }))}
        />
        <p className="mt-1 text-xs text-(--aui-muted)">{t("set4.term.scrollbackHint")}</p>
      </div>
      <div data-testid={TESTID.settings.cursor}>
        <p className="mb-1 text-sm font-medium">{t("set4.term.cursor")}</p>
        <SegmentedControl
          aria-label={t("set4.term.cursor")}
          value={readCursor()}
          onChange={(value) => { writeCursor(value as ReturnType<typeof readCursor>); saved("set4.term.cursor"); }}
          options={CURSOR_STYLES.map((style) => ({ value: style, label: t(`set4.term.cursor${style[0]!.toUpperCase()}${style.slice(1)}` as "set4.term.cursorBar") }))}
        />
      </div>
      <PrefSwitch prefKey="s2.cursorBlink" fallback={readCursorBlink()} label={t("set4.term.blink")} what="set4.term.cursor" />
      <PrefSwitch prefKey={SETTINGS_KEYS.touchKeys} fallback label={t("set4.term.touchKeys")} hint={t("set4.term.touchKeysHint")} what="set4.term.touchKeys" />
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
const EventSwitch = ({ id, label }: { id: "waiting" | "error" | "disconnected"; label: string }) =>
  <PrefSwitch prefKey={NOTIFY_KEYS[id]} fallback={NOTIFY_DEFAULTS[id]} label={label} what="set4.notify.events" />;

function ClockField({ prefKey, fallback, label, testId }: { prefKey: string; fallback: string; label: string; testId: string }) {
  const { t } = useT();
  const saved = useSaved();
  const [value, setValue] = usePrefState<string>(prefKey, fallback);
  const bad = parseClock(value) === null;
  return (
    <TextField
      label={label}
      type="time"
      value={value}
      data-testid={testId}
      error={bad ? t("settings.noMatch", { q: value }) : undefined}
      onChange={(event) => { const next = event.currentTarget.value; if (parseClock(next) !== null) { setValue(next); saved("set4.notify.quiet"); } }}
    />
  );
}

const PERMISSION_LABEL = { granted: "set4.notify.permGranted", denied: "set4.notify.permDenied", default: "set4.notify.permAsk", unsupported: "set4.notify.permNone" } as const;

/** Hai việc của nhóm thông báo hệ thống: xin quyền (chỉ khi người dùng bấm) và thử chuông; lỗi đều báo bằng toast. */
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
      <PrefSwitch prefKey={NOTIFY_KEYS.os} fallback={NOTIFY_DEFAULTS.os} label={t("set4.notify.os")} hint={t("set4.notify.osHint")} what="set4.notify.os" />
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{t(PERMISSION_LABEL[permission])}</Badge>
        {permission === "default" ? <Button size="sm" variant="secondary" onClick={() => void ask()}>{t("set4.notify.request")}</Button> : null}
        <Button size="sm" variant="ghost" onClick={() => void test()}>{t("set4.notify.test")}</Button>
      </div>
      {permission === "denied" ? <p className="text-xs text-(--aui-muted)">{t("set4.notify.permDeniedHint")}</p> : null}
    </Group>
  );
}

function QuietGroup() {
  const { t } = useT();
  return (
    <Group title={t("set4.notify.quiet")} hint={t("set4.notify.quietHint")}>
      <PrefSwitch prefKey={NOTIFY_KEYS.quiet} fallback={NOTIFY_DEFAULTS.quiet} label={t("set4.notify.quietOn")} what="set4.notify.quiet" testId={TESTID.settings.quiet} />
      <div className="grid grid-cols-2 gap-3">
        <ClockField prefKey={NOTIFY_KEYS.quietStart} fallback={NOTIFY_DEFAULTS.quietStart} label={t("set4.notify.quietFrom")} testId={TESTID.settings.quietFrom} />
        <ClockField prefKey={NOTIFY_KEYS.quietEnd} fallback={NOTIFY_DEFAULTS.quietEnd} label={t("set4.notify.quietTo")} testId={TESTID.settings.quietTo} />
      </div>
    </Group>
  );
}

export function AlertsSection() {
  const { t } = useT();
  usePrefsVersion();
  return (
    <div className="flex flex-col gap-5" data-testid={TESTID.settings.notify}>
      <DeliveryGroup />
      <Group title={t("set4.notify.events")} hint={t("set4.notify.eventsHint")}>
        <EventSwitch id="waiting" label={t("set4.notify.waiting")} />
        <EventSwitch id="error" label={t("set4.notify.error")} />
        <EventSwitch id="disconnected" label={t("set4.notify.disconnected")} />
      </Group>
      <QuietGroup />
    </div>
  );
}
