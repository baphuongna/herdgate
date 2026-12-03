/*
 * Settings → Keyboard (§13.5): the touch key row's order (data only — the terminal frame's KeyBar
 * reads the same `s3.keybar` list and draws it; nothing here touches the frame), then every
 * shortcut in the app (`KeyBindingsSection`).
 */
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Row, RowAction, SettingsSection, toast } from "@/components/kit";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, KEY_SPECS, keyAriaName, readKeyBar, toggleKeyBar } from "@/lib/client/keys";
import { moveItem } from "@/lib/client/settings-data";
import { useT } from "@/lib/i18n";
import { KeyBindingsSection } from "./KeyBindingsSection";
import { usePrefState } from "./shared";

export function KeyboardSection() {
  const { t } = useT();
  const [stored, setStored] = usePrefState<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]);
  const keys = readKeyBar(stored);
  const spare = Object.keys(KEY_SPECS).filter((label) => !keys.includes(label));

  const save = (next: string[]) => setStored(readKeyBar(next));
  const remove = (label: string) => {
    // The row is never empty: removing the last key would fall back to the default anyway, so say so.
    if (keys.length <= 1) {
      toast({ tone: "warning", message: t("set4.keys.keepOne") });
      return;
    }
    save(toggleKeyBar(keys, label));
  };

  return (
    <>
      <SettingsSection
        title={t("set4.keys.row")}
        description={t("set4.keys.rowHint")}
        action={(
          <button type="button" className="hv-set4-link" data-testid="set4-keys-reset"
            onClick={() => { save([...DEFAULT_KEY_BAR]); toast({ tone: "ok", message: t("set4.keys.resetDone") }); }}>
            {t("data.reset")}
          </button>
        )}
        testId="set4-keys-row"
      >
        <ol className="hv-set4-keys" aria-label={t("set4.keys.row")} data-testid="set4-keys-list">
          {keys.map((label, index) => (
            <li key={label}>
              <Row
                label={KEY_SPECS[label]?.label ?? label}
                meta={keyAriaName(label) !== (KEY_SPECS[label]?.label ?? label) ? keyAriaName(label) : undefined}
                testId={`set4-key-${index}`}
                actions={(
                  <>
                    <RowAction label={t("set4.keys.up", { key: keyAriaName(label) })} icon={<ArrowUp size={14} aria-hidden="true" />}
                      onSelect={() => save(moveItem(keys, index, -1))} />
                    <RowAction label={t("set4.keys.down", { key: keyAriaName(label) })} icon={<ArrowDown size={14} aria-hidden="true" />}
                      onSelect={() => save(moveItem(keys, index, 1))} />
                    <RowAction label={t("set4.keys.remove", { key: keyAriaName(label) })} icon={<X size={14} aria-hidden="true" />} danger
                      onSelect={() => remove(label)} />
                  </>
                )}
              />
            </li>
          ))}
        </ol>
        {spare.length > 0 && (
          <div className="hv-set4-chips" role="group" aria-label={t("set4.keys.add")}>
            <span className="hv-set4-hint">{t("set4.keys.add")}</span>
            {spare.map((label) => (
              <button key={label} type="button" className="hv-set4-chip" onClick={() => save(toggleKeyBar(keys, label))}
                aria-label={t("set4.keys.addOne", { key: keyAriaName(label) })} data-testid={`set4-key-add-${label}`}>
                + {KEY_SPECS[label]?.label ?? label}
              </button>
            ))}
          </div>
        )}
      </SettingsSection>
      <KeyBindingsSection />
    </>
  );
}
