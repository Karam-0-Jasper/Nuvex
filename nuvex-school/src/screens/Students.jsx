import { useEffect, useMemo, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Field, Form, Icon, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, feeSummary, STUDENT_FIELDS, useClasses } from "../data.js";
import { averages, colsFor, cellValue, gpa, scoreMap } from "../grades.js";
import Files from "../files.jsx";
import { templatesFor } from "../gallery.jsx";
import { appUrl, downloadCsv, GENDER, go, longDate, money, shortDate, shrinkImage, today } from "../util.js";

const initial = (name) => (name.trim()[0] || "").toUpperCase();
const STATUS_TONE = { active: "", suspended: "warn", graduated: "good", left: "mute" };

export default function Students() {
  const { school, can, years, year, w } = useSchool();
  const classes = useClasses();
  const opts = useMemo(() => classOptions(classes.data, years, year), [classes.data, years, year]);
  const [cls, setCls] = useState(() => sessionStorage.getItem("ns.stu.cls") || "");
  const [find, setFind] = useState("");
  const [term, setTerm] = useState("");
  const [adding, setAdding] = useState(null); // "one" | "many"
  useEffect(() => { const t = setTimeout(() => setTerm(find.trim()), 350); return () => clearTimeout(t); }, [find]);
  useEffect(() => { sessionStorage.setItem("ns.stu.cls", cls); }, [cls]);

  const q = useLoad(`${school.id}:students:list:${cls}:${term}`, () => {
    let b = from("students").select("*").eq("school_id", school.id);
    if (cls === "none") b = b.is("class_id", null); else if (cls) b = b.eq("class_id", cls);
    if (term) b = b.ilike("name", `*${term.replace(/[*,()]/g, " ")}*`);
    return run(b.order("name").limit(300));
  });
  const className = (id) => classes.data?.find((c) => c.id === id)?.name || "No class";
  const canWrite = can("admin", "registrar");

  function exportCsv() {
    downloadCsv("students.csv", [["Number", "Name", w.Class, "Gender", "Date of birth", "Guardian", "Guardian phone", "Status"],
      ...q.data.map((s) => [s.student_no, s.name, className(s.class_id), GENDER[s.gender] || "", s.dob || "", s.guardian || "", s.guardian_phone || "", s.status])]);
  }

  return (
    <Page title="Students" sub={q.data ? `${q.data.length}${q.data.length === 300 ? "+" : ""} shown` : ""}
      actions={canWrite ? <button className="btn pri" onClick={() => setAdding("one")}>Add</button> : null}>
      <div className="bar wrap">
        <select aria-label={w.Class} value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">All {w.classes}</option>
          {opts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          <option value="none">Not in a {w.class}</option>
        </select>
        <input className="search" type="search" placeholder="Search by name" aria-label="Search by name" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>
      <Status q={q} empty={term ? `Nobody matches “${term}”.` : "No students here yet."}>
        <ul className="list">
          {(q.data || []).map((s, i, all) => {
            const letter = initial(s.name); // shown once, beside the first name that starts with it
            return <Row key={s.id} href={`#/student/${s.id}`} lead={<span className="row-i" aria-hidden="true">{i && initial(all[i - 1].name) === letter ? "" : letter}</span>} title={s.name}
              sub={<>{className(s.class_id)}{s.status !== "active" ? <Pill tone={STATUS_TONE[s.status]}>{s.status}</Pill> : null}</>} right={s.student_no} />;
          })}
        </ul>
        {q.data?.length === 300 ? <p className="note">Showing the first 300. Pick a {w.class} or search to narrow it down.</p> : null}
      </Status>
      <div className="stack">
        {canWrite ? <button className="btn" onClick={() => setAdding("many")}>Add many students at once</button> : null}
        {q.data?.length ? <button className="btn ghost" onClick={exportCsv}>Download this list (CSV)</button> : null}
      </div>
      {adding === "one" ? (
        <Sheet title="New student" onClose={() => setAdding(null)}>
          <Form fields={STUDENT_FIELDS(opts)} initial={{ class_id: cls && cls !== "none" ? cls : "", status: "active", admitted_on: today() }} submit="Add student"
            onSubmit={async (v) => {
              const [row] = await run(from("students").insert({ ...v, school_id: school.id }).select());
              refresh(`${school.id}:students`, `${school.id}:stats`); setAdding(null); go(`student/${row.id}`);
            }} />
        </Sheet>
      ) : null}
      {adding === "many" ? <BulkAdd opts={opts} initialClass={cls && cls !== "none" ? cls : ""} onClose={() => setAdding(null)} /> : null}
    </Page>
  );
}

function BulkAdd({ opts, initialClass, onClose }) {
  const { school, w } = useSchool();
  const [text, setText] = useState("");
  const [cls, setCls] = useState(initialClass);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const names = text.split("\n").map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean);
  async function add(e) {
    e.preventDefault();
    if (names.length > 500) return setErr("Add at most 500 at a time.");
    setBusy(true); setErr("");
    try {
      await run(from("students").insert(names.map((name) => ({ school_id: school.id, class_id: cls || null, name }))));
      refresh(`${school.id}:students`, `${school.id}:stats`); onClose();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Sheet title="Add many students" onClose={onClose}>
      <form className="form" onSubmit={add}>
        <Field label={w.Class}><select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Not in a {w.class}</option>{opts.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>
        <Field label="Names, one per line" hint="Paste from a list or type them. Student numbers are given automatically. You can fill in the other details later.">
          <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Ann Doe\nBen Kpan"} />
        </Field>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <button className="btn pri" disabled={busy || !names.length}>{busy ? "Adding…" : `Add ${names.length} student${names.length === 1 ? "" : "s"}`}</button>
      </form>
    </Sheet>
  );
}

export function StudentPage({ id, tab = "profile" }) {
  const { school, can, years, year, w } = useSchool();
  const classes = useClasses();
  const q = useLoad(`${school.id}:students:one:${id}`, async () => {
    const rows = await run(from("students").select("*").eq("id", id).eq("school_id", school.id));
    if (!rows.length) throw new Error("That student no longer exists.");
    return rows[0];
  });
  const photo = useLoad(`${school.id}:photo:${id}`, async () => (await run(from("student_photos").select("data").eq("student_id", id)))[0]?.data || "");
  const st = q.data;
  const tabs = [["profile", "Profile"], ["grades", "Grades"], can("admin", "bursar", "registrar") && ["fees", "Fees"], ["attendance", "Attendance"],
    can("admin", "registrar", "teacher") && ["conduct", "Conduct"], can("admin", "registrar", "nurse") && ["health", "Health"], can("admin", "registrar", "nurse") && ["files", "Files"], can("admin", "registrar") && ["portal", "Portal"]].filter(Boolean);
  if (!st) return <Page title="Student" back="students"><Status q={q} /></Page>;
  const cls = classes.data?.find((c) => c.id === st.class_id);
  return (
    <Page title={st.name} back="students" sub={`${st.student_no} · ${cls ? cls.name : "No " + w.class}`}>
      <Tabs tabs={tabs} value={tab} onChange={(t) => go(`student/${id}/${t}`)} />
      {tab === "profile" ? <Profile st={st} photo={photo} reload={q.reload} opts={classOptions(classes.data, years, year)} cls={cls} /> : null}
      {tab === "grades" ? <StudentGrades st={st} classes={classes.data || []} /> : null}
      {tab === "fees" ? <StudentFees st={st} classes={classes.data || []} /> : null}
      {tab === "attendance" ? <StudentAttendance st={st} /> : null}
      {tab === "conduct" ? <Conduct st={st} /> : null}
      {tab === "health" ? <Health st={st} /> : null}
      {tab === "files" ? <Files studentId={st.id} /> : null}
      {tab === "portal" ? <PortalAccess st={st} /> : null}
    </Page>
  );
}

function Profile({ st, photo, reload, opts, cls }) {
  const { school, can, role, w } = useSchool();
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState("");
  const canWrite = can("admin", "registrar");
  async function pickPhoto(e) {
    const file = e.target.files[0]; e.target.value = "";
    if (!file) return;
    try {
      const data = await shrinkImage(file, 220, 0.7);
      await run(from("student_photos").upsert({ student_id: st.id, school_id: school.id, data }, { onConflict: "student_id" }));
      photo.reload(); setErr("");
    } catch (e2) { setErr(e2.message); }
  }
  const info = [
    ["Gender", GENDER[st.gender]], ["Date of birth", longDate(st.dob)], ["Phone", st.phone && <a href={`tel:${st.phone}`}>{st.phone}</a>],
    ["Email", st.email], ["Address", st.address], ["Nationality", st.nationality], ["Previous school", st.prev_school],
    ["Admitted", longDate(st.admitted_on)], ["Notes", st.notes],
  ].filter(([, v]) => v);
  const status = { active: "Active", suspended: "Suspended", graduated: "Graduated", left: "Left the school" }[st.status];
  const face = photo.data ? <img src={photo.data} alt={`Photo of ${st.name}`} /> : <Icon name="person" size={40} />;
  // The papers people ask for most, each opening with this student already chosen.
  const papers = templatesFor(school, role).filter((t) => ["report_card", "transcript", "id_card", "enrollment", "fee_statement"].includes(t.id));
  return (
    <>
      <div className="who">
        {canWrite ? <label className="photo">{face}<span className={photo.data ? "photo-c" : ""}>{photo.data ? "Change" : "Add photo"}</span><input type="file" accept="image/*" hidden onChange={pickPhoto} /></label> : <span className="photo">{face}</span>}
        <div className="who-m">
          <p><b>{status}</b><span>{cls ? cls.name : "No " + w.class}</span></p>
          {st.guardian || st.guardian_phone ? <p><b>{st.guardian || "Guardian"}</b><span>{st.guardian_relation || "Parent or guardian"}</span>{st.guardian_phone ? <a href={`tel:${st.guardian_phone}`}>{st.guardian_phone}</a> : null}</p> : null}
          {canWrite ? <button className="btn" onClick={() => setEdit(true)}>Edit details</button> : null}
        </div>
      </div>
      {err ? <p className="err" role="alert">{err}</p> : null}
      {papers.length ? (
        <>
          <h2 className="h">Print for {st.name.trim().split(/\s+/)[0]}</h2>
          <ul className="quick" role="list">{papers.map((t) => <li key={t.id}><a href={`#/documents/${t.id}/for/${st.id}`}>{t.name}</a></li>)}<li><a href="#/documents">All templates</a></li></ul>
        </>
      ) : null}
      {info.length ? <><h2 className="h">Details</h2><dl className="info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></> : null}
      {edit ? (
        <Sheet title="Edit student" onClose={() => setEdit(false)}>
          <Form fields={STUDENT_FIELDS(opts)} initial={st} deleteLabel="Delete student"
            onSubmit={async (v) => { await run(from("students").update(v).eq("id", st.id)); refresh(`${school.id}:students`); setEdit(false); reload(); }}
            onDelete={async () => { await run(from("students").delete().eq("id", st.id)); refresh(`${school.id}:students`, `${school.id}:stats`); go("students"); }}>
            <p className="field-h">Deleting removes this student's grades and attendance too. It is refused if they have payments or scanned files on record; set the status to “Left the school” instead.</p>
          </Form>
        </Sheet>
      ) : null}
    </>
  );
}

/** All of one student's marks, grouped by class (so it reads like a transcript). Shared with the Documents screen. */
export function useStudentRecord(st) {
  const { school } = useSchool();
  return useLoad(st ? `${school.id}:record:${st.id}` : null, async () => {
    const scores = await run(from("scores").select("*").eq("student_id", st.id).limit(5000));
    const ids = [...new Set(scores.map((s) => s.subject_id))];
    const own = st.class_id ? await run(from("subjects").select("*").eq("class_id", st.class_id)) : [];
    const missing = ids.filter((i) => !own.some((s) => s.id === i));
    const other = missing.length ? await run(from("subjects").select("*").in("id", missing)) : [];
    return { scores, subjects: [...own, ...other] };
  });
}
export function recordByClass(record, classes, years, kind, studentId) {
  const map = scoreMap(record.scores);
  const yn = Object.fromEntries(years.map((y) => [y.id, y.name]));
  const groups = {};
  for (const su of record.subjects) (groups[su.class_id] ||= []).push(su);
  return Object.entries(groups).map(([classId, subs]) => {
    const cls = classes.find((c) => c.id === classId);
    const rows = subs.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map((su) => {
      const arr = map[studentId + "|" + su.id] || [];
      return { subject: su, arr, avg: averages(arr, kind) };
    });
    return { classId, name: cls?.name || "", year: yn[cls?.year_id] || "", rows, gpa: gpa(rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits }))) };
  }).sort((a, b) => b.year.localeCompare(a.year));
}

export function GradeTable({ rows, kind, pass }) {
  const cols = colsFor(kind);
  return (
    <div className="scroll-x">
      <table className="gt">
        <thead><tr><th>{kind === "university" ? "Course" : "Subject"}</th>{kind === "university" ? <th>Cr.</th> : null}{cols.map((c) => <th key={c.short + (c.slot || c.avg)} title={c.label} className={c.avg ? "is-avg" : ""}>{c.short}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ subject, arr }) => (
            <tr key={subject.id}><th>{subject.name}</th>{kind === "university" ? <td>{Number(subject.credits)}</td> : null}
              {cols.map((c) => { const v = cellValue(c, arr, kind); return <td key={c.short + (c.slot || c.avg)} className={(c.avg ? "is-avg " : "") + (typeof v === "number" && v < pass ? "is-fail" : "")}>{v ?? ""}</td>; })}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StudentGrades({ st, classes }) {
  const { school, years } = useSchool();
  const rec = useStudentRecord(st);
  const groups = rec.data ? recordByClass(rec.data, classes, years, school.kind, st.id) : [];
  return (
    <Status q={rec}>
      {groups.length ? groups.map((g) => (
        <div key={g.classId} className="block">
          <h2 className="h">{g.name} · {g.year}{school.kind === "university" && g.gpa != null ? ` · GPA ${g.gpa.toFixed(2)}` : ""}</h2>
          <GradeTable rows={g.rows} kind={school.kind} pass={school.pass_mark} />
        </div>
      )) : <Empty>No subjects or grades yet.</Empty>}
      <p className="note">Marks under {school.pass_mark} are shown in red.</p>
    </Status>
  );
}

function StudentFees({ st, classes }) {
  const { school, can, year, cur } = useSchool();
  const q = useLoad(`${school.id}:fees:student:${st.id}`, async () => {
    const [items, adjustments, payments] = await Promise.all([
      run(from("fee_items").select("*").eq("school_id", school.id)),
      run(from("fee_adjustments").select("*").eq("student_id", st.id)),
      run(from("payments").select("*").eq("student_id", st.id).order("paid_on", { ascending: false })),
    ]);
    return { items, adjustments, payments };
  });
  const [sheet, setSheet] = useState(null);
  if (!year) return <Empty>Set up a school year first.</Empty>;
  const sum = q.data ? feeSummary({ ...q.data, student: st, classes, yearId: year.id }) : null;
  const done = () => { setSheet(null); q.reload(); refresh(`${school.id}:fees:`, `${school.id}:stats`); };
  return (
    <Status q={q}>
      {sum ? (
        <>
          <div className={"balance" + (sum.balance > 0 ? " owes" : "")}>
            <span>{sum.balance > 0 ? "Still owes" : sum.balance < 0 ? "Paid ahead by" : "Fully paid"}</span>
            <b>{money(Math.abs(sum.balance), cur)}</b>
            <small>{year.name}: billed {money(sum.billed, cur)}, paid {money(sum.paidSum, cur)}</small>
          </div>
          {can("admin", "bursar") ? <div className="actions"><button className="btn pri" onClick={() => setSheet("pay")}>Record a payment</button><button className="btn" onClick={() => setSheet("adj")}>Scholarship or extra charge</button></div> : null}
          <h2 className="h">Billed</h2>
          <ul className="list">
            {sum.lines.map((l, i) => <Row key={i} title={l.name} right={money(l.amount, cur)} />)}
            {sum.adj.map((l) => <Row key={l.id} title={l.name} sub={l.amount < 0 ? "Reduction" : "Extra charge"} right={money(l.amount, cur)}
              onClick={can("admin", "bursar") ? async () => { if (confirm(`Remove “${l.name}”?`)) { await run(from("fee_adjustments").delete().eq("id", l.id)); done(); } } : undefined} />)}
          </ul>
          {!sum.lines.length && !sum.adj.length ? <Empty>Nothing billed for {year.name}. Add fees under Fees → Fee list.</Empty> : null}
          <h2 className="h">Payments</h2>
          {q.data.payments.length ? <ul className="list">{q.data.payments.map((p) => (
            <Row key={p.id} title={money(p.amount, cur) + (p.voided ? " (cancelled)" : "")} sub={`Receipt ${p.receipt_no} · ${longDate(p.paid_on)} · ${p.method}`} href="#/fees/payments" right="›" />
          ))}</ul> : <Empty>No payments yet.</Empty>}
        </>
      ) : null}
      {sheet === "pay" ? <PaymentSheet student={st} onClose={() => setSheet(null)} onDone={done} /> : null}
      {sheet === "adj" ? (
        <Sheet title="Scholarship or extra charge" onClose={() => setSheet(null)}>
          <Form submit="Save" initial={{ kind: "less" }} fields={[
            { k: "kind", label: "What is it?", type: "select", required: true, options: [["less", "Reduce what they owe (scholarship, discount)"], ["more", "Add a charge (fine, extra item)"]] },
            { k: "amount", label: `Amount (${cur})`, type: "money", required: true, min: 0.01 },
            { k: "reason", label: "Reason", required: true, placeholder: "Half scholarship" },
          ]} onSubmit={async (v) => {
            await run(from("fee_adjustments").insert({ school_id: school.id, student_id: st.id, year_id: year.id, amount: v.kind === "less" ? -Math.abs(v.amount) : Math.abs(v.amount), reason: v.reason }));
            done();
          }} />
        </Sheet>
      ) : null}
    </Status>
  );
}

export function PaymentSheet({ student, onClose, onDone }) {
  const { school, year, cur } = useSchool();
  return (
    <Sheet title={`Payment from ${student.name}`} onClose={onClose}>
      <Form submit="Save payment" initial={{ method: "cash", paid_on: today() }} fields={[
        { k: "amount", label: `Amount (${cur})`, type: "money", required: true, min: 0.01 },
        { k: "method", label: "Paid by", type: "select", required: true, options: ["cash", "mobile money", "bank", "cheque", "other"].map((m) => [m, m[0].toUpperCase() + m.slice(1)]), half: true },
        { k: "paid_on", label: "Date", type: "date", required: true, half: true },
        { k: "reference", label: "Reference", hint: "Mobile money or bank slip number, if any." },
        { k: "note", label: "Note" },
      ]} onSubmit={async (v) => {
        const [row] = await run(from("payments").insert({ ...v, school_id: school.id, student_id: student.id, year_id: year.id }).select());
        onDone(row);
      }}>
        <p className="field-h">A payment cannot be edited or deleted afterwards. An administrator can cancel a wrong one, and the cancelled record is kept.</p>
      </Form>
    </Sheet>
  );
}

function StudentAttendance({ st }) {
  const { school } = useSchool();
  const q = useLoad(`${school.id}:att:student:${st.id}`, () => run(from("attendance").select("day, status").eq("student_id", st.id).order("day", { ascending: false }).limit(400)));
  const n = (s) => (q.data || []).filter((r) => r.status === s).length;
  return (
    <Status q={q} empty="Attendance has not been taken for this student yet.">
      <ul className="stats"><li><div className="stat"><b>{n("p")}</b><span>Present</span></div></li><li><div className="stat"><b>{n("a")}</b><span>Absent</span></div></li>
        <li><div className="stat"><b>{n("l")}</b><span>Late</span></div></li><li><div className="stat"><b>{n("e")}</b><span>Excused</span></div></li></ul>
      <h2 className="h">Days missed or late</h2>
      <ul className="list">{(q.data || []).filter((r) => r.status !== "p").slice(0, 60).map((r) => <Row key={r.day} title={longDate(r.day)} right={{ a: "Absent", l: "Late", e: "Excused" }[r.status]} />)}</ul>
    </Status>
  );
}

const INCIDENT_FIELDS = [
  { k: "day", label: "Date", type: "date", required: true, half: true },
  { k: "kind", label: "What happened", required: true, placeholder: "Fighting, late, uniform…", half: true },
  { k: "details", label: "Details", type: "textarea" },
  { k: "action", label: "Action taken", placeholder: "Warning, parent called, suspension…" },
];
function Conduct({ st }) {
  const { school, can } = useSchool();
  const q = useLoad(`${school.id}:incidents:${st.id}`, () => run(from("incidents").select("*").eq("student_id", st.id).order("day", { ascending: false })));
  const [edit, setEdit] = useState(null);
  const manage = can("admin", "registrar");
  return (
    <>
      <div className="bar"><span /><button className="btn pri" onClick={() => setEdit({ day: today() })}>Add a report</button></div>
      <Status q={q} empty={manage ? "No conduct reports. Good." : "You have not reported anything for this student."}>
        <ul className="list">{(q.data || []).map((r) => <Row key={r.id} title={r.kind} sub={[shortDate(r.day), r.details, r.action && "Action: " + r.action].filter(Boolean).join(" · ")} onClick={manage ? () => setEdit(r) : undefined} />)}</ul>
      </Status>
      {!manage ? <p className="note">Teachers see only the reports they wrote.</p> : null}
      {edit ? (
        <Sheet title={edit.id ? "Edit report" : "New conduct report"} onClose={() => setEdit(null)}>
          <Form fields={INCIDENT_FIELDS} initial={edit}
            onSubmit={async (v) => { await run(edit.id ? from("incidents").update(v).eq("id", edit.id) : from("incidents").insert({ ...v, school_id: school.id, student_id: st.id })); setEdit(null); q.reload(); refresh(`${school.id}:incidents:all`); }}
            onDelete={edit.id ? async () => { await run(from("incidents").delete().eq("id", edit.id)); setEdit(null); q.reload(); } : undefined} />
        </Sheet>
      ) : null}
    </>
  );
}

function Health({ st }) {
  const { school } = useSchool();
  const q = useLoad(`${school.id}:health:${st.id}`, async () => (await run(from("student_health").select("*").eq("student_id", st.id)))[0] || {});
  const [saved, setSaved] = useState(false);
  return (
    <Status q={q}>
      <p className="note">Only administrators, the registrar and the nurse can see this page.</p>
      {q.data ? <Form key={JSON.stringify(q.data)} initial={q.data} submit={saved ? "Saved ✓" : "Save health record"} fields={[
        { k: "blood_group", label: "Blood group", half: true }, { k: "emergency_contact", label: "Emergency contact", placeholder: "Name and phone", half: true },
        { k: "allergies", label: "Allergies" }, { k: "conditions", label: "Medical conditions", type: "textarea" }, { k: "notes", label: "Clinic notes", type: "textarea" },
      ]} onSubmit={async (v) => { await run(from("student_health").upsert({ ...v, student_id: st.id, school_id: school.id }, { onConflict: "student_id" })); setSaved(true); q.reload(); }} /> : null}
    </Status>
  );
}

function PortalAccess({ st }) {
  const { school } = useSchool();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const link = appUrl(`portal/${school.code}`);
  const text = `${school.name} portal for ${st.name}\nOpen: ${link}\nStudent number: ${st.student_no}\nPIN: ${pin}\nKeep this PIN private.`;
  async function make() {
    setBusy(true); setErr("");
    try { setPin(await rpc("set_portal_pin", { p_student: st.id })); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div className="block">
      <p className="note">The portal lets this student and their parent see grades, fees, attendance, the timetable and notices on their own phone. They can look but not change anything{school.kind === "university" ? " (except signing up for courses)" : ""}.</p>
      {!school.portal_on ? <p className="note warn">The portal is switched off for this school (School settings).</p> : null}
      {pin ? (
        <div className="pinbox">
          <span>PIN for {st.name}</span><b>{pin}</b>
          <small>This is shown only once. Send it now or write it down.</small>
          <a className="btn pri" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
          <button className="btn" onClick={() => navigator.clipboard?.writeText(text)}>Copy the message</button>
        </div>
      ) : (
        <button className="btn pri" disabled={busy} onClick={make}>{busy ? "Making…" : "Make a new portal PIN"}</button>
      )}
      <p className="field-h">Making a new PIN stops the old one working and signs the family out everywhere.</p>
      {err ? <p className="err" role="alert">{err}</p> : null}
    </div>
  );
}
