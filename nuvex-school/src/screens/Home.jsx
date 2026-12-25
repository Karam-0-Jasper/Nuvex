// Home: the whole school's records, opened like a filing cabinet. The school's name and one search box over everything,
// then a folder for each part of the school with its real numbers, every class one tap away, the latest notices, and
// a short row of templates at the bottom. What shows depends on the person's job.
import { useMemo, useState } from "react";
import { from, rpc, run, useLoad } from "../db.js";
import { Icon, useSchool } from "../ui.jsx";
import { useClassCounts, useClasses } from "../data.js";
import { money } from "../util.js";
import { picksFor, Shelf, templatesFor } from "../gallery.jsx";
import Find from "./Find.jsx";
import Noticeboard from "./Noticeboard.jsx";

const num = (n) => (n ?? 0).toLocaleString("en-US");
const many = (n, one, more = one + "s") => (n === 1 ? one : more);
// The folder each job opens most comes first; the rest keep their order.
const FIRST = { teacher: "classes", bursar: "money", librarian: "library" };

/** The folders this person may open: { id, name, href, color, figure, noun, waiting?: [href, text], links: [[href, name]] }.
 *  s = school_stats, null until loaded; a figure stays undefined until it is known. */
function cabinet({ s, w, role, can, cur, papers, kind }) {
  const office = can("admin", "registrar"), teaches = can("admin", "registrar", "teacher"), pay = can("admin", "bursar");
  const link = (ok, href, name) => ok && ["#/" + href, name];
  const list = [
    { id: "students", name: "Students", href: "#/students", color: "#f2d675", figure: s && num(s.students), noun: many(s?.students, "student"),
      links: [link(true, "students", `By ${w.class}`), link(teaches, "discipline", "Discipline")] },
    { id: "classes", name: w.Classes, href: "#/classes", color: "#a9cfe0", figure: s && num(s.classes), noun: `${many(s?.classes, w.class, w.classes)} this year`,
      links: [link(true, "classes", kind === "university" ? "Courses & grades" : "Subjects & grades"), link(teaches, "exams", "Exams"), link(can("admin", "registrar", "bursar", "teacher"), "documents/report_card", w.report + "s")] },
    can("admin", "bursar", "registrar") && { id: "money", name: "Money", href: "#/fees", color: "#b4d6a4",
      figure: s && s.paid_month != null ? money(s.paid_month, cur).replace(/\.00$/, "") : undefined, noun: pay ? "received this month" : "Fees and payments",
      links: [link(true, "fees/balances", "Who owes"), link(true, "fees/payments", "Payments"), link(true, "fees/items", "Fee list"), link(pay, "staff/payroll", "Payroll")] },
    office && { id: "admissions", name: "Admissions", href: "#/admissions", color: "#f0b9b4", figure: s && num(s.pending), noun: s?.pending ? `${many(s.pending, "application")} waiting for an answer` : "applications waiting",
      links: [link(true, "admissions", "Applications"), link(true, "documents/admission", "Admission letter")] },
    { id: "staff", name: "Staff", href: can("admin", "registrar", "bursar") ? "#/staff" : "#/leave", color: "#e2c391", figure: s && num(s.team), noun: `${many(s?.team, "person", "people")} with a login`,
      waiting: s?.leave_waiting > 0 && ["#/staff/leave", `${s.leave_waiting} leave ${many(s.leave_waiting, "request")} waiting`],
      links: [link(can("admin", "registrar", "bursar"), "staff", "Staff records"), link(true, "leave", "My leave"), link(can("admin"), "team", "Logins & roles")] },
    { id: "library", name: "Library", href: "#/library", color: "#cfc6de", figure: s && num(s.loans), noun: `${many(s?.loans, "book")} out on loan`,
      links: [link(true, "library/books", "Books"), link(true, "library/loans", "Who has them")] },
    { id: "papers", name: "Papers", href: "#/documents", color: "#f3c48a", figure: num(papers), noun: `${many(papers, "template")} to fill in and print`,
      links: [link(true, "documents", "Templates"), link(true, "documents/issued", "Issued papers"), link(true, "notices", "Notices")] },
  ].filter(Boolean).map((f) => ({ ...f, links: f.links.filter(Boolean) }));
  return list.sort((a, b) => (b.id === FIRST[role]) - (a.id === FIRST[role]));
}

export default function Home() {
  const { school, role, can, w, cur, year } = useSchool();
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const classes = useClasses();
  const counts = useClassCounts();
  const [text, setText] = useState("");
  const q = text.trim().replace(/\s+/g, " ");
  const templates = useMemo(() => templatesFor(school, role), [school, role]);
  const folders = useMemo(() => cabinet({ s: stats.data, w, role, can, cur, papers: templates.length, kind: school.kind }), [stats.data, w, role, can, cur, templates, school.kind]);
  const picks = useMemo(() => picksFor(templates, role), [templates, role]);
  const s = stats.data;
  const isNew = s && (!s.students || !s.classes);

  return (
    <div className={"home" + (q ? " is-finding" : "")}>
      <header className="cover">
        <div className="cover-id">
          {school.logo ? <img src={school.logo} alt="" /> : null}
          <div><h1>{school.name}</h1>{school.motto ? <p>{school.motto}</p> : null}</div>
        </div>
        <label className="cover-find">
          <Icon name="search" size={22} />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Find a student, ${w.class}, paper…`} aria-label="Search the whole school" autoComplete="off" enterKeyHint="search" />
        </label>
      </header>
      {q ? <Find q={q} classes={classes.data} counts={counts.data} folders={folders} templates={templates} /> : (
        <>
          {isNew ? <StartHere s={s} /> : null}
          <nav className="cabinet" aria-label="School records">
            <ul role="list">{folders.map((f, i) => <Folder key={f.id} f={f} at={i % 3} />)}</ul>
          </nav>
          {stats.stale ? <p className="feed-note warn">No connection: these are the last saved numbers.</p> : null}
          {stats.error && !s ? <p className="feed-note bad-ink" role="alert">Couldn't load the numbers. {stats.error} <button className="link" onClick={stats.reload}>Try again</button></p> : null}
          <ClassIndex classes={classes} counts={counts} year={year} />
          <Noticeboard />
          <section className="home-papers" aria-label="Templates">
            <div className="gal-h"><h2>Templates</h2><a href="#/documents">See all {templates.length}</a></div>
            <Shelf school={school} list={picks} yearName={year?.name} label="Templates" />
          </section>
        </>
      )}
    </div>
  );
}

function Folder({ f, at }) {
  return (
    <li className="folder" style={{ "--cat": f.color, "--at": at }}>
      <a className="folder-a" href={f.href}>
        <b className="folder-tab">{f.name}</b>
        {f.figure !== undefined ? <span className="folder-n">{f.figure}</span> : null}
        <span className={"folder-w" + (f.figure === undefined ? " is-alone" : "")}>{f.noun}</span>
      </a>
      {f.waiting ? <a className="folder-wait" href={f.waiting[0]}>{f.waiting[1]}<Icon name="next" size={16} /></a> : null}
      <ul className="folder-l" role="list">{f.links.map(([href, name]) => <li key={href + name}><a href={href}>{name}</a></li>)}</ul>
    </li>
  );
}

/** Every class of this year with its number of students. A teacher's own classes come first. */
function ClassIndex({ classes, counts, year }) {
  const { school, me, can, w } = useSchool();
  const teacher = can("teacher");
  const mine = useLoad(teacher ? `${school.id}:subjects:mine` : null, () => run(from("subjects").select("class_id").eq("school_id", school.id).eq("teacher_id", me.id)));
  const list = (classes.data || []).filter((c) => c.year_id === year?.id);
  if (classes.error && !classes.data) return <p className="feed-note bad-ink" role="alert">Couldn't load the {w.classes}. {classes.error} <button className="link" onClick={classes.reload}>Try again</button></p>;
  if (!list.length) return null;
  const own = teacher ? list.filter((c) => c.sponsor_id === me.id || mine.data?.some((x) => x.class_id === c.id)) : [];
  const n = counts.data;
  const cell = (href, name, count) => <li key={href}><a href={href}><b>{name}</b><span>{count ?? ""}</span></a></li>;
  const cells = (xs) => xs.map((c) => cell(`#/class/${c.id}`, c.name, n && (n[c.id] || 0)));
  return (
    <section className={"cindex" + (school.kind === "university" ? " is-long" : "")} aria-label={`Students by ${w.class}`}>
      {own.length ? <><div className="cindex-h"><h2>Your {w.classes}</h2></div><ul role="list">{cells(own)}</ul></> : null}
      <div className="cindex-h"><h2>Students by {w.class}</h2><a href="#/students">All students</a></div>
      <ul role="list">{cells(list)}{n?.none ? cell("#/students/none", `Not in a ${w.class}`, n.none) : null}</ul>
    </section>
  );
}

/** A new school has empty folders: say what to do first, in order. */
function StartHere({ s }) {
  const { school, can, w } = useSchool();
  if (!can("admin", "registrar")) return <p className="feed-note">This school is still being set up. The administrator is adding the {w.classes} and students.</p>;
  const steps = [
    ["#/classes", `Add your ${w.classes}`, `Pick a ready-made set and every ${w.class} comes with its ${w.subjects}`, s.classes > 0],
    ["#/students", "Add your students", "Paste a whole list of names at once; each gets a student number", s.students > 0],
    can("admin") && ["#/team", "Let your staff in", "Give each person a code to sign in with their own role", s.team > 1],
    can("admin") && ["#/settings", "Put in the school's logo and details", "They print at the top of every paper", Boolean(school.logo)],
  ].filter(Boolean);
  return (
    <section className="start" aria-label="Start here">
      <h2>Start here</h2>
      <ol>{steps.map(([href, name, why, done], i) => (
        <li key={href} className={done ? "is-done" : ""}><a href={href}><span className="start-n">{i + 1}</span><span className="row-m"><b>{name}</b><span>{done ? "Done" : why}</span></span><Icon name="next" size={18} /></a></li>
      ))}</ol>
    </section>
  );
}
