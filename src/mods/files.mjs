import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "../..");
export const TREE = join(ROOT, "herdapp");
export const MANIFEST = join(ROOT, "mods.manifest.json");

export function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return fallback; }
}

// What a mod folder holds once Herdr loads it. Tests, editor stubs and tool caches stay behind.
export function shipped(name) {
  return !(name.endsWith(".test.mjs") || name.endsWith(".d.ts") || name === "jsconfig.json"
    || name.startsWith(".") || name === "node_modules" || name === "__pycache__");
}

// Shipped releases contain all supported targets. A checkout can build just its own.
export const DB_BINARY = process.platform === "win32" ? "herdr-db.exe" : "herdr-db";
const DB_RELEASE_DIR = `dist/database-explorer/${process.platform}-${process.arch}`;
export const DB_NOTICES = "THIRD-PARTY-NOTICES.txt";
export const databaseRuntimeAssets = [`${DB_RELEASE_DIR}/${DB_BINARY}`, `${DB_RELEASE_DIR}/${DB_NOTICES}`];
