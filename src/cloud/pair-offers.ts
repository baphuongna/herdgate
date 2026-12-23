/**
 * Pairing by phone (G2-3): the browser's proposal, the phone's verdict, the grant. The code is told to the
 * browser alone - a phone reads it off the browser's screen and types it.
 */
import { WebSocket } from "ws";
import { type Envelope, isScope } from "../protocol/index.ts";
import { type DeviceConn, type PairOffer, type ProposerConn, type CloudContext } from "./context.ts";
import { SIGN_ALG, verifyProof } from "./keys.ts";
import { type RoomRecord, type DeviceRecord } from "./stores.ts";
import { cleanName, pruneBudget, randomId, randomCode } from "./util.ts";
export const PROPOSERS_PER_KID = 2;
export const PROPOSERS_MAX = 256;

  const PROPOSALS_PER_KID = 5;

  const PROPOSAL_WINDOW_MS = 10 * 60_000;

  const PROPOSALS_MAX = 4_096;
/** Per client address (the abuse-budget key): proposer sockets proving or proved, and open offers.
 *  The ceilings above are per key and in all — and a key is free to make, so one address could otherwise
 *  hold every slot for a minute, or five with an offer. Refused `busy`, never struck. */
export const PROPOSERS_PER_IP = 4;

  const OFFERS_PER_IP = 2;

/** What `makePairOffers` hands to the context. */
export interface PairOffers {
  endOffer: (o: PairOffer) => void;
  denyProposer: (o: PairOffer, reason: string) => void;
  offerCancelled: (o: PairOffer) => void;
  deliverOffers: (ws: WebSocket, device: DeviceRecord, via: { secret: boolean; key: string | null; }) => void;
  propose: (p: ProposerConn, m: Envelope) => void;
  approveOffer: (conn: DeviceConn, m: Envelope) => void;
  denyOffer: (conn: DeviceConn, m: Envelope) => void;
}

export function makePairOffers(ctx: CloudContext): PairOffers {
  /** Devices of `room` that may approve an offer: `act`, authenticated as themselves, still on record. */
  const approversOf = (room: RoomRecord): DeviceConn[] =>
    [...ctx.deviceConns].filter((c) => c.device?.roomId === room.id && c.device.scope === "act" && (c.viaDeviceSecret || c.viaKey) && ctx.state.deviceById(c.device.id) === c.device);
  /** What a phone hears about an offer: everything but the code. `pub` (the browser's public key, four
   *  members) rides along because the approval signature names it — a kid is a hash of it, so a phone
   *  that got only the kid could not sign (contract §3d; not in the brief's field list — reported). */
  const offerView = (o: PairOffer): Record<string, unknown> => ({
    t: "pair.offer", offerId: o.id, roomId: o.room.id, roomName: o.room.name, name: o.name, scope: o.scope, kid: o.kid, pub: o.pub, expiresAt: new Date(o.expiresAt).toISOString(),
  });
  /** An id for the log: the gate's own shape or a question mark — never what a client typed. */
  const idForLog = (id: unknown): string => (typeof id === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(id) ? id : "?");

  // ---- pairing by phone (G2-3): the browser's proposal, the phone's verdict, the grant ----

  /** The end of an offer, whichever way it went: gone from the table, its clock stopped, the
   *  proposer's socket no longer owns it. Idempotent. */
  const endOffer = (o: PairOffer): void => {
    if (ctx.pairOffers.get(o.id) === o) ctx.pairOffers.delete(o.id);
    if (o.timer) {
      clearTimeout(o.timer);
      o.timer = null;
    }
    if (o.proposer.offer === o) o.proposer.offer = null;
  };
  /** Bad news for the browser, then its socket goes: one proposal per socket, so it has nothing
   *  left to wait for (and must not sit on a proposer slot). */
  const denyProposer = (o: PairOffer, reason: string): void => {
    const ws = o.proposer.ws;
    if (ws.readyState !== WebSocket.OPEN) return;
    ctx.send(ws, { t: "pair.denied", reason });
    ws.close(1000, "offer ended");
  };
  /** The browser went away with its offer open: the offer is gone, and a phone that had already
   *  approved hears why (a host question still pending finds the waiter gone and does nothing). */
  const offerCancelled = (o: PairOffer): void => {
    endOffer(o);
    ctx.log(`pair offer ${o.id} cancelled (proposer gone)`);
    if (o.approver) ctx.send(o.approver.ws, { t: "pair.refused", offerId: o.id, reason: "proposer gone" });
  };
  /** A phone of the room coming online while an offer is open hears it at once (Cha, 07/12 00:40). */
  const deliverOffers = (ws: WebSocket, device: DeviceRecord, via: { secret: boolean; key: string | null }): void => {
    if (device.scope !== "act" || !(via.secret || via.key) || ctx.state.deviceById(device.id) !== device) return;
    for (const o of ctx.pairOffers.values()) if (!o.approved && o.room.id === device.roomId) ctx.send(ws, offerView(o));
  };

  /** `pair.propose {roomId, name, scope}` from a proved proposer: its one proposal. The code is told
   *  to the browser alone — a phone reads it off the browser's screen and types it. */
  const propose = (p: ProposerConn, m: Envelope): void => {
    if (p.offer) return ctx.fail(p.ws, "bad-message", "one proposal per connection");
    const roomId = m.roomId as string;
    // The name ends up in a log line (law 7): the strict cleaner, not a bare trim.
    const name = cleanName(m.name) ?? "";
    const scope = m.scope;
    const room = roomId ? ctx.state.rooms.find((r) => r.id === roomId) : null;
    if (!room) return ctx.fail(p.ws, "no-such-room", "roomId is not a room of this gate");
    if (!name) return ctx.fail(p.ws, "bad-message", "pair.propose.name");
    if (!isScope(scope)) return ctx.fail(p.ws, "bad-message", "pair.propose.scope");
    if (!ctx.keyPathsOn()) return ctx.fail(p.ws, "unsupported", "device keys are off on this gate");
    // Five proposals per key per ten minutes — counted when an offer is made (as `mints` counts
    // codes minted): a proposal the gate refused for want of room is not held against the key.
    const pending = [...ctx.pairOffers.values()].filter((o) => !o.approved).length;
    if (pending >= ctx.tunables.maxPendingOffers) return ctx.fail(p.ws, "busy", "too many pairing offers pending");
    if ([...ctx.pairOffers.values()].filter((o) => !o.approved && o.proposer.ip === p.ip).length >= OFFERS_PER_IP) return ctx.fail(p.ws, "busy", "too many pairing offers from this address");
    pruneBudget(ctx.proposals, PROPOSALS_MAX, PROPOSAL_WINDOW_MS);
    const now = Date.now();
    const mint = ctx.proposals.get(p.kid) ?? { n: 0, until: 0, at: now };
    if (mint.until > now) return ctx.fail(p.ws, "busy", "too many pairing proposals from this key; retry later");
    if (now - mint.at > PROPOSAL_WINDOW_MS) mint.n = 0;
    if (mint.n >= PROPOSALS_PER_KID) {
      mint.until = now + PROPOSAL_WINDOW_MS;
      ctx.proposals.set(p.kid, mint);
      return ctx.fail(p.ws, "busy", "too many pairing proposals from this key; retry later");
    }
    mint.n += 1;
    mint.at = now;
    ctx.proposals.set(p.kid, mint);
    const id = randomId("po");
    const offer: PairOffer = { id, code: randomCode(8), room, name, scope, kid: p.kid, pub: p.pub, proposer: p, expiresAt: now + ctx.tunables.pairOfferTtlMs, timer: null, approved: false, approver: null };
    ctx.pairOffers.set(id, offer);
    p.offer = offer;
    if (p.idle) {
      clearTimeout(p.idle);
      p.idle = null;
    }
    ctx.log(`pair offer ${id} room ${room.id} (${name}, ${scope}, key ${p.kid}) by ${p.ip}`);
    const approvers = approversOf(room);
    for (const c of approvers) ctx.send(c.ws, offerView(offer));
    ctx.send(p.ws, { t: "pair.offered", offerId: id, code: offer.code, expiresAt: new Date(offer.expiresAt).toISOString(), approvers: approvers.length });
    offer.timer = setTimeout(() => {
      offer.timer = null;
      // Approved offers end with the host's answer, not with the clock.
      if (offer.approved || ctx.pairOffers.get(id) !== offer) return;
      endOffer(offer);
      ctx.log(`pair offer ${id} expired`);
      denyProposer(offer, "offer expired");
    }, Math.max(1, offer.expiresAt - now));
    offer.timer.unref?.();
  };

  /** The device is created, the browser is told (once, with its password and key) and let go, the
   *  phone hears the outcome. The tail is `grantPair`'s: seen, roster, log. */
  const grantOffer = (offer: PairOffer): void => {
    endOffer(offer);
    const { device: rec, secret } = ctx.state.addDevice(offer.room, offer.name, offer.scope, { kid: offer.kid, alg: SIGN_ALG, pub: offer.pub, at: new Date().toISOString() });
    ctx.markSeen(rec.id, "web");
    ctx.log(`pair offer ${offer.id} approved by device ${offer.approver!.device.id} → device ${rec.id}`);
    const ws = offer.proposer.ws;
    ctx.send(ws, {
      t: "pair.granted",
      device: { id: rec.id, name: rec.name, scope: rec.scope, roomId: rec.roomId },
      // password + key (Cha, 06/12 18:45): a password as every pairing gives one, returned once.
      deviceSecret: secret,
      key: { kid: offer.kid },
    });
    // The browser comes back on a device hello; this socket was never a device connection.
    ws.close(1000, "paired");
    ctx.send(offer.approver!.ws, { t: "pair.result", offerId: offer.id, ok: true, deviceId: rec.id });
    ctx.pushRoomUpdate(offer.room.id);
  };

  /** `pair.approve {offerId, code, kid, sig}` from a socket authenticated as a device: the table of
   *  §3d, answered `pair.refused {offerId, reason}`. The signature is the phone's, over the offer as
   *  the browser named it and the code as the phone typed it. */
  const approveOffer = (conn: DeviceConn, m: Envelope): void => {
    const device = ctx.pairedDevice(conn);
    if (!device) return;
    const offerId = m.offerId as string;
    const kid = m.kid as string;
    const refused = (reason: string): void => {
      ctx.log(`device ${device.id} refused offer ${idForLog(offerId)} (${reason})`);
      ctx.send(conn.ws, { t: "pair.refused", offerId, reason });
    };
    const offer = ctx.pairOffers.get(offerId) ?? null;
    if (!offer || offer.approved) return refused("no such offer");
    if (device.roomId !== offer.room.id || device.scope !== "act") return refused("act scope required");
    const key = ctx.state.deviceSignKey(device.id, kid);
    if (!key) return refused("key not registered");
    const code = (m.code as string).toUpperCase().replace(/-/g, "");
    if (code !== offer.code) return refused("code mismatch");
    const ip = conn.ip;
    const ws = conn.ws;
    void verifyProof(key.pub, ["pair.approve", device.id, kid, offer.id, code, offer.room.id, offer.scope, offer.name, `EC.P-256.${offer.pub.x}.${offer.pub.y}`], m.sig as string).then((ok) => {
      if (!ok) {
        ctx.strike(ctx.deviceScope(device.id, ip));
        ctx.refuse("device", ip, "bad proof", "hello");
        return refused("bad proof");
      }
      // First valid approval wins.
      if (ctx.pairOffers.get(offer.id) !== offer || offer.approved) return refused("no such offer");
      offer.approved = true;
      offer.approver = { device, ws };
      if (offer.proposer.ws.readyState !== WebSocket.OPEN) return offerCancelled(offer);
      if (ctx.state.rooms.find((r) => r.id === offer.room.id) !== offer.room) {
        endOffer(offer);
        ctx.log(`pair offer ${offer.id} cancelled (room removed)`);
        denyProposer(offer, "no such room");
        return ctx.send(ws, { t: "pair.result", offerId: offer.id, ok: false, reason: "no such room" });
      }
      if (offer.scope === "read") return grantOffer(offer);
      ctx.askHostThen(offer.proposer.ws, offer.room, offer.name, offer.scope, () => grantOffer(offer), (reason) => {
        if (offer.proposer.ws.readyState !== WebSocket.OPEN) return offerCancelled(offer);
        endOffer(offer);
        ctx.log(`pair offer ${offer.id} denied (${reason})`);
        denyProposer(offer, reason);
        ctx.send(ws, { t: "pair.result", offerId: offer.id, ok: false, reason });
      });
    });
  };

  /** `pair.deny {offerId}` from a device of the room that may approve: the browser is told, and let go. */
  const denyOffer = (conn: DeviceConn, m: Envelope): void => {
    const device = ctx.pairedDevice(conn);
    if (!device) return;
    const offer = ctx.pairOffers.get(m.offerId as string) ?? null;
    if (!offer || offer.approved) return ctx.send(conn.ws, { t: "pair.refused", offerId: m.offerId, reason: "no such offer" });
    if (device.roomId !== offer.room.id || device.scope !== "act") return ctx.send(conn.ws, { t: "pair.refused", offerId: m.offerId, reason: "act scope required" });
    endOffer(offer);
    ctx.log(`device ${device.id} denied offer ${offer.id}`);
    denyProposer(offer, "denied on the phone");
  };
  return { endOffer, denyProposer, offerCancelled, deliverOffers, propose, approveOffer, denyOffer };
}
