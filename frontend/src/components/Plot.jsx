import { useId, useLayoutEffect, useRef } from "react";
import { drawLine, FLAT, mix } from "../plot.js";

const MORPH_MS = 600;

// a line with a grid of dots lit up underneath it, like an old ticker board.
// shape and overlay are lists from resample(), 0 is the bottom and 1 is the top
export default function Plot({ shape, overlay, width, height }) {
  const line = useRef(null);
  const area = useRef(null);
  const overlayLine = useRef(null);
  const shown = useRef({ shape: FLAT, overlay: null }); // whats on screen right now, so a morph can start from it
  const id = useId();

  // a layout effect so closing a chart mid-morph stops it straight away. a normal effect cleans up a frame too late
  useLayoutEffect(() => {
    const from = shown.current;
    const draw = (amount) => {
      const now = { shape: mix(from.shape, shape, amount), overlay: overlay && mix(from.overlay || overlay, overlay, amount) };
      shown.current = now;
      const d = drawLine(now.shape, width, height);
      line.current.setAttribute("d", d);
      area.current.setAttribute("d", `${d}V${height}H0Z`);
      if (now.overlay) overlayLine.current.setAttribute("d", drawLine(now.overlay, width, height));
    };

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(1);
      return;
    }

    let frame;
    let start;
    const step = (time) => {
      start ??= time;
      const progress = Math.min((time - start) / MORPH_MS, 1);
      draw(1 - (1 - progress) ** 3);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    draw(0);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [shape, overlay, width, height]);

  return (
    <>
      <defs>
        <pattern id={`${id}dots`} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="2.5" height="2.5" fill="currentColor" />
        </pattern>
        <linearGradient id={`${id}fade`} x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.12" />
        </linearGradient>
        <mask id={`${id}mask`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
          <rect width={width} height={height} fill={`url("#${id}fade")`} />
        </mask>
      </defs>
      <path ref={area} fill={`url("#${id}dots")`} mask={`url("#${id}mask")`} />
      {overlay && (
        <path ref={overlayLine} fill="none" stroke="var(--index)" strokeWidth="1.5" strokeDasharray="5 4" strokeLinejoin="round" />
      )}
      <path ref={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </>
  );
}
