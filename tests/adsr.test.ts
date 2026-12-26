import { describe, expect, it } from "vitest";
import { signal } from "../src/core/types";
import { sine, silence } from "../src/core/generators";
import {
  adsrShape,
  applyEnvelope,
  detectAdsr,
  envelopeFollower,
} from "../src/core/adsr";

const SR = 2000;

function concat(...parts: Float64Array[]): Float64Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Float64Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

describe("envelopeFollower", () => {
  it("rises on a burst and decays through the following silence", () => {
    const burst = sine(200, 0.2, SR, 1).samples;
    const quiet = silence(0.3, SR).samples;
    const s = signal(concat(burst, quiet), SR);
    const env = envelopeFollower(s, 5, 80);
    const duringBurst = env.samples[Math.floor(burst.length * 0.9)];
    const lateSilence = env.samples[env.samples.length - 1];
    expect(duringBurst).toBeGreaterThan(0.3);
    expect(lateSilence).toBeLessThan(duringBurst * 0.2);
  });
});

describe("adsrShape", () => {
  it("follows the piecewise ADSR contour", () => {
    const sr = 1000;
    const env = adsrShape({ attack: 0.1, decay: 0.1, sustain: 0.6, release: 0.2, hold: 0.3 }, sr);
    const at = (t: number) => env.samples[Math.round(t * sr)];
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(0.05)).toBeCloseTo(0.5, 1); // mid-attack
    expect(at(0.1)).toBeCloseTo(1, 2); // peak
    expect(at(0.3)).toBeCloseTo(0.6, 2); // sustain
    expect(at(0.69)).toBeLessThan(0.1); // near end of release
  });
});

describe("applyEnvelope", () => {
  it("multiplies a tone by an envelope and rejects mismatches", () => {
    const sr = 1000;
    const env = adsrShape({ attack: 0.05, decay: 0.05, sustain: 0.5, release: 0.05, hold: 0.1 }, sr);
    const tone = sine(100, env.samples.length / sr, sr, 1);
    const shaped = applyEnvelope(tone, env);
    expect(shaped.samples[0]).toBeCloseTo(0, 6); // starts silent
    expect(() => applyEnvelope(sine(100, 1, sr), env)).toThrow();
  });
});

describe("detectAdsr", () => {
  it("recovers the phases of a synthesized ADSR envelope", () => {
    const sr = 2000;
    const params = { attack: 0.1, decay: 0.1, sustain: 0.6, release: 0.2, hold: 0.3 };
    const env = adsrShape(params, sr);
    const seg = detectAdsr(env);

    expect(seg.peakLevel).toBeCloseTo(1, 2);
    expect(seg.sustainLevel).toBeCloseTo(0.6, 1);
    expect(seg.onset).toBeLessThan(0.02);
    expect(seg.attack).toBeCloseTo(0.1, 1);
    expect(seg.decay).toBeCloseTo(0.1, 1);
    expect(seg.release).toBeCloseTo(0.2, 1);
    // phases cover the sound in order
    expect(seg.attackEnd).toBeGreaterThan(seg.onset);
    expect(seg.decayEnd).toBeGreaterThan(seg.attackEnd);
    expect(seg.releaseStart).toBeGreaterThan(seg.decayEnd);
    expect(seg.offset).toBeGreaterThan(seg.releaseStart);
  });

  it("rejects an empty envelope", () => {
    expect(() => detectAdsr(signal([], SR))).toThrow();
  });
});
