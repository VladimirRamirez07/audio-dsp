import { describe, expect, it } from "vitest";
import { scale, silence, sine } from "../src/core/generators";
import { Signal } from "../src/core/types";
import { rmsEnvelope, slidingRms, windowInSamples } from "../src/core/rms";

const SR = 2000;

function concat(a: Signal, b: Signal): Signal {
  const out = new Float64Array(a.samples.length + b.samples.length);
  out.set(a.samples, 0);
  out.set(b.samples, a.samples.length);
  return { samples: out, sampleRate: a.sampleRate };
}

describe("windowInSamples", () => {
  it("converts milliseconds to samples", () => {
    expect(windowInSamples(10, 1000)).toBe(10);
    expect(windowInSamples(25, 2000)).toBe(50);
    expect(windowInSamples(0.1, 1000)).toBe(1); // clamped to >= 1
  });
});

describe("rmsEnvelope", () => {
  it("keeps the length and sample rate of the input", () => {
    const s = sine(50, 1, SR, 1);
    const env = rmsEnvelope(s, 64);
    expect(env.samples.length).toBe(s.samples.length);
    expect(env.sampleRate).toBe(SR);
  });

  it("settles near amplitude/sqrt(2) in the steady middle of a sine", () => {
    const s = sine(100, 1, SR, 1);
    const env = rmsEnvelope(s, 128);
    const mid = env.samples[Math.floor(env.samples.length / 2)];
    expect(mid).toBeCloseTo(1 / Math.sqrt(2), 2);
  });

  it("tracks a loud-then-quiet signal", () => {
    const loud = sine(100, 0.5, SR, 1);
    const quiet = scale(sine(100, 0.5, SR, 1), 0.1);
    const env = rmsEnvelope(concat(loud, quiet), 128);
    const early = env.samples[Math.floor(env.samples.length * 0.25)];
    const late = env.samples[Math.floor(env.samples.length * 0.75)];
    expect(early).toBeGreaterThan(late * 3);
  });

  it("is zero over silence", () => {
    const env = rmsEnvelope(silence(0.2, SR), 64);
    for (const v of env.samples) expect(v).toBe(0);
  });

  it("rejects a non-positive window", () => {
    expect(() => rmsEnvelope(sine(10, 0.1, SR), 0)).toThrow();
  });
});

describe("slidingRms", () => {
  it("downsamples by the hop and adjusts the sample rate", () => {
    const s = sine(100, 1, SR, 1); // 2000 samples
    const track = slidingRms(s, 128, 50);
    expect(track.sampleRate).toBe(SR / 50);
    expect(track.samples.length).toBe(Math.ceil(2000 / 50));
  });

  it("measures the steady level of a sine", () => {
    const track = slidingRms(sine(100, 1, SR, 0.5), 128, 50);
    const mid = track.samples[Math.floor(track.samples.length / 2)];
    expect(mid).toBeCloseTo(0.5 / Math.sqrt(2), 2);
  });

  it("rejects invalid window or hop", () => {
    expect(() => slidingRms(sine(10, 0.1, SR), 0, 1)).toThrow();
    expect(() => slidingRms(sine(10, 0.1, SR), 10, 0)).toThrow();
  });
});
