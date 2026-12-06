import { ButterworthLowpass8 } from "../filters/butterworthLowpassFilter";
import { HighPassOnePoleFilter, LowPassOnePoleFilter } from "../filters/onePoleFilter";
import { PeakBiquadFilter,   BandpassBiquadFilter } from "../filters/biquadFilter";
import { DynamicBiasDistortion } from "./dynamicBiasDistortion";

const TWO_OVER_PI = 2 / Math.PI;
const PEAK_Q = 0.7071;

// Base negative feedback around the final stage. Carve adds to it and aggro takes away from
// it per band, and aggro is capped at this value, so the loop is negative in every band.
// Keep FEEDBACK_BETA + max carve around 0.3 or below: atan(5z) has a small-signal gain of
// ~3.2 and the loop has a one-sample delay, so too much (even negative) feedback rings at Nyquist.
const FEEDBACK_BETA = 0.15;

// High-gain amp sim: pre-EQ -> two dynamic-bias gain stages -> feedback-shaped final stage -> cab.
export class HighGainAmp {
    private hpf1: HighPassOnePoleFilter; // two one-poles in series = 12 dB/oct
    private hpf2: HighPassOnePoleFilter;
    private lpf: ButterworthLowpass8;
    private midPeak: PeakBiquadFilter;
    private lowPeak: PeakBiquadFilter;

    private tighten: HighPassOnePoleFilter;
    private sag: HighPassOnePoleFilter;
    private miller1: LowPassOnePoleFilter;
    private miller2: LowPassOnePoleFilter;

    private stage1Distortion: DynamicBiasDistortion;
    private stage2Distortion: DynamicBiasDistortion;

    private inputTrim: number = 0.35; // 0.1 - 1
    private outputGain: number = 0.6; // 0 - 1

    private carveAmount: number = 0.1; // 0 - 0.15
    private aggroAmount: number = 0.12; // 0 - FEEDBACK_BETA
    private feedback: number = 0;
    private depthCarve: BandpassBiquadFilter;
    private aggro: BandpassBiquadFilter;

    constructor(sampleRate: number) {
        this.hpf1 = new HighPassOnePoleFilter(150, sampleRate); // 150Hz-250Hz
        this.hpf2 = new HighPassOnePoleFilter(150, sampleRate);
        this.lpf = new ButterworthLowpass8(sampleRate, 5500); // 4.5kHz - 6.5kHz, 12dB or 24dB/oct
        this.midPeak = new PeakBiquadFilter(sampleRate, 850, PEAK_Q, 5); // 750Hz-1.2kHz, +4-8db
        this.lowPeak = new PeakBiquadFilter(sampleRate, 115, PEAK_Q, 3); // 100Hz-130Hz +3-6 dB

        this.tighten = new HighPassOnePoleFilter(60, sampleRate); // 40Hz - 120Hz
        this.sag = new HighPassOnePoleFilter(30, sampleRate); // 15Hz - 40Hz
        this.miller1 = new LowPassOnePoleFilter(8000, sampleRate); // 5kHz - 8kHz
        this.miller2 = new LowPassOnePoleFilter(5000, sampleRate); // 5kHz - 8kHz

        this.depthCarve = new BandpassBiquadFilter(sampleRate, 400); // 400Hz - 600Hz Q ~ 0.7 - 1.2
        this.aggro = new BandpassBiquadFilter(sampleRate, 1750, 2); // 1.2kHz - 2.2kHz Q ~ 1.5 - 3.0

        this.stage1Distortion = new DynamicBiasDistortion(sampleRate);
        this.stage1Distortion.setGain(2); // 1 - 4
        this.stage1Distortion.setK(1.5); // 0 - 3; much higher chokes loud input to near silence

        // Stage 2 is sidechained to the amp input (see process()), so its bias follows the
        // player's dynamics. Slower times than stage 1 keep ripple from low notes out of the bias.
        this.stage2Distortion = new DynamicBiasDistortion(sampleRate, 10, 150);
        this.stage2Distortion.setGain(6);
        this.stage2Distortion.setK(1.8);
    }

    // Setters are cheap to call every block: the filters skip recomputing when nothing changed.
    setInputTrim(trim: number) {
        this.inputTrim = trim;
    }

    setOutputGain(gain: number) {
        this.outputGain = gain;
    }

    setCarveAmount(amount: number) {
        this.carveAmount = amount;
    }

    // Capped at FEEDBACK_BETA so the aggro band can't turn the feedback positive.
    setAggroAmount(amount: number) {
        this.aggroAmount = Math.min(amount, FEEDBACK_BETA);
    }

    setHpfCutoffHz(cutoffHz: number) {
        this.hpf1.setCutoffHz(cutoffHz);
        this.hpf2.setCutoffHz(cutoffHz);
    }

    setLpfCutoffHz(cutoffHz: number) {
        this.lpf.setCutoffHz(cutoffHz);
    }

    setMidPeak(freqHz: number, gainDb: number) {
        this.midPeak.setParams(freqHz, PEAK_Q, gainDb);
    }

    setLowPeak(freqHz: number, gainDb: number) {
        this.lowPeak.setParams(freqHz, PEAK_Q, gainDb);
    }

    setTightenFreqHz(freqHz: number) {
        this.tighten.setCutoffHz(freqHz);
    }

    setSagFreqHz(freqHz: number) {
        this.sag.setCutoffHz(freqHz);
    }

    setMiller1FreqHz(freqHz: number) {
        this.miller1.setCutoffHz(freqHz);
    }

    setMiller2FreqHz(freqHz: number) {
        this.miller2.setCutoffHz(freqHz);
    }

    setDepthCarve(freqHz: number, q: number) {
        this.depthCarve.setCenterFreq(freqHz);
        this.depthCarve.setQ(q);
    }

    setAggro(freqHz: number, q: number) {
        this.aggro.setCenterFreq(freqHz);
        this.aggro.setQ(q);
    }

    setStage1Gain(gain: number) {
        this.stage1Distortion.setGain(gain);
    }

    setStage1K(k: number) {
        this.stage1Distortion.setK(k);
    }

    process(sample:number) : number {
        // remove lows to try to keep things tight
        const detector = this.hpf2.process(this.hpf1.process(sample));
        // trim after the HPF (it's linear, so same audio): the detector keeps the player's
        // level, while the gain stages get a consistent input level
        let z = detector * this.inputTrim;
        z = this.midPeak.process(z); // force midrange to clip first. 'bite'

        // 1
        z = this.stage1Distortion.process(z);
        z = Math.tanh(3.5 * z);
        z = this.miller1.process(z);
        z = this.tighten.process(z);

        // 2 - bias follows the amp input, since z has already been flattened by stage 1
        z = this.stage2Distortion.processWithDetector(z, detector);
        z = this.miller2.process(z);
        z = this.sag.process(z);

        // 3 - negative feedback, shaped per band: carve adds feedback around 400-600 Hz (scoop),
        // aggro removes some around 1.2-2.2 kHz (boost)
        const feedbackAmount =
            (FEEDBACK_BETA * this.feedback)
            + (this.carveAmount * this.depthCarve.process(this.feedback))
            - (this.aggroAmount * this.aggro.process(this.feedback));
        z = TWO_OVER_PI * Math.atan(5 * (z - feedbackAmount));
        this.feedback = z;

        z = this.lpf.process(z); // shave off fizz
        z = this.lowPeak.process(z); // 'cab' resonance bump

        return z * this.outputGain;
    }
}
