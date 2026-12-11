// Home: one scrolling feed of glass cards (today's numbers, things waiting, then every notice, newest first).
// More notices load by themselves as you near the end, 10 at a time, so a weak connection only fetches what is read.
import { useCallback, useEffect, useRef, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Form, Sheet, useSchool } from "../ui.jsx";
import { ago, longDate, money } from "../util.js";

const PAGE = 10;
const AUDIENCE = { all: "Everyone", staff: "Staff only", students: "Students & parents" };
const noticesPage = (school, from_) => run(from("announcements").select("*").eq("school_id", school).order("created_at", { ascending: false }).order("id").range(from_, from_ + PAGE - 1));

export default function Home() {
  const { school, can, w, cur, year, myName } = useSchool();
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const first = useLoad(`${school.id}:notices:feed`, () => noticesPage(school.id, 0));
  const [more, setMore] = useState([]);
  const [end, setEnd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [moreErr, setMoreErr] = useState("");
  const [writing, setWriting] = useState(false);
  const busy = useRef(false);

  // When the first page reloads (new notice, pull back online), start the extra pages again from it.
  useEffect(() => { setMore([]); setEnd((first.data || []).length < PAGE); setMoreErr(""); }, [first.data]);
  const posts = [...(first.data || []), ...more];

  const loadMore = useCallback(async () => {
    if (busy.current || end || first.data == null) return;
    busy.current = true; setLoading(true); setMoreErr("");
    try {
      const rows = await noticesPage(school.id, (first.data || []).length + more.length);
      setMore((m) => [...m, ...rows]);
      if (rows.length < PAGE) setEnd(true);
    } catch (e) { setMoreErr(e.message); }
    busy.current = false; setLoading(false);
  }, [end, first.data, more.length, school.id]);

  // Load the next page when the bottom of the feed comes near (a button does the same for anyone who prefers it).
  const sentinel = useRef(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || end || moreErr || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && loadMore(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, end, moreErr]);

  const s = stats.data || {};
  const marked = (s.present || 0) + (s.absent || 0);
  const kpis = [
    ["students", "Students", s.students],
    ["classes", w.Classes, s.classes],
    ["classes", "Present today", marked ? `${s.present}/${marked}` : "–"],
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
  const canWrite = can("admin", "registrar");

  return (
    <section className="feed">
      <div className="glass-bg" aria-hidden="true" />

      <article className="glass card hero-g">
        <p className="hero-k">{longDate(new Date().toLocaleDateString("en-CA"))}{year ? ` · ${year.name}` : ""}</p>
        <h1>Welcome, {myName.split(" ")[0]}</h1>
        {school.motto ? <p className="hero-m">“{school.motto}”</p> : null}
      </article>

      <article className="glass card" aria-labelledby="today-h">
        <h2 id="today-h" className="card-h">Today</h2>
        {stats.error && !stats.data ? <p className="note bad-ink">{stats.error} <button className="link" onClick={stats.reload}>Try again</button></p> : (
          <ul className="kpis">
            {kpis.map(([path, label, value], i) => <li key={i}><a className="kpi" href={"#/" + path}><b>{stats.data ? value ?? "–" : "…"}</b><span>{label}</span></a></li>)}
          </ul>
        )}
        <div className="quick">{actions.map(([path, label]) => <a key={label} className="chip-a" href={"#/" + path}>{label}</a>)}</div>
      </article>

      {canWrite && s.pending > 0 ? (
        <a className="glass card alert-card" href="#/admissions">
          <b>{s.pending} new application{s.pending === 1 ? "" : "s"} waiting</b><span>Open admissions to accept or turn down ›</span>
        </a>
      ) : null}
      {can("admin", "registrar", "teacher") && stats.data && !marked ? (
        <a className="glass card alert-card" href="#/classes"><b>Attendance not taken yet today</b><span>Tap to take it ›</span></a>
      ) : null}

      {canWrite ? (
        <button type="button" className="glass card composer" onClick={() => setWriting(true)}>
          <span className="post-mark" aria-hidden="true">{school.logo ? <img src={school.logo} alt="" /> : school.name[0]}</span>
          <span className="composer-t">What's happening at school?</span>
          <span className="chip-a pri">Post</span>
        </button>
      ) : null}

      <h2 className="feed-h">Notices</h2>
      {first.stale ? <p className="note warn">No connection: showing the last saved copy.</p> : null}
      {first.error && first.data == null ? <p className="note bad-ink" role="alert">{first.error} <button className="link" onClick={first.reload}>Try again</button></p> : null}
      {first.data == null && !first.error ? <p className="note">Loading…</p> : null}
      {first.data && !posts.length ? <p className="glass card empty-g">No notices yet.{canWrite ? " Post the first one above." : ""}</p> : null}
      {posts.map((n) => <Post key={n.id} n={n} school={school} />)}

      {posts.length ? (
        <div ref={sentinel} className="feed-end">
          {moreErr ? <p className="note bad-ink" role="alert">{moreErr} <button className="link" onClick={loadMore}>Try again</button></p>
            : end ? <p className="note">You're all caught up.</p>
            : <button type="button" className="btn ghost" onClick={loadMore} disabled={loading}>{loading ? "Loading…" : "Show older notices"}</button>}
        </div>
      ) : null}

      {writing ? (
        <Sheet title="New notice" onClose={() => setWriting(false)}>
          <Form submit="Post notice" initial={{ audience: "all" }} fields={[
            { k: "title", label: "Title", required: true },
            { k: "body", label: "Message", type: "textarea", rows: 5 },
            { k: "audience", label: "Who sees it", type: "select", required: true, options: Object.entries(AUDIENCE) },
          ]} onSubmit={async (v) => {
            await run(from("announcements").insert({ ...v, body: v.body || "", school_id: school.id }));
            setWriting(false); refresh(`${school.id}:notices`);
          }} />
        </Sheet>
      ) : null}
    </section>
  );
}

function Post({ n, school }) {
  const [open, setOpen] = useState(false);
  const long = n.body.length > 280 || n.body.split("\n").length > 6;
  return (
    <article className="glass card post">
      <span className="post-mark" aria-hidden="true">{school.logo ? <img src={school.logo} alt="" /> : school.name[0]}</span>
      <div className="post-m">
        <header className="post-top">
          <b className="post-who">{school.name}</b>
          <span className="post-meta"><time dateTime={n.created_at} title={longDate(n.created_at)}>{ago(n.created_at)}</time></span>
        </header>
        <h3 className="post-t">{n.title}</h3>
        {n.body ? <p className={"post-b" + (long && !open ? " is-clamped" : "")}>{n.body}</p> : null}
        {long ? <button type="button" className="link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Show less" : "Show more"}</button> : null}
        <span className="pill post-aud">{AUDIENCE[n.audience] || n.audience}</span>
      </div>
    </article>
  );
}
