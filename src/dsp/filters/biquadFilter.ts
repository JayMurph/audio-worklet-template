// Biquad, Transposed Direct Form II
abstract class BiquadFilter {
    private z1: number = 0.0;
    private z2: number = 0.0;

    protected readonly sampleRate: number;

    protected b0: number = 0;
    protected b1: number = 0;
    protected b2: number = 0;
    protected a1: number = 0;
    protected a2: number = 0;

    protected q: number;
    protected cutoffHz: number;

    constructor(sampleRate: number, cutoffHz: number, q: number) {
        this.sampleRate = sampleRate;
        this.q = q;
        this.cutoffHz = cutoffHz;
    }

    setCutoffHz(cutoffHz: number) {
        if (this.cutoffHz !== cutoffHz) {
            this.cutoffHz = cutoffHz;
            this.updateParams();
        }
    }

    setQ(q: number) {
        if (this.q !== q) {
            this.q = q;
            this.updateParams();
        }
    }

    protected abstract updateParams(): void;

    process(sample: number): number {
        const y = this.b0 * sample + this.z1;
        this.z1 = this.b1 * sample - this.a1 * y + this.z2;
        this.z2 = this.b2 * sample - this.a2 * y;
        return y;
    }
}

export class HighpassBiquadFilter extends BiquadFilter {
    constructor(sampleRate: number, cutoffHz: number, q:number) {
        super(sampleRate, cutoffHz, q);
        this.updateParams();
    }

    protected override updateParams() {
        const q = this.q;
        const w0 = 2.0 * Math.PI * this.cutoffHz / this.sampleRate;
        const cosW0 = Math.cos(w0);
        const alpha = Math.sin(w0) / (2.0 * q);
        const a0 = 1.0 + alpha;

        // normalise everything by a0
        this.b0 = ((1.0 + cosW0) / 2) / a0;
        this.b1 = -(1.0 + cosW0) / a0;
        this.b2 = this.b0;
        this.a1 = (-2.0 * cosW0) / a0;
        this.a2 = (1.0 - alpha) / a0;
    }
}

export class LowpassBiquadFilter extends BiquadFilter {
    constructor(sampleRate: number, cutoffHz: number, q:number) {
        super(sampleRate, cutoffHz, q);
        this.updateParams();
    }

    protected override updateParams() {
        const q = this.q;
        const w0 = 2.0 * Math.PI * this.cutoffHz / this.sampleRate;
        const cosW0 = Math.cos(w0);
        const alpha = Math.sin(w0) / (2.0 * q);
        const a0 = 1.0 + alpha;

        // normalise everything by a0
        this.b0 = ((1.0 - cosW0) * 0.5) / a0;
        this.b1 = (1.0 - cosW0) / a0;
        this.b2 = this.b0;
        this.a1 = (-2.0 * cosW0) / a0;
        this.a2 = (1.0 - alpha) / a0;
    }
}

export class PeakBiquadFilter extends BiquadFilter{
    private gainDb: number;

    constructor(sampleRate: number, freqHz: number, q: number, gainDb: number) {
        super(sampleRate, freqHz, q);
        this.gainDb = gainDb;
        this.updateParams();
    }

    setParams(cutoffHz:number, q: number, gainDb: number) {
        if (this.cutoffHz !== cutoffHz || this.q !== q || this.gainDb !== gainDb) {
            this.gainDb = gainDb;
            this.cutoffHz = cutoffHz;
            this.q = q;
            this.updateParams();
        }
    }

    setGain(gainDb: number) {
        if (this.gainDb !== gainDb) {
            this.gainDb = gainDb;
            this.updateParams();
        }
    }

    protected override updateParams() {
        const A = Math.pow(10, this.gainDb / 40); // sqrt of the linear peak gain
        const w0 = 2.0 * Math.PI * this.cutoffHz / this.sampleRate;
        const cosW0 = Math.cos(w0);
        const alpha = Math.sin(w0) / (2.0 * this.q);
        const a0 = 1.0 + alpha / A;

        // normalise everything by a0
        this.b0 = (1.0 + alpha * A) / a0;
        this.b1 = (-2.0 * cosW0) / a0;
        this.b2 = (1.0 - alpha * A) / a0;
        this.a1 = (-2.0 * cosW0) / a0;
        this.a2 = (1.0 - alpha / A) / a0;
    }
}

export class HiShelfBiquadFilter extends BiquadFilter {
    private gainDb: number;

    constructor(sampleRate: number, freqHz: number = 15000.0, gainDb: number = -20.0) {
        super(sampleRate, freqHz, Math.SQRT1_2);
        this.gainDb = gainDb;
        this.updateParams();
    }

    setGain(gainDb: number) {
        if (this.gainDb !== gainDb) {
            this.gainDb = gainDb;
            this.updateParams();
        }
    }

    protected override updateParams() {
        const k = Math.tan(Math.PI * this.cutoffHz / this.sampleRate);
        const k2 = k * k;
        const q1 = 1 / this.q;
        const v0 = Math.pow(10.0, this.gainDb / 20.0);
        const div = 1.0 + (q1 * Math.sqrt(v0) * k) + (v0 * k2);

        this.b0 = (v0 * (1.0 + (q1 * k) + k2)) / div;
        this.b1 = (2.0 * v0 * (k2 - 1.0)) / div;
        this.b2 = (v0 * (1.0 - (q1 * k) + k2)) / div;

        this.a1 = (2.0 * (v0 * k2 - 1.0)) / div;
        this.a2 = (1.0 - (q1 * Math.sqrt(v0) * k) + (v0 * k2)) / div;
    }
}

export class BandpassBiquadFilter extends BiquadFilter {
    constructor(sampleRate: number, centerFreqHz: number, q: number = 0.7071) {
        super(sampleRate, centerFreqHz, q);
        this.updateParams();
    }

    setCenterFreq(centerFreqHz: number) {
        this.setCutoffHz(centerFreqHz);
    }

    protected override updateParams() {
        const w = (2 * Math.PI * this.cutoffHz) / this.sampleRate;
        this.a2 = Math.tan((Math.PI / 4) - (w / (2 * this.q)));
        this.a1 = -(1 + this.a2) * Math.cos(w);
        this.b0 = 0.5 * (1 - this.a2);
        this.b1 = 0;
        this.b2 = -this.b0;
    }
}