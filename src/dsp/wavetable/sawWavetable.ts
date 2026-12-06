import { Wavetable } from "./wavetable";
import type { Generator } from "./generator";
import { lookupSin } from "./harmonicLookup";

const SCALE = -(2 / Math.PI)

export const saw: Generator = (idx: number, maxHarmonic: number) : number => {
    let harmonicSum = 0;
    for (let k = 1; k < maxHarmonic; k++) {
        harmonicSum += lookupSin(k, idx) / k;
    }
    return SCALE * harmonicSum;
}

export class SawWavetable extends Wavetable {
    constructor() {
        super(saw);
    }
}
