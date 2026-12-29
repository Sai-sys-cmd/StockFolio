import { useState } from "react";
import { formatDollars, formatWholeDollars } from "../format.js";
import { useSubmit } from "../useSubmit.js";
import Backdrop from "./Backdrop.jsx";
import Logo from "./Logo.jsx";

const AMOUNTS = [1000, 10000, 100000];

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
          <fieldset className="amounts">
            <legend>How much do you want to start with?</legend>
            {AMOUNTS.map((value) => (
              <label key={value}>
                <input
                  type="radio" name="amount" className="visually-hidden"
                  checked={balance === String(value)} onChange={() => setBalance(String(value))}
                />
                {formatWholeDollars(value)}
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
            <button type="submit" className="primary buy" disabled={start.busy}>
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
      <Backdrop height={240} />
    </main>
  );
}
