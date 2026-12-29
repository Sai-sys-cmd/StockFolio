import { useEffect, useState } from "react";
import Backdrop from "./Backdrop.jsx";
import Logo from "./Logo.jsx";

export default function LoadingScreen({ error, onRetry }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="setup loading-screen">
      <div className="wrap">
        <Logo />
        {error ? (
          <>
            <p className="lead" role="alert">{error}</p>
            <button type="button" className="primary" onClick={onRetry}>Try again</button>
          </>
        ) : (
          <p className="lead cursor" role="status">
            {slow
              ? "Waking up the server. It sleeps when nobody is using it, so this can take about a minute."
              : "Opening your portfolio"}
          </p>
        )}
      </div>
      <Backdrop height={240} />
    </main>
  );
}
