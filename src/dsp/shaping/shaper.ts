// Stages a ShapedOscillator can run inside its oversampled loop.
// Implementations own their settings; the processor updates them (k-rate per block,
// a-rate per sample) and the oscillator only calls apply().

// phase [0, 1) -> phase [0, 1)
export interface PhaseShaper {
    apply(phase: number): number;
}

// sample -> sample
export interface SampleShaper {
    apply(sample: number): number;
}
