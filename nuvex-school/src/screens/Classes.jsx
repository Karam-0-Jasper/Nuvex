import { useMemo, useState } from "react";
import { enqueue, from, refresh, rpc, run, useLoad, useOutbox } from "../db.js";
import { Empty, Field, Form, Page, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, feeSummary, useClassCounts, useClasses, useClassStudents, useMembers, useSubjects } from "../data.js";
import { templatesFor } from "../gallery.jsx";
import { BulkAdd } from "./Students.jsx";
import { ScoreInput } from "../cells.jsx";
import { cellValue, colsFor, columnMean, isOpen, OPEN_NOTE, scoreMap, SUGGESTED } from "../grades.js";
import { DAYS, downloadCsv, go, longDate, money, today } from "../util.js";
import { startersFor, starterSummary } from "../starters.js";

const plural = (n) => `${n} student${n === 1 ? "" : "s"}`;

export default function Classes() {
  const { school, can, years, year, w, me, reloadYears } = useSchool();
  const classes = useClasses();
  const members = useMembers();
  const [yearId, setYearId] = useState("");
  const [sheet, setSheet] = useState(null);
  const y = years.find((x) => x.id === yearId) || year;
  const counts = useClassCounts();
  const mine = useLoad(`${school.id}:subjects:mine`, () => run(from("subjects").select("class_id").eq("school_id", school.id).eq("teacher_id", me.id)));
  const list = (classes.data || []).filter((c) => c.year_id === y?.id);
  const name = (id) => members.data?.find((m) => m.user_id === id)?.name;
  const canWrite = can("admin", "registrar");
  const isMine = (c) => c.sponsor_id === me.id || mine.data?.some((s) => s.class_id === c.id);
  return (
    <Page title={w.Classes} sub={y ? `School year ${y.name}` : ""} actions={canWrite && y ? <button className="btn pri" onClick={() => setSheet("add")}>Add</button> : null}>
      {years.length > 1 ? (
        <div className="bar"><select aria-label="School year" value={y?.id || ""} onChange={(e) => setYearId(e.target.value)}>{years.map((x) => <option key={x.id} value={x.id}>{x.name}{x.is_current ? " (current)" : ""}</option>)}</select></div>
      ) : null}
      <Status q={classes}>
        {list.length ? (
          <ul className="list">
            {list.slice().sort((a, b) => Number(isMine(b)) - Number(isMine(a))).map((c) => (
              <Row key={c.id} href={`#/class/${c.id}`} title={c.name} sub={[plural(counts.data?.[c.id] || 0), name(c.sponsor_id) && `${w.sponsor}: ${name(c.sponsor_id)}`, isMine(c) && "You teach here"].filter(Boolean).join(" · ")} right="›" />
            ))}
          </ul>
        ) : canWrite && y?.is_current ? <Starter yearName={y.name} /> : <Empty>{canWrite ? `No ${w.classes} yet for ${y?.name}. Add the first one.` : `No ${w.classes} yet. Your administrator sets them up.`}</Empty>}
      </Status>
      {sheet === "add" ? (
        <Sheet title={`New ${w.class}`} onClose={() => setSheet(null)}>
          <Form submit={`Add ${w.class}`} fields={[
            { k: "name", label: "Name", required: true, placeholder: school.kind === "university" ? "BSc Nursing · Year 1 · Sem 1" : "Grade 10A" },
            { k: "sponsor_id", label: w.sponsor, type: "select", options: (members.data || []).map((m) => [m.user_id, m.name]), empty: "Nobody yet" },
          ]} onSubmit={async (v) => {
            const [row] = await run(from("classes").insert({ ...v, school_id: school.id, year_id: y.id, position: list.length }).select());
            refresh(`${school.id}:classes`, `${school.id}:stats`); setSheet(null); go(`class/${row.id}/setup`);
          }} />
        </Sheet>
      ) : null}
    </Page>
  );
}

// Offered while the current year has no classes: fill in a whole ready-made set in one tap.
function Starter({ yearName }) {
  const { school, w } = useSchool();
  const sets = startersFor(school.kind);
  const [pick, setPick] = useState(sets[0].id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = sets.find((x) => x.id === pick);
  async function fill() {
    setBusy(true); setErr("");
    try {
      await rpc("apply_starter", { p_school: school.id, p: set.classes });
      await refresh(`${school.id}:classes`, `${school.id}:subjects`, `${school.id}:stats`);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div className="card">
      <h2 className="h">Start with a ready-made set</h2>
      <p className="note">No {w.classes} yet for {yearName}. Pick a set and every {w.class} is filled in with its {w.subjects}, so teachers can type marks straight away. You can rename, remove or add any of them after.</p>
      <label className="field"><span className="field-l">Set</span>
        <select value={pick} onChange={(e) => setPick(e.target.value)}>{sets.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <span className="field-h">{starterSummary(set, w)}: {set.classes.map((c) => c.name).join(", ")}</span></label>
      {err ? <p className="err" role="alert">{err}</p> : null}
      <button className="btn pri big" disabled={busy} onClick={fill}>{busy ? "Filling in…" : "Fill in these " + w.classes}</button>
      <p className="note">Or tap Add at the top to make your own one by one.</p>
    </div>
  );
}

/** Everything about one class in one place. The categories are always all in view, never hidden off the side. */
export function ClassPage({ id, tab, sub }) {
  const { can, w, years } = useSchool();
  const classes = useClasses();
  const cls = classes.data?.find((c) => c.id === id);
  const students = useClassStudents(id);
  const subjects = useSubjects(id);
  const members = useMembers();
  const admin = can("admin", "registrar");
  const cats = [["students", "Students"], ["grades", "Grades"], ["timetable", "Timetable"], ["papers", "Papers"], can("admin", "bursar", "registrar") && ["fees", "Fees"], ["attendance", "Attendance"], admin && ["setup", "Setup"]].filter(Boolean);
  const t = cats.some(([c]) => c === tab) ? tab : "students";
  if (!cls) return <Page title={w.Class} back="classes"><Status q={classes}><Empty>That {w.class} no longer exists.</Empty></Status></Page>;
  const sponsor = members.data?.find((m) => m.user_id === cls.sponsor_id)?.name;
  const props = { cls, students: students.data || [], subjects: subjects.data || [], members: members.data || [], reloadSubjects: subjects.reload, reloadStudents: students.reload };
  return (
    <Page title={cls.name} back="classes" sub={[years.find((y) => y.id === cls.year_id)?.name, students.data && plural(students.data.length), sponsor && `${w.sponsor}: ${sponsor}`].filter(Boolean).join(" · ")}>
      <nav className="ccats" aria-label={`Everything for ${cls.name}`}>
        {cats.map(([c, label]) => <a key={c} href={`#/class/${id}/${c}`} aria-current={t === c ? "page" : undefined}>{label}</a>)}
      </nav>
      {students.stale || subjects.stale ? <p className="note warn">No connection: showing the last saved copy. Marks and attendance you enter are kept and sent later.</p> : null}
      {t === "students" ? <Status q={students}><Roster {...props} /></Status> : null}
      {t === "grades" ? <Grades {...props} first={sub} /> : null}
      {t === "timetable" ? <Timetable {...props} canWrite={admin} /> : null}
      {t === "papers" ? <Papers cls={cls} /> : null}
      {t === "fees" ? <Status q={students}><ClassFees {...props} /></Status> : null}
      {t === "attendance" ? <Attendance {...props} canMark={can("admin", "registrar", "teacher")} /> : null}
      {t === "setup" ? <Setup {...props} /> : null}
    </Page>
  );
}

// ───────────── Grades ─────────────
function Grades({ cls, students, subjects, members, first }) {
  const { school, can, me, w } = useSchool();
  const kind = school.kind;
  const cols = colsFor(kind);
  const mineFirst = subjects.find((s) => s.teacher_id === me.id) || subjects[0];
  const [subId, setSubId] = useState(first || "");
  const sub = subjects.find((s) => s.id === subId) || mineFirst;
  const scores = useLoad(sub ? `${school.id}:scores:${sub.id}` : null, () => run(from("scores").select("*").eq("subject_id", sub.id).limit(20000)));
  const regs = useLoad(kind === "university" && sub ? `${school.id}:regs:${sub.id}` : null, () => run(from("course_regs").select("student_id").eq("subject_id", sub.id)));
  // A period with boxes in the gradebook gets its marks from there, so it can't be typed over here.
  const boxes = useLoad(sub && can("admin", "registrar", "teacher") ? `${school.id}:book:${sub.id}:slots` : null, async () => [...new Set((await run(from("grade_items").select("period").eq("subject_id", sub.id))).map((r) => r.period))]);
  const out = useOutbox();
  const map = useMemo(() => {
    const m = scoreMap(scores.data);
    for (const o of out.pending) if (o.t === "score") (m[o.student_id + "|" + o.subject_id] ||= Array(8).fill(null))[o.period - 1] = o.score;
    return m;
  }, [scores.data, out.pending]);

  if (!subjects.length) return <Empty>{can("admin", "registrar") ? <>Add this {w.class}'s {w.subjects} under <a href={`#/class/${cls.id}/setup`}>Setup</a> first.</> : `No ${w.subjects} yet. Your administrator adds them.`}</Empty>;
  const canEdit = can("admin", "registrar") || sub.teacher_id === me.id || cls.sponsor_id === me.id;
  const list = kind === "university" && regs.data ? students.filter((s) => regs.data.some((r) => r.student_id === s.id)) : students;
  const teacher = members.find((m) => m.user_id === sub.teacher_id)?.name;

  const arrOf = (st) => map[st.id + "|" + sub.id];
  const fromBook = (c) => c.slot && boxes.data?.includes(c.slot);
  const open = list.some((st) => cols.some((c) => isOpen(c, arrOf(st), kind)));
  const save = (st, slot, value) => enqueue([{ t: "score", school_id: school.id, student_id: st.id, subject_id: sub.id, period: slot, score: value }]);
  async function registerAll() {
    await run(from("course_regs").upsert(students.map((s) => ({ school_id: school.id, student_id: s.id, subject_id: sub.id })), { onConflict: "student_id,subject_id" }));
    regs.reload();
  }
  function exportCsv() {
    downloadCsv(`${cls.name} ${sub.name}.csv`.replace(/[\\/:*?"<>|]/g, "-"), [["Student", ...cols.map((c) => c.label)],
      ...list.map((st) => [st.name, ...cols.map((c) => cellValue(c, map[st.id + "|" + sub.id], kind) ?? "")])]);
  }
  return (
    <>
      <div className="chips" role="tablist" aria-label={w.Subjects}>
        {subjects.map((s) => <button key={s.id} role="tab" aria-selected={s.id === sub.id} className={"chip" + (s.id === sub.id ? " is-on" : "")} onClick={() => setSubId(s.id)}>{s.name}</button>)}
      </div>
      <p className="gs-who">{sub.name}{teacher ? `, taught by ${teacher}` : ""}. {canEdit ? <>Type a mark from 0 to 100; it saves and the averages work themselves out. {boxes.data?.length ? "The shaded marks come from the gradebook: tap one to open it. " : null}<a href={`#/gradebook/${sub.id}`}>Open the gradebook</a> for assignments, quizzes, tests and more.</> : "You can look, but only this subject's teacher can change marks."}</p>
      {!students.length ? <Empty>This {w.class} has no students yet.</Empty> : !list.length ? (
        <Empty>Nobody has signed up for this course yet. Students sign up in the portal.{can("admin", "registrar") ? <> <button className="link" onClick={registerAll}>Sign up everyone in this programme</button></> : null}</Empty>
      ) : (
        <div className="scroll-x">
          <table className="gs">
            <thead><tr><th className="gs-name">Student</th>{cols.map((c) => <th key={c.label} title={c.label} className={c.avg ? "is-avg" : ""}>{c.short}</th>)}</tr></thead>
            <tbody>
              {list.map((st, row) => (
                <tr key={st.id}>
                  <th className="gs-name"><a href={`#/student/${st.id}/grades`}>{st.name}</a></th>
                  {cols.map((c) => {
                    const v = cellValue(c, map[st.id + "|" + sub.id], kind);
                    const fail = typeof v === "number" && v < school.pass_mark;
                    if (canEdit && fromBook(c)) return <td key={c.label} className={"is-book" + (fail ? " is-fail" : "")}><a href={`#/gradebook/${sub.id}/${c.slot}`} aria-label={`${st.name}, ${c.label}: ${v ?? "no mark"}. Open the gradebook`}>{v ?? "+"}</a></td>;
                    return c.slot && canEdit
                      ? <td key={c.label}><ScoreInput value={v} fail={fail} label={`${st.name}, ${c.label}`} row={row} slot={c.slot} onSave={(n) => save(st, c.slot, n)} /></td>
                      : <td key={c.label} className={(c.avg ? "is-avg " : "") + (fail ? "is-fail" : "")}>{v ?? ""}{isOpen(c, arrOf(st), kind) ? "*" : ""}</td>;
                  })}
                </tr>
              ))}
              {list.length > 1 ? <tr className="is-sum"><th className="gs-name">{w.Class} average</th>{cols.map((c) => <td key={c.label} className={c.avg ? "is-avg" : ""}>{columnMean(list.map((st) => cellValue(c, arrOf(st), kind))) ?? ""}</td>)}</tr> : null}
            </tbody>
          </table>
        </div>
      )}
      {open ? <p className="note">{OPEN_NOTE}</p> : null}
      <div className="stack"><button className="btn ghost" onClick={exportCsv}>Download these marks (CSV)</button></div>
    </>
  );
}

// ───────────── Attendance ─────────────
const MARKS = [["p", "Present"], ["a", "Absent"], ["l", "Late"], ["e", "Excused"]];
function Attendance({ cls, students, canMark }) {
  const { school } = useSchool();
  const [day, setDay] = useState(today());
  const q = useLoad(`${school.id}:att:${cls.id}:${day}`, () => run(from("attendance").select("student_id, status").eq("class_id", cls.id).eq("day", day)));
  const out = useOutbox();
  const marks = useMemo(() => {
    const m = {}; for (const r of q.data || []) m[r.student_id] = r.status;
    for (const o of out.pending) if (o.t === "att" && o.day === day) m[o.student_id] = o.status;
    return m;
  }, [q.data, out.pending, day]);
  const set = (list, status) => enqueue(list.map((st) => ({ t: "att", school_id: school.id, student_id: st.id, class_id: cls.id, day, status })));
  const n = (s) => students.filter((st) => marks[st.id] === s).length;
  const unmarked = students.filter((st) => !marks[st.id]);
  async function report() {
    const rows = await run(from("attendance").select("student_id, status").eq("class_id", cls.id).limit(50000));
    const c = {}; for (const r of rows) ((c[r.student_id] ||= { p: 0, a: 0, l: 0, e: 0 })[r.status]++);
    downloadCsv(`${cls.name} attendance.csv`.replace(/[\\/:*?"<>|]/g, "-"), [["Student", "Present", "Absent", "Late", "Excused"], ...students.map((s) => [s.name, c[s.id]?.p || 0, c[s.id]?.a || 0, c[s.id]?.l || 0, c[s.id]?.e || 0])]);
  }
  return (
    <>
      <div className="bar wrap">
        <Field label="Day"><input type="date" value={day} max={today()} onChange={(e) => e.target.value && setDay(e.target.value)} /></Field>
        {canMark && unmarked.length ? <button className="btn" onClick={() => set(unmarked, "p")}>Mark the other {unmarked.length} present</button> : null}
      </div>
      <p className="note" role="status">{longDate(day)}: {n("p")} present, {n("a")} absent, {n("l")} late, {n("e")} excused{unmarked.length ? `, ${unmarked.length} not marked` : ""}.</p>
      {!students.length ? <Empty>This class has no students yet.</Empty> : (
        <ul className="list att">
          {students.map((st) => (
            <li key={st.id}><div className="row">
              <span className="row-m"><span className="row-t">{st.name}</span></span>
              <span className="marks" role="group" aria-label={st.name}>
                {MARKS.map(([k, lab]) => (
                  <button key={k} type="button" disabled={!canMark} aria-pressed={marks[st.id] === k} title={lab} aria-label={lab}
                    className={"mark m-" + k + (marks[st.id] === k ? " is-on" : "")} onClick={() => set([st], marks[st.id] === k ? null : k)}>{lab[0]}</button>
                ))}
              </span>
            </div></li>
          ))}
        </ul>
      )}
      <p className="field-h">P present · A absent · L late · E excused. Tap again to clear.</p>
      <div className="stack"><button className="btn ghost" onClick={report}>Download the attendance totals (CSV)</button></div>
    </>
  );
}

// ───────────── Students in the class ─────────────
function Roster({ cls, students }) {
  const { can, w, years, year } = useSchool();
  const classes = useClasses();
  const [adding, setAdding] = useState(false);
  const canWrite = can("admin", "registrar");
  return (
    <>
      {students.length ? (
        <ul className="list">{students.map((s, i) => <Row key={s.id} href={`#/student/${s.id}`} lead={<span className="row-no" aria-hidden="true">{i + 1}</span>} title={s.name} sub={s.guardian ? `Parent: ${s.guardian}` : null} right={s.student_no} />)}</ul>
      ) : <Empty>No students in this {w.class} yet.</Empty>}
      {canWrite ? <div className="stack"><button type="button" className={"btn" + (students.length ? "" : " pri")} onClick={() => setAdding(true)}>Add students to {cls.name}</button></div> : null}
      {adding ? <BulkAdd opts={classOptions(classes.data, years, year)} initialClass={cls.id} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

// ───────────── Papers for this class ─────────────
const PAPERS = [["For the whole class", ["class_list", "notice", "timetable"]], ["For each student", ["report_card", "id_card", "transcript", "enrollment", "fee_statement", "clearance"]]];
function Papers({ cls }) {
  const { school, role, w } = useSchool();
  const list = templatesFor(school, role);
  return (
    <>
      {PAPERS.map(([title, ids]) => {
        const items = ids.map((id) => list.find((t) => t.id === id)).filter(Boolean);
        return items.length ? (
          <div key={title} className="block"><h2 className="h">{title.replace("class", w.class)}</h2>
            <ul className="list">{items.map((t) => <Row key={t.id} href={`${t.href}/class/${cls.id}`} title={t.name} sub={t.help} right="›" />)}</ul></div>
        ) : null;
      })}
      <p className="note">Each one opens ready to fill in for {cls.name}.</p>
    </>
  );
}

// ───────────── Who in this class owes fees ─────────────
const inParts = async (table, ids, year) => (await Promise.all(Array.from({ length: Math.ceil(ids.length / 60) }, (_, i) => run(from(table).select("*").eq("year_id", year).in("student_id", ids.slice(i * 60, i * 60 + 60)))))).flat();
function ClassFees({ cls, students }) {
  const { school, cur } = useSchool();
  const ids = students.map((s) => s.id);
  const q = useLoad(`${school.id}:fees:class:${cls.id}`, async () => {
    const [items, adjustments, payments] = await Promise.all([run(from("fee_items").select("*").eq("school_id", school.id).eq("year_id", cls.year_id)), inParts("fee_adjustments", ids, cls.year_id), inParts("payments", ids, cls.year_id)]);
    return { items, adjustments, payments };
  }, [ids.join()]);
  if (!ids.length) return <Empty>No students here yet, so nothing is billed.</Empty>;
  const rows = q.data ? students.map((s) => ({ ...s, ...feeSummary({ ...q.data, student: s, classes: [cls], yearId: cls.year_id }) })).sort((a, b) => b.balance - a.balance) : [];
  const total = (k) => rows.reduce((n, r) => n + r[k], 0);
  const owing = rows.filter((r) => r.balance > 0);
  return (
    <Status q={q}>
      <ul className="stats">
        <li><div className="stat"><b>{money(total("billed"), cur)}</b><span>Billed</span></div></li>
        <li><div className="stat"><b>{money(total("paidSum"), cur)}</b><span>Paid</span></div></li>
        <li><div className="stat"><b>{money(owing.reduce((n, r) => n + r.balance, 0), cur)}</b><span>Still owed by {owing.length}</span></div></li>
      </ul>
      {rows.some((r) => r.billed || r.paidSum) ? (
        <ul className="list">{rows.map((r) => <Row key={r.id} href={`#/student/${r.id}/fees`} title={r.name} sub={`Paid ${money(r.paidSum, cur)} of ${money(r.billed, cur)}`} right={r.balance > 0 ? <b className="bad-ink">{money(r.balance, cur)}</b> : <span>Paid up</span>} />)}</ul>
      ) : <Empty>Nothing billed yet. Add this year's fees under <a href="#/fees/items">Fees › Fee list</a>.</Empty>}
    </Status>
  );
}

// ───────────── Timetable ─────────────
function Timetable({ cls, subjects, canWrite }) {
  const { school, w } = useSchool();
  const q = useLoad(`${school.id}:tt:${cls.id}`, () => run(from("timetable").select("*").eq("class_id", cls.id).order("dow").order("starts")));
  const [edit, setEdit] = useState(null);
  const what = (r) => subjects.find((s) => s.id === r.subject_id)?.name || r.label || "—";
  const done = () => { setEdit(null); q.reload(); };
  return (
    <>
      {canWrite ? <div className="bar"><span /><button className="btn pri" onClick={() => setEdit({ dow: 1, starts: "08:00", ends: "08:45" })}>Add a period</button></div> : null}
      <Status q={q} empty="No timetable yet.">
        {DAYS.map((d, i) => {
          const rows = (q.data || []).filter((r) => r.dow === i + 1);
          return rows.length ? (
            <div key={d} className="block"><h2 className="h">{d}</h2>
              <ul className="list">{rows.map((r) => <Row key={r.id} title={what(r)} sub={`${r.starts.slice(0, 5)} to ${r.ends.slice(0, 5)}`} onClick={canWrite ? () => setEdit({ ...r, starts: r.starts.slice(0, 5), ends: r.ends.slice(0, 5) }) : undefined} />)}</ul>
            </div>
          ) : null;
        })}
      </Status>
      {edit ? (
        <Sheet title={edit.id ? "Edit period" : "New period"} onClose={() => setEdit(null)}>
          <Form initial={edit} fields={[
            { k: "dow", label: "Day", type: "select", required: true, options: DAYS.map((d, i) => [String(i + 1), d]) },
            { k: "starts", label: "Starts", type: "time", required: true, half: true }, { k: "ends", label: "Ends", type: "time", required: true, half: true },
            { k: "subject_id", label: w.Subject, type: "select", options: subjects.map((s) => [s.id, s.name]), empty: "None (use the label below)" },
            { k: "label", label: "Label", placeholder: "Break, Assembly, Exam: Mathematics…" },
          ]} onSubmit={async (v) => {
            const row = { ...v, dow: Number(v.dow) };
            await run(edit.id ? from("timetable").update(row).eq("id", edit.id) : from("timetable").insert({ ...row, school_id: school.id, class_id: cls.id }));
            done();
          }} onDelete={edit.id ? async () => { await run(from("timetable").delete().eq("id", edit.id)); done(); } : undefined} />
        </Sheet>
      ) : null}
    </>
  );
}

// ───────────── Setup: subjects, sponsor, moving students ─────────────
function Setup({ cls, students, subjects, members, reloadSubjects }) {
  const { school, w, years, year } = useSchool();
  const classes = useClasses();
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState("");
  const [moveTo, setMoveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const uni = school.kind === "university";
  const teachers = members.map((m) => [m.user_id, m.name]);
  const fields = [
    { k: "name", label: "Name", required: true },
    { k: "teacher_id", label: "Teacher", type: "select", options: teachers, empty: "Nobody yet", hint: "Only this person (plus the sponsor, registrar and administrators) can enter its marks." },
    ...(uni ? [{ k: "credits", label: "Credit hours", type: "number", required: true, min: 0.5, max: 30, step: 0.5 }] : []),
  ];
  const have = new Set(subjects.map((s) => s.name.toLowerCase()));
  const after = () => { setEdit(null); reloadSubjects(); refresh(`${school.id}:subjects:mine`); };
  async function quick(name) {
    try { await run(from("subjects").insert({ school_id: school.id, class_id: cls.id, name, position: subjects.length, credits: uni ? 3 : 1 })); after(); } catch (e) { setErr(e.message); }
  }
  async function move() {
    setBusy(true); setErr("");
    try {
      await run(from("students").update({ class_id: moveTo }).eq("class_id", cls.id).eq("status", "active"));
      refresh(`${school.id}:students`); setMoveTo("");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const others = classOptions(classes.data, years, year).filter(([cid]) => cid !== cls.id);
  return (
    <>
      <h2 className="h">{w.Subjects}</h2>
      {subjects.length ? <ul className="list">{subjects.map((s) => <Row key={s.id} title={s.name} sub={[members.find((m) => m.user_id === s.teacher_id)?.name || "No teacher yet", uni && `${Number(s.credits)} credits`].filter(Boolean).join(" · ")} right="Change" onClick={() => setEdit(s)} />)}</ul> : <Empty>No {w.subjects} yet.</Empty>}
      <div className="chips">
        {SUGGESTED[school.kind].filter((n) => !have.has(n.toLowerCase())).slice(0, 10).map((n) => <button key={n} className="chip" onClick={() => quick(n)}>+ {n}</button>)}
        <button className="chip is-on" onClick={() => setEdit({ credits: uni ? 3 : 1 })}>+ Another {w.subject}</button>
      </div>
      {err ? <p className="err" role="alert">{err}</p> : null}

      <h2 className="h">{w.Class} details</h2>
      <Form key={cls.name + cls.sponsor_id} initial={cls} submit="Save details" deleteLabel={`Delete this ${w.class}`} fields={[
        { k: "name", label: "Name", required: true },
        { k: "sponsor_id", label: w.sponsor, type: "select", options: teachers, empty: "Nobody yet", hint: "The sponsor can enter marks for every subject here." },
      ]} onSubmit={async (v) => { await run(from("classes").update(v).eq("id", cls.id)); refresh(`${school.id}:classes`); }}
        onDelete={async () => {
          if (students.length) throw new Error(`This ${w.class} still has ${plural(students.length)}. Move them first (below).`);
          await run(from("classes").delete().eq("id", cls.id)); refresh(`${school.id}:classes`, `${school.id}:stats`); go("classes");
        }} />

      <h2 className="h">Move everyone (promotion)</h2>
      <p className="note">At the end of the year, start the new school year in School settings, then move this {w.class}'s {students.length} students into their new {w.class}. Their old grades stay in the record for transcripts.</p>
      <div className="bar wrap">
        <select aria-label="Move to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}><option value="">Choose where to…</option>{others.map(([cid, n]) => <option key={cid} value={cid}>{n}</option>)}</select>
        <button className="btn" disabled={!moveTo || busy || !students.length} onClick={move}>Move {plural(students.length)}</button>
      </div>
      {edit ? (
        <Sheet title={edit.id ? `Edit ${w.subject}` : `New ${w.subject}`} onClose={() => setEdit(null)}>
          <Form fields={fields} initial={edit} deleteLabel={`Remove ${w.subject}`}
            onSubmit={async (v) => { await run(edit.id ? from("subjects").update(v).eq("id", edit.id) : from("subjects").insert({ ...v, school_id: school.id, class_id: cls.id, position: subjects.length })); after(); }}
            onDelete={edit.id ? async () => { await run(from("subjects").delete().eq("id", edit.id)); after(); } : undefined}>
            {edit.id ? <p className="field-h">Removing a {w.subject} also removes every mark entered for it.</p> : null}
          </Form>
        </Sheet>
      ) : null}
    </>
  );
}
