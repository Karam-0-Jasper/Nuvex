// Home: the front page of the school. Its name over its own engraving (engraving.jsx) with the main figures, one search
// box, what is waiting for this person, the index of the school's departments with real numbers, the students in each
// class, the latest notices, and templates last. What shows depends on the person's job. The look is in home.css.
import { useMemo, useState } from "react";
import { from, rpc, run, useLoad } from "../db.js";
import { Icon, useSchool } from "../ui.jsx";
import { useClassCounts, useClasses } from "../data.js";
import { money } from "../util.js";
import { picksFor, Shelf, templatesFor } from "../gallery.jsx";
import { Engraving } from "../engraving.jsx";
import Find from "./Find.jsx";
import Noticeboard from "./Noticeboard.jsx";
import "../home.css";

const num = (n) => (n ?? 0).toLocaleString("en-US");
const many = (n, one, more = one + "s") => (n === 1 ? one : more);
// The department each job uses most comes first; the rest keep their order.
const FIRST = { teacher: "classes", bursar: "money", librarian: "library" };

/** The departments this person may open: { id, name, href, figure, noun, links: [[href, name]] }.
 *  s = school_stats, null until loaded; a figure stays undefined until it is known. */
function cabinet({ s, w, role, can, cur, papers, kind }) {
  const office = can("admin", "registrar"), teaches = can("admin", "registrar", "teacher"), pay = can("admin", "bursar");
  const link = (ok, href, name) => ok && ["#/" + href, name];
  const list = [
    { id: "students", name: "Students", href: "#/students", figure: s && num(s.students), noun: many(s?.students, "student"),
      links: [link(true, "students", `By ${w.class}`), link(teaches, "discipline", "Discipline")] },
    { id: "classes", name: w.Classes, href: "#/classes", figure: s && num(s.classes), noun: `${many(s?.classes, w.class, w.classes)} this year`,
      links: [link(teaches, "gradebook", "Gradebook"), link(true, "classes", kind === "university" ? "Courses & grades" : "Subjects & grades"), link(teaches, "exams", "Exams"), link(can("admin", "registrar", "bursar", "teacher"), "documents/report_card", w.report + "s")] },
    can("admin", "bursar", "registrar") && { id: "money", name: "Money", href: "#/fees",
      figure: s && s.paid_month != null ? money(s.paid_month, cur).replace(/\.00$/, "") : undefined, noun: pay ? "received this month" : "Fees and payments",
      links: [link(true, "fees/balances", "Who owes"), link(true, "fees/payments", "Payments"), link(true, "fees/items", "Fee list"), link(pay, "staff/payroll", "Payroll")] },
    office && { id: "admissions", name: "Admissions", href: "#/admissions", figure: s && num(s.pending), noun: s?.pending ? `${many(s.pending, "application")} waiting for an answer` : "applications waiting",
      links: [link(true, "admissions", "Applications"), link(true, "documents/admission", "Admission letter")] },
    { id: "staff", name: "Staff", href: can("admin", "registrar", "bursar") ? "#/staff" : "#/leave", figure: s && num(s.team), noun: `${many(s?.team, "person", "people")} with a login`,
      links: [link(can("admin", "registrar", "bursar"), "staff", "Staff records"), link(true, "leave", "My leave"), link(can("admin"), "team", "Logins & roles")] },
    { id: "library", name: "Library", href: "#/library", figure: s && num(s.loans), noun: `${many(s?.loans, "book")} out on loan`,
      links: [link(true, "library/books", "Books"), link(true, "library/loans", "Who has them")] },
    { id: "papers", name: "Papers", href: "#/documents", figure: num(papers), noun: `${many(papers, "template")} to fill in and print`,
      links: [link(true, "documents", "Templates"), link(true, "documents/issued", "Issued papers"), link(true, "notices", "Notices")] },
  ].filter(Boolean).map((f) => ({ ...f, links: f.links.filter(Boolean) }));
  return list.sort((a, b) => (b.id === FIRST[role]) - (a.id === FIRST[role]));
}

const greeting = (h = new Date().getHours()) => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
/** Long names get smaller letters, and so does one very long word, so the name never breaks badly. */
const nameSize = (name) => { const word = Math.max(...name.split(/\s+/).map((x) => x.length)); return name.length > 48 || word > 16 ? " is-s" : name.length > 26 || word > 11 ? " is-m" : ""; };

export default function Home() {
  const { school, role, can, w, cur, year, myName } = useSchool();
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const classes = useClasses();
  const counts = useClassCounts();
  const [text, setText] = useState("");
  const q = text.trim().replace(/\s+/g, " ");
  const templates = useMemo(() => templatesFor(school, role), [school, role]);
  const s = stats.data;
  const parts = useMemo(() => cabinet({ s, w, role, can, cur, papers: templates.length, kind: school.kind }), [s, w, role, can, cur, templates, school.kind]);
  const picks = useMemo(() => picksFor(templates, role), [templates, role]);
  const isNew = s && (!s.students || !s.classes);
  const money = parts.find((p) => p.id === "money" && p.figure !== undefined);
  const waiting = s ? [
    can("admin", "registrar") && s.pending > 0 && ["#/admissions", s.pending, many(s.pending, "application") + " to answer"],
    s.leave_waiting > 0 && ["#/staff/leave", s.leave_waiting, `leave ${many(s.leave_waiting, "request")} to decide`],
    can("admin", "registrar") && counts.data?.none > 0 && ["#/students/none", counts.data.none, `${many(counts.data.none, "student")} not in a ${w.class}`],
  ].filter(Boolean) : [];

  const told = ["students", "classes", "staff", s?.pending > 0 && "admissions"]; // already said higher up the page

  return (
    <div className={"home" + (q ? " is-finding" : "")}>
      <header className="hero">
        <Engraving seed={school.id} className="hero-mark" />
        <div className="hero-in">
          <p className="hero-hi">{greeting()}{myName ? `, ${myName.trim().split(/\s+/)[0]}` : ""}</p>
          <div className="hero-id">
            {school.logo ? <img src={school.logo} alt="" /> : null}
            <div><h1 className={"hero-name" + nameSize(school.name)}>{school.name}</h1>{school.motto ? <p className="hero-motto">{school.motto}</p> : null}</div>
          </div>
          <dl className="hero-figs">
            {[["#/students", s?.students, many(s?.students, "Student")], ["#/classes", s?.classes, s?.classes === 1 ? w.Class : w.Classes], [can("admin", "registrar", "bursar") ? "#/staff" : null, s?.team, "Staff"]].map(([href, n, name]) => (
              <div key={name}><dt>{href ? <a href={href}>{name}</a> : name}</dt><dd>{s ? num(n) : "–"}</dd></div>
            ))}
          </dl>
        </div>
      </header>
      <label className="home-find">
        <Icon name="search" size={22} />
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Find a student, ${w.class}, paper…`} aria-label="Search the whole school" autoComplete="off" enterKeyHint="search" />
      </label>
      {q ? <Find q={q} classes={classes.data} counts={counts.data} folders={parts} templates={templates} /> : (
        <>
          {isNew ? <StartHere s={s} /> : null}
          {stats.stale ? <p className="feed-note warn">No connection: these are the last saved numbers.</p> : null}
          {stats.error && !s ? <p className="feed-note bad-ink" role="alert">Couldn't load the numbers. {stats.error} <button className="link" onClick={stats.reload}>Try again</button></p> : null}
          {waiting.length ? (
            <section className="waiting" aria-label="Waiting for you">
              <h2>Waiting for you</h2>
              <ul role="list">{waiting.map(([href, n, what]) => <li key={href}><a href={href}><b>{num(n)}</b><span>{what}</span><Icon name="next" size={18} /></a></li>)}</ul>
            </section>
          ) : null}
          {money ? (
            <section className="till" aria-label="Money">
              <Engraving seed={school.id + "till"} className="till-mark" />
              <a className="till-a" href={money.href}><span>Received this month</span><b style={{ "--len": money.figure.length }}>{money.figure}</b></a>
              <Links links={money.links} />
            </section>
          ) : null}
          <nav className="index" aria-label="Departments">
            <h2>Departments</h2>
            <ul role="list">{parts.filter((p) => p !== money).map((p) => (
              <li key={p.id}>
                <a className="index-a" href={p.href}><b className="index-n">{p.name}</b><span className="index-w">{told.includes(p.id) ? null : <>{p.figure !== undefined ? <b>{p.figure} </b> : null}{p.noun}</>}</span></a>
                <Links links={p.links} />
              </li>
            ))}</ul>
          </nav>
          <Enrolment classes={classes} counts={counts} year={year} />
          <Noticeboard />
          <section className="home-papers" aria-label="Templates">
            <div className="home-h"><h2>Templates</h2><a href="#/documents">See all {templates.length}</a></div>
            <Shelf school={school} list={picks} yearName={year?.name} label="Templates" />
          </section>
        </>
      )}
    </div>
  );
}

const Links = ({ links }) => <ul className="home-links" role="list">{links.map(([href, name]) => <li key={href + name}><a href={href}>{name}</a></li>)}</ul>;

const SHOWN = 12; // a bigger school sees the first 12 and a link to the rest
/** How many students each class of this year has; tap one to open it. A teacher's own classes come first, marked. */
function Enrolment({ classes, counts, year }) {
  const { school, me, can, w } = useSchool();
  const teacher = can("teacher");
  const mine = useLoad(teacher ? `${school.id}:subjects:mine` : null, () => run(from("subjects").select("class_id").eq("school_id", school.id).eq("teacher_id", me.id)));
  const list = (classes.data || []).filter((c) => c.year_id === year?.id);
  if (classes.error && !classes.data) return <p className="feed-note bad-ink" role="alert">Couldn't load the {w.classes}. {classes.error} <button className="link" onClick={classes.reload}>Try again</button></p>;
  if (!list.length) return null;
  const own = new Set(teacher ? list.filter((c) => c.sponsor_id === me.id || mine.data?.some((x) => x.class_id === c.id)).map((c) => c.id) : []);
  const n = counts.data;
  const shown = [...list.filter((c) => own.has(c.id)), ...list.filter((c) => !own.has(c.id))].slice(0, SHOWN);
  return (
    <section className={"enrol" + (school.kind === "university" ? " is-long" : "")} aria-label={`Students by ${w.class}`}>
      <div className="home-h"><h2>Students by {w.class}</h2><a href="#/classes">{list.length > SHOWN ? `All ${list.length}` : `All ${w.classes}`}</a></div>
      <ul role="list">{shown.map((c) => (
        <li key={c.id}><a href={`#/class/${c.id}`}>
          <b>{n ? num(n[c.id] || 0) : "–"}</b><span className="enrol-n">{c.name}</span>{own.has(c.id) ? <em>Yours</em> : null}
        </a></li>
      ))}</ul>
    </section>
  );
}

/** A new school has no records yet: say what to do first, in order. */
function StartHere({ s }) {
  const { school, can, w } = useSchool();
  if (!can("admin", "registrar")) return <p className="feed-note">This school is still being set up. The administrator is adding the {w.classes} and students.</p>;
  const steps = [
    ["#/classes", `Add your ${w.classes}`, `Pick a ready-made set and every ${w.class} comes with its ${w.subjects}`, s.classes > 0],
    ["#/students", "Add your students", "Paste a whole list of names at once; each gets a student number", s.students > 0],
    can("admin") && ["#/team", "Let your staff in", "Give each person a code to sign in with their own role", s.team > 1],
    can("admin") && ["#/settings/profile", "Put in the school's logo and details", "They print at the top of every paper", Boolean(school.logo)],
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
