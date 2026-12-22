import { useState } from "react";
import { money } from "../menu.js";
import { cookedOn, shopDay } from "../hours.js";
import { Food } from "../food.jsx";
import { Err, Wait, amount, db, run, useDo, useLoad } from "./lib.jsx";

export default function FoodToday({ me }) {
  const boss = me.role !== "kitchen";
  const [all, setAll] = useState(false);
  const { data, error, again } = useLoad(() => run(db.rpc("shop_info")), [], 30000);
  const { data: pots, again: potsAgain } = useLoad(() => run(db.from("pots").select("*").eq("shop_date", new Date().toISOString().slice(0, 10))));
  const { data: stock } = useLoad(() => run(db.from("ingredients").select("*").eq("active", true).order("name")));
  const { data: recipes, again: recipesAgain } = useLoad(() => run(db.from("recipes").select("*")));
  const { act, busy, error: failed } = useDo(() => Promise.all([again(), potsAgain(), recipesAgain()]));
  if (!data || !pots) return <Wait error={error} />;

  const list = data.menu.filter((m) => all || (cookedOn(m, shopDay()) && !["drinks", "addons"].includes(m.section)));
  const change = (id, patch) => act(() => run(db.from("menu_items").update(patch).eq("id", id)));
  const pot = (m) => {
    const now = pots.find((p) => p.item_id === m.id)?.plates;
    const v = prompt(`How many plates of ${m.name} did you cook today in total? Leave empty to stop counting.`, now ?? "");
    if (v === null) return;
    if (v.trim() && !/^\d{1,4}$/.test(v.trim())) return alert("Write a whole number, like 40.");
    act(() => run(db.rpc("set_pot", { p_item: m.id, p_plates: v.trim() ? Number(v) : null })));
  };
  const price = (m) => {
    const v = prompt(`New price for ${m.name}, in US dollars`, m.price);
    if (v === null) return;
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(v.trim())) return alert("Write a price like 9 or 9.50.");
    change(m.id, { price: Number(v) });
  };
  return (
    <>
      <p>Say how many plates are in each pot. The site counts down and shows “Sold out” by itself.</p>
      <p className="tools"><button className="plain" onClick={() => setAll(!all)}>{all ? "Show only today's food" : "Show the whole menu"}</button></p>
      <Err>{error || failed}</Err>
      <ul className="foods">
        {list.map((m) => {
          const cooked = pots.find((p) => p.item_id === m.id)?.plates;
          const uses = (recipes || []).filter((r) => r.item_id === m.id);
          return (
            <li key={m.id} className={m.available ? "" : "off"}>
              <Food id={m.id} size="s" />
              <div>
                <h2 className="dish">{m.name}</h2>
                <p>{!m.available ? "Marked sold out" : cooked == null ? "Not counted today" : <><b>{m.left}</b> left of {cooked}</>}</p>
                <p className="acts">
                  <button disabled={busy} onClick={() => pot(m)}>Plates cooked</button>
                  <button disabled={busy} onClick={() => change(m.id, { available: !m.available })}>{m.available ? "Sold out" : "Bring back"}</button>
                  {boss ? <button disabled={busy} onClick={() => price(m)}>{money(m.price)}</button> : <span>{money(m.price)}</span>}
                </p>
                {stock && <details><summary>What one plate uses{uses.length > 0 && ` (${uses.length})`}</summary><Recipe {...{ m, uses, stock, act, busy }} /></details>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Recipe({ m, uses, stock, act, busy }) {
  const add = (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), form = e.currentTarget;
    act(async () => { await run(db.from("recipes").upsert({ item_id: m.id, ingredient_id: Number(f.get("ing")), qty: Number(f.get("qty")) })); form.reset(); });
  };
  return (
    <>
      <p className="fine">Fill this in and the stock goes down by itself when an order starts cooking.</p>
      <ul>{uses.map((r) => {
        const g = stock.find((s) => s.id === r.ingredient_id);
        return g && <li key={r.ingredient_id}>{amount(r.qty)} {g.unit} {g.name} <button className="link" disabled={busy} onClick={() => act(() => run(db.from("recipes").delete().eq("item_id", m.id).eq("ingredient_id", r.ingredient_id)))}>Remove</button></li>;
      })}</ul>
      <form className="inline" onSubmit={add}>
        <select name="ing" required aria-label="Material"><option value="">Material</option>{stock.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}</select>
        <input name="qty" required type="number" min="0.001" max="1000" step="any" placeholder="How much" aria-label="How much" />
        <button className="add" disabled={busy}>Add</button>
      </form>
    </>
  );
}
