import { Wavetable } from "./wavetable";
import { SquareWavetable } from "./squareWavetable";
import { SawWavetable } from "./sawWavetable";
import { TriangleWavetable } from "./triangleWavetable";
import { SineWavetable } from "./sineWavetable";
import { Pulse1Wavetable } from "./pulse1Wavetable";
import { Pulse2Wavetable } from "./pulse2Wavetable";
import { Waveform } from "../../shared/enums";

// Read-only tables, built once per worklet and shared by every oscillator.
// Keyed by Waveform (== osc1Waveform / osc2Waveform / subWaveform param value);
// Record<Waveform, ...> makes a missing table a compile error.
let WAVETABLES: Record<Waveform, Wavetable> | null = null;

// Returns undefined at runtime for an out-of-range value (e.g. a bad cast from a param).
export function getWavetable(waveform: Waveform) : Wavetable | undefined {
    if (WAVETABLES == null) {
        WAVETABLES = {
            [Waveform.Square]: new SquareWavetable(),
            [Waveform.Saw]: new SawWavetable(),
            [Waveform.Triangle]: new TriangleWavetable(),
            [Waveform.Sine]: new SineWavetable(),
            [Waveform.Pulse34]: new Pulse1Wavetable(),
            [Waveform.Pulse78]: new Pulse2Wavetable(),
        };
    }
    return WAVETABLES[waveform];
}
