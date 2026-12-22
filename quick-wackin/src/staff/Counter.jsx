import { useRef, useState } from "react";
import { money } from "../menu.js";
import { cookedOn, shopDay } from "../hours.js";
import { newToken } from "../api.js";
import { Err, PAID, Wait, db, run, useDo, useLoad } from "./lib.jsx";

// For people who walk in or phone. Without these, the numbers only show online orders.
export default function Counter({ go }) {
  const { data, error, again } = useLoad(() => run(db.rpc("shop_info")));
  const [bag, setBag] = useState({});
  const [who, setWho] = useState({ name: "", phone: "", kind: "eat_in", note: "", zone_id: "", place: "", paid: "" });
  const [last, setLast] = useState(null);
  const token = useRef(newToken());
  const { act, busy, error: failed } = useDo(again);
  if (!data) return <Wait error={error} />;

  const today = data.menu.filter((m) => m.available && m.left !== 0 && cookedOn(m, shopDay()));
  const lines = today.filter((m) => bag[m.id]);
  const zone = who.kind === "delivery" && data.zones.find((z) => String(z.id) === who.zone_id);
  const total = lines.reduce((n, m) => n + m.price * bag[m.id], 0) + Number(zone?.fee || 0);
  const add = (id, by) => setBag((b) => ({ ...b, [id]: Math.max(0, Math.min(50, (b[id] || 0) + by)) }));
  const set = (k) => (e) => setWho({ ...who, [k]: e.target.value });
  const send = (e) => {
    e.preventDefault();
    act(async () => {
      const { paid, ...rest } = who;
      const o = await run(db.rpc("place_order", { p_order: { ...rest, channel: "counter", token: token.current, items: lines.map((m) => ({ id: m.id, qty: bag[m.id] })) } }));
      token.current = newToken();
      setBag({}); setWho({ ...who, name: "", phone: "", note: "", place: "", paid: "" });
      setLast({ ...o, paid: "" });
      if (paid) {
        const row = await run(db.from("orders").select("id").order("id", { ascending: false }).eq("number", o.number).limit(1).single());
        await run(db.rpc("set_paid", { p_id: row.id, p_with: paid }));
      }
    });
  };
  return (
    <form onSubmit={send}>
      {last && <p className="told">Order <b>{last.number}</b> is in, {money(last.total)}. <button type="button" className="link" onClick={() => go("orders")}>See orders</button></p>}
      <ul className="keys">
        {today.map((m) => (
          <li key={m.id} className={bag[m.id] ? "on" : ""}>
            <button type="button" onClick={() => add(m.id, 1)}><b>{m.name}</b><span>{money(m.price)}{m.left != null && `, ${m.left} left`}</span></button>
            {bag[m.id] > 0 && <button type="button" className="less" onClick={() => add(m.id, -1)} aria-label={`One less ${m.name}`}>{bag[m.id]} <span>−</span></button>}
          </li>
        ))}
      </ul>
      <div className="formgrid">
        <label className="field">How<select id="c-kind" value={who.kind} onChange={set("kind")}><option value="eat_in">Eat here</option><option value="pickup">Take away</option>{data.settings.delivery_on && data.zones.length > 0 && <option value="delivery">Delivery</option>}</select></label>
        <label className="field">Paid<select id="c-paid" value={who.paid} onChange={set("paid")}><option value="">Not yet</option>{Object.entries(PAID).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
        <label className="field">Name, if you want<input id="c-name" value={who.name} maxLength="60" onChange={set("name")} /></label>
        <label className="field">Phone, if you want<input id="c-phone" type="tel" value={who.phone} maxLength="20" onChange={set("phone")} /></label>
        {who.kind === "delivery" && <>
          <label className="field">Area<select value={who.zone_id} onChange={set("zone_id")}><option value="">Choose</option>{data.zones.map((z) => <option key={z.id} value={z.id}>{z.name}, {money(z.fee)}</option>)}</select></label>
          <label className="field">Where<input value={who.place} maxLength="200" onChange={set("place")} /></label>
        </>}
        <label className="field">Note<input id="c-note" value={who.note} maxLength="300" onChange={set("note")} /></label>
      </div>
      <Err>{error || failed}</Err>
      <button className="go" disabled={busy || !lines.length}>{lines.length ? `Send to kitchen, ${money(total)}` : "Tap the food above"}</button>
    </form>
  );
}
