import { Wavetable } from "./wavetable";
import type { Generator } from "./generator";
import { lookupCos } from "./harmonicLookup";

const PI_SQUARE = Math.PI * Math.PI;
const SCALE = -(8 / PI_SQUARE);

const generate: Generator = (idx: number, maxHarmonic: number) : number => {
    let harmonicSum = 0;
    for (let k = 1; k < maxHarmonic; k++) {
        if (k % 2) {
            harmonicSum += lookupCos(k, idx) / (k * k);
        }
    }
    return SCALE * harmonicSum;
}

export class TriangleWavetable extends Wavetable {
    constructor() {
        super(generate);
    }
}