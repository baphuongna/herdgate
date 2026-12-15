/*
 * learn-09: the Settings search results, drawn as one grouped card — the kit `badge` for the section, the row's label, and
 * a value summary on the right when `settingValue` says one cheaply (K4: the same card shape a section's rows sit in, not a
 * new primitive). It lives in `src/ui/settings` beside the search hook so `components/settings/SettingsContent.tsx` holds
 * the shape of the page and no list-drawing of its own.
 */
import { Badge } from "@tavrix/components/badge";
import type { SettingMeta } from "@/lib/client/settings-meta";
import { useT } from "@/lib/i18n";
import { TESTID } from "../../../scripts/testids.ts";

export function SettingResults({
  query,
  rows,
  sectionLabel,
  summaryOf,
  onPick,
}: {
  readonly query: string;
  readonly rows: readonly SettingMeta[];
  readonly sectionLabel: (section: SettingMeta["section"]) => string;
  readonly summaryOf: (meta: SettingMeta) => string | null;
  readonly onPick: (meta: SettingMeta) => void;
}) {
  const { t } = useT();
  return (
    <>
      {/* The count is the live region: "0 settings" is the answer to a query that names none, and the page says no more. */}
      <div role="status" className="flex flex-col gap-1">
        <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("settings.search.row", { n: rows.length })}</p>
        {rows.length === 0 ? <p className="text-(length:--aui-text-13) text-(--aui-text)">{t("settings.noMatch", { q: query })}</p> : null}
      </div>
      {rows.length === 0 ? null : (
        <div className="flex flex-col divide-y divide-(--aui-border) overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
          {rows.map((meta) => {
            const summary = summaryOf(meta);
            return (
              <button
                key={meta.id}
                type="button"
                data-testid={TESTID.settings.result}
                data-setting-id={meta.id}
                onClick={() => onPick(meta)}
                className="flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
              >
                <span className="min-w-0 flex-1 truncate text-(length:--aui-text-13) text-(--aui-ink)">{t(meta.labelKey)}</span>
                <Badge>{sectionLabel(meta.section)}</Badge>
                {summary ? <span className="shrink-0 text-(length:--aui-text-12) text-(--aui-text)">{summary}</span> : null}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
