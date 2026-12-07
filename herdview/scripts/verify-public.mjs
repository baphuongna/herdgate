#!/usr/bin/env node
// The public operator window, checked end to end against the build on disk: the login gate, the
// __Host- cookie, an `act` hello with the native terminal, shared read RPCs, the page, shell and
// Catalog/Lab entries byte-identical to <dist>, and the window's deadline printed. Prints no secret: the
// password stays in memory, the cookie is never logged.
//
//   node scripts/verify-public.mjs [--origin https://herdview.phuongnb.io.vn] [--dist <dir>] [--password-file <file>]
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

export const DEFAULT_ORIGIN = "https://herdview.phuongnb.io.vn";

export const DEFAULT_PASSWORD_FILE = join(homedir(), ".config/herdview-operator/password");
export const DEFAULT_DIST = join(homedir(), ".local/share/herdview-operator/dist");
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// Cloudflare Access answers every unauthenticated request with a redirect to its own login host. The
// public window cannot be read through it, and nothing this script does can change that: it is the
// host's front door, not the window's. Recognise it instead of reporting "does not answer 200" (the
// origin answered fine on 08/12 while the smoke test blamed the window and exited 1).
export const ACCESS_FRONT = /^https:\/\/[^/]+\.cloudflareaccess\.com\//i;
export const ACCESS_NEEDS_TOKEN = "cần service token: đặt HERDVIEW_ACCESS_CLIENT_ID + HERDVIEW_ACCESS_CLIENT_SECRET";
export const ACCESS_WS_SKIP = "Access headers cannot reach the WebSocket";
/** The one line a blocked smoke test prints: what answered, and the two variables that open the door. */
export const accessBlockedDetail = (status, host) => `GET / → ${status} ${host}; ${ACCESS_NEEDS_TOKEN}`;

// Both Access variables or neither. A half-set pair is a typo in the drop-in, not a request without a
// token: say which one is missing and stop. Values never leave this function's return value. When the pair is absent
// and Access answers, the smoke test is blocked rather than failed.
export function accessFromEnv(env = process.env) {
  const clientId = String(env.HERDVIEW_ACCESS_CLIENT_ID ?? "").trim();
  const clientSecret = String(env.HERDVIEW_ACCESS_CLIENT_SECRET ?? "").trim();
  if (!clientId && !clientSecret) return undefined;
  if (!clientId) throw new Error("HERDVIEW_ACCESS_CLIENT_ID is missing while HERDVIEW_ACCESS_CLIENT_SECRET is set: set both or neither");
  if (!clientSecret) throw new Error("HERDVIEW_ACCESS_CLIENT_SECRET is missing while HERDVIEW_ACCESS_CLIENT_ID is set: set both or neither");
  return { clientId, clientSecret };
}

/** The asset paths an index.html names: scripts, styles, fonts, icons, the manifest. */
export function assetsOf(html) {
  const out = new Set();
  for (const match of String(html).matchAll(/(?:src|href)="(\/[^"#?]+)"/g)) {
    const path = match[1];
    if (/\.(?:js|mjs|css|woff2?|ttf|png|svg|ico|webmanifest|json)$/.test(path)) out.add(path);
  }
  return [...out];
}

// The waits below are unref'd timers, so a test process never lingers on them. Alone in the event loop
// such a timer lets Node exit before the verdict: measured 06/12, deploy.mjs's verify step exited 0 six
// seconds after a restart with no line and no deadline printed — the first GET had failed while the
// tunnel was registering and the warm-up loop waited on its unref'd timer. Hold the loop until every
// path ends in `finish`.
export async function verifyPublic(options = {}) {
  const keepAlive = setInterval(() => {}, 1 << 30);
  try { return await checkWindow(options); } finally { clearInterval(keepAlive); }
}

async function checkWindow({ resident = false, origin = DEFAULT_ORIGIN, dist = DEFAULT_DIST, password, access, fetchImpl = fetch, WebSocketImpl = WebSocket, now = Date.now, log = line => console.log(line), timeoutMs = 5000, warmupMs = 20_000, sleepMs = 500, sleep = (ms) => new Promise(done => setTimeout(done, ms).unref())}) {
  const checks = [];
  const mismatches = [];
  const check = (name, ok, detail = "") => { checks.push({ name, ok, detail }); return ok; };
  // A check this run cannot make, for a reason outside the window: said out loud, not counted as a pass
  // and not as a failure.
  const skip = (name, detail) => { checks.push({ name, ok: true, skip: true, detail }); };
  let assets = [];
  // Every path ends here: the lines, the verdict, the result.
  const finish = (extra = {}) => {
    const ok = checks.every(c => c.ok);
    for (const c of checks) log(`${c.skip ? "skip" : c.ok ? "ok  " : "FAIL"} ${c.name}${c.detail ? ` — ${c.detail}` : ""}`);
    // Three verdicts, one word each: the window is fine, the window is wrong, or this machine cannot see it.
    log(`PUBLIC operator ${extra.blocked ? "BLOCKED" : ok ? "OK" : "FAILED"} — ${origin}${extra.tail ?? ""}`);
    return { ok, checks, mismatches, expiresAt: extra.expiresAt ?? null, panes: extra.panes ?? null, assets, blocked: extra.blocked ?? null, detail: extra.detail ?? null };
  };
  const accessHeaders = access ? { "CF-Access-Client-Id": access.clientId, "CF-Access-Client-Secret": access.clientSecret } : {};
  const http = async (path, { cookie, body, method = body === undefined ? "GET" : "POST" } = {}) => {
    const res = await fetchImpl(origin + path, { method, redirect: "manual", headers: { origin, ...accessHeaders, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, body });
    const bytes = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, bytes, text: bytes.toString("utf8") };
  };
  // The gate: nothing but the login page is public, and only the password opens it. A window that
  // was just restarted is behind a tunnel that takes a few seconds to register: a 5xx from the edge
  // (530 is Cloudflare's "origin unreachable"), or a connection error, is the tunnel waking up, not
  // the window — so the first GET is repeated for `warmupMs` before it is believed.
  let page0;
  try {
    const until = now() + warmupMs;
    for (;;) {
      try { page0 = await http("/"); if (page0.status < 502 || now() >= until) break; }
      catch (error) { if (now() >= until) throw error; }
      await sleep(sleepMs);
    }
  } catch (error) { check("login gate", false, `GET / failed: ${error.message}`); return finish(); }
  // Recognised only on a redirect: a login page that happens to carry a link to that host is still the window.
  if (!access && page0.status >= 300 && page0.status < 400 && ACCESS_FRONT.test(page0.headers.get("location") ?? "")) {
    const location = page0.headers.get("location");
    const detail = accessBlockedDetail(page0.status, new URL(location).host);
    check("Cloudflare Access is in front", false, detail);
    return finish({ blocked: "cloudflare-access", detail });
  }
  check("login gate", page0.status === 200 && page0.text.includes("__operator/login"), `GET / → ${page0.status}`);
  if (page0.status !== 200) { check("the window is open", false, `${origin} does not answer 200: start it with node scripts/deploy.mjs --expiry 2h`); return finish(); }
  check("assets sit behind the gate", (await http("/assets/none.js")).status === 401);
  const wrong = await http("/__operator/login", { body: new URLSearchParams({ password: "wrong" }).toString() });
  check("a wrong password is refused", wrong.status === 403, `→ ${wrong.status}`);
  const login = await http("/__operator/login", { body: new URLSearchParams({ password }).toString() });
  const setCookie = login.headers.get("set-cookie") ?? "";
  check("login sets a __Host- session cookie", login.status === 303 && /^__Host-herdview_operator=[\w-]{43}; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Strict/.test(setCookie), `→ ${login.status}`);
  const cookie = setCookie.split(";", 1)[0];
  const page = await http("/", { cookie });
  // What the public site serves must be the build on disk, byte for byte.
  const compare = async (path, served) => {
    const file = join(dist, path === "/" ? "index.html" : path);
    let built;
    try { built = readFileSync(file); } catch { mismatches.push({ path, reason: "not in the build" }); return; }
    if (!built.equals(served)) mismatches.push({ path, reason: "bytes differ", public: sha256(served).slice(0, 12), dist: sha256(built).slice(0, 12) });
  };
  await compare("/", page.bytes);
  const chunks = readdirSync(join(dist, "assets"), { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => entry.name);
  const demos = ["CatalogView", "LabTab"].map(stem => chunks.find(name => name.startsWith(`${stem}-`) && name.endsWith(".js")));
  check("the build includes Catalog and Lab", demos.every(Boolean));
  assets = page.status === 200 ? [...new Set([...assetsOf(page.text), "/shell.json", "/sw.js", ...demos.filter(Boolean).map(file => `/assets/${file}`)])] : [];
  for (const path of assets) {
    const asset = await http(path, { cookie });
    if (asset.status !== 200) mismatches.push({ path, reason: `GET → ${asset.status}` });
    else await compare(path, asset.bytes);
  }
  check(`public bytes match ${dist}`, page.status === 200 && assets.length > 0 && mismatches.length === 0,
    mismatches.map(m => `${m.path}: ${m.reason}${m.public ? ` (public ${m.public}, dist ${m.dist})` : ""}`).join("; ") || `${assets.length + 1} file(s)`);
  // The socket: verify the act scope and shared read behavior without executing a write. Node's global
  // WebSocket takes no headers, so a service token cannot ride it; that part of the check is skipped
  // rather than failed when Access is the only way through (the HTTP checks above still ran).
  let hello = { backends: [] };
  let panes = null;
  let socket = null;
  if (access !== undefined && WebSocketImpl === globalThis.WebSocket) {
    for (const name of ["the socket upgrades through the tunnel", "act hello with stream attach", "the native Herdr terminal is offered", "the shared Herdr read RPCs answer"]) skip(name, ACCESS_WS_SKIP);
  } else {
    const s = new WebSocketImpl(origin.replace("https", "wss") + "/ws", { headers: { origin, ...accessHeaders, cookie } });
    socket = s;
    try { await new Promise((ok, fail) => { s.once("open", ok); s.once("error", fail); }); }
    catch (error) { check("the socket upgrades through the tunnel", false, String(error.message)); return finish({ tail: ` — socket: ${error.message}` }); }
    const send = fields => new Promise((resolve, reject) => {
      const on = data => { const m = JSON.parse(String(data)); if (m.payload?.id === fields.payload?.id || m.t === "hello") { s.off("message", on); resolve(m); } };
      s.on("message", on); s.once("error", reject); s.send(JSON.stringify({ v: 1, ...fields }));
    });
    hello = await send({ t: "hello" });
    check("act hello with stream attach", hello.scope === "act" && hello.attachStreamIds === true);
    // Without HERDVIEW_HERDR_BIN (a hand-run run.sh instead of the systemd unit) every pane is a polled
    // snapshot mirror. The user signed off the native terminal (SDD 2026-12-01).
    const native = hello.backends?.find(b => b.backend === "tui")?.nativeTerminal === true;
    check("the native Herdr terminal is offered", native, native ? "" : "start the window with systemctl --user start herdview-operator.service");
    const snap = await send({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "snap", method: "session.snapshot" } });
    panes = snap.payload?.ok ? ((snap.payload.result.snapshot ?? snap.payload.result).panes ?? []).length : `error ${snap.payload?.error?.code}`;
    const spaces = await send({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "spaces", method: "workspace.list" } });
    check("the shared Herdr read RPCs answer", snap.payload?.ok === true && spaces.payload?.ok === true,
      [snap.payload?.error?.code, spaces.payload?.error?.code].filter(Boolean).join(", "));
  }
  // The deadline: the one number the banner shows, so the reviewer knows when the window closes.
  const session = await http("/__operator/session", { cookie });
  let payload = null;
  try { if (session.status === 200) payload = JSON.parse(session.text); } catch { /* missing session */ }
  const expiresAt = payload?.expiresAt ?? null;
  if (resident) {
    check("the window is resident", payload?.resident === true && payload.expiresAt === null
      && payload.idleMs === 43_200_000 && payload.absoluteMs === 2_592_000_000
      && typeof payload.lastSeenAt === "string" && Number.isFinite(Date.parse(payload.lastSeenAt))
      && /; Max-Age=2592000;/.test(setCookie), `GET /__operator/session → ${session.status}`);
  } else {
    const left = expiresAt ? Math.round((Date.parse(expiresAt) - now()) / 60_000) : null;
    check("the window names its deadline", Boolean(expiresAt) && left > 0, expiresAt ? `${expiresAt} (in ${left} min)` : `GET /__operator/session → ${session.status}`);
  }
  // Logout revokes the lease; the server closes the socket. Listen first, then ask.
  const closed = new Promise(ok => (socket ? socket.once("close", ok) : ok(undefined)));
  const logout = await http("/__operator/logout", { cookie, body: "" });
  check("logout", logout.status === 303, `→ ${logout.status}`);
  await Promise.race([closed, new Promise(ok => setTimeout(ok, timeoutMs).unref())]);
  const asset = assets.find(path => path.endsWith(".js"));
  if (asset) check("a logged-out cookie opens nothing", (await http(asset, { cookie })).status === 401);
  const backends = Object.fromEntries((hello.backends ?? []).map(b => [b.backend, b.online]));
  return finish({ expiresAt, panes, tail: `, backends ${JSON.stringify(backends)}, ${panes} TUI panes${expiresAt ? `, window ends ${expiresAt}` : ""}${checks.every(c => c.ok) && expiresAt ? ": review before then" : ""}` });
}

async function main(argv) {
  const [options, positional] = parse(argv);
  if (positional.length) throw new Error(`Unexpected argument ${positional.join(" ")}`);
  if (options.help) { console.log("node scripts/verify-public.mjs [--resident] [--origin <url>] [--dist <dir>] [--password-file <file>]"); return 0; }
  // Access credentials come from the environment only, and both or neither: a half-set pair is refused
  // before the network is touched, so a typo never reads as "the window is down".
  const access = accessFromEnv(process.env);
  const password = readFileSync(options["password-file"] ?? DEFAULT_PASSWORD_FILE, "utf8").trim();
  const result = await verifyPublic({ resident: options.resident, origin: options.origin ?? DEFAULT_ORIGIN, dist: options.dist ?? DEFAULT_DIST, password, access });
  // A blocked run is not a failure of the window: exit 2 says "cannot check from here" (deploy.mjs
  // prints the same line and stops before blaming the build).
  if (result.blocked) { console.error(`blocked, not failed: ${result.detail} (DEPLOY.md: Checking the public site through Cloudflare Access)`); return 2; }
  return result.ok ? 0 : 1;
}

function parse(argv) {
  const options = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--resident") options.resident = true;
    else if (["--origin", "--dist", "--password-file"].includes(arg)) { const value = argv[++i]; if (value === undefined) throw new Error(`${arg} needs a value`); options[arg.slice(2)] = value; }
    else if (arg.startsWith("--")) throw new Error(`Unknown option ${arg}`);
    else positional.push(arg);
  }
  return [options, positional];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => { console.error(error.message); process.exit(2); });
}
