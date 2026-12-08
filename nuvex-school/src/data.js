// Lookups that several screens share. Each is cached, so moving between screens is instant and works offline.
import { from, run, useLoad } from "./db.js";
import { useSchool } from "./ui.jsx";

export function useClasses() {
  const { school } = useSchool();
  return useLoad(`${school.id}:classes`, () => run(from("classes").select("*").eq("school_id", school.id).order("position").order("name")));
}
export function useMembers() {
  const { school } = useSchool();
  return useLoad(`${school.id}:members`, () => run(from("members").select("*").eq("school_id", school.id).order("name")));
}
export function useClassStudents(classId) {
  const { school } = useSchool();
  return useLoad(classId ? `${school.id}:students:class:${classId}` : null,
    () => run(from("students").select("*").eq("school_id", school.id).eq("class_id", classId).eq("status", "active").order("name").limit(2000)));
}
export function useSubjects(classId) {
  const { school } = useSchool();
  return useLoad(classId ? `${school.id}:subjects:${classId}` : null,
    () => run(from("subjects").select("*").eq("school_id", school.id).eq("class_id", classId).order("position").order("name")));
}

/** Classes of the current year first, labelled with their year when it isn't the current one. */
export function classOptions(classes, years, year) {
  const yn = Object.fromEntries((years || []).map((y) => [y.id, y.name]));
  return (classes || []).slice().sort((a, b) => (a.year_id === year?.id ? 0 : 1) - (b.year_id === year?.id ? 0 : 1) || (yn[b.year_id] || "").localeCompare(yn[a.year_id] || "") || a.position - b.position || a.name.localeCompare(b.name))
    .map((c) => [c.id, c.year_id === year?.id ? c.name : `${c.name} (${yn[c.year_id] || "old"})`]);
}

/** What one student owes for one year. */
export function feeSummary({ items, adjustments, payments, student, classes, yearId }) {
  const cls = (classes || []).find((c) => c.id === student.class_id);
  const lines = cls && cls.year_id === yearId
    ? (items || []).filter((f) => f.year_id === yearId && (!f.class_id || f.class_id === student.class_id)).map((f) => ({ name: f.name, amount: Number(f.amount) }))
    : [];
  const adj = (adjustments || []).filter((a) => a.student_id === student.id && a.year_id === yearId).map((a) => ({ id: a.id, name: a.reason, amount: Number(a.amount) }));
  const paid = (payments || []).filter((p) => p.student_id === student.id && p.year_id === yearId && !p.voided);
  const billed = [...lines, ...adj].reduce((n, l) => n + l.amount, 0);
  const paidSum = paid.reduce((n, p) => n + Number(p.amount), 0);
  return { lines, adj, paid, billed, paidSum, balance: billed - paidSum };
}

export const STUDENT_FIELDS = (classOpts) => [
  { k: "name", label: "Full name", required: true },
  { k: "student_no", label: "Student number", hint: "Leave empty and the school's next number is given automatically.", half: true },
  { k: "class_id", label: "Class", type: "select", options: classOpts, empty: "Not in a class", half: true },
  { k: "gender", label: "Gender", type: "select", options: [["m", "Male"], ["f", "Female"]], half: true },
  { k: "dob", label: "Date of birth", type: "date", half: true },
  { k: "phone", label: "Student's phone", type: "tel", half: true },
  { k: "email", label: "Student's email", type: "email", half: true },
  { k: "address", label: "Home address" },
  { k: "nationality", label: "Nationality", half: true },
  { k: "prev_school", label: "Previous school", half: true },
  { k: "guardian", label: "Parent or guardian", half: true },
  { k: "guardian_relation", label: "Relationship", placeholder: "Mother, uncle…", half: true },
  { k: "guardian_phone", label: "Guardian's phone", type: "tel", half: true },
  { k: "admitted_on", label: "Date admitted", type: "date", half: true },
  { k: "status", label: "Status", type: "select", required: true, options: [["active", "Active"], ["suspended", "Suspended"], ["graduated", "Graduated"], ["left", "Left the school"]] },
  { k: "notes", label: "Notes", type: "textarea" },
];
