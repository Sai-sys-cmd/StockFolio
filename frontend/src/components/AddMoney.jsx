import { useState } from "react";
import { formatWholeDollars } from "../format.js";
import { useSubmit } from "../useSubmit.js";
import Dialog from "./Dialog.jsx";

export default function AddMoney({ onDeposit, onClose }) {
  const [amount, setAmount] = useState("1000");
  const { submit, busy, error } = useSubmit(async () => {
    await onDeposit(Number(amount));
    onClose();
  });

  return (
    <Dialog title="Add money" className="small" onClose={onClose}>
      <h2>Add money</h2>
      <form onSubmit={submit}>
        <div className="choices">
          {[500, 1000, 5000, 25000].map((n) => (
            <button key={n} type="button" aria-pressed={amount === String(n)} onClick={() => setAmount(String(n))}>
              {formatWholeDollars(n)}
            </button>
          ))}
        </div>
        <label className="field-label">
          Amount
          <input type="number" min="0.01" step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? "Adding" : "Add money"}</button>
      </form>
    </Dialog>
  );
}
