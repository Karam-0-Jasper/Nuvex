import { useState } from "react";
import { money } from "../menu.js";
import { clock, isoDay } from "../hours.js";
import { KIND } from "../whatsapp.js";
import { Err, PAID, Wait, amount, db, run, useLoad } from "./lib.jsx";

const back = (n) => isoDay(new Date(Date.now() - n * 864e5));
const RANGES = [["Today", 0], ["7 days", 6], ["30 days", 29], ["90 days", 89]];
const SHOW = { soups: ["Soups", (d) => d.section === "specials"], food: ["All food", (d) => !["drinks", "addons"].includes(d.section)], drinks: ["Drinks", (d) => d.section === "drinks"], addons: ["Add ons", (d) => d.section === "addons"] };
const shortDay = (iso) => new Date(`${iso}T00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export default function Numbers({ go }) {
  const [range, setRange] = useState({ from: back(6), to: back(0) });
  const [show, setShow] = useState("soups");
  const { data: r, error, again } = useLoad(() => run(db.rpc("report", { p_from: range.from, p_to: range.to })), [range.from, range.to], 60000);
  const { data: stock } = useLoad(() => run(db.from("ingredients").select("*").eq("active", true).order("name")));
  if (!r) return <Wait error={error} />;

  const dishes = r.dishes.filter(SHOW[show][1]);
  const low = (stock || []).filter((g) => g.low_at > 0 && g.on_hand <= g.low_at);
  const d = r.deliveries, days = r.days.length;
  const change = r.before > 0 ? Math.round((r.sales - r.before) / r.before * 100) : null;
  return (
    <>
      <div className="range" role="group" aria-label="Which days">
        {RANGES.map(([label, n]) => <button key={label} aria-pressed={range.from === back(n) && range.to === back(0)} onClick={() => setRange({ from: back(n), to: back(0) })}>{label}</button>)}
        <label>From<input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></label>
        <label>to<input type="date" value={range.to} min={range.from} max={back(0)} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></label>
      </div>
      <Err>{error}</Err>
      <dl className="tiles">
        <div><dt>Sales</dt><dd>{money(r.sales)}</dd><p>{change === null ? "No sales before this to compare" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% on the ${days === 1 ? "day" : `${days} days`} before`}</p></div>
        <div><dt>Orders handed over</dt><dd>{r.orders}</dd><p>{r.orders ? `${money(r.sales / r.orders)} each on average` : "None yet"}{r.open > 0 && `, ${r.open} still open`}</p></div>
        <div><dt>Plates sold</dt><dd>{amount(r.plates)}</dd><p>Without drinks and add ons</p></div>
        <div><dt>Deliveries made</dt><dd>{d.made}</dd><p>{d.made ? `${money(d.fees)} in fees${d.minutes ? `, ${amount(d.minutes)} min each` : ""}` : "None in these days"}</p></div>
      </dl>
      {r.unpaid > 0 && <p className="told">{money(r.unpaid)} was handed over but not marked paid. Fix it on the Orders page.</p>}

      <section>
        <h2 className="sub">Poured the most</h2>
        <div className="days" role="group" aria-label="Kind of food">{Object.entries(SHOW).map(([id, [label]]) => <button key={id} aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>)}</div>
        <Bars rows={dishes.map((x) => ({ name: x.name, n: x.qty, text: amount(x.qty), sub: money(x.money) }))} none="Nothing sold in these days yet." />
      </section>
      <div className="two">
        <section>
          <h2 className="sub">Sales each day</h2>
          <Columns rows={r.days.map((x) => ({ name: shortDay(x.day), n: x.money, text: `${money(x.money)}, ${x.orders} ${x.orders === 1 ? "order" : "orders"}` }))} head={["Day", "Sales"]} />
        </section>
        <section>
          <h2 className="sub">When people order</h2>
          <Columns rows={hoursOf(r.hours)} head={["Hour", "Orders"]} />
        </section>
        <section>
          <h2 className="sub">Deliveries by rider</h2>
          <Bars rows={d.riders.map((x) => ({ name: x.name, n: x.orders, text: x.orders, sub: x.minutes ? `${amount(x.minutes)} min each` : "" }))} none="No deliveries in these days." />
        </section>
        <section>
          <h2 className="sub">Deliveries by area</h2>
          <Bars rows={d.zones.map((x) => ({ name: x.name, n: x.orders, text: x.orders, sub: money(x.money) }))} none="No deliveries in these days." />
        </section>
        <section>
          <h2 className="sub">Materials</h2>
          <p>{low.length ? <><b>Running low:</b> {low.map((g) => `${g.name} (${amount(g.on_hand)} ${g.unit})`).join(", ")}.</> : "Nothing is marked low."} Spent {money(r.stock.spent)} on materials. <button className="link" onClick={() => go("stock")}>Open stock</button></p>
          {r.stock.used.length > 0 && <table><thead><tr><th>Material</th><th>Used</th><th>Spoiled</th></tr></thead><tbody>{r.stock.used.map((x) => <tr key={x.name}><td>{x.name}</td><td>{amount(x.used || 0)} {x.unit}</td><td>{amount(x.wasted)}</td></tr>)}</tbody></table>}
        </section>
        <section>
          <h2 className="sub">How people ordered and paid</h2>
          <table><thead><tr><th></th><th>Orders</th><th>Money</th></tr></thead><tbody>
            {r.kinds.map((x) => <tr key={x.kind}><td>{KIND[x.kind]}</td><td>{x.orders}</td><td>{money(x.money)}</td></tr>)}
            {r.channels.map((x) => <tr key={x.channel}><td>{x.channel === "web" ? "From the website" : "At the counter"}</td><td>{x.orders}</td><td>{money(x.money)}</td></tr>)}
            {r.payments.map((x) => <tr key={x.paid_with}><td>{PAID[x.paid_with] || "Not marked paid"}</td><td>{x.orders}</td><td>{money(x.money)}</td></tr>)}
          </tbody></table>
        </section>
        <section>
          <h2 className="sub">Kitchen</h2>
          <p>{r.cook_minutes ? `Food takes ${amount(r.cook_minutes)} minutes from start to ready.` : "No cooking times yet."} {r.discounts > 0 && `Promo codes gave away ${money(r.discounts)}.`}</p>
          {r.cancelled.length > 0 && <><p><b>Cancelled orders</b></p><ul className="plainlist">{r.cancelled.map((x) => <li key={x.reason}>{x.orders} × {x.reason}, {money(x.money)}</li>)}</ul></>}
        </section>
        <section>
          <h2 className="sub">What people said</h2>
          <p>{r.ratings.count ? `${r.ratings.average} out of 5 from ${r.ratings.count} ${r.ratings.count === 1 ? "order" : "orders"}.` : "No ratings yet."}</p>
          <ul className="plainlist">{r.ratings.latest.filter((x) => x.comment || x.stars < 4).map((x, i) => <li key={i}><b>{x.stars}</b> {x.comment || "No words"} <small>{x.name}, {shortDay(x.day)}</small></li>)}</ul>
        </section>
      </div>
      <button className="plain" onClick={() => save(r, range)}>Download these numbers (CSV)</button>
      <button className="plain" onClick={again}>Refresh</button>
    </>
  );
}

function hoursOf(list) {
  if (!list.length) return [];
  const at = Object.fromEntries(list.map((x) => [x.hour, x.orders])), hs = list.map((x) => x.hour), lo = Math.min(8, ...hs), hi = Math.max(19, ...hs);
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ name: clock(lo + i), n: at[lo + i] || 0, text: `${at[lo + i] || 0} orders` }));
}

// Ranked bars. Every bar carries its own label and number, so the chart is also the table.
function Bars({ rows, none }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p>{none}</p>;
  const top = Math.max(...rows.map((r) => r.n));
  return (
    <>
      <ol className="bars">{(all ? rows : rows.slice(0, 8)).map((r) => (
        <li key={r.name}><span>{r.name}</span><b>{r.text}</b><i style={{ width: `${Math.max(1, r.n / top * 100)}%` }} /><small>{r.sub}</small></li>
      ))}</ol>
      {rows.length > 8 && <button className="plain" onClick={() => setAll(!all)}>{all ? "Show the top 8" : `Show all ${rows.length}`}</button>}
    </>
  );
}

// Columns over time. Tap or hover one to read it; the biggest is read out to start with.
function Columns({ rows, head }) {
  const [pick, setPick] = useState(null);
  const top = Math.max(0, ...rows.map((r) => r.n));
  if (!top) return <p>Nothing in these days yet.</p>;
  const at = rows[pick] ? pick : rows.findIndex((r) => r.n === top);
  return (
    <>
      <p className="readout" aria-live="polite"><b>{rows[at].name}</b> {rows[at].text}{pick === null && ", the most"}</p>
      <div className="columns" onMouseLeave={() => setPick(null)}>
        {rows.map((r, i) => <button key={r.name} aria-label={`${r.name}: ${r.text}`} className={i === at ? "on" : ""} onClick={() => setPick(i)} onMouseEnter={() => setPick(i)} onFocus={() => setPick(i)}><i style={{ height: `${r.n / top * 100}%` }} /></button>)}
      </div>
      <p className="ends"><span>{rows[0].name}</span><span>{rows.at(-1).name}</span></p>
      <details><summary>See as a table</summary><table><thead><tr><th>{head[0]}</th><th>{head[1]}</th></tr></thead><tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.text}</td></tr>)}</tbody></table></details>
    </>
  );
}

function save(r, { from, to }) {
  // A leading = + - or @ would run as a formula in Excel, and customers type some of these words.
  const cell = (v) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s).replaceAll('"', '""')}"`; };
  const rows = [
    ["Quick Wackin", from, to], ["Sales", r.sales], ["Orders", r.orders], ["Plates", r.plates], ["Deliveries", r.deliveries.made], [],
    ["Dish", "Section", "Sold", "Money"], ...r.dishes.map((x) => [x.name, x.section, x.qty, x.money]), [],
    ["Day", "Orders", "Sales"], ...r.days.map((x) => [x.day, x.orders, x.money]), [],
    ["Rider", "Deliveries", "Fees"], ...r.deliveries.riders.map((x) => [x.name, x.orders, x.fees]), [],
    ["Area", "Deliveries", "Money"], ...r.deliveries.zones.map((x) => [x.name, x.orders, x.money]), [],
    ["Material", "Used", "Spoiled", "Unit"], ...r.stock.used.map((x) => [x.name, x.used || 0, x.wasted, x.unit]), [],
    ["Cancelled because", "Orders", "Money"], ...r.cancelled.map((x) => [x.reason, x.orders, x.money]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = `quick-wackin-${from}-to-${to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
