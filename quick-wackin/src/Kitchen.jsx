import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DB, hasDb } from "./config.js";
import { money } from "./menu.js";

const db = hasDb ? createClient(DB.url, DB.key, { auth: { storageKey: "qw-kitchen" } }) : null;
const NEXT = { new: ["cooking", "Start cooking"], cooking: ["ready", "It's ready"], ready: ["done", "Handed over"] };
const LABEL = { new: "New", cooking: "Cooking", ready: "Ready", done: "Done", cancelled: "Cancelled" };
const KIND = { pickup: "Pick up", eat_in: "Eat here", delivery: "Delivery" };

export default function Kitchen() {
  const [session, setSession] = useState(undefined);
  const [staff, setStaff] = useState(null);
  useEffect(() => {
    if (!db) return;
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => { setStaff(null); if (uid) db.rpc("is_staff").then(({ data }) => setStaff(data === true)); }, [uid]);

  let body;
  if (!db) body = <p>The order database is not connected yet. The steps are in quick-wackin/README.md.</p>;
  else if (session === undefined || (session && staff === null)) body = <p>One moment…</p>;
  else if (!session) body = <Login />;
  else if (!staff) body = <p>{session.user.email} is not on the staff list.</p>;
  else body = <Board />;

  return (
    <div className="kitchen">
      <header className="top">
        <img src="/logo.svg" alt="Quick Wackin" width="98" height="60" />
        <a href="#">See the site</a>
        {session && <button className="bag" onClick={() => db.auth.signOut()}>Sign out</button>}
      </header>
      <main>{body}</main>
    </div>
  );
}

function Login() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setMsg("");
    const { error } = await db.auth.signInWithPassword({ email: f.get("email").trim(), password: f.get("password") });
    setBusy(false);
    if (error) setMsg(error.message);
  };
  return (
    <form className="login" onSubmit={go}>
      <h1 className="brush">Kitchen</h1>
      <label className="field">Email<input id="email" name="email" type="email" required autoComplete="username" /></label>
      <label className="field">Password<input id="password" name="password" type="password" required autoComplete="current-password" /></label>
      {msg && <p className="err" role="alert">{msg}</p>}
      <button className="go" disabled={busy}>Sign in</button>
    </form>
  );
}

function Board() {
  const [tab, setTab] = useState("orders");
  const [orders, setOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [error, setError] = useState("");
  const [sound, setSound] = useState(false);
  const audio = useRef(null);
  const seen = useRef(null);

  const ring = () => {
    const a = audio.current;
    if (!a) return;
    [0, 0.25, 0.5].forEach((t) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; g.gain.value = 0.3;
      o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.15);
    });
  };
  const load = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error: e } = await db.from("orders").select("*").eq("shop_date", today).order("id");
    if (e) return setError("Orders are not updating. Check the internet.");
    setError("");
    const top = Math.max(0, ...data.map((o) => o.id));
    if (seen.current !== null && top > seen.current) ring();
    seen.current = top;
    setOrders(data);
  };
  const loadMenu = () => db.from("menu_items").select("*").order("sort").then(({ data, error: e }) => (e ? setError(e.message) : setMenu(data)));
  useEffect(() => { load(); loadMenu(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);

  const move = async (id, status) => { const { error: e } = await db.from("orders").update({ status }).eq("id", id); if (e) setError(e.message); load(); };
  const change = async (id, patch) => { const { error: e } = await db.from("menu_items").update(patch).eq("id", id); if (e) setError(e.message); loadMenu(); };
  const active = orders.filter((o) => NEXT[o.status]);
  const past = orders.filter((o) => !NEXT[o.status]).reverse();
  const sold = orders.filter((o) => o.status === "done").reduce((n, o) => n + Number(o.total), 0);

  return (
    <>
      <div className="days">
        <button aria-pressed={tab === "orders"} onClick={() => setTab("orders")}>Orders</button>
        <button aria-pressed={tab === "menu"} onClick={() => setTab("menu")}>Menu</button>
        <button aria-pressed={sound} onClick={() => { audio.current ||= new AudioContext(); if (sound) { audio.current.close(); audio.current = null; } setSound(!sound); if (!sound) ring(); }}>
          Sound {sound ? "on" : "off"}
        </button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {tab === "orders" ? (
        <>
          <p>{active.length} to cook or hand over. {money(sold)} handed over today.</p>
          <div className="slips">
            {active.map((o) => (
              <article key={o.id} className={`slip ${o.status}`}>
                <h2>{o.number} <small>{LABEL[o.status]}, {KIND[o.kind]}, {o.created_at.slice(11, 16)}</small></h2>
                <ul>{o.items.map((l) => <li key={l.id}><b>{l.qty}</b> {l.name}</li>)}</ul>
                {o.note && <p className="note">{o.note}</p>}
                {o.place && <p>{o.place}</p>}
                <p>{o.name}, <a href={`tel:${o.phone}`}>{o.phone}</a>, {money(o.total)}</p>
                <button className="go" onClick={() => move(o.id, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>
                <button className="plain" onClick={() => confirm(`Cancel order ${o.number}?`) && move(o.id, "cancelled")}>Cancel order</button>
              </article>
            ))}
          </div>
          {past.length > 0 && <><h2 className="brush gap">Finished</h2><ul className="rows">{past.map((o) => <li key={o.id}><span className="dish">{o.number}. {o.name}<small>{LABEL[o.status]}</small></span><span className="price">{money(o.total)}</span></li>)}</ul></>}
        </>
      ) : (
        <ul className="rows">
          {menu.map((m) => (
            <li key={m.id} className={m.available ? "" : "off"}>
              <span className="dish">{m.name}</span>
              <button className="plain" onClick={() => {
                const v = prompt(`New price for ${m.name}, in US dollars`, m.price);
                if (v === null) return;
                if (!/^\d{1,4}(\.\d{1,2})?$/.test(v.trim())) return alert("Write a price like 9 or 9.50");
                change(m.id, { price: Number(v) });
              }}>{money(m.price)}</button>
              <button className="add" onClick={() => change(m.id, { available: !m.available })}>{m.available ? "Mark sold out" : "Bring back"}</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
