// Reads the files a person picks (photos, WhatsApp exports, notes, Facebook/Instagram data) entirely on the phone.
// Nothing here touches the network. Each importer returns "sources": per-day facts keyed by YYYY-MM-DD.

const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const keyFromDate = (dt) => dayKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
const validYMD = (y, m, d) => y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();
const safeKey = (y, m, d) => (validYMD(y, m, d) ? dayKey(y, m, d) : null);
const fullYear = (y) => (y < 100 ? 2000 + y : y);
const bucket = (days, key) => (days[key] ||= {});
const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
export const clip = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/* ---------------- dates written by people ---------------- */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";

/** Finds a date inside a short piece of text. order: "dmy" or "mdy" for all-number dates like 03/04/2027. */
export function parseLooseDate(s, order = "mdy") {
  let m = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return safeKey(+m[1], +m[2], +m[3]);
  m = new RegExp(`${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, "i").exec(s);
  if (m) return safeKey(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  m = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON},?\\s+(\\d{4})`, "i").exec(s);
  if (m) return safeKey(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(s);
  if (m) {
    const [a, b, y] = [+m[1], +m[2], fullYear(+m[3])];
    if (a > 12) return safeKey(y, b, a);
    if (b > 12) return safeKey(y, a, b);
    return order === "dmy" ? safeKey(y, b, a) : safeKey(y, a, b);
  }
  return null;
}

/** Phone cameras and WhatsApp put the date in the file name: IMG_20270314_..., VID-20270314-WA0001, PXL_2027..., Screenshot_2027-03-14 */
export function dateFromName(name) {
  const m = /(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/.exec(name);
  return m ? safeKey(+m[1], +m[2], +m[3]) : null;
}

/* ---------------- photos & videos ---------------- */

/** Reads the "date taken" stored inside a JPEG (EXIF). Only the first 256 KB of the file is read. */
async function exifDate(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 10 < v.byteLength) {
      const marker = v.getUint16(off);
      if ((marker & 0xff00) !== 0xff00) return null;
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return readTiffDate(v, off + 10);
      off += 2 + v.getUint16(off + 2);
    }
  } catch { /* unreadable or cut short: fall back to the file name */ }
  return null;
}

function readTiffDate(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o) => v.getUint16(t + o, le);
  const u32 = (o) => v.getUint32(t + o, le);
  const str = (o, n) => { let s = ""; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
  const readIfd = (ifd, want) => {
    const out = {};
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      const tag = u16(e);
      if (want.includes(tag)) out[tag] = u16(e + 2) === 2 ? str(u32(e + 8), u32(e + 4)) : u32(e + 8);
    }
    return out;
  };
  const ifd0 = readIfd(u32(4), [0x0132, 0x8769]);
  let dt = null;
  if (ifd0[0x8769]) { const ex = readIfd(ifd0[0x8769], [0x9003, 0x9004]); dt = ex[0x9003] || ex[0x9004]; }
  dt ||= ifd0[0x0132];
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(dt || "");
  return m ? safeKey(+m[1], +m[2], +m[3]) : null;
}

const isVideoFile = (f) => f.type.startsWith("video/") || /\.(mp4|mov|3gp|mkv|webm|m4v)$/i.test(f.name);
const isImageFile = (f) => f.type.startsWith("image/") || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.name);
const isJpeg = (f) => f.type === "image/jpeg" || /\.jpe?g$/i.test(f.name);

/** Returns { seen: { "name:size": [day, isVideo] }, exif, name, modified, skipped }. Only dates are kept, never the pictures. */
async function readMedia(files, onProgress) {
  const seen = {};
  const how = { exif: 0, name: 0, modified: 0, skipped: 0 };
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const video = isVideoFile(f);
    let day = !video && isJpeg(f) ? await exifDate(f) : null;
    if (day) how.exif++;
    if (!day && (day = dateFromName(f.name))) how.name++;
    if (!day && f.lastModified && (day = keyFromDate(new Date(f.lastModified)))) how.modified++;
    if (!day) { how.skipped++; continue; }
    seen[`${f.name}:${f.size}`] = [day, video ? 1 : 0];
    if (i % 20 === 0) onProgress?.(`Reading photo dates… ${i + 1} of ${files.length}`);
  }
  return { seen, how };
}

/* ---------------- WhatsApp chat exports ---------------- */

const WA_START = /^\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})/;
const WA_LINE = /^\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?([^:]{1,60}?):\s([\s\S]*)$/i;
const WA_SKIP = /^(<media omitted>|<attached:|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|this message was deleted|you deleted this message|null|‎?<this message was edited>)$/i;
const cleanLine = (l) => l.replace(/[‎‏‪-‮]/g, "").replace(/[  ]/g, " ");

export function looksLikeWhatsApp(text) {
  const lines = text.slice(0, 20000).split(/\r?\n/).map(cleanLine).filter((l) => l.trim());
  return lines.slice(0, 60).filter((l) => WA_START.test(l)).length >= 3;
}

/** Day/month order for all-number dates in a chat. Returns "dmy", "mdy", or null if every date fits both. */
function detectOrder(lines) {
  let dmy = false, mdy = false;
  for (const l of lines) {
    const m = WA_START.exec(l);
    if (!m || m[1].length === 4) continue;
    if (+m[1] > 12) dmy = true;
    if (+m[2] > 12) mdy = true;
  }
  return dmy && !mdy ? "dmy" : mdy && !dmy ? "mdy" : null;
}

/**
 * Per day: msgs, by {sender: n}, lateBy {sender: n} (00:00–04:59), chats {chat: n}, snips [[chat, sender, text]] (kept on the phone;
 * only sent to the AI if the person turns that on).
 */
export function parseWhatsApp(text, chat, orderSetting = "auto") {
  const lines = text.split(/\r?\n/).map(cleanLine);
  const detected = detectOrder(lines);
  const order = orderSetting !== "auto" ? orderSetting : detected || "mdy";
  const days = {};
  let count = 0;
  const finish = (cur) => {
    if (!cur) return;
    const b = bucket(days, cur.day);
    add(b, "msgs");
    b.by ||= {}; add(b.by, cur.sender);
    if (cur.late) { b.lateBy ||= {}; add(b.lateBy, cur.sender); }
    b.chats ||= {}; add(b.chats, chat);
    const t = cur.text.trim();
    b.snips ||= [];
    if (t.length >= 12 && !WA_SKIP.test(t) && b.snips.length < 6) b.snips.push([chat, cur.sender, clip(t, 160)]);
    count++;
  };
  let cur = null;
  for (const l of lines) {
    const m = WA_LINE.exec(l);
    if (m) {
      finish(cur);
      let y, mo, d;
      if (m[1].length === 4) [y, mo, d] = [+m[1], +m[2], +m[3]];
      else {
        const [a, b] = [+m[1], +m[2]];
        y = fullYear(+m[3]);
        [mo, d] = order === "dmy" ? [b, a] : [a, b];
      }
      const day = safeKey(y, mo, d);
      let h = +m[4];
      const ap = (m[6] || "").toLowerCase();
      if (ap.startsWith("p") && h < 12) h += 12;
      if (ap.startsWith("a") && h === 12) h = 0;
      cur = day ? { day, sender: m[7].trim(), text: m[8], late: h < 5 } : null;
    } else if (WA_START.test(l)) {
      finish(cur); cur = null; // a system line such as "Messages are end-to-end encrypted"
    } else if (cur) {
      cur.text += " " + l;
    }
  }
  finish(cur);
  return { days, count, order, guessedOrder: orderSetting === "auto" && !detected };
}

export function chatNameFrom(fileName) {
  const base = fileName.replace(/\.(txt|zip)$/i, "").replace(/^_chat$/i, "");
  const m = /whatsapp chat\s*(?:with|-|–)\s*(.+)/i.exec(base);
  return (m ? m[1] : base).trim() || "WhatsApp chat";
}

/* ---------------- notes & diaries ---------------- */

/** Splits a text file into days using date headings ("March 14, 2027", "2027-03-14", "14/03/2027"). Text before any heading uses fallbackDay. */
export function parseNotes(text, fallbackDay, order = "mdy") {
  const days = {};
  let cur = fallbackDay;
  let buf = [];
  let entries = 0;
  const flush = () => {
    const t = buf.join("\n").trim();
    if (cur && t) {
      const b = bucket(days, cur);
      b.notes ||= [];
      const used = b.notes.reduce((n, s) => n + s.length, 0);
      if (used < 3000) { b.notes.push(clip(t, 3000 - used)); entries++; }
    }
    buf = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const k = line.trim().length <= 48 ? parseLooseDate(line, order) : null;
    if (k) { flush(); cur = k; const rest = line.replace(/^[#*\s]+/, "").trim(); if (rest.length > 20) buf.push(rest); }
    else buf.push(line);
  }
  flush();
  return { days, entries };
}

/* ---------------- Facebook / Instagram "Download your information" (JSON) ---------------- */

// Facebook's JSON stores accents and emoji as broken Latin-1; this turns "Ã©" back into "é".
const fixMojibake = (s) => { try { return decodeURIComponent(escape(s)); } catch { return s; } };
const TEXT_KEYS = ["post", "comment", "text", "description", "caption", "value"];

/** The words the person wrote, searched anywhere inside the item; the generic "X shared a photo." title only as a fallback. */
function firstText(o, keys = TEXT_KEYS, depth = 0) {
  if (!o || typeof o !== "object" || depth > 5) return null;
  for (const k of keys) if (typeof o[k] === "string" && o[k].trim()) return o[k];
  for (const v of Object.values(o)) { const t = firstText(v, keys, depth + 1); if (t) return t; }
  return null;
}
const itemText = (o) => firstText(o) || firstText(o, ["title"]);

export function parseSocialJson(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { days: {}, count: 0 }; }
  const days = {};
  let count = 0;
  const walk = (o, d) => {
    if (!o || typeof o !== "object" || d > 10) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, d + 1)); return; }
    const ts = typeof o.timestamp === "number" ? o.timestamp : typeof o.creation_timestamp === "number" ? o.creation_timestamp : null;
    if (ts && ts > 9e8 && ts < 5e9) {
      const b = bucket(days, keyFromDate(new Date(ts * 1000)));
      add(b, "posts");
      const t = itemText(o);
      b.postTexts ||= [];
      if (t && b.postTexts.length < 5) b.postTexts.push(clip(fixMojibake(t), 300));
      count++;
      return;
    }
    for (const v of Object.values(o)) walk(v, d + 1);
  };
  walk(data, 0);
  return { days, count };
}

/* ---------------- zip files (WhatsApp on iPhone, Facebook downloads) ---------------- */
// Reads only the parts of the zip it needs, so a 1 GB download doesn't have to fit in memory.

async function zipEntries(file) {
  const tailLen = Math.min(file.size, 65557);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`"${file.name}" doesn't look like a complete zip file.`);
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOff = tail.getUint32(eocd + 16, true);
  if (cdOff === 0xffffffff || count === 0xffff) {
    throw new Error(`"${file.name}" is too large to open here. Unzip it in your Files app and pick the files inside instead.`);
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const out = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const nl = cd.getUint16(p + 28, true), el = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    out.push({
      name: new TextDecoder().decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl)),
      method: cd.getUint16(p + 10, true),
      csize: cd.getUint32(p + 20, true),
      usize: cd.getUint32(p + 24, true),
      lho: cd.getUint32(p + 42, true),
    });
    p += 46 + nl + el + cl;
  }
  return out;
}

async function zipText(file, e) {
  const h = new DataView(await file.slice(e.lho, e.lho + 30).arrayBuffer());
  const start = e.lho + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const blob = file.slice(start, start + e.csize);
  if (e.method === 0) return blob.text();
  if (e.method !== 8) throw new Error("unsupported compression");
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser can't open zip files. Unzip it in your Files app and pick the files inside instead.");
  }
  return new Response(blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}

/* ---------------- one entry point for every file ---------------- */

const MAX_TEXT = 40 * 1024 * 1024;

/**
 * Reads any mix of picked files. Returns { sources: [{ id, kind, label, days, meta }], media: { seen, how } | null, messages: [string] }.
 * kinds: "chat" (WhatsApp), "notes", "social" (Facebook/Instagram).
 */
export async function importFiles(fileList, { dateOrder = "auto", onProgress } = {}) {
  const files = [...fileList];
  const sources = [];
  const messages = [];
  const mediaFiles = files.filter((f) => isImageFile(f) || isVideoFile(f));
  const order = dateOrder === "auto" ? "mdy" : dateOrder;

  const addText = (name, text, lastModified) => {
    if (/\.json$/i.test(name)) {
      const r = parseSocialJson(text);
      if (r.count) {
        sources.push({ id: `social:${name}`, kind: "social", label: name.split("/").pop(), days: r.days, meta: { count: r.count } });
        messages.push(`${name.split("/").pop()}: ${r.count} posts or comments.`);
      }
      return;
    }
    if (looksLikeWhatsApp(text)) {
      const chat = chatNameFrom(name.split("/").pop());
      const r = parseWhatsApp(text, chat, dateOrder);
      sources.push({ id: `chat:${chat}`, kind: "chat", label: chat, days: r.days, meta: { count: r.count, order: r.order, guessedOrder: r.guessedOrder } });
      messages.push(`WhatsApp “${chat}”: ${r.count.toLocaleString()} messages over ${Object.keys(r.days).length} days.` +
        (r.guessedOrder ? " Dates could be read either way (day/month); assumed month first. Change it in Settings if that's wrong." : ""));
      return;
    }
    const fallback = dateFromName(name) || (lastModified ? keyFromDate(new Date(lastModified)) : null);
    const r = parseNotes(text, fallback, order);
    if (r.entries) {
      sources.push({ id: `notes:${name}`, kind: "notes", label: name.split("/").pop(), days: r.days, meta: { count: r.entries } });
      messages.push(`Notes “${name.split("/").pop()}”: ${r.entries} dated entries.`);
    } else messages.push(`“${name}”: no text or dates found.`);
  };

  for (const f of files) {
    if (mediaFiles.includes(f)) continue;
    try {
      if (/\.zip$/i.test(f.name) || f.type === "application/zip") {
        onProgress?.(`Opening ${f.name}…`);
        const entries = (await zipEntries(f)).filter((e) => e.usize < MAX_TEXT && !e.name.endsWith("/"));
        const chat = entries.find((e) => /(^|\/)_chat\.txt$/i.test(e.name));
        if (chat) { addText(f.name, await zipText(f, chat), f.lastModified); continue; }
        const wanted = entries.filter((e) => /\.(txt|md)$/i.test(e.name) || (/\.json$/i.test(e.name) && /post|comment|content|status/i.test(e.name) && !/message/i.test(e.name)));
        if (!wanted.length) messages.push(`“${f.name}”: nothing I can read inside. For Facebook, choose JSON (not HTML) when downloading.`);
        for (const e of wanted) { onProgress?.(`Reading ${e.name.split("/").pop()}…`); addText(e.name, await zipText(f, e)); }
      } else if (f.size > MAX_TEXT) {
        messages.push(`“${f.name}” is too big to read (over 40 MB).`);
      } else if (/\.(txt|md|json|text)$/i.test(f.name) || f.type.startsWith("text/") || f.type === "application/json") {
        onProgress?.(`Reading ${f.name}…`);
        addText(f.name, await f.text(), f.lastModified);
      } else {
        messages.push(`“${f.name}”: this kind of file isn't supported.`);
      }
    } catch (e) {
      messages.push(e.message || `Couldn't read “${f.name}”.`);
    }
  }

  let media = null;
  if (mediaFiles.length) {
    media = await readMedia(mediaFiles, onProgress);
    const { exif, name, modified, skipped } = media.how;
    messages.push(`${mediaFiles.length.toLocaleString()} photos/videos: ${exif + name} with a real date` +
      (modified ? `, ${modified} dated by when the file was saved (can be wrong for copied files)` : "") +
      (skipped ? `, ${skipped} with no date` : "") + ".");
  }
  return { sources, media, messages };
}

/** Text typed or pasted into the app (for notes apps that can't export a file). */
export function importPasted(text, fallbackDay, dateOrder = "auto") {
  const r = parseNotes(text, fallbackDay, dateOrder === "auto" ? "mdy" : dateOrder);
  if (!r.entries) return null;
  return { id: `notes:pasted-${Date.now()}`, kind: "notes", label: `Pasted notes (${new Date().toLocaleDateString()})`, days: r.days, meta: { count: r.entries } };
}
