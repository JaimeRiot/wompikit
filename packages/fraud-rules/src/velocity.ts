export interface VelocityOptions {
  cleanupIntervalMs?: number;
}

export class VelocityTracker {
  private events: Map<string, number[]> = new Map();
  private cleanupTimer?: NodeJS.Timeout;

  constructor(options: VelocityOptions = {}) {
    const interval = options.cleanupIntervalMs ?? 60000;
    if (typeof setInterval !== "undefined") {
      this.cleanupTimer = setInterval(() => this.cleanup(86400), interval);
      if (this.cleanupTimer.unref) {
        this.cleanupTimer.unref();
      }
    }
  }

  public record(key: string, timestamp: number = Date.now()): void {
    const list = this.events.get(key) ?? [];
    list.push(timestamp);
    this.events.set(key, list);
  }

  public count(key: string, windowSeconds: number, now: number = Date.now()): number {
    const list = this.events.get(key);
    if (!list || list.length === 0) return 0;

    const threshold = now - windowSeconds * 1000;
    let count = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const ts = list[i];
      if (ts !== undefined && ts >= threshold) {
        count++;
      } else {
        break;
      }
    }
    return count;
  }

  public isExceeded(
    key: string,
    limit: number,
    windowSeconds: number,
    now: number = Date.now()
  ): boolean {
    return this.count(key, windowSeconds, now) >= limit;
  }

  public cleanup(maxAgeSeconds = 86400, now: number = Date.now()): void {
    const threshold = now - maxAgeSeconds * 1000;
    for (const [key, timestamps] of this.events.entries()) {
      const filtered = timestamps.filter((t) => t >= threshold);
      if (filtered.length === 0) {
        this.events.delete(key);
      } else {
        this.events.set(key, filtered);
      }
    }
  }

  public clear(): void {
    this.events.clear();
  }

  public destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    this.clear();
  }
}
