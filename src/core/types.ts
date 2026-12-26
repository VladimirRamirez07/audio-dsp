/**
 * Core vocabulary for the audio DSP toolkit.
 *
 * Everything operates on a mono audio signal: a sequence of amplitude samples
 * taken at a fixed sample rate (samples per second). A sample's index i therefore
 * sits at time i / sampleRate seconds, and the signal's duration is length /
 * sampleRate. Amplitudes are plain floating-point numbers, conventionally in
 * [-1, 1] but not clamped, so intermediate processing can exceed that range.
 */

/** A mono audio signal: amplitude samples plus the rate they were taken at. */
export interface Signal {
  /** Amplitude samples. */
  samples: Float64Array;
  /** Samples per second. */
  sampleRate: number;
}

/** Build a Signal from an array of samples. */
export function signal(samples: ArrayLike<number>, sampleRate: number): Signal {
  if (sampleRate <= 0) throw new Error("sampleRate must be positive.");
  return { samples: Float64Array.from(samples), sampleRate };
}

/** Duration of a signal in seconds. */
export function durationSeconds(s: Signal): number {
  return s.samples.length / s.sampleRate;
}

/** Time in seconds of sample index i. */
export function timeOf(s: Signal, i: number): number {
  return i / s.sampleRate;
}
