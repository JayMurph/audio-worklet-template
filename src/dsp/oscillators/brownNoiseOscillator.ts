import { HighPassOnePoleFilter, LowPassOnePoleFilter } from "../filters/onePoleFilter";
import { RandomNoiseOscillator } from "./randomNoiseOscillator";

const MAKEUP_GAIN_FACTOR = 40;

export class BrownNoiseOscillator {
    private core: RandomNoiseOscillator = new RandomNoiseOscillator();
    private lp: LowPassOnePoleFilter;
    private hp: HighPassOnePoleFilter;

    constructor(sampleRate: number) {
        this.lp = new LowPassOnePoleFilter(20, sampleRate);
        this.hp = new HighPassOnePoleFilter(20, sampleRate);
    }

    next() : number {
        let noise = this.core.next();
        noise = this.lp.process(noise);
        noise = this.hp.process(noise);
        return noise * MAKEUP_GAIN_FACTOR;
    }
}