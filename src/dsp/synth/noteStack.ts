const SIZE = 10;
const MAX_IDX = SIZE - 1;
const EMPTY = -1;

export class NoteStack {
    private items: Float64Array = new Float64Array(SIZE);
    private top: number = EMPTY;

    push(frequency: number) {
        if (this.top == MAX_IDX) {
            // drop oldest note
            for (let i = 0; i < MAX_IDX; i++) {
                this.items[i] = this.items[i + 1];
            }
        }
        else {
            this.top++;
        }

        this.items[this.top] = frequency;
    }

    pop() {
        if (this.top !== EMPTY) {
            return this.items[this.top--];
        }
        return null;
    }

    remove(frequency: number) {
        if (this.top === EMPTY) {
            return;
        }

        let noteIdx = EMPTY;
        for (let i = 0; i <= this.top; i++) {
            if (this.items[i] == frequency) {
                noteIdx = i;
                break;
            }
        }

        if (noteIdx === EMPTY) {
            return;
        }

        for (let i = noteIdx; i < this.top; i++) {
            this.items[i] = this.items[i + 1];
        }

        this.items[this.top--] = EMPTY;
    }

    isEmpty() {
        return this.top === EMPTY;
    }
};