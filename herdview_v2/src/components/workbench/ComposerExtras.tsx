"use client";

/*
 * The composer's extra jobs (ticket 07; v1 `chat/Dictation.tsx`, `Attach.tsx`, `CommandMenu.tsx`, `CommandOutcome.tsx`).
 * Every one of them writes INTO THE DRAFT and never sends: dictation inserts a final transcript, attach puts the file
 * beside the terminal (`terminal.put`) then inserts the path the backend answered, a role inserts its command. The
 * logic is the lib's (`speech.ts`, `s7-attach.ts`, `s7-files.ts`, `s7-prefs.ts`); this file only draws it with the
 * base `button`/`badge` and Tailwind tokens (no icon-button). Absent features are absent, not disabled, when the
 * browser lacks them (Firefox has no Web Speech: the dictation button is not rendered there).
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useHost, useSession } from "@/lib/client/hosts";
import { queuedInputCount, subscribeQueuedInput } from "@/lib/client/input-queue";
import {
  ATTACH_MAX_BYTES, attachAvailability, attachInputOf, attachInsertion, formatSize, initialProgress, planAttach, planSummary, progressText,
  type AttachProgress,
} from "@/lib/client/s7-attach";
import { TEMPLATES_BACKEND, fileReadOf, mentionAllowed, pathRefusal, pathVerdict, readAnyPath, readFileParams, templateInsertion, templatesOf, templateUsable, type CommandTemplate } from "@/lib/client/s7-files";
import { knownState, outcomeOf, type OutcomeState } from "@/lib/client/s7-prefs";
import { configureRecognition, dictationAllowed, speechErrorText, speechRecognitionConstructor, transcriptOf, type SpeechRecognitionLike } from "@/lib/client/speech";
import { useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const note = "text-xs text-(--aui-muted)";
const noteClass = note;

/** B07: how many typed things no backend has taken yet. One module-level count, read reactively. */
export function useQueuedCount(): number {
  return useSyncExternalStore(subscribeQueuedInput, queuedInputCount, () => 0);
}

/** F34: dictation into the draft. Only where the browser has Web Speech and the scope is `act`; starts on the click. */
export function DictationButton({ onInsert, scope, disabled }: { onInsert(text: string): void; scope: "read" | "act" | null; disabled?: boolean }) {
  const { t } = useT();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  useEffect(() => { setSupported(speechRecognitionConstructor() !== null); }, []);
  useEffect(() => () => {
    const current = recognition.current;
    recognition.current = null;
    if (!current) return;
    current.onresult = current.onerror = current.onend = current.onstart = null;
    try { current.abort(); } catch { /* already stopped */ }
  }, []);
  if (!supported) return null;
  const allowed = dictationAllowed(scope, supported);
  const start = (): void => {
    const Constructor = speechRecognitionConstructor();
    if (disabled || !allowed || listening || !Constructor) return;
    setError(null);
    const next = configureRecognition(new Constructor());
    recognition.current = next;
    next.onstart = () => setListening(true);
    next.onresult = (event) => {
      const { final, interim: preview } = transcriptOf(event);
      setInterim(preview);
      if (final) onInsert(final);
    };
    next.onerror = (event) => { setError(speechErrorText(event.error)); setInterim(""); };
    next.onend = () => { setListening(false); setInterim(""); if (recognition.current === next) recognition.current = null; };
    try { next.start(); } catch (thrown) { setError(speechErrorText(errorText(thrown))); recognition.current = null; }
  };
  const stop = (): void => { try { recognition.current?.stop(); } catch { /* already stopped */ } };
  return (
    <span className="inline-flex items-center gap-2" data-testid="workbench-dictation">
      <Button type="button" size="sm" variant="secondary" aria-pressed={listening} disabled={disabled || !allowed}
        onClick={() => (listening ? stop() : start())}>
        {listening ? t("cx.dictateStop") : t("cx.dictate")}
      </Button>
      {listening && <span className={note} role="status">{interim || t("cx.listening")}</span>}
      {error && <span role="alert" className="text-xs text-(--aui-danger)">{error}</span>}
    </span>
  );
}

const putPath = (result: unknown): string | null => {
  const path = typeof result === "object" && result !== null ? (result as Record<string, unknown>)["path"] : null;
  return typeof path === "string" && path ? path : null;
};

interface AttachRunDeps {
  terminal: Terminal;
  available: boolean;
  input: RefObject<HTMLInputElement | null>;
  onInsert(text: string): void;
}

/** Reads the chosen files one frame at a time, sends each with `terminal.put`, then inserts the answered paths. */
function useAttachRun({ terminal, available, input, onInsert }: AttachRunDeps) {
  const { t } = useT();
  const session = useHost();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AttachProgress | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const attach = async (list: FileList | null): Promise<void> => {
    if (!list || list.length === 0 || busy || !available) return;
    const files = Array.from(list);
    setError(null); setProgress(null); setSummary(null);
    // The plan is decided before a byte is read: a file that cannot be carried costs no read at all.
    const plan = planAttach(terminal.id, files.map((file) => attachInputOf({ name: file.name, size: file.size, type: file.type })));
    if (!plan.ok) { setError(plan.reason); return; }
    setSummary(planSummary(plan));
    setBusy(true);
    let state = initialProgress(plan);
    setProgress(state);
    try {
      for (let index = 0; index < plan.frames.length; index += 1) {
        const frame = plan.frames[index]!;
        const bytes = new Uint8Array(await files[index]!.arrayBuffer());
        if (bytes.byteLength !== frame.bytes) throw new Error(t("cx.attachChanged", { name: frame.name }));
        const path = putPath(await session.putTerminal(terminal, { name: frame.name, bytes }));
        if (!path) throw new Error(t("cx.attachNoPath", { name: frame.name }));
        state = { ...state, sent: state.sent + 1, bytes: state.bytes + frame.bytes, paths: [...state.paths, path] };
        setProgress(state);
      }
      onInsert(attachInsertion(state.paths));
    } catch (thrown) {
      setError(progressText(state, errorText(thrown)));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return { busy, progress, summary, error, attach };
}

/** F17: attach a file through `terminal.put` (hc only), one frame per file, then insert the answered paths. Never sends. */
export function AttachButton({ terminal, onInsert }: { terminal: Terminal; onInsert(text: string): void }) {
  const { t } = useT();
  const session = useHost();
  const { hello, status, inventory } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const hcOnline = hello?.backends.some((backend) => backend.backend === "hc" && backend.online) ?? false;
  const availability = attachAvailability({ backend: terminal.backend, online: hcOnline && status === "online", scope: hello?.scope ?? null, canAct: session.canAct && inventory.hc === "current" });
  const { busy, progress, summary, error, attach } = useAttachRun({ terminal, available: availability.ok, input, onInsert });

  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="workbench-attach">
      <input ref={input} type="file" multiple hidden aria-label={t("cx.attachAria")} data-testid="workbench-attach-input"
        disabled={!availability.ok || busy} onChange={(event) => void attach(event.target.files)} />
      <Button type="button" size="sm" variant="secondary" disabled={!availability.ok || busy} loading={busy}
        title={availability.ok ? t("cx.attachTitle", { size: formatSize(ATTACH_MAX_BYTES) }) : availability.reason}
        onClick={() => input.current?.click()}>
        {t("cx.attach")}
      </Button>
      {summary && <span className={note} data-testid="workbench-attach-summary">{summary}{progress ? ` · ${progress.sent}/${progress.total}` : ""}</span>}
      {progress && progress.sent > 0 && <span className={note} data-testid="workbench-attach-progress">{progressText(progress)}</span>}
      {error && <span role="alert" className="text-xs text-(--aui-danger)" data-testid="workbench-attach-error">{error}</span>}
      {!availability.ok && <span className={note} data-testid="workbench-attach-unavailable">{availability.reason}</span>}
    </span>
  );
}

/** F16: herdr-core's own role templates (`templates.list`, hc only), read once when the section is looked at. A role fills the draft. */
export function RolesSection({ onInsert }: { onInsert(text: string): void }) {
  const { t } = useT();
  const session = useHost();
  const { hello, status } = useSession();
  const [rows, setRows] = useState<CommandTemplate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const readOnce = useRef(false);
  const hcOnline = hello?.backends.some((backend) => backend.backend === TEMPLATES_BACKEND && backend.online) ?? false;
  const read = useCallback(async (): Promise<void> => {
    setReading(true); setError(null);
    try { setRows(templatesOf(await session.listTemplates())); } catch (thrown) { setError(errorText(thrown)); } finally { setReading(false); }
  }, [session]);
  useEffect(() => {
    if (readOnce.current || !hcOnline || status !== "online") return;
    readOnce.current = true;
    void read();
  }, [hcOnline, status, read]);
  const usable = rows.filter(templateUsable);
  return (
    <div className="grid gap-1.5" data-testid="workbench-roles">
      {!hcOnline ? <p className={`m-0 ${note}`} data-testid="workbench-roles-unavailable">{t("cx.rolesOffline")}</p>
        : rows.length === 0 ? <p className={`m-0 ${note}`}>{reading ? t("cx.rolesReading") : error ?? t("cx.rolesNone")}</p>
        : (
          <ul className="m-0 grid list-none gap-1 p-0">
            {rows.map((template) => <RoleRow key={template.name} template={template} onInsert={onInsert} />)}
          </ul>
        )}
      {error && rows.length > 0 && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{error}</p>}
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="secondary" loading={reading} disabled={!hcOnline} onClick={() => void read()}>
          {usable.length > 0 ? t("cx.checkAgainN", { n: usable.length }) : t("cx.checkAgain")}
        </Button>
        <span className={note}>{t("cx.rolesNote")}</span>
      </div>
    </div>
  );
}

function RoleRow({ template, onInsert }: { template: CommandTemplate; onInsert(text: string): void }) {
  const { t } = useT();
  return (
    <li className="flex flex-wrap items-center gap-2 text-xs" data-template={template.name}>
      <strong>{template.name}</strong><code className="text-(--aui-muted)">{template.command}</code>
      {template.error && <span className="text-(--aui-danger)">{template.error}</span>}
      <Button
        type="button" size="sm" variant="secondary" className="ml-auto"
        disabled={!templateUsable(template)} aria-label={t("cx.insertNamed", { name: template.name })}
        onClick={() => onInsert(templateInsertion(template))}
      >
        {t("cx.insert")}
      </Button>
    </li>
  );
}

/** `$HOME` of the pane's cwd (/home/<name> or /Users/<name>), the root a mention may read without s7.anyPath. */
function paneHome(cwd: string | undefined): string | null {
  const parts = (cwd ?? "").split("/").filter(Boolean);
  if (!cwd?.startsWith("/") || parts.length < 2 || (parts[0] !== "home" && parts[0] !== "Users")) return null;
  return `/${parts[0]}/${parts[1]}`;
}

/**
 * F16, the `@` file read: there is no `file.list`, so this only checks the path the person typed with one one-line
 * `file.read` (a gesture, never per keystroke) and, on "Use path", puts the path into the draft. It never sends.
 */
function useMentionCheck(terminal: Terminal) {
  const { t } = useT();
  const session = useHost();
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const refusal = pathRefusal(pathVerdict(path, { home: paneHome(terminal.cwd), anyPath: readAnyPath() }), path, paneHome(terminal.cwd));
  const check = async (): Promise<void> => {
    if (busy || refusal || !path.trim()) return;
    setBusy(true); setNote(null);
    try {
      const params = readFileParams(path.trim(), { cwd: terminal.cwd, lookup: true });
      const answer = fileReadOf(await session.readFile(path.trim(), { cwd: terminal.cwd, offset: params["offset"] as number, limit: params["limit"] as number }));
      if (!answer) { setNote({ ok: false, text: t("cx.mentionNotFile") }); return; }
      const allowed = mentionAllowed(answer);
      if (!allowed.ok) { setNote({ ok: false, text: allowed.reason }); return; }
      setNote({ ok: true, text: allowed.totalLines ? t("cx.mentionReadableLines", { n: allowed.totalLines }) : t("cx.mentionReadable") });
    } catch (thrown) { setNote({ ok: false, text: errorText(thrown) }); } finally { setBusy(false); }
  };
  return { path, setPath, busy, note, setNote, refusal, check };
}

/** The verdict line under the mention field: a refusal before the check, the read result after it. */
function MentionNotes({ refusal, path, note }: { refusal: string | null | undefined; path: string; note: { ok: boolean; text: string } | null }) {
  return (
    <>
      {(refusal && path.trim()) ? <p className={`m-0 ${noteClass}`}>{refusal}</p> : null}
      {note && (
        <p
          role={note.ok ? "status" : "alert"} data-testid="workbench-mention-note"
          className={`m-0 text-xs ${note.ok ? "text-(--aui-muted)" : "text-(--aui-danger)"}`}
        >
          {note.text}
        </p>
      )}
    </>
  );
}

export function MentionSection({ terminal, onInsert }: { terminal: Terminal; onInsert(text: string): void }) {
  const { t } = useT();
  const { hello } = useSession();
  const { path, setPath, busy, note, setNote, refusal, check } = useMentionCheck(terminal);
  const hcOnline = hello?.backends.some((backend) => backend.backend === TEMPLATES_BACKEND && backend.online) ?? false;
  return (
    <div className="grid gap-1.5" data-testid="workbench-mention">
      <div className="flex items-center gap-2">
        <input
          className="min-w-0 flex-1 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2 py-1 text-xs text-(--aui-ink)"
          aria-label={t("cx.mentionPath")}
          data-testid="workbench-mention-path"
          value={path}
          disabled={!hcOnline || busy}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(event) => { setPath(event.target.value); setNote(null); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void check(); } }}
        />
        <Button
          type="button" size="sm" variant="secondary" loading={busy}
          disabled={!hcOnline || !path.trim() || Boolean(refusal)}
          data-testid="workbench-mention-check" onClick={() => void check()}
        >
          {t("cx.mentionCheck")}
        </Button>
        <Button
          type="button" size="sm" variant="secondary" disabled={!note?.ok} data-testid="workbench-mention-use"
          onClick={() => { onInsert(path.trim()); setPath(""); setNote(null); }}
        >
          {t("cx.mentionUse")}
        </Button>
      </div>
      <MentionNotes refusal={refusal} path={path} note={note} />
      <p className={`m-0 ${noteClass}`}>{hcOnline ? t("cx.mentionHelp") : t("cx.mentionOffline")}</p>
    </div>
  );
}

/** F39: the pane's own reported state beside the composer. No state: no badge, only "No status yet"; never a guessed verdict. */
export function OutcomeRow({ terminal }: { terminal: Terminal }) {
  const { t } = useT();
  const { inventory, snapshotAt, status: connection } = useSession();
  const confirmed = inventory[terminal.backend] === "current" && snapshotAt !== null && connection === "online";
  const current = knownState(terminal.status?.state ?? null);
  const [restedAt, setRestedAt] = useState<number | null>(null);
  const previous = useRef<OutcomeState | null>(null);
  const mounted = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { previous.current = null; setRestedAt(null); mounted.current = Date.now(); }, [terminal.key]);
  useEffect(() => {
    const before = previous.current;
    previous.current = current;
    if (before === "working" && (current === "blocked" || current === "idle" || current === "done")) { setRestedAt(Date.now()); setNow(Date.now()); }
  }, [current]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1_000);
    return () => clearInterval(timer);
  }, []);
  const badge = outcomeOf({ status: terminal.status, confirmed, now, since: confirmed ? now - mounted.current : null, restedAt });
  if (!badge) return <span className={note} data-testid="workbench-outcome-empty" role="status">{t("cx.noStatus")}</span>;
  return (
    <span className="inline-flex items-center gap-2" data-state={badge.state} data-testid={TESTID.workbench.outcome} role="status" title={badge.detail ?? undefined}>
      <Badge tone={badge.tone}>{t(badge.wordKey)}</Badge>
      {badge.detail && <span className={note}>{badge.detail}</span>}
    </span>
  );
}
