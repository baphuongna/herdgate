/*
 * Kit recipe 25 — ItemDocs: the documentation of one thing, as a reading column (2026-12-10 TavrixUI rebuild, the
 * Catalog's Docs pane; 01-learn.md §5). The sections keep one order — when to use, when not to, usage, props,
 * accessibility, keyboard, responsive, motion, requirements, notes for agents, related — and an empty one is not drawn.
 * Free bases: `separator` (through SectionHeader, the one heading above every list) and `kbd` (the key chips: the line
 * "Enter / Space: Activate the button" reads as [Enter] [Space] Activate the button). The recipe does not know where
 * documentation comes from and loads nothing: the caller hands it plain data, the import path this app uses, and
 * `onOpen` for a link to another item.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Kbd } from "@tavrix/components/kbd/index";
import "@tavrix/components/kbd/index.css";
import { useT, type MessageKey } from "@/lib/i18n";
import { SectionHeader } from "./SectionHeader.tsx";

/** A link to another documented item: its caller-defined key and the name shown. */
export interface DocRef { key: string; label: string }
/** One line that may point at the thing to use instead. */
export interface DocLine { text: string; link?: DocRef }
export interface DocProp { name: string; type: string | null; default: string | null; description: string }

export interface ItemDocsData {
  whenToUse: readonly string[];
  whenNotToUse: readonly DocLine[];
  /** A code snippet, copied as given */
  usage: string;
  props: readonly DocProp[];
  accessibility: readonly string[];
  /** "Enter / Space: Activate the button" — keys, a colon, what they do */
  keyboard: readonly string[];
  responsive: readonly string[];
  motion: readonly string[];
  requirements: readonly string[];
  notesForAi: readonly string[];
  related: readonly DocRef[];
}

export interface ItemDocsProps {
  doc: ItemDocsData;
  /** What this app imports (a kit recipe's `@tavrix/…` path): the note under the snippet names it, so the snippet's own paths are not read as ours. */
  importPath: string;
  /** Follows a link to another documented item — an alternative under "when not to use", or a related one. */
  onOpen: (ref: DocRef) => void;
  testId?: string;
}

/* ---------- keyboard lines ---------- */

const KEY_WORDS = /arrow(?:[\s/]*(?:up|down|left|right))?|arrows?|page(?:[\s/]*(?:up|down))?|pgup|pgdn|escape|esc|enter|return|space|home|end|delete|backspace|del|insert|ins|shift|ctrl|control|alt|option|cmd|command|meta|mod|tab|context|menu|keys?|type|click|any|character/gi;
const GLYPHS = /[⌘⇧⌥⌃←→↑↓↵⌫⌦]/g;
/** A run of tokens is key names when, with the key words and the glyphs removed, no word of two or more letters is left. */
const keyLike = (run: string): boolean => !/[A-Za-z]{2,}/.test(run.replace(GLYPHS, " ").replace(KEY_WORDS, ""));

/**
 * "Enter / Space: Activate the button" → `{ combos: ["Enter", "Space"], text: "Activate the button" }`; null when the
 * line is prose (no colon close to the start, or words that are not keys before it).
 */
export function splitKeys(line: string): { combos: string[]; text: string } | null {
  const colon = line.indexOf(": ");
  if (colon < 1 || colon > 60) return null;
  const combos = line.slice(0, colon).split(" / ").map((combo) => combo.trim());
  const text = line.slice(colon + 2).trim();
  if (!text || combos.some((combo) => !combo || !keyLike(combo))) return null;
  return { combos, text };
}

/** The vendor's glyphs, as the key names its `kbd` draws. */
const GLYPH_NAMES: Readonly<Record<string, string>> = { "⌘": "cmd", "⇧": "shift", "⌥": "alt", "⌃": "ctrl", "←": "left", "→": "right", "↑": "up", "↓": "down", "↵": "enter", "⌫": "backspace", "⌦": "delete" };
/** Spellings the vendor's `kbd` knows under another name. */
const SPELLINGS: Readonly<Record<string, string>> = {
  command: "cmd", meta: "cmd", control: "ctrl", option: "alt", return: "enter", escape: "esc", del: "delete",
  arrowup: "up", arrowdown: "down", arrowleft: "left", arrowright: "right", pgup: "pageup", pgdn: "pagedown",
};
// A regex, not a `new Set` at the top level: a constructor call there reads as a side effect to the bundler, which
// then keeps the module it lives in for every screen.
const MODIFIERS = /^(?:mod|cmd|ctrl|alt|shift)$/;
const isKey = (token: string): boolean => /^(?:mod|cmd|ctrl|alt|shift|enter|esc|tab|space|backspace|delete|up|down|left|right|pageup|pagedown|home|end|f\d{1,2}|[a-z0-9]|[^a-z0-9\s])$/.test(token);

/**
 * One alternative as the key names the vendor's `kbd` draws: "Shift + Enter" → [["shift", "enter"]], "⌘K" → [["cmd", "K"]].
 * Two or more keys in one run are alternatives — "Alt ← →" is Alt+← or Alt+→ — so each comes with the shared modifiers.
 * Null when the run is not only keys ("Shift + arrows", "A–Z", "Context menu key"): the line shows it as written.
 */
export function keyCombos(combo: string): string[][] | null {
  const run = combo.trim();
  if (/^[^a-z0-9\s]$/i.test(run)) return [[run]]; // "+" or "/" on its own is a key
  const tokens = run.replace(GLYPHS, (glyph) => ` ${GLYPH_NAMES[glyph]} `)
    .split(/\s*(?:\+|\s)\s*/).filter(Boolean)
    .map((token) => SPELLINGS[token.toLowerCase()] ?? token.toLowerCase());
  for (let at = tokens.length - 2; at >= 0; at--) { // "Page Up" is two words for one key
    if (tokens[at] === "page" && (tokens[at + 1] === "up" || tokens[at + 1] === "down")) tokens.splice(at, 2, `page${tokens[at + 1]}`);
  }
  if (!tokens.length || tokens.some((token) => !isKey(token))) return null;
  const modifiers = tokens.filter((token) => MODIFIERS.test(token));
  const keys = tokens.filter((token) => !MODIFIERS.test(token));
  // A function key keeps its capital, the way it reads on the keyboard ("F2"); the vendor uppercases single letters itself.
  const spelled = (list: string[]): string[] => list.map((token) => /^f\d{1,2}$/.test(token) ? token.toUpperCase() : token);
  return keys.length > 1 ? keys.map((key) => spelled([...modifiers, key])) : [spelled(tokens)];
}

/** The vendor's visually hidden text class: a separator the eye reads from the chips, the ear from this word. */
const Sr = ({ children }: { children: ReactNode }) => <span className="ui-kbdc__sr">{children}</span>;

/** The alternatives before the colon, one chip each, a slash between them. */
function KeyChips({ combos }: { combos: readonly string[] }) {
  const { t } = useT();
  const chips = combos.flatMap((combo) => keyCombos(combo) ?? [[combo]]);
  return (
    <span className="hv-docs__keys">
      {chips.map((keys, at) => (
        <span key={`${keys.join("+")}-${at}`} className="hv-docs__combo">
          {at > 0 && <><span className="hv-docs__slash" aria-hidden="true">/</span><Sr>{t("kit.docs.keyOr")}</Sr></>}
          <Kbd size="md" keys={keys} />
        </span>
      ))}
    </span>
  );
}

function KeyList({ lines }: { lines: readonly string[] }) {
  return (
    <ul className="hv-docs__list hv-docs__list--keys">
      {lines.map((line, index) => {
        const split = splitKeys(line);
        return split
          ? (
            <li key={index}>
              <KeyChips combos={split.combos} />
              <span className="hv-docs__linetext">{split.text}</span>
            </li>
          )
          : <li key={index}>{line}</li>;
      })}
    </ul>
  );
}

/* ---------- building blocks ---------- */

/** One section: the kit's heading above a hairline, an optional action at the end of that line, then the content. */
export function DocSection({ title, count, action, children, testId }: {
  title: string;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="hv-docs__section" data-testid={testId}>
      <div className="hv-docs__head">
        <SectionHeader as="h3" label={title} count={count} />
        {action != null && <div className="hv-docs__action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Props as a text table (column names, one row per prop); in a narrow column each row stacks with its labels. */
export function PropsTable({ rows, testId }: { rows: readonly DocProp[]; testId?: string }) {
  const { t } = useT();
  const head: MessageKey[] = ["kit.docs.propName", "kit.docs.propType", "kit.docs.propDefault", "kit.docs.propDescription"];
  return (
    <table className="hv-docs__props" data-testid={testId}>
      <caption className="ui-kbdc__sr">{t("kit.docs.props")}</caption>
      <thead>
        <tr>{head.map((key) => <th key={key} scope="col">{t(key)}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.name}-${index}`}>
            <td data-label={t(head[0])}><code>{row.name}</code></td>
            <td data-label={t(head[1])}>{row.type ? <code>{row.type}</code> : null}</td>
            <td data-label={t(head[2])}>
              {row.default ? <code>{row.default}</code> : <span className="hv-docs__none" aria-label={t("kit.docs.noDefault")}>—</span>}
            </td>
            <td data-label={t(head[3])}>{row.description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RefButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button type="button" className="hv-docs__ref" onClick={onOpen}>
      <ArrowRight size={14} aria-hidden="true" />
      {label}
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const { t } = useT();
  const [state, setState] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    timer.current = window.setTimeout(() => setState(null), 1400);
  };
  const word = state === "copied" ? t("kit.docs.copied") : state === "failed" ? t("kit.docs.copyFailed") : t("kit.docs.copy");
  return (
    <button type="button" className="hv-docs__copy" data-state={state ?? undefined} onClick={() => void copy()}>
      <span role="status">{word}</span>
    </button>
  );
}

/* ---------- the recipe ---------- */

export function ItemDocs({ doc, importPath, onOpen, testId }: ItemDocsProps) {
  const { t } = useT();
  const bullets = (lines: readonly string[]) => <ul className="hv-docs__list">{lines.map((line, index) => <li key={index}>{line}</li>)}</ul>;
  /** A section of plain lines; not drawn when there is nothing to say. */
  const plain = (field: "accessibility" | "responsive" | "motion" | "requirements" | "notesForAi", label: MessageKey, id: string) =>
    doc[field].length > 0 && <DocSection key={field} title={t(label)} testId={`docs-${id}`}>{bullets(doc[field])}</DocSection>;
  return (
    <div className="hv-docs" data-testid={testId}>
      {doc.whenToUse.length > 0 && (
        <DocSection title={t("kit.docs.whenToUse")} testId="docs-when-to-use">{bullets(doc.whenToUse)}</DocSection>
      )}
      {doc.whenNotToUse.length > 0 && (
        <DocSection title={t("kit.docs.whenNotToUse")} testId="docs-when-not-to-use">
          <ul className="hv-docs__list">
            {doc.whenNotToUse.map(({ text, link }, index) => (
              <li key={index}>
                {text}
                {link && <RefButton label={link.label} onOpen={() => onOpen(link)} />}
              </li>
            ))}
          </ul>
        </DocSection>
      )}
      {doc.usage && (
        <DocSection title={t("kit.docs.usage")} action={<CopyButton text={doc.usage} />} testId="docs-usage">
          <pre className="hv-docs__code" tabIndex={0} dir="ltr" aria-label={t("kit.docs.usage")}><code>{doc.usage}</code></pre>
          <p className="hv-docs__note">{t("kit.docs.pathNoteLead")} <code>{importPath}</code> {t("kit.docs.pathNoteTail")}</p>
        </DocSection>
      )}
      {doc.props.length > 0 && <DocSection title={t("kit.docs.props")} count={doc.props.length} testId="docs-props"><PropsTable rows={doc.props} /></DocSection>}
      {plain("accessibility", "kit.docs.accessibility", "accessibility")}
      {doc.keyboard.length > 0 && <DocSection title={t("kit.docs.keyboard")} testId="docs-keyboard"><KeyList lines={doc.keyboard} /></DocSection>}
      {plain("responsive", "kit.docs.responsive", "responsive")}
      {plain("motion", "kit.docs.motion", "motion")}
      {plain("requirements", "kit.docs.requirements", "requirements")}
      {plain("notesForAi", "kit.docs.notesForAi", "notes")}
      {doc.related.length > 0 && (
        <DocSection title={t("kit.docs.related")} testId="docs-related">
          <ul className="hv-docs__refs">
            {doc.related.map((ref) => <li key={ref.key}><RefButton label={ref.label} onOpen={() => onOpen(ref)} /></li>)}
          </ul>
        </DocSection>
      )}
    </div>
  );
}
