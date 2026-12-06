import { TptSvfFilter } from "./filters/tptSvfFilter";
import { Chorus } from "./effects/chorus";
import { LFO } from "./modulation/lfo";
import { remap, clamp } from "../shared/utility";
import { ShapedOscillator } from "./oscillators/shapedOscillator";
import { WavetableOscillator } from "./oscillators/wavetableOscillator";
import { WavetableSubOscillator } from "./oscillators/wavetableSubOscillator";
import { Warp, WARP_RANGES } from "./shaping/warp";
import { Fold } from "./shaping/wavefold";
import { AdsrEnvelope } from "./modulation/adsrEnvelope";
import { Compressor } from "./effects/compression/compressor";
import { PARAMS, WARP_AMOUNT, ALL_PARAM_SPECS, MOD_SLOTS, MOD_SLOT_COUNT, MOD_SOURCE_OPTIONS, MOD_DEST_OPTIONS, LFO1_PARAMS, LFO2_PARAMS, type ParamSpec, type LfoParamSet } from "../shared/params";
import { LfoShape, Waveform, type SubWaveform, WarpType, FoldType, FilterType, ChorusShape, GlideMode, NoiseType, ModSource, ModDest } from "../shared/enums";
import { NoteStack } from "./synth/noteStack";
import { ParamReader, valueAt } from "./paramReader";
import type { SynthMessage } from "../shared/messages";
import { DynamicBiasDistortion } from "./effects/dynamicBiasDistortion";
import { ButterworthLowpass8 } from "./filters/butterworthLowpassFilter";
import { Envelope } from "./modulation/envelope";
import { HighGainAmp } from "./effects/highGainAmp";
import { RandomNoiseOscillator } from "./oscillators/randomNoiseOscillator";
import { PinkNoiseOscillator } from "./oscillators/pinkNoiseOscillator";
import { BrownNoiseOscillator } from "./oscillators/brownNoiseOscillator";
import { HighPassOnePoleFilter } from "./filters/onePoleFilter";

// Filter cutoff modulation range at mod amount +-1 (octaves).
const FILTER_MOD_RANGE_OCT = 4;
const FILTER_Q_MOD_RANGE_OCT = 5;
const FILTER_DRIVE_MOD_RANGE_OCT = 6;
const LFO_RATE_MOD_RANGE_OCT = 2.5;
const NO_NOTE = -1;

// Key track mod source: 0 at the centre note, +-1 this many semitones away (C4 +- 5 octaves).
const KEY_TRACK_CENTER_NOTE = 60;
const KEY_TRACK_SPAN_SEMITONES = 60;

// LFO 1 keeps RandomNoiseOscillator's default seed (unchanged sound); LFO 2 needs its own.
const LFO2_NOISE_SEED = 0x2545F491;

// One LFO plus everything that ties it into the synth: its controls, its mod-matrix
// source, its two mod-matrix destinations, and its retrigger flag.
interface LfoUnit {
    lfo: LFO;
    params: LfoParamSet;
    source: ModSource;
    rateDest: ModDest;
    depthDest: ModDest;
    retrigger: boolean;
}

const OVERSAMPLE = 4;

const SOFT_CLIP_THRESHOLD = 0.8;

const FILTER_DRIVE_BIAS = 0.05;

class SynthProcessor extends AudioWorkletProcessor {
    private readonly overSampleRate: number;

    private antiAliasFilter: ButterworthLowpass8;
    private filter: TptSvfFilter;
    private filterDcFilter: HighPassOnePoleFilter;
    private chorus: Chorus;
    private lfoUnits: LfoUnit[];
    private osc1Warp: Warp;
    private osc2Warp: Warp;
    private fold: Fold;
    private osc1: ShapedOscillator;
    private osc2: ShapedOscillator;
    private subOsc: WavetableSubOscillator;
    private noiseOsc: RandomNoiseOscillator = new RandomNoiseOscillator();
    private pinkNoiseOsc: PinkNoiseOscillator;
    private brownNoiseOsc: BrownNoiseOscillator;
    private comp: Compressor;
    private dynamicBias: DynamicBiasDistortion;
    private highGainAmp: HighGainAmp;

    private params = new ParamReader();
    private noteStack: NoteStack = new NoteStack();
    private velocityEnvelope: Envelope;

    private ampAdsr: AdsrEnvelope;
    private freeAdsr: AdsrEnvelope;

    // Mod matrix state, preallocated so the audio thread never allocates.
    private modSourceValues = new Float64Array(MOD_SOURCE_OPTIONS.length);  // current value per source
    private modDestSums = new Float64Array(MOD_DEST_OPTIONS.length);        // summed modulation per destination
    private activeSlotSource = new Int32Array(MOD_SLOT_COUNT);
    private activeSlotDest = new Int32Array(MOD_SLOT_COUNT);
    private activeSlotAmount: Float32Array[] = new Array(MOD_SLOT_COUNT);
    private activeSlotCount = 0;

    private retrigger: boolean = true;
    private osc1Retrigger: boolean = true;
    private osc2Retrigger: boolean = true;
    private activeNoteKey: number = NO_NOTE;
    private pendingNoteKey: number = NO_NOTE;
    private pendingLegato: boolean = false;
    private pendingVelocityNorm: number = 0;

    private moddedFilterDrive:number = 0;
    private filterDriveCompensation: number = 0;
    private filterDriveCorrection: number = 0;

    constructor() {
        super();

        this.overSampleRate = sampleRate * OVERSAMPLE;
        this.antiAliasFilter = new ButterworthLowpass8(this.overSampleRate, Math.min(18000.0, sampleRate * 0.4));

        this.osc1Warp = new Warp();
        this.osc2Warp = new Warp();
        this.fold = new Fold();
        this.osc1 = new ShapedOscillator(new WavetableOscillator(this.overSampleRate), this.osc1Warp, this.fold);
        this.osc2 = new ShapedOscillator(new WavetableOscillator(this.overSampleRate), this.osc2Warp, null);
        this.subOsc = new WavetableSubOscillator();
        this.pinkNoiseOsc = new PinkNoiseOscillator(this.overSampleRate);
        this.brownNoiseOsc = new BrownNoiseOscillator(this.overSampleRate);

        this.filter = new TptSvfFilter(12500, 1, this.overSampleRate);
        this.filterDcFilter = new HighPassOnePoleFilter(20, this.overSampleRate);

        this.lfoUnits = [
            { lfo: new LFO(LFO1_PARAMS.rate.default, sampleRate), params: LFO1_PARAMS, source: ModSource.Lfo1, rateDest: ModDest.Lfo1Rate, depthDest: ModDest.Lfo1Depth, retrigger: true },
            { lfo: new LFO(LFO2_PARAMS.rate.default, sampleRate, 0, LFO2_NOISE_SEED), params: LFO2_PARAMS, source: ModSource.Lfo2, rateDest: ModDest.Lfo2Rate, depthDest: ModDest.Lfo2Depth, retrigger: true },
        ];
        this.dynamicBias = new DynamicBiasDistortion(this.overSampleRate);
        this.highGainAmp = new HighGainAmp(this.overSampleRate);

        this.chorus = new Chorus(sampleRate, PARAMS.chorusRate.default);

        this.velocityEnvelope = new Envelope(sampleRate);

        this.ampAdsr = new AdsrEnvelope(sampleRate, PARAMS.ampAttack.default, PARAMS.ampDecay.default, PARAMS.ampSustain.default, PARAMS.ampRelease.default);
        this.freeAdsr = new AdsrEnvelope(sampleRate, PARAMS.freeAdsrAttack.default, PARAMS.freeAdsrDecay.default, PARAMS.freeAdsrSustain.default, PARAMS.freeAdsrRelease.default);

        this.comp = new Compressor(
            sampleRate, 
            PARAMS.compressorThresholdDb.default,
            PARAMS.compressorRatio.default,
            PARAMS.compressorKneeDb.default,
            PARAMS.compressorAttackMs.default,
            PARAMS.compressorReleaseMs.default
        );

        this.port.onmessage = (event: MessageEvent<SynthMessage>) => this.handleMessage(event.data);
    }

    static get parameterDescriptors() {
        return ALL_PARAM_SPECS.map((p: ParamSpec) => ({
            name: p.name,
            minValue: p.min,
            maxValue: p.max,
            defaultValue: p.default,
            automationRate: p.rate,
        }));
    }

    process(_inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean {

        const output = outputs[0];
        const p = this.params;
        p.setBlock(parameters);

        // k-rate
        this.retrigger = p.bool(PARAMS.retrigger);
        const glideMode = p.index<GlideMode>(PARAMS.glideMode);
        const glideDuration = p.k(PARAMS.glideDuration); // only consumed at note-on

        this.osc1.core.setOctave(p.int(PARAMS.osc1Octave));
        this.osc1.core.setGlideMode(glideMode);
        this.osc1.core.setGlideDuration(glideDuration);
        this.osc1.core.setWaveform(p.index<Waveform>(PARAMS.osc1Waveform));
        this.osc1Retrigger = p.bool(PARAMS.osc1Retrigger);
        const osc1WarpType = p.index<WarpType>(PARAMS.osc1WarpType);
        this.osc1Warp.setType(osc1WarpType);

        this.subOsc.setDivision(p.int(PARAMS.subDivision));
        this.subOsc.setWaveform(p.index<SubWaveform>(PARAMS.subWaveform));

        this.osc2.core.setOctave(p.int(PARAMS.osc2Octave));
        this.osc2.core.setGlideMode(glideMode);
        this.osc2.core.setGlideDuration(glideDuration);
        this.osc2.core.setWaveform(p.index<Waveform>(PARAMS.osc2Waveform));
        this.osc2.core.setCoarseTuningSemitones(p.int(PARAMS.osc2CoarseTune));
        this.osc2.resetHardSyncLeader(p.bool(PARAMS.osc2HardSync) ? this.osc1 : null);
        this.osc2Retrigger = p.bool(PARAMS.osc2Retrigger);
        const osc2WarpType = p.index<WarpType>(PARAMS.osc2WarpType);
        this.osc2Warp.setType(osc2WarpType);

        this.fold.setEnabled(p.bool(PARAMS.foldEnable));
        this.fold.setType(p.index<FoldType>(PARAMS.foldType));

        const noiseType = p.index<NoiseType>(PARAMS.noiseType);

        const filterEnable = p.bool(PARAMS.filterEnable);
        const filterType = p.index<FilterType>(PARAMS.filterType);
        const filterKeyTrackEnable = p.bool(PARAMS.filterKeyTrackEnable);
        const filterKeyTrackAmount = p.k(PARAMS.filterKeyTrackAmount); // 0..1, 1 = 100% tracking

        this.chorus.setEnabled(p.bool(PARAMS.chorusEnable));
        this.chorus.setRateHz(p.k(PARAMS.chorusRate));
        this.chorus.setShape(p.index<ChorusShape>(PARAMS.chorusShape));

        for (let i = 0; i < this.lfoUnits.length; i++) {
            const u = this.lfoUnits[i];
            u.lfo.setShape(p.index<LfoShape>(u.params.shape));
            u.lfo.setStartPhase(p.k(u.params.startPhase));
            u.lfo.setFadeIn(p.k(u.params.fadeIn));
            u.lfo.setDelay(p.k(u.params.delay));
            u.lfo.setOneShot(p.bool(u.params.oneShot));
            u.retrigger = p.bool(u.params.retrigger);
        }

        const dynamicBiasEnable = p.bool(PARAMS.dynamicBiasEnable);
        const ampSimEnable = p.bool(PARAMS.ampSimEnable);
        const compressorEnable = p.bool(PARAMS.compressorEnable);

        this.ampAdsr.setParams(p.k(PARAMS.ampAttack), p.k(PARAMS.ampDecay), p.k(PARAMS.ampSustain), p.k(PARAMS.ampRelease));
        this.freeAdsr.setParams(p.k(PARAMS.freeAdsrAttack), p.k(PARAMS.freeAdsrDecay), p.k(PARAMS.freeAdsrSustain), p.k(PARAMS.freeAdsrRelease));

        this.comp.setRatio(p.k(PARAMS.compressorRatio));
        this.comp.setThresholdDb(p.k(PARAMS.compressorThresholdDb));
        this.comp.setKneeDb(p.k(PARAMS.compressorKneeDb));
        this.comp.setAttackMs(p.k(PARAMS.compressorAttackMs));
        this.comp.setReleaseMs(p.k(PARAMS.compressorReleaseMs));
        this.comp.setAutoMakeup(p.bool(PARAMS.compressorAutoMakeup));

        this.highGainAmp.setInputTrim(p.k(PARAMS.ampSimInputTrim));
        this.highGainAmp.setOutputGain(p.k(PARAMS.ampSimOutput));
        this.highGainAmp.setCarveAmount(p.k(PARAMS.ampSimCarveAmount));
        this.highGainAmp.setAggroAmount(p.k(PARAMS.ampSimAggroAmount));
        this.highGainAmp.setHpfCutoffHz(p.k(PARAMS.ampSimHpfCutoff));
        this.highGainAmp.setLpfCutoffHz(p.k(PARAMS.ampSimLpfCutoff));
        this.highGainAmp.setMidPeak(p.k(PARAMS.ampSimMidPeakFreq), p.k(PARAMS.ampSimMidPeakGain));
        this.highGainAmp.setLowPeak(p.k(PARAMS.ampSimLowPeakFreq), p.k(PARAMS.ampSimLowPeakGain));
        this.highGainAmp.setTightenFreqHz(p.k(PARAMS.ampSimTightenFreq));
        this.highGainAmp.setSagFreqHz(p.k(PARAMS.ampSimSagFreq));
        this.highGainAmp.setMiller1FreqHz(p.k(PARAMS.ampSimMiller1Freq));
        this.highGainAmp.setMiller2FreqHz(p.k(PARAMS.ampSimMiller2Freq));
        this.highGainAmp.setDepthCarve(p.k(PARAMS.ampSimCarveFreq), p.k(PARAMS.ampSimCarveQ));
        this.highGainAmp.setAggro(p.k(PARAMS.ampSimAggroFreq), p.k(PARAMS.ampSimAggroQ));
        this.highGainAmp.setStage1Gain(p.k(PARAMS.ampSimStage1Gain));
        this.highGainAmp.setStage1K(p.k(PARAMS.ampSimStage1K));

        // mod matrix: decide once per block which slots are active
        this.activeSlotCount = 0;
        for (let i = 0; i < MOD_SLOT_COUNT; i++) {
            const slot = MOD_SLOTS[i];
            const source = p.index<ModSource>(slot.source);
            const dest = p.index<ModDest>(slot.dest);
            if (source === ModSource.None || dest === ModDest.None) {
                continue;
            }
            const n = this.activeSlotCount++;
            this.activeSlotSource[n] = source;
            this.activeSlotDest[n] = dest;
            this.activeSlotAmount[n] = p.array(slot.amount);
        }

        // go through array buffer and write samples
        for (let frame = 0; frame < output[0].length; frame++) {
            // a-rate (all in real units; see PARAMS)
            const osc1WarpAmount = p.a(PARAMS.osc1WarpAmount, frame);
            const osc2WarpAmount = p.a(PARAMS.osc2WarpAmount, frame);
            const foldDrive = p.a(PARAMS.foldDrive, frame);
            const foldBias = p.a(PARAMS.foldBias, frame);
            const filterFreqHz = p.a(PARAMS.filterFreq, frame);
            const filterQ = p.a(PARAMS.filterQ, frame);
            const filterDrive = p.a(PARAMS.filterDrive, frame);
            this.chorus.setWidthMs(p.a(PARAMS.chorusWidth, frame));
            this.chorus.setMix(p.a(PARAMS.chorusMix, frame));
            const gain = p.a(PARAMS.gain, frame);
            const osc1Gain = p.a(PARAMS.osc1Gain, frame);
            const osc2Gain = p.a(PARAMS.osc2Gain, frame);
            const subGain = p.a(PARAMS.subGain, frame);
            const noiseGain = p.a(PARAMS.noiseGain, frame);
            // Only fed while enabled. Stays a-rate so the drive into tanh glides instead of stepping.
            const dynamicBiasMix = dynamicBiasEnable ? p.a(PARAMS.dynamicBiasMix, frame) : 0;
            if (dynamicBiasEnable) {
                this.dynamicBias.setGain(p.a(PARAMS.dynamicBiasGain, frame));
                this.dynamicBias.setK(p.a(PARAMS.dynamicBiasK, frame));
            }
            this.osc2.core.setFineTuningCents(p.a(PARAMS.osc2FineTune, frame));

            this.handleRetrigger();

            const adsrEnv = this.ampAdsr.advance();
            const freeEnv = this.freeAdsr.advance();
            const velocityEnv = this.velocityEnvelope.advance();

            // MOD MATRIX
            this.modSourceValues[ModSource.AmpEnv] = adsrEnv;
            this.modSourceValues[ModSource.FreeEnv] = freeEnv;
            this.modSourceValues[ModSource.Velocity] = velocityEnv;
            // Follows the gliding note, so it slides with glide instead of jumping.
            this.modSourceValues[ModSource.KeyTrack] = (this.osc1.core.getCurrentNoteKey() - KEY_TRACK_CENTER_NOTE) / KEY_TRACK_SPAN_SEMITONES;
            // modDestSums hold last frame's values at this point, so LFO depth modulation applies a sample
            // behind. That one-sample delay is what makes LFO -> LFO routings (including self) safe.
            for (let i = 0; i < this.lfoUnits.length; i++) {
                const u = this.lfoUnits[i];
                this.modSourceValues[u.source] = this.advanceLfo(u.lfo, p.a(u.params.depth, frame), this.modDestSums[u.depthDest]);
            }
            this.modDestSums.fill(0);
            for (let n = 0; n < this.activeSlotCount; n++) {
                const amount = valueAt(this.activeSlotAmount[n], frame);
                this.modDestSums[this.activeSlotDest[n]] += this.modSourceValues[this.activeSlotSource[n]] * amount;
            }

            // Rate takes effect on the next advance(), the same one-sample delay as depth.
            for (let i = 0; i < this.lfoUnits.length; i++) {
                const u = this.lfoUnits[i];
                this.updateLfoRate(u.lfo, p.a(u.params.rate, frame), this.modDestSums[u.rateDest]);
            }
            this.updatePitchModulation(this.osc1.core, this.modDestSums[ModDest.Osc1Pitch]);
            this.updatePitchModulation(this.osc2.core, this.modDestSums[ModDest.Osc2Pitch]);
            this.updateWarp(this.osc1Warp, osc1WarpType, osc1WarpAmount, this.modDestSums[ModDest.Osc1Warp]);
            this.updateWarp(this.osc2Warp, osc2WarpType, osc2WarpAmount, this.modDestSums[ModDest.Osc2Warp]);
            this.updateFold(foldDrive, foldBias, this.modDestSums[ModDest.FoldDrive]);
            if (filterEnable) {
                let modOct = this.modDestSums[ModDest.FilterCutoff] * FILTER_MOD_RANGE_OCT;
                let modQ = this.modDestSums[ModDest.FilterQ] * FILTER_Q_MOD_RANGE_OCT;
                if (filterKeyTrackEnable) {
                    modOct += (filterKeyTrackAmount * (this.osc1.core.getCurrentNoteKey() - 60) / 12);
                }
                this.updateFilter(filterFreqHz, filterQ, modOct, modQ);

                const filterDriveMod = filterDrive * Math.pow(2, this.modDestSums[ModDest.FilterDrive] * FILTER_DRIVE_MOD_RANGE_OCT);
                this.moddedFilterDrive = clamp(filterDrive + filterDriveMod, PARAMS.filterDrive.min, PARAMS.filterDrive.max); 
                this.filterDriveCompensation = Math.pow(this.moddedFilterDrive, -0.5);
                this.filterDriveCorrection = Math.tanh(this.moddedFilterDrive * FILTER_DRIVE_BIAS);
            }

            // Start Oversample
            let sample = 0;
            for (let i = 0; i < OVERSAMPLE; i++) {
                // SAMPLE
                const osc1RawUnwrappedPhase = this.osc1.core.getRawUnwrappedPhase();
                const osc1FrequencyHz = this.osc1.core.getPhaseInc() * this.overSampleRate;
                sample = (this.osc1.process() * osc1Gain)
                    + (this.osc2.process() * osc2Gain)
                    + (this.subOsc.readAt(osc1RawUnwrappedPhase, osc1FrequencyHz) * subGain)
                    + (this.generateNoise(noiseType) * noiseGain);

                // VELOCITY
                sample *= velocityEnv * velocityEnv;

                // MAIN FILTER
                if (filterEnable) {
                    const isDriveActive = this.moddedFilterDrive !== PARAMS.filterDrive.min;
                    if (isDriveActive) {
                        sample = Math.tanh(this.moddedFilterDrive * (sample + FILTER_DRIVE_BIAS)) - this.filterDriveCorrection;
                    }

                    sample = this.filterDcFilter.process(sample);
                    sample = this.filter.processType(sample, filterType);

                    if (isDriveActive) {
                        sample *= this.filterDriveCompensation;
                    }
                }

                // ADSR AMP
                sample *= adsrEnv * adsrEnv;

                if (ampSimEnable) {
                    sample = this.highGainAmp.process(sample);
                }

                // DYNAMIC BIAS DISTORTION
                if (dynamicBiasEnable) {
                    const distortedSample = this.dynamicBias.process(sample);
                    // mix
                    sample = (dynamicBiasMix * distortedSample) + ((1 - dynamicBiasMix) * sample);
                }

                sample = this.antiAliasFilter.process(sample);
            }

            // END OVERSAMPLE
                
            // CHORUS (mono in, stereo out)
            this.chorus.process(sample);
            let outL = this.chorus.outL;
            let outR = this.chorus.outR;

            // MASTER GAIN
            outL *= gain;
            outR *= gain;

            // COMPRESSION
            if (compressorEnable) {
                const reduction = this.comp.process(outL, outR);
                outL *= reduction;
                outR *= reduction;
            }

            outL = this.softClip(outL);
            outR = this.softClip(outR);

            output[0][frame] = outL;
            output[1][frame] = outR;
        }

        return true;
    }

    private advanceLfo(lfo: LFO, depth: number, mod: number) {
        const m = clamp(mod, -1, 1);

        // positive mod moves depth toward 1 by a shared of the room left
        // negative mod moves it toward 0 by a share of the current depth
        const d = m >= 0 
            ? depth + m * (1 - depth)
            : depth * (1 + m);

        return lfo.advance() * d;
    }

    private softClip(sample: number): number {
        const sampleAbs = Math.abs(sample);
        if (sampleAbs <= SOFT_CLIP_THRESHOLD) {
            return sample;
        }

        const t = SOFT_CLIP_THRESHOLD;
        return Math.sign(sample)
            * (t + (1 - t) * Math.tanh((sampleAbs - t)/(1 - t))); // rescale
    }

    private generateNoise(noiseType: NoiseType) {
        switch (noiseType) {
            case NoiseType.White:
                return this.noiseOsc.next();
            case NoiseType.Pink:
                return this.pinkNoiseOsc.next();
            case NoiseType.Brown:
                return this.brownNoiseOsc.next();
            default:
                return this.noiseOsc.next();
        }
    }

    // modOct: summed matrix modulation for the cutoff, already in octaves.
    private updateFilter(filterFreqHz: number, filterQValue: number, modOct: number, modQ: number) {
        const moddedQ = clamp(filterQValue * Math.pow(2, modQ), PARAMS.filterQ.min, PARAMS.filterQ.max);

        let moddedCutoffHz = filterFreqHz * Math.pow(2, modOct);
        moddedCutoffHz = Math.max(Math.min(moddedCutoffHz, this.overSampleRate * 0.45), 20);

        this.filter.setParams(moddedCutoffHz, moddedQ);
    }

    // mod: summed matrix modulation for the fold drive.
    private updateFold(foldDriveValue: number, foldBiasValue: number, mod: number) {
        this.fold.setDrive(this.mapFoldDrive(foldDriveValue, mod));
        this.fold.setBias(foldBiasValue);
    }

    // Applies base amount + summed matrix modulation to one oscillator's Warp stage.
    private updateWarp(warp: Warp, warpType: WarpType, amount: number, mod: number) {
        // we don't have an explicit flag for warp right now, instead we look for the neutral amount to indicate that its off
        const warpMod = amount !== WARP_AMOUNT.neutral ? mod : 0;
        warp.setAmount(this.mapWarpAmount(warpType, amount, warpMod));
    }

    private updatePitchModulation(osc: WavetableOscillator, pitchModNorm:number ) {
        osc.setPitchModulation(this.mapPitchMod(pitchModNorm));
    }

    private updateLfoRate(lfo: LFO, rate: number, mod: number) {
        lfo.setFrequencyHz(rate * Math.pow(2, mod * LFO_RATE_MOD_RANGE_OCT));
    }

    // warp amount param [0,1] + bipolar-ish mod offset -> amount in the chosen warp function's native range
    private mapWarpAmount(warpType: WarpType, amount: number, mod: number) {
        const r = WARP_RANGES[warpType];
        if (!r) return 0; // out-of-range type from an unchecked param cast
        const base = remap(amount, WARP_AMOUNT.min, WARP_AMOUNT.max, r.lo, r.hi);
        return mod === 0 ? base : clamp(base + mod * r.modDepth, r.min, r.max);
    }

    private mapPitchMod(pitchModNorm: number) {
        return remap(pitchModNorm, 0, 1, 0, 3600 /*36 semitones*/);
    }

    // foldDrive param (fold gain, 2..8) + mod offset -> fold gain
    private mapFoldDrive(drive: number, mod: number) {
        return mod === 0 ? drive : clamp(drive + mod * 2, 1, 10);
    }

    // Switching on the `type` tag narrows msg to NoteOnMessage / NoteOffMessage in each case.
    private handleMessage(msg: SynthMessage) {
        switch (msg.type) {
            case "noteOn":
                this.handleNoteOn(msg.noteKey, this.hasActiveNote() || this.hasPendingNote(), msg.velocity);
                break;
            case "noteOff":
                this.handleNoteOff(msg.noteKey);
                break;
            default: {
                // Compile error here if a new message type is added without a case above.
                const unhandled: never = msg;
                console.warn("SynthProcessor: unknown message", unhandled);
            }
        }
    }

    private hasPendingNote() {
        return this.pendingNoteKey !== NO_NOTE;
    }

    private hasActiveNote() {
        return this.activeNoteKey !== NO_NOTE;
    }

    private handleNoteOn(noteKey: number, isLegato: boolean, velocityNorm: number) {
        if (this.hasPendingNote()) {
            this.noteStack.push(this.pendingNoteKey);
            this.pendingNoteKey = NO_NOTE;
        }

        if (this.retrigger) {
            if (this.ampAdsr.isIdle()) {
                this.handleNoteStart();
                this.setActiveNoteKey(noteKey, false, velocityNorm);
                this.updateAdsrs(true);
                return;
            }

            if (this.hasActiveNote()) {
                this.noteStack.push(this.activeNoteKey);
                this.activeNoteKey = NO_NOTE;
            }

            this.pendingLegato = isLegato;
            this.pendingNoteKey = noteKey;
            this.pendingVelocityNorm = velocityNorm;
            this.updateAdsrs(true, true);
            return;
        }

        if (this.ampAdsr.isIdle()) {
            this.handleNoteStart();
        }

        this.setActiveNoteKey(noteKey, isLegato, velocityNorm);
        this.updateAdsrs(true);
    }

    private handleNoteOff(noteKey: number) {
        if (noteKey === this.activeNoteKey) {
            this.activeNoteKey = NO_NOTE;

            if (this.hasPendingNote()) {
                return;
            }

            this.fallbackOrReleaseKey();
            return;
        }

        if (noteKey === this.pendingNoteKey) {
            this.pendingNoteKey = NO_NOTE;

            this.fallbackOrReleaseKey();
            return;
        }

        this.noteStack.remove(noteKey);
    }

    private handleRetrigger() {
        if (this.ampAdsr.consumeRetriggered() && this.hasPendingNote()) {
            this.handleNoteStart();
            this.setActiveNoteKey(this.pendingNoteKey, this.pendingLegato, this.pendingVelocityNorm);
            this.pendingNoteKey = NO_NOTE;
            this.pendingVelocityNorm = 0;
            this.pendingLegato = false;
        }
    }

    private handleNoteStart() {
        if (this.osc1Retrigger) this.osc1.core.resetPhase();
        if (this.osc2Retrigger) this.osc2.core.resetPhase();
        for (let i = 0; i < this.lfoUnits.length; i++) {
            const u = this.lfoUnits[i];
            if (u.retrigger) u.lfo.restartPhase();
            u.lfo.restartOnset();
        }
    }

    private setActiveNoteKey(noteKey: number, isLegato: boolean, velocityNorm:number) {
        if (this.hasActiveNote() && this.activeNoteKey != noteKey) {
            this.noteStack.push(this.activeNoteKey);
        }

        this.activeNoteKey = noteKey;
        this.velocityEnvelope.initialize(velocityNorm, 0.004);

        this.osc1.core.setActiveNoteKey(this.activeNoteKey, isLegato);
        this.osc2.core.setActiveNoteKey(this.activeNoteKey, isLegato);
    }

    private fallbackOrReleaseKey() {
        if (this.noteStack.isEmpty()) {
            this.updateAdsrs(false);
            return;
        }

        this.handleNoteOn(this.noteStack.pop()!, true, this.velocityEnvelope.getTarget());
    }

    private updateAdsrs(gateOn: boolean, retrigger: boolean = false) {
        this.ampAdsr.update(gateOn, retrigger);
        this.freeAdsr.update(gateOn, retrigger);
    }
}

registerProcessor("synth-processor", SynthProcessor);