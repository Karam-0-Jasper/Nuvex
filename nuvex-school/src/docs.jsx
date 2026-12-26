// Every paper the school prints, as templates that fill themselves in from the database.
// A template gets { school, data } and returns one A4 page (or an ID card). The look follows the school's theme.
import { createContext, isValidElement, useContext, useEffect } from "react";
import { PrintArea } from "./ui.jsx";
import { cellValue, colsFor, columnMean, gpa, isOpen, OPEN_NOTE } from "./grades.js";
import { appUrl, DAYS, GENDER, groupCode, longDate as sayDate, money as sayMoney } from "./util.js";
import { colorFor, DESIGNS, designFor, loadLetters, paperColors, uprightCard } from "./designs.js";
import { Art, Crest } from "./paper-art.jsx";

// Which of the 15 designs (designs.js) the page being drawn uses. Set by DocPage.
const DesignCtx = createContext(0);
// The rest of its look: { color, longName }, the colour set and whether the student's name needs smaller letters.
const LookCtx = createContext({});
// True for a paper typed by hand (write.jsx) instead of filled in from the records.
const WrittenCtx = createContext(false);

// While someone types on a paper (write.jsx), a value can be a spot to type in instead of plain words. Every value goes
// through these, so a spot lands exactly where the words will be printed.
const spot = isValidElement;
const longDate = (x) => (spot(x) ? x : sayDate(x));
const money = (x, cur) => (spot(x) ? x : sayMoney(x, cur));
const hour = (x) => (spot(x) ? x : x.slice(0, 5));
const paras = (x, className) => (spot(x) ? x : (x || "").split(/\n+/).filter((l) => l.trim()).map((l, i) => <p key={i} className={className}>{l}</p>));
const Photo = ({ src }) => (spot(src) ? src : src ? <img className="idcard-p" src={src} alt="" /> : <span className="idcard-p">Photo</span>);

export const DOC_TYPES = [
  { id: "report_card", name: "Report card", uniName: "Grade report", who: "student", official: true, help: "Marks for this year, with averages and attendance." },
  { id: "transcript", name: "Transcript", who: "student", official: true, help: "Every year's marks on one record." },
  { id: "id_card", name: "ID card", who: "student", help: "Wallet-size card with photo. Prints several to a page." },
  { id: "enrollment", name: "Certificate of enrollment", who: "student", official: true, help: "Proof that the student attends this school." },
  { id: "admission", name: "Admission letter", who: "student", official: true, help: "Welcome letter for a newly accepted student." },
  { id: "transfer", name: "Transfer letter", who: "student", official: true, help: "For a student moving to another school." },
  { id: "testimonial", name: "Testimonial", who: "student", official: true, help: "Character and conduct reference.", extra: [{ k: "remark", label: "What to say about the student", type: "textarea", placeholder: "is hardworking, respectful and of good character" }] },
  { id: "completion", name: "Certificate of completion", who: "student", official: true, help: "Diploma-style certificate.", extra: [{ k: "programme", label: "What was completed", placeholder: "Senior High School" }, { k: "date", label: "Date of completion", type: "date" }] },
  { id: "fee_statement", name: "Fee statement", who: "student", roles: ["admin", "bursar", "registrar"], help: "What was billed, what was paid, what is owed." },
  { id: "clearance", name: "Clearance form", who: "student", help: "Sign-off sheet: library, accounts, class sponsor, principal." },
  { id: "class_list", name: "Class list", who: "class", help: "Numbered roster with space for signatures or marks." },
  { id: "timetable", name: "Timetable", who: "class", help: "The class's weekly timetable." },
  { id: "notice", name: "Letter to parents", who: "class", help: "One letter, with a tear-off reply slip, for the whole class.", extra: [{ k: "subject", label: "Subject of the letter", required: true }, { k: "body", label: "Message", type: "textarea", required: true, rows: 6 }] },
];
export const docName = (t, kind) => { const d = DOC_TYPES.find((x) => x.id === t); return d ? (kind === "university" && d.uniName) || d.name : t; };

/** Paper has dark ink on a light page. The colours come from the chosen set, the design, or the school's look. */
function paperStyle(school, design = 0, color = 0) {
  const c = paperColors(school, design, color);
  return { "--doc-accent": c.accent, "--doc-on": c.on, "--doc-tint": c.tint, "--doc-second": c.second, "--doc-pop": c.pop, "--doc-paper": c.paper, fontFamily: (DESIGNS[design] || DESIGNS[0]).font };
}
/** The attributes every paper's outer box gets: its design, that design's colours and letters, and marks for long names
 *  (papers.css sets those in smaller letters). Called while a paper is being drawn, so it can read its look. */
function paperAttrs(school, design) {
  const { color = 0, longName } = useContext(LookCtx);
  return { "data-design": design, "data-color": color, "data-long-school": school.name.length > 30 ? "" : undefined, "data-long-name": longName ? "" : undefined, style: paperStyle(school, design, color) };
}

function Letterhead({ school }) {
  return (
    <header className="doc-head">
      <Crest school={school} />
      <div>
        <strong>{school.name}</strong>
        {school.motto ? <em>{school.motto}</em> : null}
      </div>
      <address>{[school.address, school.phone, school.email].filter(Boolean).map((x) => <span key={x}>{x}</span>)}</address>
    </header>
  );
}

function Foot({ school, issued, signers = [school.head_name ? `${school.head_name}, Head of School` : "Head of School"] }) {
  const written = useContext(WrittenCtx);
  return (
    <footer className="doc-foot">
      <div className="doc-signs">{signers.map((s, i) => <span key={i}><i />{s}</span>)}</div>
      {issued ? (
        <p className="doc-verify">Document no. {issued.serial} · Check code <b>{groupCode(issued.code)}</b><br />To confirm this paper is real, open {appUrl("verify")} and type the code.</p>
      ) : <p className="doc-verify">Printed {longDate(new Date().toLocaleDateString("en-CA"))}{written ? ". Typed in by the school, not taken from its records. No check code." : ""}</p>}
    </footer>
  );
}

function Sheet({ school, title, issued, signers, children, landscape }) {
  const design = useContext(DesignCtx);
  return (
    <article className={"doc" + (landscape ? " is-wide" : "")} {...paperAttrs(school, design)}>
      <Art school={school} design={design} wide={landscape} />
      <Letterhead school={school} />
      {title ? <h1 className="doc-title">{title}</h1> : null}
      <div className="doc-body">{children}</div>
      <Foot school={school} issued={issued} signers={signers} />
    </article>
  );
}

const Facts = ({ rows }) => <dl className="doc-facts">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
const he = (st) => {
  const say = st.gender === "f" ? ["she", "her", "her"] : st.gender === "m" ? ["he", "his", "him"] : ["they", "their", "them"];
  return st.pronoun ? say.map(st.pronoun) : say; // while typing, tapping "their" chooses his or her
};
/** A letter reworded by hand (extra.words) replaces the standard wording. */
const Words = ({ text, more, children }) => <>{text == null ? children : paras(text)}{more}</>;
const todayLong = () => longDate(new Date().toLocaleDateString("en-CA"));

const star = (v, open) => (typeof v === "number" && open ? v + "*" : v ?? "");
function Marks({ rows, kind, pass }) {
  const cols = colsFor(kind);
  const open = rows.some((r) => cols.some((c) => isOpen(c, r.arr, kind)));
  return (
    <>
    <table className="doc-t">
      <thead><tr><th>{kind === "university" ? "Course" : "Subject"}</th>{kind === "university" ? <th>Credits</th> : null}{cols.map((c) => <th key={c.label} className={c.avg ? "is-avg" : ""}>{c.short}</th>)}</tr></thead>
      <tbody>
        {rows.map(({ subject, arr, cells }) => (
          <tr key={subject.id}><th>{subject.name}</th>{kind === "university" ? <td>{cells ? cells.credits : Number(subject.credits)}</td> : null}
            {cols.map((c) => { const v = cells && c.slot ? cells[c.slot] : cellValue(c, arr, kind); return <td key={c.label} className={(c.avg ? "is-avg " : "") + (typeof v === "number" && v < pass ? "is-fail" : "")}>{star(v, isOpen(c, arr, kind))}</td>; })}</tr>
        ))}
        {rows.length > 1 ? (
          <tr className="is-total"><th>Average</th>{kind === "university" ? <td /> : null}
            {cols.map((c) => <td key={c.label} className={c.avg ? "is-avg" : ""}>{columnMean(rows.map((r) => cellValue(c, r.arr, kind))) ?? ""}</td>)}</tr>
        ) : null}
      </tbody>
    </table>
    {open ? <p className="doc-small">{OPEN_NOTE}</p> : null}
    </>
  );
}

const TEMPLATES = {
  report_card({ school, st, cls, d, issued }) {
    const uni = school.kind === "university";
    const g = d.groups.find((x) => x.classId === st.class_id);
    const years = (g?.rows || []).map((r) => r.avg.year).filter((v) => v != null);
    const overall = years.length ? Math.round(years.reduce((a, b) => a + b, 0) / years.length) : null;
    return (
      <Sheet school={school} title={uni ? "Grade Report" : "Report Card"} issued={issued} signers={[uni ? "Registrar" : "Class Sponsor", school.head_name ? `${school.head_name}, Head of School` : "Head of School", uni ? "Student" : "Parent or Guardian"]}>
        <Facts rows={[["Student", st.name], ["Number", st.student_no], [uni ? "Programme" : "Class", cls?.name], ["School year", cls?.year], ["Gender", st.sex || GENDER[st.gender]], ["Date of birth", longDate(st.dob)]]} />
        {g?.rows.length ? <Marks rows={g.rows} kind={school.kind} pass={school.pass_mark} /> : <p>No marks have been entered yet.</p>}
        {d.more}
        <Facts rows={[[uni ? "Total average" : "Year average so far", overall], uni && ["GPA", g?.gpa != null ? g.gpa.toFixed(2) : null], ...(d.days ? [["Days present", d.days.p], ["Days absent", d.days.a], ["Times late", d.days.l]] : d.att ? [["Days present", d.att.p + d.att.l], ["Days absent", d.att.a], ["Times late", d.att.l]] : [])].filter(Boolean).map(([k, v]) => [k, v == null ? "" : spot(v) ? v : String(v)])} />
        <p className="doc-small">Pass mark: {school.pass_mark}. {uni ? "Total = coursework 30% + midterm 30% + final exam 40%. A 90+, B 80+, C 70+, D 60+, F below 60." : "A semester average is the three marking periods and the semester exam, divided by four. Marks below the pass mark are underlined."}</p>
        <div className="doc-lines"><span>Remarks</span><i /><i /></div>
      </Sheet>
    );
  },
  transcript({ school, st, d, issued, written }) {
    const uni = school.kind === "university";
    const all = d.groups.flatMap((g) => g.rows.map((r) => ({ mark: r.avg.year, credits: r.subject.credits })));
    return (
      <Sheet school={school} title="Official Transcript" issued={issued} signers={["Registrar", school.head_name ? `${school.head_name}, Head of School` : "Head of School"]}>
        <Facts rows={[["Student", st.name], ["Number", st.student_no], ["Gender", st.sex || GENDER[st.gender]], ["Date of birth", longDate(st.dob)], ["Admitted", longDate(st.admitted_on)], ["Status", written ? "" : st.status]]} />
        {d.groups.length ? d.groups.slice().reverse().map((g) => (
          <section key={g.classId} className="doc-sec">
            <h2>{g.name} · {g.year}{uni && g.gpa != null ? ` · GPA ${g.gpa.toFixed(2)}` : ""}</h2>
            <table className="doc-t"><thead><tr><th>{uni ? "Course" : "Subject"}</th>{uni ? <th>Credits</th> : <><th>Sem 1</th><th>Sem 2</th></>}<th>{uni ? "Mark" : "Year"}</th>{uni ? <th>Grade</th> : null}</tr></thead>
              <tbody>{g.rows.map((r) => <tr key={r.subject.id}><th>{r.subject.name}</th>{uni ? <td>{r.cells ? r.cells.credits : Number(r.subject.credits)}</td> : <><td>{r.cells?.s1 ?? star(r.avg.s1, r.avg.open?.s1)}</td><td>{r.cells?.s2 ?? star(r.avg.s2, r.avg.open?.s2)}</td></>}<td className="is-avg">{r.cells?.year ?? star(r.avg.year, r.avg.open?.year)}</td>{uni ? <td>{r.avg.letter ?? ""}</td> : null}</tr>)}</tbody></table>
            {g.more}
          </section>
        )) : <p>No marks on record.</p>}
        {d.more}
        {d.groups.some((g) => g.rows.some((r) => r.avg.open?.s1 || r.avg.open?.s2)) ? <p className="doc-small">{OPEN_NOTE}</p> : null}
        {uni && gpa(all) != null ? <p><b>Cumulative GPA: {gpa(all).toFixed(2)}</b></p> : null}
        <p className="doc-small">This transcript is official only with the school's stamp and signature.{written ? "" : " Its check code can be confirmed online."}</p>
      </Sheet>
    );
  },
  id_card({ school, st, cls, d }) {
    const design = useContext(DesignCtx);
    return (
      <article className={"idcard" + (uprightCard(design) ? " is-up" : "")} {...paperAttrs(school, design)}>
        <Art school={school} design={design} card />
        <header><Crest school={school} /><strong>{school.name}</strong></header>
        <div className="idcard-b">
          <Photo src={d.photo} />
          <div>
            <b>{st.name}</b><span className="id-no">{st.student_no}</span>
            <span className="id-cls">{cls?.name}</span><span className="id-yr">{cls?.year}</span>
            {st.guardian_phone ? <span className="id-ice">Emergency {st.guardian_phone}</span> : null}
          </div>
        </div>
        <footer>Student. If found, return to the school{school.phone ? ` or call ${school.phone}` : ""}.</footer>
      </article>
    );
  },
  enrollment({ school, st, cls, issued, extra }) {
    const [, his] = he(st);
    return (
      <Sheet school={school} title="Certificate of Enrollment" issued={issued}>
        <p className="doc-date">{todayLong()}</p><Words text={extra.words} more={extra.more}><p>To whom it may concern,</p>
        <p>This is to certify that <b>{st.name}</b> (student number {st.student_no}){st.dob ? <>, born {longDate(st.dob)},</> : ""} is a registered student of <b>{school.name}</b>{cls ? <>, enrolled in <b>{cls.name}</b> for the {cls.year} school year</> : null}.</p>
        <p>This certificate is issued at {his} request for whatever lawful purpose it may serve.</p></Words>
      </Sheet>
    );
  },
  admission({ school, st, cls, issued, extra }) {
    return (
      <Sheet school={school} title="Letter of Admission" issued={issued}>
        <p className="doc-date">{todayLong()}</p><Words text={extra.words} more={extra.more}><p>Dear {st.name},</p>
        <p>Congratulations. We are pleased to tell you that you have been admitted to <b>{school.name}</b>{cls ? <> in <b>{cls.name}</b> for the {cls.year} school year</> : null}.</p>
        <p>Your student number is <b>{st.student_no}</b>. Please keep it safe: you will use it for fees, report cards and the student portal.</p>
        <p>Please bring this letter with you when you come to register{st.guardian ? <>, together with your parent or guardian, {st.guardian}</> : ""}.</p>
        <p>We look forward to welcoming you.</p></Words>
      </Sheet>
    );
  },
  transfer({ school, st, cls, issued, extra }) {
    const [, his, him] = he(st);
    return (
      <Sheet school={school} title="Transfer Letter" issued={issued}>
        <p className="doc-date">{todayLong()}</p><Words text={extra.words} more={extra.more}><p>To whom it may concern,</p>
        <p>This is to certify that <b>{st.name}</b> (student number {st.student_no}) was a student of <b>{school.name}</b> from {longDate(st.admitted_on)}{cls ? <>, last enrolled in <b>{cls.name}</b> ({cls.year})</> : null}.</p>
        <p>The student is leaving at {his} own request and is free to continue {his} studies at another school. The academic record is attached or available from our office on request.</p>
        <p>We wish {him} every success.</p></Words>
      </Sheet>
    );
  },
  testimonial({ school, st, cls, issued, extra }) {
    const first = st.first ?? st.name.trim().split(/\s+/)[0];
    return (
      <Sheet school={school} title="Testimonial" issued={issued}>
        <p className="doc-date">{todayLong()}</p><Words text={extra.words} more={extra.more}><p>To whom it may concern,</p>
        <p>I am glad to write on behalf of <b>{st.name}</b> (student number {st.student_no}), who {st.status === "active" ? "is" : "was"} a student of <b>{school.name}</b>{cls ? <> in {cls.name}</> : null} since {longDate(st.admitted_on)}.</p>
        <p>During this time, {first} {extra.remark || "has shown good character, respect for others and seriousness about school work"}.</p>
        <p>I recommend {he(st)[2]} without reservation.</p></Words>
      </Sheet>
    );
  },
  completion({ school, st, issued, extra }) {
    return (
      <Sheet school={school} issued={issued} landscape signers={["Registrar", school.head_name ? `${school.head_name}, Head of School` : "Head of School"]}>
        <div className="doc-cert">
          <h1>Certificate of Completion</h1>
          <p>This certifies that</p>
          <h2>{st.name}</h2>
          <p>has successfully completed</p>
          <h3>{extra.programme || (school.kind === "university" ? "the prescribed course of study" : "Senior High School")}</h3>
          <p>at {school.name}{extra.date ? <>, on {longDate(extra.date)}</> : ""}.</p>
        </div>
      </Sheet>
    );
  },
  fee_statement({ school, st, cls, d }) {
    const cur = school.currency;
    return (
      <Sheet school={school} title="Fee Statement" signers={["Bursar"]}>
        <Facts rows={[["Student", st.name], ["Number", st.student_no], ["Class", cls?.name], ["School year", d.year], ["Date", todayLong()]]} />
        <table className="doc-t money"><thead><tr><th>Billed</th><th>Amount</th></tr></thead>
          <tbody>{[...d.sum.lines, ...d.sum.adj].map((l, i) => <tr key={i}><th>{l.name}</th><td>{money(l.amount, cur)}</td></tr>)}
            <tr className="is-total"><th>Total billed</th><td>{money(d.sum.billed, cur)}</td></tr></tbody></table>
        {d.more?.billed}
        <table className="doc-t money"><thead><tr><th>Payments</th><th>Amount</th></tr></thead>
          <tbody>{d.sum.paid.map((p) => <tr key={p.id}><th>{longDate(p.paid_on)} · receipt {p.receipt_no} · {p.method}</th><td>{money(p.amount, cur)}</td></tr>)}
            <tr className="is-total"><th>Total paid</th><td>{money(d.sum.paidSum, cur)}</td></tr></tbody></table>
        {d.more?.paid}
        <p className="doc-big">{d.sum.balance > 0 || typeof d.sum.balance === "string" ? "Balance still owed" : d.sum.balance < 0 ? "Paid ahead" : "Fully paid"}: <b>{money(typeof d.sum.balance === "string" ? d.sum.balance : Math.abs(d.sum.balance), cur)}</b></p>
      </Sheet>
    );
  },
  clearance({ school, st, cls }) {
    return (
      <Sheet school={school} title="Clearance Form" signers={[]}>
        <Facts rows={[["Student", st.name], ["Number", st.student_no], ["Class", cls?.name], ["School year", cls?.year]]} />
        <p>The student named above must be cleared by each office below before leaving the school or collecting documents.</p>
        <table className="doc-t sign"><thead><tr><th>Office</th><th>Owes anything?</th><th>Name and signature</th><th>Date</th></tr></thead>
          <tbody>{["Class sponsor", "Library", "Accounts (bursar)", "Laboratory", "Sports and equipment", "Registrar", "Head of school"].map((o) => <tr key={o}><th>{o}</th><td /><td /><td /></tr>)}</tbody></table>
      </Sheet>
    );
  },
  class_list({ school, cls, d }) {
    return (
      <Sheet school={school} title={<>Class List: {cls.name}</>} signers={[]}>
        <p className="doc-small">{cls.year} · {d.blank ? "" : `${d.count ?? d.students.length} students · `}Printed {todayLong()}</p>
        <table className="doc-t sign"><thead><tr><th>#</th><th>Name</th><th>Number</th><th>Sex</th><th /><th /><th /><th /></tr></thead>
          <tbody>{d.students.map((s, i) => <tr key={s.id}><td>{i + 1}</td><th>{s.name}</th><td>{s.student_no}</td><td>{spot(s.gender) ? s.gender : (s.gender || "").toUpperCase()}</td><td /><td /><td /><td /></tr>)}</tbody></table>
        {d.more}
      </Sheet>
    );
  },
  timetable({ school, cls, d }) {
    const days = DAYS.map((name, i) => ({ name, rows: d.slots.filter((r) => r.dow === i + 1) })).filter((x) => x.rows.length);
    return (
      <Sheet school={school} title={<>Timetable: {cls.name}</>} signers={[]}>
        <p className="doc-small">{cls.year}</p>
        {days.length ? days.map((day) => (
          <section key={day.name} className="doc-sec"><h2>{day.name}</h2>
            <table className="doc-t"><tbody>{day.rows.map((r) => <tr key={r.id}><td style={{ width: "32%" }}>{hour(r.starts)} to {hour(r.ends)}</td><th>{d.subjects.find((s) => s.id === r.subject_id)?.name || r.label || ""}</th></tr>)}</tbody></table>
            {day.rows[0].more}
          </section>
        )) : <p>No timetable has been entered for this class.</p>}
        {d.more}
      </Sheet>
    );
  },
  notice({ school, cls, extra }) {
    return (
      <Sheet school={school} title={extra.subject || "Notice"} signers={[school.head_name ? `${school.head_name}, Head of School` : "Head of School"]}>
        <p className="doc-date">{todayLong()}</p><p>Dear parents and guardians of {cls.name},</p>
        {paras(extra.body)}
        <div className="doc-slip"><p>Cut here, fill in and return to the school.</p>
          <p>Student's name: ______________________________ &nbsp; Class: {cls.name}</p>
          <p>I have read the letter about “{extra.subject}”. &nbsp; ☐ I agree &nbsp; ☐ I do not agree</p>
          <p>Parent or guardian's name and signature: ______________________________ &nbsp; Date: ____________</p></div>
      </Sheet>
    );
  },
  receipt({ school, d }) {
    const cur = school.currency;
    return (
      <Sheet school={school} title={d.payment.voided ? "CANCELLED RECEIPT" : "Receipt"} signers={[<>Received by{d.by ? <>: {d.by}</> : null}</>]}>
        <Facts rows={[["Receipt no.", String(d.payment.receipt_no)], ["Date", longDate(d.payment.paid_on)], ["Received from", d.student.name], ["Student number", d.student.student_no], ["Paid by", d.payment.method], ["Reference", d.payment.reference], ["For", d.payment.note || `School fees, ${d.year}`]]} />
        <p className="doc-big">Amount received: <b>{money(d.payment.amount, cur)}</b></p>
        {d.payment.voided ? <p><b>This payment was cancelled{d.payment.void_reason ? `: ${d.payment.void_reason}` : ""}.</b></p> : null}
        {d.balance != null ? <p>Balance still owed{d.year ? ` for ${d.year}` : ""} after this payment: <b>{money(spot(d.balance) ? d.balance : Math.max(d.balance, 0), cur)}</b></p> : null}
      </Sheet>
    );
  },
  payslip({ school, d }) {
    const cur = school.currency; const net = d.slip.net ?? Number(d.slip.gross) - Number(d.slip.deductions);
    return (
      <Sheet school={school} title="Payslip" signers={["Bursar", "Received by"]}>
        <Facts rows={[["Name", d.staff.name], ["Position", d.staff.title], ["Department", d.staff.department], ["Employee no.", d.staff.employee_no], ["Pay month", spot(d.slip.month) ? d.slip.month : new Date(d.slip.month + "T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" })], ["Paid on", longDate(d.slip.paid_on)]]} />
        <table className="doc-t money"><tbody>
          <tr><th>Gross pay</th><td>{money(d.slip.gross, cur)}</td></tr>
          <tr><th>Deductions{d.slip.note ? <> ({d.slip.note})</> : ""}</th><td>{money(d.slip.deductions, cur)}</td></tr>
          <tr className="is-total"><th>Net pay</th><td>{money(net, cur)}</td></tr></tbody></table>
      </Sheet>
    );
  },
  // ── Exams ── d.exam = the exam row, d.papers = its papers with .what (subject name) and .className.
  exam_timetable({ school, cls, d }) {
    const mine = d.papers.filter((p) => p.class_id === cls.id);
    return (
      <Sheet school={school} title={<>{d.exam.name}: {cls.name}</>} signers={["Registrar"]}>
        <p className="doc-small">{cls.year}{d.exam.starts ? ` · ${longDate(d.exam.starts)}${d.exam.ends && d.exam.ends !== d.exam.starts ? ` to ${longDate(d.exam.ends)}` : ""}` : ""}</p>
        {mine.length ? <PaperTable papers={mine} /> : <p>No papers have been set for this class.</p>}
        {d.more}
        {d.exam.rules ? <section className="doc-sec"><h2>Exam rules</h2>{paras(d.exam.rules, "doc-small")}</section> : null}
      </Sheet>
    );
  },
  exam_master({ school, d }) {
    const days = [...new Set(d.papers.map((p) => p.day))].sort();
    return (
      <Sheet school={school} title={`${d.exam.name}: Full Timetable`} signers={["Registrar", school.head_name ? `${school.head_name}, Head of School` : "Head of School"]}>
        {days.map((day) => (
          <section key={day} className="doc-sec"><h2>{longDate(day)}</h2>
            <table className="doc-t"><thead><tr><th>Time</th><th>Class</th><th>Paper</th><th>Room</th><th>Invigilator</th></tr></thead>
              <tbody>{d.papers.filter((p) => p.day === day).map((p) => <tr key={p.id}><td>{p.starts.slice(0, 5)}–{p.ends.slice(0, 5)}</td><th>{p.className}</th><td>{p.what}</td><td>{p.room || ""}</td><td>{p.invigilator || ""}</td></tr>)}</tbody></table>
          </section>
        ))}
        {!days.length ? <p>No papers have been set.</p> : null}
      </Sheet>
    );
  },
  exam_card({ school, st, cls, d }) {
    const mine = d.papers.filter((p) => p.class_id === st.class_id);
    const seat = d.seats?.[st.id];
    const design = useContext(DesignCtx);
    return (
      <article className="excard" {...paperAttrs(school, design)}>
        <Art school={school} design={design} card />
        <header><Crest school={school} /><div><strong>{school.name}</strong><span>Examination card, {d.exam.name}</span></div></header>
        <div className="excard-b">
          <Photo src={d.photos?.[st.id]} />
          <dl>
            <div><dt>Name</dt><dd><b>{st.name}</b></dd></div>
            <div><dt>Number</dt><dd>{st.student_no}</dd></div>
            <div><dt>{school.kind === "university" ? "Programme" : "Class"}</dt><dd>{cls?.name}</dd></div>
            {seat ? <div><dt>Seat</dt><dd><b>{seat.room} · seat {seat.seat}</b></dd></div> : null}
            {d.cleared ? <div><dt>Fees</dt><dd><b>Cleared</b></dd></div> : null}
          </dl>
        </div>
        {mine.length ? <PaperTable papers={mine} small /> : null}
        {d.more}
        <footer><span>Bring this card to every paper. No card, no entry.</span><span className="excard-sign">Registrar</span></footer>
      </article>
    );
  },
  seating_list({ school, d }) {
    return (
      <Sheet school={school} title={<>Seating &amp; Attendance: {d.room.name}</>} signers={["Invigilator", "Registrar"]}>
        <p className="doc-small">{d.exam.name} · {d.blank ? "" : d.count != null ? `${d.count} students · ` : `${d.room.list.length} of ${d.room.seats} seats used · `}Students sign each day they sit a paper.</p>
        <table className="doc-t sign"><thead><tr><th>Seat</th><th>Name</th><th>Number</th><th>Class</th><th>Day 1</th><th>Day 2</th><th>Day 3</th><th>Day 4</th></tr></thead>
          <tbody>{d.room.list.map(({ student, seat, className }) => <tr key={student.id}><td>{seat}</td><th>{student.name}</th><td>{student.student_no}</td><td>{className}</td><td /><td /><td /><td /></tr>)}</tbody></table>
        {d.more}
      </Sheet>
    );
  },
  pin_slip({ school, d }) {
    return (
      <Sheet school={school} title="Portal Access" signers={[]}>
        <Facts rows={[["Student", d.student.name], ["Student number", d.student.student_no], ["School code", school.code], ["PIN", d.pin]]} />
        <p>Open {appUrl("portal/" + school.code)} on any phone to see grades, fees, attendance and notices. Keep this PIN private.</p>
      </Sheet>
    );
  },
};

function PaperTable({ papers, small }) {
  return (
    <table className={"doc-t" + (small ? " is-small" : "")}><thead><tr><th>Day</th><th>Time</th><th>Paper</th>{small ? null : <><th>Room</th><th>Invigilator</th></>}</tr></thead>
      <tbody>{papers.map((p) => <tr key={p.id}><td>{longDate(p.day)}</td><td>{hour(p.starts)}–{hour(p.ends)}</td><th>{p.what}</th>{small ? null : <><td>{p.room || ""}</td><td>{p.invigilator || ""}</td></>}</tr>)}</tbody></table>
  );
}

/** One document page. `page` = { type, st?, cls?, d?, issued?, extra?, design?, color?, written? } (no design or
 *  colour = the school's choice). */
export function DocPage({ school, page }) {
  const T = TEMPLATES[page.type];
  if (!T) return null;
  const look = { color: colorFor(school, page.type, page.color), longName: (page.st?.typed ?? page.st?.name ?? "").length > 22 };
  return <DesignCtx.Provider value={designFor(school, page.type, page.design)}><LookCtx.Provider value={look}><WrittenCtx.Provider value={Boolean(page.written)}><T school={school} extra={{}} {...page} /></WrittenCtx.Provider></LookCtx.Provider></DesignCtx.Provider>;
}

/**
 * Sends pages to the printer (or "Save as PDF"). Give it a new `key` for each print job.
 * It stays mounted afterwards on purpose: some Android browsers return from print() before the page is drawn.
 */
export function PrintJob({ school, pages }) {
  useEffect(() => {
    // Wait for the design's letters (at most 4 seconds on a slow connection), then give photos a moment to paint.
    let live = true, t;
    const late = new Promise((r) => setTimeout(r, 4000));
    Promise.race([loadLetters([...new Set(pages.map((p) => designFor(school, p.type, p.design)))]), late]).then(() => { if (live) t = setTimeout(() => window.print(), 300); });
    return () => { live = false; clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <PrintArea>{pages.map((p, i) => <DocPage key={i} school={school} page={p} />)}</PrintArea>;
}
