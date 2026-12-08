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
export const money = (n, cur = "USD") => (cur === "LRD" ? "L$" : "$") + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

/** Shrink a picked image in the browser so it is tiny to upload and store (a few KB). Returns a data URL. */
export function shrinkImage(file, max = 240, quality = 0.72, type = "image/jpeg") {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("Please pick a picture."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL(type, quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture could not be read.")); };
    img.src = url;
  });
}

// Tiny hash router, so the phone's back button works and public links can be shared.
export const route = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
export const go = (path) => { location.hash = "#/" + path; };
export const appUrl = (path) => location.origin + location.pathname + "#/" + path;
