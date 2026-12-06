import { LowPassOnePoleFilter } from "../filters/onePoleFilter";
import { RandomNoiseOscillator } from "../oscillators/randomNoiseOscillator";
import type { Wavetable } from "../wavetable/wavetable";
import { getWavetable } from "../wavetable/wavetableBank";
import { LfoShape, Waveform } from "../../shared/enums";
import { Envelope } from "./envelope";

export class LFO {
    private readonly sampleRate:number = 0;

    private tri: Wavetable= getWavetable(Waveform.Triangle)!;
    private sine: Wavetable= getWavetable(Waveform.Sine)!;
    private shape: LfoShape = LfoShape.Sine;
    private noise: RandomNoiseOscillator;
    private randomSample = 0;

    private phase:number = 0;
    private startPhase: number = 0;
    private phaseInc:number = 0;

    private frequencyHz: number = 0;

    private smooth: LowPassOnePoleFilter;

    private fadeInSec: number = 0;
    private fadeInEnv: Envelope;

    private delaySec: number = 0;
    private delaySamplesRemaining: number = 0;

    private isOneShot: boolean = false;
    private isOneShotOver: boolean = false;
    private oneShotEndSample: number = 0;

    // noiseSeed: give each LFO its own, or two LFOs on the Random shape step through identical values.
    constructor(frequencyHz: number, sampleRate: number, phaseOffset:number = 0, noiseSeed?: number) {
        this.sampleRate = sampleRate;
        this.noise = new RandomNoiseOscillator(noiseSeed);

        this.phase += phaseOffset;
        while (this.phase >= 1) {
            this.phase -= 1;
        }

        const slewFreqHz = 1 / (Math.PI * 2 * 0.001); // 1ms to freq for slew
        this.smooth = new LowPassOnePoleFilter(slewFreqHz, sampleRate);
        this.generateNewRandomSample();

        this.fadeInEnv = new Envelope(sampleRate);
        this.fadeInEnv.initialize(1, this.fadeInSec);

        this.setFrequencyHz(frequencyHz);
    }

    // No-op when unchanged, so it's safe to call every sample.
    setFrequencyHz(frequencyHz: number) {
        if (frequencyHz === this.frequencyHz) return;
        this.frequencyHz = frequencyHz;
        this.phaseInc = frequencyHz / this.sampleRate;
    }

    setShape(shape:LfoShape) {
        this.shape = shape;
    }

    restartPhase() {
        this.phase = this.startPhase;
        this.generateNewRandomSample();
    }

    restartOnset() {
        this.fadeInEnv.setCurrentOutput(0);
        this.fadeInEnv.initialize(1, this.fadeInSec);
        this.isOneShotOver = false;
        if (this.isOneShot) {
            this.restartPhase();
        }
        this.delaySamplesRemaining = Math.round(this.delaySec * this.sampleRate);
    }

    setStartPhase(startPhase: number) {
        this.startPhase = startPhase % 1;
    }

    setFadeIn(fadeInSec: number) {
        this.fadeInSec = fadeInSec;
    }

    setDelay(delaySec: number) {
        this.delaySec = delaySec;
    }

    setOneShot(isOneShot: boolean) {
        this.isOneShot = isOneShot;
    }

    advance() {
        if (this.delaySamplesRemaining > 0) {
            this.delaySamplesRemaining--;
            this.smooth.process(0); // so smoothing starts from right value after delay
            return 0;
        }

        if (this.isOneShot && this.isOneShotOver) {
            return this.oneShotEndSample;
        }

        const sample = this.getSample();

        this.phase += this.phaseInc;
        while (this.phase >= 1) {
            if (this.isOneShot) {
                this.isOneShotOver = true;
                this.oneShotEndSample = sample;
            }
            this.generateNewRandomSample();
            this.phase -= 1;
        }

        return sample;
    }

    private getSample() {
        let shapeOut = 0;

        switch(this.shape) {
            case LfoShape.Square:
                shapeOut = this.smooth.process(this.phase < 0.5 ? -1 : 1);
                break;
            case LfoShape.SawUp:
                shapeOut = this.smooth.process(2 * this.phase - 1);
                break;
            case LfoShape.SawDown:
                shapeOut = this.smooth.process(1 - (2 * this.phase));
                break;
            case LfoShape.Triangle:
                shapeOut = this.tri.get(this.phase, this.frequencyHz);
                break;
            case LfoShape.Sine:
                shapeOut = this.sine.get(this.phase, this.frequencyHz);
                break;
            case LfoShape.Random:
                shapeOut = this.smooth.process(this.randomSample);
                break;
            default:
                shapeOut = this.sine.get(this.phase, this.frequencyHz);
        }

        return shapeOut * this.fadeInEnv.advance();
    }

    private generateNewRandomSample() {
        this.randomSample = this.noise.next();
    }
}