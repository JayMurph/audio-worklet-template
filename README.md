# AudioWorklet Template

## Description

Template for a Web Audio Worklet with a bunch of built-in stuff.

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