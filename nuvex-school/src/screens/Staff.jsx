import { useState } from "react";
import { from, run, useLoad } from "../db.js";
import { Crud, Empty, Form, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { PrintJob } from "../docs.jsx";
import Files from "../files.jsx";
import { useMembers } from "../data.js";
import { ROLES } from "../config.js";
import { LeaveBoard } from "./Leave.jsx";
import { go, longDate, money, today } from "../util.js";

export default function Staff({ tab = "records" }) {
  const { can, cur } = useSchool();
  const members = useMembers();
  const logins = (members.data || []).map((m) => [m.user_id, `${m.name} (${ROLES[m.role]})`]);
  const tabs = [["records", "Staff records"], can("admin", "bursar") && ["payroll", "Payroll"], ["leave", "Leave"]].filter(Boolean);
  return (
    <Page title="Staff" back="more">
      <Tabs tabs={tabs} value={tab} onChange={(t) => go(`staff/${t}`)} />
      {tab === "payroll" && can("admin", "bursar") ? <Payroll /> : tab === "leave" ? <LeaveBoard /> : (
        <>
          <p className="note">Everyone who works at the school, whether or not they sign in to this app. Logins are managed separately under “Logins & roles”.</p>
          <Crud table="staff" noun="staff member" canWrite={can("admin")} addLabel="Add" defaults={{ status: "active" }}
            title={(r) => r.name} sub={(r) => [r.title, r.department, r.phone].filter(Boolean).join(" · ")} right={(r) => (r.status === "left" ? <Pill tone="mute">left</Pill> : r.salary != null ? money(r.salary, cur) : "")}
            fields={[
              { k: "name", label: "Full name", required: true },
              { k: "title", label: "Position", placeholder: "Teacher, Principal, Guard…", half: true }, { k: "department", label: "Department", half: true },
              { k: "employee_no", label: "Employee number", half: true }, { k: "gender", label: "Gender", type: "select", options: [["m", "Male"], ["f", "Female"]], half: true },
              { k: "phone", label: "Phone", type: "tel", half: true }, { k: "email", label: "Email", type: "email", half: true },
              { k: "hired_on", label: "Date hired", type: "date", half: true }, { k: "salary", label: `Monthly salary (${cur})`, type: "money", min: 0, half: true },
              { k: "leave_days", label: "Annual leave (school days a year)", type: "number", min: 0, max: 366, half: true },
              { k: "user_id", label: "Their login", type: "select", options: logins, empty: "No login", half: true, hint: "Ties this record to the person's login, so their own leave requests land here." },
              { k: "status", label: "Status", type: "select", required: true, options: [["active", "Working here"], ["left", "Left"]] },
              { k: "notes", label: "Notes", type: "textarea" },
            ]}
            extra={(r) => <><h2 className="h">Files: contract, CV, diplomas</h2><Files staffId={r.id} /></>} />
        </>
      )}
    </Page>
  );
}

function Payroll() {
  const { school, cur } = useSchool();
  const [month, setMonth] = useState(today().slice(0, 7));
  const first = month + "-01";
  const q = useLoad(`${school.id}:payroll:${month}`, async () => {
    const [staff, slips] = await Promise.all([run(from("staff").select("*").eq("school_id", school.id).order("name")), run(from("payslips").select("*").eq("school_id", school.id).eq("month", first))]);
    return { staff, slips };
  });
  const [edit, setEdit] = useState(null);
  const [job, setJob] = useState(null);
  const [err, setErr] = useState("");
  const staff = q.data?.staff || [], slips = q.data?.slips || [];
  const missing = staff.filter((s) => s.status === "active" && s.salary != null && !slips.some((p) => p.staff_id === s.id));
  const person = (id) => staff.find((s) => s.id === id) || { name: "Former staff" };
  const net = (p) => Number(p.gross) - Number(p.deductions);
  async function prepare() {
    setErr("");
    try { await run(from("payslips").insert(missing.map((s) => ({ school_id: school.id, staff_id: s.id, month: first, gross: s.salary })))); q.reload(); } catch (e) { setErr(e.message); }
  }
  const print = (list) => setJob({ id: Date.now(), pages: list.map((slip) => ({ type: "payslip", d: { slip, staff: person(slip.staff_id) } })) });
  return (
    <>
      <div className="bar wrap"><label className="field"><span className="field-l">Pay month</span><input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        {missing.length ? <button className="btn pri" onClick={prepare}>Prepare payslips for {missing.length} staff</button> : null}</div>
      {err ? <p className="err" role="alert">{err}</p> : null}
      <Status q={q}>
        {slips.length ? (
          <>
            <ul className="stats"><li><div className="stat"><b>{money(slips.reduce((n, p) => n + net(p), 0), cur)}</b><span>Net pay this month</span></div></li><li><div className="stat"><b>{slips.filter((p) => p.paid_on).length} of {slips.length}</b><span>Paid</span></div></li></ul>
            <ul className="list">{slips.map((p) => <Row key={p.id} title={person(p.staff_id).name} sub={`Gross ${money(p.gross, cur)} · deductions ${money(p.deductions, cur)}`} right={<>{money(net(p), cur)} {p.paid_on ? <Pill tone="good">paid</Pill> : <Pill tone="warn">not paid</Pill>}</>} onClick={() => setEdit(p)} />)}</ul>
            <div className="stack"><button className="btn" onClick={() => print(slips)}>Print all {slips.length} payslips</button></div>
          </>
        ) : <Empty>{missing.length ? "No payslips for this month yet. Tap “Prepare payslips” to make them from each person's salary." : "Add staff with a monthly salary under Staff records first."}</Empty>}
      </Status>
      {edit ? (
        <Sheet title={`Payslip: ${person(edit.staff_id).name}`} onClose={() => setEdit(null)}>
          <Form initial={edit} deleteLabel="Delete payslip" fields={[
            { k: "gross", label: `Gross pay (${cur})`, type: "money", required: true, min: 0, half: true }, { k: "deductions", label: `Deductions (${cur})`, type: "money", required: true, min: 0, half: true },
            { k: "note", label: "What the deductions are for", placeholder: "Tax, social security, advance…" }, { k: "paid_on", label: "Date paid", type: "date", hint: "Leave empty until the money has been paid." },
          ]} onSubmit={async (v) => { await run(from("payslips").update(v).eq("id", edit.id)); setEdit(null); q.reload(); }}
            onDelete={async () => { await run(from("payslips").delete().eq("id", edit.id)); setEdit(null); q.reload(); }}>
            <button type="button" className="btn" onClick={() => print([edit])}>Print this payslip</button>
            {edit.paid_on ? <p className="field-h">Paid on {longDate(edit.paid_on)}.</p> : null}
          </Form>
        </Sheet>
      ) : null}
      {job ? <PrintJob key={job.id} school={school} pages={job.pages} /> : null}
    </>
  );
}
