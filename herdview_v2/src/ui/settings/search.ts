/*
 * learn-09: what a query does on the Settings page — which rows it names, what a result may say about each row's value,
 * and where a pick lands. A hook, not markup: the results list is drawn in `components/settings/SettingsContent.tsx`,
 * the model (`matchSettings`, `settingValue`) is pure in `lib/client/settings-meta.ts`, and this is the glue the page
 * would otherwise carry twice — desktop scrolls to the row itself, a phone opens the layer on it through the deep link.
 */
import { useMemo, type KeyboardEvent } from "react";
import { PHONE_QUERY_SHELL } from "@/lib/client/breakpoints";
import { settingsLink } from "@/lib/client/back-layers";
import { readPref } from "@/lib/client/prefs";
import { matchSettings, settingValue, type SettingMeta } from "@/lib/client/settings-meta";
import { useT } from "@/lib/i18n";
import { useMediaQuery, usePrefsVersion } from "@/ui/settings/shared";
import { revealSetting, type SettingRevealRequest } from "@/ui/settings/reveal";

export interface SettingSearch {
  /** The rows the query names, best first; empty when the query names none (or is blank). */
  readonly rows: readonly SettingMeta[];
  readonly searching: boolean;
  /** What a result says about the row's value: "On", "Enter", "13 px" — null when the value is not cheap to state. */
  summaryOf(meta: SettingMeta): string | null;
  /** Follow a result: the desk lights the row in place, a phone opens the layer on it. */
  pick(meta: SettingMeta): void;
  /** Enter opens the first result. */
  onFieldKey(event: KeyboardEvent<HTMLInputElement>): void;
}

export function useSettingSearch(args: { query: string; onQuery: (query: string) => void; onTarget: (target: SettingRevealRequest | null) => void }): SettingSearch {
  const { t } = useT();
  const phone = useMediaQuery(PHONE_QUERY_SHELL);
  usePrefsVersion(); // a result states what is stored now, not what it said when the query was typed
  const rows = useMemo(() => matchSettings(args.query), [args.query]);
  const pick = (meta: SettingMeta): void => {
    if (phone) {
      location.hash = settingsLink(meta.section, meta.id);
      return;
    }
    args.onQuery("");
    args.onTarget(revealSetting(meta.id));
  };
  return {
    rows,
    searching: args.query.trim() !== "",
    summaryOf: (meta) => {
      const value = settingValue(meta, readPref(meta.prefKey));
      if (!value) return null;
      if (value.kind === "switch") return t(value.on ? "settings.value.on" : "settings.value.off");
      if (value.kind === "unit") return t(value.unit === "%" ? "settings.value.percent" : "settings.value.px", { n: value.value });
      return t(value.labelKey);
    },
    pick,
    onFieldKey: (event) => {
      if (event.key !== "Enter" || rows.length === 0) return;
      event.preventDefault();
      pick(rows[0]!);
    },
  };
}
