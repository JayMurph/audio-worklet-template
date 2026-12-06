import type { PhaseShaper, SampleShaper } from "../shaping/shaper";
import { clamp } from "../../shared/utility";
import type { WavetableOscillator } from "./wavetableOscillator";

const NO_WRAP = -1;

export class ShapedOscillator {
    readonly core: WavetableOscillator;

    private phaseShaper: PhaseShaper | null;
    private sampleShaper: SampleShaper | null;

    private hardSyncLeader: ShapedOscillator | null = null;
    private held: number = 0;
    private pendingCorrection:number = 0;

    private hardSyncLeftoverOut: number = NO_WRAP;
    private hardSyncPhaseIncOut: number = 0;

    constructor(core: WavetableOscillator, phaseShaper: PhaseShaper | null, sampleShaper: SampleShaper | null) {
        this.core = core;
        this.phaseShaper = phaseShaper;
        this.sampleShaper = sampleShaper;
    }

    isHardSynced() {
        return this.hardSyncLeader != null;
    }

    // No-op when the leader is unchanged, so it's safe to call every block.
    resetHardSyncLeader(leader: ShapedOscillator | null = null) {
        this.hardSyncLeader = leader;
    }

    private updateFromHardSync() {
        const leader = this.hardSyncLeader;
        if (leader == null) {
            return;
        }

        const leftover = leader.hardSyncLeftoverOut;
        if (leftover === NO_WRAP) {
            return;
        }

        // d = how far past the jump we are, in sub-steps (0..1)
        const leaderSubInc = leader.hardSyncPhaseIncOut;
        const d = clamp(leftover / leaderSubInc, 0, 1);

        let phaseAtJump = this.core.getPhase() - d * this.core.getPhaseInc();
        if (phaseAtJump < 0) {
            phaseAtJump += 1;
        }
        // a tiny negative value (unison sync) rounds to exactly 1.0 above; keep it in [0, 1)
        if (phaseAtJump >= 1) {
            phaseAtJump -= 1;
        }

        const h = this.render(0) - this.render(phaseAtJump);

        this.core.setPhase(d * this.core.getPhaseInc());

        // polyBLEP
        this.held += h * d * d / 2; // sample n (before)
        this.pendingCorrection += -h * (1 - d) * (1 - d) / 2; // sample n+1 (after)
    }

    private writeToHardSync() {
        if (this.core.getLastWrapped()) {
            this.hardSyncLeftoverOut = this.core.getPhase();
            this.hardSyncPhaseIncOut = this.core.getPhaseInc();
        }
        else {
            this.hardSyncLeftoverOut = NO_WRAP;
        }
    }

    private render(phase: number) {
        if (this.phaseShaper) {
            phase = this.phaseShaper.apply(phase);
        }
        let sample = this.core.readAt(phase);
        if (this.sampleShaper) {
            sample = this.sampleShaper.apply(sample);
        }
        return sample;
    }

    process() {
        let sample = 0;

        this.core.advancePitch();

        const current = this.render(this.core.getPhase()) + this.pendingCorrection;
        this.pendingCorrection = 0;

        sample = this.held;
        this.held = current;

        this.core.advance();
        this.updateFromHardSync();
        this.writeToHardSync();

        return sample;
    }
}
