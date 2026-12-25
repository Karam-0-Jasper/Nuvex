// The drawings on Home: the school as a building you walk through. All drawn in code, so they weigh almost nothing on
// slow data. Where a drawing shows a count (pupils, letters, keys, missing books) it follows the real number, up to
// what fits. They are decoration: every fact is also written in words beside them.
import { useLayoutEffect, useMemo, useRef, useState } from "react";

const INK = "#161616";
const line = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" };
const upTo = (n, max) => Array.from({ length: Math.max(0, Math.min(Number(n) || 0, max)) }, (_, i) => i);

/** Which sky to paint: the phone's own clock. Dark mode is always night. */
export function skyNow(dark, hour = new Date().getHours()) {
  if (dark || hour < 5 || hour >= 19) return "night";
  return hour < 10 ? "morning" : hour < 16 ? "day" : "evening";
}
export const greeting = (hour = new Date().getHours()) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

/* ── The school's name, as letters standing on the roof ── */

const CAP = 118, WIDE = 0.45; // tallest letter in px; average width of a poster letter, for the first guess
/** Break a name into lines that, each stretched to the full width, make a good block of lettering. */
export function roofLines(name, width) {
  const ws = name.trim().split(/\s+/);
  if (ws.length > 10) { const at = Math.ceil(ws.length / 4); return [0, 1, 2, 3].map((i) => ws.slice(i * at, (i + 1) * at).join(" ")).filter(Boolean); }
  let best = [name], low = Infinity;
  for (let cut = 0; cut < 1 << (ws.length - 1); cut++) {
    const lines = [ws[0]];
    for (let i = 1; i < ws.length; i++) if (cut & (1 << (i - 1))) lines.push(ws[i]); else lines[lines.length - 1] += " " + ws[i];
    const sizes = lines.map((l) => width / (l.length * WIDE));
    const tall = sizes.reduce((n, s) => n + Math.min(s, CAP), 0);
    const score = Math.abs(tall - Math.min(width * 0.5, 210)) + sizes.reduce((n, s) => n + Math.max(0, s - CAP), 0) + (Math.max(...sizes) - Math.min(...sizes)) * 0.7;
    if (score < low) { low = score; best = lines; }
  }
  return best;
}

export function RoofName({ name }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [sizes, setSizes] = useState([]);
  const lines = useMemo(() => roofLines(name, width || 320), [name, width]);
  useLayoutEffect(() => {
    const el = box.current;
    const see = () => setWidth(el.clientWidth);
    see();
    if (!("ResizeObserver" in window)) return;
    const ro = new ResizeObserver(see); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!width) return;
    let on = true;
    const fit = () => on && setSizes([...box.current.querySelectorAll(".roof-line > span")].map((s) => {
      const now = parseFloat(getComputedStyle(s).fontSize);
      return Math.min(CAP, (now * width) / (s.getBoundingClientRect().width || width));
    }));
    fit();
    document.fonts?.load?.("40px 'NS Poster'").then(fit, () => {}); // measure again once the real letters are here
    return () => { on = false; };
  }, [lines, width]);
  return (
    <h1 className="roof-name" ref={box} aria-label={name}>
      {lines.map((l, i) => <span key={i} className="roof-line" aria-hidden="true"><span style={{ fontSize: sizes[i] || Math.min(CAP, (width || 320) / (l.length * WIDE)) }}>{l}</span></span>)}
    </h1>
  );
}

/** Sun or moon, clouds, palms and the flag. */
export function SkyArt({ sky }) {
  const night = sky === "night";
  return (
    <div className="sky-art" aria-hidden="true">
      <span className="sky-sun">{night ? <svg viewBox="0 0 100 100"><path d="M64 6A46 46 0 1 0 94 68 38 38 0 0 1 64 6z" fill="#fbeec1" /></svg> : null}</span>
      {night ? <svg className="sky-stars" viewBox="0 0 360 160" preserveAspectRatio="xMidYMin slice" fill="#fff">{[[18, 60], [52, 18], [96, 74], [131, 12], [170, 48], [204, 96], [238, 22], [262, 70], [300, 110], [34, 118], [342, 34], [322, 78]].map(([x, y], i) => <path key={i} d={`M${x} ${y - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`} />)}</svg>
        : <svg className="sky-cloud" viewBox="0 0 120 40" fill="#fff"><path d="M8 38a12 12 0 0 1 4-23 20 20 0 0 1 37-5 15 15 0 0 1 25 5 12 12 0 0 1 20 6 9 9 0 0 1 8 17z" /></svg>}
      <Palm className="sky-palm is-l" /><Palm className="sky-palm is-r" />
    </div>
  );
}
const Palm = ({ className }) => (
  <svg className={className} viewBox="0 0 140 230">
    <path d="M66 230c6-58 6-112-2-160l11-2c9 50 11 104 9 162z" fill="var(--trunk)" />
    <g fill="var(--leaf)"><path d="M70 70C50 40 26 34 2 48c22-2 42 6 60 28z" /><path d="M70 70C60 34 40 14 14 12c22 12 36 30 44 60z" /><path d="M70 70C72 36 88 14 112 8 98 24 88 44 82 74z" /><path d="M70 70c18-30 44-36 68-22-24-2-42 8-60 30z" /><path d="M70 70c-26-6-48 6-60 36 18-20 36-28 58-26z" /><path d="M70 70c28-4 48 10 56 40-16-22-32-30-54-30z" /></g>
  </svg>
);
export const Flag = () => (
  <svg className="roof-flag" viewBox="0 0 74 92" aria-hidden="true">
    {/* the pole goes on down behind the roof, however tall the name is */}<path d="M5 2v330" stroke={INK} strokeWidth="4" />
    <g className="roof-cloth"><path d="M7 6h64v38.5H7z" fill="#fff" />{[0, 2, 4, 6, 8, 10].map((i) => <path key={i} d={`M7 ${6 + i * 3.5}h64v3.5H7z`} fill="#bf0a30" />)}
      <path d="M7 6h18v17.5H7z" fill="#002868" /><path d="m16 8.6 1.6 4.5h4.8l-3.9 2.9 1.5 4.6-4-2.8-4 2.8 1.5-4.6-3.9-2.9h4.8z" fill="#fff" /></g>
  </svg>
);

/* ── What stands in each room ── */

const SKIN = ["#6b4226", "#4a2c1a", "#835233", "#5a3520"];
/** Pupils lined up for devotion, in the school's colour: one drawn per student until the line is full. */
export function Pupils({ n }) {
  const some = upTo(n, 21);
  if (!some.length) return null;
  const x0 = 450 - (some.length * 42) / 2;
  return (
    <svg className="art-line" viewBox="0 0 900 112" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {some.map((i) => {
        const skin = SKIN[(i * 7) % 4], girl = i % 2 === 1, up = [0, 9, 4, 13, 6][(i * 3) % 5];
        return (
          <g key={i} transform={`translate(${x0 + i * 42} ${up})`} {...line}>
            <path d={`M15 78V${110 - up}M27 78V${110 - up}`} stroke={skin} strokeWidth="6" strokeLinecap="butt" />
            <path d={`M10 ${108 - up}h8M24 ${108 - up}h8`} strokeWidth="6" />
            <path d="M9 42 4 64M33 42l5 22" stroke={skin} strokeWidth="6" />
            <path d={girl ? "M11 62h20l5 22H6z" : "M10 62h22v20h-9l-2-8-2 8h-9z"} fill="var(--desk)" />
            <path d="M8 40q13-7 26 0l-2 24H10z" fill="#fff" />
            {i % 3 === 0 ? <path d="M14 38v26M28 38v26" stroke="#f2b632" strokeWidth="4" /> : <path d="m21 38-3 16 3 5 3-5z" fill="var(--desk)" strokeWidth="1.5" />}
            <circle cx="21" cy="23" r="12.5" fill={skin} />
            {girl ? <><path d="M8.5 21a12.5 12.5 0 0 1 25 0q-12-9-25 0z" fill={INK} /><circle cx="9" cy="11" r="5" fill={INK} /><circle cx="33" cy="11" r="5" fill={INK} /></> : <path d="M8.5 20a12.5 12.5 0 0 1 25 0q-12-5-25 0z" fill={INK} />}
            <path d="M16.5 25v.5M25.5 25v.5" strokeWidth="3" /><path d="M17 29.5q4 3 8 0" fill="none" strokeWidth="1.8" />
          </g>
        );
      })}
    </svg>
  );
}

/** The bursar's safe. No notes beside it when nothing came in this month. */
export const Safe = ({ n }) => (
  <svg className="art" viewBox="0 0 170 130" aria-hidden="true" {...line}>
    <path d="M62 14h96v106H62zM70 120v9h14v-9M136 120v9h14v-9" fill="#3f4a52" /><path d="M72 24h76v86H72z" fill="#5d6b75" />
    <circle cx="106" cy="66" r="21" fill="#f2b632" /><circle cx="106" cy="66" r="7" fill={INK} /><path d="M106 39v54M79 66h54" /><path d="M138 54v26" strokeWidth="6" />
    {n === 0 ? null : <>{[0, 1, 2, 3, 4].map((i) => <g key={i} transform={`translate(${i % 2 ? 6 : 2} ${116 - i * 12})`}><path d="M0 0h52v12H0z" fill="#7fc08a" /><path d="M20 0h12v12H20z" fill="#fff" /></g>)}
    <g transform="translate(5 44)"><path d="M0 12 8 0h46l-6 12z" fill="#a5d8ad" /><ellipse cx="27" cy="6" rx="6" ry="3.5" fill="#fff" /></g></>}
  </svg>
);

/** An in-tray holding one letter for each application still waiting. */
export function Letters({ n }) {
  const some = upTo(n, 6);
  return (
    <svg className="art" viewBox="0 0 170 130" aria-hidden="true" {...line}>
      <path d="M6 92h158v12H6zM16 104v25M154 104v25" fill="#b5713a" strokeWidth="3" />
      {some.map((i) => <g key={i} transform={`translate(${34 + (i % 2) * 6} ${66 - i * 11}) rotate(${[-3, 4, -5, 2, 5, -2][i]} 45 12)`}><path d="M0 0h92v26H0z" fill={["#fff", "#fbeec1"][i % 2]} /><path d="m0 0 46 16L92 0" fill="none" /><path d="M80 15h7v7h-7z" fill="#d8432e" strokeWidth="1.5" /></g>)}
      <path d="M24 72v20h122V72" fill="none" strokeWidth="5" />
    </svg>
  );
}

/** The key board in the staff room: a key for each person who can sign in. */
export function Keys({ n }) {
  const some = upTo(n, 12);
  return (
    <svg className="art is-hung" viewBox="0 0 170 130" aria-hidden="true" {...line}>
      <path d="M6 6h158v116H6z" fill="#b5713a" /><path d="M14 14h142v100H14z" fill="#d99a5b" />
      {upTo(12, 12).map((i) => {
        const x = 32 + (i % 6) * 21.5, y = 26 + Math.floor(i / 6) * 48;
        return <g key={i} transform={`translate(${x} ${y})`}><path d="M0-3v3" />{some.includes(i) ? <g transform={`rotate(${(i * 37) % 13 - 6})`}><path d="M0 14v20M0 27h5M0 33h6" strokeWidth="4" stroke={INK} /><circle cy="8" r="6.5" fill={["#f2b632", "#e8eef0", "#e4693f"][i % 3]} /><circle cy="6.5" r="1.5" fill={INK} /></g> : null}</g>;
      })}
    </svg>
  );
}

const SPINES = ["#d8432e", "#f2b632", "#2f8f88", "#fff3d6", "#3f6fb5", "#e98a9c", "#6d4c8f", "#e4693f"];
/** Two library shelves, with a gap where each borrowed book should stand. */
export function Books({ n }) {
  const shelves = useMemo(() => {
    const books = [];
    for (const y of [56, 122]) for (let x = 6, i = books.length; x < 880; i++) { const w = 13 + ((i * 7) % 4) * 4; books.push({ x, y, w, h: 34 + ((i * 11) % 5) * 4, c: SPINES[(i * 5 + (y > 60 ? 3 : 0)) % 8] }); x += w; }
    return books;
  }, []);
  const out = new Set(upTo(n, 24).map((i) => (i * 13 + 9) % shelves.length));
  return (
    <svg className="art-line is-books" viewBox="0 0 900 132" preserveAspectRatio="xMidYMax slice" aria-hidden="true" {...line}>
      <path d="M0 0h900v132H0z" fill="#5b3420" stroke="none" />
      {shelves.map((b, i) => (out.has(i) ? null : <g key={i}><path d={`M${b.x} ${b.y - b.h}h${b.w}v${b.h}h-${b.w}z`} fill={b.c} strokeWidth="2" /><path d={`M${b.x + 3} ${b.y - b.h + 8}h${b.w - 6}M${b.x + 3} ${b.y - 9}h${b.w - 6}`} strokeWidth="1.5" /></g>))}
      <path d="M-5 56h910v9H-5zM-5 122h910v12H-5z" fill="#b5713a" />
    </svg>
  );
}

/** The school yard at the bottom of the page. */
export const Yard = () => (
  <svg className="yard" viewBox="0 0 900 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" {...line}>
    <path d="M-5 104h910v50H-5z" fill="var(--grass)" stroke="none" />
    <path d="M330 104h240l40 50H290z" fill="#d9a066" stroke="none" /><path d="M392 154q8-32 58-32t58 32" fill="none" stroke="#fff" strokeWidth="3" />
    <path d="M450 112V52" strokeWidth="7" /><path d="M412 12h76v48h-76z" fill="#fff" /><path d="M436 32h28v20h-28z" fill="none" stroke="#d8432e" strokeWidth="3" />
    <path d="M434 58h32" stroke="#e4693f" strokeWidth="5" /><path d="m437 61 5 18h16l5-18M444 61l10 18M456 61l-10 18" fill="none" stroke="#fff" strokeWidth="1.8" />
    <circle cx="515" cy="112" r="11" fill="#e4693f" /><path d="M504 112h22M515 101v22M507 104q7 8 0 16M523 104q-7 8 0 16" fill="none" strokeWidth="1.5" />
    <path d="M330 96h52M338 96v12M374 96v12M330 84h52" strokeWidth="5" />
  </svg>
);
