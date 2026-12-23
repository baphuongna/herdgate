// Shift, Cmd/Meta or Ctrl + click picks several rows at once. Pure: the sidebar keeps a Set of
// picked ids and an anchor, and both mods use the same click rules.
//
// Shift + click picks the range from the anchor to the clicked row in the order the list is drawn
// (clearing earlier picks unless Cmd/Ctrl is held too). Cmd/Meta or Ctrl + click adds or drops one
// row and makes it the new anchor. A plain click is left to the caller (it clears the picks).
export const multi = (e) => Boolean(e?.modifiers && (e.modifiers.shift || e.modifiers.platform || e.modifiers.control));

// Returns `{ selected, anchor }`; `selected` is always a new Set, so a caller can keep or discard it.
export function pickSelection(selected, anchor, order, id, e) {
  const current = selected instanceof Set ? new Set(selected) : new Set(selected ?? []);
  const m = e?.modifiers;
  if (!m || (!m.shift && !m.platform && !m.control)) return { selected: current, anchor: id };
  if (m.shift && anchor != null) {
    const list = Array.isArray(order) ? order : [...(order ?? [])];
    const from = list.indexOf(anchor), to = list.indexOf(id);
    if (from >= 0 && to >= 0) {
      if (!(m.platform || m.control)) current.clear();
      for (const key of list.slice(Math.min(from, to), Math.max(from, to) + 1)) current.add(key);
      return { selected: current, anchor };
    }
  }
  if (current.has(id)) current.delete(id);
  else current.add(id);
  return { selected: current, anchor: id };
}

// Drops ids that are gone (closed spaces, ended agents) from a selection.
export function pruneSelection(selected, ids) {
  const live = ids instanceof Set ? ids : new Set(ids ?? []);
  return new Set([...(selected ?? [])].filter((id) => live.has(id)));
}
