// 1,000 looks from one small recipe: 25 colour palettes × 4 type styles × 5 shapes × light or dark.
// A theme is just a number from 0 to 999, saved on the school. Letters are the phone's own or one
// of the small files in fonts.css.

export const PALETTES = [
  ["Atlantic", 212, 62], ["Monrovia Red", 356, 68], ["Palm", 146, 55], ["Sunrise", 24, 80], ["Royal", 262, 52],
  ["Teal Coast", 180, 60], ["Maroon", 338, 58], ["Gold Dust", 42, 78], ["Slate", 215, 18], ["Forest", 128, 42],
  ["Indigo", 234, 58], ["Hibiscus", 322, 62], ["Clay", 14, 52], ["Lagoon", 194, 70], ["Olive", 78, 40],
  ["Plum", 286, 44], ["Navy", 222, 70], ["Emerald", 160, 66], ["Copper", 30, 58], ["Rose", 346, 74],
  ["Sky", 202, 78], ["Charcoal", 0, 0], ["Lime", 96, 56], ["Violet", 272, 66], ["Cocoa", 20, 34],
].map(([name, h, s]) => ({ name, h, s }));

export const FONTS = [
  { name: "Modern", body: "'NS Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", head: "inherit", weight: 700, track: "-0.02em", upper: "none" },
  { name: "Classic", body: "Georgia, 'Noto Serif', 'Times New Roman', serif", head: "'NS Caslon', Georgia, serif", weight: 700, track: "-0.01em", upper: "none" },
  { name: "Rounded", body: "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Varela Round', 'Arial Rounded MT Bold', system-ui, sans-serif", head: "inherit", weight: 800, track: "0", upper: "none" },
  { name: "Technical", body: "'NS Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", head: "'NS Condensed', 'Arial Narrow', sans-serif", weight: 600, track: "0", upper: "none" },
];

// Each shape also changes the buttons (see [data-shape] rules in styles.css).
export const SHAPES = [
  { name: "Soft", id: "soft", radius: 8 },
  { name: "Sharp", id: "sharp", radius: 0 },
  { name: "Pill", id: "pill", radius: 18 },
  { name: "Paper", id: "paper", radius: 4 },
  { name: "Bold", id: "bold", radius: 6 },
];

/** The look of pages that belong to no school (sign in, asking for a school code): Palm green. */
export const APP_LOOK = 2;

export const THEME_COUNT = PALETTES.length * FONTS.length * SHAPES.length * 2;

export function themeParts(n) {
  const id = ((Number(n) || 0) % THEME_COUNT + THEME_COUNT) % THEME_COUNT;
  const palette = PALETTES[id % 25];
  const font = FONTS[Math.floor(id / 25) % 4];
  const shape = SHAPES[Math.floor(id / 100) % 5];
  const dark = id >= 500;
  return { id, palette, font, shape, dark, name: `${palette.name} · ${font.name} · ${shape.name} · ${dark ? "Dark" : "Light"}` };
}
export const themeId = (p, f, s, dark) => p + f * 25 + s * 100 + (dark ? 500 : 0);
/** The school's look with this phone's own light/dark choice on top ("" = keep the school's choice). */
export const withMode = (n, mode) => { const id = themeParts(n).id; return mode ? (id % 500) + (mode === "dark" ? 500 : 0) : id; };

function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
}
function luminance(h, s, l) {
  const [r, g, b] = hslToRgb(h, s, l).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;

/** The CSS variables for a theme. Text on the main colour is picked by contrast so it always stays readable. */
export function themeVars(n) {
  const { palette: { h, s }, font, shape, dark } = themeParts(n);
  const pl = dark ? 66 : 36;
  const onPrimary = luminance(h, s, pl) > 0.3 ? "#101214" : "#ffffff";
  const paper = shape.id === "paper";
  const v = dark
    ? { bg: hsl(h, Math.min(s, 28), 7), card: hsl(h, Math.min(s, 22), 12), ink: hsl(h, 18, 94), mute: hsl(h, 10, 66), line: hsl(h, Math.min(s, 16), 24), tint: hsl(h, Math.min(s, 40), 18) }
    : { bg: paper ? hsl(42, 38, 95) : hsl(h, Math.min(s, 30), 97), card: paper ? hsl(42, 45, 98) : "#ffffff", ink: hsl(h, Math.min(s, 30), 12), mute: hsl(h, Math.min(s, 10), 40), line: hsl(h, Math.min(s, 18), 86), tint: hsl(h, Math.min(s, 55), 93) };
  return {
    "--bg": v.bg, "--card": v.card, "--ink": v.ink, "--mute": v.mute, "--line": v.line, "--tint": v.tint, "--desk": hsl(h, Math.min(s, 48), dark ? 17 : 25),
    "--pri": hsl(h, s, pl), "--on-pri": onPrimary, "--pri-ink": hsl(h, s, dark ? 74 : 32),
    "--bad": dark ? "#ff8a80" : "#b3261e", "--good": dark ? "#7ddc9a" : "#1b7a3d", "--warn": dark ? "#ffcf70" : "#8a5a00",
    "--r": shape.radius + "px", "--font": font.body, "--head": font.head, "--head-w": font.weight, "--track": font.track, "--upper": font.upper,
    "color-scheme": dark ? "dark" : "light",
  };
}

// Pure mode: true white or true black behind everything, grey ink, nothing tinted. Only the school's accent
// colour, letters and corners still come from its theme. Used for the signed-in app; public pages keep the full look.
const PURE = {
  light: { "--bg": "#ffffff", "--card": "#ffffff", "--ink": "#111111", "--mute": "#5c5c5c", "--line": "#dcdcdc", "--tint": "#f1f1f1" },
  dark: { "--bg": "#000000", "--card": "#000000", "--ink": "#f0f0f0", "--mute": "#a0a0a0", "--line": "#333333", "--tint": "#1a1a1a" },
};

/** Paint a theme onto the page (or onto one element, for previews). */
export function applyTheme(n, el = document.documentElement, { pure = false } = {}) {
  const { shape, dark } = themeParts(n);
  const vars = { ...themeVars(n), ...(pure ? PURE[dark ? "dark" : "light"] : {}) };
  for (const k in vars) el.style.setProperty(k, vars[k]);
  el.dataset.shape = shape.id;
  el.dataset.mode = dark ? "dark" : "light";
  if (pure) el.dataset.pure = ""; else delete el.dataset.pure;
  if (el === document.documentElement) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--bg"]);
  }
}
