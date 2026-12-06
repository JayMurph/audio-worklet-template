import { DelayLine } from "./delayLine";
import { TptSvfFilter } from "../filters/tptSvfFilter";
import { LFO } from "../modulation/lfo";
import { ChorusShape, FilterType, LfoShape } from "../../shared/enums";

const BASE_DELAY_SEC = 0.01;
const WET_HPF_HZ = 180;   // keep lows out of the wet path so the bass doesn't wobble
const WET_HPF_Q = 0.707;
const WET_LEVEL = 0.5;    // wet is added on top of the full dry signal, not crossfaded

// The chorus offers a subset of LFO shapes; this maps its shape to the LFO's.
const SHAPE_TO_LFO: Record<ChorusShape, LfoShape> = {
    [ChorusShape.Sine]: LfoShape.Sine,
    [ChorusShape.Triangle]: LfoShape.Triangle,
};

// Stereo chorus: mono in, two delay taps swept by LFOs 180 degrees apart.
export class Chorus {
    private delayLine: DelayLine;
    private wetFilter: TptSvfFilter;
    private lfoR: LFO; // phase 0
    private lfoL: LFO; // phase 0.5

    private enabled = false;
    private widthSec = 0.002;
    private mix = 1;

    // Result of the last process() call. Fields, not a returned {l, r}, so nothing is allocated per sample.
    outL = 0;
    outR = 0;

    constructor(sampleRate: number, rateHz: number) {
        this.delayLine = new DelayLine(sampleRate);
        this.wetFilter = new TptSvfFilter(WET_HPF_HZ, WET_HPF_Q, sampleRate);
        this.lfoR = new LFO(rateHz, sampleRate);
        this.lfoL = new LFO(rateHz, sampleRate, 0.5);
    }

    setEnabled(enabled: boolean) {
        this.enabled = enabled;
    }

    setRateHz(rateHz: number) {
        this.lfoR.setFrequencyHz(rateHz);
        this.lfoL.setFrequencyHz(rateHz);
    }

    setShape(shape: ChorusShape) {
        const lfoShape = SHAPE_TO_LFO[shape];
        this.lfoR.setShape(lfoShape);
        this.lfoL.setShape(lfoShape);
    }

    // Peak delay-time swing either side of the base delay.
    setWidthMs(widthMs: number) {
        this.widthSec = widthMs * 0.001;
    }

    setMix(mix: number) {
        this.mix = mix;
    }

    process(sample: number) {
        // Always feed the delay line, even when off, so enabling it doesn't play a stale buffer.
        this.delayLine.write(this.wetFilter.processType(sample, FilterType.HighPass));

        this.outL = sample;
        this.outR = sample;

        // LFOs only advance while enabled, so re-enabling resumes the sweep where it stopped.
        if (!this.enabled) return;

        const wetR = this.delayLine.read(BASE_DELAY_SEC + (this.lfoR.advance() * this.widthSec));
        const wetL = this.delayLine.read(BASE_DELAY_SEC + (this.lfoL.advance() * this.widthSec));

        this.outR += (wetR * this.mix * WET_LEVEL);
        this.outL += (wetL * this.mix * WET_LEVEL);
    }
}
