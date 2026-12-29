// an s made of three parallel lines, cut the same way as the engraving on a banknote.
// the tab icon in public/favicon.svg is the same shape with two thicker lines, three turn to mush that small
export default function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="var(--field-ink)" />
        <g fill="none" stroke="var(--field)" strokeWidth="1.65">
          <path d="M18.3 11.1A2.3 2.3 0 1 0 16 13.4A7.5 7.5 0 1 1 8.5 20.9" />
          <path d="M20.9 11.1A4.9 4.9 0 1 0 16 16A4.9 4.9 0 1 1 11.1 20.9" />
          <path d="M23.5 11.1A7.5 7.5 0 1 0 16 18.6A2.3 2.3 0 1 1 13.7 20.9" />
        </g>
      </svg>
      StockFolio
    </span>
  );
}
