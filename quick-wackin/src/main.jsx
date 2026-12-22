import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/anton/latin-400.css";
import "@fontsource/knewave/latin-400.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "./styles.css";
import App from "./App.jsx";

// Customers never download the staff pages or their login library.
const Staff = lazy(() => import("./staff/Staff.jsx"));

function Root() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onHash = () => setHash(location.hash);
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return hash === "#staff" || hash === "#kitchen"
    ? <Suspense fallback={<p className="loading">Opening the staff pages…</p>}><Staff /></Suspense>
    : <App />;
}

createRoot(document.getElementById("root")).render(<StrictMode><Root /></StrictMode>);

if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
