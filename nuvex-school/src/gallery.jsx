// The template gallery: every paper the school can print, shown as a small picture of the real thing, filled in
// with made-up sample details in this school's own name, logo, colour and letters. Used on Home and the Templates tab.
import { useEffect, useMemo, useRef, useState } from "react";
import { DOC_TYPES, DocPage, docName } from "./docs.jsx";
import { averages, gpa } from "./grades.js";
import { colorFor, COLORS, DESIGNS, designFor, paperColors, uprightCard } from "./designs.js";

// What each template is, where tapping it goes, and who may use it.
// "make" templates open the template maker; the others are printed from the screen where their data lives.
const EXTRA = [
  { id: "receipt", name: "Receipt", help: "Proof of a fee payment, with the balance still owed.", go: "fees/payments", roles: ["admin", "bursar", "registrar"] },
  { id: "payslip", name: "Payslip", help: "Monthly pay with deductions.", go: "staff/payroll", roles: ["admin", "bursar"] },
  { id: "exam_card", name: "Exam card", help: "Photo, seat and papers for each student.", go: "exams", roles: ["admin", "registrar", "teacher"] },
  { id: "exam_timetable", name: "Exam timetable", help: "Every paper for one class, with rooms and times.", go: "exams", roles: ["admin", "registrar", "teacher"] },
  { id: "seating_list", name: "Seating list", help: "Who sits where in each exam room, with signatures.", go: "exams", roles: ["admin", "registrar", "teacher"] },
];

export const CATEGORIES = [
  { id: "results", name: "Results", color: "#f2d675", ids: ["report_card", "transcript"] },
  { id: "letters", name: "Letters", color: "#f0b9b4", ids: ["admission", "transfer", "testimonial", "notice"] },
  { id: "certificates", name: "Certificates", color: "#e2c391", ids: ["completion", "enrollment"] },
  { id: "cards", name: "Cards", color: "#a9cfe0", ids: ["id_card", "exam_card"] },
  { id: "money", name: "Money", color: "#b4d6a4", ids: ["receipt", "fee_statement", "payslip"] },
  { id: "class", name: "Class sheets", color: "#f3c48a", ids: ["class_list", "timetable", "clearance"] },
  { id: "exams", name: "Exams", color: "#cfc6de", ids: ["exam_timetable", "seating_list", "exam_card"] },
];

// Templates shown first for each role, in order.
const PICKS = {
  admin: ["report_card", "admission", "id_card", "completion", "transcript", "receipt", "enrollment", "notice"],
  registrar: ["report_card", "transcript", "admission", "id_card", "enrollment", "completion", "transfer", "class_list"],
  teacher: ["report_card", "class_list", "notice", "timetable", "exam_card", "id_card"],
  bursar: ["receipt", "fee_statement", "payslip", "clearance"],
  librarian: ["id_card", "clearance", "class_list"],
  nurse: ["id_card", "class_list"],
};

/** Every template this person may use: { id, name, help, href, official, go? }. Each opens its own page with its
 *  15 designs; `go` is where a template that isn't filled in on that page gets printed. */
export function templatesFor(school, role) {
  const canIssue = ["admin", "registrar", "bursar", "teacher"].includes(role);
  const made = DOC_TYPES.filter((t) => (!t.roles || t.roles.includes(role)) && (!t.official || canIssue))
    .map((t) => ({ id: t.id, name: docName(t.id, school.kind), help: t.help, official: t.official, href: "#/documents/" + t.id }));
  const other = EXTRA.filter((t) => t.roles.includes(role)).map((t) => ({ ...t, href: "#/documents/" + t.id }));
  return [...made, ...other];
}
export function picksFor(list, role) {
  const order = PICKS[role] || PICKS.teacher;
  return order.map((id) => list.find((t) => t.id === id)).filter(Boolean);
}

// The look each template is pictured in while browsing, until the school saves its own: [design, colour]. Different for
// every template, so the shelf shows what is possible, and chosen to suit the paper.
const SHOW = {
  report_card: [12, 0], transcript: [5, 4], id_card: [9, 0], enrollment: [2, 3], admission: [13, 0], transfer: [10, 0],
  testimonial: [1, 7], completion: [8, 0], fee_statement: [14, 1], clearance: [6, 4], class_list: [7, 0], timetable: [3, 11],
  notice: [11, 0], receipt: [4, 0], payslip: [5, 12], exam_card: [11, 1], exam_timetable: [3, 2], seating_list: [7, 9],
};
/** What to picture a template in: the school's saved design and colour if it has any, else one from `show`. */
function lookFor(school, type, show = SHOW[type]) {
  const own = school?.doc_designs || {};
  if (!show || own[type] != null || own[type + "_color"] != null) return { design: designFor(school, type), color: colorFor(school, type), saved: true };
  return { design: show[0], color: show[1] };
}

// Papers shown on the sign-in page, before there is a real school to draw them for.
export const SAMPLE_SCHOOL = { name: "Your School", motto: "Your motto here", address: "Your town", phone: "0770 000 000", kind: "high", theme: 2, currency: "USD", code: "your-school" };

// ── Sample details: made up, never a real student. ──
const NAMES = ["Musu Kollie", "Emmanuel Doe", "Fatu Sirleaf", "Prince Johnson", "Comfort Weah", "Joseph Sumo", "Hawa Kamara", "Samuel Toe", "Grace Flomo", "Moses Kpoto", "Esther Barclay", "Daniel Nyuma"];
function sample(type, school, yearName) {
  const uni = school.kind === "university";
  const year = yearName || "2026/2027";
  const st = { id: "s0", name: NAMES[0], student_no: "26-0142", gender: "f", dob: "2009-03-14", admitted_on: "2023-09-04", status: "active", class_id: "c", guardian: "Mrs. Comfort Kollie", guardian_phone: "0777 123 456" };
  const cls = { id: "c", name: uni ? "BSc Computer Science" : "Grade 10A", year };
  const subjects = (uni ? ["English Composition", "College Algebra", "Introduction to Computing", "General Biology", "Statistics"] : ["Mathematics", "English", "Biology", "Chemistry", "Geography", "History", "Civics", "French"])
    .map((name, i) => ({ id: "su" + i, name, credits: 3, position: i }));
  const marks = (i, shift = 0) => (uni ? [78 + ((i * 7) % 15), 72 + ((i * 5) % 20), 80 + ((i * 3) % 14)] : Array.from({ length: 8 }, (_, k) => 68 + ((i * 7 + k * 5 + shift) % 28)));
  const group = (name, yr, shift) => {
    const rows = subjects.map((s, i) => { const arr = marks(i, shift); return { subject: s, arr, avg: averages(arr, school.kind) }; });
    return { classId: shift ? "c" + shift : "c", name, year: yr, rows, gpa: gpa(rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits }))) };
  };
  const papers = subjects.slice(0, 5).map((s, i) => ({ id: "p" + i, class_id: "c", day: `2027-01-${String(11 + i).padStart(2, "0")}`, starts: "08:30:00", ends: "10:30:00", what: s.name, room: "Hall A", invigilator: NAMES[5 + i], className: cls.name }));
  const exam = { name: uni ? "First semester finals" : "First semester exam", starts: "2027-01-11", ends: "2027-01-15", rules: "Arrive 20 minutes early.\nNo phones in the exam hall." };
  const students = NAMES.map((name, i) => ({ id: "s" + i, name, student_no: `26-${String(142 + i * 7).padStart(4, "0")}`, gender: i % 2 ? "m" : "f" }));
  switch (type) {
    case "report_card": return { st, cls, d: { groups: [group(cls.name, year, 0)], att: { p: 84, a: 3, l: 2, e: 1 } } };
    case "transcript": return { st, cls, d: { groups: [group(cls.name, year, 0), group(uni ? "Year 1" : "Grade 9A", "2025/2026", 9)] } };
    case "id_card": return { st, cls, d: { photo: "" } };
    case "enrollment": case "admission": case "transfer": case "clearance": return { st, cls, d: {} };
    case "testimonial": return { st, cls, d: {}, extra: { remark: "is hardworking, respectful and a good friend to others" } };
    case "completion": return { st, cls, d: {}, extra: { programme: uni ? "Bachelor of Science in Computer Science" : "Senior High School", date: "2027-07-02" } };
    case "fee_statement": return { st, cls, d: { year, sum: { lines: [{ name: "Tuition", amount: 300 }, { name: "Registration", amount: 25 }, { name: "Uniform", amount: 35 }], adj: [], billed: 360, paid: [{ id: "x1", paid_on: "2026-09-08", receipt_no: 1042, method: "Mobile money", amount: 200 }, { id: "x2", paid_on: "2026-11-03", receipt_no: 1178, method: "Cash", amount: 100 }], paidSum: 300, balance: 60 } } };
    case "class_list": return { cls, d: { students } };
    case "timetable": return { cls, d: { subjects, slots: [1, 2, 3, 4, 5].flatMap((dow) => [0, 1, 2, 3].map((k) => ({ id: `t${dow}${k}`, dow, starts: `${String(8 + k).padStart(2, "0")}:00:00`, ends: `${String(8 + k).padStart(2, "0")}:50:00`, subject_id: subjects[(dow + k) % subjects.length].id }))) } };
    case "notice": return { cls, d: {}, extra: { subject: "Parent-teacher meeting", body: "We invite you to a meeting with your child's teachers on Saturday at 10 am in the school hall.\nWe will talk about the first semester results and the exams ahead." } };
    case "receipt": return { d: { payment: { receipt_no: 1178, paid_on: "2026-11-03", amount: 100, method: "Mobile money", reference: "MM-88213", voided: false }, student: st, year, balance: 60, by: "Bursar" } };
    case "payslip": return { d: { slip: { month: "2026-11-01", gross: 350, deductions: 25, note: "Income tax", paid_on: "2026-11-28" }, staff: { name: NAMES[5], title: "Teacher", department: "Sciences", employee_no: "T-014" } } };
    case "exam_card": return { st, cls, d: { exam, papers, seats: { s0: { room: "Hall A", seat: 12 } }, cleared: true } };
    case "exam_timetable": return { cls, d: { exam, papers } };
    case "seating_list": return { d: { exam, room: { name: "Hall A", seats: 60, list: students.slice(0, 10).map((s, i) => ({ student: s, seat: i + 1, className: cls.name })) } } };
    default: return null;
  }
}

// Natural size of each kind of page in CSS pixels (96 per inch).
const SIZE = { a4: [794, 1123], wide: [1123, 794], card: [325, 204], excard: [673, 500] };
const sizeOf = (type, design) => (type === "completion" ? SIZE.wide : type === "id_card" ? (uprightCard(design) ? [SIZE.card[1], SIZE.card[0]] : SIZE.card) : type === "exam_card" ? SIZE.excard : SIZE.a4);
const isCard = (type) => type === "id_card" || type === "exam_card";

/**
 * A picture of a template filled in with sample details, as wide as the space it is given. It is drawn only once it
 * comes near the screen, so a page full of templates stays quick on a cheap phone.
 */
export function Thumb({ school, type, yearName, design, color }) {
  const d = designFor(school, type, design), c = colorFor(school, type, color);
  const [w, h] = sizeOf(type, d);
  const ref = useRef(null);
  const [box, setBox] = useState(0); // measured width in pixels; 0 = not drawn yet
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setBox(el.clientWidth);
    let ro = null;
    const start = () => { measure(); if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(measure); ro.observe(el); } };
    if (typeof IntersectionObserver === "undefined") { start(); return () => ro?.disconnect(); }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: "300px" });
    io.observe(el);
    return () => { io.disconnect(); ro?.disconnect(); };
  }, []);
  const shown = box > 0;
  const page = useMemo(() => (shown ? sample(type, school, yearName) : null), [shown, type, school, yearName]);
  return (
    <span ref={ref} className={"thumb" + (isCard(type) ? " is-card" : w > h ? " is-wide" : "")} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true">
      {page ? <span className="thumb-in" style={{ width: w, height: h, transform: `scale(${box / w})` }}><DocPage school={school} page={{ type, ...page, design: d, color: c }} /></span> : null}
    </span>
  );
}

/** The paper being written right now, drawn at full width and as tall as it really is (a long list can run past one page). */
export function LivePaper({ school, page, design, color, paperRef }) {
  const [w, h] = sizeOf(page.type, design);
  const ref = useRef(null);
  const [box, setBox] = useState([0, h]); // [width on screen, real height of the paper]
  useEffect(() => {
    const measure = () => setBox([ref.current.clientWidth, paperRef.current.offsetHeight || h]);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current); ro.observe(paperRef.current);
    return () => ro.disconnect();
  }, [h, paperRef]);
  return (
    <span ref={ref} className={"thumb is-live" + (isCard(page.type) ? " is-card" : w > h ? " is-wide" : "")} style={{ height: (box[1] * box[0]) / w }}>
      <span ref={paperRef} className="thumb-in" style={{ width: w, transform: `scale(${box[0] / w})` }}><DocPage school={school} page={{ ...page, design, color: color ?? page.color }} /></span>
    </span>
  );
}

/** The picture of one template; small cards sit on a page-shaped panel so every tile in a row lines up. */
function Pic({ school, type, yearName, design, color }) {
  const pic = <Thumb school={school} type={type} yearName={yearName} design={design} color={color} />;
  return isCard(type) ? <span className="tframe">{pic}</span> : pic;
}

/** A tappable template: the picture, then its name. Tapping it opens the template in the design and colour pictured. */
export function Card({ school, t, yearName, design, color }) {
  const look = design == null ? lookFor(school, t.id) : { design, color: colorFor(school, t.id, color) };
  return (
    <a className="tcard" href={look.saved ? t.href : `#/documents/${t.id}/${look.design}/${look.color}`}>
      <Pic school={school} type={t.id} yearName={yearName} design={look.design} color={look.color} />
      <b>{t.name}</b>
    </a>
  );
}

// Colours for the designs that would otherwise all come out in the school's one colour, side by side on a shelf.
const SHELF_COLORS = { 2: 9, 3: 4, 5: 11, 6: 6, 14: 3 };
/** All 15 designs of one template as a side-scrolling row of links (Home). */
export function DesignShelf({ school, t, yearName }) {
  return (
    <ul className="shelf is-small" role="list" aria-label={`${t.name} designs`}>
      {DESIGNS.map((d) => <li key={d.id}><Card school={school} t={{ ...t, name: d.name }} yearName={yearName} design={d.id} color={school.doc_designs?.[t.id + "_color"] ?? SHELF_COLORS[d.id] ?? 0} /></li>)}
    </ul>
  );
}

/**
 * Choose one of the 15 designs: a grid of pictures, the chosen one ringed. `saved` is the school's design for this
 * kind of paper, marked so people know which one everyone gets by default.
 */
export function DesignPicker({ school, type, yearName, value, saved, color, onChange }) {
  return (
    <ul className="dpick" role="list" aria-label="Designs">
      {DESIGNS.map((d) => (
        <li key={d.id}>
          <button type="button" className={"dpick-b" + (value === d.id ? " is-on" : "")} aria-pressed={value === d.id} onClick={() => onChange(d.id)}>
            <Pic school={school} type={type} yearName={yearName} design={d.id} color={color} />
            <b>{d.name}</b>
            {saved === d.id ? <small>School's design</small> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Choose one of the 15 colours for a design. Each swatch shows the paper with its title colour, bright colour and second
 * ink. `value` = the colour chosen now, `saved` = the school's colour for this kind of paper.
 */
export function ColorPicker({ school, type, design, value, saved, onChange }) {
  const d = designFor(school, type, design), now = colorFor(school, type, value);
  return (
    <ul className="cpick" role="list" aria-label="Colours">
      {COLORS.map((x) => {
        const c = paperColors(school, d, x.id);
        return (
          <li key={x.id}>
            <button type="button" className={"cpick-b" + (now === x.id ? " is-on" : "")} aria-pressed={now === x.id} onClick={() => onChange(x.id)}>
              <span className="cpick-s" style={{ background: c.paper }} aria-hidden="true"><i style={{ background: c.accent }} /><i style={{ background: c.pop }} /><i style={{ background: c.second }} /></span>
              <b>{x.name}</b>
              {saved === x.id ? <small>School's colour</small> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A side-scrolling row of templates, like a shop shelf. */
export function Shelf({ school, list, yearName, label }) {
  return (
    <ul className="shelf" role="list" aria-label={label}>
      {list.map((t) => <li key={t.id}><Card school={school} t={t} yearName={yearName} /></li>)}
    </ul>
  );
}

/** Every template in a grid, two across on a phone. */
export function Grid({ school, list, yearName }) {
  return (
    <ul className="tgrid" role="list">
      {list.map((t) => <li key={t.id}><Card school={school} t={t} yearName={yearName} /></li>)}
    </ul>
  );
}

/** The categories that have at least one template this person may use. */
export function categoriesFor(list) {
  return CATEGORIES.map((c) => ({ ...c, items: c.ids.filter((id) => list.some((t) => t.id === id)) })).filter((c) => c.items.length);
}

const PEEK = [[8, 0], [13, 0], [2, 9], [12, 0], [11, 3], [3, 11], [6, 6]]; // a different look on each category, to show the variety
/** Categories as coloured folders, each with the top of one of its papers sticking out. */
export function CategoryRow({ school, list, yearName }) {
  return (
    <ul className="cats" role="list" aria-label="Template categories">
      {categoriesFor(list).map((c, i) => ({ ...c, look: lookFor(school, c.items[0], PEEK[i % PEEK.length]) })).map((c) => (
        <li key={c.id}><a className="cat" href={"#/documents/c/" + c.id} style={{ "--cat": c.color }}>
          <span className="cat-peek"><Thumb school={school} type={c.items[0]} yearName={yearName} design={c.look.design} color={c.look.color} /></span>
          <b>{c.name}</b>
        </a></li>
      ))}
    </ul>
  );
}

/** Templates whose name, description or category matches what was typed. */
export function searchTemplates(list, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((t) => {
    const hay = [t.name, t.help, ...CATEGORIES.filter((c) => c.ids.includes(t.id)).map((c) => c.name)].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
