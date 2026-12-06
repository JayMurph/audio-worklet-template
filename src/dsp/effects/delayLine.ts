const BUFFER_LEN = 2048;
const BUFFER_MASK = BUFFER_LEN - 1;

export class DelayLine {
    sampleRate: number = 0;
    writeIdx: number = 0;
    buffer: Float32Array = new Float32Array(BUFFER_LEN);

    constructor(sampleRate: number) {
        this.sampleRate = sampleRate
    }

    write(sample: number) {
        this.buffer[this.writeIdx] = sample;
        this.writeIdx = (this.writeIdx + 1) & BUFFER_MASK;
    }

    read(delaySec: number) {
        const delaySamples = (delaySec * this.sampleRate);
        let readPos = (this.writeIdx - 1) - delaySamples;
        if (readPos < 0) readPos += BUFFER_LEN;

        const readIdx0 = Math.floor(readPos);
        const frac = readPos - readIdx0;
        const readIdx1 = (readIdx0 + 1) & BUFFER_MASK;

        const sample0 = this.buffer[readIdx0];
        const sample1 = this.buffer[readIdx1];

        return sample0 + (frac * (sample1 - sample0));
    }
}