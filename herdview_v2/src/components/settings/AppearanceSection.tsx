"use client";

/*
 * Settings > General (ticket 09): theme, density, colour style, interface size and language.
 * Layout borrowed from the base `settings-general` screen (T3, read, not imported): labelled groups, a save toast per change.
 * Built from T2: base segmented-control, select, number-input. The theme write goes through `prefs.ts`; `watchChrome`
 * (mounted by the layer) repaints <html data-theme> at once, and `public/lang-boot.js` (ticket 05) reads the same pref
 * before the first paint on the next load, so a stored light theme never flashes dark.
 * Language: English is the default; picking Vietnamese loads its chunk through `switchLang`.
 */
import { NumberInput } from "@tavrix/components/number-input";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { COLOUR_STYLES, DENSITIES, DENSITY_KEY, densityOf, STYLE_KEY, styleOf, THEME_KEY, THEME_PREFS, themeOf, UI_SCALE_KEY, UI_SCALE_MAX, UI_SCALE_MIN, uiScaleOf } from "@/lib/client/back-layers";
import { useLang, useT, type LangPref, LANG_KEY } from "@/lib/i18n";
import { switchLang } from "@/ui/settings/lang-switch";
import { paintChrome, usePrefState, useSaved } from "@/ui/settings/shared";
import { Group } from "./settings-ui.tsx";

export function AppearanceSection() {
  const { t } = useT();
  const saved = useSaved();
  const lang = useLang();
  const [theme, setTheme] = usePrefState<string>(THEME_KEY, "dark");
  const [density, setDensity] = usePrefState<string>(DENSITY_KEY, "cozy");
  const [style, setStyle] = usePrefState<string>(STYLE_KEY, "tavrix");
  const [scale, setScale] = usePrefState<number>(UI_SCALE_KEY, 100);
  const [langPref] = usePrefState<string>(LANG_KEY, "en");
  const [busy, setBusy] = useState(false);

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
        <div data-testid={TESTID.settings.theme}>
          <SegmentedControl
            aria-label={t("theme.label")}
            value={themeOf(theme)}
            onChange={(value) => { setTheme(value); paintChrome(); saved("theme.label"); }}
            options={THEME_PREFS.map((id) => ({ value: id, label: t(`theme.${id}`) }))}
          />
          <p className="mt-1 text-xs text-(--aui-muted)">{t("theme.hint")}</p>
        </div>
        <div>
          <SegmentedControl
            aria-label={t("density.label")}
            value={densityOf(density)}
            onChange={(value) => { setDensity(value); paintChrome(); saved("density.label"); }}
            options={DENSITIES.map((id) => ({ value: id, label: t(`density.${id}`) }))}
          />
          <p className="mt-1 text-xs text-(--aui-muted)">{t("set4.density.hint")}</p>
        </div>
        <div>
          <SegmentedControl
            aria-label={t("set4.style.label")}
            value={styleOf(style)}
            onChange={(value) => { setStyle(value); paintChrome(); saved("set4.style.label"); }}
            options={COLOUR_STYLES.map((id) => ({ value: id, label: t(`set4.style.${id}`) }))}
          />
          <p className="mt-1 text-xs text-(--aui-muted)">{t("set4.style.hint")}</p>
        </div>
      </Group>
      <Group title={t("set4.general.size")} hint={t("set4.general.sizeHint")}>
        <NumberInput
          label={t("set4.general.size")}
          value={uiScaleOf(scale)}
          min={UI_SCALE_MIN}
          max={UI_SCALE_MAX}
          step={5}
          unit="%"
          onValueChange={(value) => { if (value !== null) { setScale(value); paintChrome(); saved("set4.general.size"); } }}
        />
      </Group>
      <Group title={t("lang.label")} hint={t("lang.hint")}>
        <div data-testid={TESTID.settings.lang} data-lang={lang}>
          <SegmentedControl
            aria-label={t("lang.label")}
            value={langPref === "vi" ? "vi" : langPref === "system" ? "system" : "en"}
            onChange={(value) => void pickLang(value)}
            options={[
              { value: "en", label: t("set4.lang.en"), disabled: busy },
              { value: "vi", label: t("set4.lang.vi"), disabled: busy },
              { value: "system", label: t("lang.system"), disabled: busy },
            ]}
          />
        </div>
      </Group>
    </div>
  );
}
