import { useLayoutEffect, useRef } from "react";
import { drawLine, FLAT, LINES, mix } from "../engraving.js";

const MORPH_MS = 800;

// shape and overlay are lists from resample(), 0 is the bottom and 1 is the top
export default function Engraving({ shape, overlay, width, height }) {
  const group = useRef(null);
  const overlayPath = useRef(null);
  const shown = useRef({ shape: FLAT, overlay: null }); // whats on screen right now, so a morph can start from it

  // a layout effect so closing a chart mid-morph stops it straight away. a normal effect cleans up a frame too late
  useLayoutEffect(() => {
    const from = shown.current;
    const draw = (amount) => {
      const now = { shape: mix(from.shape, shape, amount), overlay: overlay && mix(from.overlay || overlay, overlay, amount) };
      shown.current = now;
      [...group.current.children].forEach((path, i) => path.setAttribute("d", drawLine(now.shape, i / LINES, width, height)));
      if (now.overlay) overlayPath.current.setAttribute("d", drawLine(now.overlay, 0, width, height));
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
      <g ref={group} fill="none" stroke="var(--field-ink)" strokeLinejoin="round">
        {Array.from({ length: LINES + 1 }, (_, i) => (
          <path key={i} strokeWidth={i ? 1 : 2.75} opacity={i ? 0.8 - (i / LINES) * 0.5 : 1} />
        ))}
      </g>
      {overlay && (
        <path
          ref={overlayPath} fill="none" stroke="var(--field-compare)" strokeWidth="2.5"
          strokeDasharray="7 5" strokeLinejoin="round"
        />
      )}
    </>
  );
}
