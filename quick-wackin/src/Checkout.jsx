import { useEffect, useRef, useState } from "react";
import { DELIVERY, SHOP, hasDb } from "./config.js";
import { money } from "./menu.js";
import { OPENS, cookedOn } from "./hours.js";
import { placeOrder, trackOrder } from "./api.js";

const KINDS = [["pickup", "Pick up"], ["eat_in", "Eat here"], ...(DELIVERY ? [["delivery", "Delivery"]] : [])];
const kindName = (k) => KINDS.find(([id]) => id === k)?.[1] || k;
const STEPS = [["new", "Sent to the kitchen"], ["cooking", "Cooking"], ["ready", "Ready for you"], ["done", "Enjoy"]];

function newToken() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

function waLink(o) {
  const text = [
    `Quick Wackin order${o.number ? ` #${o.number}` : ""}`,
    ...o.items.map((l) => `${l.qty} x ${l.name}, ${money(l.price * l.qty)}`),
    `Total: ${money(o.total)}`,
    `${kindName(o.kind)}. Name: ${o.name}. Phone: ${o.phone}`,
    o.place && `Where: ${o.place}`,
    o.note && `Note: ${o.note}`,
  ].filter(Boolean).join("\n");
  return `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;
}

export default function Checkout({ lines, total, setQty, today, open, order, setOrder, refreshMenu, clear, close }) {
  const box = useRef(null);
  const [who, setWho] = useState(() => { try { return JSON.parse(localStorage.getItem("qw-who")) || {}; } catch { return {}; } });
  const [form, setForm] = useState({ kind: "pickup", place: "", note: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const token = useRef(null);
  // A different bag is a different order.
  const contents = lines.map((l) => `${l.id}:${l.qty}`).join();
  useEffect(() => { token.current = null; }, [contents]);

  useEffect(() => { const d = box.current; if (!d.open) d.showModal(); return () => d.close(); }, []);

  const blocked = lines.filter((l) => !l.available || !cookedOn(l, today));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const send = async (e) => {
    e.preventDefault();
    const name = (who.name || "").trim(), phone = (who.phone || "").trim();
    if (name.length < 2) return setError("Please give your name.");
    if (phone.replace(/\D/g, "").length < 9) return setError("Please check your phone number.");
    if (form.kind === "delivery" && form.place.trim().length < 4) return setError("Tell us where to bring it.");
    setError("");
    try { localStorage.setItem("qw-who", JSON.stringify({ name, phone })); } catch { /* private mode */ }
    token.current ||= newToken();
    const draft = { ...form, name, phone, total, token: token.current, items: lines.map(({ id, name: n, price, qty }) => ({ id, name: n, price, qty })) };

    if (!hasDb) {
      // No order database connected: WhatsApp carries the order.
      setOrder({ ...draft, saved: false });
      window.open(waLink(draft), "_blank") || (location.href = waLink(draft));
      return;
    }
    setBusy(true);
    try {
      const got = await placeOrder(draft);
      setOrder({ ...draft, ...got, total: Number(got.total), saved: true });
      clear();
    } catch (err) {
      setError(err.refused ? err.message : `We could not reach the kitchen. Try again, or call ${SHOP.phones[0].show}.`);
      if (err.refused) refreshMenu();
    } finally { setBusy(false); }
  };

  return (
    <dialog ref={box} className="sheet" onCancel={close} onClick={(e) => e.target === box.current && close()} aria-label="Your bag">
      <div className="inner">
        <button className="x" onClick={close}>Close</button>
        {order && <Order order={order} setOrder={setOrder} clear={clear} />}
        {lines.length === 0 && !order && <><h2 className="brush">Your bag</h2><p>Nothing in here yet. Add something from the menu.</p></>}
        {lines.length > 0 && !(order && !order.saved) && (
          <form onSubmit={send} noValidate>
            <h2 className="brush">Your bag</h2>
            <ul className="rows">
              {lines.map((l) => (
                <li key={l.id}>
                  <span className="dish">{l.name}{blocked.includes(l) && <small className="bad">{l.available ? "Not cooked today" : "Sold out"}</small>}</span>
                  <span className="price">{money(l.price * l.qty)}</span>
                  <span className="step">
                    <button type="button" onClick={() => setQty(l.id, l.qty - 1)} aria-label={`One less ${l.name}`}>−</button>
                    <output>{l.qty}</output>
                    <button type="button" onClick={() => setQty(l.id, l.qty + 1)} aria-label={`One more ${l.name}`}>+</button>
                  </span>
                </li>
              ))}
            </ul>
            <p className="total"><span>Total</span><b>{money(total)}</b></p>
            <fieldset className="kinds">
              <legend>How do you want it?</legend>
              {KINDS.map(([id, label]) => (
                <label key={id}><input type="radio" name="kind" value={id} checked={form.kind === id} onChange={set("kind")} /><span>{label}</span></label>
              ))}
            </fieldset>
            <label className="field">Your name<input id="name" value={who.name || ""} maxLength="60" autoComplete="name" onChange={(e) => setWho({ ...who, name: e.target.value })} /></label>
            <label className="field">Phone number<input id="phone" type="tel" value={who.phone || ""} maxLength="20" autoComplete="tel" onChange={(e) => setWho({ ...who, phone: e.target.value })} /></label>
            {form.kind === "delivery" && <label className="field">Where to bring it<input id="place" value={form.place} maxLength="200" placeholder="Community and a landmark" onChange={set("place")} /></label>}
            <label className="field">Note for the kitchen<textarea id="note" rows="2" value={form.note} maxLength="300" placeholder="Less pepper, no onions…" onChange={set("note")} /></label>
            <p className="fine">You pay the shop when you get your food.</p>
            {blocked.length > 0 && <p className="err">Take out {blocked.map((b) => b.name).join(" and ")} to order today.</p>}
            {error && <p className="err" role="alert">{error}</p>}
            <button className="go" disabled={!open || busy || blocked.length > 0}>
              {!open ? `Kitchen opens ${OPENS}` : busy ? "Sending…" : hasDb ? `Place order, ${money(total)}` : `Order on WhatsApp, ${money(total)}`}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}

function Order({ order, setOrder, clear }) {
  const live = order.saved && !["done", "cancelled"].includes(order.status);
  useEffect(() => {
    if (!live) return;
    let on = true;
    const check = () => trackOrder(order.token).then((o) => on && o && setOrder((was) => ({ ...was, status: o.status }))).catch(() => {});
    check();
    const t = setInterval(check, 20000);
    return () => { on = false; clearInterval(t); };
  }, [order.token, live]);

  if (!order.saved) {
    return (
      <section className="placed">
        <h2 className="brush">One more tap</h2>
        <p>Your order is written out in WhatsApp. <b>Press send there</b>, or the shop will not see it.</p>
        <a className="go" href={waLink(order)} target="_blank" rel="noreferrer">Open WhatsApp again</a>
        <p>No WhatsApp? <a href={`tel:${SHOP.phones[0].dial}`}>Call {SHOP.phones[0].show}</a></p>
        <button className="plain" onClick={() => { clear(); setOrder(null); }}>I sent it, empty my bag</button>
        <button className="plain" onClick={() => setOrder(null)}>Change my order</button>
      </section>
    );
  }
  const at = STEPS.findIndex(([id]) => id === order.status);
  return (
    <section className="placed">
      <p className="num"><small>Your order number</small>{order.number}</p>
      {order.status === "cancelled"
        ? <p className="err">The shop cancelled this order. Call {SHOP.phones[0].show}.</p>
        : <ol className="track">{STEPS.map(([id, label], i) => <li key={id} className={i <= at ? "on" : ""} aria-current={i === at ? "step" : undefined}>{label}</li>)}</ol>}
      <p>{order.items.map((l) => `${l.qty} × ${l.name}`).join(", ")}. <b>{money(order.total)}</b>, {kindName(order.kind).toLowerCase()}.</p>
      <p><a href={`tel:${SHOP.phones[0].dial}`}>Call the shop</a> <a href={waLink(order)} target="_blank" rel="noreferrer">Send it on WhatsApp too</a></p>
      {!live && <button className="plain" onClick={() => setOrder(null)}>Clear this order</button>}
    </section>
  );
}
