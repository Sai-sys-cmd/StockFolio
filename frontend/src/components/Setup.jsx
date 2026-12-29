import { useState } from "react";
import { useSubmit } from "../useSubmit.js";
import Logo from "./Logo.jsx";

export default function Setup({ onStart }) {
  const [balance, setBalance] = useState("10000");
  const { submit, busy, error } = useSubmit(() => onStart(Number(balance)));

  return (
    <main className="setup-screen">
      <div className="setup-card">
        <div className="setup-logo"><Logo /></div>
        <p className="setup-subtitle">A simulated stock portfolio that runs on real, live market prices.</p>
        <ul className="setup-instructions">
          <li>Buy and sell mock holdings using prices pulled live from the market</li>
          <li>Track gain and loss, sector breakdown, and portfolio value over time</li>
          <li>Pick your own starting cash balance, you can only buy what you can actually afford</li>
          <li>Nothing here is real. No real money, no real trades, just live prices</li>
        </ul>
        <form className="setup-form" onSubmit={submit}>
          <label htmlFor="startingBalance">Starting cash balance</label>
          <input
            id="startingBalance" type="number" min="0.01" step="any" required placeholder="10000"
            value={balance} onChange={(e) => setBalance(e.target.value)}
          />
          <button type="submit" disabled={busy}>{busy ? "Setting up..." : "Get Started"}</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
