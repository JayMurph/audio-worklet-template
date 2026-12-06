// Named values for every <select>-driven param. Each one is a pair:
//   const X = { Name: n, ... } as const;   -> the runtime value (X.Name)
//   type  X = 0 | 1 | ...;                 -> the type, for parameters and fields
// Plain objects instead of TS `enum`, because tsconfig has "erasableSyntaxOnly".
// The numbers ARE the AudioParam values, so keep them dense, starting at 0.
// Labels for the GUI live in params.ts as Record<X, string>, so a missing label is a compile error.

// the value: a frozen object of name -> number
export const LfoShape = { Square: 0, SawUp: 1, SawDown: 2, Triangle: 3, Sine: 4, Random: 5 } as const;
// the type: the union of its values, i.e. 0 | 1 | 2| 3 ...
export type LfoShape = (typeof LfoShape)[keyof typeof LfoShape];

// Also the wavetable bank index (see wavetableBank.ts).
export const Waveform = { Square: 0, Saw: 1, Triangle: 2, Sine: 3, Pulse34: 4, Pulse78: 5 } as const;
export type Waveform = (typeof Waveform)[keyof typeof Waveform];

// The sub osc offers the first four waveforms, so its param value is a Waveform directly.
export type SubWaveform = typeof Waveform.Square | typeof Waveform.Saw | typeof Waveform.Triangle | typeof Waveform.Sine;

export const WarpType = { Bend: 0, SineBend: 1 } as const;
export type WarpType = (typeof WarpType)[keyof typeof WarpType];

export const FoldType = { Sine: 0, Triangle: 1 } as const;
export type FoldType = (typeof FoldType)[keyof typeof FoldType];

export const FilterType = { LowPass: 0, BandPass: 1, HighPass: 2 } as const;
export type FilterType = (typeof FilterType)[keyof typeof FilterType];

export const ChorusShape = { Sine: 0, Triangle: 1 } as const;
export type ChorusShape = (typeof ChorusShape)[keyof typeof ChorusShape];

export const GlideMode = { Off: 0, Always: 1, LegatoOnly: 2 } as const;
export type GlideMode = (typeof GlideMode)[keyof typeof GlideMode];

export const NoiseType = { White: 0, Pink: 1, Brown: 2 } as const;
export type NoiseType = (typeof NoiseType)[keyof typeof NoiseType];

// Mod matrix. Values index SynthProcessor's modSourceValues / modDestSums arrays.
// ModDest key names are also used by index.html's data-mod-dest badges.
export const ModSource = { None: 0, AmpEnv: 1, FreeEnv: 2, Lfo1: 3, Velocity: 4, Lfo2: 5, KeyTrack: 6 } as const;
export type ModSource = (typeof ModSource)[keyof typeof ModSource];

export const ModDest = { 
    None: 0, 
    Osc1Warp: 1, 
    Osc2Warp: 2, 
    FoldDrive: 3, 
    FilterCutoff: 4, 
    Osc1Pitch: 5, 
    Osc2Pitch: 6, 
    Lfo1Rate: 7, 
    Lfo1Depth: 8, 
    Lfo2Rate: 9, 
    Lfo2Depth: 10, 
    FilterQ: 11, 
    FilterDrive: 12 
} as const;
export type ModDest = (typeof ModDest)[keyof typeof ModDest];
