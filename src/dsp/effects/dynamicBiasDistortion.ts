import { EnvelopeFollower } from "./compression/envelopeFollower";
import { HighPassOnePoleFilter } from "../filters/onePoleFilter";

export class DynamicBiasDistortion {
    private filter: HighPassOnePoleFilter;
    private follower: EnvelopeFollower;

    private gain: number = 0;
    private k: number = 0.75;

    constructor(sampleRate: number, attackMs: number = 5, releaseMs: number = 100) {
        this.filter = new HighPassOnePoleFilter(20, sampleRate);
        this.follower = new EnvelopeFollower(sampleRate, attackMs, releaseMs);
    }

    setGain(gain: number) {
        this.gain = gain;
    }

    getGain() {
        return this.gain;
    }

    setK(k: number) {
        this.k = k;
    }

    // Self-detecting: the bias follows the level of the signal being distorted.
    process(sample: number) : number {
        return this.processWithDetector(sample, sample);
    }

    // Sidechained: the bias follows `detector`'s level instead (e.g. a signal from before
    // earlier gain stages flattened the dynamics), while `sample` is what gets distorted.
    processWithDetector(sample: number, detector: number) : number {
        const env = this.follower.process(Math.abs(detector));
        const output = Math.tanh((this.gain * sample) + (this.k * env)) - Math.tanh(this.k * env);
        return this.filter.process(output);
    }
};