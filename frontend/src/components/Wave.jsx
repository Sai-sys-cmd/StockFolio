import { resample } from "../engraving.js";
import { useWidth } from "../useWidth.js";
import Engraving from "./Engraving.jsx";

const WAVE = resample(Array.from({ length: 60 }, (_, i) => 0.45 + 0.22 * Math.sin(i / 7) + 0.1 * Math.sin(i / 3.1)));

// the same engraving with no data in it, for before theres anything to draw
export default function Wave({ height }) {
  const [box, width] = useWidth();
  return (
    <div ref={box} className="wave" style={{ height }} aria-hidden="true">
      {width > 0 && <svg width={width} height={height}><Engraving shape={WAVE} width={width} height={height} /></svg>}
    </div>
  );
}
