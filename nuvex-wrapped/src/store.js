// Everything is saved on this phone only (localStorage). Nothing is uploaded unless the person asks for an AI wrap.

const KEYS = { settings: "wrapped:settings", sources: "wrapped:sources", journal: "wrapped:journal", wraps: "wrapped:wraps" };

export const DEFAULT_SETTINGS = {
  consent: false,          // agreed to the privacy screen
  myName: "",              // how their own name appears in WhatsApp exports
  dateOrder: "auto",       // all-number dates: "auto" | "dmy" | "mdy"
  includeText: true,       // send notes, diary and post text to the AI
  includeSnippets: false,  // send short message excerpts to the AI
  year: new Date().getFullYear(),
};

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}

/** Returns null when saved, or an error message (usually: phone storage for this site is full). */
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return null; }
  catch { return "Couldn't save: this phone's storage for the app is full. Remove a big source (Add data tab) and try again."; }
}

export const load = () => ({
  settings: { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) },
  sources: read(KEYS.sources, {}),
  journal: read(KEYS.journal, {}),
  wraps: read(KEYS.wraps, {}),
});

export const save = {
  settings: (v) => write(KEYS.settings, v),
  sources: (v) => write(KEYS.sources, v),
  journal: (v) => write(KEYS.journal, v),
  wraps: (v) => write(KEYS.wraps, v),
};

export function wipeAll() {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
}
