import { Envelope } from "./envelope";

const State = {
    Idle: "Idle",
    Attack: "Attack",
    Decay: "Decay",
    Release: "Release",
    Sustain: "Sustain",
    Rtz: "Rtz"
} as const;

type StateType = typeof State[keyof typeof State];

// Full-scale (0..1) ramp times; see Envelope.initialize.
const SUSTAIN_SLEW_SEC = 0.001;
const RTZ_SEC = 0.001;

export class AdsrEnvelope {
    private sampleRate: number;

    private attack: Envelope;
    private decay: Envelope;
    private sustain: Envelope;
    private release: Envelope;
    private rtz: Envelope;

    private state: StateType = State.Idle;
    private retriggered:boolean = false;
    

    constructor(sampleRate: number, attackSec: number, decaySec: number, sustainLevel: number, releaseSec: number) {
        this.sampleRate = sampleRate;

        this.attack = new Envelope(this.sampleRate);
        this.attack.initialize(1, attackSec);
        this.decay = new Envelope(this.sampleRate);
        this.decay.initialize(sustainLevel, decaySec);
        this.sustain = new Envelope(this.sampleRate);
        this.sustain.initialize(sustainLevel, SUSTAIN_SLEW_SEC);
        this.release = new Envelope(this.sampleRate);
        this.release.initialize(0, releaseSec);
        this.rtz = new Envelope(this.sampleRate);
        this.rtz.initialize(0, RTZ_SEC);
    }

    getAttackSec() {
        return this.attack.getDurationSec();
    }

    getDecaySec() {
        return this.decay.getDurationSec();
    }

    getSustainLevel() {
        return this.sustain.getTarget();
    }

    getReleaseSec() {
        return this.release.getDurationSec();
    }

    // Setters are no-ops when the value is unchanged, so they're safe to call every block.
    // That matters here: re-initializing a stage recomputes its ramp from the current output.
    setParams(attackSec: number, decaySec: number, sustainLevel: number, releaseSec: number) {
        this.setAttackSec(attackSec);
        this.setDecaySec(decaySec);
        this.setSustainLevel(sustainLevel);
        this.setReleaseSec(releaseSec);
    }

    setAttackSec(attackSec: number) {
        if (attackSec === this.attack.getDurationSec()) return;
        this.attack.initialize(1, attackSec);
    }

    setDecaySec(decaySec: number) {
        if (decaySec === this.decay.getDurationSec()) return;
        this.decay.initialize(this.sustain.getTarget(), decaySec);
    }

    setSustainLevel(sustainLevel: number) {
        if (sustainLevel === this.sustain.getTarget()) return;
        this.sustain.initialize(sustainLevel, SUSTAIN_SLEW_SEC);
        this.decay.initialize(sustainLevel, this.decay.getDurationSec());
    }

    setReleaseSec(releaseSec: number) {
        if (releaseSec === this.release.getDurationSec()) return;
        this.release.initialize(0, releaseSec);
    }

    isIdle() {
        return this.state == State.Idle;
    }

    consumeRetriggered() {
        const r = this.retriggered;
        this.retriggered = false;
        return r;
    }

    getCurrentOutput() {
        switch (this.state) {
            case State.Idle:
                return 0;
            case State.Attack:
                return this.attack.getCurrentOutput();
            case State.Decay:
                return this.decay.getCurrentOutput();
            case State.Sustain:
                return this.sustain.getCurrentOutput();
            case State.Release:
                return this.release.getCurrentOutput();
            case State.Rtz:
                return this.rtz.getCurrentOutput();
            default:
                return 0;
        }
    }

    update(gateOpen: boolean, retrigger: boolean = false) {
        this.retriggered = false;

        if (gateOpen) {
            if (retrigger) {
                this.rtz.setCurrentOutput(this.getCurrentOutput());
                this.rtz.initialize(0, RTZ_SEC);
                this.state = State.Rtz;
            }
            else {
                this.attack.setCurrentOutput(this.getCurrentOutput());
                this.attack.initialize(1, this.attack.getDurationSec());
                this.state = State.Attack;
            }
            return;
        }

        if (this.state == State.Idle) return;

        this.release.setCurrentOutput(this.getCurrentOutput());
        this.release.initialize(0, this.release.getDurationSec());
        this.state = State.Release;
        return;
    }

    advance() {
        let output = 0;
        switch(this.state) {
            case State.Idle:
                return 0;
            case State.Attack:
                output = this.attack.advance();
                if (this.attack.getSamplesRemaining() === 0) {
                    this.state = State.Decay;
                    this.decay.setCurrentOutput(output);
                }
                break;
            case State.Decay:
                output = this.decay.advance();
                if (this.decay.getSamplesRemaining() === 0) {
                    this.state = State.Sustain;
                }
                break;
            case State.Sustain:
                output = this.sustain.advance();
                break;
            case State.Release:
                output = this.release.advance();
                if (this.release.getSamplesRemaining() === 0) {
                    this.state = State.Idle;
                }
                break;
            case State.Rtz:
                output = this.rtz.advance();
                if (this.rtz.getSamplesRemaining() === 0) {
                    this.state = State.Attack;
                    this.attack.setCurrentOutput(output);
                    this.retriggered = true;
                }
                break;
            default:
                return 0;
        }

        return output;
    }
}