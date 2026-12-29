import { useState } from "react";
import { formatDollars, formatWholeDollars } from "../format.js";
import { useSubmit } from "../useSubmit.js";
import Logo from "./Logo.jsx";
import Rosette from "./Rosette.jsx";
import Wave from "./Wave.jsx";

const NOTES = [
  { value: 1000, petals: 5 },
  { value: 10000, petals: 8 },
  { value: 100000, petals: 13 },
];

export default function Setup({ onStart, onSample }) {
  const [balance, setBalance] = useState("10000");
  const start = useSubmit(() => onStart(Number(balance)));
  const sample = useSubmit(onSample);
  const amount = Number(balance);

  return (
    <main className="setup">
      <div className="wrap">
        <Logo />
        <h1>Real prices, pretend money.</h1>
        <p className="lead">
          Buy and sell stocks, funds and crypto at what they cost right now, and find out how you would have done.
        </p>

        <form onSubmit={start.submit}>
          <fieldset className="notes">
            <legend>How much do you want to start with?</legend>
            {NOTES.map(({ value, petals }) => (
              <label key={value} className="note">
                <input
                  type="radio" name="note" className="visually-hidden"
                  checked={balance === String(value)} onChange={() => setBalance(String(value))}
                />
                <Rosette petals={petals} />
                <span>{formatWholeDollars(value)}</span>
              </label>
            ))}
          </fieldset>
          <div className="actions">
            <label className="field-label">
              Or any other amount
              <input
                type="number" min="0.01" step="any" required
                value={balance} onChange={(e) => setBalance(e.target.value)}
              />
            </label>
            <button type="submit" className="primary" disabled={start.busy}>
              {start.busy ? "Setting up" : `Start with ${amount > 0 ? (amount % 1 ? formatDollars : formatWholeDollars)(amount) : "nothing"}`}
            </button>
            <button type="button" className="secondary" onClick={sample.submit} disabled={sample.busy}>
              {sample.busy ? "Setting up" : "Look around with a sample portfolio"}
            </button>
          </div>
          {(start.error || sample.error) && <p className="error" role="alert">{start.error || sample.error}</p>}
        </form>
        <p className="caption">No sign-up. This browser remembers your portfolio.</p>
      </div>
      <Wave height={140} />
    </main>
  );
}
