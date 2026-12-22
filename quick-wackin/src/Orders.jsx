import { useEffect, useState } from "react";
import { SHOP } from "./config.js";
import { money } from "./menu.js";
import { timeOf } from "./hours.js";
import { cancelOrder, rateOrder, sayWhy, trackOrder } from "./api.js";
import { KIND, waLink } from "./whatsapp.js";
import Sheet from "./Sheet.jsx";

const STEPS = {
  pickup: [["new", "Sent to the kitchen"], ["cooking", "Cooking"], ["ready", "Ready for you"], ["done", "Enjoy"]],
  delivery: [["new", "Sent to the kitchen"], ["cooking", "Cooking"], ["ready", "Packed"], ["out", "On the way"], ["done", "Enjoy"]],
};
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });

export default function Orders({ orders, saveOrder, again, forget, clear, close, back }) {
  const [first, ...older] = orders;
  return (
    <Sheet label="My orders" close={close}>
      <h2 className="brush">My orders</h2>
      {!first && <p>No orders from this phone yet.</p>}
      {first && <Order key={first.token} order={first} {...{ saveOrder, again, forget, clear, back }} />}
      {older.length > 0 && <>
        <h3 className="sub">Before</h3>
        <ul className="rows">
          {older.map((o) => (
            <li key={o.token} className="past">
              <span className="dish">{o.items.map((l) => `${l.qty} ${l.name}`).join(", ")}<small>{day(o.at)}, {money(o.total)}{o.status === "cancelled" ? ", cancelled" : ""}</small></span>
              <button className="add" onClick={() => again(o)}>Again</button>
            </li>
          ))}
        </ul>
      </>}
    </Sheet>
  );
}

function Order({ order, saveOrder, again, forget, clear, back }) {
  const [error, setError] = useState("");
  const live = !["unsent", "done", "cancelled"].includes(order.status);
  const merge = (o) => o && saveOrder({ ...order, ...o });
  const attempt = (work) => { setError(""); work.then(merge).catch((e) => setError(sayWhy(e, SHOP.phones[0].show))); };
  useEffect(() => {
    if (!live) return;
    let on = true;
    const check = () => trackOrder(order.token).then((o) => on && merge(o)).catch(() => {});
    check();
    const t = setInterval(check, 20000);
    return () => { on = false; clearInterval(t); };
  }, [order.token, live]);

  if (order.status === "unsent") {
    return (
      <section className="placed">
        <p className="lead">Your order is written out in WhatsApp. <b>Press send there</b>, or the shop will not see it.</p>
        <a className="go" href={waLink(order)} target="_blank" rel="noreferrer">Open WhatsApp again</a>
        <p>No WhatsApp? <a href={`tel:${SHOP.phones[0].dial}`}>Call {SHOP.phones[0].show}</a></p>
        <button className="plain" onClick={() => { clear(); saveOrder({ ...order, status: "done" }); }}>I sent it, empty my bag</button>
        <button className="plain" onClick={() => { forget(order); back(); }}>Change my order</button>
      </section>
    );
  }
  const steps = STEPS[order.kind] || STEPS.pickup, at = steps.findIndex(([id]) => id === order.status);
  return (
    <section className="placed">
      {order.number && <p className="num"><small>Your order number</small>{order.number}</p>}
      {order.status === "cancelled"
        ? <p className="err">Cancelled{order.cancel_reason ? `: ${order.cancel_reason}` : ""}. Questions? Call {SHOP.phones[0].show}.</p>
        : order.number && <ol className="track" style={{ "--steps": steps.length }}>{steps.map(([id, label], i) => <li key={id} className={i <= at ? "on" : ""} aria-current={i === at ? "step" : undefined}>{label}</li>)}</ol>}
      {order.rider && order.status === "out" && <p>{order.rider} is bringing it.</p>}
      <p>{order.items.map((l) => `${l.qty} × ${l.name}`).join(", ")}. <b>{money(order.total)}</b>, {KIND[order.kind].toLowerCase()}{order.wanted_at ? ` at ${timeOf(order.wanted_at)}` : ""}.</p>
      {error && <p className="err" role="alert">{error}</p>}
      {live && <p><a href={`tel:${SHOP.phones[0].dial}`}>Call the shop</a> <a href={waLink(order)} target="_blank" rel="noreferrer">Send it on WhatsApp too</a></p>}
      {order.status === "new" && <button className="plain" onClick={() => confirm("Cancel this order?") && attempt(cancelOrder(order.token))}>Cancel my order</button>}
      {order.status === "done" && order.number && (order.stars ? <p>You gave this {order.stars} out of 5. Thank you.</p> : <Rate send={(s, c) => attempt(rateOrder(order.token, s, c))} />)}
      {!live && <button className="go" onClick={() => again(order)}>Order this again</button>}
    </section>
  );
}

function Rate({ send }) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  return (
    <form className="rate" onSubmit={(e) => { e.preventDefault(); send(stars, text); }}>
      <fieldset className="kinds"><legend>How was the food? 5 is best</legend>
        {[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name="stars" checked={stars === n} onChange={() => setStars(n)} /><span>{n}</span></label>)}
      </fieldset>
      {stars > 0 && <><label className="field">Tell the shop more<textarea id="say" rows="2" maxLength="400" value={text} onChange={(e) => setText(e.target.value)} /></label><button className="add">Send</button></>}
    </form>
  );
}
