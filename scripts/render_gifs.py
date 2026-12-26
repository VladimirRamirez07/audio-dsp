#!/usr/bin/env python3
"""
Render the README gallery GIFs for audio-dsp.

This script is a faithful Python port of the TypeScript engine (oscillators, RMS
envelope, ADSR shaping and segmentation, and a radix-2 FFT) drawn with cairo in the
same visual language as the web UI, then assembled into GIFs with ffmpeg. It does not
import the TypeScript; it reimplements the same math so the pictures match what the
app computes.

Usage: python3 scripts/render_gifs.py
Output: assets/*.gif
"""
import math
import os
import shutil
import subprocess
import tempfile

import cairocffi as cairo
import numpy as np

# Palette (matches src/ui/style.css)
BG = (0x0a / 255, 0x0c / 255, 0x12 / 255)
PANEL = (0x17 / 255, 0x1b / 255, 0x28 / 255)
LINE = (0x24 / 255, 0x2a / 255, 0x3a / 255)
INK = (0xe8 / 255, 0xec / 255, 0xf6 / 255)
MUTED = (0x8b / 255, 0x93 / 255, 0xa7 / 255)
INDIGO = (0x7c / 255, 0x93 / 255, 0xff / 255)
TEAL = (0x34 / 255, 0xd3 / 255, 0xb4 / 255)
AMBER = (0xf2 / 255, 0xb4 / 255, 0x5b / 255)
RED = (0xff / 255, 0x6b / 255, 0x6b / 255)

W, H = 960, 420
ASSETS = os.path.join(os.path.dirname(__file__), "..", "assets")


# ---- engine port -----------------------------------------------------------

def sine(freq, dur, sr, amp=1.0):
    t = np.arange(int(round(dur * sr))) / sr
    return np.sin(2 * math.pi * freq * t) * amp


def sawtooth(freq, dur, sr, amp=1.0):
    t = np.arange(int(round(dur * sr))) / sr
    p = freq * t
    frac = p - np.floor(p)
    return (2 * frac - 1) * amp


def square(freq, dur, sr, amp=1.0):
    t = np.arange(int(round(dur * sr))) / sr
    p = freq * t
    frac = p - np.floor(p)
    return np.where(frac < 0.5, 1.0, -1.0) * amp


def adsr_shape(attack, decay, sustain, hold, release, sr):
    total = attack + decay + hold + release
    n = int(round(total * sr))
    out = np.zeros(n)
    for i in range(n):
        t = i / sr
        if t < attack:
            v = t / attack if attack > 0 else 1.0
        elif t < attack + decay:
            v = 1 - ((t - attack) / decay) * (1 - sustain) if decay > 0 else sustain
        elif t < attack + decay + hold:
            v = sustain
        else:
            rt = t - (attack + decay + hold)
            v = sustain * (1 - rt / release) if release > 0 else 0.0
        out[i] = max(0.0, v)
    return out


def rms_envelope(x, win):
    sq = x * x
    pad = win // 2
    padded = np.concatenate([np.zeros(pad), sq, np.zeros(pad)])
    csum = np.concatenate([[0.0], np.cumsum(padded)])
    out = np.zeros(len(x))
    for i in range(len(x)):
        a = i
        b = i + win
        out[i] = math.sqrt(max(0.0, (csum[b] - csum[a]) / win))
    return out


def detect_adsr(env, sr, onset_ratio=0.05, tol=0.05):
    n = len(env)
    peak = float(env.max())
    peak_idx = int(env.argmax())
    thr = onset_ratio * peak
    onset = 0
    while onset < n and env[onset] < thr:
        onset += 1
    offset = n - 1
    while offset > 0 and env[offset] < thr:
        offset -= 1
    lo = int(round(peak_idx + 0.3 * (offset - peak_idx)))
    hi = int(round(peak_idx + 0.7 * (offset - peak_idx)))
    region = env[min(lo, hi): max(lo, hi) + 1]
    sustain = float(np.median(region)) if len(region) else peak
    decay_end = peak_idx
    while decay_end < offset and env[decay_end] > sustain * (1 + tol):
        decay_end += 1
    rel_start = offset
    while rel_start > decay_end and env[rel_start] < sustain * (1 - tol):
        rel_start -= 1
    return dict(onset=onset, peak=peak_idx, decay_end=decay_end,
                rel_start=rel_start, offset=offset, sustain=sustain)


def magnitude_spectrum(x, sr, window="hann"):
    m = len(x)
    n = 1
    while n < m:
        n *= 2
    if window == "hann":
        w = 0.5 - 0.5 * np.cos(2 * math.pi * np.arange(m) / (m - 1))
    else:
        w = np.ones(m)
    buf = np.zeros(n)
    buf[:m] = x * w
    spec = np.fft.rfft(buf)
    mags = np.abs(spec)
    freqs = np.arange(len(mags)) * sr / n
    return freqs, mags


# ---- drawing helpers -------------------------------------------------------

def new_surface():
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    ctx.set_source_rgb(*BG)
    ctx.paint()
    return surf, ctx


def card(ctx, x, y, w, h, title, meta=""):
    ctx.set_source_rgb(*PANEL)
    ctx.rectangle(x, y, w, h)
    ctx.fill()
    ctx.set_source_rgb(*LINE)
    ctx.set_line_width(1)
    ctx.rectangle(x + 0.5, y + 0.5, w - 1, h - 1)
    ctx.stroke()
    ctx.select_font_face("sans-serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    ctx.set_font_size(15)
    ctx.set_source_rgb(*INK)
    ctx.move_to(x + 16, y + 26)
    ctx.show_text(title)
    if meta:
        ctx.select_font_face("monospace", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
        ctx.set_font_size(11)
        ctx.set_source_rgb(*MUTED)
        ext = ctx.text_extents(meta)
        ctx.move_to(x + w - 16 - ext[2], y + 26)
        ctx.show_text(meta)


def grid(ctx, x, y, w, h, rows):
    ctx.set_source_rgb(*LINE)
    ctx.set_line_width(1)
    for i in range(1, rows):
        yy = y + h * i / rows
        ctx.move_to(x, yy)
        ctx.line_to(x + w, yy)
        ctx.stroke()


def polyline(ctx, pts, color, width):
    ctx.set_source_rgb(*color)
    ctx.set_line_width(width)
    for i, (px, py) in enumerate(pts):
        if i == 0:
            ctx.move_to(px, py)
        else:
            ctx.line_to(px, py)
    ctx.stroke()


def draw_waveform(ctx, x, y, w, h, sig, env, reveal=1.0):
    mid = y + h / 2
    pad = 12
    scale = (h / 2 - pad)  # full-scale reference = 1.0
    n = len(sig)
    cut = max(2, int(n * reveal))
    ctx.set_source_rgb(*LINE)
    ctx.set_line_width(1)
    ctx.move_to(x, mid)
    ctx.line_to(x + w, mid)
    ctx.stroke()
    pts = [(x + i / (n - 1) * w, mid - sig[i] * scale) for i in range(cut)]
    polyline(ctx, pts, INDIGO, 1.0)
    for flip in (1, -1):
        pts = [(x + i / (len(env) - 1) * w, mid - flip * env[i] * scale)
               for i in range(min(cut, len(env)))]
        polyline(ctx, pts, TEAL, 2.0)


def draw_adsr(ctx, x, y, w, h, env, sr, seg, reveal=1.0):
    pad = 16
    grid(ctx, x, y, w, h, 4)
    n = len(env)
    dur = n / sr
    peak = max(env.max(), 1e-9)

    def xat(t):
        return x + (t / dur) * w

    def yat(v):
        return y + h - pad - (v / peak) * (h - 2 * pad)

    bands = [
        (INDIGO, seg["onset"], seg["peak"]),
        (TEAL, seg["peak"], seg["decay_end"]),
        (AMBER, seg["decay_end"], seg["rel_start"]),
        (RED, seg["rel_start"], seg["offset"]),
    ]
    for color, i0, i1 in bands:
        t0, t1 = i0 / sr, i1 / sr
        ctx.set_source_rgba(color[0], color[1], color[2], 0.16)
        ctx.rectangle(xat(t0), y + pad, xat(t1) - xat(t0), h - 2 * pad)
        ctx.fill()
        ctx.set_source_rgba(color[0], color[1], color[2], 0.5)
        ctx.set_line_width(1)
        ctx.move_to(xat(t1), y + pad)
        ctx.line_to(xat(t1), y + h - pad)
        ctx.stroke()
    cut = max(2, int(n * reveal))
    pts = [(x + i / (n - 1) * w, yat(env[i])) for i in range(cut)]
    polyline(ctx, pts, TEAL, 2.0)


def draw_spectrum(ctx, x, y, w, h, freqs, mags, reveal=1.0):
    pad = 16
    grid(ctx, x, y, w, h, 4)
    peak = max(mags[1:].max(), 1e-9)
    bins = len(mags)
    bw = w / bins
    ctx.set_source_rgb(*INDIGO)
    upto = max(2, int(bins * reveal))
    for k in range(1, upto):
        frac = mags[k] / peak
        bh = frac * (h - 2 * pad)
        ctx.rectangle(x + k * bw, y + h - pad - bh, max(1.0, bw - 0.5), bh)
        ctx.fill()
    dom = int(freqs[1 + int(mags[1:].argmax())])
    domx = x + (dom / freqs[-1]) * w
    ctx.set_source_rgb(*AMBER)
    ctx.set_line_width(1)
    ctx.set_dash([4, 3])
    ctx.move_to(domx, y + pad)
    ctx.line_to(domx, y + h - pad)
    ctx.stroke()
    ctx.set_dash([])
    ctx.select_font_face("monospace", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(12)
    ctx.move_to(min(domx + 6, x + w - 56), y + pad + 12)
    ctx.show_text(f"{dom} Hz")


# ---- gif assembly ----------------------------------------------------------

def save_gif(frames, path, fps=20):
    tmp = tempfile.mkdtemp()
    try:
        for i, surf in enumerate(frames):
            surf.write_to_png(os.path.join(tmp, f"f{i:04d}.png"))
        palette = os.path.join(tmp, "pal.png")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(tmp, "f%04d.png"),
             "-vf", "palettegen=stats_mode=full", palette], check=True)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps),
             "-i", os.path.join(tmp, "f%04d.png"), "-i", palette,
             "-lavfi", "paletteuse=dither=bayer:bayer_scale=3", path], check=True)
        print("wrote", os.path.relpath(path))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def build():
    os.makedirs(ASSETS, exist_ok=True)
    sr = 8000
    attack, decay, sustain, hold, release = 0.06, 0.08, 0.55, 0.22, 0.18
    env_shape = adsr_shape(attack, decay, sustain, hold, release, sr)
    dur = len(env_shape) / sr

    # GIF 1: waveform sweeping across waveforms, built up left to right
    frames = []
    waves = [("sawtooth", sawtooth), ("square", square), ("sine", sine)]
    for name, fn in waves:
        base = fn(220, dur, sr, 0.9)
        sig = base[: len(env_shape)] * env_shape
        env = rms_envelope(sig, max(1, int(0.02 * sr)))
        for step in range(16):
            reveal = (step + 1) / 16
            surf, ctx = new_surface()
            card(ctx, 20, 20, W - 40, H - 40,
                 "Waveform and RMS envelope", f"{name} at 220 Hz")
            draw_waveform(ctx, 36, 56, W - 72, H - 92, sig, env, reveal)
            frames.append(surf)
    save_gif(frames, os.path.join(ASSETS, "waveform.gif"))

    # GIF 2: ADSR phases, sustain level swept
    frames = []
    base = sawtooth(220, dur, sr, 0.9)
    for step in range(28):
        s_level = 0.25 + 0.5 * (0.5 - 0.5 * math.cos(2 * math.pi * step / 28))
        env_s = adsr_shape(attack, decay, s_level, hold, release, sr)
        sig = base[: len(env_s)] * env_s
        env = rms_envelope(sig, max(1, int(0.02 * sr)))
        seg = detect_adsr(env, sr)
        surf, ctx = new_surface()
        card(ctx, 20, 20, W - 40, H - 40,
             "RMS envelope and ADSR phases", f"sustain {s_level:.2f}")
        draw_adsr(ctx, 36, 56, W - 72, H - 92, env, sr, seg)
        frames.append(surf)
    save_gif(frames, os.path.join(ASSETS, "adsr.gif"))

    # GIF 3: spectrum, frequency swept, bars growing
    frames = []
    for step in range(28):
        freq = 150 + step * 55
        sig = sawtooth(freq, 0.5, sr, 0.9)
        freqs, mags = magnitude_spectrum(sig, sr, "hann")
        surf, ctx = new_surface()
        card(ctx, 20, 20, W - 40, H - 40,
             "Magnitude spectrum (FFT)", f"fundamental {freq} Hz")
        draw_spectrum(ctx, 36, 56, W - 72, H - 92, freqs, mags)
        frames.append(surf)
    save_gif(frames, os.path.join(ASSETS, "spectrum.gif"))

    # GIF 4: full dashboard, the three views stacked, revealed together
    frames = []
    base = sawtooth(220, dur, sr, 0.9)
    sig = base[: len(env_shape)] * env_shape
    env = rms_envelope(sig, max(1, int(0.02 * sr)))
    seg = detect_adsr(env, sr)
    freqs, mags = magnitude_spectrum(sig, sr, "hann")
    DH = 620
    for step in range(20):
        reveal = (step + 1) / 20
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, DH)
        ctx = cairo.Context(surf)
        ctx.set_source_rgb(*BG)
        ctx.paint()
        card(ctx, 20, 16, W - 40, 180, "Waveform and RMS envelope", "sawtooth 220 Hz")
        draw_waveform(ctx, 36, 48, W - 72, 140, sig, env, reveal)
        card(ctx, 20, 212, W - 40, 180, "RMS envelope and ADSR phases", "20 ms window")
        draw_adsr(ctx, 36, 244, W - 72, 140, env, sr, seg, reveal)
        card(ctx, 20, 408, W - 40, 180, "Magnitude spectrum (FFT)", "hann window")
        draw_spectrum(ctx, 36, 440, W - 72, 140, freqs, mags, reveal)
        frames.append(surf)
    frames += [frames[-1]] * 10
    save_gif(frames, os.path.join(ASSETS, "dashboard.gif"))


if __name__ == "__main__":
    build()
