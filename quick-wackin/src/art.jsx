// Drawn food, in the logo's style: fat outline, flat colour, one shine.
// To swap in a real photo of a dish: put it in public/food/ and add its id to PHOTOS.
export const PHOTOS = {
  "sausage-rolls": "/food/sausageroll.webp",
  "meat-pie": "/food/pie.webp",
  cornbread: "/food/cornbread.webp",
};

const POTS = {
  "torborgee": { sauce: "#b8741a", deep: "#8a4f0c", bits: "#6b3a10", kind: "chunks" },
  "palm-butter": { sauce: "#d9541a", deep: "#a83408", bits: "#7d3216", kind: "chunks" },
  "kidney-beans": { sauce: "#8c2b16", deep: "#631a0b", bits: "#5a120c", kind: "beans" },
  "okra": { sauce: "#6f8f2a", deep: "#4c6917", bits: "#a9c455", kind: "rings" },
  "goat-soup": { sauce: "#c9601f", deep: "#97400f", bits: "#5e2c14", kind: "chunks" },
  "bitter-leaf": { sauce: "#3b5a1e", deep: "#263f10", bits: "#5d7f30", kind: "leaf" },
  "potato-greens": { sauce: "#2f6b25", deep: "#1c4815", bits: "#58963d", kind: "leaf" },
  "palava-sauce": { sauce: "#4a6420", deep: "#314512", bits: "#7b9440", kind: "leaf" },
  "cassava-leaf": { sauce: "#5b7a26", deep: "#3e5716", bits: "#86a545", kind: "leaf" },
  "check-rice-and-gravy": { sauce: "#7d9a4a", deep: "#5d7733", bits: "#f3ecd2", kind: "rice", gravy: true },
  "dry-rice": { sauce: "#f0dfb4", deep: "#d3b97c", bits: "#fff8e2", kind: "rice" },
};

// Same dish, same picture every time.
function scatter(id, n) {
  let s = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + r() * 0.7, d = Math.sqrt((i + 0.5) / n);
    return { x: 120 + Math.cos(a) * d * 76, y: 72 + Math.sin(a) * d * 25, t: r() * 180, k: 0.75 + r() * 0.5 };
  });
}

function Bit({ kind, p, c }) {
  const t = `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.t.toFixed(0)}) scale(${p.k.toFixed(2)})`;
  if (kind === "leaf") return <path transform={t} d="M-10 0Q-2-6 10-1Q2 5-10 0Z" fill={c} />;
  if (kind === "beans") return <path transform={t} d="M-8-1C-8-7 8-7 8 0C8 6 3 4 0 3C-4 3-8 5-8-1Z" fill={c} stroke="#b4512f" strokeWidth="1.5" />;
  if (kind === "rings") return <g transform={t}><circle r="7" fill={c} /><circle r="3.6" fill="#dbe6a0" /><circle r="1.3" fill="#fffbe0" /></g>;
  if (kind === "rice") return <ellipse transform={t} rx="5" ry="2" fill={c} />;
  return <g transform={t}><rect x="-11" y="-8" width="22" height="16" rx="6" fill={c} /><path d="M-7-4H4" stroke="#fff" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" /></g>;
}

export function Pot({ id }) {
  const p = POTS[id];
  if (!p) return null;
  const rice = p.kind === "rice";
  const n = { leaf: 26, beans: 24, rings: 17, rice: 46, chunks: 9 }[p.kind];
  return (
    <svg viewBox="0 0 240 172" className="pot" aria-hidden="true">
      <path d="M12 74C12 38 60 22 120 22s108 16 108 52c0 40-26 66-52 80q-56 18-112 0C38 140 12 114 12 74Z" fill="#fff" stroke="#fff" strokeWidth="18" strokeLinejoin="round" />
      <path d="M16 74c2 36 26 62 50 74q54 16 108 0c24-12 48-38 50-74Z" fill="#df1019" />
      <path d="M170 150c28-12 52-40 54-76h-26c0 34-14 60-40 79Z" fill="#a90a12" />
      <ellipse cx="120" cy="72" rx="104" ry="42" fill="#ffd400" />
      <ellipse cx="120" cy="73" rx="92" ry="34" fill={p.deep} />
      {rice
        ? <path d="M34 76C40 34 84 16 122 18s78 24 84 58q-86 40-172 0Z" fill={p.sauce} />
        : <ellipse cx="120" cy="75" rx="88" ry="30" fill={p.sauce} />}
      {scatter(id, n).map((b, i) => <Bit key={i} kind={p.kind} p={rice ? { ...b, y: b.y - 18 + Math.abs(b.x - 120) * 0.22 } : b} c={p.bits} />)}
      {p.gravy && <path d="M74 44c14-20 74-24 92-2 8 14-6 12-8 24s-14 10-18-2-14-6-18 8-16 6-18-6-32-6-30-22Z" fill="#8a3a14" />}
      <path d="M34 98c5 17 14 29 25 38" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" opacity=".85" />
    </svg>
  );
}

export function Burger() {
  return (
    <svg viewBox="0 0 320 270" className="burger" aria-hidden="true">
      <path d="M36 122C36 54 92 24 160 24s124 30 124 98l12 34-14 62q-10 28-40 28H78q-30 0-40-28l-14-62Z" fill="#ffd400" stroke="#ffd400" strokeWidth="24" strokeLinejoin="round" />
      <path d="M44 204h232v14q0 28-30 28H74q-30 0-30-28Z" fill="#d98a35" />
      <rect x="34" y="172" width="252" height="38" rx="19" fill="#5a2712" />
      <path d="M40 160h240l-34 14-16 24-24-24H40Z" fill="#ffb800" />
      <rect x="38" y="138" width="244" height="26" rx="13" fill="#d3301f" />
      <path d="M30 132q16-18 34 0t34 0 34 0 34 0 34 0 34 0 34 0 22 4q4 18-14 16-18 10-34-2-18 12-36 0-18 12-36 0-18 12-36 0-18 12-36 0-18 12-36 0-20 10-34-18Z" fill="#6fa52d" />
      <path d="M42 126C42 62 96 34 160 34s118 28 118 92Z" fill="#e8a046" />
      <path d="M278 126c0-46-28-73-66-85 24 22 34 50 34 85Z" fill="#c67c2a" />
      <path d="M66 102c6-24 22-38 42-46" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity=".75" />
      {[[134, 60], [168, 52], [200, 68], [150, 86], [184, 92], [116, 92], [222, 98]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="7" ry="4" transform={`rotate(${i * 37 % 60 - 30} ${x} ${y})`} fill="#fff3cf" />
      ))}
    </svg>
  );
}
