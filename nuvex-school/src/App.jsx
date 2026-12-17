import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { configured, supabase } from "./supabase.js";
import { APP_NAME, ROLES } from "./config.js";
import { forgetAll, from, run, useLoad, useOutbox } from "./db.js";
import { applyTheme, withMode } from "./themes.js";
import { go, route, words } from "./util.js";
import { SchoolCtx, useSchool } from "./ui.jsx";
import Auth, { NewPassword } from "./screens/Auth.jsx";
import Onboard from "./screens/Onboard.jsx";
import Home from "./screens/Home.jsx";

// Each area loads only when first opened, so phones on slow data download less up front.
const Students = lazy(() => import("./screens/Students.jsx"));
const StudentPage = lazy(() => import("./screens/Students.jsx").then((m) => ({ default: m.StudentPage })));
const Classes = lazy(() => import("./screens/Classes.jsx"));
const ClassPage = lazy(() => import("./screens/Classes.jsx").then((m) => ({ default: m.ClassPage })));
const Fees = lazy(() => import("./screens/Fees.jsx"));
const Admissions = lazy(() => import("./screens/Admissions.jsx"));
const Documents = lazy(() => import("./screens/Documents.jsx"));
const Staff = lazy(() => import("./screens/Staff.jsx"));
const Library = lazy(() => import("./screens/Simple.jsx").then((m) => ({ default: m.Library })));
const Notices = lazy(() => import("./screens/Simple.jsx").then((m) => ({ default: m.Notices })));
const Discipline = lazy(() => import("./screens/Simple.jsx").then((m) => ({ default: m.Discipline })));
const MyLeave = lazy(() => import("./screens/Leave.jsx").then((m) => ({ default: m.MyLeave })));
const Exams = lazy(() => import("./screens/Exams.jsx"));
const ExamPage = lazy(() => import("./screens/Exams.jsx").then((m) => ({ default: m.ExamPage })));
const Settings = lazy(() => import("./screens/Settings.jsx"));
const Team = lazy(() => import("./screens/Settings.jsx").then((m) => ({ default: m.Team })));
const Portal = lazy(() => import("./screens/Portal.jsx"));
const Apply = lazy(() => import("./screens/Public.jsx").then((m) => ({ default: m.Apply })));
const Verify = lazy(() => import("./screens/Public.jsx").then((m) => ({ default: m.Verify })));
const Wait = () => <main className="center"><p className="note">Loading…</p></main>;
const Load = ({ children }) => <Suspense fallback={<p className="note">Loading…</p>}>{children}</Suspense>;

function useSystemDark() {
  const q = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const [d, setD] = useState(() => Boolean(q?.matches));
  useEffect(() => {
    if (!q) return;
    const f = (e) => setD(e.matches);
    q.addEventListener?.("change", f);
    return () => q.removeEventListener?.("change", f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return d;
}

function useRoute() {
  const [r, setR] = useState(route);
  useEffect(() => {
    const f = () => { setR(route()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return r;
}

export default function App() {
  const r = useRoute();
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!configured) return;
    // Only use this first answer if nothing newer arrived meanwhile (a sign-in can finish before it returns).
    supabase.auth.getSession().then(({ data }) => setSession((cur) => (cur === undefined ? data.session || null : cur)));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") forgetAll();
      setSession(s || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const isPublic = ["apply", "portal", "verify"].includes(r[0]);
  useEffect(() => { if (!session && !isPublic) applyTheme(0); }, [session, isPublic]);

  if (!configured) {
    return (
      <main className="center">
        <h1>{APP_NAME}</h1>
        <p className="note">This copy is not connected to a database yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel, then redeploy. The steps are in the README.</p>
      </main>
    );
  }
  if (r[0] === "apply") return <Suspense fallback={<Wait />}><Apply code={r[1]} /></Suspense>;
  if (r[0] === "verify") return <Suspense fallback={<Wait />}><Verify code={r[1]} /></Suspense>;
  if (r[0] === "portal") return <Suspense fallback={<Wait />}><Portal code={r[1]} /></Suspense>;
  if (session === undefined) return <main className="center"><p className="note">Loading…</p></main>;
  if (recovering && session) return <NewPassword onDone={() => setRecovering(false)} />;
  if (!session) return <Auth />;
  return <Signed session={session} r={r} />;
}

function Signed({ session, r }) {
  const me = session.user;
  const mine = useLoad(`me:${me.id}`, async () => {
    const members = await run(from("members").select("school_id, role, name").eq("user_id", me.id));
    if (!members.length) return [];
    const schools = await run(from("schools").select("*").in("id", members.map((m) => m.school_id)));
    return members.map((m) => ({ ...m, school: schools.find((s) => s.id === m.school_id) })).filter((m) => m.school)
      .sort((a, b) => a.school.name.localeCompare(b.school.name));
  });
  const [picked, setPicked] = useState(() => localStorage.getItem("ns.school") || "");
  const pick = useCallback((id) => { localStorage.setItem("ns.school", id); setPicked(id); go(""); }, []);
  const [adding, setAdding] = useState(false);

  const active = mine.data?.find((m) => m.school_id === picked) || mine.data?.[0];
  const school = active?.school;
  const years = useLoad(school ? `${school.id}:years` : null, () => run(from("years").select("*").eq("school_id", school.id).order("name", { ascending: false })));

  // Pure white or pure black is this phone's own choice; until it is made, it follows the phone's own setting.
  // The school's accent colour, letters and corners stay; the 1,000 looks still shape printed papers and public pages.
  const [mode, setModeState] = useState(() => localStorage.getItem("ns.mode") || "");
  const sysDark = useSystemDark();
  const dark = mode ? mode === "dark" : sysDark;
  const toggleMode = useCallback(() => {
    const next = dark ? "light" : "dark";
    try { localStorage.setItem("ns.mode", next); } catch { /* private mode: still works until reload */ }
    setModeState(next);
  }, [dark]);
  useEffect(() => { if (school) applyTheme(withMode(school.theme, dark ? "dark" : "light"), undefined, { pure: true }); }, [school?.theme, school?.id, dark]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = useMemo(() => {
    if (!school) return null;
    const role = active.role;
    return {
      school, role, me, myName: active.name,
      can: (...roles) => roles.includes(role),
      w: words(school.kind), cur: school.currency,
      years: years.data || [], year: (years.data || []).find((y) => y.is_current) || (years.data || [])[0] || null,
      reloadSchool: mine.reload, reloadYears: years.reload,
      schools: mine.data, pick, addSchool: () => setAdding(true),
      dark, toggleMode,
    };
  }, [school, active, me, years.data, mine.data, mine.reload, years.reload, pick, dark, toggleMode]);

  if (mine.data == null) {
    return <main className="center"><p className="note">{mine.error || "Loading…"}</p>{mine.error ? <button className="btn" onClick={mine.reload}>Try again</button> : null}
      <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button></main>;
  }
  if (!school || adding) {
    return <Onboard email={me.email} canCancel={Boolean(school)} onCancel={() => setAdding(false)}
      onDone={async (id) => { await mine.reload(); setAdding(false); pick(id); }} />;
  }
  return (
    <SchoolCtx.Provider value={ctx}>
      <Shell r={r} />
    </SchoolCtx.Provider>
  );
}

const NAV = [
  ["", "Home", "M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  ["students", "Students", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z"],
  ["classes", "Classes", "M4 5h16v3H4zm0 5h16v3H4zm0 5h16v3H4z"],
  ["fees", "Fees", "M3 6h18v12H3zm9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  ["documents", "Templates", "M6 2h9l5 5v15H6zM8 4v16h10V8h-4V4zm2 7h6v1.6h-6zm0 3.6h6v1.6h-6z"],
  ["more", "More", "M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
];

function Shell({ r }) {
  const { school, w, can, dark, toggleMode } = useSchool();
  const out = useOutbox();
  const top = r[0] || "";
  const section = { student: "students", class: "classes" }[top] || (NAV.some((n) => n[0] === top) ? top : "more");
  const nav = NAV.filter((n) => n[0] !== "fees" || can("admin", "bursar", "registrar")).map((n) => (n[0] === "classes" ? [n[0], w.Classes, n[2]] : n));

  let screen;
  if (top === "") screen = <Home />;
  else if (top === "students") screen = <Students />;
  else if (top === "student") screen = <StudentPage id={r[1]} tab={r[2]} />;
  else if (top === "classes") screen = <Classes />;
  else if (top === "class") screen = <ClassPage id={r[1]} tab={r[2]} />;
  else if (top === "fees") screen = <Fees tab={r[1]} />;
  else if (top === "admissions") screen = <Admissions />;
  else if (top === "documents") screen = <Documents args={r.slice(1)} />;
  else if (top === "exams") screen = <Exams />;
  else if (top === "exam") screen = <ExamPage id={r[1]} tab={r[2]} />;
  else if (top === "staff") screen = <Staff tab={r[1]} />;
  else if (top === "leave") screen = <MyLeave />;
  else if (top === "library") screen = <Library tab={r[1]} />;
  else if (top === "notices") screen = <Notices />;
  else if (top === "discipline") screen = <Discipline />;
  else if (top === "team") screen = <Team />;
  else if (top === "settings") screen = <Settings tab={r[1]} />;
  else screen = <More />;

  return (
    <div className="shell">
      <header className="top">
        <a className="brand" href="#/">
          {school.logo ? <img src={school.logo} alt="" /> : <span className="brand-mark" aria-hidden="true">{school.name[0]}</span>}
          <span className="brand-n">{school.name}</span>
        </a>
        <button type="button" className="mode-btn" onClick={toggleMode} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            {dark
              ? <path fill="currentColor" d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-5 1 3h-2zm0 20-1-3h2zM2 12l3-1v2zm20 0-3 1v-2zM4.9 4.9l2.8 1.4-1.4 1.4zm14.2 14.2-2.8-1.4 1.4-1.4zM4.9 19.1l1.4-2.8 1.4 1.4zM19.1 4.9l-1.4 2.8-1.4-1.4z" />
              : <path fill="currentColor" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />}
          </svg>
        </button>
      </header>
      {out.pending.length ? (
        <p className="sync-bar" role="status">
          {out.problem === "offline" ? `Offline: ${out.pending.length} change${out.pending.length === 1 ? "" : "s"} saved on this phone, will send when you have signal.` : `Sending ${out.pending.length} change${out.pending.length === 1 ? "" : "s"}…`}
        </p>
      ) : out.problem && out.problem !== "offline" ? <p className="sync-bar bad" role="alert">Some changes were refused: {out.problem}</p> : null}
      <main className="main"><Load>{screen}</Load></main>
      <nav className="nav" aria-label="Main">
        {nav.map(([path, label, d]) => (
          <a key={path} href={"#/" + path} className={"nav-i" + (section === path ? " is-on" : "")} aria-current={section === path ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} fill="currentColor" fillRule="evenodd" /></svg>
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

function More() {
  const { can, role, myName, school, schools, pick, addSchool, me } = useSchool();
  const items = [
    can("admin", "registrar") && ["admissions", "Admissions", "Applications from new students"],
    can("admin", "registrar", "teacher") && ["exams", "Exams", "Exam timetables, exam cards, seating lists, WAEC list"],
    can("admin", "registrar", "bursar") && ["staff", "Staff & payroll", "Staff records, payslips and leave"],
    ["leave", "My leave", "Ask for days off and see the answer"],
    ["library", "Library", "Books and who has them"],
    ["notices", "Notices", "Announcements for staff, students and parents"],
    can("admin", "registrar", "teacher") && ["discipline", "Discipline", "Conduct reports"],
    can("admin") && ["team", "Logins & roles", "Who can sign in and what they can do"],
    can("admin") && ["settings", "School settings", "Name, logo, look, school year, portal"],
    !can("admin") && ["settings/look", "About this school", "School details"],
  ].filter(Boolean);
  return (
    <section className="page">
      <header className="page-head"><div className="page-t"><h1>More</h1><p className="sub">{myName} · {ROLES[role]}</p></div></header>
      <ul className="tiles">
        {items.map(([path, name, sub]) => <li key={path}><a className="tile" href={"#/" + path}><b>{name}</b><span>{sub}</span></a></li>)}
      </ul>
      <h2 className="h">Your schools</h2>
      <ul className="list">
        {schools.map((m) => (
          <li key={m.school_id}><button className="row" onClick={() => pick(m.school_id)}>
            <span className="row-m"><span className="row-t">{m.school.name}</span><span className="row-s">{ROLES[m.role]} · code {m.school.code}</span></span>
            <span className="row-r">{m.school_id === school.id ? "Open now" : "Switch"}</span>
          </button></li>
        ))}
      </ul>
      <div className="stack">
        <button className="btn" onClick={addSchool}>Set up or join another school</button>
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out ({me.email})</button>
      </div>
    </section>
  );
}
