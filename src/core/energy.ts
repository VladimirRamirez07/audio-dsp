/**
 * Energy and power.
 *
 * The energy of a signal is the integral of its instantaneous power x(t)^2 over
 * time; discretely, the sum of the squared samples weighted by the sample period
 * dt = 1 / sampleRate. Dividing by the duration gives the average power (the mean
 * square), and its square root is the overall RMS level, the single number that
 * best captures "how loud". Running the integral sample by sample gives a
 * cumulative-energy curve whose slope is the instantaneous power. Levels are often
 * read in decibels, a log scale where halving the amplitude is about -6 dB.
 */
import { durationSeconds, Signal } from "./types";

/** Total energy: the integral of x(t)^2 over time. */
export function energy(s: Signal): number {
  let sum = 0;
  for (const x of s.samples) sum += x * x;
  return sum / s.sampleRate;
}

/** Running energy as a signal: energy accumulated up to each sample. */
export function cumulativeEnergy(s: Signal): Signal {
  const out = new Float64Array(s.samples.length);
  let running = 0;
  for (let i = 0; i < s.samples.length; i += 1) {
    running += (s.samples[i] * s.samples[i]) / s.sampleRate;
    out[i] = running;
  }
  return { samples: out, sampleRate: s.sampleRate };
}

/** Average power: energy divided by duration, i.e. the mean square. */
export function averagePower(s: Signal): number {
  if (s.samples.length === 0) return 0;
  const d = durationSeconds(s);
  return d === 0 ? 0 : energy(s) / d;
}

/** Overall RMS level: the square root of the average power. */
export function rms(s: Signal): number {
  return Math.sqrt(averagePower(s));
}

/** Convert an amplitude (or RMS) to decibels relative to `ref`, with a floor. */
export function toDecibels(amplitude: number, ref = 1, floorDb = -120): number {
  const a = Math.abs(amplitude);
  if (a <= 0) return floorDb;
  return Math.max(floorDb, 20 * Math.log10(a / ref));
}
