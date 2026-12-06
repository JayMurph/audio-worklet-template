import { HiShelfOnePoleFilter } from "../filters/hiShelfOnePoleFilter";
import { RandomNoiseOscillator } from "./randomNoiseOscillator";

const FILTERS = 10;
const MAKEUP_GAIN_FACTOR = 8;

export class PinkNoiseOscillator {
    private core: RandomNoiseOscillator = new RandomNoiseOscillator();
    private hs: HiShelfOnePoleFilter[] = new Array<HiShelfOnePoleFilter>(FILTERS)

    constructor(sampleRate: number) {
        let filterFreqHz = 30;
        for (let i = 0; i < FILTERS; i++) {
            this.hs[i] = new HiShelfOnePoleFilter(sampleRate, filterFreqHz, -3);
            filterFreqHz *= 2;
        }
    }

    next() : number {
        let noise = this.core.next();
        for (let i = 0; i < FILTERS; i++) {
            noise = this.hs[i].process(noise);
        }
        return noise * MAKEUP_GAIN_FACTOR;
    }
}