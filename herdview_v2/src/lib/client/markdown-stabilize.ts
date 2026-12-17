/*
 * The tail of a live text: what the writer has not closed yet is closed for the reader (learn-orca-paseo-3 ticket 01,
 * after Paseo's markdown renderer, which repairs the streaming tail). Applied to the LAST entry only while the pane
 * works; a finished text is never touched. Pure: the same text gives the same answer.
 */

/** The fence marker that is still open at the end of `text` (` ``` ` or `~~~`, as the writer wrote it), or null. */
/** The text as lines, either line ending. */
function linesOf(source: string): string[] {
  return source.split(/\r?\n/);
}

export function openFence(text: string): string | null {
  let pending: string | null = null;
  for (const row of linesOf(text)) {
    const marker = /^(`{3,}|~{3,})/.exec(row)?.[1];
    if (!marker) continue;
    if (pending === null) pending = marker;
    else if (marker[0] === pending[0] && marker.length >= pending.length) pending = null;
  }
  return pending;
}

/** `true` when `marker` occurs an odd number of times in `line` (one is left open). */
function oddRuns(line: string, marker: string): boolean {
  let count = 0;
  for (let at = line.indexOf(marker); at !== -1; at = line.indexOf(marker, at + marker.length)) count += 1;
  return count % 2 === 1;
}

/** The closers the last paragraph still needs, in the order they open: `` ` ``, `**`, `~~`. */
export function openInline(text: string): string[] {
  const lastParagraph = linesOf(text).join("\n").split(/\n\s*\n/).at(-1) ?? "";
  const closers: string[] = [];
  // the last paragraph's lines together: a run may open on one line and close on the next
  if (oddRuns(lastParagraph, "`")) closers.push("`");
  if (oddRuns(lastParagraph, "**")) closers.push("**");
  if (oddRuns(lastParagraph, "~~")) closers.push("~~");
  return closers;
}

/** The text with every open construct closed at its end; a closed text comes back unchanged. */
export function stabilize(text: string): string {
  const fence = openFence(text);
  if (fence !== null) return text.endsWith("\n") ? `${text}${fence}` : `${text}\n${fence}`;
  const closers = openInline(text);
  if (closers.length === 0) return text;
  // after the last character that is not whitespace, so a streaming newline is kept where the writer put it
  const end = text.trimEnd().length;
  return `${text.slice(0, end)}${closers.join("")}${text.slice(end)}`;
}
