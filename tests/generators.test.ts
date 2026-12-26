import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import {
  mix,
  sawtooth,
  scale,
  silence,
  sine,
  square,
  triangle,
  whiteNoise,
} from "../src/core/generators";

const SR = 1000;

function rms(xs: Float64Array): number {
  let sum = 0;
  for (const x of xs) sum += x * x;
  return Math.sqrt(sum / xs.length);
}

function zeroCrossings(xs: Float64Array): number {
  let c = 0;
  for (let i = 1; i < xs.length; i += 1) {
    if ((xs[i - 1] <= 0 && xs[i] > 0) || (xs[i - 1] >= 0 && xs[i] < 0)) c += 1;
  }
  return c;
}

describe("sine", () => {
  it("has the right length and starts at zero", () => {
    const s = sine(10, 1, SR);
    expect(s.samples.length).toBe(1000);
    expect(s.samples[0]).toBeCloseTo(0, 12);
  });

  it("has RMS of amplitude/sqrt(2)", () => {
    const s = sine(50, 1, SR, 0.8);
    expect(rms(s.samples)).toBeCloseTo(0.8 / Math.sqrt(2), 2);
  });

  it("has about 2*f*duration zero crossings", () => {
    const s = sine(20, 1, SR);
    expect(zeroCrossings(s.samples)).toBeGreaterThanOrEqual(39);
    expect(zeroCrossings(s.samples)).toBeLessThanOrEqual(41);
  });
});

describe("square", () => {
  it("takes only the two amplitude values", () => {
    const s = square(10, 1, SR, 0.5);
    for (const v of s.samples) expect(Math.abs(Math.abs(v) - 0.5)).toBeLessThan(1e-12);
  });

  it("has RMS equal to its amplitude", () => {
    const s = square(10, 1, SR, 0.5);
    expect(rms(s.samples)).toBeCloseTo(0.5, 6);
  });
});

describe("sawtooth and triangle", () => {
  it("sawtooth stays within [-amp, amp] and ramps upward", () => {
    const s = sawtooth(5, 1, SR, 1);
    for (const v of s.samples) {
      expect(v).toBeGreaterThanOrEqual(-1.0001);
      expect(v).toBeLessThanOrEqual(1.0001);
    }
    // early in a period the value increases.
    expect(s.samples[10]).toBeGreaterThan(s.samples[1]);
  });

  it("triangle peaks near +/- amplitude and stays in range", () => {
    const s = triangle(5, 1, SR, 1);
    let peak = 0;
    for (const v of s.samples) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeGreaterThan(0.95);
    expect(peak).toBeLessThanOrEqual(1.0001);
  });
});

describe("whiteNoise", () => {
  it("is deterministic by seed and within range", () => {
    const a = whiteNoise(0.5, SR, 1, new Random(5));
    const b = whiteNoise(0.5, SR, 1, new Random(5));
    expect(Array.from(a.samples)).toEqual(Array.from(b.samples));
    for (const v of a.samples) {
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThan(1);
    }
  });

  it("has a mean near zero", () => {
    const s = whiteNoise(2, SR, 1, new Random(9));
    const mean = Array.from(s.samples).reduce((a, b) => a + b, 0) / s.samples.length;
    expect(Math.abs(mean)).toBeLessThan(0.05);
  });
});

describe("mix and scale", () => {
  it("scale multiplies amplitude", () => {
    const s = scale(sine(10, 0.1, SR, 1), 0.25);
    expect(rms(s.samples)).toBeCloseTo((1 / Math.sqrt(2)) * 0.25, 2);
  });

  it("mix sums signals and rejects mismatches", () => {
    const a = sine(10, 0.1, SR, 1);
    const b = sine(10, 0.1, SR, 1);
    const m = mix(a, b);
    for (let i = 0; i < m.samples.length; i += 1) {
      expect(m.samples[i]).toBeCloseTo(2 * a.samples[i], 12);
    }
    expect(() => mix(a, sine(10, 0.2, SR, 1))).toThrow();
  });

  it("silence is all zeros", () => {
    const s = silence(0.1, SR);
    expect(s.samples.length).toBe(100);
    for (const v of s.samples) expect(v).toBe(0);
  });
});
