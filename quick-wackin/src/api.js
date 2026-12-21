// Customers talk to the database with plain fetch: no library to download on slow data.
import { DB } from "./config.js";

async function call(path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`${DB.url}/rest/v1/${path}`, {
      method: body ? "POST" : "GET",
      headers: { apikey: DB.key, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(data?.message || "The shop's system had a problem."), { refused: res.status < 500 });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export const fetchMenu = () => call("menu_items?select=*&order=sort");
// `token` is made on the phone, so pressing the button again after a bad connection
// returns the same order and never makes a second one.
export const placeOrder = (o) => call("rpc/place_order", {
  p_token: o.token, p_name: o.name, p_phone: o.phone, p_kind: o.kind, p_place: o.place, p_note: o.note,
  p_items: o.items.map(({ id, qty }) => ({ id, qty })),
});
export const trackOrder = (token) => call("rpc/track_order", { p_token: token });
