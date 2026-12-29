import { useEffect, useState } from "react";
import { getHistory } from "./api.js";

// price history for one ticker, or the whole portfolio if ticker is null. keeps showing the old
// range until the new one arrives, so the chart morphs instead of blinking
export function useHistory(ticker, range, refreshKey) {
  const [state, setState] = useState({ points: [], sparklines: {}, missing: [], range, error: "" });
  const [loadedFor, setLoadedFor] = useState(null);

  useEffect(() => {
    let cancelled = false; // clicking through ranges fast can bring the answers back out of order
    getHistory(ticker, range)
      .then(
        (data) => !cancelled && setState({ ...data, range, error: "" }),
        (err) => !cancelled && setState((old) => ({ ...old, error: err.message }))
      )
      .finally(() => !cancelled && setLoadedFor(range));
    return () => {
      cancelled = true;
    };
  }, [ticker, range, refreshKey]);

  return { ...state, loading: loadedFor !== range };
}
