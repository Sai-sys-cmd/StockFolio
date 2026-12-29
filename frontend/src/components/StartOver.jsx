import { useSubmit } from "../useSubmit.js";
import Dialog from "./Dialog.jsx";

export default function StartOver({ onReset, onClose }) {
  const { submit, busy, error } = useSubmit(onReset);
  return (
    <Dialog title="Start over" className="small" onClose={onClose}>
      <h2>Start over?</h2>
      <p>This deletes your cash, every holding, your watchlist and your whole activity list. It can&apos;t be undone.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="danger" onClick={submit} disabled={busy}>{busy ? "Deleting" : "Delete everything"}</button>
        <button type="button" className="secondary" onClick={onClose}>Keep my portfolio</button>
      </div>
    </Dialog>
  );
}
