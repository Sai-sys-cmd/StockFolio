// the maths behind the engraved lines, components/Engraving.jsx does the drawing

export const LINES = 24;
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

// line 0 is the real data. each line under it is a bit less like the data and a bit more like a slow
// wave at the bottom, which is what makes it look engraved
export function drawLine(shape, depth, width, height) {
  let d = "";
  for (let i = 0; i < SAMPLES; i++) {
    const x = i / (SAMPLES - 1);
    const top = height * (1 - shape[i]);
    const bottom = height * (0.95 + 0.04 * Math.sin(x * 13 + 1));
    d += `${i ? "L" : "M"}${(x * width).toFixed(1)} ${(top + (bottom - top) * depth ** 0.85).toFixed(1)}`;
  }
  return d;
}

// amount goes from 0 (all from) to 1 (all to)
export const mix = (from, to, amount) => to.map((v, i) => from[i] + (v - from[i]) * amount);
