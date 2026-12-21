// Contracts: client deals from "received" to "paid", the money (finance people only), and the work delivered for each.
// The database decides what each person sees: finance people (Jac, Khaos) see every contract and its money;
// a member sees only contracts they lead, and never the money (that lives in a separate table they can't read).
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { WORK_TYPES, typeOf } from "./config.js";
import { dayLabel, daysFromToday, dueLabel, isoDate } from "./util.js";
import Reports from "./Reports.jsx";
import { Avatar } from "./Team.jsx";

export const STAGES = [
  { id: "received", label: "Received" },
  { id: "in_progress", label: "In progress" },
  { id: "delivered", label: "Delivered" },
  { id: "paid", label: "Paid" },
];
const stageLabel = (id) => (id === "cancelled" ? "Cancelled" : STAGES.find((s) => s.id === id)?.label || id);
const OPEN = ["received", "in_progress", "delivered"];

export function money(n, currency) {
  const v = Number(n || 0);
  const s = v.toLocaleString(undefined, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return currency === "LRD" ? `L$${s}` : `$${s}`;
}
const moneyOf = (c) => (Array.isArray(c.contract_money) ? c.contract_money[0] : c.contract_money) || null;

/** Contracts this person can link work to (used by the Report form): anything not yet paid or cancelled,
 *  so revisions after delivery can still be attached. */
export async function loadLinkableContracts() {
  const { data } = await supabase.from("contracts").select("id, client, title, stage").in("stage", OPEN).order("due_date", { nullsFirst: false });
  return data || [];
}

function ContractForm({ initial, members, finance, onSaved, onCancel }) {
  const m0 = initial ? moneyOf(initial) : null;
  const [f, setF] = useState({
    client: initial?.client || "", title: initial?.title || "", work_type: initial?.work_type || "video",
    received_on: initial?.received_on || isoDate(), due_date: initial?.due_date || "", lead_id: initial?.lead_id || "",
    notes: initial?.notes || "", amount: m0 ? String(m0.amount) : "", currency: m0?.currency || "USD",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    const amount = f.amount === "" ? 0 : Number(f.amount);
    if (!Number.isFinite(amount) || amount < 0) return setErr("The price must be a number, 0 or more.");
    if (f.due_date && f.due_date < f.received_on) return setErr("The due date can't be before the date it was received.");
    setBusy(true);
    setErr("");
    const row = { client: f.client.trim(), title: f.title.trim(), work_type: f.work_type, received_on: f.received_on,
      due_date: f.due_date || null, lead_id: f.lead_id || null, notes: f.notes.trim() };
    const q = initial ? supabase.from("contracts").update(row).eq("id", initial.id).select("id").single()
      : supabase.from("contracts").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) { setBusy(false); return setErr(error.message); }
    if (finance) {
      const m = { amount, currency: f.currency };
      const { error: me } = m0
        ? await supabase.from("contract_money").update(m).eq("contract_id", data.id)
        : await supabase.from("contract_money").insert({ contract_id: data.id, ...m });
      if (me) { setBusy(false); return setErr(`Saved, but the price wasn't: ${me.message}`); }
    }
    setBusy(false);
    onSaved(data.id);
  }

  return (
    <form className="stack" onSubmit={save}>
      <button type="button" className="link small back" onClick={onCancel}>‹ Back</button>
      <h2>{initial ? "Edit contract" : "New contract"}</h2>
      <div className="grid2">
        <label>Client<input required maxLength={120} value={f.client} onChange={set("client")} placeholder="e.g. Lonestar Cell" /></label>
        <label>Type of work
          <select value={f.work_type} onChange={set("work_type")}>{WORK_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        </label>
      </div>
      <label>What's the job?<input required maxLength={140} value={f.title} onChange={set("title")} placeholder="e.g. Christmas TV ad, 30 seconds" /></label>
      <div className="grid2">
        <label>Received on<input type="date" required max={isoDate()} value={f.received_on} onChange={set("received_on")} /></label>
        <label>Due date <span className="muted">(optional)</span><input type="date" value={f.due_date} onChange={set("due_date")} /></label>
      </div>
      <label>Who leads it?
        <select value={f.lead_id} onChange={set("lead_id")}>
          <option value="">Not assigned yet</option>
          {members.filter((m) => m.active && m.user_id).map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
        </select>
      </label>
      {finance && (
        <div className="grid2 money-row">
          <label>Price<input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} placeholder="0" /></label>
          <label>Currency
            <select value={f.currency} onChange={set("currency")}><option value="USD">US dollars ($)</option><option value="LRD">Liberian dollars (L$)</option></select>
          </label>
        </div>
      )}
      <label><span>Notes <span className="muted">(optional)</span></span><textarea rows={3} maxLength={2000} value={f.notes} onChange={set("notes")} placeholder="Deliverables, contact person, anything agreed" /></label>
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary big" disabled={busy}>{busy ? "Saving…" : initial ? "Save changes" : "Add contract"}</button>
    </form>
  );
}

function ContractDetail({ c, me, byId, finance, isBoss, refreshKey, onEdit, onBack, onChanged }) {
  const [work, setWork] = useState(null);
  const [pay, setPay] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const m = moneyOf(c);
  const lead = byId[c.lead_id];
  const idx = STAGES.findIndex((s) => s.id === c.stage);
  const next = c.stage !== "cancelled" && idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;

  useEffect(() => {
    supabase.from("submissions").select("*, submission_files(*)").eq("contract_id", c.id)
      .order("work_date", { ascending: false }).then(({ data }) => setWork(data || []));
  }, [c.id, refreshKey]);

  async function run(fn) {
    setBusy(true); setErr("");
    const { error } = await fn();
    setBusy(false);
    if (error) setErr(error.message); else onChanged();
  }
  const setStage = (stage) => run(() => supabase.from("contracts").update({ stage }).eq("id", c.id));
  async function recordPayment(e) {
    e.preventDefault();
    const add = Number(pay);
    if (!(add > 0)) return setErr("Type the amount received.");
    const paid = Number(m?.paid || 0) + add;
    if (m && paid > Number(m.amount) && !confirm(`That makes ${money(paid, m.currency)} paid, more than the ${money(m.amount, m.currency)} price. Save anyway?`)) return;
    await run(() => (m ? supabase.from("contract_money").update({ paid }).eq("contract_id", c.id)
      : supabase.from("contract_money").insert({ contract_id: c.id, amount: 0, paid })));
    setPay("");
  }
  async function remove() {
    if (!confirm(`Delete the contract "${c.title}" for ${c.client}? Work linked to it stays, but loses the link.`)) return;
    setBusy(true);
    const { error } = await supabase.from("contracts").delete().eq("id", c.id);
    setBusy(false);
    if (error) setErr(error.message); else onBack(true);
  }

  return (
    <section className="stack">
      <button className="link small back" onClick={() => onBack(false)}>‹ All contracts</button>
      <header className="stack tight">
        <span className="chip">{typeOf(c.work_type).icon} {typeOf(c.work_type).label}</span>
        <h2>{c.title}</h2>
        <p className="muted" style={{ margin: 0 }}>{c.client} · received {dayLabel(c.received_on)}</p>
      </header>

      <ol className="stepper" aria-label="Contract stage">
        {STAGES.map((s, i) => (
          <li key={s.id} className={c.stage === "cancelled" ? "" : i < idx ? "done" : i === idx ? "now" : ""}>{s.label}</li>
        ))}
      </ol>
      {c.stage === "cancelled" && <p className="error">This contract was cancelled.</p>}

      <div className="card stack tight">
        <div className="row between"><span className="muted small">Lead</span>
          {lead ? <span className="row gap"><Avatar name={lead.full_name} size={28} /><strong>{lead.full_name}</strong></span> : <span className="muted">Not assigned</span>}
        </div>
        {c.due_date && (
          <div className="row between"><span className="muted small">Due</span>
            <span className={OPEN.includes(c.stage) && daysFromToday(c.due_date) < 0 ? "due late" : ""}>{dayLabel(c.due_date)}{OPEN.includes(c.stage) ? ` · ${dueLabel(c.due_date)}` : ""}</span>
          </div>
        )}
        {c.notes && <p className="note small">{c.notes}</p>}
      </div>

      {finance && (
        <div className="card stack tight money-card">
          <div className="row between"><span className="muted small">Price</span><strong>{m ? money(m.amount, m.currency) : "Not set"}</strong></div>
          <div className="row between"><span className="muted small">Paid so far</span><strong className="ok">{money(m?.paid, m?.currency)}</strong></div>
          {m && Number(m.amount) > 0 && (
            <>
              <div className="bar"><i style={{ width: `${Math.min(100, (Number(m.paid) / Number(m.amount)) * 100)}%`, background: "var(--ok)" }} /></div>
              <div className="row between"><span className="muted small">Still owed</span><strong className={Number(m.amount) - Number(m.paid) > 0 ? "warn" : "ok"}>{money(Math.max(0, Number(m.amount) - Number(m.paid)), m.currency)}</strong></div>
            </>
          )}
          {c.stage !== "cancelled" && (
            <form className="row gap" onSubmit={recordPayment}>
              <input inputMode="decimal" aria-label="Payment received" placeholder={`Payment received (${m?.currency === "LRD" ? "L$" : "$"})`}
                value={pay} onChange={(e) => setPay(e.target.value.replace(/[^\d.]/g, ""))} />
              <button className="btn small" disabled={busy}>Record</button>
            </form>
          )}
        </div>
      )}

      {finance && (
        <div className="row gap wrap">
          {next && <button className="btn primary" disabled={busy} onClick={() => setStage(next.id)}>Move to “{next.label}”</button>}
          {idx > 0 && c.stage !== "cancelled" && <button className="btn ghost small" disabled={busy} onClick={() => setStage(STAGES[idx - 1].id)}>Back a stage</button>}
          <button className="btn ghost small" disabled={busy} onClick={onEdit}>Edit</button>
          {c.stage !== "cancelled" && c.stage !== "paid" && <button className="btn ghost small" disabled={busy} onClick={() => confirm("Mark this contract as cancelled?") && setStage("cancelled")}>Cancel contract</button>}
          {c.stage === "cancelled" && <button className="btn ghost small" disabled={busy} onClick={() => setStage("received")}>Reopen</button>}
          {isBoss && <button className="link danger small" disabled={busy} onClick={remove}>Delete</button>}
        </div>
      )}
      {err && <p className="error" role="alert">{err}</p>}

      <h3>Work delivered for this contract</h3>
      {!work && <p className="muted">Loading…</p>}
      {work && <Reports reports={work} me={me} membersById={byId} onChanged={onChanged}
        empty={finance ? "Nothing linked yet. When the team reports work, they pick this contract." : "Nothing yet. Pick this contract when you report work for it."} />}
    </section>
  );
}

export default function Contracts({ me, members, finance, isBoss, refreshKey }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("open");
  const [view, setView] = useState({ name: "list" }); // list | new | detail {id} | edit {id}
  const [tick, setTick] = useState(0);
  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m])), [members]);

  const load = useCallback(() => {
    supabase.from("contracts").select(finance ? "*, contract_money(*)" : "*")
      .order("received_on", { ascending: false }).order("created_at", { ascending: false }).limit(500)
      .then(({ data, error: err }) => { if (err) setError(err.message); else { setError(""); setList(data); } });
  }, [finance]);
  useEffect(load, [load, refreshKey, tick]);
  const changed = () => setTick((t) => t + 1);

  const totals = useMemo(() => {
    if (!finance || !list) return null;
    const monthStart = isoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const t = {};
    for (const c of list) {
      const m = moneyOf(c);
      if (!m || c.stage === "cancelled") continue;
      const x = (t[m.currency] ||= { month: 0, paid: 0, owed: 0 });
      if (c.received_on >= monthStart) x.month += Number(m.amount);
      x.paid += Number(m.paid);
      x.owed += Math.max(0, Number(m.amount) - Number(m.paid));
    }
    return t;
  }, [list, finance]);

  if (view.name === "new" || view.name === "edit") {
    const initial = view.name === "edit" ? list?.find((c) => c.id === view.id) : null;
    return <ContractForm initial={initial} members={members} finance={finance}
      onCancel={() => setView(initial ? { name: "detail", id: initial.id } : { name: "list" })}
      onSaved={(id) => { changed(); setView({ name: "detail", id }); }} />;
  }
  if (view.name === "detail") {
    const c = list?.find((x) => x.id === view.id);
    if (c) return <ContractDetail c={c} me={me} byId={byId} finance={finance} isBoss={isBoss} refreshKey={tick + refreshKey}
      onEdit={() => setView({ name: "edit", id: c.id })} onChanged={changed}
      onBack={(deleted) => { if (deleted) changed(); setView({ name: "list" }); }} />;
  }

  const counts = (list || []).reduce((a, c) => ({ ...a, [c.stage]: (a[c.stage] || 0) + 1 }), {});
  const shown = (list || []).filter((c) => (filter === "open" ? OPEN.includes(c.stage) : filter === "all" ? true : c.stage === filter));
  const chips = [
    { id: "open", label: "Active", n: OPEN.reduce((s, k) => s + (counts[k] || 0), 0) },
    ...STAGES.map((s) => ({ id: s.id, label: s.label, n: counts[s.id] || 0 })),
    { id: "cancelled", label: "Cancelled", n: counts.cancelled || 0 },
    { id: "all", label: "All", n: (list || []).length },
  ];

  return (
    <section className="stack">
      <div className="row between">
        <h2>{finance ? "Contracts" : "Your contracts"}</h2>
        {finance && <button className="btn primary small" onClick={() => setView({ name: "new" })}>＋ New contract</button>}
      </div>
      {!finance && <p className="muted small">Contracts Jac has given you to lead. Prices are only visible to finance.</p>}

      {totals && Object.keys(totals).length > 0 && (
        <div className="money-summary">
          {Object.entries(totals).map(([cur, x]) => (
            <div key={cur} className="stats">
              <div><b>{money(x.month, cur)}</b><span>new this month</span></div>
              <div><b className="ok">{money(x.paid, cur)}</b><span>paid</span></div>
              <div className={x.owed ? "owed" : ""}><b>{money(x.owed, cur)}</b><span>still owed</span></div>
            </div>
          ))}
        </div>
      )}

      <div className="chips scroll-x" role="tablist" aria-label="Filter by stage">
        {chips.filter((c) => c.n || ["open", "all"].includes(c.id)).map((c) => (
          <button key={c.id} role="tab" aria-selected={filter === c.id} className={`chip button ${filter === c.id ? "on" : ""}`} onClick={() => setFilter(c.id)}>
            {c.label} <span className="muted">{c.n}</span>
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!list && !error && <p className="muted">Loading…</p>}
      {list && !shown.length && (
        <p className="muted empty">{list.length ? "Nothing in this stage." : finance ? "No contracts yet. Tap “New contract” when a job comes in." : "No contracts assigned to you yet."}</p>
      )}
      <ul className="contract-list">
        {shown.map((c) => {
          const m = moneyOf(c); const lead = byId[c.lead_id];
          const late = OPEN.includes(c.stage) && c.due_date && daysFromToday(c.due_date) < 0;
          return (
            <li key={c.id}>
              <button className={`contract ${late ? "late" : ""}`} onClick={() => setView({ name: "detail", id: c.id })}>
                <span className="row between">
                  <span className={`stage stage-${c.stage}`}>{stageLabel(c.stage)}</span>
                  {c.due_date && OPEN.includes(c.stage) && <span className={`due ${late ? "late" : ""}`}>{dueLabel(c.due_date)}</span>}
                </span>
                <strong className="block">{c.title}</strong>
                <span className="muted small block">{typeOf(c.work_type).icon} {c.client}</span>
                <span className="row between contract-foot">
                  <span className="row gap small">{lead ? <><Avatar name={lead.full_name} size={24} />{lead.full_name.replace(/\s*\(.*\)/, "")}</> : <span className="muted">No lead yet</span>}</span>
                  {finance && m && <span className="small"><strong>{money(m.amount, m.currency)}</strong>{Number(m.paid) > 0 && <span className="muted"> · {money(m.paid, m.currency)} paid</span>}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
