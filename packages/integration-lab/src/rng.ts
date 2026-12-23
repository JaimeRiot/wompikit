/**
 * Small deterministic PRNG (mulberry32) used for simulated IDs, authorization
 * codes and seeds. Resetting the lab restores the same sequence so scenarios
 * produce reproducible results.
 */
export interface DeterministicRng {
  next(): number;
  int(min: number, max: number): number;
  hex(length: number): string;
  digits(length: number): string;
  getState(): number;
  setState(state: number): void;
}

export function createRng(seed: number): DeterministicRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min: number, max: number): number {
      if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
        throw new Error(`Invalid integer range: ${min}..${max}`);
      }
      return min + Math.floor(next() * (max - min + 1));
    },
    hex(length: number): string {
      let out = "";
      while (out.length < length) {
        out += Math.floor(next() * 16).toString(16);
      }
      return out.slice(0, length);
    },
    digits(length: number): string {
      let out = "";
      while (out.length < length) {
        out += Math.floor(next() * 10).toString(10);
      }
      return out.slice(0, length);
    },
    getState(): number {
      return state;
    },
    setState(nextState: number): void {
      state = nextState >>> 0;
    },
  };
}
