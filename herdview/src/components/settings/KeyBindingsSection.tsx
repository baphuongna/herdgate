/*
 * S2f: the Settings "Key bindings" page — every shortcut in the app, grouped by surface
 * (Global · Terminal · Tabs and splits · Dialogs), one row per shortcut: the chord as a `Kbd`
 * chip, the action, and for the rebindable actions (`key-bindings.ts`) the live chord with
 * Change… and Reset through the shared `BindingRecorder`. The registry is `shortcuts.ts`; this
 * file only lays it out, so the list can never drift from what the app listens for.
 */
import { useCallback, useEffect, useState } from "react";
import { Kbd } from "@tavrix/components/kbd/index";
import "@tavrix/components/kbd/index.css";
import { SectionHeader } from "@/components/kit/SectionHeader";
import "@/styles/kit.css";
import { useT } from "@/lib/i18n";
import { loadBindings, saveBindings, type Binding } from "@/lib/client/key-bindings";
import { subscribePrefs } from "@/lib/client/prefs";
import { SHORTCUTS, SHORTCUT_GROUPS, type ShortcutInfo } from "@/lib/client/shortcuts";
import { BindingRecorder } from "./BindingRecorder";
import { useSaved } from "./shared";

export function KeyBindingsSection() {
  const { t } = useT();
  const saved = useSaved();
  // The live table: the parent store is `s3.bindings`, shared with the composer's own editor.
  const [bindings, setBindings] = useState<Binding[]>(loadBindings);
  const [note, setNote] = useState<string | null>(null);
  // The composer's editor can change the table while this page is open; follow it.
  useEffect(() => subscribePrefs(() => setBindings(loadBindings())), []);
  const update = useCallback((next: Binding[]) => {
    setBindings(next);
    saveBindings(next);
    saved("kb.heading");
  }, [saved]);

  return (
    <div className="hv-s8-card" data-testid="s8-kb-section">
      <SectionHeader as="h3" label={t("kb.heading")} count={SHORTCUTS.length} testId="s8-kb-heading" />
      {SHORTCUT_GROUPS.map((group) => {
        const rows = SHORTCUTS.filter((item) => group.where.includes(item.where));
        return (
          <section key={group.id} className="hv-s8-kb-group" data-group={group.id}>
            <SectionHeader as="h3" label={t(group.labelKey)} count={rows.length} testId={`s8-kb-group-${group.id}`} />
            <ul className="hv-s8-kb-list">
              {rows.map((item) => (
                <ShortcutRow key={item.id} item={item} bindings={bindings} onBindings={update} onNote={setNote} />
              ))}
            </ul>
          </section>
        );
      })}
      {/* One live region: the recorder's refusal while it records, the standing hint otherwise. */}
      <p className="hv-s8-hint" role={note ? "alert" : undefined} data-testid="s8-kb-note" data-note={note ?? undefined}>
        {note ?? t("kb.hint")}
      </p>
    </div>
  );
}

function ShortcutRow({ item, bindings, onBindings, onNote }: {
  item: ShortcutInfo;
  bindings: readonly Binding[];
  onBindings: (next: Binding[]) => void;
  onNote: (note: string | null) => void;
}) {
  const { t } = useT();
  const binding = item.bound ? bindings.find((entry) => entry.action === item.bound) ?? null : null;
  return (
    <li className="hv-s8-kb-row" data-id={item.id} data-bound={item.bound ?? undefined} data-testid={`s8-kb-row-${item.id}`}>
      <span className="hv-s8-kb-chord" data-testid={`s8-kb-chord-${item.id}`}>
        {item.bound
          ? binding
            ? <Kbd keys={binding.chord.split(" ")} />
            : <span className="hv-s8-kb-unset">{t("kb.unset")}</span>
          : <Kbd keys={item.keys} />}
      </span>
      <span className="hv-s8-kb-label">{t(item.labelKey)}</span>
      {item.bound && <BindingRecorder action={item.bound} bindings={bindings} onBindings={onBindings} onNote={onNote} />}
    </li>
  );
}
