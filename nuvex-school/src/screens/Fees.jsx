import { useMemo, useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Crud, Empty, Form, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, feeSummary, useClasses, useMembers } from "../data.js";
import { StudentPicker } from "../pickers.jsx";
import { PaymentSheet } from "./Students.jsx";
import { PrintJob } from "../docs.jsx";
import { downloadCsv, go, longDate, money } from "../util.js";

export default function Fees({ tab = "balances" }) {
  const { can, year } = useSchool();
  const tabs = [["balances", "Who owes"], ["payments", "Payments"], ["items", "Fee list"]];
  if (!year) return <Page title="Fees"><Empty>Set up a school year first (School settings).</Empty></Page>;
  return (
    <Page title="Fees" sub={`School year ${year.name}`} actions={can("admin", "bursar") ? <a className="btn pri" href="#/fees/pay">Take payment</a> : null}>
      <Tabs tabs={tabs} value={tab === "pay" ? "payments" : tab} onChange={(t) => go(`fees/${t}`)} />
      {tab === "balances" ? <Balances /> : null}
      {tab === "payments" || tab === "pay" ? <Payments taking={tab === "pay"} /> : null}
      {tab === "items" ? <Items /> : null}
    </Page>
  );
}

function Balances() {
  const { school, year, years, cur, w } = useSchool();
  const classes = useClasses();
  const [cls, setCls] = useState("");
  const q = useLoad(`${school.id}:fees:balances:${year.id}`, async () => {
    const [bal, students] = await Promise.all([
      rpc("fee_balances", { p_school: school.id, p_year: year.id }),
      run(from("students").select("id, name, student_no, class_id, status").eq("school_id", school.id).order("name").limit(20000)),
    ]);
    const by = Object.fromEntries(bal.map((b) => [b.student_id, b]));
    return students.map((s) => ({ ...s, billed: Number(by[s.id]?.billed || 0), paid: Number(by[s.id]?.paid || 0) })).filter((s) => s.billed || s.paid);
  });
  const rows = useMemo(() => (q.data || []).filter((s) => !cls || s.class_id === cls).map((s) => ({ ...s, owes: s.billed - s.paid })).sort((a, b) => b.owes - a.owes), [q.data, cls]);
  const total = (k) => rows.reduce((n, r) => n + r[k], 0);
  const owing = rows.filter((r) => r.owes > 0);
  const cname = (id) => classes.data?.find((c) => c.id === id)?.name || "";
  return (
    <>
      <div className="bar"><select aria-label={w.Class} value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All {w.classes}</option>{classOptions(classes.data, years, year).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></div>
      <Status q={q}>
        <ul className="stats">
          <li><div className="stat"><b>{money(total("billed"), cur)}</b><span>Billed</span></div></li>
          <li><div className="stat"><b>{money(total("paid"), cur)}</b><span>Paid</span></div></li>
          <li><div className="stat"><b>{money(owing.reduce((n, r) => n + r.owes, 0), cur)}</b><span>Still owed by {owing.length}</span></div></li>
        </ul>
        {rows.length ? <ul className="list">{rows.slice(0, 400).map((s) => (
          <Row key={s.id} href={`#/student/${s.id}/fees`} title={s.name} sub={`${s.student_no} · ${cname(s.class_id)} · paid ${money(s.paid, cur)} of ${money(s.billed, cur)}`}
            right={s.owes > 0 ? <b className="bad-ink">{money(s.owes, cur)}</b> : <Pill tone="good">paid</Pill>} />
        ))}</ul> : <Empty>Nothing billed yet. Add this year's fees under “Fee list”.</Empty>}
        {rows.length ? <div className="stack"><button className="btn ghost" onClick={() => downloadCsv("fee balances.csv", [["Number", "Name", w.Class, "Billed", "Paid", "Owes"], ...rows.map((s) => [s.student_no, s.name, cname(s.class_id), s.billed, s.paid, s.owes])])}>Download (CSV)</button></div> : null}
      </Status>
    </>
  );
}

function Payments({ taking }) {
  const { school, can, cur, year } = useSchool();
  const classes = useClasses();
  const members = useMembers();
  const q = useLoad(`${school.id}:fees:payments`, async () => {
    const pays = await run(from("payments").select("*").eq("school_id", school.id).order("created_at", { ascending: false }).limit(200));
    const ids = [...new Set(pays.map((p) => p.student_id))];
    const students = ids.length ? await run(from("students").select("*").in("id", ids.slice(0, 200))) : [];
    return pays.map((p) => ({ ...p, student: students.find((s) => s.id === p.student_id) || { name: "Unknown", student_no: "" } }));
  });
  const [payer, setPayer] = useState(null);
  const [open, setOpen] = useState(null);
  const [job, setJob] = useState(null);
  const [err, setErr] = useState("");
  const done = () => { q.reload(); refresh(`${school.id}:fees:balances`, `${school.id}:fees:student`, `${school.id}:stats`); };

  async function printReceipt(p) {
    setErr("");
    try {
      const [items, adjustments, payments] = await Promise.all([
        run(from("fee_items").select("*").eq("school_id", school.id)), run(from("fee_adjustments").select("*").eq("student_id", p.student_id)), run(from("payments").select("*").eq("student_id", p.student_id)),
      ]);
      const sum = feeSummary({ items, adjustments, payments, student: p.student, classes: classes.data || [], yearId: p.year_id });
      setJob({ id: Date.now(), pages: [{ type: "receipt", d: { payment: p, student: p.student, year: year.name, balance: sum.balance, by: members.data?.find((m) => m.user_id === p.recorded_by)?.name } }] });
    } catch (e) { setErr(e.message); }
  }
  return (
    <>
      <Status q={q} empty="No payments recorded yet.">
        <ul className="list">{(q.data || []).map((p) => (
          <Row key={p.id} title={`${money(p.amount, cur)} · ${p.student.name}`} sub={`Receipt ${p.receipt_no} · ${longDate(p.paid_on)} · ${p.method}`} right={p.voided ? <Pill tone="bad">cancelled</Pill> : "›"} onClick={() => { setErr(""); setOpen(p); }} />
        ))}</ul>
      </Status>
      {taking && !payer ? <Sheet title="Take a payment" onClose={() => go("fees/payments")}><StudentPicker label="Who is paying?" onPick={setPayer} /></Sheet> : null}
      {payer ? <PaymentSheet student={payer} onClose={() => { setPayer(null); go("fees/payments"); }} onDone={(row) => { setPayer(null); go("fees/payments"); done(); setOpen({ ...row, student: payer, fresh: true }); }} /> : null}
      {open ? (
        <Sheet title={`Receipt ${open.receipt_no}`} onClose={() => setOpen(null)}>
          {open.fresh ? <p className="ok" role="status">Saved. Print the receipt now, or find it here later.</p> : null}
          <dl className="info"><div><dt>From</dt><dd>{open.student.name} ({open.student.student_no})</dd></div><div><dt>Amount</dt><dd>{money(open.amount, cur)}</dd></div><div><dt>Date</dt><dd>{longDate(open.paid_on)}</dd></div>
            <div><dt>Paid by</dt><dd>{open.method}{open.reference ? ` · ${open.reference}` : ""}</dd></div>{open.note ? <div><dt>Note</dt><dd>{open.note}</dd></div> : null}
            {open.voided ? <div><dt>Cancelled</dt><dd>{open.void_reason}</dd></div> : null}</dl>
          {err ? <p className="err" role="alert">{err}</p> : null}
          <div className="stack"><button className="btn pri" onClick={() => printReceipt(open)}>Print receipt (or save as PDF)</button></div>
          {can("admin") && !open.voided ? (
            <Form submit="Cancel this payment" fields={[{ k: "void_reason", label: "Why is it being cancelled?", required: true, hint: "The payment stays on record, marked as cancelled, and no longer counts." }]}
              onSubmit={async (v) => { await run(from("payments").update({ voided: true, void_reason: v.void_reason }).eq("id", open.id)); setOpen(null); done(); }} />
          ) : null}
        </Sheet>
      ) : null}
      {job ? <PrintJob key={job.id} school={school} pages={job.pages} /> : null}
    </>
  );
}

function Items() {
  const { school, can, year, years, cur, w } = useSchool();
  const classes = useClasses();
  const opts = classOptions((classes.data || []).filter((c) => c.year_id === year.id), years, year);
  const cname = (id) => (id ? classes.data?.find((c) => c.id === id)?.name || "" : `Every ${w.class}`);
  return (
    <>
      <p className="note">List what students are charged for {year.name}. Each student's bill is worked out from this list, minus what they have paid.</p>
      <Crud table="fee_items" cacheKey={`fees:items:${year.id}`} noun="fee" canWrite={can("admin", "bursar")} addLabel="Add a fee"
        filter={(b) => b.eq("year_id", year.id)} defaults={{ year_id: year.id }} emptyText="No fees listed for this year yet."
        title={(r) => r.name} sub={(r) => cname(r.class_id)} right={(r) => money(r.amount, cur)}
        after={() => refresh(`${school.id}:fees:balances`, `${school.id}:fees:student`)}
        fields={[
          { k: "name", label: "What for", required: true, placeholder: "Tuition, Registration, Uniform…" },
          { k: "amount", label: `Amount (${cur})`, type: "money", required: true, min: 0.01, half: true },
          { k: "class_id", label: "Who pays it", type: "select", options: opts, empty: `Every ${w.class}`, half: true },
          { k: "year_id", label: "School year", type: "select", required: true, options: years.map((y) => [y.id, y.name]) },
        ]} />
    </>
  );
}
