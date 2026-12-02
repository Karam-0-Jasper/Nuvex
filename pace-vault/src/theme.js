// Dark themes: "dim" (dark grey) and "black" (pure black, like X/Twitter's "Lights out").
// Saved on this phone only; the app works the same if storage is blocked.
const KEY = "pace-theme";
export const THEMES = [
  { id: "dim", label: "Dim" },
  { id: "black", label: "Lights out" },
];

export function getTheme() {
  try { return localStorage.getItem(KEY) === "dim" ? "dim" : "black"; } catch { return "black"; }
}

export function applyTheme(id) {
  document.documentElement.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", id === "black" ? "#000000" : "#15181c");
  try { localStorage.setItem(KEY, id); } catch { /* private mode: fine */ }
}
