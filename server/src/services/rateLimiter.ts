interface Counter {
  count: number;
  windowStart: number;
}

export class RateLimiter {
  private readonly counters = new Map<string, Counter>();

  constructor(
    private readonly maxEvents: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): boolean {
    const now = Date.now();
    const counter = this.counters.get(key);

    if (!counter || now - counter.windowStart > this.windowMs) {
      this.counters.set(key, { count: 1, windowStart: now });
      return true;
    }

    if (counter.count >= this.maxEvents) {
      return false;
    }

    counter.count += 1;
    this.counters.set(key, counter);
    return true;
  }

  clear(key: string): void {
    this.counters.delete(key);
  }
}
