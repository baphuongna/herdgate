#!/usr/bin/env node
// Ticket 07: report what the first load of `/` carries and check Tailwind's class coverage.
//
//   node scripts/css-report.mjs <build dir>
//   node scripts/css-report.mjs <build dir> --check <source dir>...
//
// The report reads `<build dir>/index.html`, counts and brotli-sizes (quality 9) every local script, stylesheet
// and font it references, counts the rules of the largest stylesheet, and names the five largest scripts by
// markers. `--check` extracts class tokens from the source trees and reports those with no class selector in
// any built stylesheet. Pure helpers are exported for test/css-report.test.ts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlibConstants } from "node:zlib";

const SCRIPT_EXT = new Set([".js", ".mjs", ".cjs"]);
const STYLE_EXT = new Set([".css"]);
const FONT_EXT = new Set([".woff2", ".woff", ".ttf", ".otf", ".eot"]);

/** Brotli at quality 9, the level the report quotes. */
export function brotliSize(buffer, quality = 9) {
  return brotliCompressSync(buffer, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: quality } }).length;
}

function kindOf(url) {
  const ext = extname(url).toLowerCase();
  if (SCRIPT_EXT.has(ext)) return "script";
  if (STYLE_EXT.has(ext)) return "style";
  if (FONT_EXT.has(ext)) return "font";
  return null;
}

function parseAttrs(tag) {
  const attrs = new Map();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(tag))) {
    const name = m[1].toLowerCase();
    if (!attrs.has(name)) attrs.set(name, m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function normalizeLocalUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed)) return null;
  const path = trimmed.split(/[?#]/, 1)[0];
  if (!path) return null;
  try {
    const url = new URL(path, "http://local/");
    if (url.origin !== "http://local") return null;
    return url.pathname;
  } catch {
    return null;
  }
}

/** Local script/style/font references in an index.html document, deduplicated in document order. */
export function parseIndexReferences(html) {
  const refs = [];
  const seen = new Set();
  const add = (kind, href) => {
    const url = normalizeLocalUrl(href);
    if (!url || !kind || seen.has(url)) return;
    seen.add(url);
    refs.push({ kind, url });
  };
  const tags = html.matchAll(/<(script|link)\b[^>]*>/gi);
  for (const match of tags) {
    const tagName = match[1].toLowerCase();
    const attrs = parseAttrs(match[0]);
    if (tagName === "script") {
      const src = attrs.get("src");
      if (src) add("script", src);
      continue;
    }
    const rel = (attrs.get("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const href = attrs.get("href");
    if (!href) continue;
    if (rel.includes("stylesheet")) {
      add("style", href);
      continue;
    }
    if (rel.includes("preload") || rel.includes("modulepreload")) {
      const as = (attrs.get("as") ?? "").toLowerCase();
      const byAs = as === "script" ? "script" : as === "style" ? "style" : as === "font" ? "font" : null;
      add(byAs ?? kindOf(normalizeLocalUrl(href) ?? ""), href);
    }
  }
  return refs;
}

function forEachStyleRule(css, visit) {
  let prelude = "";
  let i = 0;
  const len = css.length;
  while (i < len) {
    const ch = css[i];
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (ch === "\\") {
      prelude += css.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (css[j] === "\\") {
          j += 2;
          continue;
        }
        if (css[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      prelude += css.slice(i, j);
      i = j;
      continue;
    }
    if (ch === "{") {
      const trimmed = prelude.trim();
      if (trimmed && !trimmed.startsWith("@")) visit(trimmed);
      prelude = "";
      i++;
      continue;
    }
    if (ch === "}" || ch === ";") {
      prelude = "";
      i++;
      continue;
    }
    prelude += ch;
    i++;
  }
}

/** Style rules in a stylesheet (at-rules themselves are not rules; rules nested in them are). */
export function countCssRules(css) {
  let count = 0;
  forEachStyleRule(css, () => {
    count += 1;
  });
  return count;
}

const SELECTOR_DELIMITERS = new Set([
  " ", "\t", "\n", "\r", "\f", ".", "#", "[", "]", ":", ",", ">", "+", "~", "(", ")", "*", "=", "|",
  "{", "}", "/", "%", "!", "&", "'", '"', ";", "@", "?", "$", "^", "`",
]);

function classesFromSelector(selector) {
  const found = [];
  const len = selector.length;
  let i = 0;
  while (i < len) {
    const ch = selector[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len) {
        if (selector[i] === "\\") {
          i += 2;
          continue;
        }
        if (selector[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch !== ".") {
      i += 1;
      continue;
    }
    const next = selector[i + 1];
    const validStart = next !== undefined && (/[A-Za-z_-]/.test(next) || next === "\\" || next.charCodeAt(0) > 127);
    if (!validStart) {
      i += 1;
      continue;
    }
    let name = "";
    let j = i + 1;
    while (j < len) {
      const c = selector[j];
      if (c === "\\") {
        const hex = /^[0-9a-fA-F]{1,6}/.exec(selector.slice(j + 1, j + 7));
        if (hex) {
          const code = Number.parseInt(hex[0], 16);
          j += 1 + hex[0].length;
          if (j < len && /\s/.test(selector[j])) j += 1;
          if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) name += String.fromCodePoint(code);
        } else if (j + 1 < len) {
          name += selector[j + 1];
          j += 2;
        } else {
          j += 1;
        }
        continue;
      }
      if (SELECTOR_DELIMITERS.has(c)) break;
      name += c;
      j += 1;
    }
    if (name) found.push(name);
    i = j;
  }
  return found;
}

/** Every class name that appears as a `.class` selector in a stylesheet, unescaped. */
export function extractCssClasses(css) {
  const classes = new Set();
  forEachStyleRule(css, (selector) => {
    for (const name of classesFromSelector(selector)) classes.add(name);
  });
  return classes;
}

const BARE_UTILITIES = new Set([
  "flex", "grid", "block", "inline", "inline-block", "inline-flex", "inline-grid", "inline-table", "table",
  "table-row", "table-cell", "contents", "hidden", "visible", "invisible", "collapse", "relative", "absolute",
  "fixed", "sticky", "static", "grow", "shrink", "truncate", "italic", "not-italic", "underline", "overline",
  "line-through", "no-underline", "uppercase", "lowercase", "capitalize", "normal-case", "antialiased",
  "subpixel-antialiased", "sr-only", "not-sr-only", "border", "rounded", "shadow", "ring", "blur", "transition",
  "container", "isolate", "transform", "group", "peer", "dark", "prose", "outline", "filter", "backdrop-filter",
  "tabular-nums", "lining-nums", "oldstyle-nums", "proportional-nums", "slashed-zero", "ordinal",
  "diagonal-fractions", "stacked-fractions", "resize", "select-none", "select-text", "select-all", "select-auto",
  "appearance-none", "pointer-events-none", "pointer-events-auto", "overflow-auto", "overflow-hidden",
  "overflow-clip", "overflow-visible", "overflow-scroll", "whitespace-nowrap", "whitespace-normal", "whitespace-pre",
  "whitespace-pre-line", "whitespace-pre-wrap", "break-words", "break-all", "break-normal", "break-keep",
  "text-ellipsis", "text-clip", "text-wrap", "text-nowrap", "text-balance", "text-pretty", "list-none",
  "list-disc", "list-decimal", "list-inside", "list-outside", "justify-start", "justify-end", "justify-center",
  "justify-between", "justify-around", "justify-evenly", "justify-stretch", "justify-normal", "items-start",
  "items-end", "items-center", "items-baseline", "items-stretch", "content-start", "content-end", "content-center",
  "content-between", "content-around", "content-evenly", "content-baseline", "content-stretch", "content-normal",
  "self-auto", "self-start", "self-end", "self-center", "self-stretch", "self-baseline", "place-content-center",
  "place-items-center", "place-self-center", "text-left", "text-center", "text-right", "text-justify",
  "text-start", "text-end", "float-left", "float-right", "float-none", "clear-both", "clear-left", "clear-right",
  "clear-none", "align-baseline", "align-top", "align-middle", "align-bottom", "align-text-top",
  "align-text-bottom", "grayscale", "invert", "sepia", "transform-3d", "transform-flat",
]);

const UTILITY_PREFIXES = new Set([
  "accent", "align", "animate", "appearance", "aspect", "backdrop", "basis", "bg", "blur", "border",
  "bottom", "box", "break", "brightness", "caption", "caret", "clear", "col", "color", "columns", "content",
  "contrast", "cursor", "decoration", "delay", "divide", "drop", "duration", "ease", "end", "field", "fill",
  "filter", "flex", "float", "font", "forced", "from", "gap", "grayscale", "grid", "grow", "h", "hue", "indent",
  "inset", "invert", "items", "justify", "leading", "left", "line", "list", "m", "mask", "max", "mb", "me",
  "min", "ml", "mr", "ms", "mt", "mx", "my", "object", "opacity", "order", "origin", "outline", "overflow",
  "overscroll", "p", "pb", "pe", "perspective", "place", "pl", "placeholder", "pointer", "pr", "ps", "pt",
  "px", "py", "resize", "right", "ring", "rotate", "rounded", "row", "saturate", "scale", "scheme", "scroll",
  "select", "self", "sepia", "shadow", "shrink", "size", "skew", "snap", "space", "sr", "start", "stroke",
  "table", "text", "to", "top", "touch", "tracking", "transform", "transition", "translate", "underline", "via",
  "w", "whitespace", "will", "z", "zoom",
]);

const CUSTOM_PREFIXES = new Set(["ui", "hv", "dsx", "ais", "is"]);

// Value words a Tailwind class suffix may end in. Single-token quoted strings outside className are checked
// against this so prose, object keys and type literals such as "list-full" or "text-done" are not class claims.
const VALUE_WORDS = new Set([
  "none", "auto", "full", "min", "max", "fit", "prose", "screen", "px", "rem", "em", "vh", "vw", "dvh", "svh",
  "lvh", "vmin", "vmax", "ch", "ex", "top", "right", "bottom", "left", "start", "end", "center", "between",
  "around", "evenly", "stretch", "baseline", "normal", "first", "last", "black", "white", "transparent",
  "current", "inherit", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky",
  "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose", "slate", "gray", "zinc", "neutral", "stone",
  "page", "side", "surface", "raise", "overlay", "subtle", "scrim", "term", "ink", "body", "muted",
  "placeholder", "primary", "on", "signal", "info", "success", "warning", "danger", "line", "focus",
  "card", "popover", "soft", "label", "meta", "aui", "xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl",
  "4xl", "5xl", "6xl", "7xl", "8xl", "9xl", "thin", "extralight", "light", "medium", "semibold", "bold",
  "extrabold", "hairline", "tight", "snug", "relaxed", "loose", "tighter", "wider", "widest", "wide", "mono",
  "sans", "serif", "block", "inline", "flex", "grid", "table", "contents", "hidden", "visible", "invisible",
  "collapse", "static", "fixed", "absolute", "relative", "sticky", "row", "col", "wrap", "nowrap", "solid",
  "dashed", "dotted", "double", "scroll", "clip", "ellipsis", "balance", "pretty", "words", "all", "keep",
  "break", "pre", "inside", "outside", "disc", "decimal", "cover", "contain", "fill", "alternate", "forwards",
  "backwards", "both", "infinite", "paused", "running", "linear", "ease-in", "ease-out", "ease-in-out", "spring",
  "bounce", "step-start", "step-end", "transform", "opacity", "color", "background", "border", "shadow", "ring",
  "blur", "brightness", "contrast", "grayscale", "hue", "invert", "saturate", "sepia", "drop", "backdrop",
  "filter", "perspective", "flat", "3d", "pan", "manipulation", "pinch", "zoom", "resize", "pointer", "default",
  "move", "text", "wait", "help", "not-allowed", "grab", "grabbing", "crosshair", "cell", "copy", "alias",
  "progress", "vertical", "underline", "overline", "line-through", "decoration", "wavy", "from", "via", "to",
  "initial", "unset", "revert", "inset", "inside", "square", "video", "portrait", "landscape", "caption",
  "fixed", "local", "clip", "ellipsis", "fade", "zoom-in", "zoom-out", "pan-x", "pan-y", "pan-left",
  "pan-right", "pan-up", "pan-down", "pinch-zoom", "manipulation", "color", "luminance", "alpha", "match",
  "add", "subtract", "intersect", "exclude", "slice", "full", "icon", "solid", "outline", "none", "strict",
  "loose", "normal", "small-caps", "ordinal", "slashed-zero", "lining", "oldstyle", "proportional",
  "tabular", "stacked", "diagonal", "fractions", "modern", "oldstyle", "prose", "sm", "base", "md", "lg", "xl",
]);

const FILE_EXT = /\.(?:[cm]?[jt]sx?|json|css|html?|md|txt|sol|rs|py|go|sh|ya?ml|toml|lock|log|csv|xml|sql|svg|png|jpe?g|webp|ico|map)$/i;
const BAD_TOKEN_CHARS = /[\\^|$?;{}"'`\s]/;

function splitTopLevelVariant(token) {
  let depth = 0;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === "[" || ch === "(") depth += 1;
    else if (ch === "]" || ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === ":" && depth === 0) return { variant: token.slice(0, i), rest: token.slice(i + 1) };
  }
  return null;
}

function isUtilityToken(token) {
  if (!token || BAD_TOKEN_CHARS.test(token)) return false;
  if (BARE_UTILITIES.has(token)) return true;
  if (token.startsWith("-")) return isUtilityToken(token.slice(1));
  if (token.includes("[") || token.includes("]")) {
    if (!(token.includes("[") && token.includes("]"))) return false;
    if (token.startsWith("[")) return /^\[(?:--[a-z0-9-]+|[a-z][a-z0-9-]*):[^\]]+\]$/i.test(token);
    const bracket = token.indexOf("[");
    const prefix = token.slice(0, bracket);
    if (!prefix.endsWith("-")) return false;
    const first = prefix.slice(0, -1).split("-", 1)[0];
    return UTILITY_PREFIXES.has(first) || CUSTOM_PREFIXES.has(first);
  }
  if (token.includes("(") || token.includes(")")) {
    const match = /^([a-z][a-z0-9-]*)\((?:--|[a-z-]+:)[^)]*\)(?:\/[0-9.]+)?$/.exec(token);
    if (!match) return false;
    const first = (match[1] ?? "").split("-", 1)[0];
    return UTILITY_PREFIXES.has(first) || CUSTOM_PREFIXES.has(first);
  }
  if (token.includes("/") && !token.includes("[")) {
    const slash = token.lastIndexOf("/");
    const base = token.slice(0, slash);
    const modifier = token.slice(slash + 1);
    if (!base || !/^(?:\d+(?:\.\d+)?|\[[^\]]+\])$/.test(modifier)) return false;
    return isUtilityToken(base);
  }
  if (!token.includes("-")) return false;
  if (/^(?:aria|data)-/.test(token)) return false;
  if (FILE_EXT.test(token)) return false;
  if (token.includes("/") && token.includes(".")) return false;
  const first = token.split("-", 1)[0];
  if (CUSTOM_PREFIXES.has(first)) return true;
  if (!UTILITY_PREFIXES.has(first)) return false;
  const rest = token.slice(first.length + 1);
  const last = rest.split("-").pop() ?? "";
  if (!last) return false;
  if (first === "rounded" && /^\d+(?:\.\d+)?$/.test(last)) return false;
  if (/^\d/.test(last) || /^\d*\.\d+$/.test(last)) return true;
  if (/^[a-z][a-z0-9-]*$/.test(last) && VALUE_WORDS.has(last)) return true;
  // A multi-word scale suffix such as "ease-in-out" or a theme token not in the list still has a numeric or
  // known tail; anything else in a quoted string is treated as prose, not a class.
  return false;
}

/** True for a token that looks like a Tailwind utility or an app class name. */
export function isTailwindLikeToken(token) {
  if (!token || token.length > 200) return false;
  if (token.startsWith("--") || token.startsWith(".") || token.startsWith("/") || token.startsWith("(") || token.startsWith("#") || token.startsWith("&")) return false;
  if (token.includes("://")) return false;
  if (token.includes("$")) return false;
  const split = splitTopLevelVariant(token);
  if (split) {
    const { variant, rest } = split;
    if (!variant || !rest) return false;
    if (BAD_TOKEN_CHARS.test(variant)) return false;
    if (variant.includes(".")) return false;
    const validVariant = /^[a-z0-9][a-z0-9-]*$/i.test(variant) || /^\[[^\]]+\]$/.test(variant)
      || /^@[a-z0-9-]+$/i.test(variant) || variant === "*" || variant === "**"
      || /^[a-z][a-z0-9-]*(?:\[[^\]]+\])?(?:\/[a-z0-9-]+)?$/i.test(variant);
    if (!validVariant) return false;
    if (variant === "0" || variant === "1" || /^\d+$/.test(variant)) return false;
    return isTailwindLikeToken(rest);
  }
  if (BAD_TOKEN_CHARS.test(token)) return false;
  if (token.startsWith("[")) {
    return /^\[(?:--[a-z0-9-]+|[a-z][a-z0-9-]*):[^\]]+\]$/i.test(token);
  }
  return isUtilityToken(token);
}

/** True for a token whose utility head is a Tailwind prefix (not an app custom class prefix). */
export function isTailwindUtilityToken(token) {
  if (!isTailwindLikeToken(token)) return false;
  let rest = token;
  for (;;) {
    const split = splitTopLevelVariant(rest);
    if (!split) break;
    rest = split.rest;
  }
  if (rest.startsWith("-")) rest = rest.slice(1);
  if (rest.startsWith("[")) return false;
  const match = /^([a-z][a-z0-9-]*)\(/.exec(rest);
  const head = match ? match[1].replace(/-$/, "") : rest.split("-", 1)[0];
  return UTILITY_PREFIXES.has(head ?? "");
}

function countNewlines(source, from, to) {
  let count = 0;
  for (let i = from; i < to; i += 1) if (source.charCodeAt(i) === 10) count += 1;
  return count;
}

function scanTemplate(source, start, startLine) {
  const chunks = [];
  const expressions = [];
  const len = source.length;
  let j = start + 1;
  let chunkStart = j;
  let line = startLine;
  while (j < len) {
    const ch = source[j];
    if (ch === "\\") {
      if (source[j + 1] === "\n") line += 1;
      j += 2;
      continue;
    }
    if (ch === "\n") {
      line += 1;
      j += 1;
      continue;
    }
    if (ch === "`") {
      chunks.push(source.slice(chunkStart, j));
      return { end: j + 1, line, chunks, expressions };
    }
    if (ch === "$" && source[j + 1] === "{") {
      chunks.push(source.slice(chunkStart, j));
      const exprStart = j + 2;
      const exprLine = line;
      const close = skipTemplateExpression(source, exprStart, line);
      expressions.push({ text: source.slice(exprStart, close.end).trim(), line: exprLine, start: exprStart, end: close.end });
      line = close.line;
      j = close.end + 1;
      chunkStart = j;
      continue;
    }
    j += 1;
  }
  chunks.push(source.slice(chunkStart, len));
  return { end: len, line, chunks, expressions };
}

function skipTemplateExpression(source, start, startLine) {
  const len = source.length;
  let k = start;
  let line = startLine;
  let depth = 1;
  while (k < len) {
    const ch = source[k];
    if (ch === "\n") {
      line += 1;
      k += 1;
      continue;
    }
    if (ch === "/" && source[k + 1] === "/") {
      while (k < len && source[k] !== "\n") k += 1;
      continue;
    }
    if (ch === "/" && source[k + 1] === "*") {
      k += 2;
      while (k < len && !(source[k] === "*" && source[k + 1] === "/")) {
        if (source[k] === "\n") line += 1;
        k += 1;
      }
      k = Math.min(len, k + 2);
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      k += 1;
      while (k < len) {
        if (source[k] === "\\") {
          if (source[k + 1] === "\n") line += 1;
          k += 2;
          continue;
        }
        if (source[k] === quote) {
          k += 1;
          break;
        }
        if (source[k] === "\n") line += 1;
        k += 1;
      }
      continue;
    }
    if (ch === "`") {
      const nested = scanTemplate(source, k, line);
      line = nested.line;
      k = nested.end;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return { end: k, line };
    }
    k += 1;
  }
  return { end: len, line };
}

function scanLiterals(source) {
  const literals = [];
  const noise = [];
  const len = source.length;
  let i = 0;
  let line = 1;
  while (i < len) {
    const ch = source[i];
    if (ch === "/" && source[i + 1] === "/") {
      let j = i + 2;
      while (j < len && source[j] !== "\n") j += 1;
      noise.push({ start: i, end: j });
      line += countNewlines(source, i, j);
      i = j;
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      let j = i + 2;
      while (j < len && !(source[j] === "*" && source[j + 1] === "/")) j += 1;
      j = Math.min(len, j + 2);
      noise.push({ start: i, end: j });
      line += countNewlines(source, i, j);
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const start = i;
      const startLine = line;
      let j = i + 1;
      while (j < len) {
        if (source[j] === "\\") {
          j += 2;
          continue;
        }
        if (source[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      if (j > len) j = len;
      const value = source.slice(start + 1, Math.max(start + 1, j - 1));
      literals.push({ kind: "string", start, end: j, line: startLine, value });
      noise.push({ start, end: j });
      line += countNewlines(source, start, j);
      i = j;
      continue;
    }
    if (ch === "`") {
      const start = i;
      const startLine = line;
      const result = scanTemplate(source, start, startLine);
      literals.push({
        kind: "template",
        start,
        end: result.end,
        line: startLine,
        chunks: result.chunks,
        expressions: result.expressions,
      });
      noise.push({ start, end: result.end });
      // String and template literals inside `${...}` are class sources too (ternaries, lookups, nested templates).
      for (const expression of result.expressions) {
        const nested = scanLiterals(source.slice(expression.start, expression.end));
        for (const literal of nested.literals) {
          literals.push({
            ...literal,
            start: literal.start + expression.start,
            end: literal.end + expression.start,
            line: literal.line + expression.line - 1,
            ...(literal.kind === "template"
              ? {
                  expressions: literal.expressions.map((item) => ({
                    ...item,
                    start: item.start + expression.start,
                    end: item.end + expression.start,
                    line: item.line + expression.line - 1,
                  })),
                }
              : {}),
          });
        }
        for (const range of nested.noise) noise.push({ start: range.start + expression.start, end: range.end + expression.start });
      }
      line = result.line + countNewlines(source, Math.max(start, result.end - 1), result.end);
      i = result.end;
      continue;
    }
    if (ch === "\n") line += 1;
    i += 1;
  }
  literals.sort((a, b) => a.start - b.start || a.end - b.end);
  noise.sort((a, b) => a.start - b.start || a.end - b.end);
  return { literals, noise };
}

function rangeContaining(ranges, pos) {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const range = ranges[mid];
    if (pos < range.start) hi = mid - 1;
    else if (pos >= range.end) lo = mid + 1;
    else return range;
  }
  return null;
}

function findMatching(source, openIndex, openChar, closeChar, noiseMap) {
  const len = source.length;
  let depth = 0;
  let i = openIndex;
  while (i < len) {
    const jump = noiseMap.get(i);
    if (jump !== undefined) {
      i = jump;
      continue;
    }
    const ch = source[i];
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return len - 1;
}

function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

function findClassRanges(source, literals, noise) {
  const noiseMap = new Map();
  for (const range of noise) noiseMap.set(range.start, range.end);
  const literalByStart = new Map();
  for (const literal of literals) literalByStart.set(literal.start, literal);
  const ranges = [];
  const mergedNoise = mergeRanges(noise);
  const noiseStarts = mergedNoise.map((r) => r.start);

  const insideNoise = (pos) => {
    let lo = 0;
    let hi = noiseStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const start = noiseStarts[mid];
      const end = mergedNoise[mid].end;
      if (pos < start) hi = mid - 1;
      else if (pos >= end) lo = mid + 1;
      else return true;
    }
    return false;
  };

  const classAttr = /\bclassName\b\s*=\s*/g;
  let match;
  while ((match = classAttr.exec(source))) {
    if (insideNoise(match.index)) continue;
    const pos = match.index + match[0].length;
    const ch = source[pos];
    if (ch === '"' || ch === "'" || ch === "`") {
      const literal = literalByStart.get(pos);
      if (literal) ranges.push({ start: pos, end: literal.end });
    } else if (ch === "{") {
      const close = findMatching(source, pos, "{", "}", noiseMap);
      ranges.push({ start: pos, end: close + 1 });
    }
  }
  const calls = /\b(?:cn|clsx|cva)\s*\(/g;
  while ((match = calls.exec(source))) {
    if (insideNoise(match.index)) continue;
    const open = match.index + match[0].lastIndexOf("(");
    const close = findMatching(source, open, "(", ")", noiseMap);
    ranges.push({ start: open, end: close + 1 });
  }
  return mergeRanges(ranges);
}

function tokensFromTemplateChunks(chunks) {
  const out = [];
  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunk = chunks[idx];
    if (!chunk) continue;
    const parts = chunk.split(/\s+/);
    const leftPartial = idx > 0 && !/^\s/.test(chunk);
    const rightPartial = idx < chunks.length - 1 && !/\s$/.test(chunk);
    let start = 0;
    let end = parts.length;
    if (leftPartial && parts[0] !== "") start = 1;
    if (rightPartial && parts[parts.length - 1] !== "") end = parts.length - 1;
    for (let p = start; p < end; p += 1) if (parts[p]) out.push(parts[p]);
  }
  return out;
}

function prevNonSpace(source, index) {
  for (let i = index - 1; i >= 0; i -= 1) {
    const ch = source[i];
    if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") return i;
  }
  return -1;
}

function nextNonSpace(source, index) {
  for (let i = index; i < source.length; i += 1) {
    const ch = source[i];
    if (ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") return i;
  }
  return -1;
}

function isObjectKey(source, literal) {
  const next = nextNonSpace(source, literal.end);
  if (next === -1 || source[next] !== ":") return false;
  const prev = prevNonSpace(source, literal.start);
  return prev !== -1 && (source[prev] === "{" || source[prev] === ",");
}

function isUnionMember(source, literal) {
  const prev = prevNonSpace(source, literal.start);
  const next = nextNonSpace(source, literal.end);
  return (prev !== -1 && source[prev] === "|") || (next !== -1 && source[next] === "|");
}

function isConcatenated(source, literal) {
  const prev = prevNonSpace(source, literal.start);
  const next = nextNonSpace(source, literal.end);
  return (prev !== -1 && source[prev] === "+") || (next !== -1 && source[next] === "+");
}

function isComparisonOperand(source, literal) {
  const prev = prevNonSpace(source, literal.start);
  const next = nextNonSpace(source, literal.end);
  return (prev !== -1 && source[prev] === "=") || (next !== -1 && source[next] === "=");
}

function concatenationSnippet(source, literal) {
  let start = literal.start;
  let end = literal.end;
  while (start > 0 && literal.start - start < 160 && !"[{;,\n".includes(source[start - 1])) start -= 1;
  while (end < source.length && end - literal.end < 160 && !"]};,\n".includes(source[end])) end += 1;
  return source.slice(start, end).replace(/\s+/g, " ").trim();
}

function templateHasPartialInterpolation(literal) {
  const partials = [];
  for (let i = 0; i < literal.expressions.length; i += 1) {
    const before = literal.chunks[i] ?? "";
    const after = literal.chunks[i + 1] ?? "";
    const leftTouches = before.length > 0 && !/\s$/.test(before);
    const rightTouches = after.length > 0 && !/^\s/.test(after);
    if (leftTouches || rightTouches) partials.push(literal.expressions[i]);
  }
  return partials;
}

/** Class tokens and dynamic template expressions in one source file. */
export function extractSourceClassTokens(source, file = "<source>") {
  const { literals, noise } = scanLiterals(source);
  const ranges = findClassRanges(source, literals, noise);
  const tokens = new Map();
  const dynamic = [];
  const add = (token, line) => {
    if (!token || token.includes("${")) return;
    const location = `${file}:${line}`;
    const existing = tokens.get(token);
    if (!existing) tokens.set(token, [location]);
    else if (existing.length < 3 && !existing.includes(location)) existing.push(location);
  };
  for (const literal of literals) {
    const range = rangeContaining(ranges, literal.start);
    const inClass = range !== null;
    const directAttr = inClass && range.start === literal.start;
    if (literal.kind === "string") {
      if (inClass && isConcatenated(source, literal)) {
        dynamic.push({ file, line: literal.line, expression: concatenationSnippet(source, literal) });
        continue;
      }
      const parts = literal.value.split(/\s+/).filter(Boolean);
      if (inClass) {
        if (directAttr || !isComparisonOperand(source, literal)) for (const token of parts) add(token, literal.line);
      } else if (!isObjectKey(source, literal) && !isUnionMember(source, literal)
        && isQuotedClassString(parts)) {
        for (const token of parts) add(token, literal.line);
      }
      continue;
    }
    if (inClass) {
      for (const expression of templateHasPartialInterpolation(literal)) {
        dynamic.push({ file, line: expression.line, expression: expression.text });
      }
      for (const token of tokensFromTemplateChunks(literal.chunks)) add(token, literal.line);
    } else if (literal.expressions.length === 0) {
      const parts = tokensFromTemplateChunks(literal.chunks);
      if (!isObjectKey(source, literal) && !isUnionMember(source, literal) && isQuotedClassString(parts)) {
        for (const token of parts) add(token, literal.line);
      }
    }
  }
  return { tokens, dynamic };
}

function isQuotedClassString(parts) {
  if (parts.length === 0 || !parts.every(isTailwindLikeToken)) return false;
  if (parts.length > 1) return true;
  const token = parts[0];
  if (BARE_UTILITIES.has(token)) return true;
  return token.includes(":") || token.includes("[") || token.includes("(");
}

/** Class selectors inside CSS text embedded in source strings (vendor components ship inline <style> blocks). */
export function extractInlineCssClasses(source) {
  const { literals } = scanLiterals(source);
  const classes = new Set();
  for (const literal of literals) {
    const text = literal.kind === "string" ? literal.value : literal.chunks.join("");
    if (!text.includes("{") || !text.includes("}")) continue;
    for (const name of extractCssClasses(text)) classes.add(name);
  }
  return classes;
}

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "out", "out-next", "out-pkg", ".tmp", ".tavrix-cache"]);
const SOURCE_EXT = /\.(?:[cm]?[jt]sx?)$/;

function walkSourceFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...walkSourceFiles(path, base));
    } else if (SOURCE_EXT.test(entry.name)) {
      files.push(path);
    }
  }
  return files.sort();
}

/** Class tokens used across source directories, with file:line locations and dynamic template sites. */
export function collectSourceTokens(sourceDirs, cwd = process.cwd()) {
  const tokens = new Map();
  const dynamic = [];
  const inlineCssClasses = new Set();
  const files = [];
  for (const dir of sourceDirs) {
    const absolute = resolve(cwd, dir);
    if (!existsSync(absolute)) throw new Error(`source path not found: ${dir}`);
    files.push(...walkSourceFiles(absolute));
  }
  for (const path of files) {
    const display = relative(cwd, path).split(sep).join("/");
    const text = readFileSync(path, "utf8");
    const result = extractSourceClassTokens(text, display);
    for (const name of extractInlineCssClasses(text)) inlineCssClasses.add(name);
    for (const [token, locations] of result.tokens) {
      const existing = tokens.get(token);
      if (!existing) tokens.set(token, [...locations]);
      else for (const loc of locations) if (existing.length < 3 && !existing.includes(loc)) existing.push(loc);
    }
    dynamic.push(...result.dynamic);
  }
  return { tokens, dynamic, inlineCssClasses, files: files.length };
}

const MARKER_CLASSES = new Set(["group", "peer", "dark"]);

/** Tokens with no selector in the built stylesheets (Tailwind marker classes are not selectors). */
export function checkClassTokens(tokens, cssClasses) {
  const missing = [];
  for (const [token, files] of tokens) {
    if (MARKER_CLASSES.has(token) || token.startsWith("group/") || token.startsWith("peer/")) continue;
    if (!cssClasses.has(token)) missing.push({ token, files });
  }
  return missing.sort((a, b) => a.token.localeCompare(b.token));
}

const SCRIPT_MARKERS = [
  ["__reactFiber", "react-dom"],
  ["xterm-helper-textarea", "xterm"],
  ["cm-content", "CodeMirror"],
  ["katex", "KaTeX"],
  ["mermaid", "Mermaid"],
  ["framer", "Framer Motion"],
  ["Tùy chọn theo thiết bị, chỉ lưu trong trình duyệt này", "Vietnamese dictionary"],
  ["Per-device preferences, stored in this browser only", "English dictionary"],
  ["next-hmr-refresh", "Next.js App Router runtime"],
  ["__core-js_shared__", "core-js polyfills"],
];

/** Which library or dictionary a script mostly holds, by its marker. */
export function identifyScript(text) {
  for (const [marker, label] of SCRIPT_MARKERS) {
    if (text.includes(marker)) return { label, marker };
  }
  return { label: "app code / other", marker: null };
}

function emptyTotals() {
  return { count: 0, raw: 0, brotli: 0 };
}

/** First-load report for `<buildDir>/index.html`. */
export function collectFirstLoad(buildDir) {
  const root = resolve(buildDir);
  const indexPath = join(root, "index.html");
  if (!existsSync(indexPath)) throw new Error(`no index.html under ${root}`);
  const refs = parseIndexReferences(readFileSync(indexPath, "utf8"));
  const byType = { script: emptyTotals(), style: emptyTotals(), font: emptyTotals() };
  const files = [];
  for (const ref of refs) {
    const path = resolve(root, `.${ref.url}`);
    if (!path.startsWith(root + sep) && path !== root) continue;
    if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`index.html references missing file: ${ref.url}`);
    const buffer = readFileSync(path);
    const raw = buffer.length;
    const brotli = brotliSize(buffer);
    const entry = { kind: ref.kind, url: ref.url, path, raw, brotli };
    if (ref.kind === "script") entry.text = buffer.toString("utf8");
    files.push(entry);
    const totals = byType[ref.kind];
    totals.count += 1;
    totals.raw += raw;
    totals.brotli += brotli;
  }
  const styles = files.filter((f) => f.kind === "style").sort((a, b) => b.raw - a.raw);
  let largestStyle = null;
  if (styles[0]) {
    const css = readFileSync(styles[0].path, "utf8");
    largestStyle = { url: styles[0].url, raw: styles[0].raw, brotli: styles[0].brotli, rules: countCssRules(css) };
  }
  const topScripts = files
    .filter((f) => f.kind === "script")
    .sort((a, b) => b.raw - a.raw)
    .slice(0, 5)
    .map((f) => {
      const identity = identifyScript(f.text ?? "");
      return { url: f.url, raw: f.raw, brotli: f.brotli, label: identity.label, marker: identity.marker };
    });
  const total = files.reduce((acc, f) => ({ count: acc.count + 1, raw: acc.raw + f.raw, brotli: acc.brotli + f.brotli }), emptyTotals());
  return { buildDir: root, fileCount: files.length, byType, total, largestStyle, topScripts, files: files.map(({ text: _text, ...rest }) => rest) };
}

function pct(part, whole) {
  if (!whole) return "n/a";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

export function formatReport(report) {
  const lines = [];
  lines.push(`First load of ${join(report.buildDir, "index.html")}: ${report.fileCount} files`);
  for (const kind of ["script", "style", "font"]) {
    const t = report.byType[kind];
    lines.push(`  ${kind.padEnd(6)} ${String(t.count).padStart(2)} files  raw ${String(t.raw).padStart(9)} B  brotli(q9) ${String(t.brotli).padStart(8)} B`);
  }
  lines.push(`  ${"total".padEnd(6)} ${String(report.total.count).padStart(2)} files  raw ${String(report.total.raw).padStart(9)} B  brotli(q9) ${String(report.total.brotli).padStart(8)} B`);
  if (report.largestStyle) {
    const s = report.largestStyle;
    lines.push(`Largest stylesheet: ${s.url}`);
    lines.push(`  raw ${s.raw} B, brotli(q9) ${s.brotli} B, ${s.rules} rules`);
  }
  lines.push("Five largest scripts:");
  report.topScripts.forEach((s, index) => {
    const marker = s.marker ? ` (${s.marker})` : "";
    lines.push(`  ${index + 1}. ${s.url}  raw ${s.raw} B, brotli(q9) ${s.brotli} B — ${s.label}${marker}`);
  });
  return lines.join("\n");
}

function walkCssFiles(dir) {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      files.push(...walkCssFiles(path));
    } else if (entry.name.toLowerCase().endsWith(".css")) {
      files.push(path);
    }
  }
  return files.sort();
}

/** Check source class tokens against all CSS files in a build directory. */
export function checkBuild(buildDir, sourceDirs, cwd = process.cwd()) {
  const root = resolve(buildDir);
  const cssFiles = walkCssFiles(root);
  const builtCssClasses = new Set();
  for (const file of cssFiles) {
    for (const name of extractCssClasses(readFileSync(file, "utf8"))) builtCssClasses.add(name);
  }
  const { tokens, dynamic, inlineCssClasses, files: sourceFileCount } = collectSourceTokens(sourceDirs, cwd);
  const cssClasses = new Set([...builtCssClasses, ...inlineCssClasses]);
  const missing = checkClassTokens(tokens, cssClasses);
  const missingUtilities = missing.filter((item) => isTailwindUtilityToken(item.token));
  return { cssFiles: cssFiles.length, builtCssClasses: builtCssClasses.size, inlineCssClasses: inlineCssClasses.size, cssClasses: cssClasses.size, sourceFileCount, tokenCount: tokens.size, missing, missingUtilities, dynamic };
}

export function formatCheck(result, sourceDirs) {
  const lines = [];
  lines.push(`Class check: ${result.tokenCount} tokens from ${result.sourceFileCount} files under ${sourceDirs.join(", ")}`);
  lines.push(`Built CSS: ${result.builtCssClasses} class selectors in ${result.cssFiles} stylesheets (${result.inlineCssClasses} more inline in source)`);
  lines.push(`Missing Tailwind utilities: ${result.missingUtilities.length}`);
  for (const item of result.missingUtilities) lines.push(`  ${item.token}  (${item.files.join(", ")})`);
  const otherCount = result.missing.length - result.missingUtilities.length;
  lines.push(`Other class tokens without a built-CSS selector (not Tailwind utilities; vendor inline/demo CSS, unstyled hooks): ${otherCount}`);
  const uniqueDynamic = new Map();
  for (const site of result.dynamic) {
    const key = site.expression;
    const existing = uniqueDynamic.get(key);
    if (existing) existing.count += 1;
    else uniqueDynamic.set(key, { ...site, count: 1 });
  }
  lines.push(`Dynamic class expressions (not statically checkable): ${result.dynamic.length} sites, ${uniqueDynamic.size} distinct`);
  for (const site of [...uniqueDynamic.values()].sort((a, b) => a.expression.localeCompare(b.expression))) {
    lines.push(`  ${site.file}:${site.line}  \${${site.expression}}${site.count > 1 ? `  (x${site.count})` : ""}`);
  }
  return lines.join("\n");
}

function main(argv) {
  const buildArg = argv[0];
  if (!buildArg || buildArg === "--help" || buildArg === "-h") {
    console.error("usage: node scripts/css-report.mjs <build dir> [--check <source dir>...]");
    process.exitCode = buildArg ? 0 : 2;
    return;
  }
  const checkAt = argv.indexOf("--check");
  const sourceDirs = checkAt === -1 ? [] : argv.slice(checkAt + 1);
  const report = collectFirstLoad(buildArg);
  console.log(formatReport(report));
  if (checkAt !== -1) {
    if (sourceDirs.length === 0) {
      console.error("--check needs at least one source directory");
      process.exitCode = 2;
      return;
    }
    const result = checkBuild(buildArg, sourceDirs, process.cwd());
    console.log("");
    console.log(formatCheck(result, sourceDirs));
    if (result.missingUtilities.length > 0) process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath && invokedPath === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
