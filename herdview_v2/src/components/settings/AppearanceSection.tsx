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

const SIZE_STEP = 5;

interface PrefChoiceProps<Id extends string> {
  readonly label: string;
  readonly value: string;
  readonly ids: readonly Id[];
  readonly optionLabel: (id: Id) => string;
  readonly hint: string;
  readonly onPick: (value: string) => void;
  readonly testId?: string;
}

/** Một hàng chọn (segmented) kèm dòng gợi ý bên dưới. */
function PrefChoice<Id extends string>({ label, value, ids, optionLabel, hint, onPick, testId }: PrefChoiceProps<Id>) {
  return (
    <div data-testid={testId}>
      <SegmentedControl aria-label={label} value={value} onChange={onPick} options={ids.map((id) => ({ value: id, label: optionLabel(id) }))} />
      <p className="mt-1 text-xs text-(--aui-muted)">{hint}</p>
    </div>
  );
}

function LookGroup() {
  const { t } = useT();
  const saved = useSaved();
  const [theme, setTheme] = usePrefState<string>(THEME_KEY, "dark");
  const [density, setDensity] = usePrefState<string>(DENSITY_KEY, "cozy");
  const [style, setStyle] = usePrefState<string>(STYLE_KEY, "tavrix");
  return (
    <Group title={t("set4.general.look")}>
      <PrefChoice
        label={t("theme.label")} value={themeOf(theme)} ids={THEME_PREFS} optionLabel={(id) => t(`theme.${id}`)} hint={t("theme.hint")}
        testId={TESTID.settings.theme} onPick={(value) => { setTheme(value); paintChrome(); saved("theme.label"); }}
      />
      <PrefChoice
        label={t("density.label")} value={densityOf(density)} ids={DENSITIES} optionLabel={(id) => t(`density.${id}`)} hint={t("set4.density.hint")}
        onPick={(value) => { setDensity(value); paintChrome(); saved("density.label"); }}
      />
      <PrefChoice
        label={t("set4.style.label")} value={styleOf(style)} ids={COLOUR_STYLES} optionLabel={(id) => t(`set4.style.${id}`)} hint={t("set4.style.hint")}
        onPick={(value) => { setStyle(value); paintChrome(); saved("set4.style.label"); }}
      />
    </Group>
  );
}

function SizeGroup() {
  const { t } = useT();
  const saved = useSaved();
  const [scale, setScale] = usePrefState<number>(UI_SCALE_KEY, 100);
  return (
    <Group title={t("set4.general.size")} hint={t("set4.general.sizeHint")}>
      <NumberInput
        label={t("set4.general.size")}
        value={uiScaleOf(scale)}
        min={UI_SCALE_MIN}
        max={UI_SCALE_MAX}
        step={SIZE_STEP}
        unit="%"
        onValueChange={(value) => { if (value !== null) { setScale(value); paintChrome(); saved("set4.general.size"); } }}
      />
    </Group>
  );
}

function LanguageGroup() {
  const { t } = useT();
  const saved = useSaved();
  const lang = useLang();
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
  );
}

export function AppearanceSection() {
  return (
    <div className="flex flex-col gap-5">
      <LookGroup />
      <SizeGroup />
      <LanguageGroup />
    </div>
  );
}
