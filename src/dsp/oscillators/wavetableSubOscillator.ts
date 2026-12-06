import type { Wavetable } from "../wavetable/wavetable";
import { getWavetable } from "../wavetable/wavetableBank";
import { Waveform, type SubWaveform } from "../../shared/enums";

export class WavetableSubOscillator {
    private table: Wavetable;
    private division: number = 2;

    constructor() {
        this.table = getWavetable(Waveform.Square)!;
    }

    setWaveform(waveform: SubWaveform) {
        const table = getWavetable(waveform)
        if (table) {
            this.table = table;
        }
    }

    setDivision(division: number) {
        this.division = division;
    }

    readAt(rawUnwrappedPhase: number, rawFrequencyHz:number) {
        return this.table.get((rawUnwrappedPhase % this.division) / this.division, rawFrequencyHz / this.division);
    }
}