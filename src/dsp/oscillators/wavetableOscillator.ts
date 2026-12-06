import { Envelope } from "../modulation/envelope";
import type { Wavetable } from "../wavetable/wavetable";
import { getWavetable } from "../wavetable/wavetableBank";
import { GlideMode, Waveform } from "../../shared/enums";

const MIN_GLIDE_SEC = 0.001;

// Phase accumulator + wavetable lookup. No shaping, no oversampling:
// used directly, this is the "plain" oscillator; ShapedOscillator drives it at 4x.
export class WavetableOscillator {
    readonly sampleRate: number;

    private table: Wavetable;

    private phase: number = 0.0;
    private phaseInc: number = 0.0;

    private glideMode: GlideMode = GlideMode.Off;
    private glideDurationSec: number = MIN_GLIDE_SEC;
    private octave: number = 0;
    private coarseTuningSemitones: number = 0;
    private fineTuningCents: number = 0;

    private pitchModulationCents: number = 0;

    private glideEnvelope: Envelope;

    private wrapCnt: number = 0;
    private lastWrapped: boolean = false;

    constructor(sampleRate: number) {
        this.sampleRate = sampleRate;
        this.table = getWavetable(Waveform.Square)!;
        this.glideEnvelope = new Envelope(sampleRate);
        this.glideEnvelope.initialize(69, 0); // set to something reasonable
        this.updatePhaseInc();
    }

    private updatePhaseInc() {
        // 100 cents = 1 semitone
        const detuneCents = (this.coarseTuningSemitones * 100) + this.fineTuningCents + this.pitchModulationCents;

        // 1200 cents = 1 octave
        const detuneOct = detuneCents / 1200;

        const totalOct = this.octave + detuneOct;
        const frequencyMultiplier = Math.pow(2, totalOct);

        const detunedFrequencyHz = this.getFrequencyHzFromNoteEnv() * frequencyMultiplier;

        this.phaseInc = detunedFrequencyHz / this.sampleRate;
    }

    // Out-of-range indices are ignored (keeps the current table).
    setWaveform(waveform: Waveform) {
        const table = getWavetable(waveform);
        if (table) {
            this.table = table;
        }
    }

    setGlideMode(mode: GlideMode) {
        this.glideMode = mode;
    }

    setGlideDuration(durationSec: number) {
        this.glideDurationSec = durationSec;
    }

    setActiveNoteKey(noteKey: number, isLegato: boolean = false) {
        if (noteKey === this.glideEnvelope.getTarget()) return;

        // Envelope is fixed rate for 0-1, so we must scale our duration here since we want fixed time instead
        const noteDiff = Math.abs(noteKey - this.glideEnvelope.getCurrentOutput());

        if (noteDiff === 0) {
            this.glideEnvelope.initialize(noteKey, 0);
            this.updatePhaseInc();
            return;
        }

        const scaledGlideDuration = Math.max(this.glideDurationSec, MIN_GLIDE_SEC) / noteDiff;
        const scaledMinGlideDuration = MIN_GLIDE_SEC / noteDiff;

        switch (this.glideMode) {
            case GlideMode.Off:
                this.glideEnvelope.initialize(noteKey, scaledMinGlideDuration);
                break;
            case GlideMode.Always:
                this.glideEnvelope.initialize(noteKey, scaledGlideDuration);
                break;
            case GlideMode.LegatoOnly:
                if (isLegato) {
                    this.glideEnvelope.initialize(noteKey, scaledGlideDuration);
                }
                else {
                    this.glideEnvelope.initialize(noteKey, scaledMinGlideDuration);
                }
                break;
        }

        this.updatePhaseInc();
    }

    // [0, 1)
    getPhase() {
        return this.phase;
    }

    // phase advance per output sample
    getPhaseInc() {
        return this.phaseInc;
    }

    getRawUnwrappedPhase() {
        return this.wrapCnt + this.phase;
    }

    getOctave() {
        return this.octave;
    }

    // Tuning setters are no-ops when unchanged (skips the Math.pow in updatePhaseInc),
    // so they're safe to call every block, or every sample for fine tune.
    setOctave(octave: number) {
        if (octave === this.octave) return;
        this.octave = octave;
        this.updatePhaseInc();
    }

    getCoarseTuningSemitones() {
        return this.coarseTuningSemitones;
    }

    setCoarseTuningSemitones(coarseTuningSemitones: number) {
        if (coarseTuningSemitones === this.coarseTuningSemitones) return;
        this.coarseTuningSemitones = coarseTuningSemitones;
        this.updatePhaseInc();
    }

    getFineTuningCents() {
        return this.fineTuningCents;
    }

    setFineTuningCents(fineTuningCents: number) {
        if (fineTuningCents === this.fineTuningCents) return;
        this.fineTuningCents = fineTuningCents;
        this.updatePhaseInc();
    }

    setPitchModulation(pitchModCents: number) {
        if (this.pitchModulationCents === pitchModCents) return;
        this.pitchModulationCents = pitchModCents;
        this.updatePhaseInc();
    }

    getLastWrapped() {
        return this.lastWrapped;
    }

    setPhase(phase:number) {
        this.phase = phase;
    }

    resetPhase() {
        this.phase = 0;
        this.wrapCnt = 0;
    }

    readAt(phase: number) {
        return this.table.get(phase, this.phaseInc * this.sampleRate);
    }

    // Advances by `inc` (default: one output sample). Returns true when the phase wrapped,
    // which a phase-locked sub-oscillator can use to track the main cycle.
    advance(): boolean {

        this.phase += this.phaseInc;

        this.lastWrapped = false;
        while (this.phase >= 1) {
            this.phase -= 1;
            this.lastWrapped = true;
            this.wrapCnt++;
        }

        return this.lastWrapped;
    }

    advancePitch() {
        const willChange = this.glideEnvelope.getSamplesRemaining() > 0;
        this.glideEnvelope.advance();
        if (willChange) {
            this.updatePhaseInc();
        }
    }

    private getFrequencyHzFromNoteEnv() {
        const currentNoteKey = this.getCurrentNoteKey();
        return 440.0 * Math.pow(2, (currentNoteKey - 69) / 12);
    }

    getCurrentNoteKey() {
        return this.glideEnvelope.getCurrentOutput();
    }
}
