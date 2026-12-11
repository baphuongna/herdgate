/** A token bucket at the gate's pace: `ratePerS` tokens a second, `burst` held at most. */
export class Pacer {
  readonly ratePerS: number;
  readonly burst: number;
  private tokens: number;
  private at: number;

  constructor(ratePerS: number, burst: number) {
    this.ratePerS = ratePerS;
    this.burst = burst;
    this.tokens = burst;
    this.at = Date.now();
  }

  /** One token now, or false when the bucket is empty. */
  take(): boolean {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }

  /** Milliseconds until a token exists (0 when one does). */
  waitMs(): number {
    this.refill();
    return this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.ratePerS) * 1000);
  }

  private refill(): void {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) * this.ratePerS) / 1000);
    this.at = now;
  }
}

/**
 * Queued event payloads one device may hold. A slow or offline device must not grow the queue
 * forever: past this, the oldest event goes and the device is told once with `events_lost`.
 */
export const MAX_QUEUED_EVENTS = 4000;

const EVENTS_LOST_MESSAGE = "the device fell behind; some events were dropped";

/**
 * Everything the adapter sends one device, in order, at the gate's pace. `rpc.result` and `hello`
 * answer a request the device made and go straight out; everything the adapter starts (events,
 * attach data) waits its turn here.
 */
export class Outbox {
  private queue: AdapterPayloadLike[] = [];
  /** Events in the queue, not counting the `events_lost` marker. */
  private queuedEvents = 0;
  private marker: AdapterPayloadLike | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private send: (payload: AdapterPayloadLike) => void;
  private readonly pacer: Pacer;

  constructor(send: (payload: AdapterPayloadLike) => void, pacer: Pacer) {
    this.send = send;
    this.pacer = pacer;
  }

  /** The way to the device changed (a reconnect); what is queued goes on to the new one. */
  reattach(send: (payload: AdapterPayloadLike) => void): void {
    this.send = send;
  }

  get pending(): number {
    return this.queue.length;
  }

  push(payload: AdapterPayloadLike): void {
    if (payload.kind === "event") {
      this.makeRoomForEvent(payload);
      this.queuedEvents += 1;
    }
    this.queue.push(payload);
    // A pending timer already drains the queue; a second one per push would pile up under load.
    if (this.timer === undefined) this.flush();
  }

  clear(): void {
    this.queue.length = 0;
    this.queuedEvents = 0;
    this.marker = undefined;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /**
   * Keeps queued events under MAX_QUEUED_EVENTS by dropping the oldest. The first drop of an
   * overflow leaves one `events_lost` marker where that event stood; later drops only remove.
   */
  private makeRoomForEvent(incoming: AdapterPayloadLike): void {
    if (this.queuedEvents < MAX_QUEUED_EVENTS) return;
    const index = this.queue.findIndex((p) => p.kind === "event" && p !== this.marker);
    if (index < 0) return;
    this.queuedEvents -= 1;
    if (this.marker !== undefined && this.queue.includes(this.marker)) {
      this.queue.splice(index, 1);
      return;
    }
    this.marker = { hv: incoming.hv, kind: "event", backend: incoming.backend, type: "events_lost", data: { message: EVENTS_LOST_MESSAGE } };
    this.queue[index] = this.marker;
  }

  private flush = (): void => {
    this.timer = undefined;
    for (;;) {
      const next = this.queue[0];
      if (next === undefined) return;
      if (!this.pacer.take()) {
        this.timer = setTimeout(this.flush, this.pacer.waitMs());
        return;
      }
      this.queue.shift();
      if (next === this.marker) this.marker = undefined;
      else if (next.kind === "event") this.queuedEvents -= 1;
      this.send(next);
    }
  };
}

/** Anything the core sends a device: the `hv` payloads, loosely, so the outbox need not know every kind. */
export type AdapterPayloadLike = { hv: number; kind: string } & Record<string, unknown>;
