export class EnvelopeFollower {
    private sampleRate: number;
    private attCoef: number = 0;
    private attackMs: number = 0;
    private relCoef: number = 0;
    private releaseMs: number = 0;

    private releaseStage: number = 0;
    private envelope: number = 0;

    constructor(sampleRate: number, attackMs: number, releaseMs: number) {
        this.sampleRate = sampleRate;
        this.setAttackMs(attackMs);
        this.setReleaseMs(releaseMs);
    }

    // One-pole coefficient: covers ~63% of any step in `ms` milliseconds.
    private timeToCoef(ms: number) {
        return Math.exp(-1 / ((ms / 1000) * this.sampleRate));
    }

    // No-op when unchanged (skips the Math.exp), so it's safe to call every block.
    setAttackMs(attackMs: number) {
        if (attackMs === this.attackMs) return;
        this.attackMs = attackMs;
        this.attCoef = this.timeToCoef(attackMs);
    }

    getAttackMs() {
        return this.attackMs;
    }

    setReleaseMs(releaseMs: number) {
        if (releaseMs === this.releaseMs) return;
        this.releaseMs = releaseMs;
        this.relCoef = this.timeToCoef(releaseMs);
    }

    getReleaseMs() {
        return this.releaseMs;
    }

    process(signal: number) {
        this.releaseStage = Math.max(
            signal,
            this.relCoef * this.releaseStage + (1 - this.relCoef) * signal
        );
        this.envelope = this.attCoef * this.envelope + (1 - this.attCoef) * this.releaseStage;
        return this.envelope;
    }
}
