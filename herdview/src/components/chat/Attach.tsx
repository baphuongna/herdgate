/*
 * F17: attach a file to the docked pane's program, through herdr-core's `terminal.put`.
 *
 * The whole design follows from two lines of the schema. `terminal.put {terminal, name, data}` takes the
 * file's bytes as base64 — "at most 8 MB raw" — and its description ends "Types nothing: paste the path
 * yourself." So this panel does exactly that and no more: it reads the chosen file **after** the person
 * picked it (a gesture, never on render), plans one frame per file, sends them one at a time with the
 * progress the session reports, and then inserts the paths the backend answered into the draft. It never
 * sends a prompt, and it never pretends a file over one frame's capacity can be joined from parts — the
 * method has no append, so `s7-attach.ts` refuses it with the file's size instead.
 *
 * The read itself is the browser's: `File.arrayBuffer()` on the object the person selected. Nothing is
 * uploaded anywhere else, and nothing is kept once the frames are sent.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { Paperclip } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import { Button } from "@tavrix/components/button/index";
import { useHost, useSession } from "@/lib/client/hosts.ts";
import {
  ATTACH_MAX_BYTES,
  ATTACH_NOTE,
  ATTACH_NOTE_EN,
  attachAvailability,
  attachInputOf,
  attachInsertion,
  formatSize,
  initialProgress,
  planAttach,
  planSummary,
  progressText,
  type AttachProgress,
} from "@/lib/client/s7-attach.ts";
import type { Terminal } from "@/lib/model.ts";
import { errorText } from "@/components/terminal/shared";
import "@/styles/s7b.css";

export interface AttachProps {
  terminal: Terminal;
  /** The same insertion handoff the dock's chips use: paths into the draft, never a send. */
  onInsert(text: string): void;
}

/** The `PutResult` path an answer carries, or null when the backend answered something else. */
function putPath(result: unknown): string | null {
  if (typeof result !== "object" || result === null) return null;
  const path = (result as Record<string, unknown>)["path"];
  return typeof path === "string" && path ? path : null;
}

export function AttachButton({ terminal, onInsert }: AttachProps) {
  const session = useHost();
  const { hello, status, inventory } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<AttachProgress | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const hcOnline = hello?.backends.some((backend) => backend.backend === "hc" && backend.online) ?? false;
  const availability = attachAvailability({
    backend: terminal.backend,
    online: hcOnline && status === "online",
    scope: hello?.scope ?? null,
    canAct: session.canAct && inventory.hc === "current",
  });
  const readOnly = (hello?.scope ?? null) === "read";

  const attach = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0 || busy || !availability.ok) return;
    setError(null);
    setProgress(null);
    setSummary(null);
    const inputs = Array.from(files).map((file) => attachInputOf({ name: file.name, size: file.size, type: file.type }));
    // The plan is decided before a byte is read, so a file that cannot be carried costs no read at all.
    const plan = planAttach(terminal.id, inputs);
    if (!plan.ok) {
      setError(plan.reason);
      return;
    }
    setSummary(planSummary(plan));
    setBusy(true);
    let state = initialProgress(plan);
    setProgress(state);
    try {
      for (let index = 0; index < plan.frames.length; index++) {
        const frame = plan.frames[index]!;
        const file = Array.from(files)[index]!;
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength !== frame.bytes) {
          throw new Error(`${frame.name} changed size while it was being read (${frame.bytes} → ${bytes.byteLength} bytes); nothing further was sent.`);
        }
        const answer = await session.putTerminal(terminal, { name: frame.name, bytes });
        const path = putPath(answer);
        if (!path) throw new Error(`terminal.put answered without a path for ${frame.name}; nothing further was sent.`);
        state = { ...state, sent: state.sent + 1, bytes: state.bytes + frame.bytes, paths: [...state.paths, path] };
        setProgress(state);
      }
      // The paths are the backend's own answers, inserted at the caret: never a send.
      onInsert(attachInsertion(state.paths));
    } catch (thrown) {
      setError(progressText(state, errorText(thrown)));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <span className="hv-s7b-attach" data-testid="s7b-attach">
      <input
        ref={input}
        id={`${id}-file`}
        type="file"
        multiple
        className="hv-s7b-attach__input"
        aria-label="Attach a file to this terminal"
        disabled={!availability.ok || busy}
        onChange={(event) => void attach(event.target.files)}
      />
      <Button
        size="sm"
        variant="ghost"
        disabled={!availability.ok || busy}
        loading={busy}
        icon={<Paperclip className="size-3" aria-hidden="true" />}
        title={availability.ok ? `Put a file beside the terminal (at most ${formatSize(ATTACH_MAX_BYTES)})` : availability.reason}
        onClick={() => input.current?.click()}
      >
        Attach{readOnly ? " (read only)" : ""}
      </Button>
      {summary && (
        <span className="hv-s7-note" data-testid="s7b-attach-summary">
          {summary}
          {progress ? ` · ${progress.sent}/${progress.total}` : ""}
        </span>
      )}
      {progress && progress.total > 1 && (
        <Badge size="sm" tone={progress.sent === progress.total ? "success" : "info"}>
          {progress.sent}/{progress.total}
        </Badge>
      )}
      {profile(progress)}
      {error && <p className="hv-s7-error" role="alert" data-testid="s7b-attach-error">{error}</p>}
      {!availability.ok && <span className="hv-s7-note" data-testid="s7b-attach-unavailable">{availability.reason}</span>}
      {/* UX3: the two long vi+en sentences fold to one truncated line with a "more" affordance —
          a native <details>, so no script and no focus to manage; the full text stays in the DOM
          (the same testid) for whoever opens it. */}
      <details className="hv-s7-fold hv-s7b-attach__note" data-testid="s7b-attach-note">
        <summary className="hv-s7-fold__summary">
          <span className="hv-s7-fold__line">{ATTACH_NOTE}</span>
        </summary>
        <p className="hv-s7-note">{ATTACH_NOTE}</p>
        <p className="hv-s7-note" lang="en">{ATTACH_NOTE_EN}</p>
      </details>
    </span>
  );
}

/** The one-line progress a person can read, kept out of the JSX so the wording is testable by reading. */
function profile(progress: AttachProgress | null): ReactNode {
  if (!progress || progress.sent === 0) return null;
  return (
    <span className="hv-s7-note" data-testid="s7b-attach-progress">
      {progressText(progress)}
    </span>
  );
}

