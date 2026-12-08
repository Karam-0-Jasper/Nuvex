// The student and parent portal: school code + student number + PIN. Read only (university students can also
// sign up for courses). The session key lives only on this phone.
import { useEffect, useMemo, useState } from "react";
import { rpc } from "../db.js";
import { averages, gpa } from "../grades.js";
import { DAYS, longDate, money } from "../util.js";
import { GradeTable } from "./Students.jsx";
import { CodeAsk, SchoolHead, useSchoolCard } from "./Public.jsx";
import { Empty, Tabs } from "../ui.jsx";
import { applyTheme } from "../themes.js";

const KEY = "ns.portal";
const getTok = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };

export default function Portal({ code }) {
  const [tok, setTok] = useState(getTok);
  if (tok && (!code || tok.code === code)) return <Inside tok={tok} onOut={() => { localStorage.removeItem(KEY); localStorage.removeItem(KEY + ".data"); setTok(null); }} />;
  return <Login code={code} onIn={(t) => { localStorage.setItem(KEY, JSON.stringify(t)); setTok(t); }} />;
}

function Login({ code, onIn }) {
  const { card, err } = useSchoolCard(code);
  const [no, setNo] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!code) return <CodeAsk title="Student and parent portal" path="portal" />;
  if (card === undefined) return <main className="center"><p className="note">Loading…</p></main>;
  if (!card) return <CodeAsk title="Student and parent portal" path="portal" err={err || "No school has that code."} />;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const t = await rpc("portal_login", { p_code: code, p_no: no, p_pin: pin });
      if (!t) throw new Error("That student number and PIN don't match. After 5 wrong tries the portal locks for 15 minutes.");
      onIn({ code, t });
    } catch (e2) { setError(e2.message); setBusy(false); }
  }
  return (
    <main className="pub">
      <SchoolHead card={card} />
      {!card.portal_on ? <p className="note warn">The portal is switched off for this school.</p> : (
        <form className="form card" onSubmit={submit}>
          <h1>Student and parent portal</h1>
          <label className="field"><span className="field-l">Student number</span><input required value={no} onChange={(e) => setNo(e.target.value)} autoCapitalize="characters" /></label>
          <label className="field"><span className="field-l">PIN</span><input required type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="current-password" />
            <span className="field-h">The 6-digit PIN comes from the school office.</span></label>
          {error ? <p className="err" role="alert">{error}</p> : null}
          <button className="btn pri big" disabled={busy}>{busy ? "Opening…" : "Open"}</button>
        </form>
      )}
      <a className="link" href="#/">Staff sign in</a>
    </main>
  );
}

function Inside({ tok, onOut }) {
  const [d, setD] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY + ".data")); } catch { return null; } });
  const [err, setErr] = useState("");
  const [stale, setStale] = useState(false);
  const [tab, setTab] = useState("grades");
  async function load() {
    try {
      const x = await rpc("portal_data", { p_token: tok.t });
      if (!x) return onOut(); // signed out (new PIN, expired, or portal switched off)
      setD(x); setStale(false); setErr("");
      try { localStorage.setItem(KEY + ".data", JSON.stringify(x)); } catch { /* full */ }
    } catch (e) { if (d) setStale(true); else setErr(e.message); }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) applyTheme(d.school.theme); }, [d?.school.theme]); // eslint-disable-line react-hooks/exhaustive-deps
  async function out() { try { await rpc("portal_logout", { p_token: tok.t }); } catch { /* offline: still forget it here */ } onOut(); }
  if (!d) return <main className="center"><p className="note">{err || "Loading…"}</p>{err ? <button className="btn" onClick={load}>Try again</button> : null}</main>;
  const uni = d.school.kind === "university";
  const tabs = [["grades", "Grades"], uni && ["courses", "Courses"], ["fees", "Fees"], ["attendance", "Attendance"], ["timetable", "Timetable"], ["notices", `Notices${d.notices.length ? ` (${d.notices.length})` : ""}`], d.documents.length && ["papers", "Papers"]].filter(Boolean);
  return (
    <main className="pub">
      <SchoolHead card={d.school} />
      <div className="card">
        <h1>{d.student.name}</h1>
        <p className="sub">{d.student.no}{d.class ? ` · ${d.class.name} · ${d.class.year}` : ""}</p>
      </div>
      {stale ? <p className="note warn">No connection: showing what was saved on this phone.</p> : null}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "grades" ? <PGrades d={d} /> : null}
      {tab === "courses" ? <PCourses d={d} tok={tok} reload={load} /> : null}
      {tab === "fees" ? <PFees d={d} /> : null}
      {tab === "attendance" ? <PAtt d={d} /> : null}
      {tab === "timetable" ? <PTime d={d} /> : null}
      {tab === "notices" ? (d.notices.length ? <ul className="list">{d.notices.map((n, i) => <li key={i}><div className="row col"><span className="row-t">{n.title}</span><span className="row-s">{longDate(n.day)}</span>{n.body ? <p className="pre">{n.body}</p> : null}</div></li>)}</ul> : <Empty>No notices.</Empty>) : null}
      {tab === "papers" ? <ul className="list">{d.documents.map((x) => <li key={x.code}><a className="row" href={`#/verify/${x.code}`}><span className="row-m"><span className="row-t">{x.title}</span><span className="row-s">Issued {longDate(x.day)}</span></span><span className="row-r">Check ›</span></a></li>)}</ul> : null}
      <div className="stack"><button className="btn ghost" onClick={load}>Refresh</button><button className="btn ghost" onClick={out}>Sign out of the portal</button></div>
    </main>
  );
}

function useRows(d, onlyRegistered) {
  return useMemo(() => {
    const map = {};
    for (const s of d.scores) (map[s.sub] ||= Array(8).fill(null))[s.per - 1] = s.v;
    return d.subjects.filter((s) => !onlyRegistered || s.registered).map((s) => ({ subject: s, arr: map[s.id] || [], avg: averages(map[s.id] || [], d.school.kind) }));
  }, [d, onlyRegistered]);
}

function PGrades({ d }) {
  const uni = d.school.kind === "university";
  const rows = useRows(d, uni);
  const g = uni ? gpa(rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits }))) : null;
  if (!rows.length) return <Empty>{uni ? "You haven't signed up for any courses yet (Courses tab)." : "No subjects yet."}</Empty>;
  return (
    <>
      {g != null ? <p className="note"><b>GPA this term: {g.toFixed(2)}</b></p> : null}
      <GradeTable rows={rows} kind={d.school.kind} pass={d.school.pass_mark} />
      <p className="note">Marks under {d.school.pass_mark} are in red. Averages appear once all the marks for that part are in.</p>
    </>
  );
}

function PCourses({ d, tok, reload }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const credits = d.subjects.filter((s) => s.registered).reduce((n, s) => n + Number(s.credits), 0);
  async function flip(s) {
    setBusy(s.id); setErr("");
    try { await rpc("portal_register", { p_token: tok.t, p_subject: s.id, p_on: !s.registered }); await reload(); } catch (e) { setErr(e.message); }
    setBusy("");
  }
  return (
    <>
      <p className="note">You are signed up for {credits} credit hours.</p>
      {err ? <p className="err" role="alert">{err}</p> : null}
      <ul className="list">{d.subjects.map((s) => (
        <li key={s.id}><div className="row"><span className="row-m"><span className="row-t">{s.name}</span><span className="row-s">{Number(s.credits)} credits{s.teacher ? ` · ${s.teacher}` : ""}</span></span>
          <button className={"btn" + (s.registered ? "" : " pri")} disabled={busy === s.id} onClick={() => flip(s)}>{s.registered ? "Drop" : "Sign up"}</button></div></li>
      ))}</ul>
    </>
  );
}

function PFees({ d }) {
  const cur = d.school.currency;
  const billed = [...d.fees.items, ...d.fees.adjustments].reduce((n, x) => n + Number(x.amount), 0);
  const paid = d.fees.payments.reduce((n, x) => n + Number(x.amount), 0);
  const bal = billed - paid;
  return (
    <>
      <div className={"balance" + (bal > 0 ? " owes" : "")}><span>{bal > 0 ? "Still owed" : bal < 0 ? "Paid ahead by" : "Fully paid"}</span><b>{money(Math.abs(bal), cur)}</b><small>Billed {money(billed, cur)}, paid {money(paid, cur)}</small></div>
      <h2 className="h">Billed</h2>
      <ul className="list">{[...d.fees.items, ...d.fees.adjustments].map((x, i) => <li key={i}><div className="row"><span className="row-m"><span className="row-t">{x.name}</span></span><span className="row-r">{money(x.amount, cur)}</span></div></li>)}</ul>
      <h2 className="h">Payments</h2>
      {d.fees.payments.length ? <ul className="list">{d.fees.payments.map((p, i) => <li key={i}><div className="row"><span className="row-m"><span className="row-t">{money(p.amount, cur)}</span><span className="row-s">Receipt {p.receipt} · {longDate(p.day)} · {p.method}</span></span></div></li>)}</ul> : <Empty>No payments yet.</Empty>}
    </>
  );
}

function PAtt({ d }) {
  const a = d.attendance;
  return (
    <>
      <ul className="stats"><li><div className="stat"><b>{a.p}</b><span>Present</span></div></li><li><div className="stat"><b>{a.a}</b><span>Absent</span></div></li><li><div className="stat"><b>{a.l}</b><span>Late</span></div></li><li><div className="stat"><b>{a.e}</b><span>Excused</span></div></li></ul>
      {a.missed.length ? <ul className="list">{a.missed.slice(0, 60).map((m) => <li key={m.day}><div className="row"><span className="row-m"><span className="row-t">{longDate(m.day)}</span></span><span className="row-r">{m.status === "a" ? "Absent" : "Late"}</span></div></li>)}</ul> : <Empty>No days missed. Well done.</Empty>}
    </>
  );
}

function PTime({ d }) {
  if (!d.timetable.length) return <Empty>No timetable yet.</Empty>;
  return DAYS.map((day, i) => {
    const rows = d.timetable.filter((t) => t.dow === i + 1);
    return rows.length ? <div key={day} className="block"><h2 className="h">{day}</h2><ul className="list">{rows.map((r, j) => <li key={j}><div className="row"><span className="row-m"><span className="row-t">{r.what}</span><span className="row-s">{r.starts} to {r.ends}</span></span></div></li>)}</ul></div> : null;
  });
}
