export interface QuickCommand {
  id: string;
  label: string;
  kind: "terminal-command" | "agent-prompt";
  text: string;
  appendEnter: boolean;
  agent?: string;
  hostId: string;
}

export const QUICK_COMMAND_LIMIT = 24;
/** How many characters of a row's text stand in for a missing label. Not the row limit, though the number is the same. */
export const QUICK_NAME_TEXT_LIMIT = 24;
/** The name a row goes by, in the row and in the sheet: its label, else the start of its text, else "..." (a row
 *  from elsewhere, with neither; the sheet cannot save one). */
export function quickCommandName(command: Pick<QuickCommand, "label" | "text">): string {
  return command.label.trim() || command.text.trim().slice(0, QUICK_NAME_TEXT_LIMIT).trimEnd() || "…";
}
/** The names the rows of a list go by, in the chips and in the sheet. A name one row has is the row's own; a name
 *  more than one row has (two saved with the same label, two from elsewhere with neither) takes each row's position
 *  in the list, so no two rows of one list answer to the same name. */
export function quickRowNames(commands: readonly Pick<QuickCommand, "label" | "text">[]): string[] {
  const names = commands.map(quickCommandName);
  const shared = (name: string) => names.filter((other) => other === name).length > 1;
  return names.map((name, index) => (shared(name) ? `${name} (${index + 1})` : name));
}
export const QUICK_TEXT_LIMIT = 2_000;
export const QUICK_LABEL_LIMIT = 40;

export function parseQuickCommands(raw: unknown): QuickCommand[] | null {
  if (!Array.isArray(raw) || raw.length > QUICK_COMMAND_LIMIT) return null;
  const result: QuickCommand[] = [];
  const ids = new Set<string>();
  const values: unknown[] = raw;
  for (const candidate of values) {
    const isRecord = candidate !== null && !Array.isArray(candidate) && typeof candidate === "object";
    if (!isRecord) return null;
    const row = candidate as Record<string, unknown>;
    if (typeof row.id !== "string" || !row.id || ids.has(row.id) ||
        typeof row.hostId !== "string" || !row.hostId ||
        typeof row.label !== "string" || row.label.length > QUICK_LABEL_LIMIT ||
        typeof row.text !== "string" || row.text.length > QUICK_TEXT_LIMIT ||
        (row.kind !== "terminal-command" && row.kind !== "agent-prompt") ||
        (row.appendEnter !== undefined && typeof row.appendEnter !== "boolean") ||
        (row.agent !== undefined && typeof row.agent !== "string")) return null;
    ids.add(row.id);
    // Line ends stored another way (CRLF, a lone CR) are read as LF, the way a text area holds them. A prompt
    // never sends Enter, whoever stored it with one (an older version); a shell command keeps what it says.
    result.push({ id: row.id, hostId: row.hostId, label: row.label, text: row.text.replace(/\r\n?/g, "\n"),
      kind: row.kind, appendEnter: row.kind === "agent-prompt" ? false : (row.appendEnter ?? true),
      ...(row.agent !== undefined ? { agent: row.agent } : {}) });
  }
  return result;
}

export function upsert(list: QuickCommand[], command: QuickCommand): QuickCommand[] {
  const index = list.findIndex((entry) => entry.id === command.id);
  const next = [...list];
  if (index < 0) next.push(command); else next[index] = command;
  return parseQuickCommands(next) ?? list;
}

export function remove(list: QuickCommand[], id: string): QuickCommand[] {
  return list.filter((entry) => entry.id !== id);
}

export function reorder(list: QuickCommand[], from: number, to: number): QuickCommand[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const entry = next[from]!;
  next.splice(from, 1);
  if (to === next.length) next.push(entry);
  else next.splice(to, 0, entry);
  return next;
}

export function newId(list: QuickCommand[]): string {
  const used = new Set(list.map((entry) => entry.id));
  let number = 1;
  while (used.has(`quick-${number}`)) number++;
  return `quick-${number}`;
}
