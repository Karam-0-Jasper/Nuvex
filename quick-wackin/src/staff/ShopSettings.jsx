import { DAYS, money } from "../menu.js";
import { clock, timeOf } from "../hours.js";
import { useState } from "react";
import { Err, Wait, db, run, useDo, useLoad } from "./lib.jsx";

const load = async () => {
  const [settings, zones, promos, activity, staff] = await Promise.all([
    run(db.from("settings").select("*").single()), run(db.from("delivery_zones").select("*").order("name")), run(db.from("promos").select("*").order("code")),
    run(db.from("activity").select("*").order("id", { ascending: false }).limit(40)), run(db.from("staff").select("*")),
  ]);
  return { settings, zones, promos, activity, staff };
};
export default function ShopSettings() {
  const { data, error, again } = useLoad(load);
  const { act, busy, error: failed } = useDo(again);
  if (!data) return <Wait error={error} />;
  const { settings: s, zones, promos, activity, staff } = data;
  const save = (patch) => act(() => run(db.from("settings").update(patch).eq("id", true)));
  const submit = (work) => async (e) => { e.preventDefault(); const form = e.currentTarget; if (await act(() => work(new FormData(form)))) form.reset(); };
  return (
    <>
      <Err>{error || failed}</Err>
      <Switch on={s.taking_orders} busy={busy} set={(v) => save({ taking_orders: v })} title="Take online orders" text="Switch off when the kitchen is full." />
      <Switch on={s.delivery_on} busy={busy} set={(v) => save({ delivery_on: v })} title="Deliver" text={zones.some((z) => z.active) ? "Customers pick their area and pay its fee." : "Add an area below first, or customers won't see it."} />
      <Hours key={JSON.stringify(s)} {...{ s, save, busy }} />

      <h2 className="sub">Delivery areas</h2>
      <ul className="rows">{zones.map((z) => <li key={z.id} className={z.active ? "past" : "past off"}><span className="dish">{z.name}<small>{money(z.fee)}</small></span><button className="add" disabled={busy} onClick={() => act(() => run(db.from("delivery_zones").update({ active: !z.active }).eq("id", z.id)))}>{z.active ? "Stop" : "Start"}</button></li>)}</ul>
      <form className="inline" onSubmit={submit((f) => run(db.from("delivery_zones").insert({ name: f.get("zone").trim(), fee: Number(f.get("fee")), active: true })))}>
        <input id="z-name" name="zone" required minLength="2" maxLength="60" placeholder="Area, like Congo Town" aria-label="Area" /><input id="z-fee" name="fee" required type="number" inputMode="decimal" min="0" step="0.01" placeholder="Fee $" aria-label="Fee in US dollars" /><button className="add" disabled={busy}>Add</button>
      </form>

      <h2 className="sub">Promo codes</h2>
      <ul className="rows">{promos.map((p) => <li key={p.code} className={p.active ? "past" : "past off"}><span className="dish">{p.code}<small>{p.percent}% off{p.min_total > 0 && `, orders from ${money(p.min_total)}`}{p.max_uses && `, first ${p.max_uses} orders`}{p.ends_on && `, until ${p.ends_on}`}</small></span><button className="add" disabled={busy} onClick={() => act(() => run(db.from("promos").update({ active: !p.active }).eq("code", p.code)))}>{p.active ? "Stop" : "Start"}</button></li>)}</ul>
      <form className="formgrid" onSubmit={submit((f) => run(db.from("promos").insert({ code: f.get("code").trim().toUpperCase(), percent: Number(f.get("percent")), min_total: Number(f.get("min") || 0), max_uses: f.get("uses") ? Number(f.get("uses")) : null, ends_on: f.get("ends") || null })))}>
        <label className="field">Code<input id="p-code" name="code" required pattern="[A-Za-z0-9]{3,20}" title="3 to 20 letters and numbers" autoCapitalize="characters" /></label>
        <label className="field">Percent off<input id="p-off" name="percent" required type="number" min="1" max="100" /></label>
        <label className="field">Smallest order, US dollars<input id="p-min" name="min" type="number" min="0" step="0.01" /></label>
        <label className="field">How many times<input id="p-uses" name="uses" type="number" min="1" placeholder="No limit" /></label>
        <label className="field">Last day<input id="p-ends" name="ends" type="date" /></label>
        <button className="go" disabled={busy}>Add promo code</button>
      </form>

      <h2 className="sub">Who changed what</h2>
      <ul className="plainlist">{activity.map((a) => <li key={a.id}>{a.what} <small>{staff.find((p) => p.user_id === a.by_user)?.name || "System"}, {a.at.slice(0, 10)}, {timeOf(a.at)}</small></li>)}</ul>
      {activity.length === 0 && <p>Price changes, cancelled orders and settings show here.</p>}
    </>
  );
}

const Switch = ({ on, set, busy, title, text }) => (
  <label className="switch"><span><b>{title}</b><small>{text}</small></span><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(e) => set(e.target.checked)} /></label>
);

function Hours({ s, save, busy }) {
  const [closed, setClosed] = useState(s.closed_days);
  const [opens, setOpens] = useState(s.opens), [closes, setCloses] = useState(s.closes), [notice, setNotice] = useState(s.notice);
  const pick = (v, set, from, to) => <select value={v} onChange={(e) => set(Number(e.target.value))}>{Array.from({ length: to - from + 1 }, (_, i) => <option key={i} value={from + i}>{clock(from + i)}</option>)}</select>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save({ opens, closes, closed_days: closed, notice: notice.trim() }); }}>
      <div className="formgrid"><label className="field">Opens{pick(opens, setOpens, 0, 23)}</label><label className="field">Closes{pick(closes, setCloses, 1, 24)}</label></div>
      <fieldset className="kinds gap-s"><legend>Closed on</legend>{DAYS.map((d, i) => <label key={d}><input type="checkbox" checked={closed.includes(i)} onChange={() => setClosed(closed.includes(i) ? closed.filter((x) => x !== i) : [...closed, i])} /><span>{d.slice(0, 3)}</span></label>)}</fieldset>
      <label className="field">Message at the top of the site<input id="notice" value={notice} maxLength="200" placeholder="Leave empty for none" onChange={(e) => setNotice(e.target.value)} /></label>
      <button className="go" disabled={busy || closes <= opens}>{closes <= opens ? "Closing must be after opening" : "Save hours and message"}</button>
    </form>
  );
}
