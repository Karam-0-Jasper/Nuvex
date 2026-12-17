// Home, the first screen after signing in. Like a design app's home: a search box, then "Templates you might like"
// (pictures of real papers in this school's look, picked for your job), then template categories. Below that, the
// school's notices as a feed, newest first. A slim line at the very top only when something is waiting for you.
// More notices load by themselves as you near the end, 10 at a time, so a weak connection only fetches what is read.
// Admin and registrar post with the round + button.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Form, Sheet, useSchool } from "../ui.jsx";
import { ago, longDate } from "../util.js";
import { CategoryRow, DesignShelf, Grid, picksFor, searchTemplates, Shelf, templatesFor } from "../gallery.jsx";

const PAGE = 10;
const AUDIENCE = { all: "Everyone", staff: "Staff only", students: "Students & parents" };
const noticesPage = (school, from_) => run(from("announcements").select("*").eq("school_id", school).order("created_at", { ascending: false }).order("id").range(from_, from_ + PAGE - 1));

export default function Home() {
  const { school, can } = useSchool();
  const canWrite = can("admin", "registrar");
  const stats = useLoad(`${school.id}:stats`, () => rpc("school_stats", { p_school: school.id }));
  const first = useLoad(`${school.id}:notices:feed`, () => noticesPage(school.id, 0));
  const [more, setMore] = useState([]);
  const [end, setEnd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [moreErr, setMoreErr] = useState("");
  const [writing, setWriting] = useState(false);
  const busy = useRef(false);

  // When the first page reloads (new notice, back online), start the extra pages again from it.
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

  // Only things that need someone to act, and only when they do.
  const s = stats.data || {};
  const waiting = [
    canWrite && s.pending > 0 && ["admissions", `${s.pending} new application${s.pending === 1 ? "" : "s"} waiting`],
    s.leave_waiting > 0 && ["staff/leave", `${s.leave_waiting} leave request${s.leave_waiting === 1 ? "" : "s"} waiting`],
    can("admin", "registrar", "teacher") && stats.data && !(s.present || s.absent) && ["classes", "Attendance not taken yet today"],
  ].filter(Boolean);
  const close = useCallback(() => setWriting(false), []);

  return (
    <section className="feed" aria-label="Home">
      {waiting.map(([path, text]) => <a key={path} className="nudge iri" href={"#/" + path}><span>{text}</span><span aria-hidden="true">›</span></a>)}
      <Gallery />
      <h2 className="feed-h">School notices</h2>
      {first.stale ? <p className="feed-note warn">No connection: showing the last saved copy.</p> : null}
      {first.error && first.data == null ? <p className="feed-note bad-ink" role="alert">{first.error} <button className="link" onClick={first.reload}>Try again</button></p> : null}
      {first.data == null && !first.error ? <p className="feed-note">Loading…</p> : null}
      {first.data && !posts.length ? (
        <div className="feed-empty"><b>Nothing here yet</b><span>{canWrite ? "Tap + to post the first notice." : "School notices will show up here."}</span></div>
      ) : null}

      {posts.map((n) => <Post key={n.id} n={n} school={school} />)}

      {posts.length ? (
        <div ref={sentinel} className="feed-end">
          {moreErr ? <p className="feed-note bad-ink" role="alert">{moreErr} <button className="link" onClick={loadMore}>Try again</button></p>
            : end ? <p className="feed-note">You're all caught up.</p>
            : <button type="button" className="link" onClick={loadMore} disabled={loading}>{loading ? "Loading…" : "Show older notices"}</button>}
        </div>
      ) : null}

      {canWrite ? (
        <button type="button" className="fab" onClick={() => setWriting(true)} aria-label="Post a notice" title="Post a notice">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z" /></svg>
        </button>
      ) : null}

      {writing ? (
        <Sheet title="New notice" onClose={close}>
          <Form submit="Post" initial={{ audience: "all" }} fields={[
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

/** The template part of Home: search, picks for this person's job, and categories. */
function Gallery() {
  const { school, role, year } = useSchool();
  const [q, setQ] = useState("");
  const list = useMemo(() => templatesFor(school, role), [school, role]);
  const picks = useMemo(() => picksFor(list, role), [list, role]);
  const found = q.trim() ? searchTemplates(list, q) : null;
  const yn = year?.name;
  return (
    <div className="gal">
      <label className="gal-search">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" /></svg>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" aria-label="Search templates" />
      </label>
      {found ? (
        found.length ? <Grid school={school} list={found} yearName={yn} /> : <p className="feed-note">No template matches “{q.trim()}”. <a href="#/documents">See them all</a></p>
      ) : (
        <>
          <div className="gal-h"><h2>Templates you might like</h2><a href="#/documents">See all</a></div>
          <Shelf school={school} list={picks} yearName={yn} label="Templates you might like" />
          {picks[0] ? (
            <>
              <div className="gal-h"><h2>{picks[0].name} designs</h2><a href={picks[0].href}>See all 15</a></div>
              <DesignShelf school={school} t={picks[0]} yearName={yn} />
            </>
          ) : null}
          <div className="gal-h"><h2>Browse template categories</h2></div>
          <CategoryRow school={school} list={list} yearName={yn} />
        </>
      )}
    </div>
  );
}

function Post({ n, school }) {
  const [open, setOpen] = useState(false);
  const long = n.body.length > 280 || n.body.split("\n").length > 6;
  return (
    <article className="post iri">
      <span className="post-mark" aria-hidden="true">{school.logo ? <img src={school.logo} alt="" /> : school.name[0]}</span>
      <div className="post-m">
        <header className="post-top">
          <b className="post-who">{school.name}</b>
          <span className="post-meta"><time dateTime={n.created_at} title={longDate(n.created_at)}>{ago(n.created_at)}</time></span>
        </header>
        <h3 className="post-t">{n.title}</h3>
        {n.body ? <p className={"post-b" + (long && !open ? " is-clamped" : "")}>{n.body}</p> : null}
        {long ? <button type="button" className="link post-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Show less" : "Show more"}</button> : null}
        {n.audience !== "all" ? <span className="post-aud">{AUDIENCE[n.audience] || n.audience}</span> : null}
      </div>
    </article>
  );
}
