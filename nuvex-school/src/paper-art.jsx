// The drawings on printed papers: the school's crest and seal, and what each design draws behind the words.
// Everything is drawn from the school's own name and the design's colours, so nothing has to be downloaded.
import { createContext, useContext, useId } from "react";

const SKIP = new Set(["the", "of", "and", "for", "a", "high", "school", "schools", "university", "college", "institute", "academy", "junior", "senior", "elementary", "secondary"]);
/** One or two letters for a school without a logo: "St. Peter's High School" gives "SP". */
export function monogram(name = "") {
  const all = name.replace(/[^\p{L}\p{N}\s-]/gu, "").split(/[\s-]+/).filter(Boolean);
  const main = all.filter((w) => !SKIP.has(w.toLowerCase()));
  return (main.length ? main : all).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

/** The school's logo, or a shield with an open book and its letters when it has not added one. */
// While an admin types on a paper, tapping the crest puts the school's own logo there (write.jsx). null = just a picture.
export const LogoCtx = createContext(null);
export function Crest({ school }) {
  const pick = useContext(LogoCtx);
  if (!pick) return <Mark school={school} />;
  return <label className="crest-pick" title={school.logo ? "Change the logo" : "Put in your school's logo"}><Mark school={school} /><input type="file" accept="image/*" aria-label={school.logo ? "Change the logo" : "Put in your school's logo"} onChange={pick} /></label>;
}
function Mark({ school }) {
  if (school.logo) return <img className="crest is-logo" src={school.logo} alt="" />;
  const m = monogram(school.name);
  return (
    <svg className="crest" viewBox="0 0 60 70" aria-hidden="true">
      <path d="M3 3h54v33c0 16-11 25-27 31C14 61 3 52 3 36z" fill="var(--crest-bg, var(--doc-accent))" stroke="var(--crest-bg, var(--doc-accent))" strokeWidth="2" />
      <path d="M6.5 6.5h47V36c0 14-9.5 21.5-23.5 27C16 57.5 6.5 50 6.5 36z" fill="none" stroke="var(--crest-ink, var(--doc-on))" strokeWidth="1.1" />
      <path d="M30 14.5c-4-2.6-9-3-15-2v11c6-1 11-.6 15 2 4-2.6 9-3 15-2v-11c-6-1-11-.6-15 2zm0 0v11" fill="none" stroke="var(--crest-ink, var(--doc-on))" strokeWidth="1.5" strokeLinejoin="round" />
      <text x="30" y="47.5" textAnchor="middle" fontSize={m.length > 1 ? 18 : 21} fontWeight="700" fontFamily="'NS Caslon', Georgia, serif" fill="var(--crest-ink, var(--doc-on))">{m}</text>
    </svg>
  );
}

// A circle with a scalloped edge, for the award rosette and the postmark.
const scallop = (r, n, bump) => { let d = ""; for (let i = 0; i <= n * 8; i++) { const a = (i / (n * 8)) * 2 * Math.PI, q = r + bump * Math.abs(Math.sin((a * n) / 2)); d += `${i ? "L" : "M"}${(q * Math.cos(a)).toFixed(2)} ${(q * Math.sin(a)).toFixed(2)}`; } return d + "z"; };
const PLEATS = scallop(43, 24, 5);
/** An award rosette: pleated edge, two ribbon tails and the school's name running around the middle. */
function Rosette({ school }) {
  const id = useId();
  const name = school.name.toUpperCase();
  const size = Math.min(8, 182 / Math.max(name.length, 1));
  return (
    <svg className="art-rosette" viewBox="-50 -50 100 142" aria-hidden="true">
      <defs><path id={id} d="M-30.5 0a30.5 30.5 0 1 1 61 0a30.5 30.5 0 1 1 -61 0" /></defs>
      <path d="M-26 26l-10 58 15-8 12 12 9-56z" fill="var(--doc-second)" /><path d="M26 26l10 58-15-8-12 12-9-56z" fill="var(--doc-pop)" />
      <path d="M-26 26l-10 58 15-8 12 12 9-56z" fill="none" stroke="var(--doc-paper)" strokeWidth="1" /><path d="M26 26l10 58-15-8-12 12-9-56z" fill="none" stroke="var(--doc-paper)" strokeWidth="1" />
      <path d={PLEATS} fill="var(--doc-pop)" stroke="var(--doc-paper)" strokeWidth="1.4" />
      <circle r="38.5" fill="var(--doc-paper)" /><circle r="36.8" fill="none" stroke="var(--doc-accent)" strokeWidth=".8" /><circle r="25.5" fill="var(--doc-accent)" /><circle r="23.4" fill="none" stroke="var(--doc-pop)" strokeWidth=".7" />
      <text fontSize={size} fontWeight="700" fontFamily="'NS Caslon', Georgia, serif" fill="var(--doc-accent)"><textPath href={"#" + id} startOffset="25%" textAnchor="middle" textLength={Math.min(168, name.length * size * 0.98)}>{name}</textPath></text>
      <text y="7.6" textAnchor="middle" fontSize="22" fontWeight="700" fontFamily="'NS Caslon', Georgia, serif" fill="#fff">{monogram(school.name)}</text>
    </svg>
  );
}

/** A big pale shield behind the words, and two laurel branches around the crest. */
const LAUREL = Array.from({ length: 8 }, (_, i) => { const a = (100 + i * 17) * (Math.PI / 180); return { x: 30 * Math.cos(a), y: 30 * Math.sin(a), r: 100 + i * 17 + 90 }; });
const Laurel = () => (
  <svg className="art-laurel" viewBox="-40 -34 80 68" aria-hidden="true">
    {[1, -1].map((side) => <g key={side} transform={`scale(${side} 1)`} fill="var(--doc-second)">
      <path d="M-4 30.5A30 30 0 0 1 -21 -21.5" fill="none" stroke="var(--doc-second)" strokeWidth=".9" />
      {LAUREL.map((l) => <g key={l.r} transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.r})`}><path d="M0 0c2-5 7-6.5 10-5-1.5 3.5-5.5 6-10 5z" /><path d="M0 0c2 5 7 6.5 10 5-1.5-3.5-5.5-6-10-5z" /></g>)}
    </g>)}
  </svg>
);
const Shield = () => <svg className="art-shield" viewBox="0 0 60 70" aria-hidden="true"><path d="M3 3h54v33c0 16-11 25-27 31C14 61 3 52 3 36z" fill="var(--doc-accent)" /><path d="M7 7h46v29c0 13.5-9.5 21-23 26.5C16.5 57 7 49.5 7 36z" fill="none" stroke="var(--doc-paper)" strokeWidth="1.2" /><path d="M30 20c-5-3-11-3.5-18-2.4v19c7-1.1 13-.6 18 2.4 5-3 11-3.5 18-2.4v-19c-7-1.1-13-.6-18 2.4zm0 0v19" fill="none" stroke="var(--doc-paper)" strokeWidth="1.5" /></svg>;

// ── Engraved frame: interlaced waves along each side, like the edge of a banknote or a share certificate. ──
const wave = (len, amp, period, phase) => {
  const n = Math.round(len / period), p = len / n, out = [];
  for (let x = 0; x <= len + 0.01; x += p / 12) out.push(`${x.toFixed(2)} ${(amp * Math.sin(((x / p) + phase) * 2 * Math.PI)).toFixed(2)}`);
  return "M" + out.join("L");
};
const FRAMES = Object.fromEntries([["tall", 210, 297], ["wide", 297, 210]].map(([k, w, h]) => {
  const inset = 11.5, run = (len) => [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].map((f) => wave(len, 2.5, 9, f)).join("");
  return [k, { w, h, inset, x: run(w - inset * 2 - 9), y: run(h - inset * 2 - 9) }];
}));
const ROSE = Array.from({ length: 12 }, (_, i) => i * 15);
function Frame({ wide }) {
  const f = FRAMES[wide ? "wide" : "tall"], a = f.inset, c = 4.5;
  return (
    <svg className="art-fill" preserveAspectRatio="none" viewBox={`0 0 ${f.w} ${f.h}`} aria-hidden="true">
      <g fill="none" stroke="var(--doc-accent)" strokeWidth=".22">
        <path d={f.x} transform={`translate(${a + c} ${a})`} /><path d={f.x} transform={`translate(${a + c} ${f.h - a})`} />
        <path d={f.y} transform={`translate(${a} ${a + c}) rotate(90)`} /><path d={f.y} transform={`translate(${f.w - a} ${a + c}) rotate(90)`} />
        {[[a, a], [f.w - a, a], [a, f.h - a], [f.w - a, f.h - a]].map(([x, y]) => <g key={x + "," + y} transform={`translate(${x} ${y})`}>{ROSE.map((r) => <ellipse key={r} rx="4.6" ry="1.7" transform={`rotate(${r})`} />)}<circle r="4.9" strokeWidth=".45" /></g>)}
        <rect x={a - 3.7} y={a - 3.7} width={f.w - 2 * a + 7.4} height={f.h - 2 * a + 7.4} strokeWidth=".7" />
        <rect x={a + 3.7} y={a + 3.7} width={f.w - 2 * a - 7.4} height={f.h - 2 * a - 7.4} strokeWidth=".35" />
      </g>
    </svg>
  );
}

// The round guilloche in the middle of a banknote: the same wavy ring turned a few times over itself.
const GUILLOCHE = [0, 1, 2, 3, 4].map((k) => { let d = ""; for (let i = 0; i <= 180; i++) { const a = (i / 180) * 2 * Math.PI, r = 33 + 15 * Math.sin(12 * a + (k * 2 * Math.PI) / 5); d += `${i ? "L" : "M"}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; } return d + "z"; }).join("");
const Guilloche = () => <svg className="art-guilloche" viewBox="-50 -50 100 100" aria-hidden="true"><path d={GUILLOCHE} fill="none" stroke="var(--doc-accent)" strokeWidth=".35" /></svg>;

// ── A 21 cm ruler along the foot of a copybook page. Printed at full size it really measures. ──
function Ruler({ wide, card }) {
  const mm = card ? 86 : wide ? 297 : 210, h = card ? 7 : 10;
  let ticks = "";
  for (let i = 5; i <= mm - 4; i++) ticks += `M${i} 0v${(i - 5) % 10 === 0 ? 4 : (i - 5) % 5 === 0 ? 3 : 1.8}`;
  return (
    <svg className="art-ruler" viewBox={`0 0 ${mm} ${h}`} style={{ height: h + "mm" }} aria-hidden="true">
      <rect width={mm} height={h} fill="var(--doc-pop)" /><path d={ticks} stroke="#161616" strokeWidth=".2" />
      <g fontSize={card ? 2.2 : 2.8} fontFamily="'NS Sans', sans-serif" fill="#161616" textAnchor="middle">{Array.from({ length: Math.floor((mm - 9) / 10) + 1 }, (_, i) => <text key={i} x={5 + i * 10} y={card ? 6.2 : 7}>{i}</text>)}</g>
    </svg>
  );
}

// ── Palm frond: a curved rib with leaflets that shorten toward the tip. ──
const FROND = (() => {
  const at = (t) => [6 + 92 * t, 96 - 118 * t + 46 * t * t]; // the rib
  let d = "";
  for (let i = 2; i <= 30; i++) {
    const t = i / 31, [x, y] = at(t), [x2, y2] = at(t + 0.01), dir = Math.atan2(y2 - y, x2 - x), len = 34 * Math.sin(Math.PI * (0.14 + 0.82 * t)) + 3;
    for (const side of [-1, 1]) {
      const a = dir + side * (1.05 - 0.45 * t), droop = 5 * (1 - t);
      const ex = x + len * Math.cos(a), ey = y + len * Math.sin(a) + droop, mx = x + len * 0.5 * Math.cos(a + side * 0.14), my = y + len * 0.5 * Math.sin(a + side * 0.14);
      const nx = Math.cos(dir) * 1.5, ny = Math.sin(dir) * 1.5;
      d += `M${x.toFixed(1)} ${y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}Q${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}z`;
    }
  }
  const [a, b] = [at(0), at(1)];
  return { leaves: d, rib: `M${a[0]} ${a[1]}Q52 ${at(0.5)[1] - 12} ${b[0]} ${b[1]}` };
})();
const Palm = () => <svg className="art-palm" viewBox="0 0 110 110" aria-hidden="true"><path d={FROND.leaves} fill="var(--doc-accent)" /></svg>;
// Fronds, a banana leaf and two hibiscus flowers hanging in from the top right corner. [turn, size, colour]
const HANG = [[186, 0.74, "pop"], [100, 0.62, "pop"], [142, 0.8, "pop"], [166, 0.86, "accent"], [120, 0.72, "accent"]];
const PETAL = "M0 0C-9-5-10-15-4-19-1-21 3-21 5-18 10-14 8-5 0 0z";
const Flower = ({ x, y, k }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    {[0, 72, 144, 216, 288].map((r) => <path key={r} d={PETAL} transform={`rotate(${r + 12})`} fill="var(--doc-second)" stroke="var(--doc-paper)" strokeWidth=".8" />)}
    <circle r="3.5" fill="var(--doc-accent)" /><path d="M0 0L9-11" stroke="var(--doc-pop)" strokeWidth="1.8" strokeLinecap="round" /><circle cx="9.5" cy="-11.6" r="2" fill="var(--doc-pop)" />
  </g>
);
const Canopy = () => (
  <svg className="art-canopy" viewBox="0 0 120 90" aria-hidden="true">
    {HANG.map(([turn, k, c]) => <path key={turn} d={FROND.leaves} transform={`translate(121 -6) rotate(${turn}) scale(${k}) rotate(38) translate(-6 -96)`} fill={`var(--doc-${c})`} />)}
    <Flower x={104} y={16} k={0.8} /><Flower x={88} y={6} k={0.5} />
  </svg>
);

// ── Corner flourishes for the old diploma. ──
const FLOURISH = "M1 1h15M1 1v15M3.5 3.5c9 0 13 2 13 6.5 0 3-4.5 3.5-4.5.8 0-2 2.8-2 2.8-.4M3.5 3.5c0 9 2 13 6.5 13 3 0 3.5-4.5.8-4.5-2 0-2 2.8-.4 2.8M3.5 3.5l9 9";
const Corners = () => <>{[0, 1, 2, 3].map((i) => <svg key={i} className={"art-corner is-" + i} viewBox="0 0 20 20" aria-hidden="true"><path d={FLOURISH} fill="none" stroke="var(--doc-second)" strokeWidth=".7" strokeLinecap="round" /><circle cx="3.5" cy="3.5" r="1.3" fill="var(--doc-accent)" /></svg>)}</>;

// ── Airmail: the stamp the crest sits on (the holes are a dotted line in the paper's colour), and a postmark. ──
const Stamp = () => (
  <svg className="art-stamp" viewBox="0 0 28 33" aria-hidden="true">
    <rect x="0" y="0" width="28" height="33" fill="var(--doc-accent)" /><rect x="2.6" y="2.6" width="22.8" height="27.8" fill="none" stroke="var(--doc-pop)" strokeWidth=".5" />
    <path d="M0 0h28v33H0z" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="0 2.540" />
  </svg>
);
const Postmark = ({ school }) => (
  <svg className="art-postmark" viewBox="0 0 74 34" aria-hidden="true">
    <g fill="none" stroke="var(--doc-second)" strokeWidth=".8"><circle cx="17" cy="17" r="15.5" /><circle cx="17" cy="17" r="10" />{[8, 13, 18, 23, 28].map((y) => <path key={y} d={`M34 ${y}q4.5-4 9 0t9 0 9 0 9 0`} />)}</g>
    <text x="17" y="20.6" textAnchor="middle" fontSize="10" fontWeight="600" fontFamily="'NS Condensed', sans-serif" fill="var(--doc-second)">{monogram(school.name)}</text>
  </svg>
);

// ── Country cloth: narrow woven strips sewn side by side, the way Liberian country cloth is made. ──
const CLOTH = { ink: "var(--doc-accent)", cream: "var(--doc-tint)", rust: "var(--doc-second)", ochre: "var(--doc-pop)" };
const STRIPS = [["ink", "lines"], ["cream", "blocks"], ["rust", "plain"], ["ink", "diamond"], ["cream", "lines"], ["ochre", "plain"], ["ink", "blocks"], ["cream", "diamond"], ["rust", "lines"]];
function Cloth() {
  const cells = [];
  for (let i = 0; i < 27; i++) {
    const [bg, kind] = STRIPS[i % STRIPS.length], x = i * 12, fg = bg === "cream" ? (i % 2 ? CLOTH.ink : CLOTH.rust) : CLOTH.cream;
    cells.push(<g key={i} transform={`translate(${x} 0)`}>
      <rect width="12" height="40" fill={CLOTH[bg]} />
      {kind === "lines" ? <path d="M3 0v40M6 0v40M9 0v40" stroke={fg} strokeWidth=".9" /> : null}
      {kind === "blocks" ? [0, 1, 2, 3, 4].map((k) => <rect key={k} x={k % 2 ? 6 : 1.5} y={k * 8 + 1} width="4.5" height="6" fill={fg} />) : null}
      {kind === "diamond" ? [0, 1, 2].map((k) => <path key={k} d={`M6 ${k * 13.3 + 1.2}l4 5.4-4 5.4-4-5.4z`} fill="none" stroke={fg} strokeWidth="1.3" />) : null}
      <path d="M0 0v40" stroke="#0003" strokeWidth=".4" />
    </g>);
  }
  return <svg className="art-cloth" viewBox="0 0 324 40" preserveAspectRatio="xMinYMin slice" aria-hidden="true">{cells}</svg>;
}

/** What a design draws around the words. Sits behind the content and is hidden from screen readers. */
export function Art({ school, design, wide, card }) {
  let art = null;
  if (design === 2) art = card ? null : <><Shield /><Laurel /></>;
  else if (design === 5) art = card ? <Guilloche /> : <><Guilloche /><Frame wide={wide} /></>;
  else if (design === 6) art = <Ruler wide={wide} card={card} />;
  else if (design === 8) art = <Rosette school={school} />;
  else if (design === 9) art = <><Canopy />{card ? null : <Palm />}</>;
  else if (design === 10) art = <Corners />;
  else if (design === 12) art = <Cloth />;
  else if (design === 13) art = card ? <Postmark school={school} /> : <><Stamp /><Postmark school={school} /></>;
  return <span className="doc-deco" aria-hidden="true">{art}</span>;
}
