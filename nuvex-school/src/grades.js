// How marks turn into averages. Two schemes, chosen by the kind of school.
//
// High school (Liberian report card): six marking periods and two semester exams.
//   Semester average = shown by itself as soon as the 3 periods are in (their average), and worked out again as the
//   3 periods + the exam, divided by 4, once the exam is in. Until then it is "open": screens and papers mark it with *.
//   Year average = the two semester averages, divided by 2 (open while either semester is).
// University: coursework 30%, midterm 30%, final exam 40%, only once all three are in. Letter grade + 4-point GPA.

export const HIGH_COLS = [
  { slot: 1, short: "1st", label: "1st period" }, { slot: 2, short: "2nd", label: "2nd period" }, { slot: 3, short: "3rd", label: "3rd period" },
  { slot: 4, short: "Exam", label: "1st semester exam" }, { avg: "s1", short: "Sem 1", label: "1st semester average" },
  { slot: 5, short: "4th", label: "4th period" }, { slot: 6, short: "5th", label: "5th period" }, { slot: 7, short: "6th", label: "6th period" },
  { slot: 8, short: "Exam", label: "2nd semester exam" }, { avg: "s2", short: "Sem 2", label: "2nd semester average" },
  { avg: "year", short: "Year", label: "Year average" },
];
export const UNI_COLS = [
  { slot: 1, short: "Work", label: "Coursework (30%)" }, { slot: 2, short: "Mid", label: "Midterm (30%)" }, { slot: 3, short: "Final", label: "Final exam (40%)" },
  { avg: "year", short: "Total", label: "Total mark" }, { avg: "letter", short: "Grade", label: "Letter grade" },
];
export const colsFor = (kind) => (kind === "university" ? UNI_COLS : HIGH_COLS);

const mean = (xs) => (xs.every((x) => x != null) ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function letter(mark) {
  if (mark == null) return null;
  return mark >= 90 ? "A" : mark >= 80 ? "B" : mark >= 70 ? "C" : mark >= 60 ? "D" : "F";
}
export const points = (mark) => (mark == null ? null : { A: 4, B: 3, C: 2, D: 1, F: 0 }[letter(mark)]);

/** arr = 8 slots (index 0 = period 1), null where no mark yet. */
export function averages(arr = [], kind = "high") {
  const a = (i) => (arr[i] == null ? null : arr[i]);
  if (kind === "university") {
    const done = a(0) != null && a(1) != null && a(2) != null;
    const year = done ? Math.round(a(0) * 0.3 + a(1) * 0.3 + a(2) * 0.4) : null;
    return { year, letter: letter(year) };
  }
  const sem = (i) => { const all = [a(i), a(i + 1), a(i + 2)]; return mean(a(i + 3) == null ? all : [...all, a(i + 3)]); };
  const s1 = sem(0), s2 = sem(4), year = mean([s1, s2]);
  const o1 = s1 != null && a(3) == null, o2 = s2 != null && a(7) == null;
  return { s1, s2, year, open: { s1: o1, s2: o2, year: year != null && (o1 || o2) } };
}
/** Is this average still waiting for an exam? Then it is shown with a *. */
export const isOpen = (col, arr, kind) => Boolean(col.avg && averages(arr, kind).open?.[col.avg]);
export const OPEN_NOTE = "* The exam is not in yet: this is the average of the marking periods so far.";
/** The average of one column over all the subjects that have a mark in it. values = that column, one per subject. */
export function columnMean(values) {
  const v = values.filter((x) => typeof x === "number");
  return v.length ? Math.round(v.reduce((n, x) => n + x, 0) / v.length) : null;
}
export const cellValue = (col, arr, kind) => (col.slot ? arr?.[col.slot - 1] ?? null : averages(arr, kind)[col.avg]);

/** Credit-weighted GPA over [{mark, credits}] rows that have a final mark. */
export function gpa(rows) {
  const done = rows.filter((r) => r.mark != null);
  const credits = done.reduce((n, r) => n + Number(r.credits || 1), 0);
  if (!credits) return null;
  return Math.round((done.reduce((n, r) => n + points(r.mark) * Number(r.credits || 1), 0) / credits) * 100) / 100;
}

/** Turn score rows [{student_id, subject_id, period, score}] into { "student|subject": [8 slots] }. */
export function scoreMap(rows) {
  const map = {};
  for (const r of rows || []) {
    const k = r.student_id + "|" + r.subject_id;
    (map[k] ||= Array(8).fill(null))[r.period - 1] = r.score;
  }
  return map;
}

export function parseScore(text) {
  const t = String(text).trim();
  if (t === "") return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 100 ? n : undefined;
}

export const SUGGESTED = {
  high: ["Mathematics", "English", "Literature", "Biology", "Chemistry", "Physics", "Geography", "History", "Economics", "Civics", "French", "Bible / R.M.E.", "Physical Education", "Computer Science", "Agriculture"],
  university: ["English Composition", "College Algebra", "Introduction to Computing", "General Biology", "Principles of Economics", "Research Methods", "Statistics"],
};
