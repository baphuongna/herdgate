/**
 * The device leg (`/v1/device/ws`): the phone's and the browser's socket - three hellos (the owner's token, a
 * paired device's secret, a device's sign-in key by challenge and proof) and the third one of G2-3, a browser
 * that has never paired; then its frames, its sign-in keys, and its side of pairing.
 */
import { WebSocket } from "ws";
import { isScope, decode, checkFrame, type Envelope } from "../../protocol/index.ts";
import { type ProposerConn, type DeviceConn, type StreamMsg, type CloudContext } from "../context.ts";
import { KID, SIGN_ALG, parseSignKey, verifyProof, parseSignPub, kidOf } from "../keys.ts";
import { PROPOSERS_PER_KID, PROPOSERS_PER_IP, PROPOSERS_MAX } from "../pair-offers.ts";
import { type DeviceRecord, SIGN_KEYS_MAX, type SignKeyRecord, type Account } from "../stores.ts";
import { cleanName, randomId } from "../util.ts";
/** One device socket's own state: what its hello proofs, its admit and its frame handler share. */
export interface DeviceSocket {
  ws: WebSocket;
  ip: string;
  conn: DeviceConn | null;
  done: boolean;
  pendingKey: { device: DeviceRecord; kid: string; challengeId: string; challenge: string; resume: unknown; } | null;
  proving: boolean;
  proposer: ProposerConn | null;
  pendingPropose: { conn: ProposerConn; challengeId: string; challenge: string; } | null;
  provingPropose: boolean;
  asked: string[];
  helloTimer: NodeJS.Timeout;
}

/** What `makeDeviceLeg` hands to the context. */
export interface DeviceLeg {
  attachDevice: (ws: WebSocket, ip: string) => void;
}

/** Every helper here closes over `ctx`, so every helper is made here, per context. */
export function makeDeviceLeg(ctx: CloudContext): DeviceLeg {
  /** G2, step two of a key hello: take the challenge (one use, whatever the proof turns out to
   *  be), check the signature with the key's own public half, and in. A failure strikes once and
   *  closes once. */
  const proveHello = (sock: DeviceSocket, m: Envelope): void => {
    const p = sock.pendingKey!;
    const c = ctx.challenges.take(m.challengeId);
    const quoted = !!c && c.deviceId === p.device.id && c.kid === p.kid && c.channel === "ws" && c.challenge === p.challenge;
    sock.proving = true;
    void (async () => {
      const key = quoted ? ctx.state.deviceSignKey(p.device.id, p.kid) : null;
      const ok = !!key && (await verifyProof(key.pub, ["device.hello", p.device.id, p.kid, p.challengeId, p.challenge], m.sig));
      sock.proving = false;
      // The hello clock or a close got there first, or the socket moved on.
      if (sock.done || sock.conn || sock.ws.readyState !== WebSocket.OPEN || sock.pendingKey !== p) return;
      if (!ok) {
        strikeDevice(sock, p.device.id);
        ctx.refuse("device", sock.ip, quoted ? "bad proof" : "unknown challenge", "hello");
        return sock.ws.close(4001, quoted ? "bad proof" : "unknown challenge");
      }
      sock.asked.length = 0;
      const device = ctx.state.deviceById(p.device.id);
      const account = device ? ctx.state.accountById(device.accountId) : null;
      // Revoked between the two messages: not the client's doing, so no strike.
      if (!device || !account) return sock.ws.close(4001, "unknown device");
      admit(sock, account, device, { secret: false, key: p.kid }, p.resume);
    })();
  };
  /** G2-3, step two of the third hello: the challenge is spent on first look whatever the proof
   *  turns out to be; the proof is checked with the key the browser PROPOSED — nothing is stored
   *  until a phone approves. A failure strikes once and closes once, like `proveHello`. */
  const provePropose = (sock: DeviceSocket, m: Envelope): void => {
    const pend = sock.pendingPropose!;
    const p = pend.conn;
    const c = ctx.challenges.take(m.challengeId);
    const quoted = !!c && c.deviceId === "" && c.kid === p.kid && c.channel === "ws" && c.challenge === pend.challenge;
    sock.provingPropose = true;
    void (async () => {
      const ok = quoted && (await verifyProof(p.pub, ["pair.propose", p.kid, pend.challengeId, pend.challenge], m.sig));
      sock.provingPropose = false;
      // The hello clock or a close got there first, or the socket moved on.
      if (sock.done || sock.conn || sock.ws.readyState !== WebSocket.OPEN || sock.pendingPropose !== pend) return;
      if (!ok) {
        // A browser that has never paired names no device: the address is all there is to strike.
        ctx.strike(sock.ip);
        ctx.refuse("device", sock.ip, quoted ? "bad proof" : "unknown challenge", "hello");
        return sock.ws.close(4001, quoted ? "bad proof" : "unknown challenge");
      }
      sock.pendingPropose = null;
      sock.asked.length = 0;
      sock.done = true;
      clearTimeout(sock.helloTimer);
      ctx.helloDone(sock.ws);
      p.proved = true;
      ctx.send(sock.ws, { t: "hello", session: randomId("s"), device: null, agents: [], proposer: true });
      // Proved, the browser has a while to name a room; then the socket goes.
      p.idle = setTimeout(() => {
        p.idle = null;
        if (p.offer || sock.proposer !== p || sock.ws.readyState !== WebSocket.OPEN) return;
        ctx.refuse("device", sock.ip, "no proposal", "timeout");
        sock.ws.close(4001, "no proposal");
      }, ctx.tunables.proposerIdleMs);
      p.idle.unref?.();
    })();
  };

  /** Strike the device the hello named, not the address it came from (G1): a wrong secret is that
   *  device's mistake, and the address may be a carrier NAT shared with every other device on it. */
  const strikeDevice = (sock: DeviceSocket, deviceId: string): void => ctx.strike(ctx.deviceScope(deviceId, sock.ip));

  /** The tail every device hello ends in, kept whole for the third identity (G2): the connection
   *  record, the roster, resume, the stream's head, the advertised ssh address, presence. */
  const admit = (sock: DeviceSocket, account: Account, device: DeviceRecord | null, via: { secret: boolean; key: string | null }, resume: unknown): void => {
    sock.done = true;
    clearTimeout(sock.helloTimer);
    ctx.helloDone(sock.ws);
    sock.pendingKey = null;
    sock.conn = { ws: sock.ws, ip: sock.ip, account, device, viaDeviceSecret: via.secret, viaKey: via.key !== null, kid: via.key, addedKey: false };
    ctx.deviceConns.add(sock.conn);
    if (device) ctx.markSeen(device.id, "web");
    if (via.key) {
      ctx.state.touchSignKeyUsed(device!.id, via.key);
      ctx.log(`device ${device!.id} (${account.name}) connected by key ${via.key}`);
    } else {
      ctx.log(`device ${device ? device.id : "?"} (${account.name}${via.secret ? ", device secret" : ""}) connected`);
    }
    const agents = ctx.state.roomsOfAccount(account.id).map((r) => {
      const mine = device && device.roomId === r.id ? device.scope : null;
      // What the host said about E2E rides along (gate-identity 01): a device tells a host without it from a
      // relay that silenced one. Absent when the host said nothing.
      const info = r.hostInfo;
      return {
        roomId: r.id, name: r.name, online: ctx.agentByRoom.has(r.id), scope: mine,
        ...(info?.e2e === undefined ? {} : { e2e: info.e2e }),
        ...(info?.e2eRequired ? { e2eRequired: true } : {}),
        // …and so does its E2E fingerprint (gate-identity 02): a device can tell the key its handshake
        // presented from the one the host advertised to the gate.
        ...(info?.e2eFp ? { e2eFp: info.e2eFp } : {}),
      };
    });
    const helloMsg: Record<string, unknown> = {
      t: "hello",
      session: randomId("s"),
      device: device ? { id: device.id, name: device.name, scope: device.scope, roomId: device.roomId } : null,
      agents,
      // The gate's own SSH host key (gate-identity 02) — null when this gate has no sshd.
      sshHostKeyFp: ctx.sshd?.hostKeyFingerprint ?? null,
    };

    // Resume: a returning device replays what it missed (bounded, best effort).
    // No match (no resume, wrong room, stale gen, seq from another life) falls
    // through to a fresh hello — the device re-requests state on its own.
    const wantResume = ((): { room: string; device: string; gen: string; seq: number } | null => {
      if (!device) return null;
      const r = resume;
      if (typeof r !== "object" || r === null) return null;
      const room = (r as { room?: unknown }).room;
      const gen = (r as { gen?: unknown }).gen;
      const seq = (r as { seq?: unknown }).seq;
      if (room !== device.roomId || typeof gen !== "string") return null;
      if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0) return null;
      return { room, device: device.id, gen, seq };
    })();
    const resuming = ((): { replay: StreamMsg[]; gap: boolean } | null => {
      if (!wantResume) return null;
      const s = ctx.streams.get(wantResume.room);
      if (!s || s.gen !== wantResume.gen || wantResume.seq > s.seq) return null;
      const tail = s.buf.filter((b) => b.seq > wantResume.seq);
      const replay = tail.filter((b) => b.device === undefined || b.device === wantResume.device);
      // Missed more than we kept: say so, the device re-syncs its state.
      const gap = tail.length < s.seq - wantResume.seq;
      return { replay, gap };
    })();

    if (resuming && device) {
      const s = ctx.streamOf(device.roomId);
      ctx.send(sock.ws, {
        ...helloMsg,
        resumed: true,
        stream: { gen: s.gen, seq: s.seq, gap: resuming.gap },
      });
      for (const b of resuming.replay) {
        ctx.send(sock.ws, b.msg);
      }
      if (resuming.gap) ctx.log(`device ${device.id} resumed with a gap (re-requests state)`);
    } else {
      const s = device ? ctx.streamOf(device.roomId) : null;
      ctx.send(sock.ws, {
        ...helloMsg,
        resumed: false,
        ...(s ? { stream: { gen: s.gen, seq: s.seq } } : {}),
        ...((): Record<string, unknown> => {
          // A live bridge with an advertised address wins: phones reach the bridge,
          // not the gate machine (which may sit behind NAT with no IPv6).
          if (!ctx.cfg.ssh) return {};
          for (const b of ctx.bridges) if (b.advertise) return { ssh: { ...b.advertise } };
          // The real port (the listener may be ephemeral), falling back to config.
          return { ssh: { port: ctx.cfg.sshPublicPort ?? ctx.sshd?.port ?? ctx.cfg.ssh.port, ...(ctx.cfg.sshHost ? { host: ctx.cfg.sshHost } : {}) } };
        })(),
      });
    }
    if (device) {
      ctx.pushRoomUpdate(device.roomId);
      // A phone of this room that comes online while a pairing offer is open hears it now (G2-3).
      ctx.deliverOffers(sock.ws, device, via);
    }
  };
  /** The authenticated socket's frames: its device's keys, the pairing calls that are the phone's, and pings. */
  const onDeviceFrame = (sock: DeviceSocket, m: Envelope): void => {
    // The handler lets a frame here only past its own `if (!conn)` block, which returns on every path:
    // this is the type's memory of that.
    const conn = sock.conn;
    if (!conn) return;


    switch (m.t) {
      case "frame": {
        const device = conn.device;
        if (!device || ctx.state.deviceById(device.id) !== device) return ctx.fail(sock.ws, "not-paired", "pair.begin first");
        const op = (m.payload as { op?: unknown } | null)?.op;
        if (typeof op === "string" && op.startsWith("ssh.")) return ctx.fail(sock.ws, "bad-message", "SSH frames require an authenticated SSH channel");
        const agent = ctx.agentByRoom.get(device.roomId);
        if (!agent) return ctx.fail(sock.ws, "host-offline", "the host is not connected");
        ctx.send(agent.ws, { t: "frame", device: device.id, payload: m.payload });
        return;
      }
      case "pair.begin": {
        // Pairing is the owner's. A device is a device however it got in — secret or key (G2).
        if (conn.viaDeviceSecret || conn.viaKey) return ctx.fail(sock.ws, "owner-only", "pairing uses the account token");
        const roomId = m.roomId as string;
        const name = String(m.name ?? "").trim().slice(0, 64);
        const scope = m.scope as string;
        const room = ctx.state.rooms.find((r) => r.id === roomId) ?? null;
        if (!room || room.accountId !== conn.account.id) return ctx.fail(sock.ws, "no-such-room", "roomId is not one of yours");
        if (!name) return ctx.fail(sock.ws, "bad-message", "pair.begin.name");
        if (!isScope(scope)) return ctx.fail(sock.ws, "bad-message", "pair.begin.scope");
        ctx.grantPair(conn, room, name, scope);
        return;
      }
      // ---- sign-in keys (G2) — for a paired device, on a socket authenticated as that device ----
      case "key.challenge": {
        const device = ctx.pairedDevice(conn);
        if (!device) return;
        if (!ctx.keyPathsOn()) return ctx.fail(sock.ws, "unsupported", "device keys are off on this gate");
        const kid = m.kid as string;
        if (!KID.test(kid)) return ctx.fail(sock.ws, "bad-key", "key.challenge.kid"); // the id's syntax, beyond the table's length
        const c = ctx.challenges.issue(device.id, kid, "ws", sock.ip);
        if (!c) return ctx.fail(sock.ws, "busy", "too many challenges pending");
        sock.asked.push(c.id);
        if (sock.asked.length > 16) sock.asked.shift();
        return ctx.send(sock.ws, { t: "key.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: ctx.challenges.ttlMs });
      }
      case "key.add": {
        const device = ctx.pairedDevice(conn);
        if (!device) return;
        if (!ctx.keyPathsOn()) return ctx.fail(sock.ws, "unsupported", "device keys are off on this gate");
        // Shape first, as the contract orders: the client's mistake, so the challenge is not
        // spent and nothing is struck.
        const parsed = parseSignKey(m.key);
        if (!parsed.ok) return ctx.fail(sock.ws, parsed.code, `key.add: ${parsed.code}`);
        const { kid, pub } = parsed.key;
        const held = device.signKeys?.find((k) => k.kid === kid) ?? null;
        if (held && (held.pub.x !== pub.x || held.pub.y !== pub.y)) return ctx.fail(sock.ws, "kid-collision", "this kid names another key");
        if (!held && (device.signKeys?.length ?? 0) >= SIGN_KEYS_MAX) return ctx.fail(sock.ws, "too-many-keys", `a device holds at most ${SIGN_KEYS_MAX} sign-in keys`);
        // Then the challenge, spent on first look; then the proof, by the new key itself — a
        // wrong key cannot be attached to a device.
        const c = ctx.challenges.take(m.challengeId);
        if (!c || c.deviceId !== device.id || c.kid !== kid || c.channel !== "ws") {
          strikeDevice(sock, device.id);
          return ctx.fail(sock.ws, "unknown challenge", "key.add: the challenge is unknown, expired, or already used");
        }
        const me: DeviceConn = conn;
        void verifyProof(pub, ["key.add", device.id, kid, c.id, c.challenge], m.sig).then((ok) => {
          // The socket may have gone, or the device been revoked, while the signature was checked.
          if (!ctx.deviceConns.has(me) || ctx.state.deviceById(device.id) !== device) return;
          if (!ok) {
            strikeDevice(sock, device.id);
            ctx.refuse("device", sock.ip, "bad proof", "hello");
            return ctx.fail(me.ws, "bad-proof", "key.add: the signature does not verify");
          }
          const name = cleanName(m.name);
          const rec: SignKeyRecord = { kid, alg: SIGN_ALG, pub, ...(name ? { name } : {}), at: new Date().toISOString() };
          const st = ctx.state.addDeviceSignKey(device.id, rec);
          if (st !== "added" && st !== "present") return ctx.fail(me.ws, st === "collision" ? "kid-collision" : st === "full" ? "too-many-keys" : "not-paired", `key.add: ${st}`);
          if (st === "added") ctx.log(`device ${device.id} attached key ${kid}${name ? ` (${name})` : ""}`);
          me.addedKey = true;
          return ctx.send(me.ws, { t: "key.added", kid, keys: ctx.signKeyViews(ctx.state.deviceById(device.id)) });
        });
        return;
      }
      case "key.remove": {
        const device = ctx.pairedDevice(conn);
        if (!device) return;
        if (!ctx.keyPathsOn()) return ctx.fail(sock.ws, "unsupported", "device keys are off on this gate");
        if (conn.addedKey) return ctx.fail(sock.ws, "rotate-on-a-new-connection", "this connection added a key; reconnect before removing one or dropping the secret");
        const kid = m.kid as string;
        if (!ctx.state.deviceSignKey(device.id, kid)) return ctx.fail(sock.ws, "no-such-key", "the device holds no such key");
        if (!device.secretHash && (device.signKeys?.length ?? 0) <= 1) return ctx.fail(sock.ws, "last-credential", "the device would have no way in; revoke it instead");
        if (!ctx.state.removeDeviceSignKey(device.id, kid)) return ctx.fail(sock.ws, "not-paired", "the device is gone");
        ctx.log(`device ${device.id} removed key ${kid}`);
        return ctx.send(sock.ws, { t: "key.removed", kid, keys: ctx.signKeyViews(ctx.state.deviceById(device.id)) });
      }
      case "secret.drop": {
        const device = ctx.pairedDevice(conn);
        if (!device) return;
        // With keys off, a device that dropped its password could never get back in.
        if (!ctx.keyPathsOn()) return ctx.fail(sock.ws, "unsupported", "device keys are off on this gate");
        if (conn.addedKey) return ctx.fail(sock.ws, "rotate-on-a-new-connection", "this connection added a key; reconnect before removing one or dropping the secret");
        // Already key-only: answered, not argued with.
        if (!device.secretHash) return ctx.send(sock.ws, { t: "secret.dropped", keyOnly: true });
        if (!device.signKeys?.length) return ctx.fail(sock.ws, "key-required", "attach a sign-in key before dropping the secret");
        if (!ctx.state.dropDeviceSecret(device.id)) return ctx.fail(sock.ws, "not-paired", "the device is gone");
        ctx.log(`device ${device.id} dropped its secret (key-only)`);
        return ctx.send(sock.ws, { t: "secret.dropped", keyOnly: true });
      }
      // ---- pairing by phone (G2-3) — the phone's side; the browser's side lives in `propose` ----
      case "pair.propose":
        // A socket that hello'd as the owner or as a device is not an unpaired browser.
        return ctx.fail(sock.ws, "not-paired", "pair.propose comes from a browser that has not paired: hello with kid and pub");
      case "pair.approve":
        ctx.approveOffer(conn, m);
        return;
      case "pair.deny":
        ctx.denyOffer(conn, m);
        return;
      case "ping":
        return ctx.send(sock.ws, { t: "pong", n: m.n ?? 0 });
      default:
        return ctx.fail(sock.ws, "unknown", `device leg has no ${m.t}`);
    }
  };

  const attachDevice = (ws: WebSocket, ip: string): void => {
  /** This socket's own state; the hello clock starts here and runs until its hello is done. */
  const sock: DeviceSocket = {
    ws,
    ip,
    conn: null,
    done: false,
    pendingKey: null,
    proving: false,
    proposer: null,
    pendingPropose: null,
    provingPropose: false,
    asked: [],
    helloTimer: setTimeout(() => {
      if (!sock.done) {
        ctx.refuse("device", sock.ip, "hello timeout", "timeout");
        sock.ws.close(4001, "hello timeout");
      }
    }, ctx.tunables.helloTimeoutMs),
  };

    const take = ctx.bucket();
    ctx.keepAlive(sock.ws);
    sock.ws.on("message", (data, isBinary) => {
      // A closing socket still drains what the peer already sent; the rest of a burst that got
      // it closed is not a second offence (one flood, one verdict, one line).
      if (sock.ws.readyState !== WebSocket.OPEN) return;
      if (isBinary) return sock.ws.close(1003, "text only");
      // Size is enforced by `maxPayload` on the server; decode still guards shape.
      if ((sock.conn || sock.proposer) && !take()) {
        ctx.refuse("device", sock.ip, "rate", "rate");
        return sock.ws.close(1008, "rate");
      }
      const m = decode(String(data));
      if (!m) return ctx.fail(sock.ws, "bad-message", "not a v1 envelope");

      if (!sock.conn) {
        if (sock.pendingPropose) {
          // The proof of a fresh key, and nothing else before it.
          if (sock.provingPropose || m.t !== "hello.prove") {
            ctx.strike(sock.ip);
            ctx.refuse("device", sock.ip, "bad hello", "hello");
            return sock.ws.close(4001, "bad hello");
          }
          return provePropose(sock, m);
        }
        if (sock.proposer) {
          // A browser that proved a fresh key: its one proposal, and pings. Anything else is
          // refused without a strike — this socket can do no harm.
          switch (m.t) {
            case "pair.propose": return ctx.propose(sock.proposer, m);
            case "ping": return ctx.send(sock.ws, { t: "pong", n: m.n ?? 0 });
            default: return ctx.fail(sock.ws, "proposer", "an unpaired browser may only pair.propose or ping");
          }
        }
        if (sock.pendingKey) {
          // Only the proof, once: anything else before it is checked is a bad hello.
          if (sock.proving || m.t !== "hello.prove") {
            strikeDevice(sock, sock.pendingKey.device.id);
            ctx.refuse("device", sock.ip, "bad hello", "hello");
            return sock.ws.close(4001, "bad hello");
          }
          return proveHello(sock, m);
        }
        if (m.t !== "hello") {
          ctx.strike(sock.ip);
          ctx.refuse("device", sock.ip, "bad hello", "hello");
          return sock.ws.close(4001, "bad hello");
        }
        // Three identities: the owner (account token), a paired device (id + its own secret), or a
        // paired device's sign-in key (G2: id + kid, then a proof). Secret and kid together take
        // the secret path, as today. With the emergency switch off a key hello is just a bad hello.
        const wantsKey = ctx.keyPathsOn() && typeof m.device === "string" && typeof m.kid === "string" && typeof m.deviceSecret !== "string" && typeof m.accountToken !== "string";
        if (wantsKey) {
          const device = ctx.state.deviceById(m.device as string);
          const key = device ? ctx.state.deviceSignKey(device.id, m.kid as string) : null;
          if (!device || !key) {
            if (device) strikeDevice(sock, device.id);
            else ctx.strike(sock.ip);
            ctx.refuse("device", sock.ip, "unknown device key", "hello");
            return sock.ws.close(4001, "unknown device key");
          }
          if (ctx.blocked(ctx.deviceScope(device.id, sock.ip))) {
            ctx.refuse("device", sock.ip, "blocked", "blocked");
            return sock.ws.close(4001, "blocked");
          }
          const c = ctx.challenges.issue(device.id, key.kid, "ws", sock.ip);
          if (!c) {
            strikeDevice(sock, device.id);
            ctx.refuse("device", sock.ip, "busy", "hello");
            return sock.ws.close(4001, "busy");
          }
          sock.asked.push(c.id);
          sock.pendingKey = { device, kid: key.kid, challengeId: c.id, challenge: c.challenge, resume: m.resume };
          return ctx.send(sock.ws, { t: "hello.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: ctx.challenges.ttlMs });
        }
        // The third hello (G2-3): a browser that has never paired, with a key it has just made.
        // No device, no secret, no token. The key must be well formed and the kid its own; the
        // proof is checked against this very public key. Ceilings first (2 sockets per key, 256 in
        // all): refused without a strike — a second tab is not an attack. With the emergency switch
        // off this is not a hello shape at all: the bad hello below says so.
        const wantsPropose = ctx.keyPathsOn() && typeof m.kid === "string" && m.pub !== undefined && typeof m.device !== "string" && typeof m.deviceSecret !== "string" && typeof m.accountToken !== "string";
        if (wantsPropose) {
          const pub = parseSignPub(m.pub);
          if (!pub || kidOf(pub) !== m.kid) {
            ctx.strike(sock.ip);
            ctx.refuse("device", sock.ip, "bad hello", "hello");
            return sock.ws.close(4001, "bad hello");
          }
          if ([...ctx.proposers.values()].filter((p) => p.kid === m.kid).length >= PROPOSERS_PER_KID || [...ctx.proposers.values()].filter((q) => q.ip === sock.ip).length >= PROPOSERS_PER_IP || ctx.proposers.size >= PROPOSERS_MAX) {
            ctx.refuse("device", sock.ip, "busy", "hello");
            return sock.ws.close(4001, "busy");
          }
          const c = ctx.challenges.issue("", m.kid, "ws", sock.ip);
          if (!c) {
            ctx.refuse("device", sock.ip, "busy", "hello");
            return sock.ws.close(4001, "busy");
          }
          sock.asked.push(c.id);
          sock.proposer = { ws: sock.ws, ip: sock.ip, kid: m.kid, pub, proved: false, offer: null, idle: null };
          ctx.proposers.set(sock.ws, sock.proposer);
          sock.pendingPropose = { conn: sock.proposer, challengeId: c.id, challenge: c.challenge };
          return ctx.send(sock.ws, { t: "hello.challenge", challengeId: c.id, challenge: c.challenge, alg: SIGN_ALG, expiresMs: ctx.challenges.ttlMs });
        }
        const wantsDevice = typeof m.device === "string" && typeof m.deviceSecret === "string";
        if (!wantsDevice && typeof m.accountToken !== "string") {
          ctx.strike(sock.ip);
          ctx.refuse("device", sock.ip, "bad hello", "hello");
          return sock.ws.close(4001, "bad hello");
        }
        let account: Account | null = null;
        let device: DeviceRecord | null = null;
        let viaDeviceSecret = false;
        // A device that is blocked cannot get in even with the right secret (G1): the block belongs to
        // that device now, so this is a rate limit on one credential and not a door closed on an address.
        if (wantsDevice && ctx.blocked(ctx.deviceScope(m.device as string, sock.ip))) {
          ctx.refuse("device", sock.ip, "blocked", "blocked");
          return sock.ws.close(4001, "blocked");
        }
        if (wantsDevice) {
          device = ctx.state.deviceByCredentials(m.device as string, m.deviceSecret as string);
          if (!device) {
            strikeDevice(sock, m.device as string);
            ctx.refuse("device", sock.ip, "unknown device credentials", "hello");
            return sock.ws.close(4001, "unknown device credentials");
          }
          account = ctx.state.accountById(device.accountId);
          viaDeviceSecret = true;
        } else {
          account = ctx.state.accountByToken(m.accountToken as string);
          if (!account) {
            ctx.strike(sock.ip);
            ctx.refuse("device", sock.ip, "unknown account token", "hello");
            return sock.ws.close(4001, "unknown account token");
          }
          if (typeof m.device === "string" && m.device) {
            const d = ctx.state.deviceById(m.device);
            device = d && d.accountId === account.id ? d : null;
            if (!device) return ctx.fail(sock.ws, "unknown-device", "device id does not belong to this account");
          }
        }
        return admit(sock, account!, device, { secret: viaDeviceSecret, key: null }, m.resume);
      }

      // Authenticated sockets: the shape of every frame is the table's call (gate-data-plane #07).
      const badShape = checkFrame(m, "device");
      if (badShape) return ctx.fail(sock.ws, "bad-message", badShape);
      onDeviceFrame(sock, m);
    });
    sock.ws.on("close", () => {
      clearTimeout(sock.helloTimer);
      ctx.helloDone(sock.ws);
      ctx.cancelPairs(sock.ws, "owner");
      // A socket that leaves with a challenge unanswered gives it back (G2).
      ctx.challenges.forget(sock.asked);
      // A proposer that leaves takes its offer with it (G2-3); a phone that had approved hears why.
      const p = sock.proposer;
      if (p) {
        ctx.proposers.delete(sock.ws);
        if (p.idle) clearTimeout(p.idle);
        if (p.offer) ctx.offerCancelled(p.offer);
      }
      if (sock.conn) {
        ctx.deviceConns.delete(sock.conn);
        if (sock.conn.device) ctx.pushRoomUpdate(sock.conn.device.roomId);
      }
    });
  };

  return { attachDevice };
}
