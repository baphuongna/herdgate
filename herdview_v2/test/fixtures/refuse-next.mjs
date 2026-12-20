// Loaded with --import by test/server-static.test.ts: in that process every import of `next` fails loudly, so a
// server that starts and answers under it has loaded none of Next — what `herdgate view` needs from an npm install.
import { register } from "node:module";

const hook = `export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next" || specifier.startsWith("next/")) throw new Error("next was imported by a static build's server");
  return nextResolve(specifier, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
