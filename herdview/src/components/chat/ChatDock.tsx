/*
 * Slice S7a's dock: the row of chat-shell controls beside the pane it belongs to.
 *
 * It is one strip, not a view and not a chat surface: nothing here reads a transcript or claims a
 * result, because neither backend publishes one (see the slice's discovery). What it does own is the
 * draft handoff — a quick reply (F19) and a dictation result (F34) are both insertions into the same
 * draft the composer sends, so a chip or a phrase never becomes a send of its own. The other two rows
 * are reads with a source: the pane's own reported state (F39) and Herdr's agent manifests (F27), and a
 * read-only peek at the pane's terminal (A03).
 *
 * `draft` is the composer's text for the selected pane and `onDraft` writes it back through the same
 * `Drafts` map the composer uses (`src/components/terminal/shared`), so the two never hold two copies.
 */
import { useEffect, useRef, useState } from "react";
import { Bot, Eye } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import type { Drafts } from "@/components/terminal/shared";
import type { Terminal, TerminalMeta } from "@/lib/model.ts";
import { useSession } from "@/lib/client/session.ts";
import { caretAfterInsert, dockedComposerField, insertIntoDraft, outcomeWordOf } from "@/lib/client/s7-prefs.ts";
import { CommandOutcome } from "./CommandOutcome";
import { QuickReplies } from "./QuickReplies";
import { Dictation } from "./Dictation";
import { AgentManifestsButton } from "./AgentManifests";
import { PeekButton } from "./TerminalPeek";
import { AdvancedRow } from "./CommandMenu";
import "@/styles/s7.css";

export function ChatDock({ terminal, meta, drafts }: {
  terminal: Terminal;
  meta?: TerminalMeta;
  drafts: Drafts;
}) {
  const { hello, inventory, selected } = useSession();
  const scope = hello?.scope ?? null;
  const key = terminal.key;
  const draft = drafts.values.get(key) ?? "";
  const [preview, setPreview] = useState("");
  const dock = useRef<HTMLElement>(null);
  // A pane switch starts a clean preview; the draft itself belongs to the pane and stays.
  useEffect(() => setPreview(""), [key]);

  const setDraft = (value: string): void => {
    if (value) drafts.values.set(key, value);
    else drafts.values.delete(key);
    drafts.changed();
  };
  /**
   * Insert into the draft *at the caret* when the composer's field has it, and at the end otherwise.
   * The value is written back through the shared map, so the composer's own field re-renders with it.
   * The field is the docked pane's own (`dockedComposerField`), so a split view never reads or moves
   * the caret of the *other* pane's composer — the first one a document-wide query would find when
   * this pane's bar is closed.
   */
  const insert = (text: string): void => {
    const field = dockedComposerField(dock.current);
    const selection = field && document.activeElement === field && typeof field.selectionStart === "number"
      ? { start: field.selectionStart, end: field.selectionEnd ?? field.selectionStart }
      : undefined;
    setDraft(insertIntoDraft(drafts.values.get(key) ?? "", text, selection));
    const caret = caretAfterInsert(drafts.values.get(key) ?? "", text, selection);
    if (field && document.activeElement === field) {
      queueMicrotask(() => {
        try {
          field.setSelectionRange(caret, caret);
        } catch {
          /* the field is gone: the draft already has the text */
        }
      });
    }
  };

  const readOnly = scope === "read";
  const confirmed = inventory[terminal.backend] === "current";

  return (
    <section ref={dock} className="hv-s7-dock" aria-label="Chat shell">
      <div className="hv-s7-row">
        <span className="hv-s7-row__label">Outcome</span>
        <CommandOutcome terminal={terminal} />
        <span className="hv-s7-note" data-testid="s7-outcome-source">
          From the pane's reported status{confirmed ? "" : ` — the ${terminal.backend} inventory is ${inventory[terminal.backend]}, so nothing is claimed`}.
        </span>
        <span className="ml-auto flex items-center gap-1">
          <PeekButton terminal={terminal} meta={meta} frame={dock.current} />
          <AgentManifestsButton />
        </span>
      </div>

      <QuickReplies
        onInsert={insert}
        note={readOnly ? "Read-only connection: a chip fills the draft, and Send stays blocked." : "A chip fills the draft; it never sends."}
      />

      <div className="hv-s7-row">
        <Dictation onInsert={insert} onPreview={setPreview} scope={scope} />
        {preview && (
          <span className="hv-s7-note" data-testid="s7-dictation-preview">
            <Bot className="size-3" aria-hidden="true" /> hearing: {preview}
          </span>
        )}
        <span className="ml-auto hv-s7-note" data-testid="s7-state">
          <Eye className="size-3" aria-hidden="true" /> pane reports {outcomeWordOf(terminal.status?.state)}
        </span>
      </div>

      <AdvancedRow terminal={terminal} meta={meta} drafts={drafts} insert={insert} setDraft={setDraft} dock={dock} />
    </section>
  );
}
