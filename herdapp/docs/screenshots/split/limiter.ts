// A token bucket: `burst` requests at once,
// then `rate` more every second.
export interface Limit {
  rate: number;
  burst: number;
}

export class Limiter {
  private limit: Limit;
  private tokens: number;
  private last: number;

  constructor(limit: Limit, now = Date.now()) {
    this.limit = limit;
    this.tokens = limit.burst;
    this.last = now;
  }

  // True when the request may pass.
  take(now = Date.now()): boolean {
    this.refill(now);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }

  // Seconds until the next request passes.
  retryAfter(): number {
    const missing = Math.max(0, 1 - this.tokens);
    return missing / this.limit.rate;
  }

  private refill(now: number) {
    const seconds = (now - this.last) / 1000;
    const { rate, burst } = this.limit;
    const filled = this.tokens + seconds * rate;
    this.tokens = Math.min(burst, filled);
    this.last = now;
  }
}
