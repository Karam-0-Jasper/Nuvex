import { SHOP } from "./config.js";
import { money } from "./menu.js";
import { timeOf } from "./hours.js";

export const KIND = { pickup: "Pick up", eat_in: "Eat here", delivery: "Delivery" };
export function waLink(o) {
  const text = [
    `Quick Wackin order${o.number ? ` #${o.number}` : ""}`,
    ...o.items.map((l) => `${l.qty} x ${l.name}, ${money(l.price * l.qty)}`),
    `Total: ${money(o.total)}`,
    `${KIND[o.kind]}${o.wanted_at ? ` at ${timeOf(o.wanted_at)}` : ""}. Name: ${o.name}. Phone: ${o.phone}`,
    o.place && `Where: ${[o.zone, o.place].filter(Boolean).join(", ")}`,
    o.note && `Note: ${o.note}`,
  ].filter(Boolean).join("\n");
  return `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;
}
