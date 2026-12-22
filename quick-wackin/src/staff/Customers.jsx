import { useState } from "react";
import { money } from "../menu.js";
import { Err, Wait, db, run, useLoad } from "./lib.jsx";

export default function Customers() {
  const [find, setFind] = useState("");
  const { data, error } = useLoad(() => run(db.rpc("customers")));
  if (!data) return <Wait error={error} />;
  const q = find.trim().toLowerCase(), list = data.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q));
  return (
    <>
      <p>{data.length ? `${data.length} people have ordered with a phone number. ${data.filter((c) => c.orders > 1).length} came back.` : "People show here after their first order is handed over."}</p>
      <Err>{error}</Err>
      {data.length > 0 && <p className="tools"><input type="search" aria-label="Find a customer" placeholder="Name or phone" value={find} onChange={(e) => setFind(e.target.value)} /></p>}
      <ul className="rows">{list.map((c) => (
        <li key={c.phone} className="past"><span className="dish">{c.name}<small><a href={`tel:${c.phone}`}>{c.phone}</a>, {c.orders} {c.orders === 1 ? "order" : "orders"}, likes {c.favourite}, last {c.last_order.slice(0, 10)}</small></span><span className="price">{money(c.spent)}</span></li>
      ))}</ul>
    </>
  );
}
