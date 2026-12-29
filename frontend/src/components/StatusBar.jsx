const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });

export default function StatusBar({ market, updatedAt }) {
  return (
    <footer className="status">
      <p className={market.isOpen ? "open" : undefined}>
        {market.isOpen ? "Market open" : `Market closed until ${market.nextOpen}`}
      </p>
      {updatedAt && <p>Prices checked at {time.format(updatedAt)}</p>}
    </footer>
  );
}
