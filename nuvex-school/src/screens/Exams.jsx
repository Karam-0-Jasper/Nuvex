// Exams: set up an exam period, its papers (which class sits what, when and where), rooms and seats, then print
// timetables, exam cards and seating/attendance lists, and download the WAEC candidate list.
import { useMemo, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Field, Form, Page, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { useClasses, useSubjects } from "../data.js";
import { PrintJob } from "../docs.jsx";
import { parseRooms, roomsText, seatPlan } from "../exams.js";
import { downloadCsv, go, GENDER, longDate } from "../util.js";

const EXAM_FIELDS = [
  { k: "name", label: "Name of the exam", required: true, placeholder: "First semester exam" },
  { k: "starts", label: "First day", type: "date", half: true },
  { k: "ends", label: "Last day", type: "date", half: true },
  { k: "rules", label: "Rules printed on the timetables", type: "textarea", placeholder: "Be seated 15 minutes before each paper.\nNo phones in the exam room." },
];
const hhmm = (t) => (t || "").slice(0, 5);

export default function Exams() {
  const { school, can, year } = useSchool();
  const canWrite = can("admin", "registrar");
  const q = useLoad(year ? `${school.id}:exams:${year.id}` : null, () => run(from("exams").select("*").eq("school_id", school.id).eq("year_id", year.id).order("starts", { ascending: false, nullsFirst: true })));
  const [adding, setAdding] = useState(false);
  if (!year) return <Page title="Exams" back="more"><Empty>Set up a school year first (School settings).</Empty></Page>;
  return (
    <Page title="Exams" back="more" sub={year.name} actions={canWrite ? <button className="btn pri" onClick={() => setAdding(true)}>New exam</button> : null}>
      <p className="note">Set the papers once, then print timetables, exam cards and seating lists for every class from here.</p>
      <Status q={q} empty={canWrite ? "No exams yet. Tap “New exam” to set one up." : "No exams have been set up yet."}>
        <ul className="list">{(q.data || []).map((e) => <Row key={e.id} href={`#/exam/${e.id}`} title={e.name} sub={e.starts ? `${longDate(e.starts)}${e.ends && e.ends !== e.starts ? ` to ${longDate(e.ends)}` : ""}` : "Dates not set"} right="›" />)}</ul>
      </Status>
      {adding ? (
        <Sheet title="New exam" onClose={() => setAdding(false)}>
          <Form fields={EXAM_FIELDS} submit="Create exam" onSubmit={async (v) => {
            const [row] = await run(from("exams").insert({ ...v, school_id: school.id, year_id: year.id }).select());
            refresh(`${school.id}:exams`); setAdding(false); go(`exam/${row.id}`);
          }} />
        </Sheet>
      ) : null}
    </Page>
  );
}

/** One exam with its papers, and everything needed to seat and print it. */
function useExam(id) {
  const { school } = useSchool();
  return useLoad(`${school.id}:exam:${id}`, async () => {
    const [exams, papers] = await Promise.all([
      run(from("exams").select("*").eq("school_id", school.id).eq("id", id)),
      run(from("exam_papers").select("*").eq("school_id", school.id).eq("exam_id", id).order("day").order("starts").limit(2000)),
    ]);
    if (!exams.length) throw new Error("That exam no longer exists.");
    const subIds = [...new Set(papers.map((p) => p.subject_id).filter(Boolean))];
    const subjects = subIds.length ? await run(from("subjects").select("id, name").in("id", subIds)) : [];
    return { exam: exams[0], papers, subjects };
  });
}

export function ExamPage({ id, tab = "papers" }) {
  const { can } = useSchool();
  const q = useExam(id);
  const classes = useClasses();
  const data = q.data;
  const named = useMemo(() => {
    if (!data) return [];
    const cn = Object.fromEntries((classes.data || []).map((c) => [c.id, c.name]));
    const sn = Object.fromEntries(data.subjects.map((s) => [s.id, s.name]));
    return data.papers.map((p) => ({ ...p, what: p.label || sn[p.subject_id] || "Paper", className: cn[p.class_id] || "" }));
  }, [data, classes.data]);
  if (!data) return <Page title="Exam" back="exams"><Status q={q} /></Page>;
  const tabs = [["papers", "Papers"], ["seating", "Rooms & seats"], ["print", "Print"]];
  return (
    <Page title={data.exam.name} back="exams" sub={data.exam.starts ? `${longDate(data.exam.starts)}${data.exam.ends && data.exam.ends !== data.exam.starts ? ` to ${longDate(data.exam.ends)}` : ""}` : ""}>
      <Tabs tabs={tabs} value={tab} onChange={(t) => go(`exam/${id}/${t}`)} />
      {tab === "papers" ? <Papers exam={data.exam} papers={named} classes={classes.data || []} canWrite={can("admin", "registrar")} reload={q.reload} /> : null}
      {tab === "seating" ? <Seating exam={data.exam} papers={named} classes={classes.data || []} canWrite={can("admin", "registrar")} reload={q.reload} /> : null}
      {tab === "print" ? <Printing exam={data.exam} papers={named} classes={classes.data || []} /> : null}
    </Page>
  );
}

function Papers({ exam, papers, classes, canWrite, reload }) {
  const { school } = useSchool();
  const [edit, setEdit] = useState(null);
  const [editExam, setEditExam] = useState(false);
  const days = [...new Set(papers.map((p) => p.day))].sort();
  return (
    <>
      {canWrite ? <div className="actions"><button className="btn pri" onClick={() => setEdit({ day: exam.starts || "" })}>Add a paper</button><button className="btn" onClick={() => setEditExam(true)}>Edit exam details</button></div> : null}
      {days.length ? days.map((day) => (
        <div key={day} className="block">
          <h2 className="h">{longDate(day)}</h2>
          <ul className="list">{papers.filter((p) => p.day === day).map((p) => (
            <Row key={p.id} title={`${p.className} · ${p.what}`} sub={[`${hhmm(p.starts)}–${hhmm(p.ends)}`, p.room, p.invigilator && `Invigilator: ${p.invigilator}`].filter(Boolean).join(" · ")}
              onClick={canWrite ? () => setEdit(p) : undefined} />
          ))}</ul>
        </div>
      )) : <Empty>No papers yet.{canWrite ? " Add one paper for each class and subject." : ""}</Empty>}
      {edit ? <PaperSheet exam={exam} paper={edit} classes={classes} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} /> : null}
      {editExam ? (
        <Sheet title="Edit exam" onClose={() => setEditExam(false)}>
          <Form fields={EXAM_FIELDS} initial={exam} deleteLabel="Delete exam"
            onSubmit={async (v) => { await run(from("exams").update(v).eq("id", exam.id)); setEditExam(false); reload(); refresh(`${school.id}:exams`); }}
            onDelete={async () => { await run(from("exams").delete().eq("id", exam.id)); refresh(`${school.id}:exams`); go("exams"); }}>
            <p className="field-h">Deleting an exam also deletes its papers. Marks are not touched.</p>
          </Form>
        </Sheet>
      ) : null}
    </>
  );
}

function PaperSheet({ exam, paper, classes, onClose, onDone }) {
  const { school, year, w } = useSchool();
  const current = classes.filter((c) => c.year_id === (year?.id || exam.year_id));
  const [cls, setCls] = useState(paper.class_id || current[0]?.id || "");
  const subjects = useSubjects(cls);
  const roomNames = (exam.rooms || []).map((r) => r.name);
  const fields = [
    { k: "subject_id", label: w.Subject, type: "select", options: (subjects.data || []).map((s) => [s.id, s.name]), empty: "Something else (name it below)" },
    { k: "label", label: "Name of the paper", hint: `Only if it is not one of the ${w.subjects} above, e.g. “General paper”.` },
    { k: "day", label: "Day", type: "date", required: true, half: true, min: exam.starts || undefined, max: exam.ends || undefined },
    { k: "starts", label: "Starts", type: "time", required: true, half: true },
    { k: "ends", label: "Ends", type: "time", required: true, half: true },
    roomNames.length ? { k: "room", label: "Room", type: "select", options: roomNames.map((r) => [r, r]), half: true } : { k: "room", label: "Room", half: true },
    { k: "invigilator", label: "Invigilator", placeholder: "Who watches the room" },
  ];
  return (
    <Sheet title={paper.id ? "Edit paper" : "New paper"} onClose={onClose}>
      <Field label={w.Class}>
        <select value={cls} onChange={(e) => setCls(e.target.value)} disabled={Boolean(paper.id)}>
          {current.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Form key={cls + (subjects.data ? "1" : "0")} fields={fields} initial={{ ...paper, starts: hhmm(paper.starts), ends: hhmm(paper.ends) }} deleteLabel="Delete paper"
        submit={paper.id ? "Save" : "Add paper"}
        onSubmit={async (v) => {
          if (!cls) throw new Error(`Pick a ${w.class} first.`);
          if (!v.subject_id && !v.label) throw new Error(`Pick a ${w.subject}, or name the paper.`);
          if (v.ends <= v.starts) throw new Error("The paper must end after it starts.");
          const row = { ...v, class_id: cls };
          await run(paper.id ? from("exam_papers").update(row).eq("id", paper.id) : from("exam_papers").insert({ ...row, school_id: school.id, exam_id: exam.id }));
          onDone();
        }}
        onDelete={paper.id ? async () => { await run(from("exam_papers").delete().eq("id", paper.id)); onDone(); } : undefined} />
    </Sheet>
  );
}

/** Students sitting this exam: everyone active in a class that has at least one paper. */
function useCandidates(exam, papers, classes) {
  const { school } = useSchool();
  const ids = [...new Set(papers.map((p) => p.class_id))];
  const order = classes.filter((c) => ids.includes(c.id)).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  const q = useLoad(ids.length ? `${school.id}:exam-students:${exam.id}:${ids.join(",")}` : null,
    () => run(from("students").select("id, name, student_no, class_id, gender, dob, nationality, guardian_phone").eq("school_id", school.id).in("class_id", ids).eq("status", "active").order("name").limit(10000)));
  const plan = useMemo(() => (q.data ? seatPlan(q.data, order, exam.rooms || []) : null), [q.data, exam.rooms, order.map((c) => c.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return { q, order, plan };
}

function Seating({ exam, papers, classes, canWrite, reload }) {
  const { school } = useSchool();
  const { q, plan } = useCandidates(exam, papers, classes);
  const [text, setText] = useState(roomsText(exam.rooms));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState(null);
  const parsed = parseRooms(text);
  const seats = (exam.rooms || []).reduce((n, r) => n + r.seats, 0);
  async function save(e) {
    e.preventDefault();
    if (parsed.bad.length) return setMsg(`Could not read: “${parsed.bad[0]}”. Write the room name, then the number of seats.`);
    setBusy(true); setMsg("");
    try { await run(from("exams").update({ rooms: parsed.rooms }).eq("id", exam.id)); reload(); setMsg("Saved."); } catch (e2) { setMsg(e2.message); }
    setBusy(false);
  }
  return (
    <>
      {canWrite ? (
        <form className="form" onSubmit={save}>
          <Field label="Rooms and seats, one room per line" hint="For example “Hall A, 60”. Rooms fill in this order.">
            <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Hall A, 60\nRoom 4, 30"} />
          </Field>
          {msg ? <p className={msg === "Saved." ? "note" : "err"} role="status">{msg}</p> : null}
          <button className="btn pri" disabled={busy}>{busy ? "Saving…" : "Save rooms"}</button>
        </form>
      ) : null}
      {!papers.length ? <Empty>Add papers first: seats are given to students of the classes that sit this exam.</Empty> : (
        <Status q={q}>
          {plan ? (
            <>
              <ul className="stats">
                <li><div className="stat"><b>{q.data.length}</b><span>Students sitting</span></div></li>
                <li><div className="stat"><b>{seats}</b><span>Seats in {exam.rooms.length} room{exam.rooms.length === 1 ? "" : "s"}</span></div></li>
              </ul>
              {plan.unseated.length ? <p className="note warn" role="alert">{plan.unseated.length} student{plan.unseated.length === 1 ? " has" : "s have"} no seat. Add a room or more seats.</p> : null}
              {plan.rooms.length ? <ul className="list">{plan.rooms.map((r) => <Row key={r.name} title={r.name} sub={`${r.list.length} of ${r.seats} seats used`} />)}</ul> : null}
              <p className="note">Classes are seated in turns, so neighbours usually sit different papers. Print the seating lists after the last student has been added, so they match the exam cards.</p>
              {plan.rooms.some((r) => r.list.length) ? (
                <button className="btn" onClick={() => setJob({ id: Date.now(), pages: plan.rooms.filter((r) => r.list.length).map((room) => ({ type: "seating_list", d: { exam, room } })) })}>
                  Print seating & attendance lists
                </button>
              ) : null}
            </>
          ) : null}
        </Status>
      )}
      {job ? <PrintJob key={job.id} school={school} pages={job.pages} /> : null}
    </>
  );
}

function Printing({ exam, papers, classes }) {
  const { school, can, year, w } = useSchool();
  const { q, order, plan } = useCandidates(exam, papers, classes);
  const [cls, setCls] = useState("");
  const [paidOnly, setPaidOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [job, setJob] = useState(null);
  const yearName = (id) => (classes.find((c) => c.id === id) && year && classes.find((c) => c.id === id).year_id === year.id ? year.name : "");
  const pick = cls || order[0]?.id || "";
  const clsObj = (id) => { const c = classes.find((x) => x.id === id); return c ? { id: c.id, name: c.name, year: yearName(id) } : null; };
  const canFees = can("admin", "bursar", "registrar");

  async function cards() {
    setBusy(true); setErr("");
    try {
      let list = (q.data || []).filter((s) => s.class_id === pick);
      if (paidOnly) {
        const bal = await rpc("fee_balances", { p_school: school.id, p_year: exam.year_id });
        const owes = new Set(bal.filter((b) => Number(b.billed) - Number(b.paid) > 0.005).map((b) => b.student_id));
        list = list.filter((s) => !owes.has(s.id));
      }
      if (!list.length) throw new Error(paidOnly ? "Nobody in this class has paid all their fees yet." : "No active students in this class.");
      const photos = {};
      for (let i = 0; i < list.length; i += 100) {
        const rows = await run(from("student_photos").select("student_id, data").in("student_id", list.slice(i, i + 100).map((s) => s.id)));
        rows.forEach((r) => { photos[r.student_id] = r.data; });
      }
      const d = { exam, papers, photos, seats: plan?.byStudent, cleared: paidOnly };
      setJob({ id: Date.now(), pages: list.map((st) => ({ type: "exam_card", st, cls: clsObj(pick), d })) });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  function waec() {
    const list = (q.data || []).filter((s) => s.class_id === pick);
    downloadCsv(`candidates-${(clsObj(pick)?.name || "class").replace(/\W+/g, "-")}.csv`, [["No.", "Full name", "Sex", "Date of birth", "Student number", "Nationality", "Guardian phone"],
      ...list.map((s, i) => [i + 1, s.name, GENDER[s.gender] || "", s.dob || "", s.student_no, s.nationality || "", s.guardian_phone || ""])]);
  }

  if (!papers.length) return <Empty>Add papers first.</Empty>;
  return (
    <>
      <h2 className="h">Timetables</h2>
      <div className="actions">
        <button className="btn" onClick={() => setJob({ id: Date.now(), pages: [{ type: "exam_master", d: { exam, papers } }] })}>Full timetable (staff room)</button>
        <button className="btn" onClick={() => setJob({ id: Date.now(), pages: order.map((c) => ({ type: "exam_timetable", cls: clsObj(c.id), d: { exam, papers } })) })}>One for each {w.class} ({order.length})</button>
      </div>
      <h2 className="h">Exam cards and candidate list</h2>
      <Status q={q}>
        <div className="form">
          <Field label={w.Class}>
            <select value={pick} onChange={(e) => setCls(e.target.value)}>{order.map((c) => <option key={c.id} value={c.id}>{c.name} ({(q.data || []).filter((s) => s.class_id === c.id).length})</option>)}</select>
          </Field>
          {canFees ? (
            <label className="check"><input type="checkbox" checked={paidOnly} onChange={(e) => setPaidOnly(e.target.checked)} /> Only students who have paid all their fees (the card then says “Fees cleared”)</label>
          ) : null}
          {err ? <p className="err" role="alert">{err}</p> : null}
          <div className="actions">
            <button className="btn pri" disabled={busy || !pick} onClick={cards}>{busy ? "Preparing…" : "Print exam cards"}</button>
            <button className="btn" disabled={!pick} onClick={waec}>Download candidate list (CSV)</button>
          </div>
          <p className="field-h">Cards show each student's photo, seat and papers, two to a page. The candidate list has the details national exam (WAEC) registration usually asks for. Check them against the current WAEC form.</p>
        </div>
      </Status>
      {job ? <PrintJob key={job.id} school={school} pages={job.pages} /> : null}
    </>
  );
}
