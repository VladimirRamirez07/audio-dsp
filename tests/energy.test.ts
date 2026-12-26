import { describe, expect, it } from "vitest";
import { sine, square } from "../src/core/generators";
import { averagePower, cumulativeEnergy, energy, rms, toDecibels } from "../src/core/energy";

const SR = 2000;

describe("energy and power", () => {
  it("sine energy is amplitude^2 / 2 * duration", () => {
    const s = sine(50, 1, SR, 1); // 1 s, amp 1
    expect(energy(s)).toBeCloseTo(0.5, 2); // 1^2/2 * 1
    expect(averagePower(s)).toBeCloseTo(0.5, 2);
    expect(rms(s)).toBeCloseTo(1 / Math.sqrt(2), 2);
  });

  it("square power equals amplitude^2", () => {
    const s = square(40, 1, SR, 0.5);
    expect(averagePower(s)).toBeCloseTo(0.25, 6);
    expect(energy(s)).toBeCloseTo(0.25, 6); // power * duration (1 s)
    expect(rms(s)).toBeCloseTo(0.5, 6);
  });

  it("scales energy with duration", () => {
    const short = energy(sine(50, 1, SR, 1));
    const long = energy(sine(50, 2, SR, 1));
    expect(long).toBeCloseTo(2 * short, 2);
  });
});

describe("cumulativeEnergy", () => {
  it("is non-decreasing and ends at the total energy", () => {
    const s = sine(30, 1, SR, 0.7);
    const cum = cumulativeEnergy(s);
    for (let i = 1; i < cum.samples.length; i += 1) {
      expect(cum.samples[i]).toBeGreaterThanOrEqual(cum.samples[i - 1]);
    }
    expect(cum.samples[cum.samples.length - 1]).toBeCloseTo(energy(s), 9);
  });
});

describe("toDecibels", () => {
  it("is 0 dB at the reference and about -6 dB at half amplitude", () => {
    expect(toDecibels(1)).toBeCloseTo(0, 9);
    expect(toDecibels(0.5)).toBeCloseTo(-6.0206, 3);
  });

  it("returns the floor at zero amplitude", () => {
    expect(toDecibels(0)).toBe(-120);
  });
});
