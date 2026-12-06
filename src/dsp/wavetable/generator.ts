// idx: integer table index in [0, WAVETABLE_LEN)
export type Generator = (idx: number, maxHarmonic: number) => number;