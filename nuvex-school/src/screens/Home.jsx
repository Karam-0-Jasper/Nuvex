// Home: the school itself, as a building you walk down through. The school's name stands on the roof under a sky that
// follows the real time of day, then every class is a door, and each part of the school is a room with its own drawing
// (rooms.jsx) and real numbers. Notices are on the blackboard; templates hang in the print room at the bottom. What shows
// depends on the person's job. The look is in home.css.
import { useMemo, useState } from "react";
import { from, rpc, run, useLoad } from "../db.js";
import { Icon, useSchool } from "../ui.jsx";
import { useClassCounts, useClasses } from "../data.js";
import { money } from "../util.js";
import { picksFor, Shelf, templatesFor } from "../gallery.jsx";
import { Books, Flag, greeting, Keys, Letters, Pupils, RoofName, Safe, SkyArt, skyNow, Yard } from "../rooms.jsx";
import Find from "./Find.jsx";
import Noticeboard from "./Noticeboard.jsx";
import "../home.css";

const num = (n) => (n ?? 0).toLocaleString("en-US");
const many = (n, one, more = one + "s") => (n === 1 ? one : more);
// The room each job uses most comes first; the rest keep their order.
const FIRST = { teacher: "classes", bursar: "money", librarian: "library" };

/** The rooms this person may open: { id, name, href, figure, noun, waiting?: [href, text], links: [[href, name]] }.
 *  s = school_stats, null until loaded; a figure stays undefined until it is known. */
function cabinet({ s, w, role, can, cur, papers, kind }) {
  const office = can("admin", "registrar"), teaches = can("admin", "registrar", "teacher"), pay = can("admin", "bursar");
  const link = (ok, href, name) => ok && ["#/" + href, name];
  const list = [
    { id: "students", name: "Students", href: "#/students", figure: s && num(s.students), noun: many(s?.students, "student"),
      links: [link(true, "students", `By ${w.class}`), link(teaches, "discipline", "Discipline")] },
    { id: "classes", name: w.Classes, href: "#/classes", figure: s && num(s.classes), noun: `${many(s?.classes, w.class, w.classes)} this year`,
      links: [link(true, "classes", kind === "university" ? "Courses & grades" : "Subjects & grades"), link(teaches, "exams", "Exams"), link(can("admin", "registrar", "bursar", "teacher"), "documents/report_card", w.report + "s")] },
    can("admin", "bursar", "registrar") && { id: "money", name: "Money", href: "#/fees",
      figure: s && s.paid_month != null ? money(s.paid_month, cur).replace(/\.00$/, "") : undefined, noun: pay ? "received this month" : "Fees and payments",
      links: [link(true, "fees/balances", "Who owes"), link(true, "fees/payments", "Payments"), link(true, "fees/items", "Fee list"), link(pay, "staff/payroll", "Payroll")] },
    office && { id: "admissions", name: "Admissions", href: "#/admissions", figure: s && num(s.pending), noun: s?.pending ? `${many(s.pending, "application")} waiting for an answer` : "applications waiting",
      links: [link(true, "admissions", "Applications"), link(true, "documents/admission", "Admission letter")] },
    { id: "staff", name: "Staff", href: can("admin", "registrar", "bursar") ? "#/staff" : "#/leave", figure: s && num(s.team), noun: `${many(s?.team, "person", "people")} with a login`,
      waiting: s?.leave_waiting > 0 && ["#/staff/leave", `${s.leave_waiting} leave ${many(s.leave_waiting, "request")} waiting`],
      links: [link(can("admin", "registrar", "bursar"), "staff", "Staff records"), link(true, "leave", "My leave"), link(can("admin"), "team", "Logins & roles")] },
    { id: "library", name: "Library", href: "#/library", figure: s && num(s.loans), noun: `${many(s?.loans, "book")} out on loan`,
      links: [link(true, "library/books", "Books"), link(true, "library/loans", "Who has them")] },
    { id: "papers", name: "Papers", href: "#/documents", figure: num(papers), noun: `${many(papers, "template")} to fill in and print`,
      links: [link(true, "documents", "Templates"), link(true, "documents/issued", "Issued papers"), link(true, "notices", "Notices")] },
  ].filter(Boolean).map((f) => ({ ...f, links: f.links.filter(Boolean) }));
  return list.sort((a, b) => (b.id === FIRST[role]) - (a.id === FIRST[role]));
}

const ART = { students: Pupils, money: Safe, admissions: Letters, staff: Keys, library: Books };
const WIDE = ["students", "library"]; // drawings that fill the whole width of their room

export default function Home() {
  const { school, role, can, w, cur, year, dark, myName } = useSchool();
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const classes = useClasses();
  const counts = useClassCounts();
  const [text, setText] = useState("");
  const q = text.trim().replace(/\s+/g, " ");
  const templates = useMemo(() => templatesFor(school, role), [school, role]);
  const s = stats.data;
  const rooms = useMemo(() => cabinet({ s, w, role, can, cur, papers: templates.length, kind: school.kind }), [s, w, role, can, cur, templates, school.kind]);
  const picks = useMemo(() => picksFor(templates, role), [templates, role]);
  const isNew = s && (!s.students || !s.classes);
  const sky = skyNow(dark);
  const room = (id) => rooms.find((r) => r.id === id);
  const count = { students: s?.students, money: s?.paid_month == null ? undefined : Number(s.paid_month), admissions: s?.pending, staff: s?.team, library: s?.loans };
  const side = rooms.filter((r) => !["students", "classes", "papers"].includes(r.id));
  const students = <ul className="rooms" role="list" key="students"><Room r={room("students")} n={count.students} /></ul>;
  const others = <ul className="rooms" role="list" key="others">{side.map((r) => <Room key={r.id} r={r} n={count[r.id]} />)}</ul>;
  const first = side[0]?.id === FIRST[role]; // a bursar's or librarian's own room stands before the assembly

  return (
    <div className={"home" + (dark ? " is-dark" : "") + (q ? " is-finding" : "")} data-sky={sky}>
      <header className="front">
        <SkyArt sky={sky} />
        <div className="front-top"><p>{greeting()}{myName ? `, ${myName.trim().split(/\s+/)[0]}` : ""}</p><Flag /></div>
        <RoofName name={school.name} />
        <div className="zinc" aria-hidden="true" />
        <div className="fascia">
          {school.logo ? <img src={school.logo} alt="" /> : null}
          {school.motto ? <p>{school.motto}</p> : null}
          <label className="front-find">
            <Icon name="search" size={22} />
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Find a student, ${w.class}, paper…`} aria-label="Search the whole school" autoComplete="off" enterKeyHint="search" />
          </label>
        </div>
      </header>
      {q ? <Find q={q} classes={classes.data} counts={counts.data} folders={rooms} templates={templates} /> : (
        <>
          {isNew ? <StartHere s={s} /> : null}
          {stats.stale ? <p className="feed-note warn">No connection: these are the last saved numbers.</p> : null}
          {stats.error && !s ? <p className="feed-note bad-ink" role="alert">Couldn't load the numbers. {stats.error} <button className="link" onClick={stats.reload}>Try again</button></p> : null}
          <Doors r={room("classes")} classes={classes} counts={counts} year={year} />
          {first ? others : students}
          <div className="chalk"><Noticeboard /></div>
          {first ? students : others}
          <section className="room print-room" aria-label="Templates">
            <div className="room-in"><RoomName r={room("papers")} /></div>
            <Shelf school={school} list={picks} yearName={year?.name} label="Templates" />
            <Skirting links={room("papers").links} />
          </section>
          <Yard />
        </>
      )}
    </div>
  );
}

/** The painted band along the bottom of every room, in the school's colour, with what you can open there. */
const Skirting = ({ links }) => (
  <ul className="skirting" role="list">{links.map(([href, name]) => <li key={href + name}><a href={href}>{name}</a></li>)}</ul>
);
function RoomName({ r }) {
  return (
    <a className="room-a" href={r.href} style={{ "--len": String(r.figure ?? "").length }}>
      <b className="room-sign">{r.name}</b>
      {r.figure !== undefined ? <span className="room-n">{r.figure}</span> : null}
      <span className={"room-w" + (r.figure === undefined ? " is-alone" : "")}>{r.noun}</span>
    </a>
  );
}
function Room({ r, n }) {
  const Art = ART[r.id];
  return (
    <li className={"room is-" + r.id + (WIDE.includes(r.id) ? " is-wide" : "") + (String(r.figure ?? "").length > 6 ? " is-long" : "")}>
      <div className="room-in"><RoomName r={r} /><Art n={n} /></div>
      {r.waiting ? <a className="room-wait" href={r.waiting[0]}>{r.waiting[1]}<Icon name="next" size={18} /></a> : null}
      <Skirting links={r.links} />
    </li>
  );
}

const DOORS = 12; // three floors of doors on a phone; a bigger school gets one more door to the full list
/** Every class of this year is a door with its number of students on it. A teacher's own classes come first, marked. */
function Doors({ r, classes, counts, year }) {
  const { school, me, can, w } = useSchool();
  const teacher = can("teacher");
  const mine = useLoad(teacher ? `${school.id}:subjects:mine` : null, () => run(from("subjects").select("class_id").eq("school_id", school.id).eq("teacher_id", me.id)));
  const list = (classes.data || []).filter((c) => c.year_id === year?.id);
  const own = new Set(teacher ? list.filter((c) => c.sponsor_id === me.id || mine.data?.some((x) => x.class_id === c.id)).map((c) => c.id) : []);
  const n = counts.data;
  const all = [...list.filter((c) => own.has(c.id)), ...list.filter((c) => !own.has(c.id))].map((c) => ({ href: `#/class/${c.id}`, name: c.name, n: n && (n[c.id] || 0), own: own.has(c.id) }));
  if (n?.none && list.length) all.push({ href: "#/students/none", name: `Not in a ${w.class}`, n: n.none });
  const more = all.length > DOORS;
  const shown = more ? all.slice(0, DOORS - 1) : all;
  return (
    <section className={"room doors" + (school.kind === "university" ? " is-uni" : "")} aria-label={`Students by ${w.class}`}>
      <a className="doors-h" href={r.href}><b className="room-sign">{r.name}</b>{r.figure !== undefined ? <span>{r.figure} {r.noun}</span> : null}</a>
      {classes.error && !classes.data ? <p className="feed-note bad-ink" role="alert">Couldn't load the {w.classes}. {classes.error} <button className="link" onClick={classes.reload}>Try again</button></p> : null}
      {shown.length ? (
        <ul role="list" className="doors-l">
          {shown.map((d, i) => <Door key={d.href} d={d} i={i} />)}
          {more ? <Door d={{ href: r.href, name: `All ${w.classes}`, n: list.length }} i={DOORS - 1} /> : null}
        </ul>
      ) : null}
      <Skirting links={r.links} />
    </section>
  );
}
const Door = ({ d, i }) => (
  <li>
    <a className={"door is-" + (i % 5) + (d.own ? " is-own" : "")} href={d.href}>
      <b className={"door-name" + (/\S{11}/.test(d.name) ? " is-tight" : "")}>{d.name}</b>
      <span className="door-frame"><span className="door-leaf"><span className="door-n">{d.n ?? ""}</span></span></span>
      {d.own ? <span className="door-own">Yours</span> : null}
    </a>
  </li>
);

/** A new school has empty rooms: say what to do first, in order. */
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
