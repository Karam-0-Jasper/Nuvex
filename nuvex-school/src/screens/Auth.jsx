import { useState } from "react";
import { supabase } from "../supabase.js";
import { friendly } from "../db.js";
import { APP_NAME } from "../config.js";

export default function Auth() {
  const [mode, setMode] = useState("in"); // in | up | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
        if (error) throw error;
        setMsg("If that email has a login, a reset link is on its way. Open it on this phone.");
      } else if (mode === "up") {
        if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) setMsg("Almost done: open the link we just emailed you, then come back and sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e2) { setErr(friendly(e2)); }
    setBusy(false);
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <div className="auth-logo" aria-hidden="true">N</div>
        <h1>{APP_NAME}</h1>
        <p className="sub">Run your whole school without paper.</p>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={mode !== "up"} className={"tab" + (mode !== "up" ? " is-on" : "")} onClick={() => { setMode("in"); setErr(""); setMsg(""); }}>Staff sign in</button>
          <button role="tab" aria-selected={mode === "up"} className={"tab" + (mode === "up" ? " is-on" : "")} onClick={() => { setMode("up"); setErr(""); setMsg(""); }}>Create a login</button>
        </div>
        <form className="form" onSubmit={submit}>
          <label className="field"><span className="field-l">Email</span>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {mode !== "forgot" ? (
            <label className="field"><span className="field-l">Password</span>
              <input type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
              {mode === "up" ? <span className="field-h">At least 8 characters. After this you set up your school, or join one with a code.</span> : null}</label>
          ) : null}
          {err ? <p className="err" role="alert">{err}</p> : null}
          {msg ? <p className="ok" role="status">{msg}</p> : null}
          <button className="btn pri big" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : mode === "up" ? "Create login" : "Email me a reset link"}</button>
          {mode === "in" ? <button type="button" className="link" onClick={() => setMode("forgot")}>Forgot your password?</button> : null}
          {mode === "forgot" ? <button type="button" className="link" onClick={() => setMode("in")}>Back to sign in</button> : null}
        </form>
      </div>
      <nav className="auth-links" aria-label="Without a staff login">
        <a href="#/portal">Student or parent? Open the portal</a>
        <a href="#/apply">Apply to a school</a>
        <a href="#/verify">Check that a document is real</a>
      </nav>
    </main>
  );
}

export function NewPassword({ onDone }) {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (password.length < 8) return setErr("Use a password of at least 8 characters.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setErr(friendly(error)); else onDone();
  }
  return (
    <main className="auth"><div className="auth-card">
      <h1>Choose a new password</h1>
      <form className="form" onSubmit={submit}>
        <label className="field"><span className="field-l">New password</span>
          <input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri big" disabled={busy}>Save password</button>
      </form>
    </div></main>
  );
}
