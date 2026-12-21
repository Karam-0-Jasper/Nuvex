// Boss only: who is on the team, and who may review whose work.
// The database refuses these changes from anyone who isn't the boss, so hiding this screen isn't the only lock.
import { useState } from "react";
import { supabase } from "./supabase.js";
import { ROSTER } from "./config.js";

export default function Admin({ me, members, grants, reload }) {
  const [form, setForm] = useState({ email: "", full_name: "", title: "", is_boss: false, finance: false });
  const [reviewer, setReviewer] = useState("");
  const [target, setTarget] = useState("all");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const signedUp = members.filter((m) => m.user_id && m.active);
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const missing = ROSTER.filter((r) => !members.some((m) => m.full_name.toLowerCase() === r.full_name.toLowerCase()));

  async function act(fn, okText) {
    setBusy(true);
    setMsg(null);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      const text = /duplicate|unique/i.test(error.message) ? "That already exists." : error.message;
      setMsg({ kind: "error", text });
      return false;
    }
    setMsg({ kind: "ok", text: okText });
    reload();
    return true;
  }

  function addMember(e) {
    e.preventDefault();
    const row = { ...form, email: form.email.trim().toLowerCase(), full_name: form.full_name.trim(), title: form.title.trim() };
    act(() => supabase.from("members").insert(row), `${row.full_name} added. They can now create an account with ${row.email}.`)
      .then((ok) => ok && setForm({ email: "", full_name: "", title: "", is_boss: false, finance: false }));
  }

  function grant(e) {
    e.preventDefault();
    if (!reviewer) return;
    act(() => supabase.from("review_grants").insert({ reviewer_id: reviewer, owner_id: target === "all" ? null : target }), "Review access given.");
  }

  return (
    <section className="stack">
      <h2>Team list</h2>
      <p className="muted small">Only emails on this list can create an account. Removing someone locks them out at once; their past work stays in the archive.</p>

      <form className="card stack" onSubmit={addMember}>
        <strong>Add a team member</strong>
        {missing.length > 0 && (
          <div className="suggest">
            <span className="muted small">Not added yet. Tap a name, then type their email:</span>
            <div className="chips">
              {missing.map((r) => (
                <button type="button" key={r.full_name} className="chip button" onClick={() => setForm({ ...form, full_name: r.full_name, title: r.title, is_boss: Boolean(r.is_boss), finance: Boolean(r.finance) })}>
                  {r.full_name}
                </button>
              ))}
            </div>
          </div>
        )}
        <label>Full name<input required maxLength={80} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
        <label>Role<input maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={form.is_boss} onChange={(e) => setForm({ ...form, is_boss: e.target.checked })} /> Boss access (sees everything, manages the team)</label>
        <label className="check"><input type="checkbox" checked={form.finance} onChange={(e) => setForm({ ...form, finance: e.target.checked })} /> Finance access (contracts, prices and payments)</label>
        <button className="btn primary" disabled={busy}>Add to team</button>
      </form>

      {msg && <p className={msg.kind} role="status">{msg.text}</p>}

      <ul className="card list">
        {members.map((m) => (
          <li key={m.email} className={`row between ${m.active ? "" : "faded"}`}>
            <span className="grow">
              <strong>{m.full_name}</strong>{m.is_boss && <span className="chip tiny">Boss</span>}{m.finance && !m.is_boss && <span className="chip tiny">Finance</span>}
              <span className="muted small block">{m.title}</span>
              <span className="muted small block">{m.email} · {!m.active ? "removed" : m.user_id ? "signed up" : "not signed up yet"}</span>
            </span>
            {m.user_id !== me && (
              <span className="stack tight">
              {m.active && !m.is_boss && (
                <button className="btn small ghost" disabled={busy}
                  onClick={() => act(() => supabase.from("members").update({ finance: !m.finance }).eq("email", m.email),
                    m.finance ? `${m.full_name} no longer sees contract money.` : `${m.full_name} can now manage contracts and see prices.`)}>
                  {m.finance ? "Remove finance" : "Give finance"}
                </button>
              )}
              <button className={`btn small ${m.active ? "ghost" : ""}`} disabled={busy}
                onClick={() => {
                  if (m.active && !confirm(`Remove ${m.full_name}? They lose access immediately.`)) return;
                  act(() => supabase.from("members").update({ active: !m.active }).eq("email", m.email), m.active ? `${m.full_name} removed.` : `${m.full_name} restored.`);
                }}>
                {m.active ? "Remove" : "Restore"}
              </button>
              </span>
            )}
          </li>
        ))}
      </ul>

      <h2>Review access</h2>
      <p className="muted small">By default each person sees only their own work. Give someone access to review one person, or everyone. Whoever can review everyone can also make the monthly report.</p>
      <form className="card stack" onSubmit={grant}>
        <label>Who can review
          <select required value={reviewer} onChange={(e) => setReviewer(e.target.value)}>
            <option value="">Choose a person…</option>
            {signedUp.filter((m) => !m.is_boss).map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
          </select>
        </label>
        <label>Whose work
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="all">Everyone on the team (can also make monthly reports)</option>
            {signedUp.filter((m) => m.user_id !== reviewer).map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
          </select>
        </label>
        <button className="btn primary" disabled={busy || !reviewer}>Give access</button>
        {signedUp.length < 2 && <p className="muted small">People appear here once they've created their account.</p>}
      </form>
      {grants.length > 0 && (
        <ul className="card list">
          {grants.map((g) => (
            <li key={g.id} className="row between">
              <span><strong>{byId[g.reviewer_id]?.full_name || "Someone"}</strong> can review <strong>{g.owner_id ? byId[g.owner_id]?.full_name || "someone" : "everyone"}</strong></span>
              <button className="btn small ghost" disabled={busy} onClick={() => act(() => supabase.from("review_grants").delete().eq("id", g.id), "Access removed.")}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
