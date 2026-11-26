export async function runFrontend(args) {
  const entry = new URL("../src/frontend/main.ts", import.meta.url);
  // Node 22 does not strip TS under node_modules. F7 owns shipping a compiled
  // frontend runtime together with the Ovis image and user service template.
  if (entry.pathname.split("/").includes("node_modules")) {
    throw new Error("Herdgate frontend requires a checkout with the built Ovis image; npm packaging is F7");
  }
  const frontend = await import(entry.href);
  return frontend.runFrontend(args);
}
