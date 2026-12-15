"use client";

/*
 * Settings > General (kit-first ticket 05, sketches/a-set.jpg):
 *   - Grouped row cards matching the sketch:
 *     1. Appearance card: Language (English default, Vietnamese opt-in), Theme (System / Light / Dark), Density (Compact / Cozy)
 *     2. Display card: Colour style & interface size
 * Every preference writes through `prefs.ts`; `watchChrome` repaints `<html data-theme>` live and `lang-boot.js` reads it on next boot.
 */
import { NumberInput } from "@tavrix/components/number-input";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import {
  COLOUR_STYLES,
  DENSITIES,
  DENSITY_KEY,
  densityOf,
  STYLE_KEY,
  styleOf,
  THEME_KEY,
  THEME_PREFS,
  themeOf,
  UI_SCALE_KEY,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  uiScaleOf,
} from "@/lib/client/back-layers";
import { useLang, useT, type LangPref, LANG_KEY } from "@/lib/i18n";
import { CHAT_DISPLAY_LEVELS, chatDisplayOf, CHAT_DISPLAY_DEFAULT, CHAT_DISPLAY_PREF, type ChatDisplay } from "@/lib/client/chat-display";
import { switchLang } from "@/ui/settings/lang-switch";
import { paintChrome, usePrefState, useSaved } from "@/ui/settings/shared";
import { Group, SettingRow } from "./settings-ui.tsx";

const SIZE_STEP = 5;

const CHAT_DISPLAY_LABEL: Record<ChatDisplay, "chatDisplay.full" | "chatDisplay.collapseTools" | "chatDisplay.collapseTurns"> = {
  full: "chatDisplay.full",
  "collapse-tools": "chatDisplay.collapseTools",
  "collapse-turns": "chatDisplay.collapseTurns",
};

export function AppearanceSection() {
  const { t } = useT();
  const saved = useSaved();
  const lang = useLang();
  const [langPref] = usePrefState<string>(LANG_KEY, "en");
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = usePrefState<string>(THEME_KEY, "dark");
  const [density, setDensity] = usePrefState<string>(DENSITY_KEY, "cozy");
  const [displayRaw, setDisplay] = usePrefState<string>(CHAT_DISPLAY_PREF, CHAT_DISPLAY_DEFAULT);
  const display = chatDisplayOf(displayRaw);
  const [style, setStyle] = usePrefState<string>(STYLE_KEY, "tavrix");
  const [scale, setScale] = usePrefState<number>(UI_SCALE_KEY, 100);

  const pickLang = async (value: string): Promise<void> => {
    setBusy(true);
    try {
      const ok = await switchLang(value as LangPref, t, (message) => toast({ tone: "danger", message }));
      if (ok) saved("lang.label");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Group title={t("set4.general.look")}>
        <SettingRow label={t("lang.label")} hint={t("settings.langDefaultHint")} settingId="appearance.language">
          <div data-testid={TESTID.settings.lang} data-lang={lang}>
            <SegmentedControl
              aria-label={t("lang.label")}
              size="sm"
              value={langPref === "vi" ? "vi" : langPref === "system" ? "system" : "en"}
              onChange={(value) => void pickLang(value)}
              options={[
                { value: "en", label: t("set4.lang.en"), disabled: busy },
                { value: "vi", label: t("set4.lang.vi"), disabled: busy },
                { value: "system", label: t("lang.system"), disabled: busy },
              ]}
            />
          </div>
        </SettingRow>

        <SettingRow label={t("theme.label")} hint={t("theme.hint")} settingId="appearance.theme">
          <div data-testid={TESTID.settings.theme}>
            <SegmentedControl
              aria-label={t("theme.label")}
              size="sm"
              value={themeOf(theme)}
              onChange={(value) => {
                setTheme(value);
                paintChrome();
                saved("theme.label");
              }}
              options={THEME_PREFS.map((id) => ({ value: id, label: t(`theme.${id}`) }))}
            />
          </div>
        </SettingRow>

        <SettingRow label={t("density.label")} hint={t("set4.density.hint")} settingId="appearance.density">
          <SegmentedControl
            aria-label={t("density.label")}
            size="sm"
            value={densityOf(density)}
            onChange={(value) => {
              setDensity(value);
              paintChrome();
              saved("density.label");
            }}
            options={DENSITIES.map((id) => ({ value: id, label: t(`density.${id}`) }))}
          />
        </SettingRow>

        {/* learn-04: what the chat shows of each turn; the default is the look before this setting existed. */}
        <SettingRow label={t("chatDisplay.label")} hint={t("chatDisplay.hint")} settingId="appearance.chatDisplay">
          <div data-testid={TESTID.settings.displayLevel}>
            <SegmentedControl
              aria-label={t("chatDisplay.label")}
              size="sm"
              value={display}
              onChange={(value) => {
                setDisplay(value);
                saved("chatDisplay.label");
              }}
              options={CHAT_DISPLAY_LEVELS.map((id) => ({ value: id, label: t(CHAT_DISPLAY_LABEL[id]) }))}
            />
          </div>
        </SettingRow>
      </Group>

      <Group title={t("set4.general.size")} hint={t("set4.general.sizeHint")}>
        <SettingRow label={t("set4.style.label")} hint={t("set4.style.hint")} settingId="appearance.style">
          <SegmentedControl
            aria-label={t("set4.style.label")}
            size="sm"
            value={styleOf(style)}
            onChange={(value) => {
              setStyle(value);
              paintChrome();
              saved("set4.style.label");
            }}
            options={COLOUR_STYLES.map((id) => ({ value: id, label: t(`set4.style.${id}`) }))}
          />
        </SettingRow>

        <SettingRow label={t("set4.general.size")} hint={t("set4.general.sizeHint")} settingId="appearance.uiScale">
          <NumberInput
            aria-label={t("set4.general.size")}
            value={uiScaleOf(scale)}
            min={UI_SCALE_MIN}
            max={UI_SCALE_MAX}
            step={SIZE_STEP}
            unit="%"
            onValueChange={(value) => {
              if (value !== null) {
                setScale(value);
                paintChrome();
                saved("set4.general.size");
              }
            }}
          />
        </SettingRow>
      </Group>
    </div>
  );
}
