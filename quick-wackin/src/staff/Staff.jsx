import { useEffect, useState } from "react";
import { Err, ROLE, db, run, staffCall, useDo } from "./lib.jsx";
import Board from "./Board.jsx";
import Counter from "./Counter.jsx";
import FoodToday from "./FoodToday.jsx";
import Stock from "./Stock.jsx";
import Numbers from "./Numbers.jsx";
import Customers from "./Customers.jsx";
import Team from "./Team.jsx";
import ShopSettings from "./ShopSettings.jsx";

const ALL = ["owner", "manager", "kitchen"], BOSS = ["owner", "manager"];
const PAGES = [
  ["numbers", "Numbers", Numbers, BOSS],
  ["orders", "Orders", Board, [...ALL, "rider"]],
  ["counter", "Counter", Counter, ALL],
  ["food", "Food today", FoodToday, ALL],
  ["stock", "Stock", Stock, ALL],
  ["customers", "Customers", Customers, BOSS],
  ["settings", "Settings", ShopSettings, BOSS],
  ["team", "Team", Team, ["owner"]],
];

export default function Staff() {
  const [session, setSession] = useState(undefined);
  const [me, setMe] = useState(undefined);
  const [page, setPage] = useState("");
  const [failed, setFailed] = useState("");
  useEffect(() => {
    if (!db) return;
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  const who = () => { setFailed(""); run(db.from("staff").select("*").eq("user_id", uid).maybeSingle()).then((m) => setMe(m?.active ? m : null), (e) => setFailed(e.message)); };
  useEffect(() => { setMe(undefined); if (uid) who(); }, [uid]);

  const pages = me ? PAGES.filter(([, , , roles]) => roles.includes(me.role)) : [];
  const [id, title, Page] = pages.find(([p]) => p === page) || pages[0] || [];
  let body;
  if (!db) body = <p>The order database is not connected yet. The steps are in quick-wackin/README.md.</p>;
  else if (session === null) body = <Login />;
  else if (failed) body = <><Err>{failed}</Err><button className="go" onClick={who}>Try again</button></>;
  else if (session === undefined || me === undefined) body = <p>One moment…</p>;
  else if (!me) body = <p>{session.user.email} is not on the staff list, or was switched off. Ask the owner.</p>;
  else body = <><h1 className="brush">{title}</h1><Page me={me} go={setPage} /></>;

  return (
    <div className="kitchen">
      <header className="top">
        <img src="/logo.svg" alt="Quick Wackin" width="98" height="60" />
        {me && <p>{me.name}<small>{ROLE[me.role]}</small></p>}
        <a href="#">Site</a>
        {session && <button className="bag" onClick={() => db.auth.signOut()}>Sign out</button>}
      </header>
      {pages.length > 1 && <nav className="jump" aria-label="Staff pages">{pages.map(([p, label]) => <button key={p} aria-current={p === id ? "page" : undefined} onClick={() => { setPage(p); scrollTo(0, 0); }}>{label}</button>)}</nav>}
      <main>{body}</main>
    </div>
  );
}

function Login() {
  const [first, setFirst] = useState(false);
  const { act, busy, error } = useDo();
  const go = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    act(async () => {
      if (first) await staffCall({ action: "claim", ...f });
      await run(db.auth.signInWithPassword({ email: f.email.trim(), password: f.password }));
    });
  };
  return (
    <form className="login" onSubmit={go}>
      <h1 className="brush">{first ? "Set up the owner" : "Staff"}</h1>
      {first && <>
        <label className="field">Setup code<input id="setup" name="code" required autoComplete="off" autoCapitalize="characters" /></label>
        <label className="field">Your name<input id="myname" name="name" required maxLength="60" autoComplete="name" /></label>
      </>}
      <label className="field">Email<input id="email" name="email" type="email" required autoComplete="username" /></label>
      <label className="field">Password<input id="password" name="password" type="password" required minLength={first ? 8 : undefined} autoComplete={first ? "new-password" : "current-password"} /></label>
      <Err>{error}</Err>
      <button className="go" disabled={busy}>{first ? "Make my login" : "Sign in"}</button>
      <button type="button" className="plain" onClick={() => setFirst(!first)}>{first ? "I already have a login" : "First time? Use the setup code"}</button>
      {!first && <p className="fine">Forgot your password? The owner can set a new one on the Team page.</p>}
    </form>
  );
}
