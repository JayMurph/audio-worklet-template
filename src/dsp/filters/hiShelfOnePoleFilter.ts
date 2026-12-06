export class HiShelfOnePoleFilter {
    private b0: number;
    private b1: number;
    private a1: number;

    private x: number = 0;
    private y: number = 0;

    constructor(sampleRate: number, cutoffFreqHz: number, gainDb: number) {
        const k = Math.tan(Math.PI * cutoffFreqHz / sampleRate);
        const alpha = k + 1;
        const g = Math.pow(10, gainDb/20);
        this.b0 = (g + k) / alpha;
        this.b1 = (k - g) / alpha;
        this.a1 = (k - 1) / alpha;
    }

    process(sample: number) {
        this.y = 
            (this.b0 * sample)
            + (this.b1 * this.x)
            - (this.a1 * this.y);
        this.x = sample;
        return this.y;
    }
}