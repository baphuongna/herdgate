import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// vite's oxc parser is not in v2 (D26). The parser Next itself ships (Babel, pinned with next 16.5.1) reads TSX; no new dependency.
interface Node { type: string; start: number; loc: { start: { line: number } }; [field: string]: unknown }
const { parse } = createRequire(import.meta.url)("next/dist/compiled/babel/parser") as {
  parse(source: string, options: object): { program: Node; errors: unknown[] };
};
import { messageKeys } from "../src/lib/i18n.ts";

const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));
// Use the brief's character class; this is a regression check, not a language detector.
const VI = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/iu;
const COPY_ATTR = new Set(["aria-label", "title", "placeholder", "label", "alt", "description", "confirmLabel", "closeLabel"]);
const legalKeys = new Set<string>(messageKeys());

// Exact, single-use exception. Do not grandfather any new strings.
const EXISTING_VI = new Set<string>();
// The /base and /kit galleries are developer-only showcases (not product copy); everything else must be a key.
const GALLERY_ROOTS = ["app/base/", "app/kit/"];
// kit-first K2/K7 (docs/specs/2026-12-12-herdview-v2-kit-first): src/screens/ holds forks of the kit's screens. English is
// the app's default language and the kit's own English ships as it is; herdview's strings passed into them still use keys.
const FORK_ROOTS = ["screens/agent-inbox-board/", "screens/app-shell/"];
// The scanner also sees enum values and Tailwind class strings in conditionals ("neutral", "flex w-full ..."); those are not copy.
const CLASS_LIKE = /(^|\s)(flex|grid|block|absolute|m-0|min-|w-|h-|text-|bg-|border|rounded|px-|py-|sr-only|opacity|font-|size-|items-|gap-)/;
// Product names and key names that are not translatable copy.
const NOT_COPY = new Set(["Herdview", "Enter y Ctrl+C"]);
const isProse = (text: string): boolean => !NOT_COPY.has(text) && !CLASS_LIKE.test(text) && (/^[A-Z]/.test(text) || /\s/.test(text));

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

function* childNodes(value: unknown): Generator<Node> {
  if (Array.isArray(value)) {
    for (const item of value) yield* childNodes(item);
  } else if (value && typeof value === "object" && "type" in value && "start" in value) {
    yield value as Node;
  }
}

function scan(file: string, source: string) {
  const parsed = parse(source, { sourceType: "module", plugins: ["jsx", "typescript"], errorRecovery: true });
  assert.deepEqual(parsed.errors, [], `${file}: cannot scan invalid TSX`);
  const leaks: { text: string; at: string; attr: string | undefined }[] = [];
  const missing: string[] = [];
  const hardcoded: string[] = [];
  const at = (node: Node) => `${file}:${node.loc.start.line}`;
  function visit(node: Node, attr?: string, asCopy = false) {
    if (node.type === "JSXAttribute" && (node.name as Node).type === "JSXIdentifier" && COPY_ATTR.has((node.name as { name: string }).name)) {
      if (node.value) visit(node.value as Node, (node.name as { name: string }).name, true);
      return;
    }
    if (node.type === "CallExpression" && (node.callee as Node).type === "Identifier" && (node.callee as { name: string }).name === "t") {
      const keyNode = (node.arguments as Node[])[0];
      const key = keyNode?.type === "StringLiteral" ? keyNode.value as string
        : keyNode?.type === "TemplateLiteral" && (keyNode.expressions as unknown[]).length === 0 ? ((keyNode.quasis as Node[])[0]?.value as { cooked?: string }).cooked : null;
      if (key != null && !legalKeys.has(key)) missing.push(`${at(keyNode)}: ${key}`);
      asCopy = false; // The key and vars are not English labels.
    }
    const value = node.type === "StringLiteral" || node.type === "JSXText" ? node.value as string
      : node.type === "TemplateElement" ? ((node.value as { cooked?: string; raw: string }).cooked ?? (node.value as { raw: string }).raw) : null;
    if (value !== null) {
      const text = value.trim().normalize("NFC");
      if (VI.test(text)) leaks.push({ text, at: at(node), attr });
      else if ((asCopy || node.type === "JSXText") && /[A-Za-z]{2}/.test(text)) hardcoded.push(`${at(node)}: ${text}`);
    }
    for (const [field, value] of Object.entries(node)) {
      // Only count copy-shaped expressions, not classes, call arguments, condition tests,
      // member lookups or internal keys. The VI and unknown-key guards still visit everything.
      const copy = node.type === "JSXExpressionContainer" ? asCopy || field === "expression"
        : node.type === "JSXElement" || node.type === "JSXFragment" ? field === "children"
        : asCopy && (node.type === "TemplateLiteral" && field === "quasis"
          || node.type === "ConditionalExpression" && field !== "test"
          || node.type === "LogicalExpression" && field === "right");
      for (const child of childNodes(value)) {
        visit(child, attr, copy && !(node.type === "JSXAttribute"));
      }
    }
  }
  visit(parsed.program as Node);
  return { leaks, missing, hardcoded };
}

test("i18n scanner sees multiline JSX, quoted/template strings, and static t() keys, not comments", () => {
  const sample = scan("sample.tsx", `// "Bỏ qua"
    const unused = \`Đang chạy\`;
    const ui = <p aria-label={'Cần bạn'} title={t('nav.needsYou', { n: 2 })}>
      Phiên mới {t(\`missing.key\`)}
    </p>;`);
  assert.deepEqual(sample.leaks.map(({ text, attr }) => [text, attr]), [
    ["Đang chạy", undefined], ["Cần bạn", "aria-label"], ["Phiên mới", undefined],
  ]);
  assert.deepEqual(sample.missing, ["sample.tsx:4: missing.key"]);
  assert.deepEqual(sample.hardcoded, []);
});

test("i18n leak guard and report-only hardcoded EN copy inventory", (report) => {
  const debt = new Set(EXISTING_VI);
  const problems: string[] = [];
  const inline: string[] = [];
  const counts: Array<[string, number]> = [];
  for (const path of tsxFiles(srcRoot)) {
    const file = relative(srcRoot, path).replaceAll("\\", "/");
    const { leaks, missing, hardcoded } = scan(file, readFileSync(path, "utf8"));
    problems.push(...missing);
    if (hardcoded.length) counts.push([file, hardcoded.length]);
    if (![...GALLERY_ROOTS, ...FORK_ROOTS].some((root) => file.startsWith(root))) inline.push(...hardcoded.filter((line) => isProse(line.slice(line.indexOf(": ", line.indexOf(":") + 1) + 2))));
    for (const { text, at, attr } of leaks) {
      if (!attr && file.startsWith("components/") && debt.delete(`${file}: ${text}`)) continue;
      problems.push(`${at}${attr ? ` (${attr})` : ""}: ${text}`);
    }
  }
  counts.sort(([a, n], [b, m]) => m - n || a.localeCompare(b));
  report.diagnostic(`EN copy estimate (JSX text and label attributes; occurrences): ${counts.reduce((total, [, n]) => total + n, 0)}; top 10: ${counts.slice(0, 10).map(([file, n]) => `${file}=${n}`).join(", ")}`);
  report.diagnostic(`Known VI literals still present outside S2a: ${EXISTING_VI.size - debt.size}; unexpected violations: ${problems.length}`);
  assert.deepEqual(problems, [], "Use a key with both EN and VI translations");
  assert.deepEqual(inline, [], "Visible/aria English must come from a key (useT), not an inline literal");
});
