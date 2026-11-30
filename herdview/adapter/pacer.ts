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
 * Everything the adapter sends one device, in order, at the gate's pace. `rpc.result` and `hello`
 * answer a request the device made and go straight out; everything the adapter starts (events,
 * attach data) waits its turn here.
 */
export class Outbox {
  private queue: AdapterPayloadLike[] = [];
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
    this.queue.push(payload);
    this.flush();
  }

  clear(): void {
    this.queue.length = 0;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private flush = (): void => {
    this.timer = undefined;
    for (;;) {
      const next = this.queue.shift();
      if (next === undefined) return;
      if (!this.pacer.take()) {
        this.queue.unshift(next);
        this.timer = setTimeout(this.flush, this.pacer.waitMs());
        return;
      }
      this.send(next);
    }
  };
}

/** Anything the core sends a device: the `hv` payloads, loosely, so the outbox need not know every kind. */
export type AdapterPayloadLike = { hv: number; kind: string } & Record<string, unknown>;
