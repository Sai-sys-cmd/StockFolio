import { useEffect, useState } from "react";

export default function LoadingScreen({ error, onRetry }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);

  if (error) {
    return (
      <main className="loading-screen">
        <p role="alert">{error}</p>
        <button className="secondary-btn" onClick={onRetry}>Try Again</button>
      </main>
    );
  }

  return (
    <main className="loading-screen" role="status">
      <p>Loading...</p>
      {slow && <p className="hint">Waking up the server. It sleeps when nobody is using it, so this can take about a minute.</p>}
    </main>
  );
}
