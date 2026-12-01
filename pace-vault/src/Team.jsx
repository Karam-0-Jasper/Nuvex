// Boss (and anyone the boss gave review access) sees the team's work, one week at a time.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { typeOf } from "./config.js";
import { addDays, isoDate, weekLabel, weekStart } from "./util.js";
import Reports from "./Reports.jsx";

export default function Team({ me, isBoss, members, grants, refreshKey }) {
  const [start, setStart] = useState(weekStart());
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // member user_id expanded

  // Who this person may review: boss and "everyone" reviewers see all; others only the people granted.
  const visible = useMemo(() => {
    const everyone = isBoss || grants.some((g) => g.owner_id === null);
    const ids = new Set(grants.map((g) => g.owner_id));
    return members.filter((m) => m.user_id && m.active && m.user_id !== me && (everyone || ids.has(m.user_id)));
  }, [members, grants, isBoss, me]);

  useEffect(() => {
    let stale = false;
    setReports(null);
    setError("");
    supabase.from("submissions").select("*, submission_files(*)")
      .neq("owner_id", me)
      .gte("work_date", isoDate(start)).lte("work_date", isoDate(addDays(start, 6)))
      .order("work_date", { ascending: false }).order("created_at", { ascending: false })
      .then(({ data, error: err }) => {
        if (stale) return;
        if (err) setError(err.message); else setReports(data);
      });
    return () => { stale = true; };
  }, [start, me, refreshKey]);

  const byOwner = useMemo(() => {
    const map = {};
    for (const r of reports || []) (map[r.owner_id] ||= []).push(r);
    return map;
  }, [reports]);
  const isCurrentWeek = isoDate(start) === isoDate(weekStart());
  const sorted = [...visible].sort((a, b) => (byOwner[b.user_id]?.length || 0) - (byOwner[a.user_id]?.length || 0));
  const silent = visible.filter((m) => !byOwner[m.user_id]);

  return (
    <section className="stack">
      <div className="week-nav">
        <button className="btn small ghost" aria-label="Previous week" onClick={() => { setStart(addDays(start, -7)); setOpen(null); }}>‹</button>
        <strong>{weekLabel(start)}</strong>
        <button className="btn small ghost" aria-label="Next week" disabled={isCurrentWeek} onClick={() => { setStart(addDays(start, 7)); setOpen(null); }}>›</button>
      </div>

      {error && <p className="error">{error}</p>}
      {!reports && !error && <p className="muted">Loading…</p>}
      {reports && (
        <>
          <div className="stats">
            <div><b>{reports.length}</b><span>reports</span></div>
            <div><b>{reports.reduce((s, r) => s + (r.submission_files?.length || 0), 0)}</b><span>files</span></div>
            <div><b>{visible.length - silent.length}/{visible.length}</b><span>people logged</span></div>
          </div>
          {visible.length === 0 && <p className="muted empty">No one has signed up yet, or Jac hasn't given you review access to anyone.</p>}
          <ul className="people">
            {sorted.map((m) => {
              const list = byOwner[m.user_id] || [];
              const counts = {};
              for (const r of list) counts[r.work_type] = (counts[r.work_type] || 0) + 1;
              const isOpen = open === m.user_id;
              return (
                <li key={m.user_id} className={`person ${list.length ? "" : "quiet"}`}>
                  <button className="person-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.user_id)} disabled={!list.length}>
                    <span className="avatar" aria-hidden="true">{m.full_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
                    <span className="grow">
                      <strong>{m.full_name}</strong>
                      <span className="muted small block">{m.title}</span>
                      <span className="small block">
                        {list.length ? Object.entries(counts).map(([t, n]) => `${typeOf(t).icon} ${n}`).join("  ") : isCurrentWeek ? "Nothing logged yet" : "Nothing logged"}
                      </span>
                    </span>
                    <span className="count">{list.length}</span>
                  </button>
                  {isOpen && <div className="person-body"><Reports reports={list} me={me} empty="" /></div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
