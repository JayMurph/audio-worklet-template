import { WAVETABLE_LEN, WAVETABLE_MASK } from "./constants";

const QUARTER_CYCLE = WAVETABLE_LEN / 4;

// One cycle of sine. Harmonic h at index idx is the base sine at (h * idx) mod N,
// so this single table serves every harmonic exactly, with no interpolation.
const SINE_TABLE = Float32Array.from(
    { length: WAVETABLE_LEN },
    (_, idx) => Math.sin(2 * Math.PI * idx / WAVETABLE_LEN)
);

// sin(2π · harmonic · idx / WAVETABLE_LEN), idx an integer table index
export function lookupSin(harmonic: number, idx: number) {
    return SINE_TABLE[(harmonic * idx) & WAVETABLE_MASK];
}

// cos(2π · harmonic · idx / WAVETABLE_LEN): sine shifted a quarter cycle of *this* harmonic
export function lookupCos(harmonic: number, idx: number) {
    return SINE_TABLE[(harmonic * idx + QUARTER_CYCLE) & WAVETABLE_MASK];
}
