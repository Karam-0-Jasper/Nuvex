// Pages anyone can open without a staff login: apply to a school, and check that a document is real.
import { useEffect, useState } from "react";
import { rpc } from "../db.js";
import { APP_LOOK, applyTheme } from "../themes.js";
import { go, groupCode, longDate } from "../util.js";

export function useSchoolCard(code) {
  const [card, setCard] = useState(code ? undefined : null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!code) { setCard(null); applyTheme(APP_LOOK, undefined, { pure: true }); return; }
    let live = true;
    setCard(undefined); setErr("");
    rpc("school_public", { p_code: code }).then((c) => { if (!live) return; setCard(c); if (c) applyTheme(c.theme); }).catch((e) => live && (setErr(e.message), setCard(null)));
    return () => { live = false; };
  }, [code]);
  return { card, err };
}

export function SchoolHead({ card }) {
  return (
    <header className="pub-head">
      {card.logo ? <img src={card.logo} alt="" /> : null}
      <div><b>{card.name}</b>{card.motto ? <span>{card.motto}</span> : null}</div>
    </header>
  );
}

/** Ask for the school code when the link didn't include it. */
export function CodeAsk({ title, path, err }) {
  const [code, setCode] = useState("");
  return (
    <main className="auth"><div className="auth-card">
      <h1>{title}</h1>
      <form className="form" onSubmit={(e) => { e.preventDefault(); go(`${path}/${code.trim().toLowerCase()}`); }}>
        <label className="field"><span className="field-l">School code</span><input required autoCapitalize="none" value={code} onChange={(e) => setCode(e.target.value)} />
          <span className="field-h">The school gives you this short code, for example “lake-high”.</span></label>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri big">Continue</button>
      </form>
      <a className="link" href="#/">Staff sign in</a>
    </div></main>
  );
}

const APPLY_FIELDS = [
  ["name", "Full name of the student", "text", true], ["gender", "Gender", "gender"], ["dob", "Date of birth", "date"],
  ["applying_for", "Class or programme you are applying for", "level"], ["phone", "Student's phone", "tel"], ["address", "Home address", "text"],
  ["guardian", "Parent or guardian's name", "text"], ["guardian_phone", "Parent or guardian's phone", "tel", true],
  ["prev_school", "Previous school", "text"], ["note", "Anything else the school should know", "textarea"],
];

export function Apply({ code }) {
  const { card, err } = useSchoolCard(code);
  const [v, setV] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ref, setRef] = useState("");
  const [check, setCheck] = useState("");
  const [status, setStatus] = useState(null);
  if (!code) return <CodeAsk title="Apply to a school" path="apply" />;
  if (card === undefined) return <main className="center"><p className="note">Loading…</p></main>;
  if (!card) return <CodeAsk title="Apply to a school" path="apply" err={err || "No school has that code. Check it and try again."} />;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try { setRef(await rpc("submit_application", { p_code: code, p: v })); } catch (e2) { setError(e2.message); }
    setBusy(false);
  }
  async function look(e) {
    e.preventDefault(); setError("");
    try { const s = await rpc("application_status", { p_code: code, p_ref: check }); setStatus(s || "none"); } catch (e2) { setError(e2.message); }
  }
  const words = { pending: "is being looked at. Please check again later.", accepted: "has been ACCEPTED. Congratulations! Contact the school to register.", rejected: "was not successful this time." };
  return (
    <main className="pub">
      <SchoolHead card={card} />
      {!card.admissions_on ? <p className="note warn">This school is not taking applications online right now. Please contact the school directly.</p> : ref ? (
        <div className="pinbox">
          <span>Application sent. Your reference number is</span><b>{groupCode(ref)}</b>
          <small>Write it down or take a screenshot. Use it below to check whether you have been accepted.</small>
        </div>
      ) : (
        <form className="form card" onSubmit={submit}>
          <h1>Apply to {card.name}</h1>
          {APPLY_FIELDS.map(([k, label, type, req]) => (
            <label key={k} className="field"><span className="field-l">{label}{req ? " *" : ""}</span>
              {type === "gender" ? <select value={v[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })}><option value="">—</option><option value="m">Male</option><option value="f">Female</option></select>
                : type === "level" && card.levels.length ? <select value={v[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })}><option value="">—</option>{card.levels.map((l) => <option key={l}>{l}</option>)}</select>
                : type === "textarea" ? <textarea rows={3} maxLength={1000} value={v[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
                : <input type={type === "level" ? "text" : type} required={req} maxLength={160} value={v[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
            </label>
          ))}
          <p className="field-h">The school uses these details only to decide on this application.</p>
          {error ? <p className="err" role="alert">{error}</p> : null}
          <button className="btn pri big" disabled={busy}>{busy ? "Sending…" : "Send application"}</button>
        </form>
      )}
      <form className="form card" onSubmit={look}>
        <h2>Already applied?</h2>
        <label className="field"><span className="field-l">Reference number</span><input required value={check} onChange={(e) => { setCheck(e.target.value.toUpperCase()); setStatus(null); }} autoCapitalize="characters" /></label>
        <button className="btn">Check my application</button>
        {status === "none" ? <p className="err">No application with that reference at this school.</p> : status ? <p className={status.status === "accepted" ? "ok" : "note"} role="status">The application for <b>{status.name}</b> {words[status.status]}</p> : null}
      </form>
    </main>
  );
}

export function Verify({ code }) {
  const [text, setText] = useState((code || "").toUpperCase());
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function check(c) {
    setBusy(true); setErr(""); setRes(null);
    try { setRes((await rpc("verify_document", { p_code: c })) || "none"); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useEffect(() => { applyTheme(APP_LOOK, undefined, { pure: true }); if (code) check(code); }, [code]);
  return (
    <main className="auth"><div className="auth-card">
      <h1>Is this document real?</h1>
      <p className="sub">Type the check code printed at the bottom of a report card, transcript, certificate or letter.</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); check(text); }}>
        <label className="field"><span className="field-l">Check code</span><input required value={text} onChange={(e) => setText(e.target.value.toUpperCase())} autoCapitalize="characters" placeholder="ABCD-EFGH-JKLM" /></label>
        <button className="btn pri big" disabled={busy}>{busy ? "Checking…" : "Check"}</button>
      </form>
      {err ? <p className="err" role="alert">{err}</p> : null}
      {res === "none" ? <div className="verdict bad" role="status"><b>Not found</b><span>No school issued a document with this code. The paper may be fake, or the code was typed wrongly.</span></div> : null}
      {res && res !== "none" ? (
        <div className={"verdict " + (res.revoked ? "bad" : "good")} role="status">
          <b>{res.revoked ? "Cancelled by the school" : "Real document"}</b>
          <span>{res.title} for <b>{res.person}</b>, issued by {res.school} on {longDate(res.issued)} (no. {res.serial}).</span>
          {res.revoked ? <span>The school has cancelled this document. It should not be accepted.</span> : <span>Make sure the name and details on the paper match exactly.</span>}
        </div>
      ) : null}
      <a className="link" href="#/">Back</a>
    </div></main>
  );
}
