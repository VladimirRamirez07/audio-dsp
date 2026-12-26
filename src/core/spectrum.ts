/**
 * Magnitude spectrum of a signal, with window functions.
 *
 * To see which frequencies a sound contains, the signal is multiplied by a window
 * (to soften the edges of the analysed block and reduce spectral leakage), zero-padded
 * to a power of two, and run through the FFT. The result's magnitude at each bin says
 * how much of that frequency is present; bin k maps to frequency k * sampleRate / n.
 */
import { Signal } from "./types";
import { fft, nextPowerOfTwo } from "../math/fft";

export type WindowName = "rectangular" | "hann" | "hamming" | "blackman";

/** Window coefficient at position i of a window of length n. */
export function windowValue(name: WindowName, i: number, n: number): number {
  if (n <= 1) return 1;
  const x = (2 * Math.PI * i) / (n - 1);
  switch (name) {
    case "rectangular":
      return 1;
    case "hann":
      return 0.5 - 0.5 * Math.cos(x);
    case "hamming":
      return 0.54 - 0.46 * Math.cos(x);
    case "blackman":
      return 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
    default:
      return 1;
  }
}

export interface Spectrum {
  /** Frequency of each bin, in Hz. */
  frequencies: Float64Array;
  /** Linear magnitude of each bin. */
  magnitudes: Float64Array;
  /** Spacing between bins, in Hz. */
  binWidth: number;
}

export interface SpectrumOptions {
  /** Window applied before the transform (default hann). */
  window?: WindowName;
}

/** Compute the one-sided magnitude spectrum of a signal. */
export function magnitudeSpectrum(s: Signal, options: SpectrumOptions = {}): Spectrum {
  const name = options.window ?? "hann";
  const m = s.samples.length;
  if (m === 0) throw new Error("signal must be non-empty.");
  const n = nextPowerOfTwo(m);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < m; i += 1) re[i] = s.samples[i] * windowValue(name, i, m);

  fft(re, im);

  const bins = Math.floor(n / 2) + 1;
  const magnitudes = new Float64Array(bins);
  const frequencies = new Float64Array(bins);
  const binWidth = s.sampleRate / n;
  for (let k = 0; k < bins; k += 1) {
    magnitudes[k] = Math.hypot(re[k], im[k]);
    frequencies[k] = k * binWidth;
  }
  return { frequencies, magnitudes, binWidth };
}

/** Frequency (Hz) of the strongest bin, ignoring the DC component at bin 0. */
export function dominantFrequency(spectrum: Spectrum): number {
  let best = 1;
  let bestMag = -1;
  for (let k = 1; k < spectrum.magnitudes.length; k += 1) {
    if (spectrum.magnitudes[k] > bestMag) {
      bestMag = spectrum.magnitudes[k];
      best = k;
    }
  }
  return spectrum.frequencies[best];
}
