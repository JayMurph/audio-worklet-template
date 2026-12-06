import { EnvelopeFollower } from "./envelopeFollower";

const MAKEUP_REF_DB = -12;

export class Compressor { 
    private sampleRate: number;
    private thresholdDb: number;
    private ratio: number;
    private kneeDb: number = 0;
    private autoMakeup: boolean = false;
    private makeupDb: number = 0;

    private follower: EnvelopeFollower;

    constructor(sampleRate: number, thresholdDb: number, ratio: number, kneeDb: number, attackMs: number, releaseMs: number) {
        this.sampleRate = sampleRate;
        this.thresholdDb = thresholdDb;
        this.kneeDb = kneeDb;
        this.ratio = ratio;
        this.follower = new EnvelopeFollower(this.sampleRate, attackMs, releaseMs);
        this.updateMakeupDb();
    }

    setAttackMs(attackMs: number) {
        this.follower.setAttackMs(attackMs);
    }

    getAttackMs() {
        return this.follower.getAttackMs();
    }

    setReleaseMs(releaseMs: number) {
        this.follower.setReleaseMs(releaseMs);
    }

    getReleaseMs() {
        return this.follower.getReleaseMs();
    }

    setKneeDb(kneeDb: number) {
        if (this.kneeDb !== kneeDb) {
            this.kneeDb = kneeDb;
            this.updateMakeupDb();
        }
    }

    getKneeDb() {
        return this.kneeDb;
    }

    setThresholdDb(thresholdDb:number) {
        if (this.thresholdDb !== thresholdDb) {
            this.thresholdDb = thresholdDb;
            this.updateMakeupDb();
        }
    }

    getThresholdDb() {
        return this.thresholdDb;
    }

    setRatio(ratio: number) {
        if (this.ratio !== ratio) {
            this.ratio = ratio;
            this.updateMakeupDb();
        }
    }

    getRatio() {
        return this.ratio;
    }

    setAutoMakeup(autoMakeup:boolean) {
        this.autoMakeup = autoMakeup;
    }

    private updateMakeupDb() {
        this.makeupDb = this.targetReductionDb(MAKEUP_REF_DB);
    }

    private linearToDb(linear: number) {
        return 20 * Math.log10(Math.max(linear, 1e-6));
    }

    private dbToLinear(db: number) {
        return Math.pow(10, db / 20);
    }

    // Static gain curve: how many dB to reduce a signal at levelDb (>= 0).
    // No smoothing here: threshold, ratio and knee act on the instantaneous level.
    private targetReductionDb(levelDb: number) {
        const overDb = levelDb - this.thresholdDb;
        const slope = 1 - (1 / this.ratio);

        if (2 * overDb <= -this.kneeDb) {
            return 0;                                   // below the knee
        }
        if (2 * Math.abs(overDb) < this.kneeDb) {
            const x = overDb + (this.kneeDb / 2);       // inside the knee
            return slope * (x * x) / (2 * this.kneeDb);
        }
        return slope * overDb;                          // above the knee
    }

    // Returns the linear gain to multiply the signal by (1 = untouched).
    process(sampleL: number, sampleR: number) {
        const levelDb = this.linearToDb(Math.max(Math.abs(sampleL), Math.abs(sampleR)));
        const smoothedReductionDb = this.follower.process(this.targetReductionDb(levelDb));

        if (this.autoMakeup) {
            return this.dbToLinear(this.makeupDb - smoothedReductionDb);
        }
    
        return this.dbToLinear(-smoothedReductionDb);
    }
}