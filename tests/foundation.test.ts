import { describe, expect, it } from "vitest";
import { Random } from "../src/math/random";
import { durationSeconds, signal, timeOf } from "../src/core/types";

describe("Random", () => {
  it("is deterministic for a given seed", () => {
    const a = new Random(42);
    const b = new Random(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("stays within [0, 1) and bipolar within [-1, 1)", () => {
    const r = new Random(7);
    for (let i = 0; i < 1000; i += 1) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const b = r.bipolar();
      expect(b).toBeGreaterThanOrEqual(-1);
      expect(b).toBeLessThan(1);
    }
  });
});

describe("Signal", () => {
  it("builds from samples and reports duration and sample time", () => {
    const s = signal([0, 1, 0, -1], 4); // 4 samples at 4 Hz -> 1 s
    expect(s.samples.length).toBe(4);
    expect(durationSeconds(s)).toBeCloseTo(1, 12);
    expect(timeOf(s, 2)).toBeCloseTo(0.5, 12);
  });

  it("rejects a non-positive sample rate", () => {
    expect(() => signal([0, 1], 0)).toThrow();
  });
});
