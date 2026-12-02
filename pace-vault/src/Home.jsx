// Home screen: the Pace Kreatyv hero, the assistant's note, deadlines, and the team wall.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { APP_NAME, TAGLINE, typeOf } from "./config.js";
import { addDays, dayLabel, daysFromToday, dueLabel, isoDate, weekStart } from "./util.js";
import { reminderStatus, turnOffReminders, turnOnReminders } from "./push.js";
import Aperture from "./Aperture.jsx";
import TeamWall, { Avatar } from "./Team.jsx";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** The assistant's note: asked for at most once a day per set of deadlines, remembered on this phone. */
function Assistant({ userId, open }) {
  const [note, setNote] = useState(null);
  const [ai, setAi] = useState(false);
  const signature = open.map((r) => `${r.id}:${r.due_date}:${r.submission_files?.length || 0}`).join("|");

  useEffect(() => {
    const key = `pace-assist:${userId}:${isoDate()}:${signature}`;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved) { setNote(saved.note); setAi(saved.ai); return; }
    } catch { /* storage blocked: just ask */ }
    let stale = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const res = await fetch("/api/assistant", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token}` } });
        const json = await res.json();
        if (stale || !res.ok) return;
        setNote(json.note);
        setAi(json.ai);
        try { localStorage.setItem(key, JSON.stringify(json)); } catch { /* fine */ }
      } catch { if (!stale) setNote(""); }
    })();
    return () => { stale = true; };
  }, [userId, signature]);

  if (note === "") return null; // offline: the deadlines list below still shows everything
  return (
    <section className="assistant" aria-live="polite">
      <div className="assistant-head">
        <span className="spark" aria-hidden="true">✦</span>
        <strong>Studio assistant</strong>
        {ai && <span className="muted small">· AI</span>}
      </div>
      <p>{note ?? "Checking your deadlines…"}</p>
    </section>
  );
}

function Reminders() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { reminderStatus().then(setStatus).catch(() => setStatus("unsupported")); }, []);
  if (!status || status === "unsupported") return null;

  async function toggle() {
    setBusy(true);
    setErr("");
    try {
      if (status === "on") { await turnOffReminders(); setStatus("off"); }
      else { await turnOnReminders(); setStatus("on"); }
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  return (
    <section className="card reminders row between">
      <div className="grow">
        <strong>🔔 Deadline reminders</strong>
        <p className="muted small">
          {status === "on" && "On for this phone. You'll get a note the day before something is due, and if it's late."}
          {status === "off" && "Get a phone notification the day before work is due."}
          {status === "denied" && "Blocked. Allow notifications for this app in your phone's settings."}
          {status === "install-first" && "On iPhone: tap Share, then “Add to Home Screen”, open the app from there, then turn this on."}
        </p>
        {err && <p className="error small">{err}</p>}
      </div>
      {(status === "on" || status === "off") && (
        <button className={`btn small ${status === "on" ? "ghost" : "primary"}`} disabled={busy} onClick={toggle}>
          {status === "on" ? "Turn off" : "Turn on"}
        </button>
      )}
    </section>
  );
}

export default function Home({ member, me, members, canSee, reviewsAny, refreshKey, onOpenPerson, onReport }) {
  const [myOpen, setMyOpen] = useState(null);
  const [teamOpen, setTeamOpen] = useState([]);
  const [week, setWeek] = useState([]);

  useEffect(() => {
    let stale = false;
    const start = isoDate(weekStart());
    const end = isoDate(addDays(weekStart(), 6));
    Promise.all([
      // privacy rules decide which rows come back: your own, or everyone you may review
      supabase.from("submissions").select("id, owner_id, title, client, due_date, delay_reason, work_type, submission_files(id)")
        .eq("status", "in_progress").order("due_date").limit(200),
      supabase.from("submissions").select("owner_id").eq("status", "done").gte("work_date", start).lte("work_date", end).limit(2000),
    ]).then(([o, w]) => {
      if (stale) return;
      const open = o.data || [];
      setMyOpen(open.filter((r) => r.owner_id === me));
      setTeamOpen(open.filter((r) => r.owner_id !== me));
      setWeek(w.data || []);
    });
    return () => { stale = true; };
  }, [me, refreshKey]);

  const weekCounts = useMemo(() => week.reduce((m, r) => ({ ...m, [r.owner_id]: (m[r.owner_id] || 0) + 1 }), {}), [week]);
  const openCounts = useMemo(() => [...(myOpen || []), ...teamOpen].reduce((m, r) => ({ ...m, [r.owner_id]: (m[r.owner_id] || 0) + 1 }), {}), [myOpen, teamOpen]);
  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m])), [members]);
  const teamLate = teamOpen.filter((r) => daysFromToday(r.due_date) < 0);
  const teamSoon = teamOpen.filter((r) => daysFromToday(r.due_date) >= 0 && daysFromToday(r.due_date) <= 3);
  const first = member.full_name.replace(/\s*\(.*\)/, "").split(" ")[0];
  const teamWeekTotal = week.length;

  return (
    <section className="home stack">
      <header className="hero">
        <Aperture className="hero-art" />
        <p className="hero-kicker">{greeting()}, {first}</p>
        <h1 className="wordmark">{APP_NAME}</h1>
        <p className="tagline">{TAGLINE}</p>
        <div className="hero-stats">
          <div><b>{weekCounts[me] || 0}</b><span>your work this week</span></div>
          <div><b>{myOpen?.length ?? "–"}</b><span>you have in progress</span></div>
          {reviewsAny && <div><b>{teamWeekTotal}</b><span>team work this week</span></div>}
        </div>
        <button className="btn primary big hero-cta" onClick={onReport}>＋ Report work</button>
      </header>

      {myOpen && <Assistant userId={me} open={myOpen} />}
      <Reminders />

      {myOpen?.length > 0 && (
        <section className="stack tight">
          <h3>Your deadlines</h3>
          <ul className="due-list">
            {myOpen.map((r) => <DueRow key={r.id} r={r} onClick={() => onOpenPerson(member)} />)}
          </ul>
        </section>
      )}

      {reviewsAny && (teamLate.length > 0 || teamSoon.length > 0) && (
        <section className="stack tight">
          <h3>Team deadlines</h3>
          <ul className="due-list">
            {[...teamLate, ...teamSoon].map((r) => (
              <DueRow key={r.id} r={r} who={byId[r.owner_id]} onClick={() => byId[r.owner_id] && onOpenPerson(byId[r.owner_id])} />
            ))}
          </ul>
        </section>
      )}

      <section className="stack tight">
        <div className="row between">
          <h3>The team</h3>
          <span className="muted small">{members.filter((m) => m.active).length} people</span>
        </div>
        {!reviewsAny && <p className="muted small">Tap yourself to see your own work. Only Jac (and anyone he picks) can open teammates' work.</p>}
        <TeamWall members={members} me={me} canSee={canSee} weekCounts={weekCounts} openCounts={openCounts} onOpen={onOpenPerson} />
      </section>
    </section>
  );
}

function DueRow({ r, who, onClick }) {
  const n = daysFromToday(r.due_date);
  return (
    <li>
      <button className={`due-row ${n < 0 ? "late" : n <= 1 ? "soon" : ""}`} onClick={onClick}>
        {who && <Avatar name={who.full_name} size={34} />}
        <span className="grow">
          <span className="block"><strong>{r.title}</strong>{who && <span className="muted"> · {who.full_name.split(" ")[0]}</span>}</span>
          <span className="small muted block">{typeOf(r.work_type).label}{r.client ? ` · ${r.client}` : ""} · {dayLabel(r.due_date)}</span>
          {r.delay_reason && <span className="small block reason-text">Reason: {r.delay_reason}</span>}
        </span>
        <span className="due-tag">{dueLabel(r.due_date)}</span>
      </button>
    </li>
  );
}
