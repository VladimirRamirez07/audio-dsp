/**
 * A small seedable pseudo-random generator so generated audio (noise, dithering)
 * is reproducible: the same seed always produces the same signal, which is what
 * lets the DSP be tested deterministically. This is mulberry32 - fast, with a clean
 * 32-bit state - and is not for cryptography; it only drives the signal generators.
 */
export class Random {
  private state: number;

  constructor(seed = 1) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  /** Next float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A uniform float in [-1, 1), i.e. white-noise amplitude. */
  bipolar(): number {
    return this.next() * 2 - 1;
  }
}
