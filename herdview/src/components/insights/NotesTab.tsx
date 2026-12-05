/*
 * Insights › Notes: what you keep about your panes — a note thread per pane, a thumbs rating for
 * finished panes, reactions on notices, a status update to paste elsewhere, and a daily digest time.
 *
 * D13 — where they live. Nothing of yours is written to this device until the switch "Lưu ghi chú trên
 * thiết bị này" is turned on (it is off by default): until then notes, ratings and reactions are drafts
 * in memory, lost on reload, and the tab says so. In a share window (`readShareExpiry()` ≠ none) they
 * are always memory-only — everyone viewing shares one store of the origin. At 200 notes a new one asks
 * before the oldest is dropped (`notes-store.ts` holds the rules; this file only wires them).
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ColorField, CopyAction, NoteThread, NoticeReactions, StatusDraft, ThumbsField, TimeField,
} from "@/components/kit/insights";
import { ConfirmDialog, Empty, SectionHeader, Select, Switch, toast } from "@/components/kit";
import { usePrefState } from "@/components/settings/shared";
import { statusReport } from "@/lib/client/insights-map";
import { addAfterConfirm, addNote, clampNotes, consentOf, isShareWindow, MAX_NOTES, NOTES_SAVE_PREF, notesHome, parseNotes, type StoredNote } from "@/lib/client/notes-store";
import { useShareWindow } from "@/lib/client/share-window";
import { useT } from "@/lib/i18n";
import { displayTitle } from "@/lib/model";
import { parseJsonRecord, type InsightsData } from "./useInsights";

type Thumbs = Record<string, "up" | "down">;
type Reactions = Record<string, { like?: { count: number; active?: boolean }; comment?: { count: number; active?: boolean } }>;

const isThumb = (value: unknown): value is "up" | "down" => value === "up" || value === "down";
const isReactions = (value: unknown): value is NonNullable<Reactions[string]> => !!value && typeof value === "object";
const DIGEST_FIRED = "insights.digestFired";

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast({ tone: "ok", message: "Copied the status update" });
  } catch (error) {
    // The clipboard needs a secure context and focus; say so instead of failing silently.
    toast({ tone: "warning", message: `Could not copy: ${error instanceof Error ? error.message : String(error)}` });
  }
}

/** Fires one toast a day at `time` (HH:MM) while the page is open. */
function useDailyDigest(time: string, summary: string): void {
  const [fired, setFired] = usePrefState<string>(DIGEST_FIRED, "");
  useEffect(() => {
    if (!/^\d{2}:\d{2}$/.test(time)) return;
    const check = () => {
      const at = new Date();
      const today = at.toDateString();
      const hhmm = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
      if (hhmm < time || fired === today) return;
      setFired(today);
      toast({ tone: "info", message: `Daily digest: ${summary}`, duration: 10_000 });
    };
    check();
    const every = window.setInterval(check, 30_000);
    return () => window.clearInterval(every);
  }, [time, summary, fired, setFired]);
}

export function NotesTab({ data }: { data: InsightsData }) {
  const { t } = useT();
  const { state, counts, fleet } = data;
  const [consentRaw, setConsentRaw] = usePrefState<string>(NOTES_SAVE_PREF, "");
  const consent = consentOf(consentRaw);
  const share = useShareWindow();
  // Unknown yet counts as a share window: nothing is written until the page knows it may.
  const inShareWindow = !share.known || isShareWindow(share.value);
  const home = notesHome(consent, share.known ? share.value : null);
  const [rawNotes, setRawNotes] = usePrefState<string>("insights.notes", "[]");
  const [rawThumbs, setRawThumbs] = usePrefState<string>("insights.thumbs", "{}");
  const [rawReactions, setRawReactions] = usePrefState<string>("insights.reactions", "{}");
  const [ramNotes, setRamNotes] = useState<StoredNote[]>([]);
  const [ramThumbs, setRamThumbs] = useState<Thumbs>({});
  const [ramReactions, setRamReactions] = useState<Reactions>({});
  const [pending, setPending] = useState<StoredNote | null>(null);
  const [digest, setDigest] = usePrefState<string>("insights.digestAt", "");
  const [accent, setAccent] = usePrefState<string>("insights.noteColour", "#2563eb");
  const [chosen, setPane] = useState<string>(() => state.selected ?? "");
  const storedNotes = useMemo(() => parseNotes(rawNotes), [rawNotes]);
  const notes = home === "prefs" ? storedNotes : ramNotes;
  const thumbs = useMemo(() => home === "prefs" ? parseJsonRecord(rawThumbs, isThumb) : ramThumbs, [home, rawThumbs, ramThumbs]);
  const reactions = useMemo(() => home === "prefs" ? parseJsonRecord(rawReactions, isReactions) : ramReactions, [home, rawReactions, ramReactions]);
  const report = statusReport(counts, fleet, new Date());
  const summary = `${counts.working} working, ${counts.waiting} need you, ${counts.done} done.`;
  useDailyDigest(digest, summary);

  // One place decides where a write goes, so a note, a rating and a reaction never split between homes.
  const writeNotes = (next: StoredNote[]): void => { if (home === "prefs") setRawNotes(JSON.stringify(next)); else setRamNotes(next); };
  const writeThumbs = (next: Thumbs): void => { if (home === "prefs") setRawThumbs(JSON.stringify(next)); else setRamThumbs(next); };
  const writeReactions = (next: Reactions): void => { if (home === "prefs") setRawReactions(JSON.stringify(next)); else setRamReactions(next); };
  const setConsent = (on: boolean): void => {
    setConsentRaw(on ? "1" : "");
    if (on) {
      // The drafts on screen become the saved notes (within the cap); the switch does not hide them.
      setRawNotes(JSON.stringify(clampNotes(ramNotes)));
      setRawThumbs(JSON.stringify(ramThumbs));
      setRawReactions(JSON.stringify(ramReactions));
    } else {
      // Consent withdrawn: the device keeps nothing of this. What was saved stays on screen as drafts.
      setRamNotes(storedNotes);
      setRamThumbs(parseJsonRecord(rawThumbs, isThumb));
      setRamReactions(parseJsonRecord(rawReactions, isReactions));
      setRawNotes("[]");
      setRawThumbs("{}");
      setRawReactions("{}");
    }
  };

  const paneOptions = state.terminals.map((terminal) => ({ value: terminal.key, label: displayTitle(terminal, state.metaByKey[terminal.key]) }));
  // Until a pane is chosen (or after the chosen one closed), notes follow the Workbench's pane, else the first.
  const pane = paneOptions.some((option) => option.value === chosen) ? chosen
    : paneOptions.find((option) => option.value === state.selected)?.value ?? paneOptions[0]?.value ?? "";
  const paneLabel = paneOptions.find((option) => option.value === pane)?.label;
  const finished = state.terminals.filter((terminal) => terminal.status?.state === "done");

  const onAddNote = (text: string): void => {
    const note: StoredNote = { id: `${Date.now()}-${notes.length}`, pane, text, at: Date.now() };
    const result = addNote(notes, note);
    // At the cap nothing is written silently: the dialog asks, and only its confirm drops the oldest.
    if (result.full) { setPending(note); return; }
    writeNotes(result.notes);
  };
  const confirmAdd = (): void => {
    if (!pending) return;
    writeNotes(addAfterConfirm(notes, pending).notes);
    setPending(null);
  };
  const rate = (key: string, value: "up" | "down" | null) => {
    const { [key]: _old, ...rest } = thumbs;
    writeThumbs(value ? { ...rest, [key]: value } : rest);
  };

  return (
    <div className="hv-ins-grid" style={{ "--hv-ins-accent": accent } as CSSProperties}>
      <div className="hv-ins-col hv-ins-col--wide">
        <section className="hv-ins-section hv-ins-notes" aria-label="Notes">
          <SectionHeader as="h3" label="Notes on a pane" count={notes.filter((note) => note.pane === pane).length} />
          <div className="hv-ins-consent" data-testid="ins-notes-consent">
            <Switch label={t("insights.notes.save")} checked={consent && !inShareWindow} onChange={setConsent} showLabel disabled={inShareWindow} testId="ins-notes-save" />
            <span className="hv-ins-note" role="status" data-testid="ins-notes-home" data-home={home}>
              {inShareWindow ? t("insights.notes.shareRam") : home === "ram" ? t("insights.notes.ramOnly") : t("insights.notes.savedTo")}
            </span>
          </div>
          <ConfirmDialog open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }}
            title={t("insights.notes.fullTitle", { n: MAX_NOTES })} description={t("insights.notes.fullBody")}
            confirmLabel={t("insights.notes.fullConfirm")} onConfirm={confirmAdd} testId="ins-notes-full" />
          {paneOptions.length === 0 ? <Empty message="No panes" text="Notes attach to a pane; open one first." /> : (
            <>
              <div className="hv-ins-toolbar">
                <Select label="Pane" value={pane} options={paneOptions} onChange={setPane} />
                <ColorField label="Note colour" value={accent} onChange={setAccent} />
              </div>
              <NoteThread title={paneLabel ?? pane} notes={notes.filter((note) => note.pane === pane)} onAdd={onAddNote} />
            </>
          )}
        </section>
        <section className="hv-ins-section" aria-label="Status update">
          <SectionHeader as="h3" label="Status update" />
          <StatusDraft report={report} counts={summary} onCopy={(text) => void copyText(text)} />
          <div className="hv-ins-report">
            <pre className="hv-ins-report__text">{report}</pre>
            <CopyAction text={report} label="Copy the status update" />
          </div>
        </section>
      </div>
      <div className="hv-ins-col">
        <section className="hv-ins-section" aria-label="Finished panes">
          <SectionHeader as="h3" label="How did it go?" count={finished.length} />
          {finished.length === 0 ? <Empty message="Nothing finished yet" /> : finished.map((terminal) => (
            <div key={terminal.key} className="hv-ins-rate">
              <span className="hv-ins-rate__name">{displayTitle(terminal, state.metaByKey[terminal.key])}</span>
              <ThumbsField value={thumbs[terminal.key] ?? null} onChange={(value) => rate(terminal.key, value)} />
            </div>
          ))}
        </section>
        <section className="hv-ins-section" aria-label="Notices">
          <SectionHeader as="h3" label="Notices" count={state.notices.length} />
          {state.notices.length === 0 ? <Empty message="No notices" /> : state.notices.map((notice) => (
            <div key={notice.id} className="hv-ins-notice">
              <strong>{notice.title}</strong>
              <span>{notice.text}</span>
              <NoticeReactions reactions={reactions[notice.id] ?? {}} onReact={(key, next) => {
                writeReactions({ ...reactions, [notice.id]: { ...reactions[notice.id], [key]: next } });
              }} />
            </div>
          ))}
        </section>
        <section className="hv-ins-section" aria-label="Daily digest">
          <SectionHeader as="h3" label="Daily digest" />
          <TimeField label="Show a digest at" hint="A toast with today's counts, while herdview is open." value={digest || null} onChange={(value) => setDigest(value ?? "")} />
        </section>
      </div>
    </div>
  );
}
