import { useState } from "react";
import { from, refresh, rpc, run, useLoad } from "../db.js";
import { Empty, Field, Page, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, useClasses } from "../data.js";
import { appUrl, GENDER, go, longDate } from "../util.js";

export default function Admissions() {
  const { school, years, year, w } = useSchool();
  const classes = useClasses();
  const [tab, setTab] = useState("pending");
  const q = useLoad(`${school.id}:applications`, () => run(from("applications").select("*").eq("school_id", school.id).order("created_at", { ascending: false }).limit(1000)));
  const [open, setOpen] = useState(null);
  const [cls, setCls] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const rows = (q.data || []).filter((a) => a.status === tab);
  const n = (s) => (q.data || []).filter((a) => a.status === s).length;
  const link = appUrl(`apply/${school.code}`);
  const share = `Apply to ${school.name} online: ${link}`;
  const after = () => { setOpen(null); q.reload(); refresh(`${school.id}:stats`, `${school.id}:students`); };

  async function accept() {
    setBusy(true); setErr("");
    try { const id = await rpc("accept_application", { p_id: open.id, p_class: cls || null }); after(); go(`student/${id}`); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  async function setStatus(status) {
    setBusy(true); setErr("");
    try { await run(from("applications").update({ status }).eq("id", open.id)); after(); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const facts = open ? [["Reference", open.ref], ["Applied", longDate(open.created_at)], ["Applying for", open.applying_for], ["Gender", GENDER[open.gender]], ["Date of birth", longDate(open.dob)], ["Phone", open.phone],
    ["Address", open.address], ["Parent or guardian", open.guardian], ["Guardian's phone", open.guardian_phone], ["Previous school", open.prev_school], ["Message", open.note]].filter(([, v]) => v) : [];
  return (
    <Page title="Admissions" back="more" sub={school.admissions_on ? "Online applications are open" : "Online applications are closed (School settings)"}>
      <div className="sharebox">
        <span>Application link for new students</span><code>{link}</code>
        <div className="actions"><a className="btn pri" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a><button className="btn" onClick={() => navigator.clipboard?.writeText(link)}>Copy link</button></div>
      </div>
      <Tabs tabs={[["pending", `New (${n("pending")})`], ["accepted", `Accepted (${n("accepted")})`], ["rejected", `Turned down (${n("rejected")})`]]} value={tab} onChange={setTab} />
      <Status q={q}>
        {rows.length ? <ul className="list">{rows.map((a) => <Row key={a.id} title={a.name} sub={[a.applying_for, longDate(a.created_at), a.guardian_phone || a.phone].filter(Boolean).join(" · ")} right="›" onClick={() => { setErr(""); setCls(""); setOpen(a); }} />)}</ul>
          : <Empty>{tab === "pending" ? "No new applications. Share the link above and they will appear here." : "Nothing here."}</Empty>}
      </Status>
      {open ? (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <dl className="info">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {err ? <p className="err" role="alert">{err}</p> : null}
          {open.status === "accepted" ? (open.student_id ? <a className="btn" href={`#/student/${open.student_id}`}>Open the student record</a> : null) : (
            <div className="form">
              <Field label={`Put them in which ${w.class}?`} hint="Accepting creates the student record and gives them a student number. You can then print the admission letter under Documents.">
                <select value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Decide later</option>{classOptions(classes.data, years, year).map(([id, nm]) => <option key={id} value={id}>{nm}</option>)}</select>
              </Field>
              <div className="form-foot">
                <button className="btn pri" disabled={busy} onClick={accept}>Accept</button>
                {open.status === "pending" ? <button className="btn ghost bad-ink" disabled={busy} onClick={() => setStatus("rejected")}>Turn down</button> : <button className="btn ghost" disabled={busy} onClick={() => setStatus("pending")}>Move back to new</button>}
              </div>
            </div>
          )}
        </Sheet>
      ) : null}
    </Page>
  );
}
