export function formatBytes(n) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i >= 3 ? 2 : i ? 1 : 0)} ${u[i]}`;
}

/** Local date as YYYY-MM-DD (not UTC, so late-evening work isn't filed under tomorrow). */
export function isoDate(d = new Date()) {
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Monday of the week containing d. */
export function weekStart(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function weekLabel(start) {
  const end = addDays(start, 6);
  const f = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const thisWeek = isoDate(weekStart()) === isoDate(start);
  return thisWeek ? `This week · ${f(start)} – ${f(end)}` : `${f(start)} – ${f(end)}`;
}

export function dayLabel(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** Whole days from today (local) to an ISO date: 0 = today, 1 = tomorrow, -2 = two days ago. */
export function daysFromToday(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date();
  return Math.round((new Date(y, m - 1, d) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
}

/** "Due today", "Due tomorrow", "Due in 4 days", "Overdue by 2 days". */
export function dueLabel(iso) {
  const n = daysFromToday(iso);
  if (n < 0) return `Overdue by ${-n} day${n < -1 ? "s" : ""}`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `Due in ${n} days`;
}
