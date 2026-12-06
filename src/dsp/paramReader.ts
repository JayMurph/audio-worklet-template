import type { ParamSpec } from "../shared/params";

// Value of an AudioParam array at `frame`. The browser hands over a length-1 array
// when the value is constant for the whole block, and a full block otherwise.
export function valueAt(values: Float32Array, frame: number): number {
    return values.length !== 1 ? values[frame] : values[0];
}

// Typed access to the `parameters` record that process() receives, keyed by ParamSpec
// instead of string names. Create once and call setBlock() at the top of every process().
// It never allocates, so it's safe on the audio thread.
export class ParamReader {
    private params: Record<string, Float32Array> = {};

    setBlock(parameters: Record<string, Float32Array>) {
        this.params = parameters;
    }

    // Raw array, for hot loops that want to skip the name lookup.
    array(spec: ParamSpec): Float32Array {
        return this.params[spec.name];
    }

    // k-rate value (first sample of the block).
    k(spec: ParamSpec): number {
        return this.params[spec.name][0];
    }

    // a-rate value at `frame`.
    a(spec: ParamSpec, frame: number): number {
        return valueAt(this.params[spec.name], frame);
    }

    // Checkbox: 0 / 1.
    bool(spec: ParamSpec): boolean {
        return this.params[spec.name][0] >= 0.5;
    }

    // Rounded whole number (octaves, semitones, divisions).
    int(spec: ParamSpec): number {
        return Math.round(this.params[spec.name][0]);
    }

    // <select> index as an enum value. Unchecked cast, like casting an int to an enum in C#,
    // so the receiving switch keeps a default branch.
    index<T extends number>(spec: ParamSpec): T {
        return Math.floor(this.params[spec.name][0]) as T;
    }
}
