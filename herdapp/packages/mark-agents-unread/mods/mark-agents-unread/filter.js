// The sidebar's text filter: every word of the query must appear in the text drawn for a row
// (case-insensitive), so "api login" finds a row saying both. Pure: the tests run it under node.
// The same file is in mark-agents-unread and spaces-sidebar (docs/check-shared.py).

export const tokens = (query) => String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);

export function matches(query, parts) {
  const words = tokens(query);
  if (!words.length) return true;
  const hay = parts.filter((p) => p !== null && p !== undefined && p !== "").join("\n").toLowerCase();
  return words.every((w) => hay.includes(w));
}
