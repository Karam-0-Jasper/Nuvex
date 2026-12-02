// A camera aperture drawn with six overlapping blades: the studio's tool, as the home screen's picture.
export default function Aperture({ className = "" }) {
  const blades = Array.from({ length: 6 }, (_, i) => i * 60);
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="ap-glow" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--accent)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ap-blade" x1="0" y1="-90" x2="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--blade-a)" />
          <stop offset="1" stopColor="var(--blade-b)" />
        </linearGradient>
      </defs>
      <circle r="100" fill="url(#ap-glow)" />
      <circle r="88" fill="none" stroke="var(--accent)" strokeWidth="2.5" opacity=".9" />
      <circle r="80" fill="var(--blade-b)" />
      <g className="blades">
        {blades.map((deg) => (
          <path key={deg} transform={`rotate(${deg})`} fill="url(#ap-blade)" stroke="var(--bg)" strokeWidth="1.5"
            d="M 0 -80 A 80 80 0 0 1 69.3 -40 L 20 -11.5 L -2 -26 Z" />
        ))}
      </g>
      <circle r="24" fill="var(--bg)" />
      <circle r="24" fill="none" stroke="var(--accent)" strokeWidth="1.5" opacity=".6" />
      <circle cx="-7" cy="-8" r="5" fill="var(--accent)" opacity=".35" />
    </svg>
  );
}
