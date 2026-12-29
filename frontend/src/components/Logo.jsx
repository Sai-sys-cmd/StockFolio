const PIXELS = [" ### ", "#   #", "#    ", " ### ", "    #", "#   #", " ### "];

// an s on a ticker board: seven rows of five lights, some on and some off.
// public/favicon.svg is the same s without the unlit ones, they disappear at that size
export default function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 19 27" aria-hidden="true">
        {PIXELS.flatMap((row, y) =>
          [...row].map((light, x) => (
            <rect key={`${x}${y}`} x={x * 4} y={y * 4} width="3" height="3" className={light === "#" ? "lit" : undefined} />
          ))
        )}
      </svg>
      StockFolio
    </span>
  );
}
