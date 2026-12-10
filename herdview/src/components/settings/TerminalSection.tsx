/*
 * Settings → Terminal (§13.5): the one place for the terminal's reading options. Font size is kept
 * per screen class (phone / tablet / desktop) by `read-options.ts`, the same store the pane's own
 * reading tools use, so Settings and the pane never disagree. Nothing here touches the frame CSS.
 */
import { NumberField, SettingRow, SettingsSection, Switch, ToggleGroup, toast } from "@/components/kit";
import { clearPref } from "@/lib/client/prefs";
import {
  DEFAULTS, FONT_KEYS, FONT_MAX, FONT_STEP, HISTORY_LINES, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN, fontMinFor, readCursor, readCursorBlink,
  readFontSize, readHistoryLines, readLineHeight, screenClass, writeCursor, writeCursorBlink, writeFontSize, writeHistoryLines,
  writeLineHeight, type CursorStyle, type ScreenClass,
} from "@/lib/client/read-options";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { LOCAL_ECHO_PREF } from "@/lib/client/local-echo";
import { useT, type MessageKey } from "@/lib/i18n";
import { usePrefState, usePrefsVersion, useSaved } from "./shared";

const SCREENS: readonly { id: ScreenClass; label: MessageKey }[] = [
  { id: "phone", label: "set4.term.phone" },
  { id: "tablet", label: "set4.term.tablet" },
  { id: "desktop", label: "set4.term.desktop" },
];

export function TerminalSection() {
  const { t } = useT();
  usePrefsVersion();
  const saved = useSaved();
  const current = screenClass();
  // UI-only (core later): the terminal frame does not read this yet; the key row is always shown on touch.
  const [touchKeys, setTouchKeys] = usePrefState<boolean>(SETTINGS_KEYS.touchKeys, true);
  // O12: a prediction drawn before the pane's frame arrives; off until the owner reads the numbers.
  const [localEcho, setLocalEcho] = usePrefState<boolean>(LOCAL_ECHO_PREF, false);

  const reset = () => {
    for (const key of FONT_KEYS) clearPref(key);
    writeLineHeight(DEFAULTS.lineHeight);
    writeHistoryLines(DEFAULTS.historyLines);
    writeCursor(DEFAULTS.cursor);
    writeCursorBlink(DEFAULTS.cursorBlink);
    toast({ tone: "ok", message: t("set4.term.resetDone") });
  };

  return (
    <>
      <SettingsSection
        title={t("set4.term.font")}
        description={t("set4.term.fontHint")}
        action={<button type="button" className="hv-set4-link" onClick={reset} data-testid="set4-term-reset">{t("data.reset")}</button>}
        testId="set4-term-font"
      >
        {SCREENS.map((screen) => (
          <SettingRow
            key={screen.id}
            label={t(screen.label)}
            hint={screen.id === current ? t("set4.term.thisScreen") : undefined}
          >
            <NumberField
              label={`${t("terminal.fontSize")} ${t(screen.label)}`}
              value={readFontSize(screen.id)}
              min={fontMinFor(screen.id)}
              max={FONT_MAX}
              step={FONT_STEP}
              unit="px"
              onChange={(next) => { writeFontSize(next, screen.id); saved("set4.term.font"); }}
              testId={screen.id === current ? "s8-terminal-size" : `set4-term-size-${screen.id}`}
            />
          </SettingRow>
        ))}
        <SettingRow label={t("terminal.lineHeight")}>
          <NumberField label={t("terminal.lineHeight")} value={readLineHeight()} min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={0.1}
            onChange={(next) => { writeLineHeight(next); saved("terminal.lineHeight"); }} testId="s8-terminal-line" />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("set4.term.behaviour")} testId="set4-term-behaviour">
        <SettingRow label={t("set4.term.scrollback")} hint={t("set4.term.scrollbackHint")}>
          <ToggleGroup<string>
            label={t("set4.term.scrollback")}
            value={String(readHistoryLines())}
            onChange={(next) => { writeHistoryLines(Number(next)); saved("set4.term.scrollback"); }}
            options={HISTORY_LINES.map((lines) => ({ value: String(lines), label: t("set4.term.lines", { n: lines }) }))}
            testId="set4-term-scrollback"
          />
        </SettingRow>
        <SettingRow label={t("set4.term.cursor")}>
          <ToggleGroup<CursorStyle>
            label={t("set4.term.cursor")}
            value={readCursor()}
            onChange={(next) => { writeCursor(next); saved("set4.term.cursor"); }}
            options={[
              { value: "block", label: t("set4.term.cursorBlock") },
              { value: "bar", label: t("set4.term.cursorBar") },
              { value: "underline", label: t("set4.term.cursorUnderline") },
            ]}
            testId="set4-term-cursor"
          />
        </SettingRow>
        <SettingRow label={t("set4.term.blink")}>
          <Switch label={t("set4.term.blink")} checked={readCursorBlink()} onChange={(next) => { writeCursorBlink(next); saved("set4.term.blink"); }} testId="set4-term-blink" />
        </SettingRow>
        <SettingRow label={t("set4.term.localEcho")} hint={t("set4.term.localEchoHint")}>
          <Switch label={t("set4.term.localEcho")} checked={localEcho} onChange={(next) => { setLocalEcho(next); saved("set4.term.localEcho"); }} testId="set4-term-local-echo" />
        </SettingRow>
        <SettingRow label={t("set4.term.touchKeys")} hint={t("set4.term.touchKeysHint")}>
          <Switch label={t("set4.term.touchKeys")} checked={touchKeys} onChange={(next) => { setTouchKeys(next); saved("set4.term.touchKeys"); }} testId="set4-term-touchkeys" />
        </SettingRow>
      </SettingsSection>
    </>
  );
}
