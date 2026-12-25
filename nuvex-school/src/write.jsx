// "Write it yourself": type straight onto any template, with no class, student or connection needed.
// FIELDS says what can be typed on each paper; pageFrom turns what was typed into the same page shape docs.jsx draws,
// with blank lines where nothing has been typed yet, so a half-filled paper can be printed and finished with a pen.
// Nothing here is saved to the school's records, so these papers never get a document number or a check code.
import { useEffect, useRef, useState } from "react";
import { DOC_TYPES, PrintJob } from "./docs.jsx";
import { averages, gpa, HIGH_COLS, letter, parseScore, UNI_COLS } from "./grades.js";
import { DAYS, shrinkImage, today, words } from "./util.js";
import { Field } from "./ui.jsx";

const LINE = "____________________", SHORT = "__________";
const text = (v) => String(v ?? "").trim();
const or = (v, blank = LINE) => text(v) || blank;
const num = (v) => { const n = Number(text(v).replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
const mark = (v) => parseScore(v ?? "") ?? null;
const lines = (v) => text(v).split(/\n+/).map((x) => x.trim()).filter(Boolean);
// Papers people rely on as proof, so a typed one says on its foot that it was typed.
const PROOF = [...DOC_TYPES.filter((t) => t.official).map((t) => t.id), "receipt", "fee_statement", "payslip"];
const LETTERS = ["enrollment", "admission", "transfer", "testimonial"];

// ── What can be typed on each paper ──
// { k, label, type?: text|date|month|time|tel|money|mark|select|textarea|photo|rows, size?: half|quarter, hint?, options?,
//   fields? + add? + item? (for rows) }
const T = (k, label, more) => ({ k, label, ...more });
const half = { size: "half" };

function fieldsFor(type, school) {
  const uni = school.kind === "university", w = words(school.kind);
  const name = T("name", "Student's name"), no = T("no", "Student number", half);
  const cls = T("cls", w.Class, half), year = T("year", "School year", half);
  const gender = T("gender", "Gender", { ...half, type: "select", options: [["f", "Female"], ["m", "Male"]] });
  const dob = T("dob", "Date of birth", { ...half, type: "date" });
  const marks = (uni ? UNI_COLS : HIGH_COLS).filter((c) => c.slot).map((c) => T("m" + c.slot, uni ? c.short : c.slot === 4 ? "Exam 1" : c.slot === 8 ? "Exam 2" : c.short, { type: "mark", size: "quarter", title: c.label }));
  const credits = T("credits", "Credits", { type: "money", size: "quarter" });
  const rows = (k, label, item, add, fields) => T(k, label, { type: "rows", item, add, fields });
  const exam = T("exam", "Name of the exam", { placeholder: "First semester exam" });
  const papers = (full) => rows("papers", "Papers", "Paper", "Add a paper", [T("what", w.Subject), T("day", "Day", { type: "date" }), T("starts", "Starts", { ...half, type: "time" }), T("ends", "Ends", { ...half, type: "time" }), ...(full ? [T("room", "Room", half), T("invigilator", "Invigilator", half)] : [])]);
  const names = T("names", "Names, one on each line", { type: "textarea", rows: 8, hint: "To add a student number, put a comma after the name: Musu Kollie, 26-0142" });
  const amounts = (k, label, item, add, more = []) => rows(k, label, item, add, [T("name", "What for", half), T("amount", "Amount", { ...half, type: "money" }), ...more]);
  switch (type) {
    case "report_card": return [name, no, cls, year, gender, dob, rows("subjects", w.Subjects + " and marks", w.Subject, `Add a ${w.subject}`, [T("name", w.Subject), ...(uni ? [credits] : []), ...marks]),
      T("p", "Days present", { size: "quarter", type: "money" }), T("a", "Days absent", { size: "quarter", type: "money" }), T("l", "Times late", { size: "quarter", type: "money" })];
    case "transcript": return [name, no, gender, dob, T("admitted", "Date admitted", { ...half, type: "date" }), rows("years", "School years", "Year", "Add another year", [T("cls", w.Class, half), T("year", "School year", half),
      rows("subjects", w.Subjects, w.Subject, `Add a ${w.subject}`, [T("name", w.Subject), ...(uni ? [credits, T("m1", "Mark", { type: "mark", size: "quarter" })] : [T("m1", "Sem 1", { type: "mark", size: "quarter" }), T("m2", "Sem 2", { type: "mark", size: "quarter" })])])])];
    case "id_card": return [T("photo", "Photo", { type: "photo" }), name, no, cls, year, T("phone", "Emergency phone", { ...half, type: "tel" })];
    case "enrollment": return [name, no, dob, cls, year, gender];
    case "admission": return [name, no, cls, year, T("guardian", "Parent or guardian")];
    case "transfer": case "testimonial": return [name, no, cls, ...(type === "transfer" ? [year] : []), T("admitted", "Date they joined the school", { ...half, type: "date" }), gender,
      ...(type === "testimonial" ? [T("remark", "What to say about the student", { type: "textarea", placeholder: "is hardworking, respectful and of good character" })] : [])];
    case "completion": return [name, T("programme", "What was completed", { placeholder: "Senior High School" }), T("date", "Date of completion", { type: "date" })];
    case "fee_statement": return [name, no, cls, year, amounts("billed", "Billed", "Charge", "Add a charge"),
      rows("paid", "Payments", "Payment", "Add a payment", [T("date", "Date", { ...half, type: "date" }), T("amount", "Amount", { ...half, type: "money" }), T("receipt", "Receipt number", half), T("method", "Paid by", { ...half, placeholder: "Cash" })])];
    case "clearance": return [name, no, cls, year];
    case "class_list": return [cls, year, names];
    case "timetable": return [cls, year, rows("slots", "Lessons", "Lesson", "Add a lesson", [T("dow", "Day", { ...half, type: "select", options: DAYS.map((d, i) => [String(i + 1), d]) }), T("what", w.Subject, half), T("starts", "Starts", { ...half, type: "time" }), T("ends", "Ends", { ...half, type: "time" })])];
    case "notice": return [T("subject", "Subject of the letter"), T("cls", `Which ${w.class}`), T("body", "Your message", { type: "textarea", rows: 8 })];
    case "receipt": return [T("name", "Received from"), no, T("date", "Date", { ...half, type: "date" }), T("amount", "Amount", { ...half, type: "money" }), T("method", "Paid by", { ...half, placeholder: "Cash" }), T("reference", "Reference", half), T("note", "What it is for", { ...half, placeholder: "School fees" }), T("balance", "Balance still owed", { ...half, type: "money" }), T("by", "Received by", half)];
    case "payslip": return [T("name", "Staff member's name"), T("title", "Position", half), T("department", "Department", half), T("no", "Employee number", half), T("month", "Pay month", { ...half, type: "month" }), T("gross", "Gross pay", { ...half, type: "money" }), T("deductions", "Deductions", { ...half, type: "money" }), T("note", "What the deductions are for", half), T("date", "Paid on", { ...half, type: "date" })];
    case "exam_card": return [exam, T("photo", "Photo", { type: "photo" }), name, no, cls, T("room", "Room", { size: "quarter" }), T("seat", "Seat", { size: "quarter" }), papers(false)];
    case "exam_timetable": return [exam, cls, year, papers(true), T("rules", "Exam rules, one on each line", { type: "textarea", rows: 3 })];
    case "seating_list": return [exam, T("room", "Room", half), T("seats", "Seats in the room", { ...half, type: "money" }), cls, names];
    default: return [];
  }
}

/** What a new paper starts with: today's date where one is always needed, and empty rows ready to type in. */
function startFor(type, school, yearName) {
  const uni = school.kind === "university";
  const list = uni ? ["", "", "", "", ""] : ["Mathematics", "English", "Biology", "Chemistry", "Geography", "History", "Civics", "French"];
  const subjects = () => list.map((name) => ({ name, ...(uni ? { credits: "3" } : {}) }));
  const v = { year: yearName || "" };
  if (type === "report_card") v.subjects = subjects();
  if (type === "transcript") v.years = [{ year: yearName || "", subjects: subjects() }];
  if (type === "fee_statement") { v.billed = [{ name: "Tuition" }, {}]; v.paid = [{}]; }
  if (type === "timetable") v.slots = [{ dow: "1" }, { dow: "1" }, { dow: "1" }];
  if (type === "receipt" || type === "payslip") v.date = today();
  if (type === "payslip") v.month = today().slice(0, 7);
  if (type === "exam_card" || type === "exam_timetable") v.papers = [{}, {}, {}];
  return v;
}

/** What was typed → a page docs.jsx can draw. */
function pageFrom(type, v, school) {
  const uni = school.kind === "university";
  const st = { id: "w", class_id: "w", name: or(v.name), student_no: or(v.no, SHORT), gender: v.gender || "", dob: v.dob || "", admitted_on: v.admitted || SHORT, status: "active", guardian: text(v.guardian), guardian_phone: text(v.phone) };
  const cls = { id: "w", name: or(v.cls, SHORT), year: or(v.year, SHORT) };
  const subject = (r, i) => ({ id: "s" + i, name: or(r.name), credits: num(r.credits) || 1 });
  const people = lines(v.names).map((l, i) => { const [name, ...no] = l.split(","); return { id: "p" + i, name: name.trim(), student_no: no.join(",").trim(), gender: "" }; });
  const papers = (v.papers || []).map((p, i) => ({ id: "x" + i, class_id: "w", day: p.day || SHORT, starts: p.starts || "", ends: p.ends || "", what: or(p.what), room: text(p.room), invigilator: text(p.invigilator) }));
  const exam = { name: or(v.exam, "Examination"), starts: null, ends: null, rules: text(v.rules) };
  const page = { type, st, cls, d: {}, extra: {}, written: PROOF.includes(type) };
  switch (type) {
    case "report_card": {
      const rows = (v.subjects || []).map((r, i) => { const arr = Array.from({ length: uni ? 3 : 8 }, (_, k) => mark(r["m" + (k + 1)])); return { subject: subject(r, i), arr, avg: averages(arr, school.kind) }; });
      // Attendance not typed yet stays off the paper rather than printing a made-up 0.
      const has = [v.p, v.a, v.l].some(text), p = num(v.p), l = num(v.l);
      page.d = { groups: [{ classId: "w", rows, gpa: gpa(rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits }))) }], att: has ? { p: Math.max(p - l, 0), a: num(v.a), l } : null };
      break;
    }
    case "transcript":
      page.d.groups = (v.years || []).map((y, n) => {
        const rows = (y.subjects || []).map((r, i) => {
          const a = mark(r.m1), b = mark(r.m2);
          return { subject: subject(r, i), avg: uni ? { year: a, letter: letter(a) } : { s1: a, s2: b, year: a != null && b != null ? Math.round((a + b) / 2) : null } };
        });
        return { classId: "y" + n, name: or(y.cls, SHORT), year: or(y.year, SHORT), rows, gpa: gpa(rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits }))) };
      }).reverse(); // the paper prints the last one first
      break;
    case "id_card": page.d.photo = v.photo || ""; break;
    case "testimonial": page.extra.remark = text(v.remark); break;
    case "completion": page.extra = { programme: text(v.programme), date: v.date }; break;
    case "notice": page.extra = { subject: or(v.subject), body: text(v.body) || [LINE, LINE, LINE].map((x) => x.repeat(3)).join("\n") }; break;
    case "fee_statement": {
      const billed = (v.billed || []).map((r) => ({ name: or(r.name), amount: text(r.amount) ? num(r.amount) : SHORT }));
      const paid = (v.paid || []).filter((r) => text(r.amount)).map((r, i) => ({ id: "f" + i, paid_on: r.date || SHORT, receipt_no: or(r.receipt, SHORT), method: or(r.method, "Cash"), amount: num(r.amount) }));
      const sum = (xs) => xs.reduce((n, x) => n + num(x.amount), 0);
      // With no charge typed there is nothing to add up: leave lines, never "Fully paid".
      const none = !(v.billed || []).some((r) => text(r.amount));
      page.d = { year: cls.year, sum: { lines: billed, adj: [], billed: none ? SHORT : sum(billed), paid, paidSum: paid.length ? sum(paid) : none ? SHORT : 0, balance: none ? SHORT : Math.round((sum(billed) - sum(paid)) * 100) / 100 } };
      break;
    }
    case "class_list": page.d.blank = !people.length; page.d.students = people.length ? people : Array.from({ length: 20 }, (_, i) => ({ id: "e" + i, name: "", student_no: "" })); break;
    case "timetable": page.d = { subjects: [], slots: (v.slots || []).map((s, i) => ({ id: "t" + i, dow: Number(s.dow || 1), starts: s.starts || "_____", ends: s.ends || "_____", label: or(s.what) })).sort((a, b) => (/\d/.test(a.starts) && /\d/.test(b.starts) ? a.starts.localeCompare(b.starts) : 0)) }; break;
    case "receipt": page.d = { payment: { receipt_no: SHORT, paid_on: v.date || SHORT, amount: text(v.amount) ? num(v.amount) : SHORT, method: or(v.method, "Cash"), reference: text(v.reference), note: or(v.note, "School fees"), voided: false }, student: st, year: "", balance: text(v.balance) ? num(v.balance) : null, by: text(v.by) }; break;
    case "payslip": page.d = { slip: { month: (/^\d{4}-\d{2}$/.test(v.month || "") ? v.month : today().slice(0, 7)) + "-01", ...(text(v.gross) ? { gross: num(v.gross), deductions: num(v.deductions) } : { gross: SHORT, deductions: text(v.deductions) ? num(v.deductions) : SHORT, net: SHORT }), note: text(v.note), paid_on: v.date || SHORT }, staff: { name: st.name, title: text(v.title), department: text(v.department), employee_no: text(v.no) } }; break;
    case "exam_card": page.d = { exam, papers, photos: { w: v.photo }, seats: text(v.room) || text(v.seat) ? { w: { room: or(v.room, "Room"), seat: or(v.seat, "___") } } : {} }; break;
    case "exam_timetable": page.d = { exam, papers }; break;
    case "seating_list": page.d = { exam, blank: !people.length, room: { name: or(v.room), seats: num(v.seats) || people.length, list: (people.length ? people : Array.from({ length: 15 }, (_, i) => ({ id: "e" + i, name: "" }))).map((s, i) => ({ student: s, seat: i + 1, className: text(v.cls) })) } }; break;
    default: break;
  }
  if (LETTERS.includes(type) && v.words != null) page.extra.words = v.words;
  return page;
}

/** The typed paper for one template: [values, setValues, page, clear]. Kept until this browser tab closes, so stepping
 *  away or reloading doesn't lose the typing. Signing out wipes it (forgetAll in db.js). */
export function useWriting(type, school, yearName) {
  const key = `ns.write.${school.id}.${type}`;
  const [v, setV] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key)) || startFor(type, school, yearName); } catch { return startFor(type, school, yearName); } });
  const touched = useRef(false);
  useEffect(() => { if (touched.current) try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* full or private mode: still works until the page closes */ } }, [key, v]);
  const change = (next) => { touched.current = true; setV(next); };
  const clear = () => { touched.current = false; try { sessionStorage.removeItem(key); } catch { /* ignore */ } setV(startFor(type, school, yearName)); };
  return [v, change, pageFrom(type, v, school), clear];
}

function Input({ f, value, onChange }) {
  const [err, setErr] = useState("");
  const common = { value: value ?? "", placeholder: f.placeholder, title: f.title, onChange: (e) => onChange(e.target.value) };
  if (f.type === "textarea") return <Field label={f.label} hint={f.hint}><textarea rows={f.rows || 3} {...common} /></Field>;
  if (f.type === "select") return <Field label={f.label} size={f.size}><select {...common}><option value="">Choose…</option>{f.options.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>;
  if (f.type === "photo") {
    const pick = async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; try { onChange(await shrinkImage(file, 480, 0.8)); setErr(""); } catch (e2) { setErr(e2.message); } };
    return (
      <div>
        <Field label={f.label} hint={value ? "Added. Pick another to change it." : undefined}><input type="file" accept="image/*" onChange={pick} /></Field>
        {value ? <button type="button" className="link" onClick={() => onChange("")}>Remove photo</button> : null}
        {err ? <p className="err" role="alert">{err}</p> : null}
      </div>
    );
  }
  const bad = f.type === "mark" ? parseScore(value ?? "") === undefined : f.type === "money" ? Boolean(text(value)) && !/^\d[\d,]*(\.\d*)?$/.test(text(value)) : false;
  const typed = f.type === "mark" || f.type === "money";
  return (
    <Field label={f.label} size={f.size} hint={bad ? (f.type === "mark" ? "0 to 100" : "Numbers only") : f.hint}>
      <input type={typed ? "text" : f.type || "text"} inputMode={f.type === "mark" ? "numeric" : f.type === "money" ? "decimal" : undefined} aria-invalid={bad || undefined} autoComplete="off" {...common} />
    </Field>
  );
}

/** Boxes for a list of fields; a "rows" field repeats its own boxes, with buttons to add and remove. */
function Boxes({ fields, value, onChange }) {
  return fields.map((f) => {
    if (f.type !== "rows") return <Input key={f.k} f={f} value={value[f.k]} onChange={(x) => onChange({ ...value, [f.k]: x })} />;
    const rows = value[f.k] || [];
    const put = (next) => onChange({ ...value, [f.k]: next });
    return (
      <fieldset key={f.k} className="wrows">
        <legend>{f.label}</legend>
        {rows.map((r, i) => (
          <div key={i} className="wrow form" role="group" aria-label={`${f.item} ${i + 1}`}>
            <div className="wrow-h"><b>{f.item} {i + 1}</b><button type="button" className="link" aria-label={`Remove ${f.item.toLowerCase()} ${i + 1}`} onClick={() => put(rows.filter((_, k) => k !== i))}>Remove</button></div>
            <Boxes fields={f.fields} value={r} onChange={(x) => put(rows.map((o, k) => (k === i ? x : o)))} />
          </div>
        ))}
        <button type="button" className="btn" onClick={() => put([...rows, f.fields.some((x) => x.type === "rows") ? { subjects: [{}, {}, {}] } : { dow: rows.at(-1)?.dow }])}>{f.add}</button>
      </fieldset>
    );
  });
}

/** The form under the live paper. `paperRef` is the drawn paper: its own wording is the starting point for a rewrite. */
export function Writer({ type, school, design, v, setV, page, clear, formRef, paperRef }) {
  const [job, setJob] = useState(null);
  const [sure, setSure] = useState(false);
  const isLetter = LETTERS.includes(type);
  const official = DOC_TYPES.find((t) => t.id === type)?.official;
  const rewrite = () => setV({ ...v, words: [...(paperRef.current?.querySelectorAll(".doc-body p:not(.doc-date)") || [])].map((p) => p.textContent).join("\n\n") });
  return (
    <>
      <h2 className="sec-h">Write on it <span>Anything you leave empty prints as a blank or a line</span></h2>
      {type === "receipt" ? <p className="note warn gap-bottom">A receipt typed here is not recorded in Fees and gets no receipt number. To record a payment, use <a href="#/fees/payments">Fees › Payments</a>.</p> : null}
      <form className="form" ref={formRef} onSubmit={(e) => { e.preventDefault(); setJob({ id: Date.now(), page: { ...page, design } }); }}>
        <Boxes fields={fieldsFor(type, school)} value={v} onChange={setV} />
        {isLetter ? (v.words != null ? (
          <div>
            <Field label="The letter, in your own words" hint="Change anything. The boxes above no longer change the letter."><textarea rows={12} value={v.words} onChange={(e) => setV({ ...v, words: e.target.value })} /></Field>
            <button type="button" className="link" onClick={() => setV({ ...v, words: null })}>Go back to the standard wording</button>
          </div>
        ) : <button type="button" className="btn" onClick={rewrite}>Change the wording of the letter</button>) : null}
        <div className="actions">
          <button className="btn pri">Print or save as PDF</button>
          <button type="button" className="btn" onClick={() => paperRef.current?.scrollIntoView({ block: "center" })}>See the paper</button>
        </div>
        {sure ? <div className="actions"><button type="button" className="btn bad" onClick={() => { clear(); setSure(false); }}>Yes, clear everything I typed</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></div>
          : <button type="button" className="link" onClick={() => setSure(true)}>Start again with a blank paper</button>}
      </form>
      <p className="note gap-top">What you type stays on this phone until you close the app. It is not saved to the school's records.{official ? " Papers written here have no check code. For one that can be confirmed online, use “From school records”." : ""}</p>
      {job ? <PrintJob key={job.id} school={school} pages={[job.page]} /> : null}
    </>
  );
}
