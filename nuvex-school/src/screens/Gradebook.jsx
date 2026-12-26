// The teacher's gradebook. For each marking period the teacher keeps boxes (attendance, quiz, test, exam…), each out of so
// many points, and types what every student got. The database adds them up into the period's mark out of 100, so averages,
// report cards and transcripts follow by themselves (private.book_total in supabase/schema.sql).
import { useMemo, useState } from "react";
import { enqueue, from, refresh, rpc, run, useLoad, useOutbox } from "../db.js";
import { Empty, Field, Form, Page, Row, Sheet, Status, useSchool } from "../ui.jsx";
import { allRows, useClasses, useClassStudents } from "../data.js";
import { ScoreInput } from "../cells.jsx";
import { NameBox, nameList } from "../names.jsx";
import { colsFor, scoreMap, SUGGESTED } from "../grades.js";
import { downloadCsv, go } from "../util.js";

export const KINDS = [["attendance", "Attendance"], ["participation", "Participation"], ["assignment", "Assignment"], ["quiz", "Quiz"], ["presentation", "Presentation"], ["project", "Project"], ["test", "Test"], ["exam", "Exam"], ["other", "Other"]];
const pts = (n) => String(Number(n));

export default function Gradebook({ subject, period }) {
  return subject ? <Book key={subject} id={subject} period={Number(period) || 0} /> : <MyClasses />;
}

/** Subjects this person may mark: their own first; the office also sees everyone else's. */
function useMySubjects() {
  const { school, me, can } = useSchool();
  const classes = useClasses();
  const q = useLoad(`${school.id}:subjects:all`, () => allRows(() => from("subjects").select("*").eq("school_id", school.id).order("position").order("id")));
  const cls = (id) => classes.data?.find((c) => c.id === id);
  const all = (q.data || []).map((s) => ({ ...s, cls: cls(s.class_id) })).filter((s) => s.cls);
  const own = all.filter((s) => s.teacher_id === me.id || s.cls.sponsor_id === me.id);
  return { q: classes.data ? q : classes, own, others: can("admin", "registrar") ? all.filter((s) => !own.includes(s)) : [] };
}

function MyClasses() {
  const { school, year, w, can } = useSchool();
  const { q, own, others } = useMySubjects();
  const [adding, setAdding] = useState(false);
  const now = (list) => list.filter((s) => s.cls.year_id === year?.id);
  const byClass = Object.values(now(others).reduce((o, s) => { (o[s.class_id] ||= { cls: s.cls, list: [] }).list.push(s); return o; }, {})).sort((a, b) => a.cls.position - b.cls.position || a.cls.name.localeCompare(b.cls.name));
  const build = can("admin", "registrar") || (can("teacher") && school.teachers_build !== false);
  const row = (s, name) => <Row key={s.id} href={`#/gradebook/${s.id}`} title={name} sub={name === s.name ? null : s.name} right="›" />;
  if (!can("admin", "registrar", "teacher")) return <Page title="Gradebook" back="more"><Empty>Only teachers and the school office have a gradebook.</Empty></Page>;
  return (
    <Page title="Gradebook" sub={year ? `School year ${year.name}` : ""} actions={build && year ? <button className="btn pri" onClick={() => setAdding(true)}>New {w.class}</button> : null}>
      <Status q={q}>
        <h2 className="h">Your {w.classes}</h2>
        {now(own).length ? <ul className="list">{now(own).map((s) => row(s, s.cls.name))}</ul>
          : <Empty>{build ? `Nothing here yet. Tap “New ${w.class}”, write the ${w.subject} you teach, then type the students' names or take a picture of them.` : `Nothing here yet. Ask your administrator to put your name on the ${w.subjects} you teach.`}</Empty>}
        {byClass.map((g) => <div key={g.cls.id} className="block"><h2 className="h">{g.cls.name}</h2><ul className="list">{g.list.map((s) => row(s, s.name))}</ul></div>)}
      </Status>
      {adding ? <StartClass onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}

function StartClass({ onClose }) {
  const { school, year, w } = useSchool();
  const classes = useClasses();
  const [cls, setCls] = useState("");
  const [sub, setSub] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const names = nameList(text);
  const list = (classes.data || []).filter((c) => c.year_id === year.id);
  const known = list.some((c) => c.name.toLowerCase() === cls.trim().replace(/\s+/g, " ").toLowerCase());
  async function start(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const id = await rpc("start_class", { p_school: school.id, p_class: cls, p_subject: sub, p_names: names });
      refresh(`${school.id}:classes`, `${school.id}:subjects`, `${school.id}:students`, `${school.id}:stats`);
      onClose(); go(`gradebook/${id}/1`);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Sheet title={`New ${w.class}`} onClose={onClose}>
      <form className="form" onSubmit={start}>
        <Field label={w.Class} half><input required maxLength={80} list="gb-c" value={cls} onChange={(e) => setCls(e.target.value)} placeholder={school.kind === "university" ? "BSc Nursing · Year 1" : "Grade 8"} autoComplete="off" /></Field>
        <Field label={`${w.Subject} you teach`} half><input required maxLength={80} list="gb-s" value={sub} onChange={(e) => setSub(e.target.value)} placeholder={SUGGESTED[school.kind][0]} autoComplete="off" /></Field>
        <datalist id="gb-c">{list.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        <datalist id="gb-s">{SUGGESTED[school.kind].map((s) => <option key={s} value={s} />)}</datalist>
        {known ? <p className="field-h full">{cls.trim()} is already in the school: the students in it will be there, so add only names that are missing.</p> : null}
        <div className="full"><NameBox value={text} onChange={setText} /></div>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <div className="form-foot"><button className="btn pri" disabled={busy}>{busy ? "Making it…" : names.length ? `Start with ${names.length} name${names.length === 1 ? "" : "s"}` : `Start the ${w.class}`}</button></div>
      </form>
    </Sheet>
  );
}

function Book({ id, period }) {
  const { school, me, can, w } = useSchool();
  const { q, own, others } = useMySubjects();
  const sub = [...own, ...others].find((s) => s.id === id);
  if (!sub) return <Page title="Gradebook" back="gradebook"><Status q={q}><Empty>You don't mark that {w.subject}, or it no longer exists.</Empty></Status></Page>;
  const slots = colsFor(school.kind).filter((c) => c.slot);
  return <PeriodSheet sub={sub} slots={slots} slot={slots.some((c) => c.slot === period) ? period : 0}
    mayFill={can("admin", "registrar") || (can("teacher") && school.teachers_build !== false && (sub.teacher_id === me.id || sub.cls.sponsor_id === me.id))} />;
}

const remember = (id, slot) => { try { localStorage.setItem("ns.c.gb." + id, slot); } catch { /* ignore */ } };
const lastSlot = (id) => { try { return Number(localStorage.getItem("ns.c.gb." + id)) || 1; } catch { return 1; } };

function PeriodSheet({ sub, slots, slot: asked, mayFill }) {
  const { school, w } = useSchool();
  const slot = asked || Math.min(lastSlot(sub.id), slots.length);
  const col = slots.find((c) => c.slot === slot);
  const students = useClassStudents(sub.class_id);
  const regs = useLoad(school.kind === "university" ? `${school.id}:regs:${sub.id}` : null, () => run(from("course_regs").select("student_id").eq("subject_id", sub.id)));
  const book = useLoad(`${school.id}:book:${sub.id}:${slot}`, async () => {
    const items = await run(from("grade_items").select("*").eq("subject_id", sub.id).eq("period", slot).order("position").order("created_at"));
    const marks = items.length ? await allRows(() => from("grade_marks").select("item_id, student_id, points").in("item_id", items.map((i) => i.id)).order("item_id").order("student_id")) : [];
    return { items, marks };
  });
  const scores = useLoad(`${school.id}:scores:${sub.id}`, () => run(from("scores").select("*").eq("subject_id", sub.id).limit(20000)));
  const out = useOutbox();
  const [sheet, setSheet] = useState(null); // "names" | an item ({} = a new one)
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const items = book.data?.items || [];
  const got = useMemo(() => {
    const m = {};
    for (const r of book.data?.marks || []) m[r.student_id + "|" + r.item_id] = Number(r.points);
    for (const o of out.pending) if (o.t === "pt" && o.subject_id === sub.id) m[o.student_id + "|" + o.item_id] = o.points;
    return m;
  }, [book.data, out.pending, sub.id]);
  const typed = useMemo(() => scoreMap(scores.data), [scores.data]);
  const list = (students.data || []).filter((s) => !regs.data || regs.data.some((r) => r.student_id === s.id));
  const possible = items.reduce((n, i) => n + Number(i.out_of), 0);
  /** The same sum the database does, so the total moves while you type, also with no signal. */
  const total = (st) => {
    let have = 0, of = 0;
    for (const i of items) { const p = got[st.id + "|" + i.id]; if (p != null) { have += p; of += Number(i.out_of); } }
    return of ? { have, of, mark: Math.round((100 * have) / of) } : null;
  };
  const before = (st) => typed[st.id + "|" + sub.id]?.[slot - 1]; // a mark typed straight into the grade sheet
  const save = (st, i, points) => enqueue([{ t: "pt", school_id: school.id, item_id: i.id, subject_id: sub.id, student_id: st.id, points }]);
  const parse = (i) => (t) => {
    const x = String(t).trim().replace(",", ".");
    if (x === "") return null;
    return /^\d{1,4}(\.\d{1,2})?$/.test(x) && Number(x) <= Number(i.out_of) ? Number(x) : undefined;
  };
  async function usual() {
    setBusy(true); setErr("");
    try { await rpc("usual_boxes", { p_subject: sub.id, p_period: slot }); await book.reload(); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const after = () => { setSheet(null); refresh(`${school.id}:book:${sub.id}`, `${school.id}:scores:${sub.id}`, `${school.id}:record:`); };
  function exportCsv() {
    downloadCsv(`${sub.cls.name} ${sub.name} ${col.label}.csv`.replace(/[\\/:*?"<>|]/g, "-"), [["Student", ...items.map((i) => `${i.title} /${pts(i.out_of)}`), "Mark out of 100"],
      ...list.map((st) => [st.name, ...items.map((i) => got[st.id + "|" + i.id] ?? ""), total(st)?.mark ?? before(st) ?? ""])]);
  }
  return (
    <Page title={sub.cls.name} back="gradebook" sub={`${sub.name} · ${col.label}`} actions={mayFill ? <button className="btn" onClick={() => setSheet("names")}>Add names</button> : null}>
      <nav className="gb-slots" aria-label="Marking period">
        {slots.map((c) => <a key={c.slot} href={`#/gradebook/${sub.id}/${c.slot}`} aria-current={c.slot === slot ? "page" : undefined} aria-label={c.label} onClick={() => remember(sub.id, c.slot)}>{c.short}</a>)}
      </nav>
      {students.stale || book.stale ? <p className="note warn">No connection: showing the last saved copy. Points you enter are kept and sent later.</p> : null}
      {err ? <p className="err" role="alert">{err}</p> : null}
      <Status q={book}>
        <Status q={students}>
          {!list.length ? <Empty>No students yet. {mayFill ? <button className="link" onClick={() => setSheet("names")}>Type their names or take a picture of the list</button> : "The school office adds them."}</Empty> : null}
          {!items.length ? (
            <div className="block">
              <p className="note">No boxes for the {col.label} yet. The usual set is attendance, participation, assignment, quiz, presentation, test and exam, 100 points together. You can change any of them.</p>
              <div className="actions"><button className="btn pri" disabled={busy} onClick={usual}>{busy ? "One moment…" : "Put in the usual boxes"}</button><button className="btn" onClick={() => setSheet({})}>Add my own box</button></div>
            </div>
          ) : (
            <>
              <p className="gs-who">Type the points each student got. It saves by itself. A box left empty does not count; type 0 for missed work. Tap a heading to change that box.</p>
              {list.length ? (
                <div className="scroll-x">
                  <table className="gs gb">
                    <thead><tr><th className="gs-name">Student</th>
                      {items.map((i) => <th key={i.id}><button type="button" onClick={() => setSheet(i)} aria-label={`Change ${i.title}, out of ${pts(i.out_of)}`}><span>{i.title}</span><small>/{pts(i.out_of)}</small></button></th>)}
                      <th className="is-avg">Mark<small>/100</small></th></tr></thead>
                    <tbody>
                      {list.map((st, row) => {
                        const t = total(st), mark = t?.mark ?? before(st);
                        return (
                          <tr key={st.id}><th className="gs-name"><a href={`#/student/${st.id}/grades`}>{st.name}</a></th>
                            {items.map((i) => <td key={i.id}><ScoreInput value={got[st.id + "|" + i.id]} label={`${st.name}, ${i.title}, out of ${pts(i.out_of)}`} row={row} slot={i.id} parse={parse(i)} max={7} onSave={(n) => save(st, i, n)} /></td>)}
                            <td className={"is-avg" + (mark != null && mark < school.pass_mark ? " is-fail" : "")} title={t ? `${pts(Math.round(t.have * 100) / 100)} of ${pts(t.of)} points` : undefined}>{mark ?? ""}</td></tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <div className="actions"><button className="btn" onClick={() => setSheet({})}>Add a box</button><button className="btn ghost" onClick={exportCsv}>Download (CSV)</button></div>
              <p className="note">{pts(possible)} points in all. The mark is the points a student got out of the points they were given, turned into 100. It goes to the <a href={`#/class/${sub.class_id}/grades/${sub.id}`}>grade sheet</a>, where the semester and year averages work themselves out.</p>
            </>
          )}
        </Status>
      </Status>
      {sheet === "names" ? <AddNames sub={sub} onClose={() => setSheet(null)} /> : null}
      {sheet && sheet !== "names" ? <BoxSheet item={sheet} sub={sub} slot={slot} position={items.length ? Math.max(...items.map((i) => i.position)) + 1 : 0} onClose={() => setSheet(null)} onDone={after}
        blanks={sheet.id ? list.filter((st) => got[st.id + "|" + sheet.id] == null) : []} fill={(sts) => { enqueue(sts.map((st) => ({ t: "pt", school_id: school.id, item_id: sheet.id, subject_id: sub.id, student_id: st.id, points: Number(sheet.out_of) }))); setSheet(null); }} /> : null}
    </Page>
  );
}

/** Change, add or remove one box. */
function BoxSheet({ item, sub, slot, position, blanks, fill, onClose, onDone }) {
  const { school } = useSchool();
  return (
    <Sheet title={item.id ? item.title : "New box"} onClose={onClose}>
      <Form initial={item.id ? { ...item, out_of: Number(item.out_of) } : { kind: "quiz", out_of: 10 }} submit={item.id ? "Save" : "Add this box"} deleteLabel="Remove this box" fields={[
        { k: "kind", label: "What is it?", type: "select", required: true, options: KINDS, half: true },
        { k: "out_of", label: "Out of (points)", type: "number", required: true, min: 0.5, max: 1000, step: 0.5, half: true },
        { k: "title", label: "Name", placeholder: "Quiz 2 (leave empty to use the kind)" },
      ]} onSubmit={async (v) => {
        const row = { ...v, title: (v.title || KINDS.find(([k]) => k === v.kind)[1]).slice(0, 40) };
        await run(item.id ? from("grade_items").update(row).eq("id", item.id) : from("grade_items").insert({ ...row, school_id: school.id, subject_id: sub.id, period: slot, position }));
        onDone();
      }} onDelete={item.id ? async () => { await run(from("grade_items").delete().eq("id", item.id)); onDone(); } : undefined}>
        {item.id && blanks.length ? <div className="full"><button type="button" className="btn" onClick={() => fill(blanks)}>Give full points to the {blanks.length} still empty</button></div> : null}
        {item.id ? <p className="field-h full">Removing a box also removes the points in it, and the marks are worked out again without it.</p> : null}
      </Form>
    </Sheet>
  );
}

function AddNames({ sub, onClose }) {
  const { school } = useSchool();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const names = nameList(text);
  async function add(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await rpc("add_names", { p_subject: sub.id, p_names: names });
      refresh(`${school.id}:students`, `${school.id}:regs:${sub.id}`, `${school.id}:stats`); onClose();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <Sheet title={`Add names to ${sub.cls.name}`} onClose={onClose}>
      <form className="form" onSubmit={add}>
        <div className="full"><NameBox value={text} onChange={setText} hint="Student numbers are given automatically. A name already in the class is not added twice." /></div>
        {err ? <p className="err" role="alert">{err}</p> : null}
        <div className="form-foot"><button className="btn pri" disabled={busy || !names.length}>{busy ? "Adding…" : `Add ${names.length} name${names.length === 1 ? "" : "s"}`}</button></div>
      </form>
    </Sheet>
  );
}
