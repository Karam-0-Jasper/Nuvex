// Turns the saved sources + diary into one picture of a year: per-day facts, stats, and the text digest the AI reads.
import { clip } from "./importers.js";

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
export const plural = (n, one, many = one + "s") => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const weekday = (k) => WEEKDAYS[parseKey(k).getDay()];
export const prettyDate = (k) => parseKey(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** Is this sender the person using the app? Matches the name they chose in Settings. */
export const isMe = (sender, myName) => !!myName && sender.trim().toLowerCase() === myName.trim().toLowerCase();

/** Every sender seen across chats, most chats first: the person themself is almost always the one in every chat. */
export function senderList(sources) {
  const chatsPer = {};
  for (const s of Object.values(sources)) {
    if (s.kind !== "chat") continue;
    const seen = new Set();
    for (const d of Object.values(s.days)) for (const name of Object.keys(d.by || {})) seen.add(name);
    seen.forEach((n) => add(chatsPer, n));
  }
  return Object.entries(chatsPer).sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

/** Merges every source into { "YYYY-MM-DD": day } for one year. */
export function mergeYear(sources, journal, year, myName) {
  const prefix = `${year}-`;
  const out = {};
  const day = (k) => (out[k] ||= { photos: 0, videos: 0, msgs: 0, mine: 0, late: 0, chats: {}, snips: [], notes: [], posts: 0, postTexts: [], journal: "" });
  for (const s of Object.values(sources)) {
    if (s.kind === "media") {
      for (const [k, v] of Object.values(s.seen || {})) if (k.startsWith(prefix)) v ? day(k).videos++ : day(k).photos++;
      continue;
    }
    for (const [k, d] of Object.entries(s.days || {})) {
      if (!k.startsWith(prefix)) continue;
      const o = day(k);
      if (d.msgs) {
        o.msgs += d.msgs;
        for (const [n, c] of Object.entries(d.by || {})) if (isMe(n, myName)) o.mine += c;
        // Late-night messages: only the person's own if we know their name, otherwise everyone's in the chat.
        for (const [n, c] of Object.entries(d.lateBy || {})) if (!myName || isMe(n, myName)) o.late += c;
        for (const [c, n] of Object.entries(d.chats || {})) add(o.chats, c, n);
        for (const sn of d.snips || []) if (o.snips.length < 8) o.snips.push(sn);
      }
      if (d.notes) o.notes.push(...d.notes);
      if (d.posts) { o.posts += d.posts; o.postTexts.push(...(d.postTexts || [])); }
    }
  }
  for (const [k, t] of Object.entries(journal)) if (k.startsWith(prefix) && t.trim()) day(k).journal = t.trim();
  return out;
}

/** One number for "how much happened": used to colour the calendar and find big days. */
export const dayScore = (d) => d.photos + d.videos * 2 + Math.min(d.msgs, 400) / 8 + d.posts * 4 + d.notes.length * 6 + (d.journal ? 8 : 0);

export function yearStats(days, year) {
  const keys = Object.keys(days).sort();
  const months = MONTH_NAMES.map(() => ({ photos: 0, videos: 0, msgs: 0, entries: 0, score: 0, active: 0 }));
  const chats = {};
  const t = { photos: 0, videos: 0, msgs: 0, mine: 0, late: 0, posts: 0, notes: 0, journalDays: 0, lateNights: 0 };
  for (const k of keys) {
    const d = days[k];
    const m = months[+k.slice(5, 7) - 1];
    m.photos += d.photos; m.videos += d.videos; m.msgs += d.msgs;
    m.entries += d.notes.length + (d.journal ? 1 : 0);
    m.score += dayScore(d); m.active++;
    t.photos += d.photos; t.videos += d.videos; t.msgs += d.msgs; t.mine += d.mine; t.late += d.late;
    t.posts += d.posts; t.notes += d.notes.length;
    if (d.journal) t.journalDays++;
    if (d.late >= 5) t.lateNights++;
    for (const [c, n] of Object.entries(d.chats)) add(chats, c, n);
  }
  // Longest run of days in a row with a diary entry.
  let streak = 0, best = 0, prev = null;
  for (const k of keys) {
    if (!days[k].journal) continue;
    const dt = parseKey(k);
    streak = prev && (dt - prev) / 864e5 === 1 ? streak + 1 : 1;
    best = Math.max(best, streak);
    prev = dt;
  }
  const now = new Date();
  const lastMonth = year === now.getFullYear() ? now.getMonth() : 11;
  const ranked = months.map((m, i) => ({ ...m, i })).slice(0, lastMonth + 1);
  const busiest = ranked.reduce((a, b) => (b.score > a.score ? b : a), ranked[0]);
  const quietest = ranked.reduce((a, b) => (b.score < a.score ? b : a), ranked[0]);
  const topDay = keys.reduce((a, k) => (!a || dayScore(days[k]) > dayScore(days[a]) ? k : a), null);
  const photoDay = keys.reduce((a, k) => (days[k].photos > (a ? days[a].photos : 0) ? k : a), null);
  return {
    ...t,
    activeDays: keys.length,
    journalStreak: best,
    months,
    topChats: Object.entries(chats).sort((a, b) => b[1] - a[1]).slice(0, 5),
    busiestMonth: busiest?.score ? MONTH_NAMES[busiest.i] : null,
    quietestMonth: quietest && busiest?.score ? MONTH_NAMES[quietest.i] : null,
    topDay,
    photoDay,
  };
}

/** Short lines a person can read even without the AI. */
export function plainWrap(stats, year) {
  const lines = [];
  if (!stats.activeDays) return ["Nothing added for this year yet. Add photos, chats or notes, or write about your days."];
  lines.push(`You have something recorded on ${plural(stats.activeDays, "day")} of ${year}.`);
  if (stats.photos || stats.videos) lines.push(`${plural(stats.photos, "photo")} and ${plural(stats.videos, "video")}.`);
  if (stats.msgs) lines.push(`${plural(stats.msgs, "WhatsApp message")} in the chats you added${stats.mine ? ` (${stats.mine.toLocaleString()} from you)` : ""}.`);
  if (stats.topChats[0]) lines.push(`You talked most in “${stats.topChats[0][0]}”.`);
  if (stats.busiestMonth) lines.push(`Busiest month: ${stats.busiestMonth}. Quietest: ${stats.quietestMonth}.`);
  if (stats.lateNights) lines.push(`${plural(stats.lateNights, "night")} with 5+ messages sent between midnight and 5am.`);
  if (stats.journalDays) lines.push(`You wrote in your diary on ${plural(stats.journalDays, "day")}${stats.journalStreak > 1 ? ` (best streak: ${stats.journalStreak} in a row)` : ""}.`);
  return lines;
}

const MAX_DIGEST = 280_000;

/**
 * The exact text sent to the AI. Photos are never sent, only how many were taken each day.
 * Message excerpts are only included if the person turned that on.
 */
export function buildDigest({ days, stats, year, settings, sourceList }) {
  const build = (snipLimit, textLimit) => {
    const out = [];
    out.push(`YEAR: ${year}`);
    if (settings.myName) out.push(`The person's name in their chats: ${settings.myName}`);
    out.push(`Sources they chose to add: ${sourceList.join("; ") || "none (diary only)"}`);
    out.push(`Totals: ${stats.activeDays} days with records, ${stats.photos} photos, ${stats.videos} videos, ${stats.msgs} messages` +
      (stats.mine ? ` (${stats.mine} sent by them)` : "") + `, ${stats.posts} social posts/comments, ${stats.journalDays} diary days, ` +
      `${stats.lateNights} nights with 5+ messages between 00:00 and 05:00.`);
    if (stats.topChats.length) out.push(`Most active chats: ${stats.topChats.map(([c, n]) => `${c} (${n})`).join(", ")}`);
    out.push("Per month: " + stats.months.map((m, i) => `${MONTH_NAMES[i].slice(0, 3)} ${m.photos}p/${m.msgs}m/${m.entries}e`).join(", ") +
      " (p = photos, m = messages, e = notes+diary entries)");
    out.push("", "DAY BY DAY (only days with something recorded):");
    for (const k of Object.keys(days).sort()) {
      const d = days[k];
      const parts = [];
      if (d.photos || d.videos) parts.push([d.photos && `${d.photos} photos`, d.videos && `${d.videos} videos`].filter(Boolean).join(", "));
      if (d.msgs) {
        const top = Object.entries(d.chats).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `${c} ${n}`).join(", ");
        parts.push(`${d.msgs} msgs (${top})${d.late ? `, ${d.late} after midnight` : ""}`);
      }
      if (d.posts) parts.push(`${d.posts} posts/comments` + (settings.includeText && d.postTexts.length ? `: ${d.postTexts.slice(0, 2).map((t) => `"${clip(t, textLimit / 2)}"`).join(" ")}` : ""));
      if (settings.includeText && d.notes.length) parts.push(`note: "${clip(d.notes.join(" / "), textLimit)}"`);
      if (d.journal) parts.push(`THEIR OWN DIARY: "${clip(d.journal, textLimit * 2)}"`);
      if (settings.includeSnippets && snipLimit && d.snips.length) {
        parts.push(`excerpts: ${d.snips.slice(0, snipLimit).map(([c, s, t]) => `[${c}] ${isMe(s, settings.myName) ? "THE PERSON" : s}: "${clip(t, 120)}"`).join(" ")}`);
      }
      out.push(`${k} ${weekday(k)} | ${parts.join(" | ")}`);
    }
    return out.join("\n");
  };
  // Shrink gracefully if a very full year is too long: fewer excerpts first, then shorter notes.
  for (const [snips, text] of [[4, 400], [2, 250], [1, 150], [0, 100], [0, 50]]) {
    const d = build(snips, text);
    if (d.length <= MAX_DIGEST) return d;
  }
  return build(0, 30).slice(0, MAX_DIGEST);
}
