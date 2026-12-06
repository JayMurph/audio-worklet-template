export class Envelope {
    sampleRate: number = 0;

    samplesRemaining: number = 0;
    incPerSample: number = 0;

    target: number = 0;
    durationSec: number = 0;

    constructor(sampleRate: number) {
        this.sampleRate = sampleRate;
    }

    setCurrentOutput(currentOutput: number) {
        this.initializeInner(this.target, this.durationSec, currentOutput);
    }

    getCurrentOutput() {
        if (this.samplesRemaining <= 0) return this.target;
        return this.target - (this.incPerSample * this.samplesRemaining)
    }

    getSamplesRemaining() {
        return this.samplesRemaining;
    }

    getTarget() {
        return this.target;
    }

    getDurationSec() {
        return this.durationSec;
    }

    // durationSec is the time for a full-scale (0..1) move; a smaller move takes
    // proportionally fewer samples, so this is effectively a fixed slew rate.
    initialize(target:number, durationSec: number) {
        this.initializeInner(target, durationSec, this.getCurrentOutput());
    }

    advance() {
        if (this.samplesRemaining <= 0) return this.target;

        this.samplesRemaining--;
        return this.getCurrentOutput();
    }

    private initializeInner(target:number, durationSec:number, currentOutput:number) {
        this.target = target;
        this.durationSec = durationSec;

        const durationSamples = durationSec * this.sampleRate;
        const diff = this.target - currentOutput;

        this.samplesRemaining = diff != 0 
            ? Math.max(1, Math.round(durationSamples * Math.abs(diff)))
            : 0;

        this.incPerSample = this.samplesRemaining > 0
            ? diff / this.samplesRemaining 
            : 0;
    }
}