/*
 * How the chat draws an agent's text (learn-orca-paseo-3 ticket 01): one paragraph without a blank line keeps the
 * look the chat had before (inline code and bold, a hanging bullet); a text with a block of its own — a blank line,
 * a fence, a heading, a quote, a table — goes through the markdown model. Pure, so the choice is tested without a DOM.
 */
export function prosePath(text: string): "plain" | "blocks" {
  if (text.includes("\n\n")) return "blocks";
  // a fence, a heading or a quote at a line's start; or a table: a line with a pipe followed by a divider line
  return /^\s*(?:`{3,}|~{3,}|#{1,6}\s|>)/m.test(text) || /^.*\|.*\n\s*\|?\s*:?-{2,}/m.test(text) ? "blocks" : "plain";
}
