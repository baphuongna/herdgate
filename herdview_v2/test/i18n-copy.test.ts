import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { translate, type MessageKey } from "../src/lib/i18n.ts";
import { VI } from "../src/lib/i18n.vi.ts";

/*
 * Copy rules for the three surfaces ticket 11 reviews (docs/specs/2026-12-14-herdview-v2-learn-orca-paseo,
 * 05-ux-rubric.md R8, Paseo's copy rules): a label or hint that is one sentence ends without a period, and a
 * button reads in sentence case.
 *
 * Scope is the components that paint those three screens, named in SCREENS below. Keys are read from the `t("…")`
 * calls in each file (the same Babel parser i18n-leak.test.ts uses — Next ships it, no new dependency), so a string
 * added to one of these components is covered without editing this test.
 *
 * What it cannot check: Vietnamese case (the language has no case rule — VI is held to the period rule only), and
 * whether a hint is one line wide (that is R9's measurement in the rubric, not a property of the string).
 *
 * src/components/** may not use this parser at runtime; this file is a build-time check only.
 */
interface Node { type: string; start: number; loc: { start: { line: number } }; [field: string]: unknown }
const { parse } = createRequire(import.meta.url)("next/dist/compiled/babel/parser") as {
  parse(source: string, options: object): { program: Node; errors: unknown[] };
};

const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));

/** The components behind each screen the rubric reviews, grouped by screen for the failure message. */
const SCREENS: Record<string, string[]> = {
  chat: [
    "components/workbench/WorkbenchChatView.tsx",
    "components/workbench/WorkbenchComposer.tsx",
    "components/workbench/ComposerExtras.tsx",
    "components/workbench/ChatDraftField.tsx",
    "components/workbench/ChatSections.tsx",
    "components/workbench/ChatTranscript.tsx",
    "components/workbench/ComposerModeChip.tsx",
  ],
  settings: [
    "components/settings/SettingsScreen.tsx",
    "components/settings/SettingsContent.tsx",
    "components/settings/SettingsLayer.tsx",
    "components/settings/settings-ui.tsx",
    "components/settings/AppearanceSection.tsx",
    "components/settings/TerminalAlertsSections.tsx",
    "components/settings/MachinesKeysRepliesSections.tsx",
    "components/settings/DataAboutSections.tsx",
    "components/settings/GuideTips.tsx",
  ],
  "needs you": ["components/agents/NeedsYouScreen.tsx", "components/agents/agents-model.ts", "ui/attention/FinishedCard.tsx"],
};

/**
 * A key whose last segment names a label or a hint. Those are the strings R8 puts "no trailing period" on: a result
 * message ("Caches cleared.") and a paragraph of prose keep their period, because they read as sentences on their own.
 */
const LABEL_OR_HINT = /(hint|label|desc|title|subtitle|placeholder|aria|note|text)$/i;

/**
 * Sentence-case exceptions, one entry per key with its reason. A value lands here only when its capital is not
 * Title Case — it is a verb followed by the name of a screen or a product, which keeps its capital in sentence case.
 */
const SENTENCE_CASE_ALLOW: readonly { readonly key: string; readonly why: string }[] = [
  // "Workbench" is the name of the /w screen (and the pane view inside /needs-you links to it).
  { key: "needsYou.openWorkbench", why: "verb + screen name" },
  { key: "tips.openWorkbench", why: "verb + screen name" },
  // "Agents" is the name of the /needs-you route (settings link target `agents`, back-layers.ts).
  { key: "tips.openAgents", why: "verb + screen name" },
];
const ALLOWED_KEYS = new Set(SENTENCE_CASE_ALLOW.map((entry) => entry.key));

interface Use { key: string; tag: string | null; at: string }

function* childNodes(value: unknown): Generator<Node> {
  if (Array.isArray(value)) {
    for (const item of value) yield* childNodes(item);
  } else if (value && typeof value === "object" && "type" in value && "start" in value) {
    yield value as Node;
  }
}

/** Every `t("key")` in a file, with the JSX element it is rendered inside (the nearest tag, or null). */
function usesIn(file: string, source: string): Use[] {
  const parsed = parse(source, { sourceType: "module", plugins: ["jsx", "typescript"], errorRecovery: true });
  assert.deepEqual(parsed.errors, [], `${file}: cannot scan invalid TSX`);
  const uses: Use[] = [];
  const walk = (node: Node, tags: string[]): void => {
    const inner = node.type === "JSXElement" ? [...tags, jsxName(node)] : tags;
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const args = node.arguments as Node[];
      if (callee.type === "Identifier" && callee.name === "t" && args.length > 0 && (args[0] as Node).type === "StringLiteral") {
        uses.push({ key: String((args[0] as Node).value), tag: inner.length > 0 ? inner[inner.length - 1] : null, at: `${file}:${node.loc.start.line}` });
      }
    }
    // Each field, not the node: `childNodes` on the node itself yields the node (it has `type` and `start`).
    for (const value of Object.values(node)) for (const child of childNodes(value)) walk(child, inner);
  };
  walk(parsed.program, []);
  return uses;
}

/** The tag a JSX element opens with: `Button`, `button`, `kit.IconButton`. */
function jsxName(node: Node): string {
  return tagName((node.openingElement as Node).name as Node);
}

function tagName(name: Node): string {
  if (name.type === "JSXIdentifier") return String(name.name);
  if (name.type === "JSXMemberExpression") return `${tagName(name.object as Node)}.${String((name.property as Node).name)}`;
  return "?";
}

const uses = Object.entries(SCREENS).flatMap(([screen, files]) =>
  files.flatMap((file) => usesIn(`${screen}/${file}`, readFileSync(join(srcRoot, file), "utf8"))),
);

test("the scan reads the three screens (a parser that stops finding keys must fail, not pass)", () => {
  assert.ok(uses.length >= 200, `expected ≥ 200 t("…") uses across the three screens, read ${uses.length}`);
  assert.deepEqual([...new Set(uses.map((use) => use.at.split(":")[0].split("/")[0]))].sort(), ["chat", "needs you", "settings"]);
});

test("a one-sentence label or hint ends without a period, in both languages", () => {
  const problems: string[] = [];
  for (const use of uses) {
    if (!LABEL_OR_HINT.test(use.key)) continue;
    for (const [lang, text] of [["en", translate("en", use.key as MessageKey)], ["vi", VI[use.key as MessageKey]]] as const) {
      if (!text) continue;
      // Two sentences ("… answer. Retry re-renders the view.") are prose and keep their period; `". "` is the tell.
      if (text.trimEnd().endsWith(".") && !text.includes(". ")) problems.push(`${lang} ${use.key} ends with "." (${use.at}): ${JSON.stringify(text)}`);
    }
  }
  assert.deepEqual([...new Set(problems)].sort(), [], "A label or hint of one sentence takes no trailing period");
});

test("a button in English reads in sentence case", () => {
  const problems: string[] = [];
  for (const use of uses) {
    if (!use.tag || !/button/i.test(use.tag)) continue;
    if (ALLOWED_KEYS.has(use.key)) continue;
    const text = translate("en", use.key as MessageKey);
    // Placeholders ({name}, {n}) are not words; punctuation is not a capital.
    const words = text
      .replace(/\{[^}]*\}/g, " ")
      .split(/\s+/)
      .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
      .filter((word) => word.length > 0);
    if (words.length < 2) continue;
    // "SSH", "JSON": an all-caps word is an acronym, not a capitalised word — on its own it is not Title Case.
    if (words.every((word) => word.length > 1 && word === word.toUpperCase())) continue;
    if (words.every((word) => /^\p{Lu}/u.test(word))) problems.push(`${use.key} (${use.at}) button label is Title Case: ${JSON.stringify(text)}`);
  }
  assert.deepEqual([...new Set(problems)].sort(), [], "A button label in English is sentence case; a screen or product name keeps its capital and is listed in SENTENCE_CASE_ALLOW");
});
