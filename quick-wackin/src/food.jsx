import { PHOTOS } from "./photos.js";
import { Burger, Pot, hasPot } from "./art.jsx";

export const photoOf = (id) => PHOTOS[id];
export const hasPhoto = (id) => Boolean(PHOTOS[id]);
// The real photo if there is one, else the drawing, else a plain plate.
export function Food({ id, size }) {
  const p = PHOTOS[id], small = size === "s";
  if (p) return <img className={`food ${size}`} src={`/food/${p.file}${small ? "-s" : ""}.webp`} alt="" loading="lazy" width={small ? 160 : 720} height={small ? 160 : 540} />;
  if (hasPot(id)) return <Pot id={id} />;
  return id.includes("burger") ? <Burger /> : <span className="food blank" />;
}
