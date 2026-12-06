import { Wavetable } from "./wavetable";
import { saw } from "./sawWavetable";
import { WAVETABLE_LEN, WAVETABLE_MASK } from "./constants";

// saw minus a saw shifted by a quarter cycle (+0.25 == -0.75)
const SHIFT = WAVETABLE_LEN / 4;

const generate = (idx: number, maxHarmonic: number) : number => {
    return saw(idx, maxHarmonic)
        - saw((idx + SHIFT) & WAVETABLE_MASK, maxHarmonic)
        + (1 - (2 * 0.75));
}

export class Pulse1Wavetable extends Wavetable {
    constructor() {
        super(generate);
    }
}
