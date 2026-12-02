// One team member's page: their projects in progress (with due dates and reasons) and everything they've submitted.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase.js";
import { daysFromToday, isoDate } from "./util.js";
import Reports from "./Reports.jsx";
import { Avatar } from "./Team.jsx";

const PAGE = 30;

export default function Person({ member, me, refreshKey, onBack, onChanged }) {
  const [open, setOpen] = useState(null);
  const [done, setDone] = useState(null);
  const [more, setMore] = useState(false);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  const loadDone = useCallback(async (from = 0) => {
    const { data, error: err } = await supabase.from("submissions").select("*, submission_files(*)")
      .eq("owner_id", member.user_id).eq("status", "done")
      .order("work_date", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (err) return setError(err.message);
    setDone((cur) => (from ? [...cur, ...data] : data));
    setMore(data.length === PAGE);
  }, [member.user_id]);

  useEffect(() => {
    let stale = false;
    setError("");
    const monthStart = isoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    Promise.all([
      supabase.from("submissions").select("*, submission_files(*)").eq("owner_id", member.user_id).eq("status", "in_progress").order("due_date"),
      supabase.from("submissions").select("id", { count: "exact", head: true }).eq("owner_id", member.user_id).eq("status", "done"),
      supabase.from("submissions").select("id", { count: "exact", head: true }).eq("owner_id", member.user_id).eq("status", "done").gte("work_date", monthStart),
    ]).then(([o, all, month]) => {
      if (stale) return;
      if (o.error) return setError(o.error.message);
      setOpen(o.data);
      setStats({ all: all.count ?? 0, month: month.count ?? 0 });
    });
    loadDone(0);
    return () => { stale = true; };
  }, [member.user_id, refreshKey, loadDone]);

  const overdue = (open || []).filter((r) => daysFromToday(r.due_date) < 0).length;

  return (
    <section className="stack person-page">
      <button className="link small back" onClick={onBack}>‹ Back to home</button>
      <header className="person-hero">
        <Avatar name={member.full_name} size={72} />
        <div className="grow">
          <h2>{member.full_name}</h2>
          <p className="muted">{member.title}</p>
        </div>
      </header>
      {stats && (
        <div className="stats">
          <div><b>{stats.month}</b><span>this month</span></div>
          <div><b>{stats.all}</b><span>all time</span></div>
          <div className={overdue ? "bad" : ""}><b>{open?.length ?? 0}</b><span>{overdue ? `in progress · ${overdue} late` : "in progress"}</span></div>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {open?.length > 0 && (
        <>
          <h3>In progress</h3>
          <Reports reports={open} me={me} onChanged={onChanged} empty="" />
        </>
      )}
      <h3>Submitted work</h3>
      {!done && !error && <p className="muted">Loading…</p>}
      {done && <Reports reports={done} me={me} onDeleted={onChanged} empty={`${member.full_name.split(" ")[0]} hasn't submitted anything yet.`} />}
      {more && <button className="btn ghost" onClick={() => loadDone(done.length)}>Show older</button>}
    </section>
  );
}
