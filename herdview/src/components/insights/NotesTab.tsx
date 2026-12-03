/*
 * Insights › Notes: what you keep about your panes, on this device only — a note thread per pane,
 * a thumbs rating for finished panes, reactions on notices, a status update to paste elsewhere,
 * and a daily digest time (a toast at that time while herdview is open).
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ColorField, CopyAction, NoteThread, NoticeReactions, StatusDraft, ThumbsField, TimeField, type NoteMessage,
} from "@/components/kit/insights";
import { Empty, SectionHeader, Select, toast } from "@/components/kit";
import { usePrefState } from "@/components/settings/shared";
import { statusReport } from "@/lib/client/insights-map";
import { displayTitle } from "@/lib/model";
import { parseJsonList, parseJsonRecord, type InsightsData } from "./useInsights";

type StoredNote = NoteMessage & { pane: string };
type Reactions = { like?: { count: number; active?: boolean }; comment?: { count: number; active?: boolean } };

const isNote = (value: unknown): value is StoredNote => {
  const note = value as Partial<StoredNote> | null;
  return !!note && typeof note.id === "string" && typeof note.pane === "string" && typeof note.text === "string" && typeof note.at === "number";
};
const isThumb = (value: unknown): value is "up" | "down" => value === "up" || value === "down";
const isReactions = (value: unknown): value is Reactions => !!value && typeof value === "object";
/** Notes kept per device; the oldest are dropped past this. */
const MAX_NOTES = 200;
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
  const { state, counts, fleet } = data;
  const [rawNotes, setRawNotes] = usePrefState<string>("insights.notes", "[]");
  const [rawThumbs, setRawThumbs] = usePrefState<string>("insights.thumbs", "{}");
  const [rawReactions, setRawReactions] = usePrefState<string>("insights.reactions", "{}");
  const [digest, setDigest] = usePrefState<string>("insights.digestAt", "");
  const [accent, setAccent] = usePrefState<string>("insights.noteColour", "#2563eb");
  const [chosen, setPane] = useState<string>(() => state.selected ?? "");
  const notes = useMemo(() => parseJsonList(rawNotes, isNote), [rawNotes]);
  const thumbs = useMemo(() => parseJsonRecord(rawThumbs, isThumb), [rawThumbs]);
  const reactions = useMemo(() => parseJsonRecord(rawReactions, isReactions), [rawReactions]);
  const report = statusReport(counts, fleet, new Date());
  const summary = `${counts.working} working, ${counts.waiting} need you, ${counts.done} done.`;
  useDailyDigest(digest, summary);

  const paneOptions = state.terminals.map((terminal) => ({ value: terminal.key, label: displayTitle(terminal, state.metaByKey[terminal.key]) }));
  // Until a pane is chosen (or after the chosen one closed), notes follow the Workbench's pane, else the first.
  const pane = paneOptions.some((option) => option.value === chosen) ? chosen
    : paneOptions.find((option) => option.value === state.selected)?.value ?? paneOptions[0]?.value ?? "";
  const paneLabel = paneOptions.find((option) => option.value === pane)?.label;
  const finished = state.terminals.filter((terminal) => terminal.status?.state === "done");

  const addNote = (text: string): void => {
    const note: StoredNote = { id: `${Date.now()}-${notes.length}`, pane, text, at: Date.now() };
    setRawNotes(JSON.stringify([...notes, note].slice(-MAX_NOTES)));
  };
  const rate = (key: string, value: "up" | "down" | null) => {
    const { [key]: _old, ...rest } = thumbs;
    setRawThumbs(JSON.stringify(value ? { ...rest, [key]: value } : rest));
  };

  return (
    <div className="hv-ins-grid" style={{ "--hv-ins-accent": accent } as CSSProperties}>
      <div className="hv-ins-col hv-ins-col--wide">
        <section className="hv-ins-section hv-ins-notes" aria-label="Notes">
          <SectionHeader as="h3" label="Notes on a pane" count={notes.filter((note) => note.pane === pane).length} />
          {paneOptions.length === 0 ? <Empty message="No panes" text="Notes attach to a pane; open one first." /> : (
            <>
              <div className="hv-ins-toolbar">
                <Select label="Pane" value={pane} options={paneOptions} onChange={setPane} />
                <ColorField label="Note colour" value={accent} onChange={setAccent} />
              </div>
              <NoteThread title={paneLabel ?? pane} notes={notes.filter((note) => note.pane === pane)} onAdd={addNote} />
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
                setRawReactions(JSON.stringify({ ...reactions, [notice.id]: { ...reactions[notice.id], [key]: next } }));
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
