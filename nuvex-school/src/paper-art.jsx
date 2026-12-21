// The drawings on printed papers: the school's crest and seal, and what each design draws behind the words.
// Everything is drawn from the school's own name and the design's colours, so nothing has to be downloaded.
import { useId } from "react";

const SKIP = new Set(["the", "of", "and", "for", "a", "high", "school", "schools", "university", "college", "institute", "academy", "junior", "senior", "elementary", "secondary"]);
/** One or two letters for a school without a logo: "St. Peter's High School" gives "SP". */
export function monogram(name = "") {
  const all = name.replace(/[^\p{L}\p{N}\s-]/gu, "").split(/[\s-]+/).filter(Boolean);
  const main = all.filter((w) => !SKIP.has(w.toLowerCase()));
  return (main.length ? main : all).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

/** The school's logo, or a shield with an open book and its letters when it has not added one. */
export function Crest({ school }) {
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

/** A round seal with the school's name running around it, like an embossing stamp. */
function Seal({ school }) {
  const id = useId();
  const name = school.name.toUpperCase();
  const size = Math.min(8.2, 205 / Math.max(name.length, 1));
  return (
    <svg className="art-seal" viewBox="0 0 100 100" aria-hidden="true">
      <defs><path id={id} d="M50 50m-36.5 0a36.5 36.5 0 1 1 73 0a36.5 36.5 0 1 1 -73 0" /></defs>
      <g fill="none" stroke="var(--doc-second)"><circle cx="50" cy="50" r="48.5" strokeWidth="1.6" /><circle cx="50" cy="50" r="46" strokeWidth=".6" /><circle cx="50" cy="50" r="31" strokeWidth=".9" /><circle cx="50" cy="50" r="48.5" strokeWidth="3" strokeDasharray=".8 2.25" opacity=".55" /></g>
      <text fontSize={size} fontWeight="700" fontFamily="'NS Caslon', Georgia, serif" fill="var(--doc-accent)"><textPath href={"#" + id} startOffset="25%" textAnchor="middle" textLength={Math.min(200, name.length * size * 0.98)}>{name}</textPath></text>
      <text x="50" y="58" textAnchor="middle" fontSize="23" fontWeight="700" fontFamily="'NS Caslon', Georgia, serif" fill="var(--doc-accent)">{monogram(school.name)}</text>
      <path d="M44 86.5h12M50 83.5v6" stroke="var(--doc-second)" strokeWidth="1" />
    </svg>
  );
}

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

// ── Country cloth: narrow woven strips sewn side by side, the way Liberian country cloth is made. ──
const CLOTH = { ink: "#1f2f56", cream: "#efe4cc", rust: "#b4532a", ochre: "#d39b32" };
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
  if (design === 5 && !card) art = <Frame wide={wide} />;
  else if (design === 8 && !card) art = <Seal school={school} />;
  else if (design === 9) art = <Palm />;
  else if (design === 12) art = <Cloth />;
  return <span className="doc-deco" aria-hidden="true">{art}</span>;
}
