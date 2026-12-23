/**
 * Controllable clock for the lab. It starts at a real timestamp (or a fixed
 * `initialTime`) and can be advanced deterministically to expire transactions
 * or tokens without waiting real time.
 */
export class VirtualClock {
  private nowMs: number;

  constructor(initialMs: number) {
    this.nowMs = initialMs;
  }

  now(): number {
    return this.nowMs;
  }

  nowIso(): string {
    return new Date(this.nowMs).toISOString();
  }

  iso(ms: number): string {
    return new Date(ms).toISOString();
  }

  advance(ms: number): void {
    if (Number.isFinite(ms) && ms > 0) {
      this.nowMs += ms;
    }
  }

  reset(ms: number): void {
    this.nowMs = ms;
  }
}
