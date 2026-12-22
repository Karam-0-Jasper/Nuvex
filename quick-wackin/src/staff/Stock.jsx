import { useState } from "react";
import { money } from "../menu.js";
import { timeOf } from "../hours.js";
import Sheet from "../Sheet.jsx";
import { Err, Wait, amount, db, run, useDo, useLoad } from "./lib.jsx";

const WHY = { bought: "Bought", cooked: "Used", wasted: "Spoiled", counted: "Counted", order: "Used by an order" };
const low = (g) => Number(g.on_hand) <= Number(g.low_at) && (Number(g.low_at) > 0 || Number(g.on_hand) < 0);

export default function Stock() {
  const [find, setFind] = useState("");
  const [pick, setPick] = useState(null);
  const { data, error, again } = useLoad(() => run(db.from("ingredients").select("*").eq("active", true).order("name")));
  if (!data) return <Wait error={error} />;
  const lows = data.filter(low), worth = data.reduce((n, g) => n + Math.max(0, g.on_hand) * g.unit_cost, 0);
  const list = data.filter((g) => g.name.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => low(b) - low(a));
  return (
    <>
      <p>{lows.length ? <b>Buy soon: {lows.map((g) => g.name).join(", ")}.</b> : "Nothing is marked low."} {worth > 0 && `The stock room is worth about ${money(worth)}.`}</p>
      <Err>{error}</Err>
      <p className="tools"><input type="search" aria-label="Find a material" placeholder="Find a material" value={find} onChange={(e) => setFind(e.target.value)} /><button className="add" onClick={() => setPick({})}>New</button></p>
      <ul className="rows stock">
        {list.map((g) => (
          <li key={g.id}><button onClick={() => setPick(g)}>
            <span className="dish">{g.name}{low(g) && <small className="bad">{Number(g.on_hand) < 0 ? "Count this again" : "Low"}</small>}</span>
            <span className="price">{amount(g.on_hand)} {g.unit}</span>
          </button></li>
        ))}
      </ul>
      {pick && <Material key={pick.id || "new"} g={pick} again={again} close={() => setPick(null)} />}
    </>
  );
}

function Material({ g, again, close }) {
  const [why, setWhy] = useState("bought");
  const { data: moves, again: movesAgain } = useLoad(() => (g.id ? run(db.from("stock_moves").select("*").eq("ingredient_id", g.id).order("id", { ascending: false }).limit(15)) : Promise.resolve([])), [g.id]);
  const { act, busy, error } = useDo(() => Promise.all([again(), movesAgain()]));
  const move = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (await act(() => run(db.rpc("move_stock", { p_ingredient: g.id, p_reason: why, p_amount: Number(f.get("amount")), p_cost: why === "bought" && f.get("cost") ? Number(f.get("cost")) : null })))) close();
  };
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const row = { name: f.get("name").trim(), unit: f.get("unit").trim(), low_at: Number(f.get("low") || 0) };
    if (await act(() => run(g.id ? db.from("ingredients").update(row).eq("id", g.id) : db.from("ingredients").insert(row)))) close();
  };
  return (
    <Sheet label={g.name || "New material"} close={close}>
      <h2 className="brush">{g.name || "New material"}</h2>
      <Err>{error}</Err>
      {g.id && <>
        <p>{amount(g.on_hand)} {g.unit} in the stock room{g.unit_cost > 0 && `, last bought at ${money(g.unit_cost)} a ${g.unit}`}.</p>
        <form onSubmit={move}>
          <fieldset className="kinds gap-s"><legend>What happened?</legend>
            {["bought", "cooked", "wasted", "counted"].map((w) => <label key={w}><input type="radio" name="why" checked={why === w} onChange={() => setWhy(w)} /><span>{WHY[w]}</span></label>)}
          </fieldset>
          <label className="field">{why === "counted" ? `How many ${g.unit} are really there?` : `How many ${g.unit}?`}<input id="amount" name="amount" type="number" inputMode="decimal" min="0" step="any" required /></label>
          {why === "bought" && <label className="field">What you paid in total, US dollars<input id="cost" name="cost" type="number" inputMode="decimal" min="0" step="0.01" /></label>}
          <button className="go" disabled={busy}>Save</button>
        </form>
        {moves?.length > 0 && <><h3 className="sub">Last changes</h3><ul className="rows">{moves.map((m) => <li key={m.id} className="past"><span>{WHY[m.reason]}<small>{m.at.slice(0, 10)}, {timeOf(m.at)}{m.cost ? `, ${money(m.cost)}` : ""}</small></span><span className="price">{m.change > 0 ? "+" : "−"}{amount(Math.abs(m.change))}</span></li>)}</ul></>}
      </>}
      <details open={!g.id}><summary>{g.id ? "Change its name, unit or low level" : "Details"}</summary>
        <form onSubmit={save}>
          <label className="field">Name<input id="m-name" name="name" defaultValue={g.name} required minLength="2" maxLength="60" /></label>
          <label className="field">Counted in<input id="m-unit" name="unit" defaultValue={g.unit} required maxLength="20" placeholder="bag, kg, gallon…" /></label>
          <label className="field">Warn me when it falls to<input id="m-low" name="low" type="number" inputMode="decimal" min="0" step="any" defaultValue={Number(g.low_at) || ""} /></label>
          <button className="add gap-s" disabled={busy}>Save details</button>
          {g.id && <button type="button" className="plain" disabled={busy} onClick={async () => { if (confirm(`Take ${g.name} off the list? Its history is kept.`) && await act(() => run(db.from("ingredients").update({ active: false }).eq("id", g.id)))) close(); }}>Take off the list</button>}
        </form>
      </details>
    </Sheet>
  );
}
