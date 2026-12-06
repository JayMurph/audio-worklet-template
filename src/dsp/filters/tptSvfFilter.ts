import { FilterType } from "../../shared/enums";

export class TptSvfFilter {
    private readonly sampleRate:number;
    s1: number = 0;
    s2: number = 0;
    g: number = 0;
    r: number = 0;
    d: number = 0;

    private lp: number = 0;
    private bp: number = 0;
    private hp: number = 0;

    cutoffHz: number = -1;
    q: number = -1;

    constructor(cutoffHz: number, q: number, sampleRate: number) {
        this.sampleRate = sampleRate;
        this.setParams(cutoffHz, q);
    }

    setParams(cutoffHz: number, q: number) {
        if (this.cutoffHz !== cutoffHz || this.q !== q) {
            this.cutoffHz = cutoffHz;
            this.q = q;

            this.g = Math.tan(Math.PI * cutoffHz / this.sampleRate);
            this.r = 1.0 / (2.0 * q);
            this.d = 1.0 / (1.0 + (2.0 * this.r * this.g) + (this.g * this.g));
        }
    }

    processType(sample: number, filterType: FilterType) {
        this.process(sample);
        switch(filterType) {
            case FilterType.LowPass:
                return this.lp;
            case FilterType.BandPass:
                return this.bp;
            case FilterType.HighPass:
                return this.hp;
            default:
                return this.lp;
        }
    }

    private process(sample: number) {
        this.hp = (sample - (((2.0 * this.r) + this.g) * this.s1) - this.s2) * this.d;

        const v1 = this.g * this.hp;
        this.bp = v1 + this.s1;
        const v2 = this.g * this.bp;
        this.lp = v2 + this.s2;

        this.s1 = this.bp + v1;
        this.s2 = this.lp + v2;
    }
}