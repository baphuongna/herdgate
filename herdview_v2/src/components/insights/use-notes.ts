"use client";

/* Insights > Notes: where the notes live (prefs or memory drafts) and the composer's own state. See NotesTab for the rules. */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  addAfterConfirm, addNote, carryOver, consentOf, isShareWindow, NOTES_SAVE_PREF, notesHome, parseNotes, type StoredNote,
} from "@/lib/client/notes-store";
import { useShareWindow } from "@/lib/client/share-window";
import { usePrefState } from "@/ui/settings/shared";

export const NOTES_PREF = "insights.notes";

export interface NotesStore {
  readonly consent: boolean;
  readonly setConsentRaw: (raw: string) => void;
  readonly inShareWindow: boolean;
  readonly home: ReturnType<typeof notesHome>;
  readonly notes: StoredNote[];
  readonly write: (next: StoredNote[]) => void;
  readonly keepAsDrafts: () => void;
}

export function useNotesStore(): NotesStore {
  const [consentRaw, setConsentRaw] = usePrefState<string>(NOTES_SAVE_PREF, "");
  const consent = consentOf(consentRaw);
  const share = useShareWindow();
  // Unknown yet counts as a share window: nothing is written until the page knows it may.
  const inShareWindow = !share.known || isShareWindow(share.value);
  const home = notesHome(consent, share.known ? share.value : null);
  const [rawNotes, setRawNotes] = usePrefState<string>(NOTES_PREF, "[]");
  const stored = useMemo(() => parseNotes(rawNotes), [rawNotes]);
  const [ramNotes, setRamNotes] = useState<StoredNote[]>([]);

  // When the home changes the content moves with it, before paint: ram -> prefs carries the drafts into what was saved.
  const previousHome = useRef(home);
  useLayoutEffect(() => {
    const from = previousHome.current;
    previousHome.current = home;
    if (from === home) return;
    if (home === "prefs" && from === "ram") setRawNotes(JSON.stringify(carryOver(ramNotes, stored)));
    else if (home === "ram" && from === "prefs" && consent) setRamNotes(stored);
    // Only a change of home moves content.
  }, [home]);

  const write = (next: StoredNote[]): void => {
    if (home === "prefs") setRawNotes(JSON.stringify(next));
    else setRamNotes(next);
  };
  return { consent, setConsentRaw, inShareWindow, home, notes: home === "prefs" ? stored : ramNotes, write, keepAsDrafts: () => setRamNotes(stored) };
}

export interface NoteComposer {
  readonly text: string;
  readonly setText: (text: string) => void;
  readonly pending: StoredNote | null;
  readonly dismissPending: () => void;
  readonly submit: () => void;
  readonly confirmAdd: () => void;
}

export function useNoteComposer(store: NotesStore, pane: string): NoteComposer {
  const { notes, write } = store;
  const [text, setText] = useState("");
  const [pending, setPending] = useState<StoredNote | null>(null);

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
  return { text, setText, pending, dismissPending: () => setPending(null), submit, confirmAdd };
}
