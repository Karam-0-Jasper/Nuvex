import { useState } from "react";
import { supabase } from "./supabase.js";
import { APP_NAME, TAGLINE } from "./config.js";
import { PIN_PATTERN, pinToPassword } from "./pin.js";
import Aperture from "./Aperture.jsx";

function friendly(error) {
  const m = error?.message || String(error);
  if (/database error saving new user|PACE_NOT_ON_TEAM/i.test(m)) return "This email isn't on the team list. Ask Jac to add you, using this exact email.";
  if (/invalid login credentials/i.test(m)) return "Wrong email or PIN.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you.";
  if (/rate limit|too many/i.test(m)) return "Too many tries. Wait a few minutes and try again.";
  return m;
}

function PinInput({ label, value, onChange, autoComplete }) {
  return (
    <label>{label}
      <input className="pin" type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} required
        autoComplete={autoComplete} placeholder="••••" value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))} />
    </label>
  );
}

export default function Login({ recovery, onRecovered }) {
  const [mode, setMode] = useState(recovery ? "newpin" : "signin"); // signin | signup | reset | newpin
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { kind: "error" | "ok", text }

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    const addr = email.trim().toLowerCase();
    if (mode !== "reset" && !PIN_PATTERN.test(pin)) return setMsg({ kind: "error", text: "Your PIN is 4 numbers." });
    if ((mode === "signup" || mode === "newpin") && pin !== pin2) return setMsg({ kind: "error", text: "The two PINs don't match." });
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: addr, password: pinToPassword(pin) });
        if (error) throw error;
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email: addr, password: pinToPassword(pin), options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        setMsg({ kind: "ok", text: "Account created. Open the email we sent and tap the link, then sign in with your PIN." });
        setMode("signin");
        setPin(""); setPin2("");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ kind: "ok", text: "If that email is on the team, a link to choose a new PIN is on its way." });
      } else {
        const { error } = await supabase.auth.updateUser({ password: pinToPassword(pin) });
        if (error) throw error;
        onRecovered();
      }
    } catch (err) {
      setMsg({ kind: "error", text: friendly(err) });
    } finally {
      setBusy(false);
    }
  }

  const titles = { signin: "Sign in", signup: "Create your account", reset: "Forgot your PIN?", newpin: "Choose a new PIN" };
  return (
    <main className="login">
      <section className="hero login-hero">
        <Aperture className="hero-art" />
        <p className="hero-kicker">Work log &amp; archive</p>
        <h1 className="wordmark">{APP_NAME}</h1>
        <p className="tagline">{TAGLINE}</p>
      </section>
      <form onSubmit={submit} className="card stack login-card">
        <h2>{titles[mode]}</h2>
        {mode === "signup" && <p className="muted small">Use the email Jac added for you, and pick a 4-number PIN you'll remember.</p>}
        {mode !== "newpin" && (
          <label>Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {mode !== "reset" && (
          <PinInput label={mode === "signin" ? "PIN" : "New PIN (4 numbers)"} value={pin} onChange={setPin}
            autoComplete={mode === "signin" ? "current-password" : "new-password"} />
        )}
        {(mode === "signup" || mode === "newpin") && <PinInput label="Type the PIN again" value={pin2} onChange={setPin2} autoComplete="new-password" />}
        {msg && <p className={msg.kind === "error" ? "error" : "ok"} role="status">{msg.text}</p>}
        <button className="btn primary big" disabled={busy}>{busy ? "Please wait…" : titles[mode]}</button>
        {mode === "signin" && (
          <div className="row between small">
            <button type="button" className="link" onClick={() => { setMode("signup"); setMsg(null); }}>First time? Create account</button>
            <button type="button" className="link" onClick={() => { setMode("reset"); setMsg(null); }}>Forgot PIN</button>
          </div>
        )}
        {(mode === "signup" || mode === "reset") && (
          <button type="button" className="link small" onClick={() => { setMode("signin"); setMsg(null); }}>Back to sign in</button>
        )}
      </form>
    </main>
  );
}
