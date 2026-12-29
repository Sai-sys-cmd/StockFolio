import { useCallback, useState } from "react";

// how wide an element is right now, svg needs real numbers to draw crisp lines at any size
export function useWidth() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((node) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
