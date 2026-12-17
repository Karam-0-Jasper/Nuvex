// 15 designs for every printed paper, like the many designs a design app offers for one kind of document.
// A design changes the layout around the content: the header, borders, colours, letters and decorations
// (see the [data-design] rules in styles.css). The words and numbers on the paper never change.
// Designs marked `own` keep the school's colour (from its look); the others bring their own colours.
// A school can set one design per kind of paper (schools.doc_designs, e.g. { "report_card": 8 }); 0 is the original.

const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export const DESIGNS = [
  { id: 0, name: "Classic", own: true },
  { id: 1, name: "Banner", own: true },
  { id: 2, name: "Crest", own: true, font: SERIF },
  { id: 3, name: "Side stripe", own: true },
  { id: 4, name: "Minimal", own: true, font: SANS },
  { id: 5, name: "Framed", own: true, font: SERIF },
  { id: 6, name: "Corners", own: true },
  { id: 7, name: "Wave", own: true },
  { id: 8, name: "Navy & gold", accent: "#1d2b53", on: "#ffffff", tint: "#f4efdf", second: "#c9a227", font: SERIF },
  { id: 9, name: "Forest", accent: "#1f5132", on: "#ffffff", tint: "#eef3e6", second: "#8fb339", font: SANS },
  { id: 10, name: "Heritage", accent: "#6d1a2a", on: "#ffffff", tint: "#f6ecdc", second: "#b08d57", font: SERIF, paper: "#fffaf1" },
  { id: 11, name: "Monochrome", accent: "#111111", on: "#ffffff", tint: "#efefef", second: "#777777", font: SANS },
  { id: 12, name: "Sunrise", accent: "#d9480f", on: "#ffffff", tint: "#fff1e6", second: "#c2255c", font: SANS },
  { id: 13, name: "Ocean", accent: "#0b5e8a", on: "#ffffff", tint: "#e6f4f8", second: "#12b5a6", font: SANS },
  { id: 14, name: "Ribbon", own: true, font: SERIF },
];
export const DESIGN_COUNT = DESIGNS.length;

const valid = (n) => Number.isInteger(n) && n >= 0 && n < DESIGN_COUNT;
/** The design to use: the one chosen for this print, else the school's choice for this kind of paper, else 0. */
export function designFor(school, type, chosen) {
  if (valid(chosen)) return chosen;
  const saved = school?.doc_designs?.[type];
  return valid(saved) ? saved : 0;
}

/** Portrait (upright) ID cards. */
export const uprightCard = (design) => design === 2 || design === 7 || design === 14;
