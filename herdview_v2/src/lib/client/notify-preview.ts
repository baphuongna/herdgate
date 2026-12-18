/*
 * What a notification says of the agent's last words (learn-orca-paseo-3 ticket 03): the markdown taken out, the
 * whitespace folded, cut at 220 characters. Read from Paseo's notification preview rules (`01-learn` §1), written
 * anew. Pure, DOM-free: the server uses it for a push body, the page for the in-app chip.
 */

export const PREVIEW_MAX = 220;

/** The prose of a markdown text: no fences, no markers, links by their words. */
export function stripMarkdown(text: string): string {
  const withoutFences = text.replace(/(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, "$1");
  const lines = withoutFences.split(/\r?\n/).map((line) => {
    let out = line;
    out = out.replace(/^\s{0,3}#{1,6}\s+/, ""); // headings
    out = out.replace(/^\s*>\s?/, ""); // quotes
    out = out.replace(/^\s*[-*+]\s+/, ""); // bullets
    out = out.replace(/^\s*\d+[.)]\s+/, ""); // numbers
    if (/^\s*\|.*\|\s*$/.test(out)) {
      // a table row: its cells; a divider row (dashes and colons) says nothing
      out = /^\s*\|[\s|:-]+\|\s*$/.test(out) ? "" : out.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((cell) => cell.trim()).join(" · ");
    }
    out = out.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"); // links
    out = out.replace(/(\*\*|__)(.*?)\1/g, "$2"); // bold
    out = out.replace(/([*_])([^*_]+)\1/g, "$2"); // italic
    out = out.replace(/(`+)([^`]+)\1/g, "$2"); // code
    out = out.replace(/~~(.*?)~~/g, "$1"); // strike
    out = out.replace(/^\s*([-*_]\s*){3,}$/, ""); // rules
    return out;
  });
  return lines.join("\n");
}

/** The preview: stripped, whitespace folded to single spaces, cut at `max` with an ellipsis; empty when nothing is left. */
export function previewOf(text: string, max = PREVIEW_MAX): string {
  const folded = stripMarkdown(text).replace(/\s+/g, " ").trim();
  if (folded.length <= max) return folded;
  const cut = folded.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut}…`;
}

/** The body of a notification: the preview, or the fallback words when the agent said nothing usable. */
export function notifyBody(text: string | null | undefined, fallback: string, max = PREVIEW_MAX): string {
  const preview = previewOf(text ?? "", max);
  return preview || fallback;
}

/** "«title» · «machine»" when the fleet has more than one machine, the title alone otherwise. */
export function notifyTitleLine(title: string, machine: string | null): string {
  return machine ? `${title} · ${machine}` : title;
}
