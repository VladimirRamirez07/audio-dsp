# audio-dsp

An audio DSP envelope analyzer built from scratch in TypeScript: accumulated
energy, RMS over sliding windows, ADSR envelope segmentation and a from-scratch
FFT, with an interactive view. No numerical or audio libraries.

Part of a set of applied calculus tools alongside a numerical integration engine
and a telemetry/throughput analyzer.

## Status

Phase 0 (foundation) is in place: the TypeScript + Vite + Vitest toolchain, a
seedable RNG for reproducible generated audio, and the core signal types. See
`docs/ROADMAP.md` for the plan.

## Getting started

Requires Node.js 20 or newer.

    npm install
    npm run dev        # start the demo at http://localhost:5173

Development tasks:

    npm test           # run the test suite
    npm run typecheck
    npm run build

## License

MIT. See `LICENSE`.
