// The school's notices, newest first. Home starts with the latest three; "Show older notices" opens the whole board, and
// from then on more load by themselves as you near the end, 10 at a time, so weak connections fetch only what is read.
// Admin and registrar post with the button beside the heading.
import { useCallback, useEffect, useRef, useState } from "react";
import { from, refresh, run, useLoad } from "../db.js";
import { Form, Sheet, useSchool } from "../ui.jsx";
import { ago, longDate } from "../util.js";

const PAGE = 10, FIRST = 3;
const AUDIENCE = { all: "Everyone", staff: "Staff only", students: "Students & parents" };
const noticesPage = (school, from_) => run(from("announcements").select("*").eq("school_id", school).order("created_at", { ascending: false }).order("id").range(from_, from_ + PAGE - 1));

export default function Noticeboard() {
  const { school, can } = useSchool();
  const canWrite = can("admin", "registrar");
  const first = useLoad(`${school.id}:notices:feed`, () => noticesPage(school.id, 0));
  const [all, setAll] = useState(false);
  const [more, setMore] = useState([]);
  const [end, setEnd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [moreErr, setMoreErr] = useState("");
  const [writing, setWriting] = useState(false);
  const busy = useRef(false);

  // When the first page reloads (new notice, back online), start the extra pages again from it.
  useEffect(() => { setMore([]); setEnd((first.data || []).length < PAGE); setMoreErr(""); }, [first.data]);
  const loaded = [...(first.data || []), ...more];
  const posts = all ? loaded : loaded.slice(0, FIRST);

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

  // Load the next page when the bottom of the board comes near (a button does the same for anyone who prefers it).
  const sentinel = useRef(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !all || end || moreErr || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && loadMore(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, all, end, moreErr]);
  const close = useCallback(() => setWriting(false), []);

  return (
    <section aria-label="School notices">
      <div className="board-h">
        <h2>School notices</h2>
        {canWrite ? <button type="button" className="btn" onClick={() => setWriting(true)}>Post a notice</button> : null}
      </div>
      {first.stale ? <p className="feed-note warn">No connection: showing the last saved copy.</p> : null}
      {first.error && first.data == null ? <p className="feed-note bad-ink" role="alert">{first.error} <button className="link" onClick={first.reload}>Try again</button></p> : null}
      {first.data == null && !first.error ? <p className="feed-note">Loading…</p> : null}
      {first.data && !loaded.length ? (
        <div className="feed-empty"><b>No notices yet</b><span>{canWrite ? "Post the first one with the button above." : "School notices will show up here."}</span></div>
      ) : null}

      {posts.map((n) => <Post key={n.id} n={n} />)}

      {loaded.length > FIRST ? (
        <div ref={sentinel} className="feed-end">
          {!all ? <button type="button" className="link" onClick={() => setAll(true)}>Show older notices</button>
            : moreErr ? <p className="feed-note bad-ink" role="alert">{moreErr} <button className="link" onClick={loadMore}>Try again</button></p>
            : end ? <p className="feed-note">That's every notice.</p>
            : <button type="button" className="link" onClick={loadMore} disabled={loading}>{loading ? "Loading…" : "Show older notices"}</button>}
        </div>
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

function Post({ n }) {
  const [open, setOpen] = useState(false);
  const long = n.body.length > 280 || n.body.split("\n").length > 6;
  return (
    <article className="post">
      <time dateTime={n.created_at} title={longDate(n.created_at)}>{ago(n.created_at)}</time>
      <div className="post-m">
        <h3 className="post-t">{n.title}</h3>
        {n.body ? <p className={"post-b" + (long && !open ? " is-clamped" : "")}>{n.body}</p> : null}
        {long ? <button type="button" className="link post-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Show less" : "Show more"}</button> : null}
        {n.audience !== "all" ? <span className="post-aud">{AUDIENCE[n.audience] || n.audience}</span> : null}
      </div>
    </article>
  );
}
