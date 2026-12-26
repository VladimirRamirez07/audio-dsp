# Roadmap

Built in small, verifiable phases. Each phase ends with passing tests and a
commit; feature phases are developed on their own branch and merged through a
pull request. The DSP core has no browser dependency and is fully unit-tested,
driven by a seedable RNG so generated audio is reproducible.

- [x] Phase 0 - Foundation: TypeScript, Vite, Vitest, CI, a seedable RNG and the
      core signal types.
- [ ] Phase 1 - Signal generators: sine, square, sawtooth, triangle and white
      noise into a mono signal at a sample rate.
- [ ] Phase 2 - Energy and power: accumulated energy (integral of x^2) and average
      power, the calculus link.
- [ ] Phase 3 - RMS in sliding windows: the level of the signal over time.
- [ ] Phase 4 - Envelope follower and ADSR segmentation (attack, decay, sustain,
      release).
- [ ] Phase 5 - FFT from scratch (Cooley-Tukey) and the magnitude spectrum.
- [ ] Phase 6 - Interactive view: waveform, RMS envelope, ADSR markers and the
      spectrum.
- [ ] Phase 7 - Polish: README gallery, GIFs and documentation.
