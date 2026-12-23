// What an agent's terminal title carries besides its name, for the rows' tooltip and
// context chip. Adapted from agent-name.js in herdr-over9k (MIT License,
// Copyright (c) 2026 the Over9k authors): see NOTICE at the repository root.
//
// Codex titles its terminal "<thread title> | <model> <effort> | Context N% used"
// (tui.terminal_title in ~/.codex/config.toml; a new thread's title is its id until its
// first answer). Antigravity titles its conversations In Title Case; rows read in
// sentence case. Both are parsed from the title alone, with no file or terminal read.

// Drops what an agent puts before a title (a status glyph or spinner), stopping before
// an opening bracket so a title starting with one keeps it.
export const tidy = (s) => (s ?? "").replace(/^[^\p{L}\p{N}[(]+/u, "").trim();

export const isCodex = (x) => x?.app === "codex" || x?.program?.key === "codex";

export function codexTitle(title) {
  const out = {}, rest = [];
  let thread = false;
  for (const part of (title ?? "").split(" | ")) {
    const ctx = /^Context (\d+)% used$/.exec(part), model = /^(\S+) (none|minimal|low|medium|high|xhigh|max)$/.exec(part);
    if (ctx) out.context = Number(ctx[1]);
    else if (model) { out.model = model[1]; out.effort = model[2]; }
    else if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(part)) thread = true;
    else rest.push(part);
  }
  // A title is a Codex detail title with a model, a context share, or just its new-thread
  // UUID: then `task` may be empty (the row falls back to its tab or program name).
  if (out.model || out.context != null || thread) out.task = tidy(rest.join(" | "));
  return out;
}

// Antigravity titles its conversations In Title Case; names here read in sentence case.
// Only a title that's all in that style changes (a plain lowercase word later on, other
// than a small one like "of", means it isn't), and only plain capitalised words: README,
// SceneKit, TASK.md and Objective-C stay. A proper noun past the first word ("Mail")
// loses its capital: nothing here can tell it apart.
const SMALL = /^(a|an|and|as|at|by|for|from|in|of|on|or|per|the|to|with)$/;
const CAPITALISED = /^(A|\p{Lu}\p{Ll}+(?:'s)?(?:-\p{L}\p{Ll}+)*[,:;.!?]?)$/u;
export function sentenceCase(s) {
  const words = (s ?? "").split(" ");
  if (words.slice(1).some((w) => /^\p{Ll}+$/u.test(w) && !SMALL.test(w))) return s;
  return words.map((w, i) => (i && CAPITALISED.test(w) ? w.toLowerCase() : w)).join(" ");
}
