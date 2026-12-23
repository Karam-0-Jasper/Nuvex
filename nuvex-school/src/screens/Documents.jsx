import { useEffect, useMemo, useRef, useState } from "react";
import { from, run, useLoad } from "../db.js";
import { Empty, Field, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, feeSummary, useClasses } from "../data.js";
import { recordByClass } from "./Students.jsx";
import { StudentPicker } from "../pickers.jsx";
import { DOC_TYPES, docName, DocPage, PrintJob } from "../docs.jsx";
import { categoriesFor, DesignPicker, Grid, LivePaper, templatesFor, Thumb } from "../gallery.jsx";
import { useWriting, Writer } from "../write.jsx";
import { DESIGNS, designFor } from "../designs.js";
import { go, groupCode, longDate } from "../util.js";

const chunks = (xs, n = 60) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const inAll = async (table, col, ids, select = "*") => (await Promise.all(chunks(ids).map((part) => run(from(table).select(select).in(col, part).limit(20000))))).flat();

/** Fetch whatever the chosen template needs and return one page per student (or one for the class). */
async function buildPages(type, { school, classes, years, year, cls, students, extra }) {
  const yn = Object.fromEntries(years.map((y) => [y.id, y.name]));
  const info = (c) => (c ? { id: c.id, name: c.name, year: yn[c.year_id] || "" } : null);
  const clsOf = (st) => info(classes.find((c) => c.id === st.class_id));
  const ids = students.map((s) => s.id);
  if (type === "class_list") return [{ type, cls: info(cls), d: { students } }];
  if (type === "notice") return [{ type, cls: info(cls), extra }];
  if (type === "timetable") {
    const [slots, subjects] = await Promise.all([run(from("timetable").select("*").eq("class_id", cls.id).order("dow").order("starts")), run(from("subjects").select("*").eq("class_id", cls.id))]);
    return [{ type, cls: info(cls), d: { slots, subjects } }];
  }
  let per = () => ({});
  if (type === "report_card") {
    const classIds = [...new Set(students.map((s) => s.class_id).filter(Boolean))];
    const subjects = classIds.length ? await inAll("subjects", "class_id", classIds) : [];
    const [scores, att] = await Promise.all([
      subjects.length ? inAll("scores", "subject_id", subjects.map((s) => s.id)) : [],
      classIds.length ? inAll("attendance", "class_id", classIds, "student_id,status,class_id") : [],
    ]);
    per = (st) => {
      const mine = { scores: scores.filter((s) => s.student_id === st.id), subjects: subjects.filter((s) => s.class_id === st.class_id) };
      const a = { p: 0, a: 0, l: 0, e: 0 };
      for (const r of att) if (r.student_id === st.id && r.class_id === st.class_id) a[r.status]++;
      return { groups: recordByClass(mine, classes, years, school.kind, st.id), att: a };
    };
  } else if (type === "transcript") {
    const scores = await inAll("scores", "student_id", ids);
    const subIds = [...new Set(scores.map((s) => s.subject_id))];
    const subjects = subIds.length ? await inAll("subjects", "id", subIds) : [];
    per = (st) => {
      const mine = scores.filter((s) => s.student_id === st.id);
      const used = new Set(mine.map((s) => s.subject_id));
      return { groups: recordByClass({ scores: mine, subjects: subjects.filter((s) => used.has(s.id)) }, classes, years, school.kind, st.id) };
    };
  } else if (type === "id_card") {
    const photos = await inAll("student_photos", "student_id", ids);
    per = (st) => ({ photo: photos.find((p) => p.student_id === st.id)?.data || "" });
  } else if (type === "fee_statement") {
    const [items, adjustments, payments] = await Promise.all([run(from("fee_items").select("*").eq("school_id", school.id)), inAll("fee_adjustments", "student_id", ids), inAll("payments", "student_id", ids)]);
    per = (st) => ({ year: year?.name, sum: feeSummary({ items, adjustments, payments, student: st, classes, yearId: year?.id }) });
  }
  return students.map((st) => ({ type, st, cls: clsOf(st), d: per(st), extra }));
}

/** #/documents = all templates, #/documents/c/<category>, #/documents/issued,
 *  #/documents/<template>[/<design>] = pick one of its 15 designs and make it. */
export default function Documents({ args = [] }) {
  const { school, role } = useSchool();
  const list = useMemo(() => templatesFor(school, role), [school, role]);
  const [a, b, studentId] = args; // <type>/<design number>, <type>/for/<student id>, c/<category> or issued
  if (a && a !== "c" && a !== "issued") {
    const t = list.find((x) => x.id === a);
    return (
      <Page title={t ? t.name : "Template"} sub={t ? t.help : ""} back={b === "for" ? `student/${studentId}` : "documents"}>
        {t ? <TemplatePage key={args.join("/")} t={t} start={b == null || b === "for" ? null : Number(b)} studentId={b === "for" ? studentId : null} /> : <Empty>This template doesn't exist, or your role can't use it. <a href="#/documents">See all templates</a></Empty>}
      </Page>
    );
  }
  const tab = a === "issued" ? "issued" : "make";
  return (
    <Page title="Templates" sub="Tap one to write on it, or let it fill itself in from the school's records. Then print it or save it as PDF">
      <Tabs tabs={[["make", "Templates"], ["issued", "Issued"]]} value={tab} onChange={(t) => go(t === "issued" ? "documents/issued" : "documents")} />
      {tab === "make" ? <AllTemplates list={list} cat={a === "c" ? b : ""} /> : <Issued />}
    </Page>
  );
}

function AllTemplates({ list, cat }) {
  const { school, year, can } = useSchool();
  const cats = categoriesFor(list);
  const c = cats.find((x) => x.id === cat);
  const shown = c ? list.filter((t) => c.ids.includes(t.id)) : list;
  return (
    <>
      <div className="chips gal-chips" role="group" aria-label="Category">
        <a className={"chip" + (c ? "" : " is-on")} href="#/documents" aria-current={c ? undefined : "true"}>All</a>
        {cats.map((x) => <a key={x.id} className={"chip" + (c?.id === x.id ? " is-on" : "")} href={"#/documents/c/" + x.id} aria-current={c?.id === x.id ? "true" : undefined}>{x.name}</a>)}
      </div>
      <Grid school={school} list={shown} yearName={year?.name} />
      {can("admin") ? <p className="note">Want every paper in different colours or letters? <a href="#/settings/look">Change the school look</a> (1,000 to choose from).</p> : null}
    </>
  );
}

/** One template: write on it yourself, or have it filled in from the school's records. Either way: the paper on top, all
 *  15 designs to swipe through, then the form. */
function TemplatePage({ t, start, studentId }) {
  const { school, year, can, reloadSchool } = useSchool();
  const saved = designFor(school, t.id);
  const [design, setDesign] = useState(designFor(school, t.id, start));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [how, setHow] = useState(studentId ? "records" : "write");
  const [v, setV, page, clear] = useWriting(t.id, school, year?.name);
  const paperRef = useRef(null), formRef = useRef(null);
  const write = how === "write";
  const startWriting = () => formRef.current?.querySelector("input:not([type=file]), textarea, select")?.focus();
  const name = DESIGNS[design].name;
  const noun = t.name.startsWith("ID") ? t.name : t.name.toLowerCase();
  async function makeDefault() {
    setSaving(true); setMsg("");
    try {
      await run(from("schools").update({ doc_designs: { ...(school.doc_designs || {}), [t.id]: design } }).eq("id", school.id));
      await reloadSchool();
      setMsg(`Done: every ${noun} now prints in the ${name} design.`);
    } catch (e) { setMsg(e.message); }
    setSaving(false);
  }
  return (
    <>
      <Tabs tabs={[["write", "Write it yourself"], ["records", "From school records"]]} value={how} onChange={setHow} />
      <figure className={"maker-sample" + (write ? " is-live" : "")}>
        {write ? (
          <>
            <div className="paper-tap" onClick={startWriting}><LivePaper school={school} page={page} design={design} paperRef={paperRef} /></div>
            <button type="button" className="btn pri" onClick={startWriting}>Write on this paper</button>
          </>
        ) : (
          <>
            <Thumb school={school} type={t.id} yearName={year?.name} design={design} />
            <figcaption><b>{name}</b>, filled in with made-up details</figcaption>
          </>
        )}
      </figure>
      <h2 className="sec-h">{DESIGNS.length} designs <span>Swipe sideways, tap to choose</span></h2>
      <DesignPicker school={school} type={t.id} yearName={year?.name} value={design} saved={saved} onChange={(d) => { setDesign(d); setMsg(""); }} />
      {can("admin") && design !== saved ? (
        <button type="button" className="btn" disabled={saving} onClick={makeDefault}>{saving ? "Saving…" : `Use ${name} for every ${noun}`}</button>
      ) : null}
      {msg ? <p className="note" role="status">{msg}</p> : null}
      {write ? <Writer type={t.id} school={school} design={design} v={v} setV={setV} page={page} clear={clear} formRef={formRef} paperRef={paperRef} /> : t.go ? (
        <div className="stack gap-top">
          <p className="note">{`${t.name}s are printed from their own screen, in the school's design (${DESIGNS[saved].name}).`}{design !== saved ? (can("admin") ? ` Tap the button above to switch to ${name}.` : " Only an admin can change it.") : ""}</p>
          <a className="btn pri" href={"#/" + t.go}>Go to {t.go.startsWith("fees") ? "Fees › Payments" : t.go.startsWith("staff") ? "Staff › Payroll" : "Exams"}</a>
        </div>
      ) : <Maker type={t.id} design={design} studentId={studentId} />}
    </>
  );
}

function Maker({ type, design, studentId }) {
  const ctx = useSchool();
  const { school, years, year, w } = ctx;
  const classes = useClasses();
  const opts = useMemo(() => classOptions(classes.data, years, year), [classes.data, years, year]);
  const [clsId, setClsId] = useState("");
  const [who, setWho] = useState("all"); // "all" | student id
  const [found, setFound] = useState(null); // student chosen by search
  const [extra, setExtra] = useState({});
  const [pages, setPages] = useState(null);
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [searching, setSearching] = useState(false);
  const T = DOC_TYPES.find((t) => t.id === type);
  // Opened from a student's page: that student is already chosen.
  const from_ = useLoad(studentId && T?.who === "student" ? `${school.id}:students:one:${studentId}` : null, async () => {
    const rows = await run(from("students").select("*").eq("id", studentId).eq("school_id", school.id));
    if (!rows.length) throw new Error("That student no longer exists.");
    return rows[0];
  });
  useEffect(() => { if (from_.data) setFound(from_.data); }, [from_.data]);
  const cls = classes.data?.find((c) => c.id === clsId);
  const inClass = useLoad(clsId ? `${school.id}:students:class:${clsId}` : null, () => run(from("students").select("*").eq("school_id", school.id).eq("class_id", clsId).eq("status", "active").order("name").limit(2000)));

  function reset(next) { setPages(null); setJob(null); setErr(""); next?.(); }
  async function preview(e) {
    e?.preventDefault();
    setBusy(true); setErr(""); setPages(null); setJob(null);
    try {
      const students = found ? [found] : T.who === "class" || who === "all" ? inClass.data || [] : (inClass.data || []).filter((s) => s.id === who);
      if (T.who === "student" && !students.length) throw new Error("Choose a student first.");
      if (T.who === "class" && !cls) throw new Error(`Choose a ${w.class} first.`);
      setPages(await buildPages(type, { ...ctx, classes: classes.data || [], cls, students, extra }));
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  async function print() {
    setBusy(true); setErr("");
    try {
      let out = pages;
      if (T.official && !pages[0].issued) {
        // Record each official paper first, so it gets a number and a check code that anyone can verify.
        const rows = await run(from("documents").insert(pages.map((p) => ({ school_id: school.id, type, title: docName(type, school.kind), person: p.st.name, student_id: p.st.id }))).select());
        out = pages.map((p) => ({ ...p, issued: rows.find((r) => r.student_id === p.st.id) }));
        setPages(out);
      }
      setJob({ id: Date.now(), pages: out.map((p) => ({ ...p, design })) });
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }

  if (!T) return null;
  return (
    <>
      <h2 className="sec-h">Who is it for?</h2>
      <form className="form" onSubmit={preview}>
        {found ? (
          <div className="chosen"><span>For <b>{found.name}</b> ({found.student_no})</span><button type="button" className="link" onClick={() => reset(() => setFound(null))}>Change</button></div>
        ) : (
          <>
            <Field label={w.Class} half>
              <select value={clsId} onChange={(e) => reset(() => { setClsId(e.target.value); setWho("all"); })}><option value="">Choose…</option>{opts.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
            </Field>
            {T.who === "student" && clsId ? (
              <Field label="Student" half>
                <select value={who} onChange={(e) => reset(() => setWho(e.target.value))}>
                  <option value="all">Everyone in the {w.class} ({inClass.data?.length ?? "…"})</option>
                  {(inClass.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
            ) : null}
            {T.who === "student" ? <button type="button" className="link" onClick={() => setSearching(true)}>Or search for one student by name</button> : null}
          </>
        )}
        {(T.extra || []).map((f) => (
          <Field key={f.k} label={f.label}>
            {f.type === "textarea" ? <textarea rows={f.rows || 3} required={f.required} placeholder={f.placeholder} value={extra[f.k] || ""} onChange={(e) => reset(() => setExtra({ ...extra, [f.k]: e.target.value }))} />
              : <input type={f.type || "text"} required={f.required} placeholder={f.placeholder} value={extra[f.k] || ""} onChange={(e) => reset(() => setExtra({ ...extra, [f.k]: e.target.value }))} />}
          </Field>
        ))}
        {err ? <p className="err" role="alert">{err}</p> : null}
        {!pages ? <button className="btn pri" disabled={busy || (!found && !clsId)}>{busy ? "Getting it ready…" : "Show it"}</button> : null}
      </form>
      {pages ? (
        <>
          <div className="actions">
            <button className="btn pri" disabled={busy} onClick={print}>{busy ? "Please wait…" : pages.length > 1 ? `Print all ${pages.length} (or save as PDF)` : "Print or save as PDF"}</button>
          </div>
          {T.official ? <p className="note">{pages[0].issued ? "Recorded. Each paper carries its own number and check code." : "Printing records each paper under Issued and stamps it with a check code, so anyone can confirm it is real."}</p> : null}
          <div className={"doc-preview" + (type === "id_card" ? " is-card" : "")}><DocPage school={school} page={{ ...pages[0], design }} /></div>
          {pages.length > 1 ? <p className="note">Showing the first of {pages.length}.</p> : null}
        </>
      ) : null}
      {job ? <PrintJob key={job.id} school={school} pages={job.pages} /> : null}
      {searching ? <Sheet title="Find a student" onClose={() => setSearching(false)}><StudentPicker onPick={(s) => { reset(() => setFound(s)); setSearching(false); }} /></Sheet> : null}
    </>
  );
}

function Issued() {
  const { school, can } = useSchool();
  const q = useLoad(`${school.id}:documents`, () => run(from("documents").select("*").eq("school_id", school.id).order("issued_at", { ascending: false }).limit(300)));
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState("");
  async function revoke(flag) {
    try { await run(from("documents").update({ revoked: flag }).eq("id", open.id)); setOpen(null); q.reload(); } catch (e) { setErr(e.message); }
  }
  return (
    <Status q={q} empty="No official documents issued yet.">
      <ul className="list">
        {(q.data || []).map((d) => <Row key={d.id} title={`${d.title}: ${d.person}`} sub={`No. ${d.serial} · ${longDate(d.issued_at)} · ${groupCode(d.code)}`} right={d.revoked ? <Pill tone="bad">cancelled</Pill> : "›"} onClick={() => { setErr(""); setOpen(d); }} />)}
      </ul>
      {open ? (
        <Sheet title={open.title} onClose={() => setOpen(null)}>
          <dl className="info"><div><dt>For</dt><dd>{open.person}</dd></div><div><dt>Number</dt><dd>{open.serial}</dd></div><div><dt>Issued</dt><dd>{longDate(open.issued_at)}</dd></div><div><dt>Check code</dt><dd>{groupCode(open.code)}</dd></div><div><dt>Status</dt><dd>{open.revoked ? "Cancelled: it now fails the online check" : "Valid"}</dd></div></dl>
          {err ? <p className="err" role="alert">{err}</p> : null}
          <div className="stack">
            <a className="btn" href={`#/verify/${open.code}`}>See what the public check shows</a>
            {can("admin", "registrar") ? (open.revoked ? <button className="btn" onClick={() => revoke(false)}>Make it valid again</button> : <button className="btn bad" onClick={() => revoke(true)}>Cancel this document</button>) : null}
          </div>
          <p className="field-h">Issued documents are never deleted, so there is always a record of what the school gave out.</p>
        </Sheet>
      ) : null}
    </Status>
  );
}
