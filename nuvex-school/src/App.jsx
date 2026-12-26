import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { configured, supabase } from "./supabase.js";
import { APP_NAME, ROLES } from "./config.js";
import { forgetAll, from, run, useLoad, useOutbox } from "./db.js";
import { APP_LOOK, applyTheme, withMode } from "./themes.js";
import { go, route, words } from "./util.js";
import { loginName } from "./codes.js";
import { Row, SchoolCtx, useSchool } from "./ui.jsx";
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
const Gradebook = lazy(() => import("./screens/Gradebook.jsx"));
const Person = lazy(() => import("./screens/Person.jsx"));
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
  useEffect(() => { if (!session && !isPublic) applyTheme(APP_LOOK, undefined, { pure: true }); }, [session, isPublic]);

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
  if (!session) return <Auth code={r[0] === "join" ? r[1] : ""} />;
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
  const [mode, setModeState] = useState(() => localStorage.getItem("ns.mode") || ""); // "" = same as the phone
  const sysDark = useSystemDark();
  const dark = mode ? mode === "dark" : sysDark;
  const setMode = useCallback((next) => {
    try { localStorage.setItem("ns.mode", next); } catch { /* private mode: still works until reload */ }
    setModeState(next);
  }, []);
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
      dark, mode, setMode,
    };
  }, [school, active, me, years.data, mine.data, mine.reload, years.reload, pick, dark, mode, setMode]);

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
  ["", "Home", "M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"],
  ["students", "Students", "M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM2.5 20v-1.5a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4V20M16 5a3.3 3.3 0 0 1 0 6.3M18.5 15a4 4 0 0 1 3 3.8V20"],
  ["classes", "Classes", "M4 4h16v16H4zM4 9h16M9.5 9v11M4 14.5h16"],
  ["fees", "Fees", "M2.5 6h19v12h-19zM12 9.3a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4zM6 9.5v5M18 9.5v5"],
  ["gradebook", "Gradebook", "M5 3.5h14v17H5zM8.5 3.5v17M12 8.5h4M12 12.5h4"],
  ["documents", "Templates", "M5.5 3H14l4.5 4.5V21h-13zM14 3v4.5h4.5M9 12.5h6M9 16.5h6"],
  ["more", "More", "M4 6.5h16M4 12h16M4 17.5h16"],
];

function Shell({ r }) {
  const { school, w, can, year, dark, setMode, me } = useSchool();
  const out = useOutbox();
  const top = r[0] === "join" ? "" : r[0] || ""; // the link with a staff code opens Home once signed in
  const nav = NAV.filter((n) => (n[0] === "fees" ? can("admin", "bursar", "registrar") : n[0] === "gradebook" ? can("teacher") : true)).map((n) => (n[0] === "classes" ? [n[0], w.Classes, n[2]] : n));
  const section = { student: "students", class: "classes" }[top] || (nav.some((n) => n[0] === top) ? top : "more");

  let screen;
  if (top === "") screen = <Home />;
  else if (top === "students") screen = <Students open={r[1]} />;
  else if (top === "student") screen = <StudentPage id={r[1]} tab={r[2]} />;
  else if (top === "classes") screen = <Classes />;
  else if (top === "class") screen = <ClassPage key={r[1]} id={r[1]} tab={r[2]} sub={r[3]} />;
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
  else if (top === "gradebook") screen = <Gradebook subject={r[1]} period={r[2]} />;
  else if (top === "person") screen = <Person key={r[1]} id={r[1]} back="team" />;
  else if (top === "settings" && r[1] === "me") screen = <Person id={me.id} back="settings" />;
  else if (top === "settings") screen = <Settings tab={r[1]} />;
  else screen = <More />;

  return (
    <div className="shell">
      <header className={"top" + (top === "" ? " is-hero" : "")}>
        <a className="brand" href="#/" aria-label={`${school.name}, home`}>
          {school.logo && top !== "" ? <img src={school.logo} alt="" /> : null}
          {/* Home shows the name large just below, so its bar names the year instead. */}
          <span className="brand-n">{top === "" && year ? `School year ${year.name}` : school.name}</span>
        </a>
        <button type="button" className="mode-btn" onClick={() => setMode(dark ? "light" : "dark")} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d={dark ? "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" : "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"} />
          </svg>
        </button>
        <a className="mode-btn" href="#/settings" aria-label="Settings" title="Settings">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM9 14.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z" /></svg>
        </a>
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
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} /></svg>
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

function More() {
  const { can, role, myName, school, schools, pick, addSchool, me } = useSchool();
  const groups = [
    ["Running the school", [
      can("admin", "registrar") && ["admissions", "Admissions", "Applications from new students"],
      can("admin", "registrar", "teacher") && ["gradebook", "Gradebook", "Assignments, quizzes, tests and points for each class"],
      can("admin", "registrar", "teacher") && ["exams", "Exams", "Timetables, exam cards, seating, WAEC list"],
      can("admin", "registrar", "teacher") && ["discipline", "Discipline", "Conduct reports"],
      ["library", "Library", "Books and who has them"],
      ["notices", "Notices", "Announcements for staff, students and parents"],
    ]],
    ["Staff", [
      can("admin", "registrar", "bursar") && ["staff", "Staff & payroll", "Staff records, payslips and leave"],
      ["leave", "My leave", "Ask for days off and see the answer"],
      can("admin") && ["team", "Logins & roles", "Who can sign in and what they can do"],
    ]],
    ["Settings", [
      ["settings", "Settings", can("admin") ? "Your profile, light or dark, password, school logo and details" : "Your profile, light or dark, password, sign out"],
    ]],
  ];
  return (
    <section className="page">
      <header className="page-head"><div className="page-t"><h1>More</h1><p className="sub">Signed in as {myName}, {ROLES[role].toLowerCase()}</p></div></header>
      {groups.map(([title, items]) => (
        <Fragment key={title}>
          <h2 className="h">{title}</h2>
          <ul className="list">{items.filter(Boolean).map(([path, name, sub]) => <Row key={path} href={"#/" + path} title={name} sub={sub} right="›" />)}</ul>
        </Fragment>
      ))}
      <h2 className="h">Your schools</h2>
      <ul className="list">
        {schools.map((m) => (
          <Row key={m.school_id} title={m.school.name} sub={`${ROLES[m.role]} · code ${m.school.code}`} right={m.school_id === school.id ? "Open now" : "Switch"} onClick={() => pick(m.school_id)} />
        ))}
      </ul>
      <div className="stack">
        <button className="btn" onClick={addSchool}>Set up or join another school</button>
        <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out ({loginName(me.email)})</button>
      </div>
    </section>
  );
}
