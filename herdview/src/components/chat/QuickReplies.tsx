/*
 * F19: quick replies — a list of short strings this device keeps, each a chip that inserts its text into
 * the composer's draft. A chip never sends: the person still presses Send, on the same draft, in the
 * same composer, so a reply is an edit of what will be sent rather than a send of its own.
 *
 * The list is per device (`s7.quickReplies` through prefs.ts) and editable here; an empty list is a
 * real choice, and the editor stays available so a device can get its chips back.
 */
import { useEffect, useId, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { TextArea } from "@confluence/components/text-area/index";
import {
  DEFAULT_QUICK_REPLIES,
  QUICK_REPLY_LIMIT,
  QUICK_REPLY_MAX,
  cleanQuickReplies,
  readQuickReplies,
  subscribeS7Prefs,
  writeQuickReplies,
} from "@/lib/client/s7-prefs.ts";
import "@/styles/s7.css";

/** The device's list, re-read whenever any preference changes (the editor and a second pane share it). */
export function useQuickReplies(): [string[], (next: readonly string[]) => void] {
  const [replies, setReplies] = useState<string[]>(readQuickReplies);
  useEffect(() => {
    const read = (): void => setReplies(readQuickReplies());
    read();
    return subscribeS7Prefs(read);
  }, []);
  return [replies, (next: readonly string[]) => {
    writeQuickReplies(next);
    setReplies(readQuickReplies());
  }];
}

export function QuickReplies({ onInsert, disabled, note, labelId }: {
  /** F19: put the chip's text into the draft. The dock owns the draft; this panel never sends. */
  onInsert(text: string): void;
  /** `scope=read` still inserts — the Send button is what a read connection refuses, not the draft. */
  disabled?: boolean;
  /** A quiet line under the chips (the dock says what a read connection will do with them). */
  note?: string;
  /** The heading that names this group where it is mounted (the sheet's section header). */
  labelId?: string;
}) {
  const [replies, setReplies] = useQuickReplies();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const open = (): void => {
    setDraft(replies.join("\n"));
    setError(null);
    setEditing(true);
  };
  const save = (): void => {
    const next = cleanQuickReplies(draft.split("\n"));
    // A list that cleans down to nothing is a list the person emptied on purpose.
    if (next.length === 0 && draft.trim() !== "") {
      setError(`Use at most ${QUICK_REPLY_LIMIT} replies of ${QUICK_REPLY_MAX} characters; one per line.`);
      return;
    }
    writeQuickReplies(next);
    setReplies(readQuickReplies());
    setEditing(false);
    setError(null);
  };

  return (
    <div className="hv-s7-row" data-testid="s7-quick-replies">
      {replies.length === 0 && !editing ? (
        <span className="hv-s7-note">No quick replies on this device.</span>
      ) : null}
      {replies.length > 0 && (
        <span className="hv-s7-row" role="group" aria-labelledby={labelId ?? `${id}-label`}>
          {replies.map((reply) => (
            <button
              key={reply}
              type="button"
              className="hv-s7-chip"
              title={reply}
              data-quick-reply={reply}
              disabled={disabled}
              onClick={() => onInsert(reply)}
            >
              <span className="hv-s7-chip__text">{reply}</span>
            </button>
          ))}
        </span>
      )}
      <Button size="sm" variant="ghost" icon={<Pencil className="size-3" aria-hidden="true" />} onClick={() => (editing ? setEditing(false) : open())}>
        {editing ? "Close editor" : "Edit replies"}
      </Button>
      {replies.length > 0 && !editing && (
        <Button
          size="sm"
          variant="ghost"
          aria-label="Reset quick replies to the default set"
          icon={<Trash2 className="size-3" aria-hidden="true" />}
          onClick={() => {
            writeQuickReplies(DEFAULT_QUICK_REPLIES);
            setReplies(readQuickReplies());
          }}
        >
          Defaults
        </Button>
      )}
      {note && <p className="hv-s7-note">{note}</p>}
      {editing && (
        <div className="flex w-full flex-col gap-1.5">
          <TextArea
            aria-label="Quick replies, one per line"
            minRows={3}
            maxRows={8}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            hint={`One per line, at most ${QUICK_REPLY_LIMIT} replies of ${QUICK_REPLY_MAX} characters.`}
            error={error ?? undefined}
          />
          <div className="hv-s7-row">
            <Button size="sm" variant="primary" onClick={save}>
              Save replies
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setError(null); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
