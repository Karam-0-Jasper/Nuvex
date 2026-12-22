import { useEffect, useRef, useState } from "react";
import { money } from "../menu.js";
import { isoDay, timeOf } from "../hours.js";
import { KIND } from "../whatsapp.js";
import { Err, PAID, Wait, db, run, useDo, useLoad } from "./lib.jsx";

const LABEL = { new: "New", cooking: "Cooking", ready: "Ready", out: "On the way", done: "Done", cancelled: "Cancelled" };
const next = (o) => ({
  new: ["cooking", "Start cooking"], cooking: ["ready", "It's ready"],
  ready: o.kind === "delivery" ? ["out", "Rider has left"] : ["done", "Handed over"], out: ["done", "Delivered"],
}[o.status]);
const waited = (o) => Math.max(0, Math.round((Date.now() - new Date(o.created_at)) / 60000));

export default function Board({ me }) {
  const rider = me.role === "rider";
  const [sound, setSound] = useState(false);
  const audio = useRef(null), seen = useRef(null);
  const ring = () => {
    const a = audio.current;
    if (a) [0, 0.25, 0.5].forEach((t) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; g.gain.value = 0.3;
      o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.15);
    });
  };
  // Today's orders, plus older ones that are still open or never marked paid.
  const { data: orders, error, again } = useLoad(() => run(db.from("orders").select("*, order_items(item_id, name, qty)").or(`shop_date.eq.${isoDay()},status.in.(new,cooking,ready,out),and(status.eq.done,paid_at.is.null)`).order("id")), [], 10000);
  const { data: people } = useLoad(() => run(db.from("staff").select("*").order("name")));
  useEffect(() => {
    if (!orders) return;
    const top = Math.max(0, ...orders.map((o) => o.id));
    if (seen.current !== null && top > seen.current) ring();
    seen.current = top;
  }, [orders]);
  const { act, busy, error: failed } = useDo(again);
  const move = (o, status, why = "") => act(() => run(db.rpc("move_order", { p_id: o.id, p_status: status, p_reason: why })));
  const riders = (people || []).filter((p) => p.active && p.role === "rider");

  if (!orders) return <Wait error={error} />;
  const open = orders.filter(next), past = orders.filter((o) => !next(o)).reverse();
  return (
    <>
      <p className="tools">
        <span>{rider ? `${open.length} to deliver` : `${open.filter((o) => o.status === "new").length} new, ${open.length} open`}</span>
        <button className="plain" aria-pressed={sound} onClick={() => {
          if (sound) { audio.current.close(); audio.current = null; } else { audio.current = new AudioContext(); ring(); }
          setSound(!sound);
        }}>Turn sound {sound ? "off" : "on"}</button>
      </p>
      <Err>{error || failed}</Err>
      {open.length === 0 && <p>{rider ? "Nothing ready to deliver. This page checks every 10 seconds." : "No open orders. New ones show here by themselves."}</p>}
      <div className="slips">
        {open.map((o) => (
          <article key={o.id} className={`slip ${o.status}`}>
            <h2>{o.number} <small>{LABEL[o.status]}, {KIND[o.kind].toLowerCase()}</small></h2>
            <p className="when">{o.wanted_at ? <b>For {timeOf(o.wanted_at)}</b> : `Waiting ${waited(o)} min`}{o.channel === "counter" && ", counter"}</p>
            <ul>{o.order_items.map((l) => <li key={l.item_id}><b>{l.qty}</b> {l.name}</li>)}</ul>
            {o.note && <p className="note">{o.note}</p>}
            {o.kind === "delivery" && <p><b>{o.zone}</b>, {o.place}</p>}
            <p>{o.name}{o.phone && <>, <a href={`tel:${o.phone}`}>{o.phone}</a></>}</p>
            <Pay order={o} act={act} busy={busy} />
            {o.kind === "delivery" && !rider && (
              <label className="field">Rider<select value={o.rider_id || ""} disabled={busy} onChange={(e) => act(() => run(db.rpc("give_rider", { p_id: o.id, p_rider: e.target.value || null })))}>
                <option value="">Nobody yet</option>{riders.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
              </select></label>
            )}
            <button className="go" disabled={busy} onClick={() => move(o, next(o)[0])}>{rider && o.status === "ready" ? "I'm taking it" : next(o)[1]}</button>
            {!rider && <button className="plain" disabled={busy} onClick={() => { const why = prompt(`Why cancel order ${o.number}? The customer will see this.`); if (why !== null) move(o, "cancelled", why); }}>Cancel order</button>}
          </article>
        ))}
      </div>
      {past.length > 0 && <>
        <h2 className="sub">Finished</h2>
        <ul className="rows">{past.map((o) => (
          <li key={o.id} className="past"><span className="dish">{o.number}. {o.name}<small>{o.shop_date !== isoDay() && `${o.shop_date}, `}{LABEL[o.status]}{o.cancel_reason && `: ${o.cancel_reason}`}, {o.order_items.map((l) => `${l.qty} ${l.name}`).join(", ")}</small></span>
            {o.status === "done" ? <Pay order={o} act={act} busy={busy} /> : <span className="price">{money(o.total)}</span>}</li>
        ))}</ul>
      </>}
    </>
  );
}

function Pay({ order, act, busy }) {
  if (order.paid_at) return <p className="price">{money(order.total)}, {PAID[order.paid_with].toLowerCase()}</p>;
  return (
    <label className="pay"><b>{money(order.total)}</b>
      <select aria-label={`Payment for order ${order.number}`} value="" disabled={busy} onChange={(e) => act(() => run(db.rpc("set_paid", { p_id: order.id, p_with: e.target.value })))}>
        <option value="">Not paid</option>{Object.entries(PAID).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
  );
}
