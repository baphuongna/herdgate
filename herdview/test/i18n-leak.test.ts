import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseSync, type ESTree } from "vite";
import { messageKeys } from "../src/lib/i18n.ts";

const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));
// Use the brief's character class; this is a regression check, not a language detector.
const VI = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/iu;
const COPY_ATTR = new Set(["aria-label", "title", "placeholder", "label", "alt", "description", "confirmLabel", "closeLabel"]);
const legalKeys = new Set<string>(messageKeys());

// Exact, single-use exception. Do not grandfather any new strings.
const EXISTING_VI = new Set([
  "components/chat/ChatDock.tsx: Phiên mới", // S3a moves this to t(); remove at integration
]);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

function* childNodes(value: unknown): Generator<ESTree.Node> {
  if (Array.isArray(value)) {
    for (const item of value) yield* childNodes(item);
  } else if (value && typeof value === "object" && "type" in value && "start" in value) {
    yield value as ESTree.Node;
  }
}

function scan(file: string, source: string) {
  const parsed = parseSync(file, source);
  assert.deepEqual(parsed.errors, [], `${file}: cannot scan invalid TSX`);
  const leaks: { text: string; at: string; attr: string | undefined }[] = [];
  const missing: string[] = [];
  let hardcoded = 0;
  const at = (pos: number) => `${file}:${source.slice(0, pos).split("\n").length}`;
  function visit(node: ESTree.Node, attr?: string, asCopy = false) {
    if (node.type === "JSXAttribute" && node.name.type === "JSXIdentifier" && COPY_ATTR.has(node.name.name)) {
      if (node.value) visit(node.value, node.name.name, true);
      return;
    }
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === "t") {
      const keyNode = node.arguments[0];
      const key = keyNode?.type === "Literal" && typeof keyNode.value === "string" ? keyNode.value
        : keyNode?.type === "TemplateLiteral" && keyNode.expressions.length === 0 ? keyNode.quasis[0]?.value.cooked : null;
      if (key != null && !legalKeys.has(key)) missing.push(`${at(keyNode.start)}: ${key}`);
      asCopy = false; // The key and vars are not English labels.
    }
    const value = node.type === "Literal" && typeof node.value === "string" ? node.value
      : node.type === "JSXText" ? node.value
      : node.type === "TemplateElement" ? node.value.cooked ?? node.value.raw : null;
    if (value !== null) {
      const text = value.trim().normalize("NFC");
      if (VI.test(text)) leaks.push({ text, at: at(node.start), attr });
      else if ((asCopy || node.type === "JSXText") && /[A-Za-z]{2}/.test(text)) hardcoded += 1;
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
  visit(parsed.program);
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
  assert.equal(sample.hardcoded, 0);
});

test("i18n leak guard and report-only hardcoded EN copy inventory", (report) => {
  const debt = new Set(EXISTING_VI);
  const problems: string[] = [];
  const counts: Array<[string, number]> = [];
  for (const path of tsxFiles(srcRoot)) {
    const file = relative(srcRoot, path).replaceAll("\\", "/");
    const { leaks, missing, hardcoded } = scan(file, readFileSync(path, "utf8"));
    problems.push(...missing);
    if (hardcoded) counts.push([file, hardcoded]);
    for (const { text, at, attr } of leaks) {
      if (!attr && file.startsWith("components/") && debt.delete(`${file}: ${text}`)) continue;
      problems.push(`${at}${attr ? ` (${attr})` : ""}: ${text}`);
    }
  }
  counts.sort(([a, n], [b, m]) => m - n || a.localeCompare(b));
  report.diagnostic(`EN copy estimate (JSX text and label attributes; occurrences): ${counts.reduce((total, [, n]) => total + n, 0)}; top 10: ${counts.slice(0, 10).map(([file, n]) => `${file}=${n}`).join(", ")}`);
  report.diagnostic(`Known VI literals still present outside S2a: ${EXISTING_VI.size - debt.size}; unexpected violations: ${problems.length}`);
  assert.deepEqual(problems, [], "Use a key with both EN and VI translations");
});
