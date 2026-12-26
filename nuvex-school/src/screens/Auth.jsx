import { useState } from "react";
import { supabase } from "../supabase.js";
import { friendly } from "../db.js";
import { APP_NAME } from "../config.js";
import { SAMPLE_SCHOOL, Thumb } from "../gallery.jsx";
import { Icon } from "../ui.jsx";
import { cleanCode, loginEmail, staffLogin } from "../codes.js";
import { groupCode } from "../util.js";

export default function Auth({ code: given = "" }) {
  const [mode, setMode] = useState(given ? "code" : "in"); // in | code (first time, with the school's code) | up | forgot
  const [email, setEmail] = useState("");
  const [code, setCode] = useState(given ? groupCode(cleanCode(given)) : "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      if (mode === "forgot") {
        if (!email.includes("@")) throw new Error("You sign in with a code, so ask your school's administrator for a new password.");
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
        if (error) throw error;
        setMsg("If that email has a login, a reset link is on its way. Open it on this phone.");
      } else if (mode === "code") {
        if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
        const enter = () => supabase.auth.signInWithPassword({ email: loginEmail(cleanCode(code)), password });
        try {
          await staffLogin({ action: "claim", code, password });
        } catch (no) { if ((await enter()).error) throw no; } // someone opening their link again just signs in
        const { error } = await enter();
        if (error) throw error;
        location.hash = "#/";
      } else if (mode === "up") {
        if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) setMsg("Almost done: open the link we just emailed you, then come back and sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(email), password });
        if (error) throw error;
      }
    } catch (e2) { setErr(friendly(e2)); }
    setBusy(false);
  }

  return (
    <main className="auth">
      <div className="auth-desk" aria-hidden="true">
        <div className="auth-papers">
          {[["report_card", 14], ["admission", 13], ["id_card", 8]].map(([type, design]) => <span key={type}><Thumb school={SAMPLE_SCHOOL} type={type} design={design} /></span>)}
        </div>
      </div>
      <div className="auth-card">
        <div><h1>{APP_NAME}</h1><p className="sub">Marks, fees, report cards and records for your school.</p></div>
        <div className="tabs" role="tablist">
          {[["in", "Sign in"], ["code", "I have a code"], ["up", "New school"]].map(([k, label]) => { const on = k === (mode === "forgot" ? "in" : mode); return <button key={k} role="tab" aria-selected={on} className={"tab" + (on ? " is-on" : "")} onClick={() => { setMode(k); setErr(""); setMsg(""); }}>{label}</button>; })}
        </div>
        <form className="form" onSubmit={submit}>
          {mode === "code" ? <p className="note full">First time here? Your school gave you a code. Type it and choose your own password. After that, sign in with the code and your password.</p> : null}
          {mode === "code" ? (
            <label className="field"><span className="field-l">Code from your school</span>
              <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="username" placeholder="ABCD-2345" maxLength={12} /></label>
          ) : (
            <label className="field"><span className="field-l">{mode === "in" ? "Email or code" : "Email"}</span>
              <input type={mode === "up" ? "email" : "text"} inputMode={mode === "up" ? "email" : undefined} autoCapitalize="none" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          )}
          {mode !== "forgot" ? (
            <label className="field"><span className="field-l">{mode === "code" ? "Choose a password" : "Password"}</span>
              <input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
              {mode === "up" ? <span className="field-h">At least 8 characters. After this you set up your school.</span> : mode === "code" ? <span className="field-h">At least 8 characters. Only you know it.</span> : null}</label>
          ) : null}
          {err ? <p className="err" role="alert">{err}</p> : null}
          {msg ? <p className="ok" role="status">{msg}</p> : null}
          <button className="btn pri big" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : mode === "code" ? "Open my profile" : mode === "up" ? "Create login" : "Email me a reset link"}</button>
          {mode === "in" ? <button type="button" className="link" onClick={() => setMode("forgot")}>Forgot your password?</button> : null}
          {mode === "forgot" ? <button type="button" className="link" onClick={() => setMode("in")}>Back to sign in</button> : null}
        </form>
        <nav aria-label="Without a staff login">
          <ul className="auth-links" role="list">
            {[["portal", "Student or parent? Open the portal"], ["apply", "Apply to a school"], ["verify", "Check that a document is real"]].map(([to, text]) => <li key={to}><a href={"#/" + to}>{text}<Icon name="next" size={18} /></a></li>)}
          </ul>
        </nav>
      </div>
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
