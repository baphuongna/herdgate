/*
 * Pure filename → CodeMirror language identifier + display label mapping.
 * Kept free of `@codemirror/*` imports so it never pulls CodeMirror into initial bundles.
 */
import { fileExtension } from "./files.ts";

export type EditorLangId =
  | "typescript"
  | "tsx"
  | "javascript"
  | "jsx"
  | "json"
  | "css"
  | "html"
  | "markdown"
  | "rust"
  | "python"
  | "yaml"
  | "sql"
  | "shell"
  | "toml"
  | "go"
  | "c"
  | "cpp"
  | "dockerfile"
  | "diff"
  | "plain";

export interface EditorLangInfo {
  readonly id: EditorLangId;
  readonly label: string;
}

const BY_EXT: Readonly<Record<string, EditorLangInfo>> = {
  ts: { id: "typescript", label: "TypeScript" },
  mts: { id: "typescript", label: "TypeScript" },
  cts: { id: "typescript", label: "TypeScript" },
  tsx: { id: "tsx", label: "TSX" },
  js: { id: "javascript", label: "JavaScript" },
  mjs: { id: "javascript", label: "JavaScript" },
  cjs: { id: "javascript", label: "JavaScript" },
  jsx: { id: "jsx", label: "JSX" },
  json: { id: "json", label: "JSON" },
  jsonc: { id: "json", label: "JSON" },
  css: { id: "css", label: "CSS" },
  scss: { id: "css", label: "SCSS" },
  html: { id: "html", label: "HTML" },
  htm: { id: "html", label: "HTML" },
  xml: { id: "html", label: "XML" },
  svg: { id: "html", label: "SVG" },
  md: { id: "markdown", label: "Markdown" },
  mdx: { id: "markdown", label: "MDX" },
  markdown: { id: "markdown", label: "Markdown" },
  rs: { id: "rust", label: "Rust" },
  py: { id: "python", label: "Python" },
  pyi: { id: "python", label: "Python" },
  yml: { id: "yaml", label: "YAML" },
  yaml: { id: "yaml", label: "YAML" },
  sql: { id: "sql", label: "SQL" },
  sh: { id: "shell", label: "Shell" },
  bash: { id: "shell", label: "Bash" },
  zsh: { id: "shell", label: "Zsh" },
  fish: { id: "shell", label: "Shell" },
  toml: { id: "toml", label: "TOML" },
  go: { id: "go", label: "Go" },
  c: { id: "c", label: "C" },
  h: { id: "c", label: "C" },
  cc: { id: "cpp", label: "C++" },
  cpp: { id: "cpp", label: "C++" },
  cxx: { id: "cpp", label: "C++" },
  hpp: { id: "cpp", label: "C++" },
  diff: { id: "diff", label: "Diff" },
  patch: { id: "diff", label: "Patch" },
  dockerfile: { id: "dockerfile", label: "Dockerfile" },
};

const BY_NAME: Readonly<Record<string, EditorLangInfo>> = {
  dockerfile: { id: "dockerfile", label: "Dockerfile" },
  makefile: { id: "shell", label: "Makefile" },
  ".bashrc": { id: "shell", label: "Bash" },
  ".zshrc": { id: "shell", label: "Zsh" },
  ".profile": { id: "shell", label: "Shell" },
  ".gitignore": { id: "plain", label: "Gitignore" },
};

export function detectEditorLang(rel: string): EditorLangInfo {
  const name = rel.slice(rel.lastIndexOf("/") + 1).toLowerCase();
  if (name in BY_NAME) return BY_NAME[name]!;
  if (name.startsWith("dockerfile.")) return BY_NAME["dockerfile"]!;
  const ext = fileExtension(rel);
  if (ext && ext in BY_EXT) return BY_EXT[ext]!;
  return { id: "plain", label: "Plain text" };
}
