// 15 designs for every printed paper. Each one is modelled on a different real kind of paper (a copybook page, a
// government form, an airmail letter, a computer printout), so the layout, letters and drawings all change with it.
// The words and numbers on the paper never change. `extra` = letters used besides the main ones. The drawing lives in papers.css and paper-art.jsx.
// Designs marked `own` keep the school's colour (from its look); the others bring their own colours.
// A school can set one design per kind of paper (schools.doc_designs, e.g. { "report_card": 8 }); 0 is the original.

const SANS = "'NS Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SERIF = "'NS Caslon', Georgia, 'Noto Serif', 'Times New Roman', serif";
const SLAB = "'NS Slab', Rockwell, Georgia, serif";
const TYPED = "'NS Typewriter', 'Courier New', Courier, monospace";

export const DESIGNS = [
  { id: 0, name: "Classic", own: true, font: SANS },
  { id: 1, name: "Newspaper", own: true, font: SERIF },
  { id: 2, name: "Crest", own: true, font: SERIF },
  { id: 3, name: "Spine", own: true, font: SANS, extra: ["NS Condensed"] },
  { id: 4, name: "Plain", own: true, font: SANS },
  { id: 5, name: "Engraved", own: true, font: SERIF },
  { id: 6, name: "Copybook", own: true, font: SLAB },
  { id: 7, name: "Printout", accent: "#2c5f3f", on: "#ffffff", tint: "#e4f0e2", second: "#2c5f3f", font: TYPED },
  { id: 8, name: "Navy & gold", accent: "#1b2a4a", on: "#ffffff", tint: "#f3ecd8", second: "#a9842c", font: SERIF },
  { id: 9, name: "Palm", accent: "#1e4d33", on: "#ffffff", tint: "#e9efe2", second: "#6f8f3a", font: SLAB },
  { id: 10, name: "Heritage", accent: "#6a1b28", on: "#ffffff", tint: "#f1e4cb", second: "#9a7440", font: SERIF, paper: "#fbf5e6", extra: ["NS Blackletter"] },
  { id: 11, name: "Poster", accent: "#111111", on: "#ffffff", tint: "#ececec", second: "#111111", font: SANS, extra: ["NS Poster"] },
  { id: 12, name: "Country cloth", accent: "#1f2f56", on: "#ffffff", tint: "#efe7d6", second: "#b4532a", font: SANS, extra: ["NS Condensed"] },
  { id: 13, name: "Airmail", accent: "#1d4f91", on: "#ffffff", tint: "#e7eef6", second: "#c8372d", font: SANS, extra: ["NS Condensed"] },
  { id: 14, name: "Official form", own: true, font: SANS },
];
export const DESIGN_COUNT = DESIGNS.length;

const valid = (n) => Number.isInteger(n) && n >= 0 && n < DESIGN_COUNT;
/** The design to use: the one chosen for this print, else the school's choice for this kind of paper, else 0. */
export function designFor(school, type, chosen) {
  if (valid(chosen)) return chosen;
  const saved = school?.doc_designs?.[type];
  return valid(saved) ? saved : 0;
}

/** Fetch a design's letters now. Papers waiting to be printed are hidden, and browsers don't fetch letters for hidden
 *  things by themselves, so without this the first print could come out in the wrong letters. */
export function loadLetters(designs) {
  const need = new Set(["NS Script", ...designs.flatMap((n) => [DESIGNS[n].font.match(/'([^']+)'/)[1], ...(DESIGNS[n].extra || [])])]);
  return Promise.all([...(document.fonts || [])].filter((f) => need.has(f.family.replace(/["']/g, ""))).map((f) => f.load().catch(() => {})));
}

/** Portrait (upright) ID cards. */
export const uprightCard = (design) => design === 2 || design === 9 || design === 12;
