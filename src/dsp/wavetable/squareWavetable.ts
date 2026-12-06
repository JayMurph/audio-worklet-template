import { Wavetable } from "./wavetable";
import type { Generator } from "./generator";
import { lookupSin } from "./harmonicLookup";

const SCALE = -(4 / Math.PI)

const generate: Generator = (idx: number, maxHarmonic: number) : number => {
    let harmonicSum = 0;
    for (let k = 1; k < maxHarmonic; k++) {
        if (k % 2) {
            harmonicSum += lookupSin(k, idx) / k;
        }
    }
    return SCALE * harmonicSum;
}

export class SquareWavetable extends Wavetable {
    constructor() {
        super(generate);
    }
}