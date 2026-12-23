// Filtering the spaces tree by a query (filter.js): a space matches by the name, repo or branch
// drawn for it (`shown`, through names.js: the made-up ones while names are hidden; without
// `shown`, the real ones); a folder stays when anything under it matches; a matching space keeps
// its worktrees, and a matching worktree keeps its space. `top`: arrange()'s tree ([{ r, kids }]
// for a space, { f, subs, members } for a folder). Pure.

import { matches } from "./filter.js";

export function spaceMatches(w, g, query, shown = null) {
  return matches(query, shown ? [shown.space, shown.repo, shown.branch] : [w?.name, g?.name, g?.branch]);
}

export function filterTree(top, matchSpace) {
  const node = (n) => {
    const own = matchSpace(n.r.w);
    const kids = (n.kids ?? []).filter((k) => own || matchSpace(k.w));
    if (!own && !kids.length) return null;
    return { ...n, kids: own ? (n.kids ?? []) : kids };
  };
  const folder = (e) => {
    const subs = (e.subs ?? []).map(folder).filter(Boolean);
    const members = (e.members ?? []).map(node).filter(Boolean);
    return subs.length || members.length ? { ...e, subs, members } : null;
  };
  return (top ?? []).map((e) => (e.f ? folder(e) : node(e))).filter(Boolean);
}
