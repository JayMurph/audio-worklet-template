import type { SampleShaper } from "./shaper";
import { FoldType } from "../../shared/enums";

const HALF_PI = Math.PI / 2.0;

// Wavefold stage. `drive` is the final fold gain; mapping/modulation happens in the processor.
export class Fold implements SampleShaper {
    private enabled: boolean = false;
    private type: FoldType = FoldType.Sine;
    private drive: number = 2.0;
    private bias: number = 0.0;

    setEnabled(enabled: boolean) {
        this.enabled = enabled;
    }

    setType(type: FoldType) {
        this.type = type;
    }

    setDrive(drive: number) {
        this.drive = drive;
    }

    setBias(bias: number) {
        this.bias = bias;
    }

    apply(sample: number): number {
        if (!this.enabled) {
            return sample;
        }

        switch (this.type) {
            case FoldType.Sine:
                return wavefoldSine(sample, this.drive, this.bias);
            case FoldType.Triangle:
                return wavefoldTriangle(sample, this.drive);
            default:
                return sample;
        }
    }
}

export function wavefoldSine(sample: number, drive :number, bias:number) {
    const driven = (sample * drive) + bias;
    let folded = Math.sin(driven * HALF_PI);
    return folded - Math.sin(bias * HALF_PI);
}

export function wavefoldTriangle(sample: number, drive: number) {
    const driven = sample * drive;

    const shifted = driven + 1.0;
    const wrapped = shifted - (4.0 * Math.floor(shifted * 0.25));
    if (wrapped > 2.0) {
        return 3.0 - wrapped;
    }
    else {
        return wrapped - 1.0;
    }
}