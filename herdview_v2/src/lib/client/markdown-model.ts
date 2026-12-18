/*
 * Safe, zero-dependency Markdown AST parser for the File Preview tab.
 * Produces structured blocks & inline spans rendered purely as React nodes (never `dangerouslySetInnerHTML`),
 * and restricts links strictly to safe schemes (`http:`, `https:`, `mailto:`, `#`).
 */

export type InlineSpan =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "strong"; readonly text: string }
  | { readonly kind: "em"; readonly text: string }
  | { readonly kind: "strike"; readonly text: string }
  | { readonly kind: "link"; readonly text: string; readonly href: string };

export type MdBlock =
  | { readonly kind: "heading"; readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly spans: readonly InlineSpan[] }
  | { readonly kind: "code"; readonly lang: string; readonly code: string }
  | { readonly kind: "hr" }
  | { readonly kind: "quote"; readonly lines: readonly InlineSpan[][] }
  | { readonly kind: "list"; readonly ordered: boolean; readonly items: readonly InlineSpan[][] }
  | { readonly kind: "table"; readonly head: readonly InlineSpan[][]; readonly rows: readonly (readonly InlineSpan[][])[] }
  | { readonly kind: "paragraph"; readonly spans: readonly InlineSpan[]; readonly lines?: readonly string[] };

const SAFE_HREF = /^(?:https?:\/\/|mailto:|#)/i;

export function parseInline(text: string): InlineSpan[] {
  const out: InlineSpan[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*|\[([^\]]+)\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/g;
  let last = 0;
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0;
    if (start > last) out.push({ kind: "text", text: text.slice(last, start) });
    if (match[1] !== undefined) out.push({ kind: "code", text: match[1] });
    else if (match[2] !== undefined) out.push({ kind: "strong", text: match[2] });
    else if (match[3] !== undefined) out.push({ kind: "strike", text: match[3] });
    else if (match[4] !== undefined) out.push({ kind: "em", text: match[4] });
    else if (match[5] !== undefined && match[6] !== undefined) {
      const href = match[6];
      if (SAFE_HREF.test(href)) out.push({ kind: "link", text: match[5], href });
      else out.push({ kind: "text", text: match[5] });
    }
    last = start + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const isTableDivider = (line: string): boolean => /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
const splitTableCells = (line: string): string[] => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function parseMarkdown(source: string, opts?: { readonly keepLines?: boolean }): MdBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === "") { i += 1; continue; }

    // Fenced code block
    const fence = /^(`{3,}|~{3,})\s*([A-Za-z0-9_+-]*)/.exec(line);
    if (fence) {
      const marker = fence[1]!;
      const lang = fence[2] ?? "";
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.startsWith(marker)) {
        body.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ kind: "code", lang, code: body.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
      blocks.push({ kind: "hr" });
      i += 1;
      continue;
    }

    // Heading
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (heading) {
      const level = heading[1]!.length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({ kind: "heading", level, spans: parseInline(heading[2]!) });
      i += 1;
      continue;
    }

    // Table
    if (line.includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1]!)) {
      const head = splitTableCells(line).map(parseInline);
      i += 2;
      const rows: InlineSpan[][][] = [];
      while (i < lines.length && lines[i]!.includes("|") && lines[i]!.trim() !== "") {
        rows.push(splitTableCells(lines[i]!).map(parseInline));
        i += 1;
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const qLines: InlineSpan[][] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i]!)) {
        qLines.push(parseInline(lines[i]!.replace(/^\s*>\s?/, "")));
        i += 1;
      }
      blocks.push({ kind: "quote", lines: qLines });
      continue;
    }

    // Unordered or ordered list
    const ulMatch = /^\s*[-*+]\s+(.+)/.exec(line);
    const olMatch = /^\s*\d+[.)]\s+(.+)/.exec(line);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const itemRe = ordered ? /^\s*\d+[.)]\s+(.+)/ : /^\s*[-*+]\s+(.+)/;
      const items: InlineSpan[][] = [];
      while (i < lines.length) {
        const m = itemRe.exec(lines[i]!);
        if (!m) break;
        items.push(parseInline(m[1]!));
        i += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() !== "" &&
      !/^(`{3,}|~{3,}|#{1,6}\s|\s*>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+|\s*(?:[-*_]\s*){3,}$)/.test(lines[i]!)
    ) {
      para.push(lines[i]!);
      i += 1;
    }
    // `keepLines` (the chat): the paragraph keeps its own lines, so a single newline inside it stays a line break.
    blocks.push({ kind: "paragraph", spans: parseInline(para.join(" ")), ...(opts?.keepLines ? { lines: para } : {}) });
  }
  return blocks;
}
