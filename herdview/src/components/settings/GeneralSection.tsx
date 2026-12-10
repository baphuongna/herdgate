/*
 * Settings → General (§13.5): language, theme, colour style, accent palette, interface size and density. Every
 * value lives in `prefs.ts` (`s8.*`); `paintChrome` applies it to <html> at once, and `watchChrome`
 * (mounted by the shell) keeps it applied app-wide on later loads.
 */
import { useRef } from "react";
import { NumberField, SettingRow, SettingsSection, ToggleGroup, toast } from "@/components/kit";
import {
  DENSITY_KEY, EXPLORER_DEFAULT, STYLE_KEY, EXPLORER_MAX, EXPLORER_MIN, EXPLORER_WIDTH_KEY, THEME_KEY, UI_SCALE_KEY, UI_SCALE_MAX, UI_SCALE_MIN,
  densityOf, explorerWidthOf, parsePalette, readChrome, savePalette, styleOf, themeOf, uiScaleOf, type ColourStyle, type Density, type ThemePref,
} from "@/lib/client/back-layers";
import { setPref } from "@/lib/client/prefs";
import { switchLang } from "./lang-switch";
import { LANG_KEY, useT, type LangPref, type MessageKey } from "@/lib/i18n";
import { errorText, paintChrome, usePrefState, usePrefsVersion, useSaved } from "./shared";

function langOf(value: string): LangPref {
  return value === "en" || value === "vi" ? value : "system";
}

export function GeneralSection() {
  const { t } = useT();
  usePrefsVersion();
  const saved = useSaved();
  const chrome = readChrome();
  const [langPref] = usePrefState<string>(LANG_KEY, "system");
  const [explorer, setExplorer] = usePrefState<number>(EXPLORER_WIDTH_KEY, EXPLORER_DEFAULT);
  const file = useRef<HTMLInputElement>(null);

  /** Each value passes its own validator before it is stored and painted, then says it was saved (§13.5). */
  const write = (key: string, value: string | number, what: MessageKey) => {
    if (key === THEME_KEY) setPref(key, themeOf(value));
    else if (key === STYLE_KEY) setPref(key, styleOf(value));
    else if (key === DENSITY_KEY) setPref(key, densityOf(value));
    else setPref(key, uiScaleOf(value));
    paintChrome();
    saved(what);
  };

  const importPalette = async (chosen: File) => {
    try {
      const parsed = parsePalette(await chosen.text());
      if (!parsed.ok) {
        toast({ tone: "danger", message: t("palette.invalid", { reason: parsed.reason }) });
        return;
      }
      savePalette(parsed.palette);
      paintChrome();
      toast({ tone: "ok", message: t("palette.applied", { name: parsed.palette.name }) });
    } catch (error) {
      toast({ tone: "danger", message: t("set4.error.read", { reason: errorText(error) }) });
    }
  };

  return (
    <>
      <SettingsSection title={t("set4.general.look")} testId="set4-general-look">
        <SettingRow label={t("lang.label")} hint={t("lang.hint")}>
          <ToggleGroup<LangPref>
            label={t("lang.label")}
            value={langOf(langPref)}
            onChange={(next) => void switchLang(next, t, (message) => toast({ tone: "danger", message }))}
            options={[
              { value: "system", label: t("lang.system"), testId: "s8-lang-system" },
              { value: "en", label: t("set4.lang.en"), testId: "s8-lang-en" },
              { value: "vi", label: t("set4.lang.vi"), testId: "s8-lang-vi" },
            ]}
          />
        </SettingRow>
        <SettingRow label={t("theme.label")} hint={t("theme.hint")}>
          <ToggleGroup<ThemePref>
            label={t("theme.label")}
            value={chrome.theme}
            onChange={(next) => write(THEME_KEY, next, "theme.label")}
            testId="s8-theme"
            options={[
              { value: "system", label: t("theme.system"), testId: "s8-theme-system" },
              { value: "light", label: t("theme.light"), testId: "s8-theme-light" },
              { value: "dark", label: t("theme.dark"), testId: "s8-theme-dark" },
            ]}
          />
        </SettingRow>
        <SettingRow label={t("set4.style.label")} hint={t("set4.style.hint")}>
          <ToggleGroup<ColourStyle>
            label={t("set4.style.label")}
            value={chrome.style}
            onChange={(next) => write(STYLE_KEY, next, "set4.style.label")}
            testId="s9-style"
            options={[
              { value: "tavrix", label: t("set4.style.tavrix"), testId: "s9-style-tavrix" },
              { value: "herdview", label: t("set4.style.herdview"), testId: "s9-style-herdview" },
            ]}
          />
        </SettingRow>
        <SettingRow
          label={t("palette.title")}
          hint={chrome.palette ? t("set4.palette.current", { name: chrome.palette.name, n: Object.keys(chrome.palette.tokens).length }) : t("palette.hint")}
        >
          <span className="hv-set4-actions">
            <button type="button" className="hv-set4-btn" onClick={() => file.current?.click()} data-testid="s8-palette-import">
              {t("palette.import")}
            </button>
            {chrome.palette && (
              <button type="button" className="hv-set4-btn" data-testid="s8-palette-reset"
                onClick={() => { savePalette(null); paintChrome(); toast({ tone: "ok", message: t("palette.reset") }); }}>
                {t("palette.reset")}
              </button>
            )}
            <input ref={file} type="file" accept="application/json,.json" hidden data-testid="s8-palette-file"
              onChange={(event) => {
                const chosen = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (chosen) void importPalette(chosen);
              }} />
          </span>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t("set4.general.size")} description={t("set4.general.sizeHint")} testId="set4-general-size">
        <SettingRow label={t("density.label")} hint={t("set4.density.hint")}>
          <ToggleGroup<Density>
            label={t("density.label")}
            value={chrome.density}
            onChange={(next) => write(DENSITY_KEY, next, "density.label")}
            options={[
              { value: "compact", label: t("density.compact"), testId: "s8-density-compact" },
              { value: "cozy", label: t("density.cozy"), testId: "s8-density-cozy" },
            ]}
          />
        </SettingRow>
        <SettingRow label={t("uiScale.label")} hint={t("uiScale.hint")}>
          <NumberField label={t("uiScale.label")} value={chrome.uiScale} min={UI_SCALE_MIN} max={UI_SCALE_MAX} step={5} unit="%"
            onChange={(next) => write(UI_SCALE_KEY, next, "uiScale.label")} testId="s8-ui-scale" />
        </SettingRow>
        <SettingRow label={t("explorerWidth.label")} hint={t("explorerWidth.hint")}>
          <NumberField label={t("explorerWidth.label")} value={explorerWidthOf(explorer)} min={EXPLORER_MIN} max={EXPLORER_MAX} unit="%"
            onChange={(next) => { setExplorer(explorerWidthOf(next)); saved("explorerWidth.label"); }} testId="s8-explorer-width" />
        </SettingRow>
      </SettingsSection>
    </>
  );
}
