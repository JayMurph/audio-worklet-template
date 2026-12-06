import { clamp } from "../../shared/utility";
import type { Generator } from "./generator";
import { TABLE_COUNT, WAVETABLE_LEN, WAVETABLE_MASK, BREAKPOINT_FREQS_HZ } from './constants.ts';

export class Wavetable {
    private tables = Array.from(
        { length: TABLE_COUNT },
        () => new Float32Array(WAVETABLE_LEN)
    )

    constructor(generator: Generator) {
        const nyquistHz = sampleRate / 2;
        for (let tIdx = 0; tIdx < TABLE_COUNT; tIdx++) {
            const maxHarmonic = Math.min(nyquistHz / BREAKPOINT_FREQS_HZ[tIdx + 1], WAVETABLE_LEN / 2 - 1);

            for (let idx = 0; idx < WAVETABLE_LEN; idx++) {
                this.tables[tIdx][idx] = generator(idx, maxHarmonic);
            }
        }
    }

    private getTableIdx(frequencyHz: number) {
        for (let i = TABLE_COUNT - 1; i >= 0; i--) {
            if (frequencyHz >= BREAKPOINT_FREQS_HZ[i]) {
                return i;
            }
        }
        return 0;
    }

    private interpolateLinear(a: number, b:number, frac:number) {
        return a + (frac * (b - a));
    }

    get(phase: number, frequencyHz: number) {
        const tablePhase = phase * WAVETABLE_LEN
        const tableIdx = this.getTableIdx(frequencyHz)

        // mask idx0 too, so phase == 1.0 (e.g. from float rounding) wraps instead of reading past the end
        const floored = Math.floor(tablePhase);
        const frac = tablePhase - floored;
        const idx0 = floored & WAVETABLE_MASK;
        const idx1 = (idx0 + 1) & WAVETABLE_MASK;

        const sample0 = this.tables[tableIdx][idx0];
        const sample1 = this.tables[tableIdx][idx1];
        const t0sample = this.interpolateLinear(sample0, sample1, frac);

        if (tableIdx < TABLE_COUNT - 1) {
            const t1sample0 = this.tables[tableIdx + 1][idx0];
            const t1sample1 = this.tables[tableIdx + 1][idx1];
            const t1Sample = this.interpolateLinear(t1sample0, t1sample1, frac);
            const breakpointFrac = clamp(Math.log2(frequencyHz / BREAKPOINT_FREQS_HZ[tableIdx]), 0, 1);
            return this.interpolateLinear(t0sample, t1Sample, breakpointFrac);
        }

        return t0sample;
    }
}