import type { PhaseShaper } from "./shaper";
import { WarpType } from "../../shared/enums";

export interface WarpRange {
    lo: number;        // native value at amount = WARP_AMOUNT.min
    hi: number;        // native value at amount = WARP_AMOUNT.max
    modDepth: number;  // native offset at mod = +-1
    min: number;       // valid input range of the warp function (modulation is clamped to it)
    max: number;
}

// Per warp type: how the 0..1 amount param maps onto the function's native range.
// min/max come from the functions below: bend must stay inside (0, 1) (it divides by
// bend and 1 - bend), and |amt| <= 1 keeps the sine warp monotonic.
export const WARP_RANGES: Record<WarpType, WarpRange> = {
    [WarpType.Bend]:     { lo: 0.25,  hi: 0.75, modDepth: 0.24, min: 0.01, max: 0.99 },
    [WarpType.SineBend]: { lo: -0.75, hi: 0.75, modDepth: 0.25, min: -1.0, max: 1.0 },
};

// Phase-warp stage. `amount` is already in the selected function's native range
// (see WARP_RANGES); mapping/modulation happens in the processor.
export class Warp implements PhaseShaper {
    private type: WarpType = WarpType.Bend;
    private amount: number = 0.5;

    setType(type: WarpType) {
        this.type = type;
    }

    setAmount(amount: number) {
        this.amount = amount;
    }

    apply(phase: number): number {
        switch (this.type) {
            case WarpType.Bend:
                return warpPhaseBend(phase, this.amount);
            case WarpType.SineBend:
                return warpSineBend(phase, this.amount);
            default:
                return phase;
        }
    }
}

// phase [0.0, 1.0)
// bend [0.01, 0.99] (0.5 no warp)
export function warpPhaseBend(phase: number, bend: number) {
    const knee = bend;

    if (phase < knee) {
        return 0.5 * (phase / knee);
    }
    else {
        return 0.5 + 0.5 * ((phase - knee) / (1.0 - knee));
    }
}

// phase [0.0, 1.0)
// amt [-1.0, 1.0] (0.0 no warp)
export function warpSineBend(phase: number, amt: number) {
    const twoPi = Math.PI * 2;

    // largest bend that keeps the warp monotonic: d/dφ [φ + k·sin(2πφ)] = 1 + 2πk·cos(2πφ) ≥ 0  →  |k| ≤ 1/2π
    const maxBend = 1.0 / twoPi;

    let warped = phase + (amt * maxBend) * Math.sin(phase * twoPi);

    if (warped < 0.0) {
        warped += 1.0;
    }
    else if (warped >= 1.0) {
        warped -= 1.0;
    }

    return warped;
}
