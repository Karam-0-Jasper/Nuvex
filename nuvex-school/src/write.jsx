// Typing straight on a paper. The sheet on the screen is the real template with its blanks turned into spots: tap one and
// type, right where the words will be printed. No class, student or connection is needed.
//   pageFrom  = what was typed, as the page docs.jsx prints (blank lines where nothing was typed, so a half-filled paper can
//               be finished with a pen).
//   spotsPage = the same page with a spot in every place that can be typed.
// Nothing here is saved to the school's records, so these papers never get a document number or a check code.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DOC_TYPES, DocPage, PrintJob } from "./docs.jsx";
import { averages, gpa, letter, parseScore } from "./grades.js";
import { isCard, sizeOf } from "./gallery.jsx";
import { from, run } from "./db.js";
import { draftKey, readDraft } from "./drafts.js";
import { useSchool } from "./ui.jsx";
import { LogoCtx } from "./paper-art.jsx";
import { DAYS, longDate, shrinkImage, today, words } from "./util.js";

const LINE = "____________________", SHORT = "__________";
const text = (v) => String(v ?? "").trim();
const or = (v, blank = LINE) => text(v) || blank;
const num = (v) => { const n = Number(text(v).replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
const mark = (v) => parseScore(v ?? "") ?? null;
const empties = (n) => Array.from({ length: n }, () => ({}));
// Papers people rely on as proof, so a typed one says on its foot that it was typed.
const PROOF = [...DOC_TYPES.filter((t) => t.official).map((t) => t.id), "receipt", "fee_statement", "payslip"];
const LETTERS = ["enrollment", "admission", "transfer", "testimonial"];

/** What a new paper starts with: today's date where one is always needed, and empty rows ready to type in. */
function startFor(type, school, yearName) {
  const uni = school.kind === "university";
  const list = uni ? ["", "", "", "", ""] : ["Mathematics", "English", "Biology", "Chemistry", "Geography", "History", "Civics", "French"];
  const subjects = () => list.map((name) => ({ name, ...(uni ? { credits: "3" } : {}) }));
  const v = { year: yearName || "" };
  if (type === "report_card") v.subjects = subjects();
  if (type === "transcript") v.years = [{ year: yearName || "", subjects: subjects() }];
  if (type === "fee_statement") { v.billed = [{ name: "Tuition" }, {}]; v.paid = [{}]; }
  if (type === "timetable") v.slots = [1, 2, 3, 4, 5].flatMap((dow) => [{ dow }, { dow }]);
  if (type === "class_list") v.people = empties(20);
  if (type === "seating_list") v.people = empties(15);
  if (type === "receipt" || type === "payslip") v.date = today();
  if (type === "payslip") v.month = today().slice(0, 7);
  if (type === "exam_card" || type === "exam_timetable") v.papers = [{}, {}, {}];
  return v;
}

/** In a seating list the class typed on one line carries on down until another is typed. */
const classAt = (people, i) => { for (let k = i; k >= 0; k--) if (text(people[k].cls)) return text(people[k].cls); return ""; };

/** What was typed → a page docs.jsx can draw. */
function pageFrom(type, v, school) {
  const uni = school.kind === "university";
  const st = { id: "w", class_id: "w", name: or(v.name), student_no: or(v.no, SHORT), gender: v.gender || "", dob: v.dob || "", admitted_on: v.admitted || SHORT, status: "active", guardian: text(v.guardian), guardian_phone: text(v.phone) };
  const cls = { id: "w", name: or(v.cls, SHORT), year: or(v.year, SHORT) };
  const subject = (r, i) => ({ id: "s" + i, name: or(r.name), credits: num(r.credits) || 1 });
  // Every line on the sheet is printed, so the empty ones can be filled in with a pen.
  const people = (v.people || []).map((r, i) => ({ id: "p" + i, name: text(r.name), student_no: text(r.no), gender: r.gender || "" }));
  const count = people.filter((x) => x.name).length;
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
    case "class_list": page.d = { blank: !count, count, students: people }; break;
    case "timetable": page.d = { subjects: [], slots: (v.slots || []).map((s, i) => ({ id: "t" + i, dow: Number(s.dow || 1), starts: s.starts || "_____", ends: s.ends || "_____", label: or(s.what) })) }; break;
    case "receipt": page.d = { payment: { receipt_no: SHORT, paid_on: v.date || SHORT, amount: text(v.amount) ? num(v.amount) : SHORT, method: or(v.method, "Cash"), reference: text(v.reference), note: or(v.note, "School fees"), voided: false }, student: st, year: "", balance: text(v.balance) ? num(v.balance) : null, by: text(v.by) }; break;
    case "payslip": page.d = { slip: { month: (/^\d{4}-\d{2}$/.test(v.month || "") ? v.month : today().slice(0, 7)) + "-01", ...(text(v.gross) ? { gross: num(v.gross), deductions: num(v.deductions) } : { gross: SHORT, deductions: text(v.deductions) ? num(v.deductions) : SHORT, net: SHORT }), note: text(v.note), paid_on: v.date || SHORT }, staff: { name: st.name, title: text(v.title), department: text(v.department), employee_no: text(v.no) } }; break;
    case "exam_card": page.d = { exam, papers, photos: { w: v.photo }, seats: text(v.room) || text(v.seat) ? { w: { room: or(v.room, "Room"), seat: or(v.seat, "___") } } : {} }; break;
    case "exam_timetable": page.d = { exam, papers }; break;
    case "seating_list": page.d = { exam, blank: !count, count, room: { name: or(v.room), list: people.map((x, i) => ({ student: x, seat: i + 1, className: x.name ? classAt(v.people, i) : "" })) } }; break;
    default: break;
  }
  if (LETTERS.includes(type) && v.words != null) page.extra.words = v.words;
  return page;
}

// ── Spots ──
// Every spot carries data-w, the words it stands for, so a whole letter can be read back off the sheet.
const caretToEnd = (el) => {
  if (!el.isContentEditable) return;
  const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
};
const focusSpot = (el) => { if (!el) return; el.focus({ preventScroll: true }); caretToEnd(el); };

/** Words typed in the middle of a line, a table cell or a title: it grows and wraps like the printed words do. */
function Say({ value = "", onChange, label, ph = label, kind, row, cell, low, onLines }) {
  const ref = useRef(null);
  const t = String(value ?? "");
  const bad = kind === "mark" ? parseScore(t) === undefined && "0 to 100" : kind === "money" && text(t) && !/^\d[\d,]*(\.\d*)?$/.test(text(t)) && "Numbers only";
  useLayoutEffect(() => { if (ref.current.textContent !== t) ref.current.textContent = t; }, [t]);
  useEffect(() => { // "Next" on a phone keyboard moves on instead of breaking the line
    const el = ref.current;
    const stop = (e) => { if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") { e.preventDefault(); el.dispatchEvent(new CustomEvent("spot:next", { bubbles: true })); } };
    el.addEventListener("beforeinput", stop);
    return () => el.removeEventListener("beforeinput", stop);
  }, []);
  const paste = (e) => {
    e.preventDefault();
    const got = e.clipboardData.getData("text/plain").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (onLines && got.length > 1) onLines(got); else document.execCommand("insertText", false, got.join(" "));
  };
  return <span ref={ref} className={"w" + (cell ? " is-cell" : "") + (low ? " is-low" : "")} role="textbox" contentEditable suppressContentEditableWarning tabIndex={0} spellCheck={!kind} data-spot="" data-w={text(t)} data-ph={ph} data-row={row} data-bad={bad || undefined} aria-label={label} aria-invalid={Boolean(bad)}
    inputMode={kind === "mark" ? "numeric" : kind === "money" ? "decimal" : kind === "tel" ? "tel" : undefined} enterKeyHint="next" onPaste={paste} onDrop={(e) => e.preventDefault()} onInput={(e) => onChange(e.currentTarget.textContent)} />;
}

/** A longer piece, over several lines: the body of a letter, the exam rules. */
function Tell({ value = "", onChange, label, ph = label }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const el = ref.current; el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; });
  return <textarea ref={ref} className="w is-long" rows={1} data-spot="" data-w={text(value)} aria-label={label} placeholder={ph} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

/** A date, a time or a choice: the phone's own picker, laid invisibly over the words. */
function Pick({ value, onChange, label, ph = label, type, options, show, row, cell }) {
  const said = value ? show(value) : "";
  const open = (e) => { try { e.currentTarget.showPicker?.(); } catch { /* the phone opens it by itself */ } };
  const common = { "data-spot": "", "data-row": row, "aria-label": label, value: value || "", onChange: (e) => onChange(e.target.value) };
  return (
    <span className={"w is-pick" + (cell ? " is-cell" : "")} data-w={said}>{said || <i>{ph}</i>}
      {options ? <select {...common}><option value="">{ph}</option>{options.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select> : <input type={type} onClick={open} {...common} />}
    </span>
  );
}

function PhotoSpot({ value, onChange }) {
  const [err, setErr] = useState("");
  const pick = async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; try { onChange(await shrinkImage(file, 480, 0.8)); setErr(""); } catch (e2) { setErr(e2.message); } };
  return <span className="idcard-p w is-photo" data-w="">{value ? <img src={value} alt="" /> : <i>{err || "Tap to add a photo"}</i>}<input type="file" accept="image/*" aria-label="Photo" data-spot="" data-row={value ? "photo" : undefined} onChange={pick} /></span>;
}

// ── Finding a place in what was typed: "subjects.2" is the third subject, "years.0.subjects.2" the third in the first year. ──
const change = (o, path, fn) => {
  if (!path.length) return fn(o);
  const [k, ...rest] = path, next = Array.isArray(o) ? o.slice() : { ...o };
  next[k] = change(next[k], rest, fn);
  return next;
};
const without = (v, row) => { const path = row.split("."), i = Number(path.pop()); return change(v, path, (xs) => xs.filter((_, k) => k !== i)); };

/** The page from pageFrom with a spot in every place that can be typed. */
function spotsPage(type, v, set, school, page, actions) {
  const uni = school.kind === "university", w = words(school.kind);
  const put = (path, x) => set((o) => change(o, path, () => x));
  // Makers of spots for one place: top("name", …) for the paper itself, or a line of a list.
  const at = (path, from, row) => ({
    say: (k, label, more) => <Say label={label} value={from[k]} onChange={(x) => put([...path, k], x)} row={row} {...more} />,
    pick: (k, label, more) => <Pick label={label} value={from[k]} onChange={(x) => put([...path, k], x)} row={row} {...more} />,
    date: (k, label, more) => <Pick label={label} type="date" show={longDate} value={from[k]} onChange={(x) => put([...path, k], x)} row={row} {...more} />,
    time: (k, label) => <Pick label={label} type="time" show={(x) => x} value={from[k]} onChange={(x) => put([...path, k], x)} row={row} />,
  });
  const top = at([], v);
  const line = (path, i) => { const full = [...path, i]; return at(full, full.reduce((o, k) => o[k], v), full.join(".")); };
  const add = (path, label, rows = [{}]) => <button type="button" className="w-add" onClick={() => actions.add(path, rows)}>+ {label}</button>;
  const cell = { cell: true }, mk = { cell: true, kind: "mark", ph: "" }, cash = { kind: "money", ph: "0.00" };
  const low = (x) => mark(x) != null && mark(x) < school.pass_mark;
  const more = (k, label) => <Tell label={label} value={v[k]} onChange={(x) => put([k], x)} />;

  const name = top.say("name", "Student's name"), no = top.say("no", "Number"), cls = { ...page.cls, name: top.say("cls", w.Class), year: top.say("year", "School year") };
  const SEX = [["f", "Female"], ["m", "Male"]], sexOf = (x) => SEX.find(([id]) => id === x)?.[1];
  const st = {
    ...page.st, typed: text(v.name), name, student_no: no, dob: top.date("dob", "Date of birth"), admitted_on: top.date("admitted", type === "transcript" ? "Date admitted" : "Date they joined"),
    guardian: top.say("guardian", "Parent or guardian"), guardian_phone: top.say("phone", "Emergency phone", { kind: "tel", ph: "Phone" }),
    sex: top.pick("gender", "Gender", { options: SEX, show: sexOf }), first: text(v.name).split(/\s+/)[0] || SHORT,
    pronoun: (word) => <Pick label="Boy or girl" value={v.gender || "none"} options={SEX} show={() => word} onChange={(x) => put(["gender"], x === "none" ? "" : x)} />,
  };
  const exam = { ...page.d.exam, name: top.say("exam", "Name of the exam"), rules: type === "exam_timetable" ? more("rules", "Exam rules, one on each line") : "" };
  const papers = () => (v.papers || []).map((_, i) => { const r = line(["papers"], i); return { ...page.d.papers[i], day: r.date("day", "Day"), starts: r.time("starts", "Starts"), ends: r.time("ends", "Ends"), what: r.say("what", w.Subject), room: r.say("room", "Room", cell), invigilator: r.say("invigilator", "Invigilator", cell) }; });
  const p = { ...page, st, cls, d: { ...page.d }, extra: { ...page.extra } }, d = p.d;
  const people = () => (v.people || []).map((x, i) => {
    const r = line(["people"], i);
    return { ...x, id: "p" + i, name: r.say("name", `Name ${i + 1}`, { cell: true, ph: i ? "" : "Tap and type a name", onLines: (got) => actions.names(i, got) }), student_no: r.say("no", `Number ${i + 1}`, { cell: true, ph: "" }), gender: r.pick("gender", `Sex ${i + 1}`, { cell: true, ph: "", options: SEX, show: (g) => g.toUpperCase() }) };
  });
  switch (type) {
    case "report_card":
      d.groups = page.d.groups.map((g) => ({ ...g, rows: g.rows.map((row, i) => {
        const r = line(["subjects"], i), cells = { credits: r.say("credits", "Credits", { cell: true, kind: "money", ph: "" }) };
        row.arr.forEach((_, k) => { const m = "m" + (k + 1); cells[k + 1] = r.say(m, `${uni ? ["Coursework", "Midterm", "Final exam"][k] : ["1st period", "2nd period", "3rd period", "1st exam", "4th period", "5th period", "6th period", "2nd exam"][k]}, ${text(v.subjects[i].name) || w.Subject}`, { ...mk, low: low(v.subjects[i][m]) }); });
        return { ...row, cells, subject: { ...row.subject, name: r.say("name", w.Subject, cell) } };
      }) }));
      d.more = add(["subjects"], `Add a ${w.subject}`, [uni ? { credits: "3" } : {}]);
      d.days = { p: top.say("p", "Days present", { kind: "money", ph: "0" }), a: top.say("a", "Days absent", { kind: "money", ph: "0" }), l: top.say("l", "Times late", { kind: "money", ph: "0" }) };
      break;
    case "transcript":
      d.groups = page.d.groups.map((g, n) => {
        const y = page.d.groups.length - 1 - n, r = line(["years"], y); // printed last one first
        return { ...g, name: r.say("cls", w.Class), year: r.say("year", "School year"), more: add(["years", y, "subjects"], `Add a ${w.subject}`, [uni ? { credits: "3" } : {}]), rows: g.rows.map((row, i) => {
          const c = line(["years", y, "subjects"], i), src = v.years[y].subjects[i], about = text(src.name) || w.Subject;
          return { ...row, subject: { ...row.subject, name: c.say("name", w.Subject, cell) }, cells: uni ? { credits: c.say("credits", "Credits", { cell: true, kind: "money", ph: "" }), year: c.say("m1", "Mark, " + about, { ...mk, low: low(src.m1) }) }
            : { s1: c.say("m1", "Semester 1, " + about, { ...mk, low: low(src.m1) }), s2: c.say("m2", "Semester 2, " + about, { ...mk, low: low(src.m2) }) } };
        }) };
      });
      d.more = add(["years"], "Add another year", [{ subjects: (v.years?.at(-1)?.subjects || []).map((x) => ({ name: x.name, ...(uni ? { credits: x.credits } : {}) })) }]);
      break;
    case "id_card": d.photo = <PhotoSpot value={v.photo} onChange={(x) => put(["photo"], x)} />; break;
    case "testimonial": p.extra.remark = top.say("remark", "What to say about the student", { ph: "is hardworking, respectful and of good character" }); break;
    case "completion": p.extra = { programme: top.say("programme", "What was completed", { ph: uni ? "the prescribed course of study" : "Senior High School" }), date: top.date("date", "Date of completion") }; break;
    case "notice": p.extra = { subject: top.say("subject", "Subject of the letter"), body: more("body", "Write your message here") }; break;
    case "fee_statement":
      d.year = cls.year;
      d.sum = { ...page.d.sum,
        lines: (v.billed || []).map((_, i) => { const r = line(["billed"], i); return { name: r.say("name", "What for", cell), amount: r.say("amount", "Amount", cash) }; }),
        paid: (v.paid || []).map((_, i) => { const r = line(["paid"], i); return { id: "f" + i, paid_on: r.date("date", "Date"), receipt_no: r.say("receipt", "Number"), method: r.say("method", "Paid by", { ph: "Cash" }), amount: r.say("amount", "Amount", cash) }; }) };
      d.more = { billed: add(["billed"], "Add a charge"), paid: add(["paid"], "Add a payment") };
      break;
    case "class_list": d.students = people(); d.more = add(["people"], "Add 5 more lines", empties(5)); break;
    case "timetable": {
      const slots = v.slots || [];
      d.slots = slots.map((s, i) => { const r = line(["slots"], i); return { ...page.d.slots[i], starts: r.time("starts", "Starts"), ends: r.time("ends", "Ends"), label: r.say("what", w.Subject, cell), more: add(["slots"], `Add a lesson on ${DAYS[s.dow - 1]}`, [{ dow: s.dow }]) }; });
      const left = DAYS.map((n, i) => [n, i + 1]).filter(([, dow]) => !slots.some((s) => Number(s.dow) === dow));
      d.more = <p className="w-days">{left.map(([n, dow]) => <span key={dow}>{add(["slots"], `Add ${n}`, [{ dow }, { dow }])}</span>)}</p>;
      break;
    }
    case "receipt":
      p.d = { ...d, student: st, balance: top.say("balance", "Balance still owed", cash), by: top.say("by", "Name"),
        payment: { ...d.payment, paid_on: top.date("date", "Date"), amount: top.say("amount", "Amount received", cash), method: top.say("method", "Paid by", { ph: "Cash" }), reference: top.say("reference", "Reference"), note: top.say("note", "What it is for", { ph: "School fees" }) } };
      break;
    case "payslip":
      p.d = { staff: { name: top.say("name", "Staff member's name"), title: top.say("title", "Position"), department: top.say("department", "Department"), employee_no: no },
        slip: { month: top.pick("month", "Pay month", { type: "month", show: (m) => (/^\d{4}-\d{2}$/.test(m) ? new Date(m + "-01T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : m) }), paid_on: top.date("date", "Paid on"), gross: top.say("gross", "Gross pay", cash), deductions: top.say("deductions", "Deductions", cash), note: top.say("note", "What for"),
          net: page.d.slip.net ?? page.d.slip.gross - page.d.slip.deductions } };
      break;
    case "exam_card":
      p.d = { exam, papers: papers(), photos: { w: <PhotoSpot value={v.photo} onChange={(x) => put(["photo"], x)} /> }, seats: { w: { room: top.say("room", "Room"), seat: top.say("seat", "Seat", { ph: "No." }) } }, more: add(["papers"], "Add a paper") };
      break;
    case "exam_timetable": p.d = { exam, papers: papers(), more: add(["papers"], "Add a paper") }; break;
    case "seating_list":
      p.d = { ...d, exam, more: add(["people"], "Add 5 more seats", empties(5)), room: { name: top.say("room", "Room"),
        list: people().map((student, i) => ({ student, seat: i + 1, className: line(["people"], i).say("cls", `${w.Class} ${i + 1}`, { cell: true, ph: text(v.people[i].name) ? classAt(v.people, i) : "" }) })) } };
      break;
    default: break;
  }
  if (LETTERS.includes(type)) {
    const own = v.words != null;
    p.extra.words = own ? more("words", "The letter") : undefined;
    p.extra.more = <button type="button" className="w-add" onClick={own ? () => put(["words"], null) : actions.reword}>{own ? "Go back to the standard wording" : "Change the wording of this letter"}</button>;
  }
  return p;
}

// ── Saving what was typed ──
// Every change is kept on this phone at once, and a moment later in the person's own row of public.paper_drafts, so they can
// carry on where they stopped: later, after signing out, or on another phone. Only that person can read it. Signing out
// wipes the phone's copy (forgetAll in db.js).
/** What was typed on one kind of paper: [values, setValues, clear, saved]. saved = "" (nothing typed) | "saving" | "saved" | "phone" (no signal: kept on this phone). */
export function useWriting(type, school, yearName) {
  const { me } = useSchool();
  const key = draftKey(school, type);
  const [first] = useState(() => readDraft(key));
  const [v, setV] = useState(() => ({ ...startFor(type, school, yearName), ...first?.v }));
  const [saved, setSaved] = useState(first ? (first.sent ? "saved" : "phone") : "");
  const now = useRef(first); // the latest { v, at, sent }, or null while nothing is typed
  const timer = useRef(0), live = useRef(true);
  const mine = (q) => q.eq("school_id", school.id).eq("user_id", me.id).eq("type", type);
  const keep = () => { try { localStorage.setItem(key, JSON.stringify(now.current)); return true; } catch { return false; } };
  const send = async () => {
    clearTimeout(timer.current); timer.current = 0;
    const d = now.current;
    if (!d || d.sent) return;
    try {
      await run(from("paper_drafts").upsert({ school_id: school.id, user_id: me.id, type, data: { v: d.v, at: d.at } }, { onConflict: "school_id,user_id,type" }));
      if (now.current !== d) return; // typed more meanwhile: the next save has it
      now.current = { ...d, sent: true }; keep();
      if (live.current) setSaved("saved");
    } catch { if (live.current && now.current === d) setSaved("phone"); }
  };
  const sendRef = useRef(send); sendRef.current = send;
  const set = (next) => setV((o) => {
    const n = typeof next === "function" ? next(o) : next;
    now.current = { v: n, at: Date.now() };
    return n;
  });
  useEffect(() => { // runs after each change is drawn
    if (!now.current || now.current.v !== v || now.current.sent) return;
    keep(); setSaved("saving");
    clearTimeout(timer.current); timer.current = setTimeout(() => sendRef.current(), 1200);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    live.current = true;
    // A newer copy from another phone wins, unless something was typed here since this page opened.
    const before = now.current;
    run(mine(from("paper_drafts").select("data"))).then((rows) => {
      const d = rows[0]?.data;
      if (!live.current || now.current !== before) return;
      if (d?.v && (!before || d.at > before.at)) { now.current = { ...d, sent: true }; keep(); setV({ ...startFor(type, school, yearName), ...d.v }); setSaved("saved"); } else if (before && !before.sent) sendRef.current();
    }).catch(() => { /* no signal: the phone's copy is used */ });
    const leave = () => { if (document.visibilityState !== "visible") sendRef.current(); };
    const back = () => sendRef.current();
    document.addEventListener("visibilitychange", leave); window.addEventListener("online", back);
    return () => { live.current = false; document.removeEventListener("visibilitychange", leave); window.removeEventListener("online", back); sendRef.current(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => {
    clearTimeout(timer.current); now.current = null; setSaved("");
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    run(mine(from("paper_drafts").delete())).catch(() => {});
    setV(startFor(type, school, yearName));
  };
  return [v, set, clear, saved];
}

// How big a paper is drawn while typing, so its small print can be read and tapped on a phone.
const READABLE = { id_card: 1.7, exam_card: 1.25 };
const hold = (e) => e.preventDefault(); // tapping a button in the bar must not close the keyboard

/**
 * The paper itself, ready to type on. The whole page shows first; tapping it comes in close and puts the cursor in the
 * nearest spot. The bar on top says which spot this is and moves to the next one. `page` = the chosen { design, color }.
 */
export function WritePaper({ type, school, page: look, v, set, clear, saved, onLogo, more, children }) {
  const page = { ...pageFrom(type, v, school), ...look };
  const [w, h] = sizeOf(type, look.design);
  const outer = useRef(null), paper = useRef(null), aim = useRef(null);
  const [avail, setAvail] = useState(0);
  const [tall, setTall] = useState(h);
  const [near, setNear] = useState(false);
  const [on, setOn] = useState(null); // the spot being typed in: { el, label, row }
  const [undo, setUndo] = useState(null);
  const [sure, setSure] = useState(false);
  const [job, setJob] = useState(null);
  const big = READABLE[type] || 1.05;
  const fit = Math.min((avail || 1) / w, big);
  const scale = near ? big : fit;
  const official = DOC_TYPES.find((t) => t.id === type)?.official;

  useLayoutEffect(() => {
    const measure = () => { setAvail(outer.current.clientWidth); setTall(paper.current.offsetHeight); };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(outer.current); ro.observe(paper.current);
    return () => ro.disconnect();
  }, [w]);
  // After coming in close, bring the spot (or the place that was tapped) to the middle.
  useLayoutEffect(() => {
    const a = aim.current; aim.current = null;
    if (!a) return;
    if (a.el) a.el.scrollIntoView({ block: "center", inline: a.el.getBoundingClientRect().width > outer.current.clientWidth - 40 ? "start" : "center" });
    else { outer.current.scrollLeft = a.x * scale - outer.current.clientWidth / 2; window.scrollBy(0, a.y * (scale - a.from)); }
  });

  const spots = () => [...paper.current.querySelectorAll("[data-spot]")];
  const step = (n) => { const all = spots(), i = all.indexOf(on?.el); focusSpot(all[i < 0 ? 0 : Math.min(all.length - 1, Math.max(0, i + n))]); };
  function focused(e) {
    const el = e.target.closest?.("[data-spot]");
    if (!el) return;
    setOn({ el, label: el.getAttribute("aria-label"), row: el.dataset.row }); setUndo(null);
    if (!near && fit < big * 0.85) { aim.current = { el }; setNear(true); } else if (near) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function tapped(e) {
    if (e.target.closest("[data-spot], button, a, label")) return;
    let best = null, dist = near ? 28 : 60;
    for (const el of spots()) {
      const b = el.getBoundingClientRect();
      const far = Math.hypot(Math.max(b.left - e.clientX, 0, e.clientX - b.right), Math.max(b.top - e.clientY, 0, e.clientY - b.bottom));
      if (far < dist) { dist = far; best = el; }
    }
    if (best) return focusSpot(best);
    if (near || fit >= big * 0.85) return;
    const b = paper.current.getBoundingClientRect();
    aim.current = { x: (e.clientX - b.left) / fit, y: (e.clientY - b.top) / fit, from: fit }; setNear(true);
  }
  const actions = {
    add: (path, rows) => {
      const n = path.reduce((o, k) => o?.[k], v)?.length || 0;
      flushSync(() => set((o) => change(o, path, (xs = []) => [...xs, ...rows])));
      focusSpot(paper.current.querySelector(`[data-row="${[...path, n].join(".")}"]`));
    },
    // A list pasted into one name fills the lines below it, one name on each.
    names: (i, got) => set((o) => { const people = o.people.slice(); got.forEach((g, k) => { const [name, ...no] = g.split(/[,\t]/); people[i + k] = { ...people[i + k], name: name.trim(), ...(no.length ? { no: no.join(" ").trim() } : {}) }; }); return { ...o, people }; }),
    reword: () => {
      const body = paper.current.querySelector(".doc-body").cloneNode(true);
      body.querySelectorAll("[data-w]").forEach((x) => x.replaceWith(x.dataset.w || SHORT));
      set((o) => ({ ...o, words: [...body.querySelectorAll("p:not(.doc-date)")].map((x) => x.textContent).join("\n\n") }));
    },
  };
  function remove() {
    setUndo(v); setOn(null); document.activeElement?.blur?.();
    set(on.row === "photo" ? { ...v, photo: "" } : without(v, on.row));
  }
  const away = () => { document.activeElement?.blur?.(); setOn(null); setNear(false); outer.current.scrollIntoView({ block: "start" }); };

  // The phone keyboard's "next" key comes up from the spots as this event.
  const stepRef = useRef(step); stepRef.current = step;
  useEffect(() => { const el = paper.current, next = () => stepRef.current(1); el.addEventListener("spot:next", next); return () => el.removeEventListener("spot:next", next); }, []);

  return (
    <>
      <div className="wbar" role="toolbar" aria-label="Writing on this paper">
        {on ? (
          <>
            <button type="button" aria-label="Back to the spot before" onMouseDown={hold} onClick={() => step(-1)}>‹</button>
            <button type="button" aria-label="Go to the next spot" onMouseDown={hold} onClick={() => step(1)}>›</button>
          </>
        ) : null}
        <span className="wbar-t" role="status">{undo ? "Removed." : on ? on.label : saved ? "Tap anywhere to carry on" : "Tap the paper and type"}</span>
        {saved && !undo ? <span className="wbar-s">{{ saving: "Saving…", saved: "Saved ✓", phone: "Saved on this phone" }[saved]}</span> : null}
        {undo ? <button type="button" onClick={() => { set(undo); setUndo(null); }}>Undo</button> : on?.row ? <button type="button" onMouseDown={hold} onClick={remove}>{on.row === "photo" ? "Remove photo" : /^years\.\d+$/.test(on.row) ? "Remove year" : "Remove"}</button> : null}
        {near ? <button type="button" aria-label="Whole page" onClick={away}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3" /></svg></button> : null}
      </div>
      <div className={"wdesk" + (isCard(type) ? " is-card" : "")}>
        <div ref={outer} className="wdesk-in" onClick={tapped} onFocus={focused}>
          <div className="wsize" style={{ width: w * scale, height: tall * scale }}>
            <div ref={paper} className="wpaper" style={{ width: w, transform: `scale(${scale})` }}><LogoCtx.Provider value={onLogo}><DocPage school={school} page={{ ...spotsPage(type, v, set, school, page, actions), ...look }} /></LogoCtx.Provider></div>
          </div>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn pri" onClick={() => setJob({ id: Date.now(), page })}>Print or save as PDF</button>
        {sure ? <><button type="button" className="btn bad" onClick={() => { clear(); setSure(false); away(); }}>Yes, wipe the paper clean</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></>
          : <button type="button" className="btn" onClick={() => setSure(true)}>Start again</button>}
        {more}
      </div>
      {children}
      <p className="note gap-top">Anything you leave empty prints as a blank to fill in with a pen. What you type saves by itself, so you can leave and carry on later. Only you see it, and it does not change the school's records.
        {type === "receipt" ? <> So this receipt gets no number and is not counted in Fees: to record a payment, use <a href="#/fees/payments">Fees › Payments</a>.</> : official ? " For a paper with a check code that can be confirmed online, use “Fill in from school records”." : ""}</p>
      {job ? <PrintJob key={job.id} school={school} pages={[job.page]} /> : null}
    </>
  );
}
