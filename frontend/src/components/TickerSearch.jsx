import { useEffect, useId, useRef, useState } from "react";
import { searchTickers } from "../api.js";

// type "apple", get AAPL. follows the standard combobox pattern so arrow keys and screen readers work
export default function TickerSearch({ text, onType, onPick }) {
  const [results, setResults] = useState({ query: "", items: [] });
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const input = useRef(null);
  const listId = useId();

  const query = text.trim();
  const items = open && query && results.query ? results.items : [];

  // waits for a pause in typing before searching, no point looking up every single letter
  useEffect(() => {
    if (!open || !query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchTickers(query).then(
        (data) => !cancelled && setResults({ query, items: data.results }),
        () => {} // suggestions are a bonus, typing the exact ticker still works
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  const pick = (ticker) => {
    setOpen(false);
    setHighlighted(-1);
    onPick(ticker);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") setOpen(false);
    if (e.key === "Enter" && open && query) {
      e.preventDefault(); // choosing a stock shouldnt also place the order
      pick(items[highlighted]?.ticker ?? query);
    }
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move && items.length) {
      e.preventDefault();
      setHighlighted((highlighted + move + items.length) % items.length);
    }
  };

  return (
    <div className="search">
      <label htmlFor={`${listId}-input`}>Stock, fund or crypto</label>
      <input
        id={`${listId}-input`} ref={input} type="text" required placeholder="Try Apple or AAPL"
        role="combobox" aria-expanded={items.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
        autoComplete="off" autoCapitalize="off" spellCheck="false"
        value={text}
        onChange={(e) => {
          onType(e.target.value);
          setOpen(true);
          setHighlighted(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => open && query && pick(query)}
      />
      <ul id={listId} role="listbox" aria-label="Matches" hidden={items.length === 0}>
        {items.map((item, i) => (
          <li
            key={item.ticker} id={`${listId}-${i}`} role="option" aria-selected={i === highlighted}
            onPointerDown={(e) => {
              e.preventDefault(); // or the input loses focus and picks the half typed text first
              pick(item.ticker);
            }}
          >
            <strong>{item.ticker}</strong> {item.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
