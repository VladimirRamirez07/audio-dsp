import { describe, expect, it } from "vitest";
import { sine, mix } from "../src/core/generators";
import {
  dominantFrequency,
  magnitudeSpectrum,
  windowValue,
} from "../src/core/spectrum";

describe("windowValue", () => {
  it("tapers to zero at the edges for hann", () => {
    expect(windowValue("hann", 0, 64)).toBeCloseTo(0, 6);
    expect(windowValue("hann", 63, 64)).toBeCloseTo(0, 6);
    expect(windowValue("hann", 32, 65)).toBeCloseTo(1, 6); // center of odd window
    expect(windowValue("rectangular", 0, 64)).toBe(1);
  });
});

describe("magnitudeSpectrum", () => {
  it("peaks at the bin nearest a pure tone", () => {
    const sr = 4096;
    const freq = 440;
    const s = sine(freq, 1, sr, 1);
    const spec = magnitudeSpectrum(s, { window: "hann" });
    const peak = dominantFrequency(spec);
    expect(Math.abs(peak - freq)).toBeLessThan(spec.binWidth * 2);
  });

  it("resolves two tones as two peaks", () => {
    const sr = 8192;
    const a = sine(500, 1, sr, 1);
    const b = sine(2000, 1, sr, 0.5);
    const spec = magnitudeSpectrum(mix(a, b), { window: "hann" });
    const nearestBin = (f: number) => Math.round(f / spec.binWidth);
    const b500 = nearestBin(500);
    const b2000 = nearestBin(2000);
    // both tone bins stand well above a quiet bin between them
    const quiet = spec.magnitudes[nearestBin(1200)];
    expect(spec.magnitudes[b500]).toBeGreaterThan(quiet * 10);
    expect(spec.magnitudes[b2000]).toBeGreaterThan(quiet * 10);
    // the louder 500 Hz tone has the larger peak
    expect(spec.magnitudes[b500]).toBeGreaterThan(spec.magnitudes[b2000]);
  });

  it("rejects an empty signal", () => {
    expect(() => magnitudeSpectrum({ samples: new Float64Array(0), sampleRate: 44100 })).toThrow();
  });
});
