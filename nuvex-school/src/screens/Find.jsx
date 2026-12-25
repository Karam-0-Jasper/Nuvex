// Search the whole school from Home: students, staff, classes, the app's sections and templates, as you type.
// Classes, sections and templates are already on the phone, so they answer at once and with no signal.
import { useEffect, useMemo, useState } from "react";
import { from, run } from "../db.js";
import { Row, useSchool } from "../ui.jsx";
import { classOptions, matchWords } from "../data.js";
import { searchTemplates } from "../gallery.jsx";

const SHOW = 8;
const STAFF_ROLES = ["admin", "registrar", "bursar"]; // the only roles the database lets read staff records

/** folders = the sections on Home (see cabinet() in Home.jsx): only what this person's role may open. */
export default function Find({ q, classes, counts, folders, templates }) {
  const { school, can, years, year, w } = useSchool();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (text) => words.every((x) => text.toLowerCase().includes(x));
  const people = usePeople(school.id, q, can(...STAFF_ROLES));
  const cls = classOptions(classes, years, year).filter(([, name]) => hit(name)).slice(0, SHOW);
  const places = useMemo(() => folders.flatMap((f) => [{ href: f.href, name: f.name, sub: "" }, ...f.links.map(([href, name]) => ({ href, name, sub: f.name }))])
    .filter((p, i, all) => all.findIndex((x) => x.href === p.href) === i), [folders]).filter((p) => hit(p.name + " " + p.sub)).slice(0, SHOW);
  const papers = searchTemplates(templates, q).slice(0, SHOW);
  const className = (id) => classes?.find((c) => c.id === id)?.name || `Not in a ${w.class}`;
  const { students, staff, busy, error } = people;
  const none = !busy && !error && ![students, staff, cls, places, papers].some((x) => x.length);

  return (
    <div className="found" aria-live="polite">
      {students.length ? (
        <Part title="Students" more={students.length > SHOW ? <p className="note">More than {SHOW} match. Type more of the name.</p> : null}>
          {students.slice(0, SHOW).map((s) => <Row key={s.id} href={`#/student/${s.id}`} title={s.name} sub={className(s.class_id) + (s.status !== "active" ? ` · ${s.status}` : "")} right={s.student_no} />)}
        </Part>
      ) : null}
      {busy ? <p className="note">Looking through the records…</p> : null}
      {error ? <p className="note bad-ink" role="alert">Couldn't search student records. {error}</p> : null}
      {cls.length ? <Part title={w.Classes}>{cls.map(([id, name]) => <Row key={id} href={`#/class/${id}`} title={name} right={counts?.[id] ? `${counts[id]} student${counts[id] === 1 ? "" : "s"}` : "›"} />)}</Part> : null}
      {staff.length ? <Part title="Staff">{staff.map((s) => <Row key={s.id} href="#/staff" title={s.name} sub={[s.title, s.department].filter(Boolean).join(" · ")} right={s.phone || "›"} />)}</Part> : null}
      {places.length ? <Part title="Go to">{places.map((p) => <Row key={p.href} href={p.href} title={p.name} sub={p.sub} right="›" />)}</Part> : null}
      {papers.length ? <Part title="Templates">{papers.map((t) => <Row key={t.id} href={t.href} title={t.name} sub={t.help} right="›" />)}</Part> : null}
      {none ? <p className="empty">Nothing in the school matches “{q}”. Check the spelling, or try a student number.</p> : null}
    </div>
  );
}

const Part = ({ title, more, children }) => <section className="block"><h2 className="h">{title}</h2><ul className="list">{children}</ul>{more}</section>;

/** Students (and staff, if allowed) from the database: waits for a pause in typing, and an old answer can never replace a newer one. */
function usePeople(schoolId, q, withStaff) {
  const [state, setState] = useState({ for: "", students: [], staff: [], error: "" });
  const asks = q.length > 1; // one letter would match nearly everyone
  useEffect(() => {
    if (!asks) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      try {
        if (navigator.onLine === false) throw new Error("No connection. Check your signal and try again."); // say so at once instead of trying for seconds
        const [students, staff] = await Promise.all([
          run(matchWords(from("students").select("id, name, student_no, class_id, status").eq("school_id", schoolId), q, ["name", "student_no"]).order("name").limit(SHOW + 1)),
          withStaff ? run(matchWords(from("staff").select("id, name, title, department, phone").eq("school_id", schoolId).eq("status", "active"), q, ["name", "title"]).order("name").limit(SHOW)) : [],
        ]);
        if (live) setState({ for: q, students, staff, error: "" });
      } catch (e) { if (live) setState({ for: q, students: [], staff: [], error: e.message }); }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [schoolId, q, withStaff, asks]);
  return asks && state.for === q ? { ...state, busy: false } : { students: [], staff: [], error: "", busy: asks };
}
