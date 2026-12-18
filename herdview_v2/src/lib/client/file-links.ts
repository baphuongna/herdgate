/*
 * A file reference in an agent's words (learn-orca-paseo-3 ticket 01, after Paseo's file links): the forms
 * `path`, `path:12`, `path:12:5`, `path:12-20`, `path#L12`, `path#L12-L20`, `path(12,5-20)`. A path is a file
 * link when it has an extension writers use (or is a known extension-less file) and stays inside the pane's
 * root: `..` segments, a path outside the root, a URL, a Windows path on a POSIX root are plain text. Pure.
 */

export interface FileLink {
  readonly rel: string;
  readonly line: number | null;
  readonly column: number | null;
  readonly endLine: number | null;
  readonly endColumn: number | null;
}

const EXTENSIONS = new Set((
  "ts tsx js jsx mjs cjs mt mts cts json jsonc json5 md mdx mdx markdown css scss sass less html htm vue svelte astro "
  + "py pyi rs go java kt kts swift m mm h hpp hh c cc cpp cxx cs fs fsx rb php sh bash zsh fish ps1 psd1 yaml yml "
  + "toml ini cfg conf config xml svg sql lock log txt text rtfd env properties gradle cmake"
).split(" "));
const KNOWN_NAMES = new Set("Dockerfile Makefile makefile Justfile justfile LICENSE LICENCE CHANGELOG README README.md CODEOWNERS CMakeLists .gitignore .gitattributes .npmrc .nvmrc .editorconfig .prettierrc .eslintrc .env .env.example .dockerignore .gitmodules".split(" "));
/** Trimmed from both ends of a token found in prose: the sentence around it, not the path. */
const LEADING = /^[\s("'`\[<{]+/;
const TRAILING = /[\s)"'`\]}>.,;:!?]+$/;
/** A URL (`https://…`, `git+ssh://…`) or a mail address; `foo.ts:12` is neither (its colon is followed by a number). */
const URL_LIKE = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:)/i;

function cleanPath(path: string, root: string): string | null {
  // backslashes are separators only when the root itself is a Windows path; inside POSIX words they are not a file
  const windows = /^[A-Za-z]:[\\/]/.test(root);
  if (!windows && path.includes("\\")) return null;
  let rel = windows ? path.replace(/\\/g, "/") : path;
  if (rel.startsWith("./")) rel = rel.slice(2);
  if (rel.startsWith("/")) {
    const base = root.endsWith("/") ? root : `${root}/`;
    if (!rel.startsWith(base)) return null;
    rel = rel.slice(base.length);
  }
  if (rel === "" || rel.endsWith("/")) return null;
  const parts = rel.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) return null;
  const last = parts.at(-1)!;
  const dot = last.lastIndexOf(".");
  if (dot > 0 && EXTENSIONS.has(last.slice(dot + 1).toLowerCase())) return rel;
  if (dot <= 0 && KNOWN_NAMES.has(last)) return rel;
  return null;
}

const num = (value: string | undefined): number | null => (value === undefined ? null : Math.max(1, Number(value)));
/** The link when the path is one, else null (the path's check decides, never the line numbers). */
const link = (path: string, root: string, where: Omit<FileLink, "rel">): FileLink | null => {
  const rel = cleanPath(path, root);
  return rel === null ? null : { rel, ...where };
};

/** A token from prose in three parts: what surrounds it, and the path-like middle. */
export function trimToken(token: string): { readonly lead: string; readonly body: string; readonly trail: string } {
  const lead = (LEADING.exec(token)?.[0] ?? "");
  const rest = token.slice(lead.length);
  const trail = (TRAILING.exec(rest)?.[0] ?? "");
  return { lead, body: rest.slice(0, rest.length - trail.length), trail };
}

/** The link a token names, or null when the token is text. `root` is the pane's working directory. */
export function fileLinkOf(token: string, root: string): FileLink | null {
  const trimmed = trimToken(token);
  const body = trimmed.body;
  if (body === "" || /\s/.test(body) || URL_LIKE.test(body)) return null;
  // `path(12,5)`: its closing parenthesis is the form's own, not the sentence's
  const paren = /^(.+?)\((\d+)(?:,(\d+)(?:-(\d+))?)?\)$/.exec(`${trimmed.lead.slice(trimmed.lead.lastIndexOf("(") >= 0 ? trimmed.lead.lastIndexOf("(") : trimmed.lead.length)}${body}${trimmed.trail}`);
  if (paren && cleanPath(paren[1]!, root)) return link(paren[1]!, root, { line: num(paren[2]), column: num(paren[3]), endLine: null, endColumn: num(paren[4]) });
  let m: RegExpExecArray | null;
  if ((m = /^(.+?):(\d+):(\d+)$/.exec(body))) {
    return link(m[1]!, root, { line: num(m[2]), column: num(m[3]), endLine: null, endColumn: null });
  }
  if ((m = /^(.+?):(\d+)-(\d+)$/.exec(body))) {
    return link(m[1]!, root, { line: num(m[2]), column: null, endLine: num(m[3]), endColumn: null });
  }
  if ((m = /^(.+?):(\d+)$/.exec(body))) {
    return link(m[1]!, root, { line: num(m[2]), column: null, endLine: null, endColumn: null });
  }
  if ((m = /^(.+?)#L(\d+)(?:-L?(\d+))?$/.exec(body))) {
    return link(m[1]!, root, { line: num(m[2]), column: null, endLine: num(m[3]), endColumn: null });
  }
  if ((m = /^(.+?)\((\d+)(?:,(\d+)(?:-(\d+))?)?\)$/.exec(body))) {
    return link(m[1]!, root, { line: num(m[2]), column: num(m[3]), endLine: null, endColumn: num(m[4]) });
  }
  return link(body, root, { line: null, column: null, endLine: null, endColumn: null });
}

/** Every file link in a run of plain text, left to right, with the text around them (`kind` tells a link from text). */
export type FileLinkPart = { readonly kind: "text"; readonly text: string } | ({ readonly kind: "link"; readonly text: string } & FileLink);

export function splitFileLinks(text: string, root: string): FileLinkPart[] {
  const out: FileLinkPart[] = [];
  let end = 0;
  for (const word of text.matchAll(/\S+/g)) {
    const found = fileLinkOf(word[0], root);
    if (!found) continue;
    const { lead, body, trail } = trimToken(word[0]);
    const from = word.index + lead.length;
    const until = word.index + word[0].length - trail.length;
    if (from > end) out.push({ kind: "text", text: text.slice(end, from) });
    out.push({ kind: "link", text: body, ...found });
    end = until;
  }
  return end < text.length ? [...out, { kind: "text", text: text.slice(end) }] : out;
}
