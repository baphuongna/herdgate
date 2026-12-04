/**
 * The Herdview relay of the publisher: Herdview's `hv` frames are answered by the Herdview adapter — the
 * class `herdgate host` selects with HERDGATE_HOST_ADAPTER=herdview (src/host/herdview.ts) — so a Herdview
 * page paired into this room drives THIS machine's Herdr: the panes Herdr TUI shows, typed into from the web.
 *
 * Why it lives here (measured 04/12 on the real domain): pairing into the laptop's room was approved in
 * 1–2 s, then the page said "The host did not answer with a Herdview adapter hello" — the publisher answered
 * only its own `op` payloads (term.send, file.read, the mobile TUI stream…). A room has one host leg, so
 * the adapter has to sit inside the publisher.
 *
 * Nothing here can stop the publisher: off (HERDGATE_HERDVIEW=0), no adapter in this install, a bad backend
 * list — each is one log line and a relay that is `null`.
 */

import { existsSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** A Herdview frame: `payload.hv` is the protocol version and `kind` names the message (herdview/src/lib/protocol/hv.ts). */
export function isHerdviewFrame(payload) {
  return typeof payload === "object" && payload !== null && typeof payload.hv === "number" && typeof payload.kind === "string";
}

/** The package root behind a plugin file — plugin/server/<file> is two levels down, through any link Herdr made. */
export function packageRoot(self = fileURLToPath(import.meta.url)) {
  let real = self;
  try {
    real = realpathSync(self);
  } catch {
    /* keep the path as given */
  }
  return join(dirname(real), "..", "..");
}

/** The compiled runtime first (what the npm package ships, `npm run build:view`), then the TS source of a checkout. */
export function herdviewModules(self = fileURLToPath(import.meta.url)) {
  const root = packageRoot(self);
  const compiled = join(root, "dist", "view-runtime");
  return [
    { form: "compiled", adapter: join(compiled, "src", "host", "herdview.js"), core: join(compiled, "herdview", "adapter", "index.js") },
    { form: "source", adapter: join(root, "src", "host", "herdview.ts"), core: join(root, "herdview", "adapter", "index.ts") },
  ];
}

/**
 * The adapter class and where its core is, or null when this install has neither runtime.
 * The core is not loaded here: the adapter opens it on the first frame.
 */
export async function loadHerdviewAdapter({ self, log = () => {} } = {}) {
  for (const candidate of herdviewModules(self)) {
    if (!existsSync(candidate.adapter) || !existsSync(candidate.core)) continue;
    try {
      const module = await import(pathToFileURL(candidate.adapter).href);
      if (typeof module.HerdviewAdapter !== "function") throw new Error("no HerdviewAdapter export");
      return { HerdviewAdapter: module.HerdviewAdapter, form: candidate.form, core: candidate.core };
    } catch (error) {
      log(`herdview: the ${candidate.form} adapter did not load (${candidate.adapter}): ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return null;
}

/** `findHerdr` of `herdgate view` (src/host/view.mjs): the executable the live terminal needs, or null. */
async function findTerminalBin(root, log) {
  try {
    const view = await import(pathToFileURL(join(root, "src", "host", "view.mjs")).href);
    return typeof view.findHerdr === "function" ? view.findHerdr() : null;
  } catch (error) {
    log(`herdview: herdr lookup unavailable (${error instanceof Error ? error.message : String(error)}) — panes stay a mirror`);
    return null;
  }
}

/**
 * The relay for one publisher. `send(device, frame)` carries an adapter frame to the device on the current
 * socket; `scopeOf(device)` is the room's answer for that device (`read` | `act` | null); `devices()` is the
 * room's current device list. Resolves to null, with the reason logged, when there is no relay to have.
 */
export async function createHerdviewRelay({
  env = process.env,
  self = fileURLToPath(import.meta.url),
  send,
  scopeOf,
  devices,
  log = () => {},
  allowAct = false,
  load = loadHerdviewAdapter,
} = {}) {
  if (env.HERDGATE_HERDVIEW === "0") {
    log("herdview: off (HERDGATE_HERDVIEW=0)");
    return null;
  }
  const loaded = await load({ self, log });
  if (!loaded) {
    log("herdview: no Herdview adapter in this install — a Herdview page paired into this room cannot connect (update herdgate; in a checkout run npm run build:view)");
    return null;
  }
  const backends = (env.HERDGATE_HERDVIEW_BACKENDS ?? "hc,tui").split(",").map((name) => name.trim()).filter(Boolean);
  if (backends.some((name) => name !== "hc" && name !== "tui")) {
    log("herdview: HERDGATE_HERDVIEW_BACKENDS must be a comma list of hc,tui (or empty) — not started");
    return null;
  }
  const terminalBin = backends.includes("tui") ? await findTerminalBin(packageRoot(self), log) : null;
  const coreModule = pathToFileURL(loaded.core).href;
  const adapter = new loaded.HerdviewAdapter({
    backends,
    allowAct,
    log: (line) => log(`herdview: ${line}`),
    loadCore: () =>
      import(coreModule).then(({ buildCore }) =>
        buildCore({
          backends,
          ...(terminalBin ? { tuiTerminalBin: terminalBin } : {}),
          log: (line) => log(`herdview: ${line}`),
        }),
      ),
  });
  adapter.attach({
    send,
    scopeOf,
    get devices() {
      return devices();
    },
  });
  adapter.start();
  const panes = !backends.includes("tui")
    ? "no Herdr TUI backend"
    : terminalBin
      ? `live terminal via ${terminalBin}`
      : "panes are a mirror (no herdr executable found)";
  log(
    `herdview: adapter ready from the ${loaded.form} runtime — backends ${backends.join(",") || "none"}; ${panes}; ` +
      `${allowAct ? "act devices may type" : "read-only (the panel's allowAct switch is off)"}`,
  );
  return adapter;
}
