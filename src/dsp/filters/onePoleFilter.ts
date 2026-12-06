abstract class OnePoleFilter {
    protected readonly sampleRate: number;

    protected a1: number = 0;
    protected b0: number = 0;
    protected b1: number = 0;

    protected cutoffHz: number = 0;

    private y: number = 0;
    private lastSample: number = 0;

    constructor(cutoffHz: number, sampleRate:number) {
        this.sampleRate = sampleRate;
        this.cutoffHz = cutoffHz;
        this.updateParams();
    }

    process(sample: number) {
        this.y = (this.b0 * sample) + (this.b1 * this.lastSample) - (this.a1 * this.y);
        this.lastSample = sample;
        return this.y;
    }

    setCutoffHz(cutoffHz: number) {
        if (this.cutoffHz !== cutoffHz) {
            this.cutoffHz = cutoffHz;
            this.updateParams();
        }
    }

    protected abstract updateParams(): void;
}

export class HighPassOnePoleFilter extends OnePoleFilter {
    protected override updateParams() {
        const k = Math.tan(Math.PI * this.cutoffHz / this.sampleRate);
        this.b0 = 1 / (1 + k);
        this.b1 = -this.b0;
        this.a1 = (k - 1) / (k + 1);
    }
}

export class LowPassOnePoleFilter extends OnePoleFilter {
    protected override updateParams() {
        const k = Math.tan(Math.PI * this.cutoffHz / this.sampleRate);
        const alpha = 1 + k;
        this.b0 = k / alpha;
        this.b1 = this.b0;
        this.a1 = (k - 1) / (alpha);
    }
}