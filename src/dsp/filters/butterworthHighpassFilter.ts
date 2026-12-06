import { HighpassBiquadFilter } from "./biquadFilter";

// Q of each 2nd-order section of an 8th-order Butterworth: 1 / (2 cos(pi (2k-1) / 16)).
// Low-Q stages first, so the resonant stage sees an already-attenuated signal.
const BUTTERWORTH_8_Q = [0.5098, 0.6013, 0.9000, 2.5629];

// 8th-order (48 dB/oct) Butterworth highpass: 4 biquads in series.
export class ButterworthHighpass8 {
    stages: HighpassBiquadFilter[];
    private cutoffHz: number;

    constructor(sampleRate: number, cutoffHz: number) {
        this.cutoffHz = cutoffHz;
        this.stages = BUTTERWORTH_8_Q.map((q) => new HighpassBiquadFilter(sampleRate, cutoffHz, q));
    }

    // No-op when unchanged (skips the trig), so it's safe to call every block.
    setCutoffHz(cutoffHz: number) {
        if (cutoffHz === this.cutoffHz) return;
        this.cutoffHz = cutoffHz;
        for (let i = 0; i < this.stages.length; i++) {
            this.stages[i].setCutoffHz(cutoffHz);
        }
    }

    process(x: number): number {
        let y = x;
        for (let i = 0; i < this.stages.length; i++) {
            y = this.stages[i].process(y);
        }
        return y;
    }
}

