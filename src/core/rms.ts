/**
 * RMS over sliding windows: the level of the signal as it changes in time.
 *
 * A single overall RMS collapses a whole clip to one number; what you usually want
 * is how loud the signal is moment to moment. That is the RMS taken over a short
 * window slid along the signal. A per-sample centered envelope (hop 1) lines up with
 * the waveform for plotting; a larger hop produces a downsampled level track. A
 * prefix sum of squares makes the whole thing O(n) regardless of window size.
 */
import { Signal } from "./types";

/** Convert a window length in milliseconds to a whole number of samples. */
export function windowInSamples(ms: number, sampleRate: number): number {
  return Math.max(1, Math.round((ms / 1000) * sampleRate));
}

/** Prefix sum of squares: P[i] = sum of x[0..i-1]^2, length n+1. */
function prefixSquares(samples: Float64Array): Float64Array {
  const p = new Float64Array(samples.length + 1);
  for (let i = 0; i < samples.length; i += 1) {
    p[i + 1] = p[i] + samples[i] * samples[i];
  }
  return p;
}

function windowRms(p: Float64Array, lo: number, hi: number): number {
  const count = hi - lo + 1;
  if (count <= 0) return 0;
  return Math.sqrt((p[hi + 1] - p[lo]) / count);
}

/**
 * Per-sample RMS envelope over a centered window of `windowSize` samples (clamped at
 * the edges). The output has the same length and sample rate as the input, so it
 * overlays the waveform.
 */
export function rmsEnvelope(s: Signal, windowSize: number): Signal {
  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new Error("windowSize must be a positive integer.");
  }
  const p = prefixSquares(s.samples);
  const half = (windowSize - 1) / 2;
  const n = s.samples.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const lo = Math.max(0, Math.floor(i - half));
    const hi = Math.min(n - 1, Math.ceil(i + half));
    out[i] = windowRms(p, lo, hi);
  }
  return { samples: out, sampleRate: s.sampleRate };
}

/**
 * RMS computed on windows of `windowSize` samples stepped by `hop`, producing a
 * downsampled level track. The output sample rate is the input rate divided by the
 * hop, so frame times line up with the original.
 */
export function slidingRms(s: Signal, windowSize: number, hop: number): Signal {
  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new Error("windowSize must be a positive integer.");
  }
  if (!Number.isInteger(hop) || hop < 1) {
    throw new Error("hop must be a positive integer.");
  }
  const p = prefixSquares(s.samples);
  const half = (windowSize - 1) / 2;
  const n = s.samples.length;
  const out: number[] = [];
  for (let c = 0; c < n; c += hop) {
    const lo = Math.max(0, Math.floor(c - half));
    const hi = Math.min(n - 1, Math.ceil(c + half));
    out.push(windowRms(p, lo, hi));
  }
  return { samples: Float64Array.from(out), sampleRate: s.sampleRate / hop };
}
