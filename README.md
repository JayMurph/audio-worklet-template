# AudioWorklet Template

## Description

Template for a Web Audio Worklet with a bunch of built-in stuff.

## What's Included

**Plumbing** (reusable for any worklet experiment)

- Vite + TypeScript, with separate type-checking for page code (DOM) and worklet code (`AudioWorkletGlobalScope`)
- `shared/params.ts`: one `ParamSpec` per AudioParam (range, default, a/k-rate, slider curve, DOM id) that drives both the worklet and the UI
- Auto-wired UI: sliders, selects and checkboxes are configured and bound from their spec (double-click a slider to reset it)
- `ParamReader`: allocation-free, typed param access on the audio thread
- Typed page → worklet messages over `port`
- Note input from the computer keyboard (A–K) and Web MIDI

**Example synth** (`dsp/SynthProcessor.ts`, mono, 4x oversampled)

- Oscillators: 2 wavetable oscillators (with phase warp, octave/tuning, hard sync), sub oscillator, white/pink/brown noise
- Wavefolder, multimode filter (LP/BP/HP state-variable, with drive and key tracking)
- Amp ADSR, a free ADSR, 2 LFOs, velocity, glide (legato or always) with a note stack
- 8-slot mod matrix (envelopes, LFOs, velocity, key track → pitch, warp, fold, filter, LFO rate/depth)
- Effects: amp sim, dynamic bias distortion, stereo chorus, compressor, soft-clip output

**DSP library** (`dsp/`): standalone classes for the above, plus biquads (LP/HP/BP/peak/shelf), one-pole and 8th-order Butterworth filters, a delay line and an envelope follower.

## Running It

`npm run dev`

## Unit Conventions

Variables carrying a physical unit end in a suffix (`SCREAMING_CASE` constants use `_HZ`, `_SEC`, ...):

| Suffix | Meaning |
| --- | --- |
| `Hz` | frequency |
| `Sec` / `Ms` | time in seconds / milliseconds |
| `Samples` | time in samples (frames) |
| `Db` | decibels |
| `Oct` | octaves |
| `Semitones` / `Cents` | pitch offset |
| `Norm` | raw 0..1 knob position that is later mapped to a physical unit (e.g. `lfoRateNorm` -> Hz) |
| `PerSample` | increment applied once per sample |

Unsuffixed by convention:

- `phase` is always in cycles, `[0, 1)`.
- `phaseInc` is cycles per base-rate sample (`frequencyHz / sampleRate`); per-oversampled-step increments say `sub` (e.g. `subInc`).
- Gains, Q, ratios, warp/fold amounts and mod amounts are unitless.
- AudioParam names in `params.ts` are unsuffixed public identifiers; locals that read them carry the suffix.