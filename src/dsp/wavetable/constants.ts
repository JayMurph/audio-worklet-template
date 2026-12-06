export const WAVETABLE_LEN = 2048;
export const WAVETABLE_MASK = WAVETABLE_LEN - 1;

export const A440_KEY_VALUE = 69; //nice
export const A440_HZ = 440.0;
export const BREAKPOINT_FREQS_HZ = [
    (A440_HZ * Math.pow(2, (21 - A440_KEY_VALUE) / 12)), //A0
    (A440_HZ * Math.pow(2, (33 - A440_KEY_VALUE) / 12)), //A1
    (A440_HZ * Math.pow(2, (45 - A440_KEY_VALUE) / 12)), //A2
    (A440_HZ * Math.pow(2, (57 - A440_KEY_VALUE) / 12)), //A3
    (A440_HZ * Math.pow(2, 0)), //A4
    (A440_HZ * Math.pow(2, (81 - A440_KEY_VALUE)/ 12)), //A5
    (A440_HZ * Math.pow(2, (93 - A440_KEY_VALUE)/ 12)), //A6
    (A440_HZ * Math.pow(2, (105 - A440_KEY_VALUE) / 12)), //A7
    (A440_HZ * Math.pow(2, (117 - A440_KEY_VALUE) / 12)), //A8 - not for actual use
];

export const TABLE_COUNT = BREAKPOINT_FREQS_HZ.length - 1;
