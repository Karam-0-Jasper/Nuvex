import { useCallback, useEffect, useRef, useState } from "react";
import { configured, supabase } from "./supabase.js";
import { APP_NAME } from "./config.js";
import { formatBytes } from "./util.js";
import { useUploads, retryJob, dismissJob } from "./uploader.js";
import Login from "./Login.jsx";
import Submit from "./Submit.jsx";
import Reports from "./Reports.jsx";
import Home from "./Home.jsx";
import Person from "./Person.jsx";
import { THEMES, applyTheme, getTheme } from "./theme.js";
import Admin from "./Admin.jsx";
import Monthly from "./Monthly.jsx";
import Contracts from "./Contracts.jsx";

const PAGE = 20;

function UploadTray() {
  const jobs = Object.values(useUploads());
  if (!jobs.length) return null;
  const label = { starting: "Preparing…", uploading: "Uploading", waiting: "Connection lost, retrying…", finishing: "Finishing…", done: "Uploaded ✓", error: "Stopped" };
  return (
    <aside className="tray" aria-live="polite">
      {jobs.map((j) => {
        const pct = j.size ? Math.min(100, Math.floor((j.loaded / j.size) * 100)) : 0;
        return (
          <div key={j.key} className={`job ${j.status}`}>
            <div className="row between small">
              <span className="ellipsis">{j.name}</span>
              <span>{j.status === "uploading" ? `${pct}%` : label[j.status]}</span>
            </div>
            <div className="bar"><i style={{ width: `${j.status === "done" ? 100 : pct}%` }} /></div>
            <div className="row between small muted">
              <span>{formatBytes(j.loaded)} of {formatBytes(j.size)}</span>
              {j.status === "error" && <span className="row gap"><button className="link" onClick={() => retryJob(j.key)}>Resume</button><button className="link" onClick={() => dismissJob(j.key)}>Hide</button></span>}
              {j.status === "done" && <button className="link" onClick={() => dismissJob(j.key)}>Hide</button>}
            </div>
            {j.error && <div className="error small">{j.error}</div>}
          </div>
        );
      })}
    </aside>
  );
}

function MyWork({ me, refreshKey, onChanged }) {
  const [reports, setReports] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (from = 0) => {
    const { data, error: err } = await supabase.from("submissions").select("*, submission_files(*)")
      .eq("owner_id", me).order("work_date", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (err) return setError(err.message);
    setError("");
    setReports((cur) => (from ? [...cur, ...data] : data));
    setMore(data.length === PAGE);
  }, [me]);

  useEffect(() => { load(0); }, [load, refreshKey]);

  return (
    <section className="stack">
      <h2>My work</h2>
      <p className="muted small">Private: only you, Jac, and anyone Jac gives review access can see this.</p>
      {error && <p className="error">{error}</p>}
      {!reports && !error && <p className="muted">Loading…</p>}
      {reports && <Reports reports={reports} me={me} onDeleted={onChanged} onChanged={onChanged} empty="Nothing yet. Tap “Report work” to log what you did." />}
      {more && <button className="btn ghost" onClick={() => load(reports.length)}>Show older</button>}
    </section>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [recovery, setRecovery] = useState(false);
  const [member, setMember] = useState(undefined);
  const [members, setMembers] = useState([]);
  const [grants, setGrants] = useState([]);
  const [tab, setTab] = useState("home");
  const [person, setPerson] = useState(null); // a member whose page is open
  const [theme, setTheme] = useState(getTheme);
  const [leadsAny, setLeadsAny] = useState(false); // leads at least one contract (shows the Contracts tab)
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState("");
  const jobs = useUploads();
  const doneCount = useRef(0);

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  const loadTeam = useCallback(async () => {
    if (!userId) return;
    const [m, g] = await Promise.all([
      supabase.from("members").select("*").order("full_name"),
      supabase.from("review_grants").select("*").order("created_at"),
    ]);
    const list = m.data || [];
    setMembers(list);
    setGrants(g.data || []);
    setMember(list.find((x) => x.user_id === userId && x.active) || null);
  }, [userId]);
  useEffect(() => { setMember(undefined); loadTeam(); }, [loadTeam]);
  useEffect(() => {
    if (!userId) return;
    supabase.from("contracts").select("id", { count: "exact", head: true }).eq("lead_id", userId)
      .then(({ count }) => setLeadsAny((count || 0) > 0));
  }, [userId, refreshKey]);

  // refresh lists whenever an upload finishes
  useEffect(() => {
    const n = Object.values(jobs).filter((j) => j.status === "done").length;
    if (n !== doneCount.current) { doneCount.current = n; setRefreshKey((k) => k + 1); }
  }, [jobs]);

  useEffect(() => { applyTheme(theme); }, [theme]);

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); } }, [toast]);

  if (!configured) {
    return <main className="login"><h1>{APP_NAME}</h1><p className="card">Not set up yet: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).</p></main>;
  }
  if (session === undefined) return <main className="login"><p className="muted">Loading…</p></main>;
  if (!session || recovery) return <Login recovery={recovery} onRecovered={() => setRecovery(false)} />;
  if (member === undefined) return <main className="login"><p className="muted">Loading…</p></main>;
  if (member === null) {
    return (
      <main className="login">
        <p className="card">This account isn't active on the team list. Ask Jac.</p>
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </main>
    );
  }

  const canReview = member.is_boss || grants.some((g) => g.reviewer_id === userId);
  const reviewsEveryone = member.is_boss || grants.some((g) => g.reviewer_id === userId && g.owner_id === null);
  // mirrors the database rule (private.can_view), so the app only offers what the server will allow
  const finance = member.is_boss || member.finance;
  const canSee = (id) => id === userId || reviewsEveryone || grants.some((g) => g.reviewer_id === userId && g.owner_id === id);
  const tabs = [
    { id: "home", label: "Home", icon: "◉" },
    { id: "mine", label: "My work", icon: "🗂️" },
    { id: "submit", label: "Report", icon: "＋" },
    (finance || leadsAny) && { id: "contracts", label: "Contracts", icon: "📁" },
    canReview && { id: "monthly", label: "Monthly", icon: "📊" },
    member.is_boss && { id: "admin", label: "Team list", icon: "⚙️" },
  ].filter(Boolean);
  const current = tabs.some((t) => t.id === tab) ? tab : "home";
  const go = (id) => { setPerson(null); setTab(id); window.scrollTo(0, 0); };
  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="app">
      <div className="sticky">
      <header className="top">
        <button className="brand" onClick={() => go("home")}>
          <strong>{APP_NAME}</strong>
          <span className="muted small block">{member.full_name}</span>
        </button>
        <div className="row gap">
          <button className="btn small ghost theme-btn" onClick={() => setTheme(theme === "black" ? "dim" : "black")}
            aria-label={`Theme: ${THEMES.find((t) => t.id === theme).label}. Tap to switch.`}>
            {theme === "black" ? "● Lights out" : "◐ Dim"}
          </button>
          <button className="link small" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </header>
      <UploadTray />
      </div>
      <main className="content">
        {person ? (
          <Person member={person} me={userId} refreshKey={refreshKey} onBack={() => setPerson(null)} onChanged={refresh} />
        ) : (
          <>
            {current === "home" && (
              <Home member={member} me={userId} members={members} canSee={canSee} reviewsAny={canReview}
                refreshKey={refreshKey} onOpenPerson={(m) => { setPerson(m); window.scrollTo(0, 0); }} onReport={() => go("submit")} />
            )}
            {current === "mine" && <MyWork me={userId} refreshKey={refreshKey} onChanged={refresh} />}
            {current === "submit" && (
              <Submit me={userId} onDone={(n, ongoing) => {
                setToast(ongoing ? "Project saved. You'll see it on Home until you mark it submitted." : n ? "Report saved. Files are uploading; keep the app open." : "Report saved.");
                refresh();
                go(ongoing ? "home" : "mine");
              }} />
            )}
            {current === "contracts" && <Contracts me={userId} members={members} finance={finance} isBoss={member.is_boss} refreshKey={refreshKey} />}
            {current === "monthly" && <Monthly members={members} everyone={reviewsEveryone} />}
            {current === "admin" && <Admin me={userId} members={members} grants={grants} reload={loadTeam} />}
          </>
        )}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
      <nav className={`tabs ${tabs.length > 5 ? "many" : ""}`}>
        {tabs.map((t) => (
          <button key={t.id} className={current === t.id && !person ? "on" : ""} aria-current={current === t.id && !person ? "page" : undefined} onClick={() => go(t.id)}>
            <span aria-hidden="true">{t.icon}</span>{t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
