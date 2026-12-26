/**
 * Thin UI-facing layer over the engine: re-exports the generators the view uses and
 * adds applyEnvelopeSafe, which trims a signal and its envelope to a common length
 * before multiplying so a one-sample rounding difference never throws in the UI.
 */
import { Signal } from "../core/types";
import { applyEnvelope } from "../core/adsr";

export { sine, square, sawtooth, triangle, whiteNoise } from "../core/generators";

/** Multiply a signal by an envelope, trimming both to the shorter length first. */
export function applyEnvelopeSafe(s: Signal, env: Signal): Signal {
  const n = Math.min(s.samples.length, env.samples.length);
  const a: Signal = { samples: s.samples.subarray(0, n), sampleRate: s.sampleRate };
  const b: Signal = { samples: env.samples.subarray(0, n), sampleRate: env.sampleRate };
  return applyEnvelope(a, b);
}
