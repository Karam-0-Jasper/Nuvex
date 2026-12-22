// Monrovia keeps UTC all year, so UTC is the shop's clock even if the customer's phone is abroad.
export const shopDay = (d = new Date()) => d.getUTCDay();
export const isoDay = (d = new Date()) => d.toISOString().slice(0, 10);
export const isOpen = (s, d = new Date()) => d.getUTCHours() >= s.opens && d.getUTCHours() < s.closes && !s.closed_days.includes(shopDay(d));
export const cookedOn = (item, day) => !item.days || item.days.includes(day);
export const clock = (h) => `${h % 12 || 12}${h % 24 < 12 ? "AM" : "PM"}`;
export const hours = (s) => `${clock(s.opens)} to ${clock(s.closes)}`;
export const timeOf = (iso) => { const d = new Date(iso), h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}${h < 12 ? "AM" : "PM"}`; };

// Half-hour choices for "make it for later", from 45 minutes ahead until closing.
export function laterTimes(s, now = new Date()) {
  const out = [], t = new Date(now);
  t.setUTCMinutes(Math.ceil((t.getUTCMinutes() + 45) / 30) * 30, 0, 0);
  while (isoDay(t) === isoDay(now) && isOpen(s, t)) { out.push(t.toISOString()); t.setUTCMinutes(t.getUTCMinutes() + 30); }
  return out;
}
