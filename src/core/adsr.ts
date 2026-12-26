/**
 * Envelope following and ADSR segmentation.
 *
 * The amplitude envelope is the smooth outline of how loud a sound is over time.
 * A peak envelope follower tracks the rectified signal with a fast attack and a
 * slow release, the classic analog behaviour. Given such an envelope, a single note
 * can be split into the four ADSR phases: attack (silence up to the peak), decay
 * (the peak settling to a steady level), sustain (that held level) and release (the
 * fall back to silence). The toolkit can also synthesize an ADSR envelope and apply
 * it to a tone.
 */
import { Signal } from "./types";

/** One-pole peak envelope follower with separate attack and release times. */
export function envelopeFollower(s: Signal, attackMs: number, releaseMs: number): Signal {
  const atkCoef = coefficient(attackMs, s.sampleRate);
  const relCoef = coefficient(releaseMs, s.sampleRate);
  const out = new Float64Array(s.samples.length);
  let env = 0;
  for (let i = 0; i < s.samples.length; i += 1) {
    const x = Math.abs(s.samples[i]);
    const coef = x > env ? atkCoef : relCoef;
    env = coef * env + (1 - coef) * x;
    out[i] = env;
  }
  return { samples: out, sampleRate: s.sampleRate };
}

function coefficient(ms: number, sampleRate: number): number {
  if (ms <= 0) return 0;
  return Math.exp(-1 / ((ms / 1000) * sampleRate));
}

export interface AdsrParams {
  /** Attack time in seconds (silence to peak). */
  attack: number;
  /** Decay time in seconds (peak to sustain). */
  decay: number;
  /** Sustain level in [0, 1]. */
  sustain: number;
  /** Release time in seconds (sustain to silence). */
  release: number;
  /** How long the sustain is held, in seconds. */
  hold: number;
}

/** Synthesize an ADSR amplitude envelope (values in [0, 1]) as a signal. */
export function adsrShape(params: AdsrParams, sampleRate: number): Signal {
  const { attack, decay, sustain, release, hold } = params;
  const total = attack + decay + hold + release;
  const n = Math.round(total * sampleRate);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    let v: number;
    if (t < attack) {
      v = attack > 0 ? t / attack : 1;
    } else if (t < attack + decay) {
      v = decay > 0 ? 1 - ((t - attack) / decay) * (1 - sustain) : sustain;
    } else if (t < attack + decay + hold) {
      v = sustain;
    } else {
      const rt = t - (attack + decay + hold);
      v = release > 0 ? sustain * (1 - rt / release) : 0;
    }
    out[i] = Math.max(0, v);
  }
  return { samples: out, sampleRate };
}

/** Multiply a signal by an envelope sample by sample (lengths must match). */
export function applyEnvelope(s: Signal, envelope: Signal): Signal {
  if (s.samples.length !== envelope.samples.length) {
    throw new Error("signal and envelope must have the same length.");
  }
  const out = new Float64Array(s.samples.length);
  for (let i = 0; i < out.length; i += 1) out[i] = s.samples[i] * envelope.samples[i];
  return { samples: out, sampleRate: s.sampleRate };
}

export interface AdsrSegmentation {
  peakLevel: number;
  sustainLevel: number;
  /** Phase boundaries, in seconds from the start. */
  onset: number;
  attackEnd: number;
  decayEnd: number;
  releaseStart: number;
  offset: number;
  /** Phase durations, in seconds. */
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface AdsrOptions {
  /** Fraction of the peak used as the silence threshold (default 0.05). */
  onsetRatio?: number;
  /** Tolerance for reaching/leaving the sustain level (default 0.05). */
  levelTolerance?: number;
}

/** Segment an amplitude envelope into attack, decay, sustain and release phases. */
export function detectAdsr(envelope: Signal, options: AdsrOptions = {}): AdsrSegmentation {
  const env = envelope.samples;
  const sr = envelope.sampleRate;
  const n = env.length;
  if (n === 0) throw new Error("envelope must be non-empty.");
  const onsetRatio = options.onsetRatio ?? 0.05;
  const tol = options.levelTolerance ?? 0.05;

  let peak = 0;
  let peakIdx = 0;
  for (let i = 0; i < n; i += 1) {
    if (env[i] > peak) {
      peak = env[i];
      peakIdx = i;
    }
  }
  const thr = onsetRatio * peak;

  let onsetIdx = 0;
  while (onsetIdx < n && env[onsetIdx] < thr) onsetIdx += 1;
  let offsetIdx = n - 1;
  while (offsetIdx > 0 && env[offsetIdx] < thr) offsetIdx -= 1;

  // Estimate the sustain level from the central portion between peak and offset.
  const lo = Math.round(peakIdx + 0.3 * (offsetIdx - peakIdx));
  const hi = Math.round(peakIdx + 0.7 * (offsetIdx - peakIdx));
  const region: number[] = [];
  for (let i = Math.min(lo, hi); i <= Math.max(lo, hi); i += 1) region.push(env[i]);
  region.sort((a, b) => a - b);
  const sustainLevel = region.length ? region[region.length >> 1] : peak;

  let decayEnd = peakIdx;
  while (decayEnd < offsetIdx && env[decayEnd] > sustainLevel * (1 + tol)) decayEnd += 1;
  let releaseStart = offsetIdx;
  while (releaseStart > decayEnd && env[releaseStart] < sustainLevel * (1 - tol)) releaseStart -= 1;

  const toT = (i: number) => i / sr;
  return {
    peakLevel: peak,
    sustainLevel,
    onset: toT(onsetIdx),
    attackEnd: toT(peakIdx),
    decayEnd: toT(decayEnd),
    releaseStart: toT(releaseStart),
    offset: toT(offsetIdx),
    attack: toT(peakIdx - onsetIdx),
    decay: toT(decayEnd - peakIdx),
    sustain: toT(releaseStart - decayEnd),
    release: toT(offsetIdx - releaseStart),
  };
}
