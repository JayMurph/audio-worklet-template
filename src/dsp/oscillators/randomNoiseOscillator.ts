export class RandomNoiseOscillator {
    private state: Int32Array;

    // Two instances with the same seed produce the same sequence; pass a different
    // (non-zero) seed where independent randomness matters.
    constructor(seed: number = 3245081237) { // arbitrary default seed
        this.state = new Int32Array([seed]);
    }

    next() : number {
        // Xorshift32

        let x = this.state[0];

        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;

        this.state[0] = x;

        // convert to float in [-1, 1]
        return (this.state[0] * 4.656612875e-10) // fast conversion factor
    }
}