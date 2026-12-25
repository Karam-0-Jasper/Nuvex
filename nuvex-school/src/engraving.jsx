// The fine engraved rosette behind the school's name, the kind banknotes and diplomas carry. It is worked out from the
// school's own id, so no two schools share one and a school's never changes. One curve per ring, turned round and
// round: it weighs almost nothing. Decoration only.
import { memo, useMemo } from "react";

const TAU = Math.PI * 2;
/** Small repeatable random numbers from a text. */
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
}
/** A closed wavy ring: `waves` petals of height `deep` around radius `r`. */
function ring(r, deep, waves) {
  const steps = waves * 14;
  let d = "";
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU, q = r + deep * Math.sin(a * waves);
    d += `${i ? "L" : "M"}${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`;
  }
  return d + "Z";
}
export const Engraving = memo(function Engraving({ seed, className = "" }) {
  const rings = useMemo(() => {
    const rnd = seeded(seed), pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    return [[178, 20], [132, 30], [84, 24], [42, 18]].map(([r, deep]) => {
      const waves = pick(6, 14), turns = pick(9, 12);
      return { d: ring(r, deep, waves), turns: Array.from({ length: turns }, (_, i) => (i * 360) / waves / turns) };
    });
  }, [seed]);
  return (
    <svg className={"engraving " + className} viewBox="-200 -200 400 400" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="0.7">
      {rings.map((g, i) => <g key={i}>{g.turns.map((t) => <path key={t} d={g.d} transform={`rotate(${t.toFixed(2)})`} />)}</g>)}
    </svg>
  );
});
