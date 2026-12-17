// Staff leave: anyone with a login asks for leave for themself ("My leave"); the admin approves or declines,
// and can record leave for someone who has no login (a guard, a cook). Admin, registrar and bursar see who is away.
// The database counts the school days (Monday to Friday), records who asked and who decided, and refuses two
// requests for the same person on the same day.
import { useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Form, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { downloadCsv, longDate, shortDate, today } from "../util.js";

export const KINDS = {
  annual: "Annual leave", sick: "Sick leave", maternity: "Maternity leave", paternity: "Paternity leave",
  compassionate: "Compassionate (funeral, family)", study: "Study leave", unpaid: "Unpaid leave", other: "Other",
};
const STATUS = { pending: ["Waiting", "warn"], approved: ["Approved", "good"], declined: ["Declined", "bad"], cancelled: ["Cancelled", "mute"] };
const kindName = (k) => (KINDS[k] || k).replace(/ \(.*\)$/, "");
const range = (l) => (l.starts === l.ends ? longDate(l.starts) : `${shortDate(l.starts)} – ${longDate(l.ends)}`);
const daysText = (n) => `${n} school day${n === 1 ? "" : "s"}`;
const badge = (s) => <Pill tone={STATUS[s][1]}>{STATUS[s][0]}</Pill>;
const askFields = [
  { k: "kind", label: "Type of leave", type: "select", required: true, options: Object.entries(KINDS) },
  { k: "starts", label: "First day", type: "date", required: true, half: true },
  { k: "ends", label: "Last day", type: "date", required: true, half: true, hint: "Weekends are not counted." },
  { k: "reason", label: "Reason", type: "textarea", placeholder: "Optional" },
  { k: "cover", label: "Who takes your classes or work", placeholder: "Optional" },
];
const checkDates = (v) => { if (v.ends < v.starts) throw new Error("The last day can't be before the first day."); };

/** Annual leave used in a calendar year (approved only), counted by the year the leave starts. */
const usedIn = (rows, year, kind = "annual") => rows.filter((l) => l.status === "approved" && l.kind === kind && l.starts.startsWith(year)).reduce((n, l) => n + l.days, 0);

// ───────────── My leave (everyone) ─────────────

export function MyLeave() {
  const { school, myName } = useSchool();
  const q = useLoad(`${school.id}:myleave`, () => rpc("my_leave", { p_school: school.id }));
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState("");
  const rows = q.data?.rows || [];
  const allowance = q.data?.staff?.leave_days;
  const year = today().slice(0, 4);
  const used = usedIn(rows, year);
  const canCancel = (l) => l.status === "pending" || (l.status === "approved" && l.starts > today());
  async function cancel(l) {
    setErr("");
    try { await rpc("cancel_leave", { p_id: l.id }); setOpen(null); q.reload(); refresh(`${school.id}:leave`); } catch (e) { setErr(e.message); }
  }
  return (
    <Page title="My leave" back="more" sub={myName} actions={<button className="btn pri" onClick={() => setAsking(true)}>Ask for leave</button>}>
      <Status q={q}>
        <ul className="stats">
          <li><div className="stat"><b>{allowance != null ? `${Math.max(0, allowance - used)} of ${allowance}` : used}</b><span>{allowance != null ? `Annual leave days left in ${year}` : `Annual leave days taken in ${year}`}</span></div></li>
          <li><div className="stat"><b>{rows.filter((l) => l.status === "pending").length}</b><span>Waiting for an answer</span></div></li>
        </ul>
        {rows.length ? (
          <ul className="list">{rows.map((l) => <Row key={l.id} title={kindName(l.kind)} sub={`${range(l)} · ${daysText(l.days)}`} right={badge(l.status)} onClick={() => { setErr(""); setOpen(l); }} />)}</ul>
        ) : <Empty>No leave yet. Tap “Ask for leave” and the administrator will see it.</Empty>}
      </Status>
      {asking ? (
        <Sheet title="Ask for leave" onClose={() => setAsking(false)}>
          <Form submit="Send request" initial={{ kind: "annual" }} fields={askFields} onSubmit={async (v) => {
            checkDates(v);
            await rpc("request_leave", { p_school: school.id, p: v });
            setAsking(false); q.reload(); refresh(`${school.id}:leave`); refresh(`${school.id}:stats`);
          }} />
        </Sheet>
      ) : null}
      {open ? (
        <Sheet title={kindName(open.kind)} onClose={() => setOpen(null)}>
          <Details l={open} />
          {err ? <p className="err" role="alert">{err}</p> : null}
          {canCancel(open) ? <div className="stack"><button className="btn bad-ink" onClick={() => cancel(open)}>{open.status === "pending" ? "Take back this request" : "Cancel this leave"}</button></div> : null}
        </Sheet>
      ) : null}
    </Page>
  );
}

function Details({ l, name }) {
  return (
    <dl className="info">
      {name ? <div><dt>Who</dt><dd>{name}</dd></div> : null}
      <div><dt>Type</dt><dd>{KINDS[l.kind] || l.kind}</dd></div>
      <div><dt>Dates</dt><dd>{range(l)} ({daysText(l.days)})</dd></div>
      {l.reason ? <div><dt>Reason</dt><dd>{l.reason}</dd></div> : null}
      {l.cover ? <div><dt>Covering</dt><dd>{l.cover}</dd></div> : null}
      <div><dt>Status</dt><dd>{STATUS[l.status][0]}{l.decided_at ? ` on ${longDate(l.decided_at)}` : ""}</dd></div>
      {l.note ? <div><dt>Note from the office</dt><dd>{l.note}</dd></div> : null}
    </dl>
  );
}

// ───────────── Leave board (admin, registrar, bursar) ─────────────

export function LeaveBoard() {
  const { school, can } = useSchool();
  const isAdmin = can("admin");
  const [view, setView] = useState("now");
  const [year, setYear] = useState(today().slice(0, 4));
  const q = useLoad(`${school.id}:leave:${year}`, async () => {
    const [staff, inYear, waiting] = await Promise.all([
      run(from("staff").select("id, name, title, status, leave_days").eq("school_id", school.id).order("name").limit(2000)),
      run(from("staff_leave").select("*").eq("school_id", school.id).lte("starts", `${year}-12-31`).gte("ends", `${year}-01-01`).order("starts").limit(3000)),
      run(from("staff_leave").select("*").eq("school_id", school.id).eq("status", "pending").order("starts").limit(500)),
    ]);
    return { staff, rows: inYear, waiting };
  });
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const staff = q.data?.staff || [];
  const who = (id) => staff.find((s) => s.id === id)?.name || "Former staff";
  const reload = () => { q.reload(); refresh(`${school.id}:stats`); refresh(`${school.id}:myleave`); };
  const t = today();
  const rows = q.data?.rows || [];
  const awayNow = rows.filter((l) => l.status === "approved" && l.starts <= t && l.ends >= t);
  const coming = rows.filter((l) => l.status === "approved" && l.starts > t);
  const waiting = q.data?.waiting || [];
  const list = (ls, empty) => (ls.length
    ? <ul className="list">{ls.map((l) => <Row key={l.id} title={who(l.staff_id)} sub={`${kindName(l.kind)} · ${range(l)} · ${daysText(l.days)}`} right={badge(l.status)} onClick={() => setOpen(l)} />)}</ul>
    : <Empty>{empty}</Empty>);

  return (
    <>
      <div className="bar wrap">
        <Tabs tabs={[["now", `Waiting${waiting.length ? ` (${waiting.length})` : ""}`], ["away", "Away"], ["year", "Year totals"]]} value={view} onChange={setView} />
        {isAdmin ? <button className="btn pri" onClick={() => setAdding(true)}>Record leave</button> : null}
      </div>
      <Status q={q}>
        {view === "now" ? list(waiting, isAdmin ? "No requests waiting. Staff ask under More → My leave." : "No requests waiting.")
          : view === "away" ? (
            <>
              <h2 className="h">Away today</h2>{list(awayNow, "Nobody is on leave today.")}
              <h2 className="h">Coming up</h2>{list(coming, "No approved leave coming up this year.")}
            </>
          ) : <YearTotals year={year} setYear={setYear} staff={staff} rows={rows} />}
      </Status>
      {adding ? (
        <Sheet title="Record leave" onClose={() => setAdding(false)}>
          <p className="note">For someone without a login, or leave agreed in person. It is approved straight away unless you choose “Waiting”.</p>
          <Form submit="Save" initial={{ kind: "annual", status: "approved" }} fields={[
            { k: "staff_id", label: "Staff member", type: "select", required: true, options: staff.filter((s) => s.status === "active").map((s) => [s.id, s.name]) },
            ...askFields.map((f) => (f.k === "cover" ? { ...f, label: "Who covers their work" } : f)),
            { k: "status", label: "Status", type: "select", required: true, options: [["approved", "Approved"], ["pending", "Waiting"]] },
          ]} onSubmit={async (v) => { checkDates(v); await run(from("staff_leave").insert({ ...v, school_id: school.id })); setAdding(false); reload(); }} />
        </Sheet>
      ) : null}
      {open ? <Decide l={open} name={who(open.staff_id)} isAdmin={isAdmin} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} /> : null}
    </>
  );
}

function Decide({ l, name, isAdmin, onClose, onDone }) {
  const [note, setNote] = useState(l.note || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function set(status) {
    setBusy(true); setErr("");
    try { await run(from("staff_leave").update({ status, note: note.trim() || null }).eq("id", l.id)); onDone(); } catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <Sheet title={`${kindName(l.kind)}: ${name}`} onClose={onClose}>
      <Details l={l} name={name} />
      {isAdmin && l.status !== "cancelled" ? (
        <div className="form">
          <label className="field"><span className="field-l">Note to {name.split(" ")[0]}</span>
            <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. why it was declined" /></label>
          {err ? <p className="err" role="alert">{err}</p> : null}
          <div className="form-foot">
            {l.status !== "approved" ? <button className="btn pri" disabled={busy} onClick={() => set("approved")}>Approve</button> : null}
            {l.status === "pending" ? <button className="btn bad" disabled={busy} onClick={() => set("declined")}>Decline</button> : null}
            {l.status === "approved" ? <button className="btn bad-ink" disabled={busy} onClick={() => set("cancelled")}>Cancel this leave</button> : null}
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

function YearTotals({ year, setYear, staff, rows }) {
  const now = Number(today().slice(0, 4));
  const kinds = Object.keys(KINDS);
  const approved = rows.filter((l) => l.status === "approved");
  const people = staff.filter((s) => s.status === "active" || approved.some((l) => l.staff_id === s.id)).map((s) => {
    const mine = approved.filter((l) => l.staff_id === s.id);
    const by = Object.fromEntries(kinds.map((k) => [k, usedIn(mine, year, k)]));
    return { ...s, by, total: kinds.reduce((n, k) => n + by[k], 0) };
  });
  const csv = () => downloadCsv(`leave-${year}.csv`, [["Name", "Position", "Annual allowance", ...kinds.map(kindName), "Total"],
    ...people.map((p) => [p.name, p.title || "", p.leave_days ?? "", ...kinds.map((k) => p.by[k]), p.total])]);
  return (
    <>
      <div className="bar wrap">
        <label className="field"><span className="field-l">Year</span>
          <select value={year} onChange={(e) => setYear(e.target.value)}>{[now + 1, now, now - 1, now - 2, now - 3].map((y) => <option key={y}>{y}</option>)}</select></label>
        {people.length ? <button className="btn" onClick={csv}>Download (CSV)</button> : null}
      </div>
      <p className="note">Approved school days, counted in the year the leave starts.</p>
      {people.length ? (
        <ul className="list">{people.map((p) => (
          <Row key={p.id} title={p.name}
            sub={kinds.filter((k) => p.by[k]).map((k) => `${kindName(k)} ${p.by[k]}`).join(" · ") || "No leave taken"}
            right={p.leave_days != null ? <>{p.by.annual} of {p.leave_days} annual{p.by.annual > p.leave_days ? <Pill tone="bad">over</Pill> : null}</> : p.total ? daysText(p.total) : ""} />
        ))}</ul>
      ) : <Empty>Add staff under Staff records first.</Empty>}
    </>
  );
}
