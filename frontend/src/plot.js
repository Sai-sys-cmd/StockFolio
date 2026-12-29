// the maths behind the charts, components/Plot.jsx does the drawing

const SAMPLES = 240;

export const FLAT = Array(SAMPLES).fill(0.14);

// stretches or squeezes any list of numbers to the same length, so any two shapes can morph into each other
export function resample(values) {
  if (values.length === 1) return Array(SAMPLES).fill(values[0]);
  return Array.from({ length: SAMPLES }, (_, i) => {
    const at = (i / (SAMPLES - 1)) * (values.length - 1);
    const left = Math.floor(at);
    const right = Math.min(left + 1, values.length - 1);
    return values[left] + (values[right] - values[left]) * (at - left);
  });
}

export const drawLine = (shape, width, height) =>
  shape.map((v, i) => `${i ? "L" : "M"}${((i / (SAMPLES - 1)) * width).toFixed(1)} ${(height * (1 - v)).toFixed(1)}`).join("");

// amount goes from 0 (all from) to 1 (all to)
export const mix = (from, to, amount) => to.map((v, i) => from[i] + (v - from[i]) * amount);
