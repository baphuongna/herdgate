/**
 * The HTTP side: the host and device checks, then the routes - the host's pairing codes, the device's own
 * routes, the owner's (the admin page's reads and the lifecycle writes) - each group a function that answers
 * `true` once it has sent the response; then the PWA, then 404.
 */
import { type IncomingMessage, type ServerResponse, createServer, type Server } from "node:http";
import { MINT_WINDOW_MS, MINT_PER_KEY, BUILD_ID, type CloudContext } from "./context.ts";
import { verifyProof, SIGN_ALG } from "./keys.ts";
import { pushEndpoint, canPayload, type PushKeys } from "./push.ts";
import { sshKeyFingerprint, parseAuthorizedKey } from "./sshd.ts";
import { serveStatic } from "./static.ts";
import { type Account, type DeviceRecord, type RoomRecord } from "./stores.ts";
import { cleanName, sameSecret, readJsonBody } from "./util.ts";
/** The admin page's pretty URL → its file (static.ts refuses to guess; it only serves real files). */
export const ADMIN_ALIASES = { "/admin": "/admin.html" };

/** What `makeHttp` hands to the context. */
export interface Http {
  hostOk: (req: IncomingMessage) => boolean;
  server: Server<typeof IncomingMessage, typeof ServerResponse>;
}

/** Every helper here closes over `ctx`, so every helper is made here, per context. */
export function makeHttp(ctx: CloudContext): Http {
  // ---- HTTP ----
  const hostOk = (req: IncomingMessage): boolean => {
    if (!ctx.cfg.expectedHost) return true;
    const host = (req.headers.host ?? "").toLowerCase();
    return host === ctx.cfg.expectedHost || host === `${ctx.cfg.expectedHost}:443` || host === `${ctx.cfg.expectedHost}:80`;
  };

  const json = (res: ServerResponse, status: number, body: unknown): void => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };

  const accountByAuth = (req: IncomingMessage): Account | null => {
    const h = req.headers.authorization ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    if (!token) return null;
    return ctx.cfg.accounts.find((a) => sameSecret(a.token, token)) ?? null;
  };
  const headerOf = (req: IncomingMessage, name: string): string => {
    const raw = req.headers[name];
    return (Array.isArray(raw) ? raw[0] : raw) ?? "";
  };

  /** The identity of a device-scoped HTTP request, in one place (G2): the device's own secret, then
   *  a proof by one of its sign-in keys, then the owner's token — the first and third exactly as they
   *  were before the second existed. `null` once the answer (401/403) has been sent.
   *
   *  The proof signs `["device.http", device, kid, challengeId, challenge, METHOD, path]`, so a
   *  captured signature is worth nothing on another request, and its challenge is spent on first
   *  look whatever the signature turns out to be. */
  const deviceByRequest = async (req: IncomingMessage, res: ServerResponse, deviceId: string, deviceSecret: string, path: string): Promise<DeviceRecord | null> => {
    const key = ctx.clientKeyOf(req);
    // A device-scoped block belongs to that device at that address (G1): checked before any credential,
    // so the device that earned it is out whatever it brings and its neighbours behind the address are not.
    const named = deviceId ? ctx.state.deviceById(deviceId) : null;
    if (named && ctx.blocked(ctx.deviceScope(named.id, key))) {
      json(res, 429, { error: "rate limited" });
      return null;
    }
    if (deviceId && deviceSecret) {
      const bySecret = ctx.state.deviceByCredentials(deviceId, deviceSecret);
      if (bySecret) return bySecret;
    }
    const kid = headerOf(req, "x-herdgate-key");
    const challengeId = headerOf(req, "x-herdgate-challenge");
    const signature = headerOf(req, "x-herdgate-signature");
    if (ctx.keyPathsOn() && (kid || challengeId || signature)) {
      const device = deviceId ? ctx.state.deviceById(deviceId) : null;
      const signKey = device ? ctx.state.deviceSignKey(device.id, kid) : null;
      const c = signKey ? ctx.challenges.take(challengeId) : null;
      const bound = !!c && c.deviceId === deviceId && c.kid === kid && c.channel === "http";
      const ok = bound && !!signKey && (await verifyProof(signKey.pub, ["device.http", deviceId, kid, c!.id, c!.challenge, req.method ?? "", path], signature));
      if (!ok) {
        // A named, registered device's failed proof is that device's strike, not the address's (G1).
        ctx.strike(device ? ctx.deviceScope(device.id, key) : key);
        ctx.refuse("device", key, bound ? "bad proof" : "unknown challenge", "hello");
        json(res, 401, { error: "bad key proof" });
        return null;
      }
      ctx.state.touchSignKeyUsed(device!.id, kid);
      return device;
    }
    const account = accountByAuth(req);
    if (!account) {
      json(res, 401, { error: "device credentials or account token required" });
      return null;
    }
    const owned = deviceId ? ctx.state.deviceById(deviceId) : null;
    if (!owned || owned.accountId !== account.id) {
      json(res, 403, { error: "not one of this account's devices" });
      return null;
    }
    return owned;
  };

  /** On every answer, whatever its status. HSTS only once the trusted edge says the client
   *  spoke https — a direct http request (tests, a LAN address) must never pin the name. */
  const baselineHeaders = (req: IncomingMessage): Record<string, string> => ({
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    ...(ctx.cfg.trustedProxy && req.headers["x-forwarded-proto"] === "https" ? { "strict-transport-security": "max-age=31536000" } : {}),
  });

  /** The four checks every owner write starts with; `null` once the answer is sent. */
  const ownerWrite = (req: IncomingMessage, res: ServerResponse, method: string = "POST"): Account | null => {
    if (ctx.blocked(ctx.clientKeyOf(req))) {
      json(res, 429, { error: "rate limited" });
      return null;
    }
    if (req.method !== method) {
      json(res, 405, { error: "method not allowed" });
      return null;
    }
    const account = accountByAuth(req);
    if (!account) {
      json(res, 401, { error: "account token required" });
      return null;
    }
    return account;
  };
  const roomOf = (body: Record<string, unknown> | null, account: Account): RoomRecord | null => {
    const id = typeof body?.room === "string" ? body.room : "";
    const room = id ? ctx.state.rooms.find((r) => r.id === id) : null;
    return room && room.accountId === account.id ? room : null;
  };
  const deviceOf = (body: Record<string, unknown> | null, account: Account): DeviceRecord | null => {
    const id = typeof body?.device === "string" ? body.device : "";
    const device = id ? ctx.state.deviceById(id) : null;
    return device && device.accountId === account.id ? device : null;
  };

  /** The handler's own blocks, in its order; `true` once the answer is sent. */
  const agentRoutes = (req: IncomingMessage, res: ServerResponse, url: URL, path: string): boolean => {
    if (req.method === "POST" && path === "/v1/agent/code") {
      const key = ctx.clientKeyOf(req);
      if (ctx.blocked(key)) { json(res, 429, { error: "rate limited" }); return true; }
      // Three budgets so minting cannot be driven without limit (audit
      // pairing:unbounded-code-mint): a small per-client rate, and inside
      // AgentCodes a per-address cap and a global pending cap.
      ctx.pruneMints();
      const m = ctx.mints.get(key) ?? { n: 0, until: 0, at: Date.now() };
      const now = Date.now();
      if (m.until > now) {
        { json(res, 429, { error: "too many pairing codes; retry shortly" }); return true; }
      }
      if (now - m.at > MINT_WINDOW_MS) m.n = 0;
      if (m.n >= MINT_PER_KEY) {
        m.until = now + MINT_WINDOW_MS;
        ctx.mints.set(key, m);
        { json(res, 429, { error: "too many pairing codes; retry shortly" }); return true; }
      }
      m.n += 1;
      m.at = now;
      ctx.mints.set(key, m);
      { void readJsonBody(req).then((body) => {
        const name = cleanName(body?.name) ?? "host";
        const minted = ctx.codes.mint(name, key);
        if (!minted) return json(res, 429, { error: "too many pending pairing codes" });
        json(res, 200, minted);
      }); return true; }
    }

    if (req.method === "POST" && path === "/v1/agent/approve") {
      const account = accountByAuth(req);
      if (!account) { json(res, 401, { error: "account token required" }); return true; }
      { void readJsonBody(req).then(async (body) => {
        const code = typeof body?.code === "string" ? body.code : "";
        const st = ctx.codes.status(code);
        if (st.status !== "pending") return json(res, 404, { error: "unknown or used code" });
        // Re-mint the pending entry's room (fulfill binds the token to it).
        const minted = ctx.state.addRoom(account.id, st.hostName ?? "host");
        ctx.codes.fulfill(code, minted.token, minted.room.id);
        ctx.log(`room ${minted.room.id} (${minted.room.name}) approved by ${account.name}`);
        ctx.pushRoster(account.id);
        json(res, 200, { roomId: minted.room.id, name: minted.room.name });
      }); return true; }
    }

    const statusMatch = path.match(/^\/v1\/agent\/code\/([A-Za-z0-9]+)\/status$/);
    if (req.method === "GET" && statusMatch) {
      const key = ctx.clientKeyOf(req);
      if (ctx.blocked(key)) { json(res, 429, { error: "rate limited" }); return true; }
      const st = ctx.codes.status(statusMatch[1]);
      // An unknown code costs the gate a lookup and the key a counter — never a strike (G10): 150 polls
      // of a code that never existed used to be 150 free 404s. A code that exists is never counted: a
      // publisher polls its own until it is approved, and keeps answering `approved` for ten minutes.
      if (st.status === "unknown") {
        if (!ctx.unknownCode(key)) { json(res, 429, { error: "rate limited" }); return true; }
        json(res, 404, { status: st.status });
        return true;
      }
      { json(res, 200, st); return true; }
    }

    if (ctx.cfg.push && req.method === "GET" && path === "/v1/push/key") {
      { json(res, 200, { publicKey: ctx.cfg.push.keys.publicBase64Url }); return true; }
    }
    if (path === "/v1/agent/deny") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
        if (!code || !ctx.codes.deny(code)) return json(res, 404, { error: "no such pending code" });
        ctx.log(`pairing code ${code} denied by ${account.name}`);
        return json(res, 200, { ok: true });
      }); return true; }
    }
    return false;
  };

  /** The handler's own blocks, in its order; `true` once the answer is sent. */
  const deviceRoutes = (req: IncomingMessage, res: ServerResponse, url: URL, path: string): boolean => {
    // A sign-in key's challenge for the two device routes below (G2, contract §3c option B): ask,
    // then send the request signed over method + path. Not cached (every answer here is no-store).
    // An unknown (device, kid) pair is a probe: refused like a wrong password — struck, and all.
    if (ctx.keyPathsOn() && path === "/v1/auth/challenge") {
      const key = ctx.clientKeyOf(req);
      if (ctx.blocked(key)) { json(res, 429, { error: "rate limited" }); return true; }
      if (req.method !== "GET") { json(res, 405, { error: "method not allowed" }); return true; }
      const deviceId = url.searchParams.get("device") ?? "";
      const kid = url.searchParams.get("kid") ?? "";
      const device = deviceId ? ctx.state.deviceById(deviceId) : null;
      // A device-scoped block (G1) is this device's at this address; another device is unaffected.
      if (device && ctx.blocked(ctx.deviceScope(device.id, key))) { json(res, 429, { error: "rate limited" }); return true; }
      const signKey = device ? ctx.state.deviceSignKey(device.id, kid) : null;
      if (!device || !signKey) {
        ctx.strike(device ? ctx.deviceScope(device.id, key) : key);
        ctx.refuse("device", key, "unknown device key", "hello");
        { json(res, 404, { error: "no such device key" }); return true; }
      }
      const c = ctx.challenges.issue(device.id, signKey.kid, "http", key);
      if (!c) { json(res, 429, { error: "busy", message: "too many challenges pending" }); return true; }
      { json(res, 200, { challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: ctx.challenges.ttlMs }); return true; }
    }
    if (ctx.cfg.push && path === "/v1/device/push") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      // Three identities, same as the WS leg: the paired device (id + its own secret in the
      // body), the paired device by a sign-in key's proof (headers; G2), or the owner (account
      // token in Authorization, device id in the body).
      { void readJsonBody(req).then(async (body) => {
        const deviceId = typeof body?.device === "string" ? body.device : "";
        const deviceSecret = typeof body?.deviceSecret === "string" ? body.deviceSecret : "";
        const device = await deviceByRequest(req, res, deviceId, deviceSecret, path);
        if (!device) return;
        if (req.method === "DELETE") {
          ctx.state.setDevicePush(device.id, null);
          return json(res, 200, { ok: true });
        }
        const endpoint = typeof body?.endpoint === "string" && body.endpoint.length <= 2048 ? body.endpoint.trim() : "";
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        const validated = pushEndpoint(endpoint);
        if (!validated) return json(res, 400, { error: "unsupported push endpoint" });
        // Optional RFC 8291 keys: validate the shapes once here, then store verbatim.
        // A subscription without them keeps working as a silent wake ping.
        const p256dh = typeof body?.p256dh === "string" ? body.p256dh : "";
        const auth = typeof body?.auth === "string" ? body.auth : "";
        if ((p256dh || auth) && !canPayload({ p256dh, auth })) {
          return json(res, 400, { error: "bad push keys" });
        }
        const keys: PushKeys | undefined = p256dh && auth ? { p256dh, auth } : undefined;
        ctx.state.setDevicePush(device.id, validated.href, keys);
        return json(res, 200, { ok: true });
      }); return true; }
    }

    // The owner's device roster (per room) and un-pairing. Account-token auth —
    // the same identity that approved the machine.
    if (path === "/v1/devices") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      if (req.method !== "GET") { json(res, 405, { error: "method not allowed" }); return true; }
      const account = accountByAuth(req);
      if (!account) { json(res, 401, { error: "account token required" }); return true; }
      const q = new URL(req.url ?? "/", "http://x").searchParams;
      const room = ctx.state.rooms.find((r) => r.id === (q.get("room") ?? ""));
      if (!room || room.accountId !== account.id) { json(res, 403, { error: "not one of this account's rooms" }); return true; }
      const live = new Set<string>();
      for (const c of ctx.deviceConns) if (c.device) live.add(c.device.id);
      { json(res, 200, {
        // The roster's host block separates publisher-alive (the agent's live
        // websocket) from device liveness below — the two axes were conflated
        // once too often in an incident (2026-11-23).
        host: room.hostInfo
          ? { name: room.hostInfo.name, version: room.hostInfo.version, ...(room.hostInfo.e2eFp ? { e2eFp: room.hostInfo.e2eFp } : {}), connected: ctx.agentByRoom.has(room.id) }
          : { connected: ctx.agentByRoom.has(room.id) },
        devices: ctx.state.devices
          .filter((d) => d.roomId === room.id)
          .map((d) => {
            const legs = [
              ...(live.has(d.id) ? ["web"] : []),
              ...(ctx.sshLive.has(d.id) ? ["ssh"] : []),
            ];
            return { id: d.id, name: d.name, scope: d.scope, connected: legs.length > 0, legs, lastSeen: ctx.deviceSeen.get(d.id) ?? null, keys: (d.sshKeys ?? []).length, signKeys: (d.signKeys ?? []).map((k) => ({ kid: k.kid, name: k.name ?? "", at: k.at, lastUsedAt: k.lastUsedAt ?? null })), keyOnly: !d.secretHash, created: d.created, push: !!d.push, payload: canPayload(d.push) };
          }),
      }); return true; }
    }
    if (path === "/v1/device/revoke") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      if (req.method !== "POST") { json(res, 405, { error: "method not allowed" }); return true; }
      const account = accountByAuth(req);
      if (!account) { json(res, 401, { error: "account token required" }); return true; }
      { void readJsonBody(req).then((body) => {
        const deviceId = typeof body?.device === "string" ? body.device : "";
        const device = deviceId ? ctx.state.deviceById(deviceId) : null;
        if (!device || device.accountId !== account.id) return json(res, 404, { error: "no such device" });
        const gone = ctx.state.removeDevice(device.id);
        if (!gone) return json(res, 404, { error: "no such device" });
        ctx.deviceSeen.delete(device.id);
        ctx.kickDevice(device.id, 4001, "revoked");
        ctx.pushRoomUpdate(device.roomId);
        ctx.log(`device ${device.id} (${device.name}) revoked by ${account.name}`);
        return json(res, 200, { ok: true });
      }); return true; }
    }

    // Device SSH public keys: register the key of the machine that will `hc machine
    // add` this device, so system ssh logs in without a password prompt. Same three
    // identities as /v1/device/push (the device's own secret, a sign-in key's proof, or the owner's token).
    if (path === "/v1/device/sshkey") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      { void readJsonBody(req).then(async (body) => {
        // GET carries no body: the device id rides the query, its secret a header
        // (never a query string — those end up in proxy logs).
        const q = new URL(req.url ?? "/", "http://x").searchParams;
        const headerSecret = req.headers["x-herdgate-secret"];
        const deviceId = typeof body?.device === "string" ? body.device : q.get("device") ?? "";
        const deviceSecret = typeof body?.deviceSecret === "string" ? body.deviceSecret : typeof headerSecret === "string" ? headerSecret : "";
        const device = await deviceByRequest(req, res, deviceId, deviceSecret, path);
        if (!device) return;
        if (req.method === "GET") {
          return json(res, 200, {
            keys: (device.sshKeys ?? []).map((k) => ({ algo: k.algo, fp: sshKeyFingerprint(k.b64), comment: k.comment ?? "", at: k.at, b64: k.b64 })),
          });
        }
        if (req.method === "DELETE") {
          const b64 = typeof body?.b64 === "string" ? body.b64 : "";
          if (!b64) return json(res, 400, { error: "b64 required" });
          const removed = ctx.state.removeDeviceSshKey(device.id, b64);
          if (removed) ctx.sshd?.revoke(device.id, sshKeyFingerprint(b64));
          return json(res, removed ? 200 : 404, { ok: removed });
        }
        if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
        const parsed = parseAuthorizedKey(typeof body?.pubkey === "string" ? body.pubkey : "");
        if (!parsed) return json(res, 400, { error: "bad pubkey (want an authorized_keys line: <algo> <base64> [comment])" });
        const added = ctx.state.addDeviceSshKey(device.id, parsed.algo, parsed.b64, parsed.comment);
        if (!added && !(ctx.state.deviceById(device.id)?.sshKeys ?? []).some((k) => k.algo === parsed.algo && k.b64 === parsed.b64)) {
          return json(res, 422, { error: "too many keys (max 5)" });
        }
        return json(res, 200, { ok: true, fp: sshKeyFingerprint(parsed.b64) });
      }); return true; }
    }
    return false;
  };

  /** The handler's own blocks, in its order; `true` once the answer is sent. */
  const adminRoutes = (req: IncomingMessage, res: ServerResponse, url: URL, path: string): boolean => {
    // ---- The owner's admin page (src/web/admin.*): one aggregate, the event tail, and the
    // lifecycle actions nothing else had — rename, remove a room, withdraw an act grant. ----
    if (path === "/v1/admin/overview") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      if (req.method !== "GET") { json(res, 405, { error: "method not allowed" }); return true; }
      const account = accountByAuth(req);
      if (!account) { json(res, 401, { error: "account token required" }); return true; }
      { json(res, 200, ctx.overview(account)); return true; }
    }
    if (path === "/v1/admin/events") {
      if (ctx.blocked(ctx.clientKeyOf(req))) { json(res, 429, { error: "rate limited" }); return true; }
      if (req.method !== "GET") { json(res, 405, { error: "method not allowed" }); return true; }
      if (!accountByAuth(req)) { json(res, 401, { error: "account token required" }); return true; }
      const after = new URL(req.url ?? "/", "http://x").searchParams.get("after");
      const items = ctx.events.since(after === null ? undefined : Number(after));
      { json(res, 200, { items, latest: items.length ? items[items.length - 1].seq : Number(after) || 0, capped: ctx.events.cap }); return true; }
    }

    if (path === "/v1/admin/unblock") {
      const account = ownerWrite(req, res);
      if (!account) return true;
      { void readJsonBody(req).then((body) => {
        const key = typeof body?.key === "string" ? body.key.trim() : "";
        if (!key || key.length > 128) return json(res, 400, { error: "a key is required" });
        // Either leg, whichever holds it. The line says who asked, never a secret: a key is an address
        // or `<deviceId>@<address>`, and a device id is not a credential.
        const here = ctx.unblock(key);
        const sshd = ctx.sshd?.unblock(key) ?? false;
        if (here || sshd) ctx.log(`unblocked ${key} by ${account.name}`);
        json(res, here || sshd ? 200 : 404, { ok: here || sshd, key });
      }); return true; }
    }

    if (path === "/v1/admin/push-test") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then(async (body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        const wake = ctx.wakeFor(device.id, { kind: "activity" });
        if (!wake) return json(res, 409, { ok: false, error: ctx.cfg.push ? "device has no push subscription" : "push is not configured on this gate" });
        ctx.log(`push: test wake to ${device.id} by ${account.name}`);
        try {
          await ctx.sendWake(wake);
          return json(res, 200, { ok: true });
        } catch (e) {
          return json(res, 502, { ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      }); return true; }
    }
    if (path === "/v1/room/rename") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const room = roomOf(body, account);
        if (!room) return json(res, 404, { error: "no such room" });
        if (!ctx.state.setRoomName(room.id, body?.name)) return json(res, 400, { error: "name must be 1-64 characters without control characters" });
        ctx.log(`room ${room.id} renamed to "${room.name}" by ${account.name}`);
        ctx.pushRoster(account.id);
        return json(res, 200, { ok: true, name: room.name });
      }); return true; }
    }
    if (path === "/v1/room/remove") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const room = roomOf(body, account);
        if (!room) return json(res, 404, { error: "no such room" });
        const gone = ctx.state.removeRoom(room.id)!;
        for (const d of gone.devices) {
          ctx.deviceSeen.delete(d.id);
          ctx.kickDevice(d.id, 4001, "revoked");
        }
        const agent = ctx.agentByRoom.get(room.id);
        if (agent) {
          ctx.agentByRoom.delete(room.id);
          ctx.cancelPairs(agent.ws, "host", "room removed");
          // The exact pair the agent treats as "unpaired": it stops redialing (F3b).
          try { agent.ws.close(4001, "unknown room token"); } catch { /* already gone */ }
        }
        ctx.streams.delete(room.id);
        // Offers to join this room die with it (G2-3): the browsers are told and let go.
        for (const o of [...ctx.pairOffers.values()]) {
          if (o.room.id !== room.id) continue;
          ctx.endOffer(o);
          ctx.log(`pair offer ${o.id} cancelled (room removed)`);
          ctx.denyProposer(o, "no such room");
        }
        ctx.log(`room ${room.id} (${gone.room.name}) removed by ${account.name} with ${gone.devices.length} device(s)`);
        ctx.pushRoster(account.id);
        return json(res, 200, { ok: true, devicesRemoved: gone.devices.length });
      }); return true; }
    }
    if (path === "/v1/device/rename") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        if (!ctx.state.setDeviceName(device.id, body?.name)) return json(res, 400, { error: "name must be 1-64 characters without control characters" });
        ctx.log(`device ${device.id} renamed to "${device.name}" by ${account.name}`);
        return json(res, 200, { ok: true, name: device.name });
      }); return true; }
    }
    if (path === "/v1/device/scope") {
      const account = ownerWrite(req, res);
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        if (body?.scope === "act") return json(res, 422, { error: "act is granted by the host at pairing; the gate only withdraws it" });
        if (body?.scope !== "read") return json(res, 400, { error: "scope must be read" });
        if (device.scope !== "read") {
          ctx.state.setDeviceScope(device.id, "read");
          // Live legs authenticated as act must not carry on: they re-attach with the new scope.
          ctx.kickDevice(device.id, 4003, "scope changed");
          ctx.pushRoomUpdate(device.roomId);
          ctx.log(`device ${device.id} (${device.name}) withdrawn to read by ${account.name}`);
        }
        return json(res, 200, { ok: true, scope: device.scope });
      }); return true; }
    }
    // G2: forget one of a device's sign-in keys. The device's password and its other keys stay.
    // A device with no password and this one key would be shut out of its own record: that is
    // what revoking is for, and the answer says so (409).
    if (path === "/v1/device/signkey") {
      const account = ownerWrite(req, res, "DELETE");
      if (!account) return true
      { void readJsonBody(req).then((body) => {
        const device = deviceOf(body, account);
        if (!device) return json(res, 404, { error: "no such device" });
        const kid = typeof body?.kid === "string" ? body.kid : "";
        if (!ctx.state.deviceSignKey(device.id, kid)) return json(res, 404, { error: "no such device key" });
        if (!device.secretHash && (device.signKeys?.length ?? 0) <= 1) return json(res, 409, { error: "last credential: revoke the device instead" });
        if (!ctx.state.removeDeviceSignKey(device.id, kid)) return json(res, 404, { error: "no such device key" });
        ctx.log(`device ${device.id} removed key ${kid} by ${account.name}`);
        return json(res, 200, { ok: true, signKeys: ctx.signKeyViews(ctx.state.deviceById(device.id)) });
      }); return true; }
    }
    return false;
  };


  const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(baselineHeaders(req))) res.setHeader(name, value);
    if (!hostOk(req)) {
      res.writeHead(421);
      return res.end("wrong host");
    }
    let url: URL;
    try { url = new URL(req.url ?? "/", "http://x"); }
    catch { return json(res, 400, { error: "bad request target" }); }
    const path = url.pathname;

    if (req.method === "GET" && path === "/healthz") {
      res.writeHead(200, BUILD_ID ? { "x-hg-build": BUILD_ID } : undefined);
      return res.end("ok");
    }
    if (agentRoutes(req, res, url, path) || deviceRoutes(req, res, url, path) || adminRoutes(req, res, url, path)) return;


    // The PWA, same-origin with the WS legs. Only GET/HEAD, and only after the API
    // routes above, so `/v1/*` can never be shadowed by a file.
    if ((req.method === "GET" || req.method === "HEAD") && ctx.cfg.webRoot) {
      return void serveStatic(res, ctx.cfg.webRoot, path, { aliases: ADMIN_ALIASES });
    }

    res.writeHead(404);
    return res.end("not found");
  });

  return { hostOk, server };
}
