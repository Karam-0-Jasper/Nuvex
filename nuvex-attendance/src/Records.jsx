// Student records: classes, students, grades and report cards (school logins only).
// Grades are saved on the phone first and uploaded like attendance marks, so a teacher can enter them with no connection.
// Setting up classes, subjects and students (school admin) needs a connection.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Field } from "./Auth.jsx";
import { Sheet } from "./Account.jsx";
import { loadRec, message, rpc, saveRec } from "./sync.js";
import { COLS, PASS, SUGGESTED_SUBJECTS, cellValue, columnAverage, parseScore } from "./grades.js";

const MAX_CACHED_CLASSES = 12;
const isFail = (v) => typeof v === "number" && v < PASS;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const longDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); };
const ROLE = { admin: "", sponsor: "You sponsor this class", teacher: "You teach here" };

function Select({ label, value, onChange, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={onChange}>{children}</select>
    </label>
  );
}

export default function Records({ session, info, queue, flush, onSignedOut, onMakeRegister }) {
  const [rec, setRec] = useState(() => loadRec(session.id));
  const [openId, setOpenId] = useState(null);
  const [state, setState] = useState(""); // "", "offline", or an error message
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = info.me.role === "admin";

  useEffect(() => { saveRec(session.id, rec); }, [rec]); // eslint-disable-line react-hooks/exhaustive-deps

  const call = async (fn, args = {}) => {
    try { return await rpc(fn, { p_token: session.token, ...args }); } catch (e) {
      if (e.code === "signed_out") onSignedOut();
      throw e;
    }
  };
  const loadClasses = async () => {
    try { const classes = await call("get_classes"); setRec((r) => ({ ...r, classes })); setState(""); } catch (e) {
      setState(e.network ? "offline" : message(e));
    }
  };
  useEffect(() => { loadClasses(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setDetail = (id, fn) => setRec((r) => {
    const detail = { ...r.detail, [id]: { ...fn(r.detail[id]), seen: Date.now() } };
    // Keep only the classes opened most recently, so the phone's storage doesn't fill up.
    const keep = Object.entries(detail).sort((a, b) => b[1].seen - a[1].seen).slice(0, MAX_CACHED_CLASSES);
    return { ...r, detail: Object.fromEntries(keep) };
  });

  const addClass = async (e) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try { const classes = await call("save_class", { p_id: null, p_name: name, p_sponsor: null }); setRec((r) => ({ ...r, classes })); setName(""); setState(""); } catch (x) {
      setState(message(x));
    }
    setBusy(false);
  };

  const summary = (rec.classes || []).find((c) => c.id === openId);
  if (openId && summary) {
    return (
      <ClassView key={openId} summary={summary} detail={rec.detail[openId]} setDetail={(fn) => setDetail(openId, fn)} info={info}
        classes={rec.classes} call={call} queue={queue} flush={flush} onMakeRegister={onMakeRegister}
        onBack={() => { setOpenId(null); loadClasses(); }}
        onClasses={(classes) => setRec((r) => ({ ...r, classes }))}
        onGone={() => { setOpenId(null); setRec((r) => { const detail = { ...r.detail }; delete detail[openId]; return { ...r, detail }; }); loadClasses(); }} />
    );
  }

  const classes = rec.classes || [];
  return (
    <section className="docs rec">
      {isAdmin && (
        <form className="rec-add" onSubmit={addClass}>
          <Field label="New class" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Grade 10A" />
          <button className="btn-primary" disabled={busy || !name.trim()}>Add class</button>
        </form>
      )}
      {state && <p className={state === "offline" ? "rec-note" : "auth-err"} role="status">{state === "offline" ? "Offline · showing what was last downloaded" : state}</p>}
      <div className="docs-head">
        <span className="docs-h">Classes</span>
        <span className="col-meta hide-sm">Students</span>
        <span className="col-meta hide-sm">Sponsor</span>
        <span className="col-act" />
      </div>
      {rec.classes === null && !state && <p className="empty">Loading…</p>}
      {rec.classes !== null && !classes.length && (
        <p className="empty">{isAdmin ? "No classes yet. Add your first class above, for example “Grade 10A”."
          : "No classes yet. Ask your school admin to make you the teacher of a subject, or the sponsor of a class."}</p>
      )}
      {classes.map((c) => (
        <div key={c.id} className="doc-row" role="button" tabIndex={0} onClick={() => setOpenId(c.id)} onKeyDown={(e) => e.key === "Enter" && setOpenId(c.id)}>
          <span className="doc-title"><span className="cls-badge" aria-hidden="true">{c.name.replace(/^grade\s*/i, "").slice(0, 3)}</span>
            <span>{c.name}<small className="owner">{ROLE[c.role] || `${plural(c.students, "student")} · ${plural(c.subjects, "subject")}`}</small></span></span>
          <span className="col-meta hide-sm">{c.students}</span>
          <span className="col-meta hide-sm">{c.sponsorName || "—"}</span>
          <span className="col-act" aria-hidden="true">›</span>
        </div>
      ))}
    </section>
  );
}

// ---------- one class ----------
function ClassView({ summary, detail, setDetail, info, classes, call, queue, flush, onBack, onClasses, onGone, onMakeRegister }) {
  const role = detail?.role || summary.role;
  const tabs = [["grades", "Grades"], ["students", "Students"], ...(role !== "teacher" ? [["cards", "Report cards"]] : []), ...(role === "admin" ? [["setup", "Setup"]] : [])];
  const [tab, setTab] = useState("grades");
  const [state, setState] = useState(detail ? "" : "loading");

  const reload = async () => {
    // Upload grades waiting on this phone first, so the download doesn't undo them.
    if (!(await flush())) { setState(detail ? "offline" : "offline-empty"); return; }
    try { const d = await call("get_class", { p_class: summary.id }); setDetail(() => d); setState(""); } catch (e) {
      if (e.code === "not_found") onGone(); else setState(e.network ? (detail ? "offline" : "offline-empty") : message(e));
    }
  };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setScore = (st, sub, slot, v) => {
    setDetail((d) => {
      const key = `${st}|${sub}`;
      const arr = [...(d.scores[key] || Array(8).fill(null))];
      arr[slot] = v;
      return { ...d, scores: { ...d.scores, [key]: arr } };
    });
    queue([{ t: "score", st, sub, per: slot + 1, v }]);
  };

  return (
    <section className="cls">
      <div className="cls-head">
        <button className="link" onClick={onBack}>‹ Classes</button>
        <h2>{detail?.name || summary.name}</h2>
        {ROLE[role] && <span className="cls-role">{ROLE[role]}</span>}
      </div>
      <nav className="cls-tabs" role="tablist">
        {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      {state === "loading" && <p className="empty">Loading…</p>}
      {state === "offline-empty" && <p className="empty">No internet connection, and this class hasn't been opened on this phone before. Connect and try again.</p>}
      {state === "offline" && <p className="rec-note" role="status">Offline · showing what was last downloaded. Grades you enter are saved on this phone.</p>}
      {state && !["loading", "offline", "offline-empty"].includes(state) && <p className="auth-err">{state}</p>}
      {detail && (
        <div className="cls-body">
          {tab === "grades" && <Grades detail={detail} me={info.me} setScore={setScore} />}
          {tab === "students" && <Students detail={detail} role={role} classes={classes} call={call} reload={reload} onMakeRegister={onMakeRegister} />}
          {tab === "cards" && <Cards detail={detail} school={info.school} sponsorName={summary.sponsorName} />}
          {tab === "setup" && <Setup detail={detail} team={info.team || []} call={call} reload={reload} onClasses={onClasses} onGone={onGone} />}
        </div>
      )}
    </section>
  );
}

// ---------- grades ----------
function Grades({ detail, me, setScore }) {
  const role = detail.role;
  const subjects = role === "teacher" ? detail.subjects.filter((s) => s.teacher === me.id) : detail.subjects;
  const [subId, setSubId] = useState(() => (subjects.find((s) => s.teacher === me.id) || subjects[0])?.id);
  const subject = subjects.find((s) => s.id === subId) || subjects[0];
  if (!subjects.length) return <p className="empty">{role === "admin" ? "No subjects yet. Add them in “Setup”." : "No subjects for you in this class yet."}</p>;
  if (!detail.students.length) return <p className="empty">No students in this class yet.</p>;
  const editable = role === "admin" || subject.teacher === me.id;

  return (
    <>
      <div className="chips" role="tablist" aria-label="Subject">
        {subjects.map((s) => <button key={s.id} role="tab" aria-selected={s.id === subject.id} className={`chip ${s.id === subject.id ? "is-on" : ""}`} onClick={() => setSubId(s.id)}>{s.name}</button>)}
      </div>
      <p className="gs-who">{subject.name} · {subject.teacherName ? `taught by ${subject.teacherName}` : "no teacher assigned"}{!editable && " · view only"}</p>
      <div className="gs-wrap">
        <table className="gs">
          <thead>
            <tr><th rowSpan={2} className="gs-name">Student</th><th colSpan={5}>1st semester</th><th colSpan={5}>2nd semester</th><th rowSpan={2} className="is-avg">Year</th></tr>
            <tr>{COLS.slice(0, 10).map((c, i) => <th key={i} title={c.long} className={c.avg ? "is-avg" : ""}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {detail.students.map((st, r) => {
              const arr = detail.scores[`${st.id}|${subject.id}`] || [];
              return (
                <tr key={st.id}>
                  <th className="gs-name" scope="row">{st.name}</th>
                  {COLS.map((c, i) => {
                    const v = cellValue(arr, c);
                    if (c.avg || !editable) return <td key={i} className={`${c.avg ? "is-avg" : ""} ${isFail(v) ? "is-fail" : ""}`}>{v ?? ""}</td>;
                    return (
                      <td key={i}>
                        <ScoreInput value={v} row={r} col={c.slot} label={`${st.name}, ${c.long}`}
                          onSave={(nv) => setScore(st.id, subject.id, c.slot, nv)} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="gs-help">
        {editable && "Type a score from 0 to 100 and press Enter to go to the next student. "}
        Below {PASS} shows in red. A semester average appears once the 3 periods and the exam are all in.
      </p>
    </>
  );
}

function ScoreInput({ value, row, col, label, onSave }) {
  const [text, setText] = useState(value ?? "");
  const [bad, setBad] = useState(false);
  useEffect(() => { setText(value ?? ""); }, [value]);
  const save = () => {
    const p = parseScore(text);
    if (!p.ok) { setBad(true); setText(value ?? ""); setTimeout(() => setBad(false), 2000); return; }
    if (p.v !== (value ?? null)) onSave(p.v);
  };
  return (
    <input className={`score ${bad ? "is-bad" : ""} ${isFail(Number(text === "" ? NaN : text)) ? "is-fail" : ""}`} value={text} aria-label={label}
      inputMode="numeric" enterKeyHint="next" maxLength={3} autoComplete="off" data-gs={`${row}:${col}`} title={bad ? "Scores go from 0 to 100" : undefined}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))} onBlur={save} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const next = document.querySelector(`[data-gs="${row + 1}:${col}"]`);
        if (next) next.focus(); else e.target.blur();
      }} />
  );
}

// ---------- students ----------
const blank = (st) => ({ name: st.name || "", no: st.no || "", gender: st.gender || "", dob: st.dob || "", guardian: st.guardian || "", phone: st.phone || "" });

function Students({ detail, role, classes, call, reload, onMakeRegister }) {
  const isAdmin = role === "admin";
  const [names, setNames] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(null);
  const list = names.split(/\n+/).map((n) => n.trim()).filter(Boolean);

  const add = async (e) => {
    e.preventDefault();
    if (!list.length || busy) return;
    setBusy(true); setMsg("");
    try { await call("add_students", { p_class: detail.id, p_names: list }); setNames(""); await reload(); } catch (x) { setMsg(message(x)); }
    setBusy(false);
  };

  return (
    <>
      {isAdmin && (
        <form className="rec-add is-col" onSubmit={add}>
          <label className="field">
            <span className="field-label">Add students</span>
            <textarea value={names} onChange={(e) => setNames(e.target.value)} rows={3} placeholder={"One name per line, e.g.\nJohn Doe\nMary Kpan"} />
            <span className="field-hint">You can paste a whole list. Add their details after, by tapping a name.</span>
          </label>
          <button className="btn-primary" disabled={busy || !list.length}>{list.length > 1 ? `Add ${list.length} students` : "Add student"}</button>
          {msg && <p className="auth-err">{msg}</p>}
        </form>
      )}
      {!detail.students.length ? <p className="empty">No students in this class yet.</p> : (
        <>
          <ol className="st-list">
            {detail.students.map((st) => (
              <li key={st.id}>
                <button onClick={() => setOpen(st)}>
                  <b>{st.name}</b>
                  <span>{[st.no, st.gender === "f" ? "Female" : st.gender === "m" ? "Male" : "", st.guardian && `Guardian: ${st.guardian}`].filter(Boolean).join(" · ") || (isAdmin ? "Tap to add details" : "")}</span>
                </button>
              </li>
            ))}
          </ol>
          <button className="link rec-reg" onClick={() => onMakeRegister(detail.name, detail.students.map((s) => s.name))}>Start an attendance register with these {detail.students.length} students</button>
        </>
      )}
      {open && <StudentSheet st={open} detail={detail} isAdmin={isAdmin} classes={classes} call={call} reload={reload} onClose={() => setOpen(null)} />}
    </>
  );
}

function StudentSheet({ st, detail, isAdmin, classes, call, reload, onClose }) {
  const [f, setF] = useState(() => blank(st));
  const [cls, setCls] = useState(detail.id);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const run = async (fn, args) => {
    setBusy(true); setMsg("");
    try { await call(fn, args); await reload(); onClose(); } catch (x) { setMsg(message(x)); setBusy(false); }
  };

  if (!isAdmin) {
    return (
      <Sheet title={st.name} onClose={onClose}>
        <dl className="st-info">
          {[["Student no.", st.no], ["Gender", st.gender === "f" ? "Female" : st.gender === "m" ? "Male" : ""], ["Date of birth", longDate(st.dob)], ["Guardian", st.guardian]]
            .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}
          <div><dt>Guardian's phone</dt><dd>{st.phone ? <a href={`tel:${st.phone.replace(/[^\d+]/g, "")}`}>{st.phone}</a> : "—"}</dd></div>
        </dl>
      </Sheet>
    );
  }
  return (
    <Sheet title={st.name} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run("save_student", { p_id: st.id, p_class: cls, p: f }); }}>
        <Field label="Full name" value={f.name} onChange={set("name")} maxLength={80} />
        <Field label="Student number" value={f.no} onChange={set("no")} maxLength={30} placeholder="Optional" />
        <Select label="Gender" value={f.gender} onChange={set("gender")}>
          <option value="">Not set</option><option value="f">Female</option><option value="m">Male</option>
        </Select>
        <Field label="Date of birth" type="date" value={f.dob} onChange={set("dob")} max={new Date().toISOString().slice(0, 10)} />
        <Field label="Parent or guardian" value={f.guardian} onChange={set("guardian")} maxLength={80} />
        <Field label="Guardian's phone" type="tel" value={f.phone} onChange={set("phone")} maxLength={30} placeholder="e.g. 0770 123 456" />
        <Select label="Class" value={cls} onChange={(e) => setCls(e.target.value)}>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        {cls !== detail.id && <p className="field-hint">Moving a student keeps their grades from this class saved, but they only show here.</p>}
        {msg && <p className="auth-err">{msg}</p>}
        <button className="btn-primary" disabled={busy}>Save</button>
      </form>
      <div className="danger-zone">
        {!confirm ? <button className="link is-danger" onClick={() => setConfirm(true)}>Delete this student</button> : (
          <>
            <p>Delete {st.name} and all their grades? This can't be undone. (To move them to another class, change "Class" above instead.)</p>
            <button className="btn-danger sm" disabled={busy} onClick={() => run("delete_student", { p_id: st.id })}>Delete for good</button>
            <button className="link" onClick={() => setConfirm(false)}>Cancel</button>
          </>
        )}
      </div>
    </Sheet>
  );
}

// ---------- report cards ----------
function ReportCard({ detail, student, school, sponsorName }) {
  const rows = detail.subjects.map((su) => ({ su, arr: detail.scores[`${student.id}|${su.id}`] || [] }));
  const cell = (v, avg, key) => <td key={key} className={`${avg ? "is-avg" : ""} ${isFail(v) ? "is-fail" : ""}`}>{v ?? ""}</td>;
  return (
    <article className="card">
      <header className="card-head">
        <h3>{school.name}</h3>
        <p>Student report card</p>
      </header>
      <dl className="card-who">
        <div><dt>Name</dt><dd>{student.name}</dd></div>
        <div><dt>Class</dt><dd>{detail.name}</dd></div>
        {student.no && <div><dt>Student no.</dt><dd>{student.no}</dd></div>}
        {sponsorName && <div><dt>Class sponsor</dt><dd>{sponsorName}</dd></div>}
      </dl>
      <div className="card-scroll">
        <table className="card-t">
          <thead>
            <tr><th rowSpan={2}>Subject</th><th colSpan={5}>1st semester</th><th colSpan={5}>2nd semester</th><th rowSpan={2} className="is-avg">Year</th></tr>
            <tr>{COLS.slice(0, 10).map((c, i) => <th key={i} className={c.avg ? "is-avg" : ""}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ su, arr }) => <tr key={su.id}><th scope="row">{su.name}</th>{COLS.map((c, i) => cell(cellValue(arr, c), c.avg, i))}</tr>)}
          </tbody>
          <tfoot>
            <tr><th scope="row">Average</th>{COLS.map((c, i) => cell(columnAverage(rows.map((r) => r.arr), c), true, i))}</tr>
          </tfoot>
        </table>
      </div>
      <p className="card-key">Pass mark {PASS}. Scores below {PASS} are in red. Semester average = the 3 periods and the exam, averaged.</p>
      <div className="card-sign"><span>Class sponsor</span><span>Principal</span><span>Parent / guardian</span></div>
    </article>
  );
}

function Cards({ detail, school, sponsorName }) {
  const [i, setI] = useState(0);
  const [all, setAll] = useState(false);
  const [go, setGo] = useState(0);
  useEffect(() => { if (go) window.print(); }, [go]);
  const students = detail.students;
  if (!students.length) return <p className="empty">No students in this class yet.</p>;
  if (!detail.subjects.length) return <p className="empty">No subjects in this class yet.</p>;
  const idx = Math.min(i, students.length - 1);
  const props = { detail, school, sponsorName };
  const print = (everyone) => { setAll(everyone); setGo((n) => n + 1); };

  return (
    <>
      <div className="card-bar">
        <button className="round" aria-label="Previous student" disabled={idx === 0} onClick={() => setI(idx - 1)}>‹</button>
        <select value={idx} onChange={(e) => setI(Number(e.target.value))} aria-label="Student">
          {students.map((s, n) => <option key={s.id} value={n}>{n + 1}. {s.name}</option>)}
        </select>
        <button className="round" aria-label="Next student" disabled={idx === students.length - 1} onClick={() => setI(idx + 1)}>›</button>
      </div>
      <div className="card-actions">
        <button className="btn-primary sm" onClick={() => print(false)}>Print or save as PDF</button>
        <button className="link" onClick={() => print(true)}>Print all {students.length}</button>
      </div>
      <ReportCard {...props} student={students[idx]} />
      {createPortal(
        <div className="print-only">{(all ? students : [students[idx]]).map((s) => <ReportCard key={s.id} {...props} student={s} />)}</div>,
        document.body,
      )}
    </>
  );
}

// ---------- subjects & setup (school admin) ----------
function Setup({ detail, team, call, reload, onClasses, onGone }) {
  const [cls, setCls] = useState({ name: detail.name, sponsor: detail.sponsor || "" });
  const [sub, setSub] = useState({ name: "", teacher: "" });
  const [edit, setEdit] = useState(null); // { id, name, teacher }
  const [del, setDel] = useState(null);
  const [delClass, setDelClass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const teachers = team;
  const run = async (fn, args, after) => {
    setBusy(true); setMsg("");
    try { const res = await call(fn, args); await after?.(res); } catch (x) { setMsg(message(x)); }
    setBusy(false);
  };
  const addSubject = (name, teacher = "") => run("save_subject", { p_id: null, p_class: detail.id, p_name: name, p_teacher: teacher || null },
    async () => { setSub({ name: "", teacher: "" }); await reload(); });
  const have = new Set(detail.subjects.map((s) => s.name.toLowerCase()));
  const teacherOptions = <><option value="">No teacher yet</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</>;

  return (
    <div className="setup">
      {msg && <p className="auth-err" role="alert">{msg}</p>}
      <h3>Subjects</h3>
      {!detail.subjects.length && <p className="field-hint">Each subject has one teacher. Only that teacher (and you) can enter its grades.</p>}
      <ul className="team">
        {detail.subjects.map((s) => (
          <li key={s.id}>
            {edit?.id === s.id ? (
              <form className="inline-form" onSubmit={(e) => { e.preventDefault(); run("save_subject", { p_id: s.id, p_class: detail.id, p_name: edit.name, p_teacher: edit.teacher || null }, async () => { setEdit(null); await reload(); }); }}>
                <Field label="Subject" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={60} />
                <Select label="Teacher" value={edit.teacher} onChange={(e) => setEdit({ ...edit, teacher: e.target.value })}>{teacherOptions}</Select>
                <button className="btn-primary sm" disabled={busy}>Save</button>
                <button type="button" className="link" onClick={() => setEdit(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <div className="team-who"><b>{s.name}</b><span>{s.teacherName || "No teacher yet"}</span></div>
                <div className="team-act">
                  <button className="link" onClick={() => { setEdit({ id: s.id, name: s.name, teacher: s.teacher || "" }); setDel(null); }}>Change</button>
                  <button className="link is-danger" onClick={() => { setDel(s.id); setEdit(null); }}>Remove</button>
                </div>
                {del === s.id && (
                  <div className="inline-form">
                    <p>Remove {s.name} and every grade entered in it? This can't be undone.</p>
                    <button className="btn-danger sm" disabled={busy} onClick={() => run("delete_subject", { p_id: s.id }, async () => { setDel(null); await reload(); })}>Remove</button>
                    <button className="link" onClick={() => setDel(null)}>Cancel</button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="rec-add" onSubmit={(e) => { e.preventDefault(); if (sub.name.trim()) addSubject(sub.name, sub.teacher); }}>
        <Field label="Add a subject" value={sub.name} onChange={(e) => setSub({ ...sub, name: e.target.value })} maxLength={60} placeholder="e.g. Mathematics" />
        <Select label="Teacher" value={sub.teacher} onChange={(e) => setSub({ ...sub, teacher: e.target.value })}>{teacherOptions}</Select>
        <button className="btn-primary" disabled={busy || !sub.name.trim()}>Add</button>
      </form>
      {SUGGESTED_SUBJECTS.some((n) => !have.has(n.toLowerCase())) && (
        <div className="chips">
          <span className="chips-label">Quick add:</span>
          {SUGGESTED_SUBJECTS.filter((n) => !have.has(n.toLowerCase())).map((n) => <button key={n} className="chip" disabled={busy} onClick={() => addSubject(n)}>+ {n}</button>)}
        </div>
      )}

      <h3>Class</h3>
      <form className="rec-add" onSubmit={(e) => { e.preventDefault(); run("save_class", { p_id: detail.id, p_name: cls.name, p_sponsor: cls.sponsor || null }, async (classes) => { onClasses(classes); await reload(); }); }}>
        <Field label="Class name" value={cls.name} onChange={(e) => setCls({ ...cls, name: e.target.value })} maxLength={60} />
        <Select label="Class sponsor" value={cls.sponsor} onChange={(e) => setCls({ ...cls, sponsor: e.target.value })}>
          <option value="">No sponsor</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <button className="btn-primary" disabled={busy}>Save</button>
      </form>
      <p className="field-hint">The sponsor sees every subject's grades in this class and prints the report cards.</p>

      <div className="danger-zone">
        {!delClass ? <button className="link is-danger" onClick={() => setDelClass(true)}>Delete this class</button> : (
          <>
            <p>Delete {detail.name}, its subjects and every grade in them? This can't be undone. A class with students can't be deleted: move or delete its students first.</p>
            <button className="btn-danger sm" disabled={busy} onClick={() => run("delete_class", { p_id: detail.id }, () => onGone())}>Delete for good</button>
            <button className="link" onClick={() => setDelClass(false)}>Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}
