import { useState } from "react";
import { supabase } from "../supabase.js";
import { rpc } from "../db.js";

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

export default function Onboard({ email, onDone, canCancel, onCancel }) {
  const [mode, setMode] = useState("new");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [kind, setKind] = useState("high");
  const [myName, setMyName] = useState("");
  const [join, setJoin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      if (mode === "new") {
        const c = (codeTouched ? code : slug(name)).trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(c)) throw new Error("The school code needs 3 to 30 small letters, numbers or dashes.");
        onDone(await rpc("create_school", { p_name: name, p_code: c, p_kind: kind, p_my_name: myName }));
      } else {
        onDone(await rpc("join_school", { p_code: join }));
      }
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }

  return (
    <main className="auth"><div className="auth-card">
      <h1>{mode === "new" ? "Set up your school" : "Join your school"}</h1>
      <p className="sub">Signed in as {email}</p>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === "new"} className={"tab" + (mode === "new" ? " is-on" : "")} onClick={() => setMode("new")}>New school</button>
        <button role="tab" aria-selected={mode === "join"} className={"tab" + (mode === "join" ? " is-on" : "")} onClick={() => setMode("join")}>I have a join code</button>
      </div>
      <form className="form" onSubmit={submit}>
        {mode === "new" ? (
          <>
            <label className="field"><span className="field-l">School name</span>
              <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="field"><span className="field-l">School code</span>
              <input required value={codeTouched ? code : slug(name)} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toLowerCase()); }} autoCapitalize="none" />
              <span className="field-h">Students, parents and applicants type this to find your school. Small letters, numbers and dashes.</span></label>
            <label className="field"><span className="field-l">Kind of school</span>
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="high">High school (marking periods and semester exams)</option>
                <option value="university">University or college (courses, credits and GPA)</option>
              </select></label>
            <label className="field"><span className="field-l">Your name</span>
              <input required maxLength={120} value={myName} onChange={(e) => setMyName(e.target.value)} autoComplete="name" />
              <span className="field-h">You become the administrator. You can add other staff after this.</span></label>
          </>
        ) : (
          <label className="field"><span className="field-l">Join code</span>
            <input required value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
            <span className="field-h">Your school's administrator gives you this 8-letter code. It works once.</span></label>
        )}
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri big" disabled={busy}>{busy ? "Please wait…" : mode === "new" ? "Set up school" : "Join school"}</button>
        {canCancel ? <button type="button" className="link" onClick={onCancel}>Cancel</button> : <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>}
      </form>
    </div></main>
  );
}
