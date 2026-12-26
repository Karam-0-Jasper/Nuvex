import { useEffect, useMemo, useState } from "react";
import { from, run, useLoad } from "../db.js";
import { Empty, Field, Page, Pill, Row, Sheet, Status, Tabs, useSchool } from "../ui.jsx";
import { classOptions, feeSummary, useClasses, useLogo } from "../data.js";
import { recordByClass } from "./Students.jsx";
import { StudentPicker } from "../pickers.jsx";
import { DOC_TYPES, docName, DocPage, PrintJob } from "../docs.jsx";
import { categoriesFor, ColorPicker, DesignPicker, Grid, templatesFor, Thumb } from "../gallery.jsx";
import { useWriting, WritePaper } from "../write.jsx";
import { colorFor, COLORS, DESIGNS, designFor } from "../designs.js";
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
 *  #/documents/<template>[/<design>[/<colour>]] = the paper itself, ready to type on, in any of its designs, /for/<student> or /class/<class> = fill it in for them. */
export default function Documents({ args = [] }) {
  const { school, role } = useSchool();
  const list = useMemo(() => templatesFor(school, role), [school, role]);
  const [a, b, c] = args; // <type>/<design number>/<colour number>, <type>/for/<student id>, <type>/class/<class id>, c/<category> or issued
  if (a && a !== "c" && a !== "issued") {
    const t = list.find((x) => x.id === a);
    const studentId = b === "for" ? c : null, classId = b === "class" ? c : null;
    return (
      <Page title={t ? t.name : "Template"} sub={t ? t.help : ""} back={studentId ? `student/${studentId}` : classId ? `class/${classId}/papers` : "documents"}>
        {t ? <TemplatePage key={args.join("/")} t={t} start={b == null || studentId || classId ? [] : [Number(b), c == null ? null : Number(c)]} studentId={studentId} classId={classId} /> : <Empty>This template doesn't exist, or your role can't use it. <a href="#/documents">See all templates</a></Empty>}
      </Page>
    );
  }
  const tab = a === "issued" ? "issued" : "make";
  return (
    <Page title="Templates" sub="Tap one and start typing on it. It saves by itself.">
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

/** One template: the paper is there, ready to type on, and it saves by itself. One button has the school's records fill it
 *  in instead (that is how it opens from a student or a class). Its designs sit underneath. */
function TemplatePage({ t, start, studentId, classId }) {
  const { school, year, can, reloadSchool } = useSchool();
  const saved = designFor(school, t.id), savedColor = colorFor(school, t.id);
  const [design, setDesign] = useState(designFor(school, t.id, start[0]));
  const [color, setColor] = useState(colorFor(school, t.id, start[1]));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [how, setHow] = useState(studentId || classId ? "records" : "write");
  const [v, set, clear, saved_] = useWriting(t.id, school, year?.name);
  const logo = useLogo();
  const write = how === "write";
  const name = DESIGNS[design].name + (color ? `, ${COLORS[color].name}` : "");
  const noun = t.name.startsWith("ID") ? t.name : t.name.toLowerCase();
  async function makeDefault() {
    setSaving(true); setMsg("");
    try {
      await run(from("schools").update({ doc_designs: { ...(school.doc_designs || {}), [t.id]: design, [t.id + "_color"]: color } }).eq("id", school.id));
      await reloadSchool();
      setMsg(`Done: every ${noun} now prints in ${name}.`);
    } catch (e) { setMsg(e.message); }
    setSaving(false);
  }
  const looks = (
    <div className="looks">
      <h2 className="sec-h">Colour</h2>
      <ColorPicker school={school} type={t.id} design={design} value={color} saved={savedColor} onChange={(c) => { setColor(c); setMsg(""); }} />
      <h2 className="sec-h">Design <span>{DESIGNS.length} to choose from, swipe sideways</span></h2>
      <DesignPicker school={school} type={t.id} yearName={year?.name} color={color} value={design} saved={saved} onChange={(d) => { setDesign(d); setMsg(""); }} />
      {can("admin") && (design !== saved || color !== savedColor) ? <button type="button" className="btn" disabled={saving} onClick={makeDefault}>{saving ? "Saving…" : `Use this look for every ${noun}`}</button> : null}
      {msg ? <p className="note" role="status">{msg}</p> : null}
    </div>
  );
  return (
    <>
      {write ? (
        <WritePaper type={t.id} school={school} page={{ design, color }} v={v} set={set} clear={clear} saved={saved_} onLogo={can("admin") ? logo.set : null}
          more={<button type="button" className="btn" onClick={() => { setHow("records"); window.scrollTo(0, 0); }}>Fill in from school records</button>}>
          {can("admin") ? <p className="note">{logo.err ? <span className="bad-ink">{logo.err}</span> : school.logo ? <>Your logo prints on every paper. <label className="link is-file">Change the logo<input type="file" accept="image/*" onChange={logo.set} /></label></> : <>No school logo yet. <label className="link is-file">Put in your logo<input type="file" accept="image/*" onChange={logo.set} /></label> and it prints on every paper.</>}</p> : null}
          {looks}
        </WritePaper>
      ) : (
        <>
          <div className="actions"><button type="button" className="btn" onClick={() => setHow("write")}>Type on it myself instead</button></div>
          <figure className="maker-sample">
            <Thumb school={school} type={t.id} yearName={year?.name} design={design} color={color} />
            <figcaption><b>{name}</b>, filled in with made-up details</figcaption>
          </figure>
          {looks}
        </>
      )}
      {write ? null : t.go ? (
        <div className="stack gap-top">
          <p className="note">{`${t.name}s are printed from their own screen, in the school's design (${DESIGNS[saved].name}).`}{design !== saved || color !== savedColor ? (can("admin") ? " Tap the button above to switch to this look." : " Only an admin can change it.") : ""}</p>
          <a className="btn pri" href={"#/" + t.go}>Go to {t.go.startsWith("fees") ? "Fees › Payments" : t.go.startsWith("staff") ? "Staff › Payroll" : "Exams"}</a>
        </div>
      ) : <Maker type={t.id} design={design} color={color} studentId={studentId} classId={classId} />}
    </>
  );
}

function Maker({ type, design, color, studentId, classId }) {
  const ctx = useSchool();
  const { school, years, year, w } = ctx;
  const classes = useClasses();
  const opts = useMemo(() => classOptions(classes.data, years, year), [classes.data, years, year]);
  const [clsId, setClsId] = useState(classId || "");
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
      setJob({ id: Date.now(), pages: out.map((p) => ({ ...p, design, color })) });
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
          <div className={"doc-preview" + (type === "id_card" ? " is-card" : "")}><DocPage school={school} page={{ ...pages[0], design, color }} /></div>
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
