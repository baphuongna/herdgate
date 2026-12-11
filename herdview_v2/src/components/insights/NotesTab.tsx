"use client";

/*
 * Insights > Notes (ticket 09, job 6, D13). Layout borrowed from the base `comment-thread` screen (T3, read, not imported):
 * one composer, then the notes newest first. Dropped: reactions, thumbs, the daily digest (not part of the six jobs).
 * Built from T2: base switch, text-area, select, button; kit ConfirmGate.
 * The switch "Save notes on this device" is ON by default. Turning it off asks first, then deletes the stored notes and keeps
 * what is on screen as memory drafts; turning it on again carries the drafts into prefs. In a share window the switch is
 * disabled and nothing is written (the decision lives in `notes-store.ts`, unchanged).
 */
import { Button } from "@tavrix/components/button";
import { Select } from "@tavrix/components/select";
import { Switch } from "@tavrix/components/switch";
import { TextArea } from "@tavrix/components/text-area";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate } from "@/components/kit";
import {
  addAfterConfirm, addNote, carryOver, consentOf, consentPref, isShareWindow, MAX_NOTES, NOTES_SAVE_PREF, notesHome, parseNotes, type StoredNote,
} from "@/lib/client/notes-store";
import { useShareWindow } from "@/lib/client/share-window";
import { clearPref } from "@/lib/client/prefs";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import { usePrefState } from "@/ui/settings/shared";
import type { InsightsData } from "@/ui/insights/useInsights";
import { Block } from "./parts.tsx";

const NOTES_PREF = "insights.notes";
const LEGACY_PREFS = ["insights.thumbs", "insights.reactions"] as const;

export function NotesTab({ data }: { data: InsightsData }) {
  const { t } = useT();
  const { state } = data;
  const [consentRaw, setConsentRaw] = usePrefState<string>(NOTES_SAVE_PREF, "");
  const consent = consentOf(consentRaw);
  const share = useShareWindow();
  // Unknown yet counts as a share window: nothing is written until the page knows it may.
  const inShareWindow = !share.known || isShareWindow(share.value);
  const home = notesHome(consent, share.known ? share.value : null);
  const [rawNotes, setRawNotes] = usePrefState<string>(NOTES_PREF, "[]");
  const stored = useMemo(() => parseNotes(rawNotes), [rawNotes]);
  const [ramNotes, setRamNotes] = useState<StoredNote[]>([]);
  const [pending, setPending] = useState<StoredNote | null>(null);
  const [offAsk, setOffAsk] = useState(false);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState("");
  const notes = home === "prefs" ? stored : ramNotes;

  // When the home changes the content moves with it, before paint: ram -> prefs carries the drafts into what was saved.
  const previousHome = useRef(home);
  useLayoutEffect(() => {
    const from = previousHome.current;
    previousHome.current = home;
    if (from === home) return;
    if (home === "prefs" && from === "ram") setRawNotes(JSON.stringify(carryOver(ramNotes, stored)));
    else if (home === "ram" && from === "prefs" && consent) setRamNotes(stored);
    // Only a change of home moves content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);

  const write = (next: StoredNote[]): void => {
    if (home === "prefs") setRawNotes(JSON.stringify(next));
    else setRamNotes(next);
  };

  const options = state.terminals.map((terminal) => ({ value: terminal.key, label: displayTitle(terminal, state.metaByKey[terminal.key]) }));
  const pane = options.some((option) => option.value === chosen) ? chosen : options.find((option) => option.value === state.selected)?.value ?? options[0]?.value ?? "";
  const labelOf = (key: string): string => options.find((option) => option.value === key)?.label ?? key;

  const submit = (): void => {
    const body = text.trim();
    if (!body) return;
    const note: StoredNote = { id: `${Date.now()}-${notes.length}`, pane, text: body, at: Date.now() };
    const result = addNote(notes, note);
    // At the cap nothing is written silently: the dialog asks, and only its confirm drops the oldest.
    if (result.full) {
      setPending(note);
      return;
    }
    write(result.notes);
    setText("");
  };
  const confirmAdd = (): void => {
    if (!pending) return;
    write(addAfterConfirm(notes, pending).notes);
    setPending(null);
    setText("");
  };
  const confirmOff = (): void => {
    // The device keeps nothing: the stores are deleted, not emptied. What is on screen stays as memory drafts.
    setRamNotes(stored);
    clearPref(NOTES_PREF);
    for (const key of LEGACY_PREFS) clearPref(key);
    setConsentRaw(consentPref(false));
    setOffAsk(false);
  };

  const homeLine = inShareWindow ? t("insights.notes.shareRam") : home === "ram" ? t("insights.notes.ramOnly") : t("insights.notes.savedTo");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Switch
          label={t("insights.notes.save")}
          placement="end"
          checked={consent && !inShareWindow}
          disabled={inShareWindow}
          onChange={(event) => (event.target.checked ? setConsentRaw(consentPref(true)) : setOffAsk(true))}
          data-testid={TESTID.insights.notesSave}
        />
        <p data-testid={TESTID.insights.notesHome} data-home={home} className="text-xs text-(--aui-muted)">{homeLine}</p>
      </div>

      <Block title={t("ins9.notes.title")}>
        <div className="flex flex-col gap-3">
          {options.length > 0 ? (
            <Select label={t("ins9.notes.pane")} options={options} value={pane} onChange={(value) => setChosen(value)} />
          ) : null}
          <TextArea
            aria-label={t("ins9.notes.placeholder")}
            placeholder={t("ins9.notes.placeholder")}
            minRows={2}
            value={text}
            onChange={(event) => setText(event.target.value)}
            data-testid={TESTID.insights.notesInput}
          />
          <div>
            <Button size="sm" onClick={submit} disabled={text.trim() === ""} data-testid={TESTID.insights.notesAdd}>{t("ins9.notes.add")}</Button>
          </div>
        </div>
        {notes.length === 0 ? (
          <p className="text-sm text-(--aui-muted)">{t("ins9.notes.empty")}</p>
        ) : (
          <ul data-testid={TESTID.insights.notesList} className="flex flex-col divide-y divide-(--aui-border) rounded-lg border border-(--aui-border)">
            {[...notes].reverse().map((note) => (
              <li key={note.id} data-testid={TESTID.insights.notesRow} data-key={note.id} data-kind="note" data-health="ok" className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="whitespace-pre-wrap break-words">{note.text}</span>
                  <span className="text-xs text-(--aui-muted)">{labelOf(note.pane)} · {new Date(note.at).toLocaleString()}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => write(notes.filter((item) => item.id !== note.id))} data-testid={TESTID.insights.notesDelete}>{t("ins9.notes.delete")}</Button>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <ConfirmGate open={offAsk} onOpenChange={setOffAsk} title={t("insights.notes.offTitle")} description={t("insights.notes.offBody")} confirmLabel={t("insights.notes.offConfirm")} danger onConfirm={confirmOff} />
      <ConfirmGate open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }} title={t("insights.notes.fullTitle", { n: MAX_NOTES })} description={t("insights.notes.fullBody")} confirmLabel={t("insights.notes.fullConfirm")} onConfirm={confirmAdd} />
    </div>
  );
}
