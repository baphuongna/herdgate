/*
 * learn-orca-paseo-4 ticket 05 (S5): the rules of the edit sheet, apart from React. A draft is the row the form
 * holds; these say whether it may be saved and the shape it takes when it is.
 */
import {
  QUICK_COMMAND_LIMIT,
  QUICK_LABEL_LIMIT,
  QUICK_TEXT_LIMIT,
  newId,
  type QuickCommand,
} from "../../lib/protocol/quick-commands.ts";
import { QUICK_AGENTS } from "./quick-run.ts";

export type QuickDraftProblem = "blank-text" | "text-too-long" | "unknown-agent" | "list-full";

/** What stops a draft from being saved, or null when it may be saved. The first three are the runner's own
 *  refusals, asked here before there is a row to tap; a new row also needs a free slot. */
export function quickDraftProblem(draft: QuickCommand, saved: QuickCommand[]): QuickDraftProblem | null {
  if (draft.text.trim() === "") return "blank-text";
  if (draft.text.length > QUICK_TEXT_LIMIT) return "text-too-long";
  if (draft.kind === "agent-prompt" && !(QUICK_AGENTS as readonly string[]).includes(draft.agent ?? "")) {
    return "unknown-agent";
  }
  const isSaved = saved.some((entry) => entry.id === draft.id);
  if (!isSaved && saved.length >= QUICK_COMMAND_LIMIT) return "list-full";
  return null;
}

/** The draft as it is saved: the text as typed (a row sends what it holds), the label without end spaces and cut to
 *  its cap, Enter only on a shell command, an agent only on a prompt. */
export function quickDraftToCommand(draft: QuickCommand): QuickCommand {
  const shared = { id: draft.id, hostId: draft.hostId, label: draft.label.trim().slice(0, QUICK_LABEL_LIMIT), text: draft.text };
  return draft.kind === "agent-prompt"
    ? { ...shared, kind: "agent-prompt", appendEnter: false, agent: draft.agent }
    : { ...shared, kind: "terminal-command", appendEnter: draft.appendEnter };
}

/** A new, empty draft for one machine, with an id no saved row has. */
export function blankQuickDraft(hostId: string, saved: QuickCommand[]): QuickCommand {
  return { id: newId(saved), hostId, label: "", kind: "terminal-command", text: "", appendEnter: true };
}
