/* The interactive composer for Herdr TUI panes (and the optional prompt bar for hc terminals). */
import { type Drafts, type SendMode, QUICK_KEYS, EXTRA_KEYS, errorText } from "./shared";
import { useRef, useState } from "react";
import { Bot, Send, ClipboardPaste, Terminal as TerminalIcon } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import { Button } from "@confluence/components/button/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { Kbd } from "@confluence/components/kbd/index";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import { TextArea } from "@confluence/components/text-area/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import type { QueuedInput } from "@/lib/client/input-queue";

/** Interactive composer for Herdr TUI panes (and optional multi-line prompt bar for hc terminals). */
export function TerminalComposer({ terminal, meta, canAct, drafts, enqueue }: {
  terminal: Terminal; meta?: TerminalMeta; canAct: boolean; drafts: Drafts;
  enqueue?: (item: QueuedInput) => Promise<void>;
}) {
  const hasAgent = Boolean(meta?.agentName || (terminal.status && terminal.status.state !== "unknown"));
  const blocked = terminal.backend === "tui" && terminal.status?.state === "blocked";
  const [choice, setChoice] = useState<{ mode: SendMode; blocked: boolean } | null>(null);
  // Don't carry a previous command/prompt selection into a different reply context.
  if (choice && choice.blocked !== blocked) setChoice(null);
  const chosenMode = choice?.blocked === blocked ? choice.mode : undefined;
  const mode = blocked ? chosenMode === "shell" ? "shell" : null
    : hasAgent && terminal.backend === "tui" ? chosenMode ?? "agent" : "shell";
  const key = terminal.key;
  const draft = drafts.values.get(key) ?? "";
  const setDraft = (value: string) => {
    if (value) drafts.values.set(key, value);
    else drafts.values.delete(key);
    drafts.changed();
  };
  const [moreKeys, setMoreKeys] = useState(false);
  const pending = drafts.pending.get(key) ?? null;
  const [sendError, setSendError] = useState<string | null>(null);
  const composing = useRef(false);
  const { hello, syncStatus } = useSession();

  const run = async (kind: "draft" | "keys", send: () => Promise<void>): Promise<void> => {
    if (!canAct || !session.canAct || drafts.pending.has(key) || composing.current) return;
    drafts.pending.set(key, kind);
    drafts.changed();
    setSendError(null);
    try {
      await send();
    } catch (err) {
      setSendError(errorText(err));
    } finally {
      drafts.pending.delete(key);
      drafts.changed();
    }
  };
  const sendNow = (submit = true): void => {
    if (!mode || !draft || (mode === "agent" && !draft.trim())) return;
    void run("draft", async () => {
      if (enqueue) {
        if (mode === "agent") await enqueue({ kind: "text", text: draft, asAgentPrompt: true });
        else await enqueue(submit ? { kind: "paste", text: draft, submit: true } : { kind: "paste", text: draft });
      } else {
        // hc composer RPCs are separate sends, with no ordering guarantee relative to the attach stream.
        await session.sendPromptOrText(terminal, draft, { asAgentPrompt: mode === "agent", submit });
      }
      if (drafts.values.get(key) === draft) setDraft("");
    });
  };
  const sendKeys = (keys: string[]) => void run("keys", () =>
    enqueue ? enqueue({ kind: "keys", keys }) : session.sendKeys(terminal, keys));

  if (hello?.scope === "read" && !draft && !pending && !sendError) {
    return (
      <div className="flex items-center justify-between gap-2 border-t border-(--aui-border) bg-(--hv-rail) px-3 py-1.5 text-xs text-(--aui-muted)">
        <span>Read-only session (`scope: read`) — terminal size and focus stay untouched.</span>
        <Badge size="sm">observe</Badge>
      </div>
    );
  }

  const modeOptions: SegmentOption<SendMode | "choose">[] = [
    { value: "agent", label: `Agent (${meta?.agentName ?? "prompt"})`, disabled: blocked, icon: <Bot className="size-3" aria-hidden="true" /> },
    { value: "shell", label: "Shell Text", icon: <TerminalIcon className="size-3" aria-hidden="true" /> },
  ];

  return (
    <div className="hv-terminal-composer flex flex-col gap-2 border-t border-(--aui-border) bg-(--hv-rail) p-2.5" aria-label="Terminal input">
      {!canAct && <p className="m-0 text-xs text-(--aui-muted)">{hello?.scope === "read" ? "Read-only session" : syncStatus === "syncing" ? "Synchronizing… input paused" : "Input paused until the session is synchronized"}</p>}
      {blocked && (
        <div className="flex items-center gap-2 rounded-(--aui-radius-sm) border border-(--aui-warning)/35 bg-(--aui-warning-soft) px-2.5 py-1.5 text-xs text-(--aui-warning)">
          <Bot className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{mode ? "Agent waiting · replying in the pane" : "Agent waiting · choose Shell Text or a key to reply"}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {hasAgent && terminal.backend === "tui" && (
          <SegmentedControl
            aria-label="Input delivery mode"
            size="sm"
            variant="tray"
            options={modeOptions}
            value={mode ?? "choose"}
            onChange={(next) => { if (next !== "choose") setChoice({ mode: next, blocked }); }}
            disabled={!canAct || pending !== null}
          />
        )}
        <div className="hv-terminal-keys" aria-label="Keys sent to the pane" role="group">
          {QUICK_KEYS.map((k) => (
            <Button
              key={k.label}
              size="sm"
              variant="secondary"
              disabled={!canAct || pending !== null}
              onClick={() => sendKeys(k.keys)}
            >
              {k.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" aria-label="More terminal keys" aria-expanded={moreKeys} onClick={() => setMoreKeys((value) => !value)}>⋯</Button>
        </div>
        <span className="ml-auto hidden items-center gap-1 text-[11px] text-(--aui-muted) sm:inline-flex">
          <Kbd keys={["mod", "enter"]} /> send
        </span>
      </div>

      {moreKeys && <div className="hv-terminal-keys" role="group" aria-label="Extra terminal keys">
        {EXTRA_KEYS.map((k) => <Button key={k.label} size="sm" variant="secondary" disabled={!canAct || pending !== null} onClick={() => sendKeys(k.keys)}>{k.label}</Button>)}
      </div>}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextArea
            aria-label="Prompt or command"
            minRows={1}
            maxRows={5}
            maxLength={32 * 1024}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            readOnly={!canAct}
            spellCheck={mode === "agent"}
            autoCapitalize="off"
            autoCorrect="off"
            onBlur={() => { composing.current = false; }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            aria-keyshortcuts="Meta+Enter Control+Enter"
            onKeyDown={(e) => {
              if (e.key !== "Enter" || composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
              if (e.metaKey || e.ctrlKey || (!e.shiftKey && !e.altKey && !draft.includes("\n"))) {
                e.preventDefault();
                if (!e.repeat) void sendNow();
              }
            }}
            placeholder={
              mode === "agent"
                ? `Prompt ${meta?.agentName ?? "agent"} on ${terminal.id}… (Enter or ⌘Enter)`
                : blocked ? "Type a reply for the pane…" : `Send command to ${terminal.id}…`
            }
          />
        </div>
        {terminal.backend === "tui" && mode === "shell" && <Tooltip content="Paste into the pane without pressing Enter">
          <IconButton label="Paste without Enter" icon={<ClipboardPaste size={16} aria-hidden="true" />} size="md" disabled={!canAct || pending !== null || !draft} onClick={() => sendNow(false)} />
        </Tooltip>}
        <Button
          variant="primary"
          size="md"
          loading={pending === "draft"}
          disabled={!canAct || !mode || pending !== null || !draft || (mode === "agent" && !draft.trim())}
          title={mode === "agent" ? "Send agent prompt" : "Send text and press Enter"}
          icon={<Send className="size-3.5" aria-hidden="true" />}
          onClick={() => sendNow()}
        >
          Send
        </Button>
      </div>

      {sendError && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{sendError}</p>}
    </div>
  );
}
