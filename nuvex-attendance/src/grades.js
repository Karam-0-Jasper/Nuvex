// How grades work: 6 marking periods and 2 semester exams, whole-number scores out of 100, 70 to pass.
// A semester average is the 3 periods and that semester's exam added up and divided by 4 (only once all 4 are in).
// The yearly average is the two semester averages, averaged. Averages are rounded to the nearest whole number.
export const PASS = 70;

// Slots 0–7 are what teachers type (sent to the server as periods 1–8). "avg" columns are worked out.
export const COLS = [
  { slot: 0, label: "1st", long: "1st period" },
  { slot: 1, label: "2nd", long: "2nd period" },
  { slot: 2, label: "3rd", long: "3rd period" },
  { slot: 3, label: "Exam", long: "1st semester exam" },
  { avg: "s1", label: "Sem 1", long: "1st semester average" },
  { slot: 4, label: "4th", long: "4th period" },
  { slot: 5, label: "5th", long: "5th period" },
  { slot: 6, label: "6th", long: "6th period" },
  { slot: 7, label: "Exam", long: "2nd semester exam" },
  { avg: "s2", label: "Sem 2", long: "2nd semester average" },
  { avg: "year", label: "Year", long: "Yearly average" },
];

const isNum = (v) => typeof v === "number";
const mean = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

export function averages(arr = []) {
  const sem = (from) => { const xs = [0, 1, 2, 3].map((i) => arr[from + i]); return xs.every(isNum) ? mean(xs) : null; };
  const s1 = sem(0), s2 = sem(4);
  return { s1, s2, year: isNum(s1) && isNum(s2) ? mean([s1, s2]) : null };
}

/** The number shown in a column for one student's scores in one subject (null = empty). */
export const cellValue = (arr, col) => (col.avg ? averages(arr)[col.avg] : (arr?.[col.slot] ?? null));

/** The average of a column over several subjects (for the report card's bottom row). */
export function columnAverage(arrs, col) {
  const xs = arrs.map((a) => cellValue(a, col)).filter(isNum);
  return xs.length ? mean(xs) : null;
}

/** What a teacher typed → a score. Empty clears it. */
export function parseScore(text) {
  const t = String(text ?? "").trim();
  if (!t) return { ok: true, v: null };
  if (!/^\d{1,3}$/.test(t) || Number(t) > 100) return { ok: false };
  return { ok: true, v: Number(t) };
}

// Quick-add buttons when setting up a class. Only suggestions: any subject name can be typed.
export const SUGGESTED_SUBJECTS = [
  "English", "Mathematics", "Biology", "Chemistry", "Physics", "Geography", "History", "Civics", "Economics", "Literature", "French",
];
