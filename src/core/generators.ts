/**
 * Signal generators: the classic oscillator waveforms and white noise.
 *
 * Each builds a mono signal of a given duration at a sample rate, sampling the
 * waveform at time t = i / sampleRate. The sine is the pure tone; the square,
 * sawtooth and triangle are the standard harmonically rich shapes (a square is odd
 * harmonics, a sawtooth all harmonics, a triangle odd harmonics that fall off
 * faster); white noise is flat across the spectrum. Amplitudes are centered on zero
 * and span [-amplitude, amplitude]. Mixing and scaling let these be combined into
 * richer test material.
 */
import { Random } from "../math/random";
import { Signal, signal } from "./types";

function count(duration: number, sampleRate: number): number {
  if (duration <= 0) throw new Error("duration must be positive.");
  if (sampleRate <= 0) throw new Error("sampleRate must be positive.");
  return Math.round(duration * sampleRate);
}

/** Fractional phase in [0, 1) of a frequency at time t. */
function phase(freq: number, t: number): number {
  const p = freq * t;
  return p - Math.floor(p);
}

export function sine(freq: number, duration: number, sampleRate: number, amplitude = 1): Signal {
  const n = count(duration, sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return { samples: out, sampleRate };
}

export function square(freq: number, duration: number, sampleRate: number, amplitude = 1): Signal {
  const n = count(duration, sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = phase(freq, i / sampleRate) < 0.5 ? amplitude : -amplitude;
  }
  return { samples: out, sampleRate };
}

export function sawtooth(freq: number, duration: number, sampleRate: number, amplitude = 1): Signal {
  const n = count(duration, sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = amplitude * (2 * phase(freq, i / sampleRate) - 1);
  }
  return { samples: out, sampleRate };
}

export function triangle(freq: number, duration: number, sampleRate: number, amplitude = 1): Signal {
  const n = count(duration, sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const p = phase(freq, i / sampleRate);
    out[i] = amplitude * (4 * Math.abs(p - 0.5) - 1);
  }
  return { samples: out, sampleRate };
}

export function whiteNoise(
  duration: number,
  sampleRate: number,
  amplitude = 1,
  rng: Random = new Random(1),
): Signal {
  const n = count(duration, sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = amplitude * rng.bipolar();
  }
  return { samples: out, sampleRate };
}

/** Silence of a given duration. */
export function silence(duration: number, sampleRate: number): Signal {
  return { samples: new Float64Array(count(duration, sampleRate)), sampleRate };
}

/** Scale a signal's amplitude by a gain factor. */
export function scale(s: Signal, gain: number): Signal {
  const out = new Float64Array(s.samples.length);
  for (let i = 0; i < s.samples.length; i += 1) out[i] = s.samples[i] * gain;
  return { samples: out, sampleRate: s.sampleRate };
}

/** Sum signals sample by sample; they must share a sample rate and length. */
export function mix(...signals: Signal[]): Signal {
  if (signals.length === 0) throw new Error("mix needs at least one signal.");
  const { sampleRate, samples } = signals[0];
  for (const s of signals) {
    if (s.sampleRate !== sampleRate) throw new Error("mix requires a common sample rate.");
    if (s.samples.length !== samples.length) throw new Error("mix requires equal lengths.");
  }
  const out = new Float64Array(samples.length);
  for (const s of signals) {
    for (let i = 0; i < out.length; i += 1) out[i] += s.samples[i];
  }
  return { samples: out, sampleRate };
}

export { signal };
