// Home: one clean feed of the school's notices, newest first, like a social timeline. Nothing else unless something
// is waiting for you (a slim line at the top). More notices load by themselves as you near the end, 10 at a time,
// so a weak connection only fetches what is read. Admin and registrar post with the round + button.
import { useCallback, useEffect, useRef, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Form, Sheet, useSchool } from "../ui.jsx";
import { ago, longDate } from "../util.js";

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
    <section className="feed" aria-label="Notices">
      {waiting.map(([path, text]) => <a key={path} className="nudge iri" href={"#/" + path}><span>{text}</span><span aria-hidden="true">›</span></a>)}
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
