import { useEffect, useRef, useState } from "react";
import { SHOP, hasDb } from "./config.js";
import { money } from "./menu.js";
import { clock, cookedOn, laterTimes, timeOf } from "./hours.js";
import { checkPromo, newToken, placeOrder, sayWhy } from "./api.js";
import { waLink } from "./whatsapp.js";
import Sheet from "./Sheet.jsx";

export default function Checkout({ lines, total, setQty, today, now, settings, zones, open, saveOrder, refresh, clear, close, showOrders }) {
  const [who, setWho] = useState(() => { try { return JSON.parse(localStorage.getItem("qw-who")) || {}; } catch { return {}; } });
  const [form, setForm] = useState({ kind: "pickup", zone_id: "", place: "", note: "", wanted_at: "", code: "" });
  const [promo, setPromo] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const token = useRef(null);
  // A different bag is a different order, and a promo is worked out again.
  const contents = lines.map((l) => `${l.id}:${l.qty}`).join();
  useEffect(() => { token.current = null; setPromo(null); }, [contents]);

  const delivery = settings.delivery_on && zones.length > 0;
  const kinds = [["pickup", "Pick up"], ["eat_in", "Eat here"], ...(delivery ? [["delivery", "Delivery"]] : [])];
  const zone = form.kind === "delivery" && zones.find((z) => String(z.id) === form.zone_id);
  const pay = total - Number(promo?.discount || 0) + Number(zone?.fee || 0);
  const blocked = lines.filter((l) => !l.available || !cookedOn(l, today) || (l.left != null && l.left < l.qty));
  const why = (l) => (!cookedOn(l, today) ? "Not cooked today" : !l.available || l.left === 0 ? "Sold out" : `Only ${l.left} left`);
  const times = laterTimes(settings, now);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const stopped = !open ? `Kitchen opens ${clock(settings.opens)}` : !settings.taking_orders ? "Too busy for online orders. Please call" : "";

  const useCode = async () => {
    setError("");
    try { setPromo(await checkPromo(form.code, total)); } catch (err) { setPromo(null); setError(sayWhy(err, SHOP.phones[0].show)); }
  };
  const send = async (e) => {
    e.preventDefault();
    const name = (who.name || "").trim(), phone = (who.phone || "").trim();
    if (name.length < 2) return setError("Please give your name.");
    if (phone.replace(/\D/g, "").length < 9) return setError("Please check your phone number.");
    if (form.kind === "delivery" && !zone) return setError("Choose your area.");
    if (form.kind === "delivery" && form.place.trim().length < 4) return setError("Tell us where to bring it.");
    setError("");
    try { localStorage.setItem("qw-who", JSON.stringify({ name, phone })); } catch { /* private mode */ }
    token.current ||= newToken();
    const draft = {
      kind: form.kind, zone_id: zone ? form.zone_id : "", zone: zone ? zone.name : "", place: zone ? form.place : "", note: form.note, wanted_at: form.wanted_at,
      promo: promo?.code || "", name, phone, total: pay, token: token.current, at: new Date().toISOString(),
      items: lines.map(({ id, name: n, price, qty }) => ({ id, name: n, price, qty })),
    };
    if (!hasDb) {
      // No order database connected: WhatsApp carries the order.
      saveOrder({ ...draft, status: "unsent" });
      window.open(waLink(draft), "_blank") || (location.href = waLink(draft));
      return showOrders();
    }
    setBusy(true);
    try {
      saveOrder({ ...draft, ...(await placeOrder(draft)) });
      clear();
      showOrders();
    } catch (err) {
      setError(sayWhy(err, SHOP.phones[0].show));
      if (err.refused) refresh();
      setBusy(false);
    }
  };

  return (
    <Sheet label="Your bag" close={close}>
      <h2 className="brush">Your bag</h2>
      {lines.length === 0 ? <p>Nothing in here yet. Add something from the menu.</p> : (
        <form onSubmit={send} noValidate>
          <ul className="rows">
            {lines.map((l) => (
              <li key={l.id}>
                <span className="dish">{l.name}{blocked.includes(l) && <small className="bad">{why(l)}</small>}</span>
                <span className="price">{money(l.price * l.qty)}</span>
                <span className="step">
                  <button type="button" onClick={() => setQty(l.id, l.qty - 1)} aria-label={`One less ${l.name}`}>−</button>
                  <output>{l.qty}</output>
                  <button type="button" onClick={() => setQty(l.id, l.qty + 1)} aria-label={`One more ${l.name}`}>+</button>
                </span>
              </li>
            ))}
          </ul>
          <fieldset className="kinds gap-s">
            <legend>How do you want it?</legend>
            {kinds.map(([id, label]) => (
              <label key={id}><input type="radio" name="kind" value={id} checked={form.kind === id} onChange={set("kind")} /><span>{label}</span></label>
            ))}
          </fieldset>
          {form.kind === "delivery" && <>
            <label className="field">Your area<select id="zone" value={form.zone_id} onChange={set("zone_id")}><option value="">Choose</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}, {money(z.fee)}</option>)}</select></label>
            <label className="field">Where to bring it<input id="place" value={form.place} maxLength="200" placeholder="Street and a landmark" onChange={set("place")} /></label>
          </>}
          {times.length > 0 && <label className="field">When<select id="when" value={form.wanted_at} onChange={set("wanted_at")}><option value="">As soon as it's ready</option>{times.map((t) => <option key={t} value={t}>{timeOf(t)}</option>)}</select></label>}
          <label className="field">Your name<input id="name" value={who.name || ""} maxLength="60" autoComplete="name" onChange={(e) => setWho({ ...who, name: e.target.value })} /></label>
          <label className="field">Phone number<input id="phone" type="tel" value={who.phone || ""} maxLength="20" autoComplete="tel" onChange={(e) => setWho({ ...who, phone: e.target.value })} /></label>
          <label className="field">Note for the kitchen<textarea id="note" rows="2" value={form.note} maxLength="300" placeholder="Less pepper, no onions…" onChange={set("note")} /></label>
          {hasDb && <div className="code"><label className="field">Promo code<input id="code" value={form.code} maxLength="20" autoCapitalize="characters" onChange={set("code")} /></label><button type="button" className="add" disabled={!form.code.trim()} onClick={useCode}>Use</button></div>}
          {(promo || zone) && <p className="sum"><span>Food</span><span>{money(total)}</span></p>}
          {promo && <p className="sum"><span>{promo.code}, {promo.percent}% off</span><span>−{money(promo.discount)}</span></p>}
          {zone && <p className="sum"><span>Delivery to {zone.name}</span><span>{money(zone.fee)}</span></p>}
          <p className="total"><span>Total</span><b>{money(pay)}</b></p>
          <p className="fine">You pay when you get your food.</p>
          {blocked.length > 0 && <p className="err">Fix {blocked.map((b) => b.name).join(" and ")} to order today.</p>}
          {error && <p className="err" role="alert">{error}</p>}
          <button className="go" disabled={Boolean(stopped) || busy || blocked.length > 0}>
            {stopped || (busy ? "Sending…" : hasDb ? `Place order, ${money(pay)}` : `Order on WhatsApp, ${money(pay)}`)}
          </button>
        </form>
      )}
    </Sheet>
  );
}
