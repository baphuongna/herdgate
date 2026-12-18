/*
 * learn-orca-paseo-3 ticket 05 (target 4): "Open the file" for a hit whose shown words name a path. Pure: the
 * first file mention inside the snippet the row draws, read by the chat prose's own rule (`file-links.ts`),
 * resolved against the pane's root. A snippet is cut at ± SEARCH_RADIUS and the cut is written `…`: a mention
 * that touches a cut end is only part of a token (a wrong name or line), so it is not a path.
 */
import { splitFileLinks, type FileLink } from "../../lib/client/file-links.ts";

const CUT = "\u2026";

/** The first file link written in `snippet` under `root`, or null when the words name none (or only a cut one). */
export function fileNamedBy(snippet: string, root: string): FileLink | null {
  for (const part of splitFileLinks(snippet, root)) {
    if (part.kind !== "link") continue;
    if (part.rel.startsWith(CUT) || part.rel.endsWith(CUT)) continue;
    return { rel: part.rel, line: part.line, column: part.column, endLine: part.endLine, endColumn: part.endColumn };
  }
  return null;
}
