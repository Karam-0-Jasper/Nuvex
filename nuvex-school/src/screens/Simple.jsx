// Smaller modules: library, notices and the school-wide conduct list.
import { useState } from "react";
import { from, refresh, run, useLoad } from "../db.js";
import { Crud, Empty, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { StudentPicker } from "../pickers.jsx";
import { go, longDate, shortDate, today } from "../util.js";

export function Library({ tab = "books" }) {
  const { school, can } = useSchool();
  const canWrite = can("admin", "librarian");
  return (
    <Page title="Library" back="more">
      <Tabs tabs={[["books", "Books"], ["loans", "Out on loan"]]} value={tab} onChange={(t) => go(`library/${t}`)} />
      {tab === "loans" ? <Loans canWrite={canWrite} /> : (
        <Crud table="books" order="title" noun="book" canWrite={canWrite} addLabel="Add a book" defaults={{ copies: 1 }} emptyText="No books listed yet."
          title={(r) => r.title} sub={(r) => [r.author, r.shelf && "Shelf " + r.shelf].filter(Boolean).join(" · ")} right={(r) => `${r.copies} cop${r.copies === 1 ? "y" : "ies"}`}
          after={() => refresh(`${school.id}:loans`)}
          fields={[{ k: "title", label: "Title", required: true }, { k: "author", label: "Author" }, { k: "shelf", label: "Shelf", half: true }, { k: "copies", label: "Copies owned", type: "number", required: true, min: 0, half: true }]} />
      )}
    </Page>
  );
}

function Loans({ canWrite }) {
  const { school } = useSchool();
  const q = useLoad(`${school.id}:loans`, async () => {
    const [loans, books] = await Promise.all([run(from("loans").select("*").eq("school_id", school.id).is("returned_on", null).order("out_on").limit(1000)), run(from("books").select("*").eq("school_id", school.id).order("title").limit(5000))]);
    const ids = [...new Set(loans.map((l) => l.student_id))].slice(0, 200);
    const students = ids.length ? await run(from("students").select("id, name, student_no").in("id", ids)) : [];
    return { loans: loans.map((l) => ({ ...l, book: books.find((b) => b.id === l.book_id), student: students.find((s) => s.id === l.student_id) })), books };
  });
  const [lend, setLend] = useState(null); // { student } once chosen
  const [book, setBook] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState("");
  const out = (id) => (q.data?.loans || []).filter((l) => l.book_id === id).length;
  const done = () => { setLend(null); setBook(""); setDue(""); q.reload(); refresh(`${school.id}:stats`); };
  async function save(e) {
    e.preventDefault(); setErr("");
    try { await run(from("loans").insert({ school_id: school.id, book_id: book, student_id: lend.student.id, due_on: due || null })); done(); } catch (e2) { setErr(e2.message); }
  }
  async function back(l) {
    try { await run(from("loans").update({ returned_on: today() }).eq("id", l.id)); done(); } catch (e2) { setErr(e2.message); }
  }
  return (
    <>
      {canWrite ? <div className="bar"><span /><button className="btn pri" onClick={() => setLend({})}>Lend a book</button></div> : null}
      {err && !lend ? <p className="err" role="alert">{err}</p> : null}
      <Status q={q}>
        {q.data?.loans.length ? <ul className="list">{q.data.loans.map((l) => (
          <Row key={l.id} title={l.book?.title || "Book"} sub={`${l.student?.name || "Student"} · out ${shortDate(l.out_on)}${l.due_on ? ` · due ${shortDate(l.due_on)}` : ""}`}
            right={<>{l.due_on && l.due_on < today() ? <Pill tone="bad">late</Pill> : null}{canWrite ? <button className="btn" onClick={() => back(l)}>Returned</button> : null}</>} />
        ))}</ul> : <Empty>No books are out right now.</Empty>}
      </Status>
      {lend ? (
        <Sheet title="Lend a book" onClose={() => setLend(null)}>
          {!lend.student ? <StudentPicker label="Who is borrowing?" onPick={(student) => setLend({ student })} /> : (
            <form className="form" onSubmit={save}>
              <p>Borrower: <b>{lend.student.name}</b></p>
              <label className="field"><span className="field-l">Book</span>
                <select required value={book} onChange={(e) => setBook(e.target.value)}><option value="">Choose…</option>
                  {(q.data?.books || []).map((b) => { const left = b.copies - out(b.id); return <option key={b.id} value={b.id} disabled={left <= 0}>{b.title} ({left > 0 ? `${left} in` : "all out"})</option>; })}</select></label>
              <label className="field"><span className="field-l">Due back</span><input type="date" value={due} min={today()} onChange={(e) => setDue(e.target.value)} /></label>
              {err ? <p className="err" role="alert">{err}</p> : null}
              <button className="btn pri">Lend it</button>
            </form>
          )}
        </Sheet>
      ) : null}
    </>
  );
}

const AUDIENCE = { all: "Everyone", staff: "Staff only", students: "Students and parents" };
export function Notices() {
  const { school, can } = useSchool();
  return (
    <Page title="Notices" back="more" sub="Students and parents read these in the portal">
      <Crud table="announcements" order="created_at" asc={false} noun="notice" canWrite={can("admin", "registrar")} addLabel="Write a notice" defaults={{ audience: "all" }} emptyText="No notices yet." searchable={false} limit={200}
        title={(r) => r.title} sub={(r) => `${longDate(r.created_at)} · ${AUDIENCE[r.audience]}${r.body ? " · " + r.body.slice(0, 120) : ""}`}
        after={() => refresh(`${school.id}:notices`)}
        fields={[{ k: "title", label: "Title", required: true }, { k: "body", label: "Message", type: "textarea", rows: 6 }, { k: "audience", label: "Who should see it", type: "select", required: true, options: Object.entries(AUDIENCE) }]} />
    </Page>
  );
}

export function Discipline() {
  const { school, can } = useSchool();
  const q = useLoad(`${school.id}:incidents:all`, async () => {
    const rows = await run(from("incidents").select("*").eq("school_id", school.id).order("day", { ascending: false }).limit(200));
    const ids = [...new Set(rows.map((r) => r.student_id))];
    const students = ids.length ? await run(from("students").select("id, name").in("id", ids)) : [];
    return rows.map((r) => ({ ...r, student: students.find((s) => s.id === r.student_id)?.name || "Student" }));
  });
  const [picking, setPicking] = useState(false);
  return (
    <Page title="Discipline" back="more" sub={can("admin", "registrar") ? "All conduct reports" : "Reports you wrote"} actions={<button className="btn pri" onClick={() => setPicking(true)}>Report</button>}>
      <Status q={q} empty="No conduct reports.">
        <ul className="list">{(q.data || []).map((r) => <Row key={r.id} href={`#/student/${r.student_id}/conduct`} title={`${r.student}: ${r.kind}`} sub={[shortDate(r.day), r.action && "Action: " + r.action].filter(Boolean).join(" · ")} right="›" />)}</ul>
      </Status>
      {picking ? <Sheet title="Who is the report about?" onClose={() => setPicking(false)}><StudentPicker onPick={(s) => go(`student/${s.id}/conduct`)} /></Sheet> : null}
    </Page>
  );
}
