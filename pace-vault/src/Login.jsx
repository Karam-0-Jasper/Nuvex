import { useState } from "react";
import { supabase } from "./supabase.js";
import { APP_NAME, COMPANY } from "./config.js";

function friendly(error) {
  const m = error?.message || String(error);
  if (/database error saving new user|PACE_NOT_ON_TEAM/i.test(m)) return "This email isn't on the team list. Ask Jac to add you, using this exact email.";
  if (/invalid login credentials/i.test(m)) return "Wrong email or password.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you.";
  if (/rate limit/i.test(m)) return "Too many tries. Wait a few minutes and try again.";
  return m;
}

export default function Login({ recovery, onRecovered }) {
  const [mode, setMode] = useState(recovery ? "newpass" : "signin"); // signin | signup | reset | newpass
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { kind: "error" | "ok", text }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const addr = email.trim().toLowerCase();
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email: addr, password, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        setMsg({ kind: "ok", text: "Account created. Check your email and tap the confirmation link, then sign in." });
        setMode("signin");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ kind: "ok", text: "If that email is on the team, a reset link is on its way." });
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onRecovered();
      }
    } catch (err) {
      setMsg({ kind: "error", text: friendly(err) });
    } finally {
      setBusy(false);
    }
  }

  const titles = { signin: "Sign in", signup: "Create your account", reset: "Reset password", newpass: "Choose a new password" };
  return (
    <main className="login">
      <div className="brand-mark" aria-hidden="true">PK</div>
      <h1>{APP_NAME}</h1>
      <p className="muted">{COMPANY} · work log & archive</p>
      <form onSubmit={submit} className="card stack">
        <h2>{titles[mode]}</h2>
        {mode === "signup" && <p className="muted small">Use the email Jac added for you on the team list.</p>}
        {mode !== "newpass" && (
          <label>Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {mode !== "reset" && (
          <label>{mode === "newpass" ? "New password" : "Password"}
            <input type="password" required minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {msg && <p className={msg.kind === "error" ? "error" : "ok"} role="status">{msg.text}</p>}
        <button className="btn primary" disabled={busy}>{busy ? "Please wait…" : titles[mode]}</button>
        {mode === "signin" && (
          <div className="row between small">
            <button type="button" className="link" onClick={() => setMode("signup")}>First time? Create account</button>
            <button type="button" className="link" onClick={() => setMode("reset")}>Forgot password</button>
          </div>
        )}
        {(mode === "signup" || mode === "reset") && (
          <button type="button" className="link small" onClick={() => setMode("signin")}>Back to sign in</button>
        )}
      </form>
    </main>
  );
}
