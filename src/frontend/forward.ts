import { request, STATUS_CODES, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders, type ServerResponse } from "node:http";
import { Transform, type Duplex } from "node:stream";
import { isSessionPair } from "./session.ts";

// access.ts forwardingHeaders() and MACHINE_PROXY_HEADERS at fe3058a, plus the
// contract's two prefix families. CF-Access and x-herdr-machine still pass through.
// CF-Connecting-IP is consumed for public login budgets only; F4 ingress must overwrite it.
const PROXY_HEADERS = new Set([
  "forwarded", "x-real-ip", "via", "tailscale-user-login", "tailscale-funnel-request",
  "cf-connecting-ip", "true-client-ip", "x-client-ip", "fly-client-ip", "x-envoy-external-address", "cdn-loop",
]);
const HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade"]);
const PRIVATE = new Set(["x-herdgate-proxy", "x-herdgate-access"]);
const LOOPBACK = "127.0.0.1";
const FIRST_BYTE_TIMEOUT_MS = 225_000; // Ovis has machine routes with a 210s timeout.
const UPGRADE_TIMEOUT_MS = 10_000;

function endToEnd(headers: IncomingHttpHeaders): OutgoingHttpHeaders {
  const nominated = new Set(headers.connection?.split(",").map((name) => name.trim().toLowerCase()));
  const out: OutgoingHttpHeaders = Object.create(null);
  for (const [name, value] of Object.entries(headers)) {
    if (!HOP.has(name) && !PRIVATE.has(name) && !nominated.has(name)) out[name] = value;
  }
  return out;
}

export function upstreamHeaders(req: IncomingMessage, isPublic: boolean, role: "drive" | "watch", secret: string) {
  const out = endToEnd(req.headers);
  for (const name of Object.keys(out)) {
    if (PROXY_HEADERS.has(name) || name.startsWith("x-forwarded-") || name.startsWith("x-original-")) delete out[name];
  }
  out.host = req.headers.host;
  if (req.headers.origin !== undefined) out.origin = req.headers.origin;
  // The Herdgate cookie authenticates only this hop; unrelated Ovis/application cookies survive.
  if (typeof out.cookie === "string") {
    const others = out.cookie.split(";").map((pair) => pair.trim()).filter((pair) => pair && !isSessionPair(pair));
    if (others.length) out.cookie = others.join("; ");
    else delete out.cookie;
  }
  if (isPublic) out["x-forwarded-proto"] = "https";
  out["x-herdgate-access"] = role;
  out["x-herdgate-proxy"] = secret;
  return out;
}

type Track = (close: () => void) => () => void;

export function forwardHttp(req: IncomingMessage, res: ServerResponse, port: number, headers: OutgoingHttpHeaders, track: Track,
  badGateway: () => void, prepare: (upstream: IncomingMessage, headers: OutgoingHttpHeaders) => void) {
  // Reframe any chunked request (including GET), or one whose length was nominated hop-by-hop.
  if (headers["content-length"] === undefined && (req.headers["content-length"] !== undefined || req.headers["transfer-encoding"] !== undefined)) {
    headers["transfer-encoding"] = "chunked";
  }
  const outgoing = request({ host: LOOPBACK, port, method: req.method, path: req.url, headers, agent: false });
  let incoming: IncomingMessage | undefined;
  const deadline = setTimeout(fail, FIRST_BYTE_TIMEOUT_MS).unref();
  let failed = false;
  const untrack = track(() => res.destroy());

  function fail() {
    if (failed) return;
    failed = true;
    clearTimeout(deadline);
    if (!res.destroyed) {
      if (res.headersSent) res.destroy();
      else badGateway();
    }
    outgoing.destroy();
    incoming?.destroy();
  }

  outgoing.on("error", fail);
  outgoing.on("response", (response) => {
    incoming = response;
    const commit = () => {
      if (failed || res.destroyed || res.headersSent) return;
      clearTimeout(deadline);
      const responseHeaders = endToEnd(response.headers);
      const cookies = response.headers["set-cookie"]?.filter((cookie) => !isSessionPair(cookie));
      if (responseHeaders["set-cookie"] !== undefined) {
        if (cookies?.length) responseHeaders["set-cookie"] = cookies;
        else delete responseHeaders["set-cookie"];
      }
      prepare(response, responseHeaders);
      res.writeHead(response.statusCode ?? 502, responseHeaders);
    };
    response.once("aborted", fail);
    response.on("error", fail);
    // First data commits the status before pipe writes it. An upstream close after
    // only headers is still 502; after commit the browser sees a broken stream.
    response.once("data", commit);
    response.once("end", () => { if (response.complete) commit(); else fail(); });
    response.pipe(res);
  });
  req.on("error", () => res.destroy());
  res.once("close", () => {
    clearTimeout(deadline);
    untrack();
    req.unpipe(outgoing);
    if (!req.complete) req.resume();
    outgoing.destroy();
    incoming?.destroy();
  });
  req.pipe(outgoing);
}

function writeHead(socket: Duplex, status: number, headers: OutgoingHttpHeaders) {
  let head = `HTTP/1.1 ${status} ${STATUS_CODES[status] ?? ""}\r\n`;
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) head += `${name}: ${item}\r\n`;
  }
  socket.write(`${head}\r\n`);
}

export function rejectUpgrade(socket: Duplex, status: number, code: string) {
  if (socket.destroyed) return;
  const body = JSON.stringify({ error: { code, message: STATUS_CODES[status] } });
  writeHead(socket, status, { connection: "close", "cache-control": "no-store", "content-type": "application/json", "content-length": Buffer.byteLength(body) });
  socket.end(body);
}

export function forwardUpgrade(req: IncomingMessage, client: Duplex, head: Buffer, port: number, headers: OutgoingHttpHeaders, track: Track, touch: () => boolean) {
  client.pause();
  const out = request({ host: LOOPBACK, port, method: "GET", path: req.url, headers: { ...headers, connection: "Upgrade", upgrade: "websocket" }, agent: false });
  let peer: Duplex | undefined;
  let answered = false;
  const timeout = setTimeout(fail, UPGRADE_TIMEOUT_MS).unref();
  const untrack = track(() => client.destroy());

  function fail() {
    clearTimeout(timeout);
    if (answered) client.destroy();
    else { answered = true; rejectUpgrade(client, 502, "upstream_unavailable"); }
    out.destroy();
    peer?.destroy();
  }

  client.on("error", () => client.destroy());
  client.once("close", () => { clearTimeout(timeout); untrack(); out.destroy(); peer?.destroy(); });
  out.on("error", fail);
  out.on("response", (response) => {
    answered = true;
    const responseHeaders = endToEnd(response.headers);
    responseHeaders.connection = "close";
    writeHead(client, response.statusCode ?? 502, responseHeaders);
    response.on("error", fail);
    response.once("aborted", fail);
    response.once("end", () => clearTimeout(timeout));
    response.pipe(client);
  });
  out.on("upgrade", (response, socket, upstreamHead) => {
    peer = socket;
    peer.on("error", fail);
    if (answered || client.destroyed || response.statusCode !== 101 || response.headers.upgrade?.toLowerCase() !== "websocket" || !touch()) { fail(); return; }
    answered = true;
    clearTimeout(timeout);
    const responseHeaders = endToEnd(response.headers);
    writeHead(client, 101, { ...responseHeaders, connection: "Upgrade", upgrade: "websocket" });
    peer.once("close", (hadError: boolean) => {
      // A normal end is forwarded by pipe after its last buffered bytes.
      if (hadError || !peer?.readableEnded) client.destroy();
    });
    if (head.length) peer.write(head);
    if (upstreamHead.length) client.write(upstreamHead);
    // Revalidate before forwarding bytes, including during the interval between watchdog ticks.
    const lease = new Transform({ transform(chunk, _encoding, next) { if (touch()) next(null, chunk); else next(); } });
    client.once("close", () => lease.destroy());
    client.pipe(lease).pipe(peer).pipe(client);
    client.resume();
  });
  out.end();
}
