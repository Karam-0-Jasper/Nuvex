// Talking to the database: plain-language errors, a small offline cache for reading, and an outbox for the two
// jobs teachers do fast in class (marks and attendance) so a weak signal never loses their typing.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";

const MESSAGES = {
  code_taken: "That school code is already taken. Try another.",
  too_many_schools: "You have set up the most schools one login can have.",
  bad_code: "That join code is wrong, already used, or out of date. Ask your administrator for a new one.",
  already_member: "You already belong to that school.",
  not_allowed: "Your role doesn't allow that.",
  not_signed_in: "Please sign in again.",
  not_found: "That record no longer exists.",
  already_accepted: "That application was already accepted.",
  closed: "This school is not taking applications online right now.",
  busy: "The school has received a lot of applications today. Please try again tomorrow.",
  name_needed: "Please enter the full name.",
  has_classes: "This school year already has classes, so a ready-made set can't be added on top. Add or edit classes one by one instead.",
  bad_starter: "That ready-made set is not valid.",
  has_grades: "This course already has grades, so it can't be dropped here. Ask the registrar.",
  too_many_codes: "Too many unused join codes. Delete some first.",
  leave_overlap: "There is already leave asked for or approved on some of those days. Change the dates, or cancel the other request first.",
  staff_login: "That login is already tied to another staff record.",
  not_a_login: "That login doesn't belong to this school.",
  too_late: "This leave has already started or been decided, so it can't be taken back here. Ask the administrator.",
  too_many_points: "That is more points than this box is out of.",
  too_many_boxes: "One period can have at most 30 boxes.",
  too_many_names: "Add at most 300 names at a time.",
  too_many_classes: "This school year has too many classes. Ask your administrator to remove the ones not used.",
  class_needed: "Write the class and the subject first.",
  subject_taken: "That subject in that class already belongs to another teacher, or already has marks. Ask your administrator to put your name on it.",
  storage_full: "This school has used all its file space. Delete old files, or ask Nuvex for more space.",
};

export function friendly(e) {
  const raw = (e && (e.message || e.error_description)) || String(e);
  for (const k in MESSAGES) if (raw.includes(k)) return MESSAGES[k];
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(raw)) return "No connection. Check your signal and try again.";
  const code = e && e.code;
  if (code === "42501" || /row-level security|permission denied/i.test(raw)) return "Your role doesn't allow that.";
  if (code === "23503") return /still referenced|violates foreign key.*on table/i.test(raw) && /delete|update/i.test(raw) ? "This is still in use somewhere, so it can't be removed yet." : "That links to something that doesn't exist in this school.";
  if (code === "23505") return "That already exists (the number or name is taken).";
  if (code === "23514" || code === "22001") return "One of the fields is too long or not allowed.";
  if (code === "22007" || code === "22008") return "That date is not valid.";
  if (/Invalid login credentials/i.test(raw)) return "Wrong email, code or password.";
  if (/already registered/i.test(raw)) return "That email already has a login. Sign in instead.";
  if (/Email not confirmed/i.test(raw)) return "Open the link we emailed you first, then sign in.";
  if (/Password should be/i.test(raw)) return "Use a password of at least 8 characters.";
  if (/exceeded the maximum allowed size|Payload too large/i.test(raw)) return "That file is too big. The limit is 10 MB.";
  if (/mime type .* is not supported|invalid_mime_type/i.test(raw)) return "Only pictures (JPG, PNG) and PDF files can be saved.";
  if (/rate limit|too many/i.test(raw)) return "Too many tries. Wait a minute and try again.";
  return raw;
}

/** Run a Supabase query and return its data, or throw an Error with a plain-language message. */
export async function run(builder) {
  let res;
  try { res = await builder; } catch (e) { throw Object.assign(new Error(friendly(e)), { offline: true }); }
  if (res.error) throw Object.assign(new Error(friendly(res.error)), { code: res.error.code, offline: /fetch|network|Load failed/i.test(res.error.message || "") });
  return res.data;
}
export const rpc = (fn, args) => run(supabase.rpc(fn, args));
export const from = (t) => supabase.from(t);

// ── Read cache: show the last copy at once, refresh in the background, and keep working with no signal. ──
const mem = new Map();
const subs = new Map();
const LS = "ns.c.";
const read = (key) => {
  if (mem.has(key)) return mem.get(key);
  try { const v = JSON.parse(localStorage.getItem(LS + key)); if (v != null) mem.set(key, v); return v; } catch { return null; }
};
const write = (key, v) => {
  mem.set(key, v);
  try { localStorage.setItem(LS + key, JSON.stringify(v)); } catch { /* storage full: memory copy still works */ }
};
/** Ask every screen showing data whose key starts with one of these prefixes to load it again. */
export function refresh(...prefixes) {
  const jobs = [];
  for (const [key, set] of subs) if (prefixes.some((p) => key.startsWith(p))) set.forEach((f) => jobs.push(f()));
  return Promise.all(jobs);
}
export function forgetAll() {
  mem.clear();
  try { Object.keys(localStorage).filter((k) => k.startsWith(LS) || k.startsWith("ns.out") || k.startsWith("ns.write.")).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
}

/** useLoad("students:<class>", () => run(...)) → { data, loading, error, stale, reload } */
export function useLoad(key, fn, deps = []) {
  const [state, setState] = useState(() => ({ data: key ? read(key) : null, loading: Boolean(key), error: "", stale: false }));
  const fnRef = useRef(fn); fnRef.current = fn;
  const load = useCallback(async () => {
    if (!key) return;
    try {
      const data = await fnRef.current();
      write(key, data);
      setState({ data, loading: false, error: "", stale: false });
    } catch (e) {
      const cached = read(key);
      setState({ data: cached, loading: false, error: cached != null && e.offline ? "" : e.message, stale: cached != null });
    }
  }, [key]);
  useEffect(() => {
    if (!key) { setState({ data: null, loading: false, error: "", stale: false }); return; }
    setState((s) => ({ ...s, data: read(key), loading: true }));
    load();
    let set = subs.get(key); if (!set) subs.set(key, (set = new Set()));
    set.add(load);
    return () => { set.delete(load); if (!set.size) subs.delete(key); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, load, ...deps]);
  return { ...state, reload: load };
}

// ── Outbox: marks, gradebook points and attendance are saved on the phone first, then sent. Nothing typed is lost offline. ──
// op = { t: "score", school_id, student_id, subject_id, period, score|null }
//    | { t: "pt",    school_id, item_id, subject_id, student_id, points|null }   a box in the gradebook
//    | { t: "att",   school_id, student_id, class_id, day, status|null }
const OUT = "ns.out";
let queue = (() => { try { return JSON.parse(localStorage.getItem(OUT)) || []; } catch { return []; } })();
const outSubs = new Set();
let sending = null;
const saveQueue = () => { try { localStorage.setItem(OUT, JSON.stringify(queue)); } catch { /* ignore */ } outSubs.forEach((f) => f()); };
const opKey = (o) => (o.t === "pt" ? `p|${o.student_id}|${o.item_id}` : o.t === "score" ? `s|${o.student_id}|${o.subject_id}|${o.period}` : `a|${o.student_id}|${o.day}`);

export function enqueue(ops) {
  const keys = new Set(ops.map(opKey));
  queue = queue.filter((o) => !keys.has(opKey(o))).concat(ops); // a newer edit of the same cell replaces the older one
  saveQueue();
  flush();
}
async function sendAll() {
  while (queue.length) {
    const batch = queue.slice(0, 200);
    const scores = batch.filter((o) => o.t === "score");
    const atts = batch.filter((o) => o.t === "att");
    const pts = batch.filter((o) => o.t === "pt");
    const strip = ({ t, ...row }) => row;
    const jobs = [];
    const up = scores.filter((o) => o.score != null).map(strip);
    if (up.length) jobs.push(run(from("scores").upsert(up, { onConflict: "student_id,subject_id,period" })));
    for (const o of scores.filter((o) => o.score == null)) jobs.push(run(from("scores").delete().eq("student_id", o.student_id).eq("subject_id", o.subject_id).eq("period", o.period)));
    const upP = pts.filter((o) => o.points != null).map(strip);
    if (upP.length) jobs.push(run(from("grade_marks").upsert(upP, { onConflict: "item_id,student_id" })));
    for (const o of pts.filter((o) => o.points == null)) jobs.push(run(from("grade_marks").delete().eq("item_id", o.item_id).eq("student_id", o.student_id)));
    const upA = atts.filter((o) => o.status != null).map(strip);
    if (upA.length) jobs.push(run(from("attendance").upsert(upA, { onConflict: "student_id,day" })));
    for (const o of atts.filter((o) => o.status == null)) jobs.push(run(from("attendance").delete().eq("student_id", o.student_id).eq("day", o.day)));
    try { await Promise.all(jobs); } catch (e) {
      if (e.offline) return "offline";
      // The server refused this batch (for example the teacher was removed). Drop it so the queue can't jam.
      queue = queue.filter((o) => !batch.includes(o)); saveQueue();
      return e.message;
    }
    // Reload what is on screen before dropping the waiting copies, so marks never blink out of view.
    const schools = [...new Set(batch.map((o) => o.school_id))];
    await refresh(...schools.flatMap((sc) => [
      ...new Set([...scores, ...pts].map((o) => `${sc}:scores:${o.subject_id}`)),
      ...new Set(pts.map((o) => `${sc}:book:${o.subject_id}`)),
      ...(atts.length ? [`${sc}:att:`, `${sc}:stats`] : []),
      ...(scores.length || pts.length ? [`${sc}:record:`] : []),
    ])).catch(() => {});
    queue = queue.filter((o) => !batch.includes(o));
    saveQueue();
  }
  return "";
}
let lastProblem = "";
export function flush() {
  if (!sending) sending = sendAll().then((r) => { lastProblem = r; }).finally(() => { sending = null; outSubs.forEach((f) => f()); });
  return sending;
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => flush());
  setInterval(() => { if (queue.length) flush(); }, 20000);
}
/** { pending: ops waiting, problem: "" | "offline" | message } and re-renders when it changes. */
export function useOutbox() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); outSubs.add(f); return () => outSubs.delete(f); }, []);
  return { pending: queue, problem: lastProblem };
}
