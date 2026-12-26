/**
 * Interactive view for the audio DSP toolkit.
 *
 * Generates a test signal (optionally shaped by an ADSR envelope), then draws the
 * waveform with its RMS envelope, the RMS envelope with detected ADSR phases, and
 * the magnitude spectrum from the FFT. Every control re-runs the whole pipeline so
 * the plots stay in step with the engine, not a cached copy.
 */
import { Signal } from "../core/types";
import { sine, square, sawtooth, triangle, whiteNoise, applyEnvelopeSafe } from "./pipeline";
import { rmsEnvelope, windowInSamples } from "../core/rms";
import { adsrShape, detectAdsr, AdsrSegmentation } from "../core/adsr";
import { magnitudeSpectrum, dominantFrequency, WindowName, Spectrum } from "../core/spectrum";

type Wave = "sine" | "square" | "sawtooth" | "triangle" | "noise";

interface State {
  wave: Wave;
  freq: number;
  sampleRate: number;
  amplitude: number;
  duration: number;
  useAdsr: boolean;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  hold: number;
  window: WindowName;
}

const BG = "#0a0c12";
const PANEL2 = "#171b28";
const LINE = "#242a3a";
const MUTED = "#8b93a7";
const INDIGO = "#7c93ff";
const TEAL = "#34d3b4";
const AMBER = "#f2b45b";
const RED = "#ff6b6b";

const PHASE_COLORS: Record<string, string> = {
  attack: INDIGO,
  decay: TEAL,
  sustain: AMBER,
  release: RED,
};

const state: State = {
  wave: "sawtooth",
  freq: 220,
  sampleRate: 8000,
  amplitude: 0.9,
  duration: 0.5,
  useAdsr: true,
  attack: 0.06,
  decay: 0.08,
  sustain: 0.55,
  release: 0.18,
  hold: 0.22,
  window: "hann",
};

export function mountApp(root: HTMLElement): void {
  root.innerHTML = template();
  wireControls(root);
  render(root);
}

function template(): string {
  return `
    <div class="masthead">
      <h1>audio<span>-dsp</span></h1>
      <div class="sub">waveform, RMS envelope, ADSR phases and FFT spectrum</div>
    </div>
    <div class="layout">
      <aside class="controls">
        <h2>Source</h2>
        <div class="field">
          <label>Waveform</label>
          <div class="segmented" id="wave">
            <button data-wave="sine">Sine</button>
            <button data-wave="square">Square</button>
            <button data-wave="sawtooth">Saw</button>
            <button data-wave="triangle">Triangle</button>
            <button data-wave="noise">Noise</button>
          </div>
        </div>
        ${slider("freq", "Frequency", "Hz")}
        ${slider("amplitude", "Amplitude", "")}
        ${slider("sampleRate", "Sample rate", "Hz")}
        ${slider("duration", "Duration (no ADSR)", "s")}

        <h2>Envelope</h2>
        <label class="toggle">Apply ADSR shaping<input type="checkbox" id="useAdsr" /></label>
        <div id="adsr-fields" style="margin-top:14px;">
          ${slider("attack", "Attack", "s")}
          ${slider("decay", "Decay", "s")}
          ${slider("sustain", "Sustain level", "")}
          ${slider("hold", "Hold", "s")}
          ${slider("release", "Release", "s")}
        </div>

        <h2>Spectrum</h2>
        <div class="field">
          <label>Window</label>
          <div class="segmented" id="window">
            <button data-window="rectangular">Rect</button>
            <button data-window="hann">Hann</button>
            <button data-window="hamming">Hamming</button>
            <button data-window="blackman">Blackman</button>
          </div>
        </div>
      </aside>

      <section class="panels">
        <div class="card">
          <div class="card-head"><h3>Waveform and RMS envelope</h3><span class="meta" id="wave-meta"></span></div>
          <canvas id="c-wave" height="220"></canvas>
          <div class="legend">
            <span class="key"><span class="swatch" style="background:${INDIGO}"></span>Signal</span>
            <span class="key"><span class="swatch" style="background:${TEAL}"></span>RMS envelope</span>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>RMS envelope and ADSR phases</h3><span class="meta" id="adsr-meta"></span></div>
          <canvas id="c-adsr" height="200"></canvas>
          <div class="legend" id="adsr-legend"></div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Magnitude spectrum</h3><span class="meta" id="spec-meta"></span></div>
          <canvas id="c-spec" height="200"></canvas>
        </div>

        <div class="stats" id="stats"></div>
      </section>
    </div>
  `;
}

function slider(id: string, label: string, unit: string): string {
  return `
    <div class="field">
      <label>${label}<span class="val" id="${id}-val"></span></label>
      <input type="range" id="${id}" data-unit="${unit}" />
    </div>
  `;
}

const RANGES: Record<string, { min: number; max: number; step: number }> = {
  freq: { min: 50, max: 2000, step: 10 },
  amplitude: { min: 0.1, max: 1, step: 0.05 },
  sampleRate: { min: 4000, max: 16000, step: 1000 },
  duration: { min: 0.1, max: 1, step: 0.05 },
  attack: { min: 0, max: 0.3, step: 0.01 },
  decay: { min: 0, max: 0.3, step: 0.01 },
  sustain: { min: 0, max: 1, step: 0.05 },
  hold: { min: 0, max: 0.5, step: 0.01 },
  release: { min: 0, max: 0.5, step: 0.01 },
};

function wireControls(root: HTMLElement): void {
  for (const id of Object.keys(RANGES)) {
    const input = root.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) continue;
    const r = RANGES[id];
    input.min = String(r.min);
    input.max = String(r.max);
    input.step = String(r.step);
    input.value = String(state[id as keyof State]);
    input.addEventListener("input", () => {
      (state[id as keyof State] as number) = Number(input.value);
      render(root);
    });
  }

  root.querySelectorAll<HTMLButtonElement>("#wave button").forEach((b) => {
    b.addEventListener("click", () => {
      state.wave = b.dataset.wave as Wave;
      render(root);
    });
  });
  root.querySelectorAll<HTMLButtonElement>("#window button").forEach((b) => {
    b.addEventListener("click", () => {
      state.window = b.dataset.window as WindowName;
      render(root);
    });
  });

  const adsr = root.querySelector<HTMLInputElement>("#useAdsr");
  if (adsr) {
    adsr.checked = state.useAdsr;
    adsr.addEventListener("change", () => {
      state.useAdsr = adsr.checked;
      render(root);
    });
  }
}

function buildSignal(): Signal {
  const { wave, freq, sampleRate, amplitude, duration, useAdsr } = state;
  const total = useAdsr ? state.attack + state.decay + state.hold + state.release : duration;
  const dur = Math.max(0.02, total);
  let base: Signal;
  switch (wave) {
    case "sine":
      base = sine(freq, dur, sampleRate, amplitude);
      break;
    case "square":
      base = square(freq, dur, sampleRate, amplitude);
      break;
    case "sawtooth":
      base = sawtooth(freq, dur, sampleRate, amplitude);
      break;
    case "triangle":
      base = triangle(freq, dur, sampleRate, amplitude);
      break;
    default:
      base = whiteNoise(dur, sampleRate, amplitude);
      break;
  }
  if (!useAdsr) return base;
  const env = adsrShape(
    {
      attack: state.attack,
      decay: state.decay,
      sustain: state.sustain,
      release: state.release,
      hold: state.hold,
    },
    sampleRate,
  );
  return applyEnvelopeSafe(base, env);
}

function render(root: HTMLElement): void {
  syncLabels(root);
  toggleAdsrFields(root);

  const signal = buildSignal();
  const win = Math.max(1, windowInSamples(20, state.sampleRate));
  const envelope = rmsEnvelope(signal, win);
  const seg = state.useAdsr ? detectAdsr(envelope) : null;
  const spec = magnitudeSpectrum(signal, { window: state.window });

  drawWave(root, signal, envelope);
  drawAdsr(root, envelope, seg);
  drawSpectrum(root, spec);
  drawStats(root, signal, spec, seg);
  setMeta(root, signal, spec);
}

function syncLabels(root: HTMLElement): void {
  for (const id of Object.keys(RANGES)) {
    const input = root.querySelector<HTMLInputElement>(`#${id}`);
    const out = root.querySelector<HTMLElement>(`#${id}-val`);
    if (!input || !out) continue;
    const unit = input.dataset.unit ?? "";
    const v = Number(input.value);
    out.textContent = `${v % 1 === 0 ? v : v.toFixed(2)}${unit ? " " + unit : ""}`;
  }
  root.querySelectorAll<HTMLButtonElement>("#wave button").forEach((b) => {
    b.classList.toggle("active", b.dataset.wave === state.wave);
  });
  root.querySelectorAll<HTMLButtonElement>("#window button").forEach((b) => {
    b.classList.toggle("active", b.dataset.window === state.window);
  });
}

function toggleAdsrFields(root: HTMLElement): void {
  const fields = root.querySelector<HTMLElement>("#adsr-fields");
  if (fields) fields.style.opacity = state.useAdsr ? "1" : "0.4";
}

function setupCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 640;
  const cssH = canvas.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.height = cssH + "px";
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = PANEL2;
  ctx.fillRect(0, 0, cssW, cssH);
  return { ctx, w: cssW, h: cssH };
}

function gridLines(ctx: CanvasRenderingContext2D, w: number, h: number, rows: number): void {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  for (let i = 1; i < rows; i += 1) {
    const y = (h * i) / rows;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function drawWave(root: HTMLElement, s: Signal, env: Signal): void {
  const canvas = root.querySelector<HTMLCanvasElement>("#c-wave");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const pad = 10;
  const mid = h / 2;
  const n = s.samples.length;

  // Fixed full-scale reference so the drawn height reflects the actual amplitude:
  // lowering the amplitude shrinks the waveform, while changing the frequency only
  // changes how many cycles fit, not the height.
  const ref = 1;
  const scaleY = (mid - pad) / ref;

  // zero line
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(w, mid);
  ctx.stroke();

  // signal
  ctx.strokeStyle = INDIGO;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * w;
    const y = mid - s.samples[i] * scaleY;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  // RMS envelope mirrored around the center
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  for (const flip of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i < env.samples.length; i += 1) {
      const x = (i / (env.samples.length - 1)) * w;
      const y = mid - flip * env.samples[i] * scaleY;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawAdsr(root: HTMLElement, env: Signal, seg: AdsrSegmentation | null): void {
  const canvas = root.querySelector<HTMLCanvasElement>("#c-adsr");
  const legend = root.querySelector<HTMLElement>("#adsr-legend");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const pad = 14;
  gridLines(ctx, w, h, 4);

  const n = env.samples.length;
  const dur = n / env.sampleRate;
  let peak = 1e-9;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, env.samples[i]);
  const xAt = (t: number) => (t / dur) * w;
  const yAt = (v: number) => h - pad - (v / peak) * (h - 2 * pad);

  // phase bands
  if (seg) {
    const bands: Array<[string, number, number]> = [
      ["attack", seg.onset, seg.attackEnd],
      ["decay", seg.attackEnd, seg.decayEnd],
      ["sustain", seg.decayEnd, seg.releaseStart],
      ["release", seg.releaseStart, seg.offset],
    ];
    for (const [name, t0, t1] of bands) {
      ctx.fillStyle = hexWithAlpha(PHASE_COLORS[name], 0.16);
      ctx.fillRect(xAt(t0), pad, xAt(t1) - xAt(t0), h - 2 * pad);
      ctx.strokeStyle = hexWithAlpha(PHASE_COLORS[name], 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xAt(t1), pad);
      ctx.lineTo(xAt(t1), h - pad);
      ctx.stroke();
    }
  }

  // envelope curve
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * w;
    const y = yAt(env.samples[i]);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (legend) {
    legend.innerHTML = seg
      ? ["attack", "decay", "sustain", "release"]
          .map(
            (p) =>
              `<span class="key"><span class="swatch" style="background:${PHASE_COLORS[p]}"></span>${p}</span>`,
          )
          .join("")
      : `<span style="color:${MUTED}">Enable ADSR shaping to detect phases.</span>`;
  }
}

function drawSpectrum(root: HTMLElement, spec: Spectrum): void {
  const canvas = root.querySelector<HTMLCanvasElement>("#c-spec");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const pad = 14;
  gridLines(ctx, w, h, 4);

  const mags = spec.magnitudes;
  let peak = 1e-9;
  for (let i = 1; i < mags.length; i += 1) peak = Math.max(peak, mags[i]);
  const bins = mags.length;
  const barW = w / bins;

  ctx.fillStyle = INDIGO;
  for (let k = 1; k < bins; k += 1) {
    const frac = mags[k] / peak;
    const bh = frac * (h - 2 * pad);
    ctx.fillRect(k * barW, h - pad - bh, Math.max(1, barW - 0.5), bh);
  }

  // dominant frequency marker
  const dom = dominantFrequency(spec);
  const domX = (dom / (spec.binWidth * bins)) * w;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(domX, pad);
  ctx.lineTo(domX, h - pad);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = AMBER;
  ctx.font = "11px " + "ui-monospace, monospace";
  ctx.fillText(`${Math.round(dom)} Hz`, Math.min(domX + 6, w - 54), pad + 12);
}

function drawStats(
  root: HTMLElement,
  s: Signal,
  spec: Spectrum,
  seg: AdsrSegmentation | null,
): void {
  const el = root.querySelector<HTMLElement>("#stats");
  if (!el) return;
  let sumSq = 0;
  for (let i = 0; i < s.samples.length; i += 1) sumSq += s.samples[i] * s.samples[i];
  const rmsVal = Math.sqrt(sumSq / s.samples.length);
  const dur = s.samples.length / s.sampleRate;
  const dom = dominantFrequency(spec);
  const stats: Array<[string, string, string]> = [
    ["Duration", dur.toFixed(2), "s"],
    ["Overall RMS", rmsVal.toFixed(3), ""],
    ["Dominant", String(Math.round(dom)), "Hz"],
    ["Sustain level", seg ? seg.sustainLevel.toFixed(3) : "-", ""],
  ];
  el.innerHTML = stats
    .map(
      ([k, v, u]) =>
        `<div class="stat"><div class="k">${k}</div><div class="v">${v}${u ? `<small>${u}</small>` : ""}</div></div>`,
    )
    .join("");
}

function setMeta(root: HTMLElement, s: Signal, spec: Spectrum): void {
  const waveMeta = root.querySelector<HTMLElement>("#wave-meta");
  if (waveMeta) waveMeta.textContent = `${s.samples.length} samples at ${s.sampleRate} Hz`;
  const adsrMeta = root.querySelector<HTMLElement>("#adsr-meta");
  if (adsrMeta) adsrMeta.textContent = state.useAdsr ? "20 ms RMS window" : "shaping off";
  const specMeta = root.querySelector<HTMLElement>("#spec-meta");
  if (specMeta) specMeta.textContent = `${spec.binWidth.toFixed(1)} Hz per bin`;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Reference BG so the constant is used by the bundler even if theming changes.
export const BACKGROUND = BG;
