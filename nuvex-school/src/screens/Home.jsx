import { from, rpc, run, useLoad } from "../db.js";
import { Status, useSchool } from "../ui.jsx";
import { longDate, money } from "../util.js";

export default function Home() {
  const { school, can, w, cur, year, myName } = useSchool();
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const notices = useLoad(`${school.id}:notices:home`, () => run(from("announcements").select("*").eq("school_id", school.id).order("created_at", { ascending: false }).limit(3)));
  const s = stats.data || {};
  const marked = (s.present || 0) + (s.absent || 0);
  const cards = [
    ["students", "Students", s.students],
    ["classes", w.Classes, s.classes],
    can("admin", "registrar") && ["admissions", "New applications", s.pending],
    ["classes", "Present today", marked ? `${s.present} of ${marked}` : "Not taken"],
    s.paid_month != null && ["fees", "Paid this month", money(s.paid_month, cur)],
    ["library", "Books out", s.loans],
  ].filter(Boolean);
  const actions = [
    can("admin", "registrar", "teacher") && ["classes", "Take attendance"],
    can("admin", "registrar", "teacher") && ["classes", "Enter grades"],
    can("admin", "bursar") && ["fees/pay", "Record a payment"],
    can("admin", "registrar") && ["students", "Add a student"],
    ["documents", "Make a document"],
  ].filter(Boolean);
  return (
    <section className="page">
      <header className="hero">
        <p className="hero-k">{longDate(new Date().toLocaleDateString("en-CA"))}{year ? ` · ${year.name}` : ""}</p>
        <h1>Welcome, {myName.split(" ")[0]}</h1>
        {school.motto ? <p className="hero-m">“{school.motto}”</p> : null}
      </header>
      <Status q={stats}>
        <ul className="stats">
          {cards.map(([path, label, value], i) => <li key={i}><a className="stat" href={"#/" + path}><b>{value ?? "–"}</b><span>{label}</span></a></li>)}
        </ul>
      </Status>
      <h2 className="h">Do something</h2>
      <div className="actions">{actions.map(([path, label]) => <a key={label} className="btn" href={"#/" + path}>{label}</a>)}</div>
      <h2 className="h">Latest notices</h2>
      {(notices.data || []).length ? (
        <ul className="list">
          {notices.data.map((n) => <li key={n.id}><a className="row" href="#/notices"><span className="row-m"><span className="row-t">{n.title}</span><span className="row-s">{n.body.slice(0, 90)}</span></span><span className="row-r">{longDate(n.created_at).replace(/ \d{4}$/, "")}</span></a></li>)}
        </ul>
      ) : <p className="empty">No notices yet.</p>}
    </section>
  );
}
