// Customers talk to the database with plain fetch: no library to download on slow data.
import { DB } from "./config.js";

async function call(name, body = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`${DB.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: DB.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(data?.message || "The shop's system had a problem."), { refused: res.status < 500 });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const shopInfo = () => call("shop_info");
export const checkPromo = (code, subtotal) => call("check_promo", { p_code: code, p_subtotal: subtotal });
// `token` is made on the phone, so pressing the button again after a bad connection
// returns the same order and never makes a second one.
export const placeOrder = (o) => call("place_order", { p_order: {
  token: o.token, name: o.name, phone: o.phone, kind: o.kind, zone_id: o.zone_id, place: o.place, note: o.note,
  wanted_at: o.wanted_at || null, promo: o.promo, items: o.items.map(({ id, qty }) => ({ id, qty })),
} });
export const trackOrder = (token) => call("track_order", { p_token: token });
export const cancelOrder = (token) => call("cancel_my_order", { p_token: token });
export const rateOrder = (token, stars, comment) => call("rate_order", { p_token: token, p_stars: stars, p_comment: comment });
// Turns any failure into words a customer can use.
export const sayWhy = (err, phone) => (err.refused ? err.message : `We could not reach the shop. Check your internet, or call ${phone}.`);

export function newToken() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
