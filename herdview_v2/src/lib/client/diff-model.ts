/*
 * Pure unified-diff parser & side-by-side (split) row builder for the Workbench Diff tab.
 * Handles both `git.diff` output and `git.show --stat --patch --format=fuller` commit patches.
 */

export type DiffLineKind = "meta" | "hunk" | "ctx" | "add" | "del";

export interface DiffLine {
  readonly kind: DiffLineKind;
  readonly oldLine: number | null;
  readonly newLine: number | null;
  readonly text: string;
}

export interface SplitRow {
  readonly kind: "meta" | "hunk" | "pair";
  readonly text?: string;
  readonly left?: { readonly line: number | null; readonly kind: "ctx" | "del" | "empty"; readonly text: string };
  readonly right?: { readonly line: number | null; readonly kind: "ctx" | "add" | "empty"; readonly text: string };
}

const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

export function parseUnifiedDiff(raw: string): DiffLine[] {
  if (!raw) return [];
  const rawLines = raw.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const out: DiffLine[] = [];
  let oldNum = 0;
  let newNum = 0;
  let inHunk = false;

  for (const line of rawLines) {
    if (line.startsWith("diff --git ") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ") || line.startsWith("new file ") || line.startsWith("deleted file ") || line.startsWith("rename ")) {
      inHunk = false;
      out.push({ kind: "meta", oldLine: null, newLine: null, text: line });
      continue;
    }
    const hunk = HUNK_RE.exec(line);
    if (hunk) {
      oldNum = Number(hunk[1]);
      newNum = Number(hunk[2]);
      inHunk = true;
      out.push({ kind: "hunk", oldLine: null, newLine: null, text: line });
      continue;
    }
    if (!inHunk) {
      out.push({ kind: "meta", oldLine: null, newLine: null, text: line });
      continue;
    }
    if (line.startsWith("+")) {
      out.push({ kind: "add", oldLine: null, newLine: newNum++, text: line.slice(1) });
    } else if (line.startsWith("-")) {
      out.push({ kind: "del", oldLine: oldNum++, newLine: null, text: line.slice(1) });
    } else if (line.startsWith("\\")) {
      out.push({ kind: "meta", oldLine: null, newLine: null, text: line });
    } else {
      out.push({ kind: "ctx", oldLine: oldNum++, newLine: newNum++, text: line.startsWith(" ") ? line.slice(1) : line });
    }
  }
  return out;
}

/** Pairs consecutive deletions and additions side-by-side while keeping context & hunk headers aligned. */
export function buildSplitRows(lines: readonly DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const cur = lines[i]!;
    if (cur.kind === "meta" || cur.kind === "hunk") {
      rows.push({ kind: cur.kind, text: cur.text });
      i += 1;
      continue;
    }
    if (cur.kind === "ctx") {
      rows.push({
        kind: "pair",
        left: { line: cur.oldLine, kind: "ctx", text: cur.text },
        right: { line: cur.newLine, kind: "ctx", text: cur.text },
      });
      i += 1;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i]!.kind === "del") dels.push(lines[i++]!);
    while (i < lines.length && lines[i]!.kind === "add") adds.push(lines[i++]!);
    const count = Math.max(dels.length, adds.length);
    for (let k = 0; k < count; k += 1) {
      const d = dels[k];
      const a = adds[k];
      rows.push({
        kind: "pair",
        left: d ? { line: d.oldLine, kind: "del", text: d.text } : { line: null, kind: "empty", text: "" },
        right: a ? { line: a.newLine, kind: "add", text: a.text } : { line: null, kind: "empty", text: "" },
      });
    }
  }
  return rows;
}

/** Splits `git.show --stat --patch --format=fuller` into metadata header and unified patch body. */
export function splitCommitShow(raw: string): { header: string; patch: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const idx = normalized.indexOf("\ndiff --git ");
  if (idx < 0) {
    if (normalized.startsWith("diff --git ")) return { header: "", patch: normalized };
    return { header: normalized.trimEnd(), patch: "" };
  }
  return {
    header: normalized.slice(0, idx).trimEnd(),
    patch: normalized.slice(idx + 1),
  };
}
