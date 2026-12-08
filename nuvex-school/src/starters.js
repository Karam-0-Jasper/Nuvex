// Ready-made school setups. Picking one fills in every class (or programme year) and its subjects
// (or courses) in one go, so teachers can start typing marks straight away. Everything stays editable:
// rename, remove or add classes and subjects afterwards in Classes → a class → Setup.
// These are common starting points, not an official Ministry of Education list.

const ELEMENTARY = ["English", "Mathematics", "Science", "Social Studies", "Reading / Phonics", "Writing", "Bible / R.M.E.", "Art", "Physical Education"];
const EARLY = ["Reading / Phonics", "Numbers", "Writing", "Rhymes & Songs", "Art", "Play & Physical Education"];
const JUNIOR = ["English", "Mathematics", "General Science", "Social Studies", "Literature", "French", "Bible / R.M.E.", "Agriculture", "Computer Science", "Physical Education"];
const SENIOR = ["English", "Mathematics", "Literature", "Biology", "Chemistry", "Physics", "Geography", "History", "Economics", "Civics", "French", "Bible / R.M.E.", "Computer Science", "Physical Education"];

const grades = (from, to, subjects) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ name: `Grade ${from + i}`, subjects: subjects.map((name) => ({ name })) }));
const early = ["Nursery", "Kindergarten 1", "Kindergarten 2"].map((name) => ({ name, subjects: EARLY.map((n) => ({ name: n })) }));

const course = (name, credits = 3) => ({ name, credits });

export const STARTERS = {
  high: [
    { id: "jss", label: "Junior and senior high (Grade 7 to 12)", classes: [...grades(7, 9, JUNIOR), ...grades(10, 12, SENIOR)] },
    { id: "ss", label: "Senior high only (Grade 10 to 12)", classes: grades(10, 12, SENIOR) },
    { id: "jh", label: "Junior high only (Grade 7 to 9)", classes: grades(7, 9, JUNIOR) },
    { id: "k12", label: "Whole school (Nursery to Grade 12)", classes: [...early, ...grades(1, 6, ELEMENTARY), ...grades(7, 9, JUNIOR), ...grades(10, 12, SENIOR)] },
    { id: "elem", label: "Nursery and elementary (Nursery to Grade 6)", classes: [...early, ...grades(1, 6, ELEMENTARY)] },
  ],
  university: [
    {
      id: "4yr", label: "Four-year programme with first and second-year courses",
      classes: [
        { name: "Year 1 (Freshman)", subjects: [course("English Composition I"), course("College Algebra"), course("Introduction to Computing"), course("General Biology", 4), course("Principles of Economics"), course("Introduction to Sociology")] },
        { name: "Year 2 (Sophomore)", subjects: [course("English Composition II"), course("Statistics"), course("Research Methods"), course("Public Speaking"), course("Introduction to Philosophy")] },
        { name: "Year 3 (Junior)", subjects: [] },
        { name: "Year 4 (Senior)", subjects: [] },
      ],
    },
  ],
};

/** The ready-made sets for a kind of school, plus the "start empty" choice. */
export const startersFor = (kind) => STARTERS[kind] || STARTERS.high;

/** How a set reads in a picker, e.g. "6 classes, 72 subjects". */
export function starterSummary(s, w) {
  const subs = s.classes.reduce((n, c) => n + c.subjects.length, 0);
  return `${s.classes.length} ${s.classes.length === 1 ? w.class : w.classes}, ${subs} ${w.subjects}`;
}
