"use client";

/*
 * Insights > Notes (ticket 09, job 6, D13). Layout borrowed from the base `comment-thread` screen (T3, read, not imported):
 * one composer, then the notes newest first. Dropped: reactions, thumbs, the daily digest (not part of the six jobs).
 * Built from T2: base switch, text-area, select, button; kit ConfirmGate.
 * The switch "Save notes on this device" is ON by default. Turning it off asks first, then deletes the stored notes and keeps
 * what is on screen as memory drafts; turning it on again carries the drafts into prefs. In a share window the switch is
 * disabled and nothing is written (the decision lives in `notes-store.ts`, unchanged).
 * State (where notes live, the composer) lives in `use-notes.ts`.
 */
import { Button } from "@tavrix/components/button";
import { Select } from "@tavrix/components/select";
import { Switch } from "@tavrix/components/switch";
import { TextArea } from "@tavrix/components/text-area";
import { useState, type ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import { consentPref, MAX_NOTES, type StoredNote } from "@/lib/client/notes-store";
import { clearPref } from "@/lib/client/prefs";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import type { InsightsData } from "@/ui/insights/useInsights";
import { Block } from "./parts.tsx";
import { type NoteComposer, NOTES_PREF, type NotesStore, useNoteComposer, useNotesStore } from "./use-notes.ts";

const LEGACY_PREFS = ["insights.thumbs", "insights.reactions"] as const;

interface PaneOption { readonly value: string; readonly label: string }

function NoteRow({ note, label, onDelete }: { note: StoredNote; label: string; onDelete: () => void }): ReactElement {
  const { t } = useT();
  return (
    <li data-testid={TESTID.insights.notesRow} data-key={note.id} data-kind="note" data-health="ok" className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
      <span className="flex min-w-0 flex-col">
        <span className="whitespace-pre-wrap break-words">{note.text}</span>
        <span className="text-xs text-(--aui-muted)">{label} · {new Date(note.at).toLocaleString()}</span>
      </span>
      <Button size="sm" variant="ghost" onClick={onDelete} data-testid={TESTID.insights.notesDelete}>{t("ins9.notes.delete")}</Button>
    </li>
  );
}

interface NotesBlockProps {
  readonly store: NotesStore;
  readonly composer: NoteComposer;
  readonly options: readonly PaneOption[];
  readonly pane: string;
  readonly onPane: (value: string) => void;
}

function NotesBlock({ store, composer, options, pane, onPane }: NotesBlockProps): ReactElement {
  const { t } = useT();
  const { notes, write } = store;
  const labelOf = (key: string): string => options.find((option) => option.value === key)?.label ?? key;
  return (
    <Block title={t("ins9.notes.title")}>
      <div className="flex flex-col gap-3">
        {options.length > 0 ? <Select label={t("ins9.notes.pane")} options={[...options]} value={pane} onChange={onPane} /> : null}
        <TextArea
          aria-label={t("ins9.notes.placeholder")}
          placeholder={t("ins9.notes.placeholder")}
          minRows={2}
          value={composer.text}
          onChange={(event) => composer.setText(event.target.value)}
          data-testid={TESTID.insights.notesInput}
        />
        <div>
          <Button size="sm" onClick={composer.submit} disabled={composer.text.trim() === ""} data-testid={TESTID.insights.notesAdd}>{t("ins9.notes.add")}</Button>
        </div>
      </div>
      {notes.length === 0 ? (
        <p className="text-sm text-(--aui-muted)">{t("ins9.notes.empty")}</p>
      ) : (
        <ul data-testid={TESTID.insights.notesList} className="flex flex-col divide-y divide-(--aui-border) rounded-lg border border-(--aui-border)">
          {[...notes].reverse().map((note) => <NoteRow key={note.id} note={note} label={labelOf(note.pane)} onDelete={() => write(notes.filter((item) => item.id !== note.id))} />)}
        </ul>
      )}
    </Block>
  );
}

function SaveSwitch({ store, onAskOff }: { store: NotesStore; onAskOff: () => void }): ReactElement {
  const { t } = useT();
  const { home, consent, inShareWindow } = store;
  const homeLine = inShareWindow ? t("insights.notes.shareRam") : home === "ram" ? t("insights.notes.ramOnly") : t("insights.notes.savedTo");
  return (
    <div className="flex flex-col gap-1">
      <Switch
        label={t("insights.notes.save")}
        placement="end"
        checked={consent && !inShareWindow}
        disabled={inShareWindow}
        onChange={(event) => (event.target.checked ? store.setConsentRaw(consentPref(true)) : onAskOff())}
        data-testid={TESTID.insights.notesSave}
      />
      <p data-testid={TESTID.insights.notesHome} data-home={home} className="text-xs text-(--aui-muted)">{homeLine}</p>
    </div>
  );
}

export function NotesTab({ data }: { data: InsightsData }) {
  const { t } = useT();
  const { state } = data;
  const store = useNotesStore();
  const [offAsk, setOffAsk] = useState(false);
  const [chosen, setChosen] = useState("");
  const options = state.terminals.map((terminal) => ({ value: terminal.key, label: displayTitle(terminal, state.metaByKey[terminal.key]) }));
  const pane = options.some((option) => option.value === chosen) ? chosen : options.find((option) => option.value === state.selected)?.value ?? options[0]?.value ?? "";
  const composer = useNoteComposer(store, pane);

  const confirmOff = (): void => {
    // The device keeps nothing: the stores are deleted, not emptied. What is on screen stays as memory drafts.
    store.keepAsDrafts();
    clearPref(NOTES_PREF);
    for (const key of LEGACY_PREFS) clearPref(key);
    store.setConsentRaw(consentPref(false));
    setOffAsk(false);
  };

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <SaveSwitch store={store} onAskOff={() => setOffAsk(true)} />
      <NotesBlock store={store} composer={composer} options={options} pane={pane} onPane={setChosen} />
      <ConfirmGate open={offAsk} onOpenChange={setOffAsk} title={t("insights.notes.offTitle")} description={t("insights.notes.offBody")} confirmLabel={t("insights.notes.offConfirm")} danger onConfirm={confirmOff} />
      <ConfirmGate open={composer.pending !== null} onOpenChange={(open) => { if (!open) composer.dismissPending(); }} title={t("insights.notes.fullTitle", { n: MAX_NOTES })} description={t("insights.notes.fullBody")} confirmLabel={t("insights.notes.fullConfirm")} onConfirm={composer.confirmAdd} />
    </div>
  );
}
