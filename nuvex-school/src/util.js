export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

export function longDate(d) {
  if (!d) return "";
  const x = new Date(String(d).slice(0, 10) + "T12:00:00");
  return isNaN(x) ? String(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
export function shortDate(d) {
  if (!d) return "";
  const x = new Date(String(d).slice(0, 10) + "T12:00:00");
  return isNaN(x) ? String(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
/** An amount in the school's money. Text that is not a number (a blank line to fill in with a pen) is kept as it is. */
export const money = (n, cur = "USD") => Number.isNaN(Number(n || 0)) ? String(n) : (cur === "LRD" ? "L$" : "$") + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();
export const byName = (a, b) => a.name.localeCompare(b.name);
export const groupCode = (c = "") => c.replace(/(.{4})(?=.)/g, "$1-");
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const GENDER = { m: "Male", f: "Female" };

/** Words that change between a high school and a university. */
export function words(kind) {
  return kind === "university"
    ? { Class: "Programme", Classes: "Programmes", class: "programme", classes: "programmes", Subject: "Course", Subjects: "Courses", subject: "course", subjects: "courses", sponsor: "Adviser", report: "Grade report" }
    : { Class: "Class", Classes: "Classes", class: "class", classes: "classes", Subject: "Subject", Subjects: "Subjects", subject: "subject", subjects: "subjects", sponsor: "Class sponsor", report: "Report card" };
}

export function downloadCsv(filename, rows) {
  const esc = (v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Draw a picked image onto a canvas no bigger than max × max pixels (white behind see-through parts for JPEG). */
function shrinkTo(file, max, white) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("Please pick a picture."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      if (white) { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture could not be read. Try a JPG or PNG, or take the photo again.")); };
    img.src = url;
  });
}

/** Shrink a picked image in the browser so it is tiny to upload and store (a few KB). Returns a data URL. */
export async function shrinkImage(file, max = 240, quality = 0.72, type = "image/jpeg") {
  return (await shrinkTo(file, max, type === "image/jpeg")).toDataURL(type, quality);
}

/** Shrink a photo of a paper to a JPEG that is still easy to read (about 2000 pixels on the long side, a few hundred KB). */
export async function shrinkScan(file, max = 2000, quality = 0.72) {
  const c = await shrinkTo(file, max, true);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("That picture could not be saved."))), "image/jpeg", quality));
}

/** A random id (works on older phones that lack crypto.randomUUID). */
export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export const fileSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

// Tiny hash router, so the phone's back button works and public links can be shared.
export const route = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
export const go = (path) => { location.hash = "#/" + path; };
export const appUrl = (path) => location.origin + location.pathname + "#/" + path;

/** "now", "5m", "3h", "2d", then a short date: how long ago, the way social feeds show it. */
export function ago(ts) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (!(s >= 0)) return shortDate(ts);
  if (s < 60) return "now";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  if (s < 7 * 86400) return Math.floor(s / 86400) + "d";
  return shortDate(ts);
}
