import { Wavetable } from "./wavetable";
import type { Generator } from "./generator";
import { lookupSin } from "./harmonicLookup";

const generate: Generator = (idx: number, _maxHarmonic: number) : number => lookupSin(1, idx);

export class SineWavetable extends Wavetable {
    constructor() {
        super(generate);
    }
}
