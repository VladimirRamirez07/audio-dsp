import { describe, expect, it } from "vitest";
import { fft, ifft, isPowerOfTwo, nextPowerOfTwo } from "../src/math/fft";

function naiveDft(re: Float64Array, im: Float64Array): [Float64Array, Float64Array] {
  const n = re.length;
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  for (let k = 0; k < n; k += 1) {
    let sr = 0;
    let si = 0;
    for (let t = 0; t < n; t += 1) {
      const ang = (-2 * Math.PI * k * t) / n;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      sr += re[t] * c - im[t] * s;
      si += re[t] * s + im[t] * c;
    }
    outRe[k] = sr;
    outIm[k] = si;
  }
  return [outRe, outIm];
}

describe("power-of-two helpers", () => {
  it("recognizes and rounds up", () => {
    expect(isPowerOfTwo(8)).toBe(true);
    expect(isPowerOfTwo(6)).toBe(false);
    expect(nextPowerOfTwo(5)).toBe(8);
    expect(nextPowerOfTwo(16)).toBe(16);
  });
});

describe("fft", () => {
  it("matches the naive DFT on a small signal", () => {
    const re = Float64Array.from([1, 2, 3, 4, 4, 3, 2, 1]);
    const im = new Float64Array(8);
    const [dr, di] = naiveDft(re, im);
    const fr = Float64Array.from(re);
    const fi = Float64Array.from(im);
    fft(fr, fi);
    for (let k = 0; k < 8; k += 1) {
      expect(fr[k]).toBeCloseTo(dr[k], 9);
      expect(fi[k]).toBeCloseTo(di[k], 9);
    }
  });

  it("round-trips through ifft", () => {
    const original = Float64Array.from([0.3, -1.1, 2.0, 0.5, -0.7, 1.4, 0.0, -2.2]);
    const re = Float64Array.from(original);
    const im = new Float64Array(8);
    fft(re, im);
    ifft(re, im);
    for (let i = 0; i < 8; i += 1) {
      expect(re[i]).toBeCloseTo(original[i], 9);
      expect(im[i]).toBeCloseTo(0, 9);
    }
  });

  it("rejects non-power-of-two lengths", () => {
    expect(() => fft(new Float64Array(6), new Float64Array(6))).toThrow();
  });
});
