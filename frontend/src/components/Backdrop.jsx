import { resample } from "../plot.js";
import { useWidth } from "../useWidth.js";
import Plot from "./Plot.jsx";

// climbs overall but takes its time about it, like the real thing
const SHAPE = resample(
  Array.from({ length: 90 }, (_, i) => 0.16 + i / 150 + 0.07 * Math.sin(i / 5) + 0.05 * Math.sin(i / 2.3) + 0.03 * Math.sin(i * 1.7))
);

// a chart with no data in it, for before theres anything to draw
export default function Backdrop({ height }) {
  const [box, width] = useWidth();
  return (
    <div ref={box} className="backdrop" style={{ height }} aria-hidden="true">
      {width > 0 && <svg width={width} height={height}><Plot shape={SHAPE} width={width} height={height} /></svg>}
    </div>
  );
}
