// Node ESM hooks that let a test import src/lib files the way Next/Turbopack resolves them, with no bundler (D26: vite is
// not installed in v2). `@tavrix/x` is the codegen's `.tavrix/x`, `@/x` is `src/x`, an extensionless relative path
// gets `.ts`, and a bare `.json` import loads as JSON (a bundler allows it, Node asks for an import attribute).
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function firstExisting(base) {
  for (const extension of EXTENSIONS) {
    const candidate = `${base}${extension}`;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let base = null;
  if (specifier.startsWith("@tavrix/")) base = resolvePath(root, ".tavrix", specifier.slice("@tavrix/".length));
  else if (specifier.startsWith("@/")) base = resolvePath(root, "src", specifier.slice(2));
  else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !/\.[a-z]+$/.test(specifier)) {
    base = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier);
  }
  const found = base ? firstExisting(base) : null;
  if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.endsWith(".json")) {
    return { format: "json", source: readFileSync(fileURLToPath(url), "utf8"), shortCircuit: true };
  }
  return nextLoad(url, context);
}
