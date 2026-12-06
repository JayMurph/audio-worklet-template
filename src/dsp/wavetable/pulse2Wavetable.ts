import { saw } from "./sawWavetable";
import { Wavetable } from "./wavetable";
import { WAVETABLE_LEN, WAVETABLE_MASK } from "./constants";

// saw minus a saw shifted by an eighth of a cycle (+0.125 == -0.875)
const SHIFT = WAVETABLE_LEN / 8;

const generate = (idx: number, maxHarmonic: number) : number => {
    return saw(idx, maxHarmonic)
        - saw((idx + SHIFT) & WAVETABLE_MASK, maxHarmonic)
        + (1 - (2 * 0.875));
}
export class Pulse2Wavetable extends Wavetable {
    constructor() {
        super(generate);
    }
}
