import { useState } from "react";

// every form here does the same dance: block double clicks while its working, show the error if it fails
export function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return { submit, busy, error, clearError: () => setError("") };
}
