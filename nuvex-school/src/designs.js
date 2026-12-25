// 15 designs for every printed paper. Each one is modelled on a different real kind of paper (a copybook page, a
// government form, an airmail letter, a computer printout), so the layout, letters and drawings all change with it.
// The words and numbers on the paper never change. `pop` = a bright colour for big flat shapes. `extra` = letters used besides the main ones. The drawing lives in papers.css and paper-art.jsx.
// Designs marked `own` keep the school's colour (from its look); the others bring their own colours.
// A school can set one design and one colour per kind of paper (schools.doc_designs, e.g. { "report_card": 8,
// "report_card_color": 3 }); 0 is the original.
import { themeParts, themeVars } from "./themes.js";

const SANS = "'NS Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SERIF = "'NS Caslon', Georgia, 'Noto Serif', 'Times New Roman', serif";
const SLAB = "'NS Slab', Rockwell, Georgia, serif";
const TYPED = "'NS Typewriter', 'Courier New', Courier, monospace";

export const DESIGNS = [
  { id: 0, name: "Classic", own: true, font: SANS },
  { id: 1, name: "Newspaper", own: true, font: SERIF, pop: "#f3d9b0" },
  { id: 2, name: "Crest", own: true, font: SERIF },
  { id: 3, name: "Spine", own: true, font: SANS, pop: "#ffc53d", extra: ["NS Condensed"] },
  { id: 4, name: "Highlighter", own: true, font: SANS, pop: "#ffe545" },
  { id: 5, name: "Engraved", own: true, font: SERIF },
  { id: 6, name: "Copybook", own: true, font: SLAB, pop: "#ffd451", extra: ["NS Hand"] },
  { id: 7, name: "Printout", accent: "#2c5f3f", on: "#ffffff", tint: "#e4f0e2", second: "#2c5f3f", pop: "#bfe0ba", font: TYPED },
  { id: 8, name: "Gold seal", accent: "#1b2a4a", on: "#ffffff", tint: "#f3ecd8", second: "#7f621b", pop: "#d9b24a", font: SERIF },
  { id: 9, name: "Palm", accent: "#1e4d33", on: "#ffffff", tint: "#e9efe2", second: "#b3263f", pop: "#93b84c", font: SLAB, extra: ["NS Sign"] },
  { id: 10, name: "Heritage", accent: "#6a1b28", on: "#ffffff", tint: "#f1e4cb", second: "#7d5a2b", pop: "#d8b26a", font: SERIF, paper: "#fbf5e6", extra: ["NS Blackletter"] },
  { id: 11, name: "Poster", accent: "#111111", on: "#ffffff", tint: "#ececec", second: "#111111", pop: "#ffd21f", font: SANS, extra: ["NS Poster"] },
  { id: 12, name: "Country cloth", accent: "#1f2f56", on: "#ffffff", tint: "#efe7d6", second: "#a84b22", pop: "#d99a2b", font: SANS, extra: ["NS Condensed"] },
  { id: 13, name: "Airmail", accent: "#1d4f91", on: "#ffffff", tint: "#e7eef6", second: "#c22f25", pop: "#f0b8b1", font: SANS, extra: ["NS Condensed"] },
  { id: 14, name: "Official form", own: true, font: SANS },
];
export const DESIGN_COUNT = DESIGNS.length;

// 15 colours for every design. 0 = the design's own colours (or the school's, for `own` designs). The rest are sets that
// go together: `accent` for titles and solid areas, `second` for a contrasting ink, `pop` for bright flat shapes with dark
// words on them, `tint` for pale areas, and sometimes a coloured `paper`. White on accent, and accent or second on any
// paper, always reach a contrast of at least 4.5 to 1, so every pairing can be read when printed.
export const COLORS = [
  { id: 0, name: "Original" },
  { id: 1, name: "Cobalt & sun", accent: "#1a3fb0", second: "#a34a00", pop: "#ffc629", tint: "#e6ecfb" },
  { id: 2, name: "Lone Star", accent: "#b01329", second: "#12306e", pop: "#a9c8f0", tint: "#fae8e8" },
  { id: 3, name: "Mango leaf", accent: "#14603a", second: "#a84300", pop: "#ffb238", tint: "#e3f1e6" },
  { id: 4, name: "Lagoon", accent: "#0b5c69", second: "#b23a24", pop: "#ff9c80", tint: "#dff1f2" },
  { id: 5, name: "Plum & lime", accent: "#5b2168", second: "#4b6300", pop: "#c6dd3c", tint: "#f1e6f4" },
  { id: 6, name: "Hibiscus", accent: "#ab1258", second: "#1d5b52", pop: "#ffa8c8", tint: "#fde8f0" },
  { id: 7, name: "Red earth", accent: "#93380f", second: "#1d4e63", pop: "#f2b872", tint: "#f8e9dc" },
  { id: 8, name: "Black & gold", accent: "#1c1a17", second: "#785800", pop: "#f2c230", tint: "#f4eedb" },
  { id: 9, name: "Wine & sky", accent: "#6b1530", second: "#1f5a82", pop: "#93d2f0", tint: "#f7e7eb" },
  { id: 10, name: "Sunshine", accent: "#7a2e00", second: "#1f4f86", pop: "#ffcb2e", tint: "#ffeba6", paper: "#fff8dc" },
  { id: 11, name: "Violet & orange", accent: "#4327a0", second: "#a84300", pop: "#ffa24a", tint: "#ebe7fa" },
  { id: 12, name: "Forest & rose", accent: "#0f4a3c", second: "#a02a5c", pop: "#f7b0c9", tint: "#e2efeb" },
  { id: 13, name: "Slate & coral", accent: "#2c3e54", second: "#b02a1e", pop: "#f79486", tint: "#e8ecf1" },
  { id: 14, name: "Cocoa & mint", accent: "#55301c", second: "#176349", pop: "#93dcbb", tint: "#dcefe4", paper: "#f3faf5" },
];

/** The colours one paper is drawn in: the chosen set, else the design's own, else the school's look. */
export function paperColors(school, design = 0, color = 0) {
  const d = DESIGNS[design] || DESIGNS[0], c = color ? COLORS[color] : d;
  if (color || !d.own) return { accent: c.accent, on: "#ffffff", tint: c.tint, second: c.second, pop: c.pop, paper: c.paper || d.paper || "#fff" };
  const light = themeVars(themeParts(school.theme).id % 500); // the light twin of the school's theme
  const accent = light["--pri"];
  return { accent, on: light["--on-pri"], tint: light["--tint"], second: accent, pop: d.pop || light["--tint"], paper: "#fff" };
}

const valid = (n) => Number.isInteger(n) && n >= 0 && n < DESIGN_COUNT;
/** The design to use: the one chosen for this print, else the school's choice for this kind of paper, else 0. */
export function designFor(school, type, chosen) {
  if (valid(chosen)) return chosen;
  const saved = school?.doc_designs?.[type];
  return valid(saved) ? saved : 0;
}

/** The colour to use, chosen the same way: this print's, else the school's for this kind of paper, else the original. */
export const colorFor = (school, type, chosen) => designFor(school, type + "_color", chosen);

/** Fetch a design's letters now. Papers waiting to be printed are hidden, and browsers don't fetch letters for hidden
 *  things by themselves, so without this the first print could come out in the wrong letters. */
export function loadLetters(designs) {
  const need = new Set(["NS Script", ...designs.flatMap((n) => [DESIGNS[n].font.match(/'([^']+)'/)[1], ...(DESIGNS[n].extra || [])])]);
  return Promise.all([...(document.fonts || [])].filter((f) => need.has(f.family.replace(/["']/g, ""))).map((f) => f.load().catch(() => {})));
}

/** Portrait (upright) ID cards. */
export const uprightCard = (design) => design === 2 || design === 9 || design === 12;
