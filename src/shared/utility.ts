export function remap(value:number, oldMin:number, oldMax:number, newMin:number, newMax:number) {
    return ((value - oldMin) / (oldMax - oldMin)) * (newMax - newMin) + newMin;
}

export const clamp = (val: number, min: number, max:number) => Math.min(Math.max(val, min), max);
