import { PHOTOS } from "./photos.js";
import Sheet from "./Sheet.jsx";

export default function Credits({ menu, close }) {
  const shots = new Map();
  for (const m of menu) {
    const p = PHOTOS[m.id];
    if (p?.by) shots.set(p.file, { ...p, dishes: [...(shots.get(p.file)?.dishes || []), m.name] });
  }
  return (
    <Sheet label="Who took the photos" close={close}>
      <h2 className="brush">Photos</h2>
      <p>These people let anyone use their pictures. We cropped them to fit. They show the kind of dish, not a plate from this shop.</p>
      <ul className="credits">
        {[...shots.values()].map((p) => (
          <li key={p.file}><b>{p.dishes.join(", ")}</b><br /><a href={p.page} target="_blank" rel="noreferrer">{p.title}</a> by {p.by}, {p.licurl ? <a href={p.licurl} target="_blank" rel="noreferrer">{p.lic}</a> : p.lic}</li>
        ))}
      </ul>
    </Sheet>
  );
}
